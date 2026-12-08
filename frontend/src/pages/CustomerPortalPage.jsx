import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Gift, Wallet, RefreshCw, Smartphone, Copy, Check, Share, PlusSquare, X, Sparkles, Search, Lock,
} from 'lucide-react';
import { apiRequest } from '../api/client';

export default function CustomerPortalPage() {
  const { slug, qrToken } = useParams();
  const navigate = useNavigate();

  // Alta / Acceso por comercio (/c/:slug)
  const [bizInfo, setBizInfo] = useState(null);
  const [contact, setContact] = useState('');
  const [fullName, setFullName] = useState('');
  const [pin, setPin] = useState('');
  const [step, setStep] = useState('IDENTIFY'); // 'IDENTIFY' | 'REGISTER' | 'PIN' | 'OTP'
  const [otpCode, setOtpCode] = useState('');
  const [devOtp, setDevOtp] = useState('');

  // Tarjeta activa (/wallet/:qrToken)
  const [cardData, setCardData] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // PWA / Guardar en teléfono
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    setIsStandalone(standalone);

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  useEffect(() => {
    if (slug) {
      // Si este dispositivo ya vinculó una tarjeta de este comercio, abrir directo
      const savedToken = localStorage.getItem(`wallet_slug_${slug}`);
      if (savedToken) {
        navigate(`/wallet/${savedToken}`, { replace: true });
        return;
      }
      apiRequest(`/api/public/businesses/${slug}`).then(setBizInfo).catch((e) => setError(e.message));
    }
  }, [slug, navigate]);

  const loadCard = (token) => {
    setRefreshing(true);
    apiRequest(`/api/public/cards/${token}`)
      .then((data) => {
        setCardData(data);
        localStorage.setItem('last_wallet_token', token);
        if (data?.business?.slug) {
          localStorage.setItem(`wallet_slug_${data.business.slug}`, token);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    if (qrToken) loadCard(qrToken);
  }, [qrToken]);

  const handleSaveToPhone = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return;
    }
    if (isIos) {
      setShowIosGuide(true);
      return;
    }
    handleCopyLink();
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleAccess = async (e) => {
    e.preventDefault();
    setError('');
    const isPhone = bizInfo.business.verification_mode === 'phone';
    try {
      const res = await apiRequest('/api/public/customers/access', {
        method: 'POST',
        body: JSON.stringify({
          business_slug: slug,
          full_name: step === 'REGISTER' ? fullName : null,
          phone: isPhone ? contact : null,
          pin: isPhone && (step === 'REGISTER' || step === 'PIN') ? pin : null,
          email: !isPhone ? contact : null,
        }),
      });
      if (res.status === 'NEEDS_REGISTER') {
        setStep('REGISTER');
      } else if (res.status === 'NEEDS_PIN') {
        setStep('PIN');
      } else if (res.status === 'OTP_SENT') {
        setStep('OTP');
        if (res.dev_otp) setDevOtp(res.dev_otp);
      } else if (res.status === 'READY') {
        localStorage.setItem(`wallet_slug_${slug}`, res.qr_token);
        localStorage.setItem('last_wallet_token', res.qr_token);
        navigate(`/wallet/${res.qr_token}`);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/api/public/customers/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ business_slug: slug, email: contact, code: otpCode }),
      });
      localStorage.setItem(`wallet_slug_${slug}`, res.qr_token);
      localStorage.setItem('last_wallet_token', res.qr_token);
      navigate(`/wallet/${res.qr_token}`);
    } catch (err) {
      setError(err.message);
    }
  };

  // Vista 1: Tarjeta Digital estilo Apple Wallet (Puntos o Sellos)
  if (qrToken && cardData) {
    const { card, business: b, customer, rewards, wallet_cards } = cardData;
    const isStamps = b.program_type === 'stamps';
    const unitLabel = isStamps ? 'sellos' : 'pts';
    const stampsGoal = b.stamps_goal || 10;

    const nextReward = rewards.find((r) => r.points_cost > card.points_balance) || rewards[rewards.length - 1];
    const progressPct = nextReward
      ? Math.min(100, Math.round((card.points_balance / nextReward.points_cost) * 100))
      : 100;

    return (
      <div className="min-h-screen bg-[#05070e] text-slate-100 px-4 py-6 flex flex-col items-center">
        <div className="w-full max-w-sm space-y-4">
          {wallet_cards.length > 1 && (
            <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-2.5">
              <div className="text-[11px] text-slate-400 px-1 mb-1.5 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-400" /> Mis tarjetas ({wallet_cards.length})
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {wallet_cards.map((wc) => (
                  <button
                    key={wc.qr_token}
                    onClick={() => navigate(`/wallet/${wc.qr_token}`)}
                    className={`px-3 py-1.5 rounded-xl text-xs whitespace-nowrap border cursor-pointer transition ${
                      wc.qr_token === card.qr_token
                        ? 'border-emerald-500/60 bg-emerald-500/15 font-semibold text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400'
                    }`}
                  >
                    {wc.business_name} · {wc.points_balance}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* PASE DIGITAL */}
          <div
            className="relative overflow-hidden rounded-[2rem] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] border border-white/15"
            style={{
              background: `linear-gradient(145deg, ${b.card_bg_color} 0%, #090d16 140%)`,
              color: b.card_text_color,
            }}
          >
            <div
              className="pointer-events-none absolute -top-24 -right-24 w-56 h-56 rounded-full opacity-25 blur-3xl"
              style={{ backgroundColor: b.card_accent_color }}
            />

            <div className="p-6 pb-4 flex items-center justify-between relative z-10">
              <div className="flex items-center gap-3">
                {b.logo_url ? (
                  <img src={b.logo_url} alt={b.name} className="w-12 h-12 rounded-2xl object-cover bg-white shadow-md border border-white/20" />
                ) : (
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-xl shadow-inner border border-white/15"
                    style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                  >
                    {b.name[0]}
                  </div>
                )}
                <div>
                  <div className="text-[10px] uppercase tracking-[0.2em] opacity-65 font-semibold">
                    {isStamps ? 'Stamp Pass' : 'Member Pass'}
                  </div>
                  <h1 className="font-bold text-lg leading-tight tracking-tight">{b.name}</h1>
                </div>
              </div>

              <button
                onClick={() => loadCard(qrToken)}
                aria-label="Actualizar saldo"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {isStamps ? (
              <div className="px-6 py-3 relative z-10 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider opacity-70">Tus sellos</div>
                    <div className="text-2xl font-extrabold" style={{ color: b.card_accent_color }}>
                      {card.points_balance}{' '}
                      <span className="text-xs font-normal opacity-80">de {stampsGoal} sellos</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider opacity-60">Titular</div>
                    <div className="text-sm font-semibold truncate max-w-[140px]">{customer.full_name}</div>
                  </div>
                </div>

                {/* Cuponera visual de sellos */}
                <div className="grid grid-cols-5 gap-2 pt-1 pb-2">
                  {Array.from({ length: stampsGoal }).map((_, idx) => {
                    const currentCycleStamps = card.points_balance % stampsGoal;
                    const isCompletedFull = card.points_balance > 0 && currentCycleStamps === 0;
                    const filled = isCompletedFull || idx < currentCycleStamps;
                    return (
                      <div
                        key={idx}
                        className="aspect-square rounded-full flex items-center justify-center text-xs font-extrabold border transition-all"
                        style={{
                          backgroundColor: filled ? b.card_accent_color : 'rgba(255,255,255,0.08)',
                          borderColor: filled ? b.card_accent_color : 'rgba(255,255,255,0.22)',
                          color: filled ? '#05070e' : 'inherit',
                        }}
                      >
                        {filled ? '✓' : idx + 1}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="px-6 py-3 flex items-end justify-between relative z-10">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider opacity-70">Puntos disponibles</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-5xl font-black tracking-tight leading-none" style={{ color: b.card_accent_color }}>
                        {card.points_balance}
                      </span>
                      <span className="text-sm font-semibold opacity-80">pts</span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider opacity-60">Titular</div>
                    <div className="text-sm font-semibold truncate max-w-[140px]">{customer.full_name}</div>
                  </div>
                </div>

                {nextReward && (
                  <div className="px-6 pt-2 pb-4 relative z-10">
                    <div className="flex justify-between text-[11px] opacity-80 mb-1.5">
                      <span>Próximo: <b>{nextReward.title}</b></span>
                      <span>{card.points_balance}/{nextReward.points_cost} pts</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/30 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${progressPct}%`, backgroundColor: b.card_accent_color }}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="relative flex items-center my-1">
              <div className="w-4 h-8 rounded-r-full bg-[#05070e] -ml-0.5" />
              <div className="flex-1 border-t border-dashed border-white/20 mx-2" />
              <div className="w-4 h-8 rounded-l-full bg-[#05070e] -mr-0.5" />
            </div>

            <div className="p-6 pt-3 flex flex-col items-center relative z-10">
              <div className="bg-white p-3.5 rounded-2xl shadow-lg">
                <QRCodeSVG value={card.qr_token} size={156} level="M" />
              </div>
              <span className="text-[11px] font-mono tracking-wider opacity-65 mt-2.5">{card.qr_token}</span>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {!isStandalone && (
              <button
                onClick={handleSaveToPhone}
                className="col-span-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-3 px-4 rounded-2xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/15 cursor-pointer transition"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                Guardar en inicio
              </button>
            )}
            <button
              onClick={handleCopyLink}
              className={`${isStandalone ? 'col-span-5' : 'col-span-2'} bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium py-3 px-3 rounded-2xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition`}
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado' : 'Copiar link'}
            </button>
          </div>

          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-400" /> Premios del Comercio
            </h2>
            {rewards.length === 0 && <p className="text-xs text-slate-400">Este comercio aún no cargó beneficios.</p>}
            {rewards.map((r) => {
              const unlocked = card.points_balance >= r.points_cost;
              return (
                <div
                  key={r.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between transition ${
                    unlocked ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-slate-800/80 bg-slate-950/60 opacity-75'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold flex items-center gap-1.5">
                      {r.title}
                      {unlocked && <Sparkles className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                    {r.description && <div className="text-xs text-slate-400 mt-0.5">{r.description}</div>}
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${
                      unlocked ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {r.points_cost} {unitLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {showIosGuide && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">Guardar en tu iPhone</h3>
                <button onClick={() => setShowIosGuide(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-slate-300">
                Crea un acceso directo en tu pantalla de inicio para abrir tu tarjeta al instante:
              </p>
              <ol className="space-y-3 text-xs text-slate-200 bg-slate-950 border border-slate-800 rounded-2xl p-4">
                <li className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center shrink-0">1</span>
                  <span>Toca el botón <strong className="inline-flex items-center gap-1 text-sky-400"><Share className="w-3.5 h-3.5" /> Compartir</strong> abajo en Safari.</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center shrink-0">2</span>
                  <span>Selecciona <strong className="inline-flex items-center gap-1 text-white"><PlusSquare className="w-3.5 h-3.5" /> Agregar a inicio</strong>.</span>
                </li>
              </ol>
              <button
                onClick={() => setShowIosGuide(false)}
                className="w-full bg-emerald-500 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!slug) {
    return (
      <div className="min-h-screen bg-[#05070e] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-slate-900/90 border border-slate-800 rounded-3xl p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto">
            <Search className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold">Billetera de Puntos</h1>
          <p className="text-xs text-slate-400">
            Escanea el código QR en el mostrador de tu comercio favorito para abrir o crear tu tarjeta digital.
          </p>
        </div>
      </div>
    );
  }

  if (!bizInfo) {
    return (
      <div className="min-h-screen bg-[#05070e] text-slate-300 flex items-center justify-center">
        {error || 'Cargando tarjeta...'}
      </div>
    );
  }

  const isPhone = bizInfo.business.verification_mode === 'phone';

  return (
    <div className="min-h-screen bg-[#05070e] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900/90 border border-slate-800 rounded-3xl p-7 space-y-5 shadow-2xl">
        <div className="text-center space-y-2">
          {bizInfo.business.logo_url ? (
            <img src={bizInfo.business.logo_url} alt={bizInfo.business.name} className="w-16 h-16 rounded-2xl mx-auto object-cover bg-white" />
          ) : (
            <div
              className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center font-bold text-2xl"
              style={{ backgroundColor: bizInfo.business.card_bg_color, color: bizInfo.business.card_text_color }}
            >
              {bizInfo.business.name[0]}
            </div>
          )}
          <h1 className="text-xl font-bold">{bizInfo.business.name}</h1>
          <p className="text-xs text-slate-400">Activa tu tarjeta sin descargar ninguna app</p>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">{error}</div>}

        {step !== 'OTP' ? (
          <form onSubmit={handleAccess} className="space-y-3">
            <div>
              <label className="text-xs text-slate-400">{isPhone ? 'Tu número de celular' : 'Tu correo electrónico'}</label>
              <input
                type={isPhone ? 'tel' : 'email'}
                required
                disabled={step === 'PIN' || step === 'REGISTER'}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={isPhone ? '0981123456' : 'tu@correo.com'}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-60"
              />
            </div>

            {step === 'REGISTER' && (
              <>
                <div>
                  <label className="text-xs text-slate-400">Es tu primera vez — ¿Cómo te llamas?</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Tu nombre completo"
                    className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                {isPhone && (
                  <div>
                    <label className="text-xs text-slate-400 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-400" /> Crea un PIN de 4 números para proteger tu tarjeta
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="\d{4}"
                      maxLength={4}
                      required
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="Ej. 2580"
                      className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.5em]"
                    />
                  </div>
                )}
              </>
            )}

            {step === 'PIN' && (
              <div>
                <label className="text-xs text-slate-400 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-emerald-400" /> Ingresa tu PIN de seguridad (4 dígitos)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.5em]"
                />
              </div>
            )}

            <button type="submit" className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer">
              {step === 'REGISTER' ? 'Crear mi Tarjeta Protegida' : step === 'PIN' ? 'Desbloquear mi Tarjeta' : 'Continuar'}
            </button>

            {step !== 'IDENTIFY' && (
              <button
                type="button"
                onClick={() => { setStep('IDENTIFY'); setPin(''); setError(''); }}
                className="w-full text-xs text-slate-400 hover:text-slate-200 py-1 cursor-pointer"
              >
                Usar otro número
              </button>
            )}
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <p className="text-xs text-slate-300">Ingresa el código de 6 dígitos enviado a <b>{contact}</b></p>
            {devOtp && <p className="text-[11px] font-mono text-amber-400">Modo prueba (OTP): {devOtp}</p>}
            <input
              required
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="123456"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-center font-mono text-lg tracking-widest"
            />
            <button type="submit" className="w-full bg-emerald-500 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer">
              Verificar y Abrir Tarjeta
            </button>
          </form>
        )}
      </div>
    </div>
  );
}