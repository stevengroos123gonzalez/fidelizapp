import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Gift, Wallet, RefreshCw, Smartphone, Copy, Check, Share, PlusSquare, X,
} from 'lucide-react';
import { apiRequest } from '../api/client';

export default function CustomerPortalPage() {
  const { slug, qrToken } = useParams();
  const navigate = useNavigate();

  // Estados para alta por comercio (/c/:slug)
  const [bizInfo, setBizInfo] = useState(null);
  const [contact, setContact] = useState('');
  const [fullName, setFullName] = useState('');
  const [needsName, setNeedsName] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devOtp, setDevOtp] = useState('');

  // Estados para tarjeta activa (/wallet/:qrToken)
  const [cardData, setCardData] = useState(null);
  const [error, setError] = useState('');

  // Estados PWA / Guardar en teléfono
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
      apiRequest(`/api/public/businesses/${slug}`).then(setBizInfo).catch((e) => setError(e.message));
    }
  }, [slug]);

  useEffect(() => {
    if (qrToken) {
      localStorage.setItem('last_wallet_token', qrToken);
      apiRequest(`/api/public/cards/${qrToken}`).then(setCardData).catch((e) => setError(e.message));
    }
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
    // Fallback para navegadores de escritorio o Android sin prompt activo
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
          full_name: fullName || null,
          phone: isPhone ? contact : null,
          email: !isPhone ? contact : null,
        }),
      });
      if (res.status === 'NEEDS_NAME') {
        setNeedsName(true);
      } else if (res.status === 'OTP_SENT') {
        setOtpSent(true);
        if (res.dev_otp) setDevOtp(res.dev_otp);
      } else if (res.status === 'READY') {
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
      navigate(`/wallet/${res.qr_token}`);
    } catch (err) {
      setError(err.message);
    }
  };

  // Vista 1: Tarjeta Digital y Billetera Multi-Comercio
  if (qrToken && cardData) {
    const { card, business: b, customer, rewards, wallet_cards } = cardData;
    return (
      <div className="min-h-screen bg-[#060911] text-slate-100 p-4 flex flex-col items-center">
        <div className="w-full max-w-sm space-y-4 my-3">
          {/* Selector de Billetera si el cliente tiene tarjetas en varios comercios */}
          {wallet_cards.length > 1 && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] text-slate-400 mb-2 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-400" /> Tus tarjetas ({wallet_cards.length} comercios)
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {wallet_cards.map((wc) => (
                  <button
                    key={wc.qr_token}
                    onClick={() => navigate(`/wallet/${wc.qr_token}`)}
                    className={`px-3 py-1.5 rounded-xl text-xs whitespace-nowrap border cursor-pointer transition ${
                      wc.qr_token === card.qr_token
                        ? 'border-emerald-500 bg-emerald-500/10 font-semibold text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {wc.business_name} ({wc.points_balance})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tarjeta Digital estilo Wallet */}
          <div
            className="rounded-3xl p-6 shadow-2xl border border-white/10 transition-colors"
            style={{ backgroundColor: b.card_bg_color, color: b.card_text_color }}
          >
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                {b.logo_url ? (
                  <img src={b.logo_url} alt={b.name} className="w-11 h-11 rounded-full object-cover bg-white" />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center font-bold text-lg">
                    {b.name[0]}
                  </div>
                )}
                <div>
                  <div className="font-bold text-base leading-tight">{b.name}</div>
                  <div className="text-xs opacity-75">{customer.full_name}</div>
                </div>
              </div>
              <button
                onClick={() => apiRequest(`/api/public/cards/${qrToken}`).then(setCardData)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
                title="Actualizar saldo"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-6">
              <div className="text-xs uppercase tracking-wider opacity-75">Puntos acumulados</div>
              <div className="text-5xl font-extrabold tracking-tight" style={{ color: b.card_accent_color }}>
                {card.points_balance}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl flex flex-col items-center">
              <QRCodeSVG value={card.qr_token} size={170} />
              <span className="text-[11px] text-slate-500 font-mono mt-2">{card.qr_token}</span>
            </div>
          </div>

          {/* Acciones rápidas: Guardar en teléfono + Copiar enlace */}
          <div className="grid grid-cols-5 gap-2">
            {!isStandalone && (
              <button
                onClick={handleSaveToPhone}
                className="col-span-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-3 px-4 rounded-2xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/10 cursor-pointer transition"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                Guardar tarjeta en mi teléfono
              </button>
            )}
            <button
              onClick={handleCopyLink}
              className={`${isStandalone ? 'col-span-5' : 'col-span-2'} bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium py-3 px-3 rounded-2xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition`}
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Enlace copiado' : 'Copiar enlace'}
            </button>
          </div>

          {/* Catálogo de Beneficios del Comercio */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-400" /> Beneficios Disponibles
            </h2>
            {rewards.length === 0 && <p className="text-xs text-slate-400">Este comercio aún no cargó premios.</p>}
            {rewards.map((r) => {
              const unlocked = card.points_balance >= r.points_cost;
              return (
                <div
                  key={r.id}
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    unlocked ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-800 bg-slate-950/60 opacity-75'
                  }`}
                >
                  <div>
                    <div className="text-sm font-medium">{r.title}</div>
                    {r.description && <div className="text-xs text-slate-400">{r.description}</div>}
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      unlocked ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {r.points_cost} pts
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Guía de Instalación para iPhone (Safari) */}
        {showIosGuide && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">Guardar en tu iPhone</h3>
                <button onClick={() => setShowIosGuide(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-slate-300">
                Agrega tu tarjeta a la pantalla de inicio para abrirla con un toque como una app:
              </p>
              <ol className="space-y-3 text-xs text-slate-200 bg-slate-950 border border-slate-800 rounded-2xl p-4">
                <li className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center shrink-0">1</span>
                  <span>Toca el botón <strong className="inline-flex items-center gap-1 text-sky-400"><Share className="w-3.5 h-3.5" /> Compartir</strong> en la barra inferior de Safari.</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center shrink-0">2</span>
                  <span>Desliza y selecciona <strong className="inline-flex items-center gap-1 text-white"><PlusSquare className="w-3.5 h-3.5" /> Agregar a inicio</strong>.</span>
                </li>
              </ol>
              <button
                onClick={() => setShowIosGuide(false)}
                className="w-full bg-emerald-500 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Vista 2: Registro / Ingreso del Cliente en el Comercio
  if (!bizInfo) {
    return (
      <div className="min-h-screen bg-[#060911] text-slate-300 flex items-center justify-center">
        {error || 'Cargando tarjeta...'}
      </div>
    );
  }

  const isPhone = bizInfo.business.verification_mode === 'phone';

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900/90 border border-slate-800 rounded-3xl p-7 space-y-5 shadow-2xl">
        <div className="text-center space-y-2">
          {bizInfo.business.logo_url ? (
            <img src={bizInfo.business.logo_url} alt={bizInfo.business.name} className="w-16 h-16 rounded-full mx-auto object-cover bg-white" />
          ) : (
            <div
              className="w-16 h-16 rounded-full mx-auto flex items-center justify-center font-bold text-2xl"
              style={{ backgroundColor: bizInfo.business.card_bg_color, color: bizInfo.business.card_text_color }}
            >
              {bizInfo.business.name[0]}
            </div>
          )}
          <h1 className="text-xl font-bold">{bizInfo.business.name}</h1>
          <p className="text-xs text-slate-400">Activa tu tarjeta de puntos sin descargar ninguna app</p>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">{error}</div>}

        {!otpSent ? (
          <form onSubmit={handleAccess} className="space-y-3">
            <div>
              <label className="text-xs text-slate-400">{isPhone ? 'Tu número de celular' : 'Tu correo electrónico'}</label>
              <input
                type={isPhone ? 'tel' : 'email'}
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={isPhone ? '0981123456' : 'tu@correo.com'}
                className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            {needsName && (
              <div>
                <label className="text-xs text-slate-400">Es tu primera vez — ¿Cómo te llamas?</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <button type="submit" className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer">
              {needsName ? 'Crear mi Tarjeta' : 'Ver o Crear mi Tarjeta'}
            </button>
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