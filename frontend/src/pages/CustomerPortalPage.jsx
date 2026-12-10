import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Gift,
  Wallet,
  RefreshCw,
  Smartphone,
  Copy,
  Check,
  Share,
  PlusSquare,
  X,
  Sparkles,
  Search,
  Lock,
  MoreVertical,
  CheckCircle2,
  Compass,
  Award,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Bell,
  BellRing,
  ExternalLink,
} from 'lucide-react';
import { apiRequest } from '../api/client';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function requestBrowserNotificationPermission() {
  return new Promise((resolve) => {
    try {
      const result = Notification.requestPermission((permission) => resolve(permission));
      if (result && typeof result.then === 'function') {
        result.then(resolve).catch(() => resolve('denied'));
      }
    } catch {
      resolve('denied');
    }
  });
}

function detectDeviceGuide(userAgent) {
  const ua = (userAgent || '').toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isInAppBrowser = /whatsapp|instagram|fban|fbav|fb_iab|line|tiktok|micromessenger|telegram/.test(ua);
  const isSafari = isIos && /safari/.test(ua) && !/crios|fxios|edgios|opios/.test(ua) && !isInAppBrowser;
  const isChromeAndroid = isAndroid && /chrome|crios/.test(ua) && !/edga|opr/.test(ua) && !isInAppBrowser;

  if (isInAppBrowser) {
    return {
      platform: isIos ? 'ios-inapp' : 'android-inapp',
      isInApp: true,
      title: 'Abre primero en tu navegador',
      subtitle: isIos
        ? 'Estás dentro del navegador de WhatsApp/app. Ábrelo en Safari para poder guardarlo en tu inicio:'
        : 'Estás dentro del navegador de una app. Ábrelo en Chrome para instalar tu tarjeta:',
      steps: [
        {
          text: isIos
            ? 'Toca el ícono de Safari (brújula) o el menú (⋯ / Compartir) en la esquina.'
            : 'Toca el menú de tres puntos (⋮) arriba a la derecha.',
          badge: isIos ? 'Abrir en Safari' : 'Abrir en Chrome',
          icon: ExternalLink,
        },
        {
          text: isIos
            ? 'Ya en Safari, toca Compartir y luego "Agregar a inicio".'
            : 'Ya en Chrome, toca (⋮) y luego "Agregar a la pantalla principal".',
          badge: 'Agregar a inicio',
          icon: PlusSquare,
        },
      ],
    };
  }

  if (isIos) {
    return {
      platform: 'ios',
      isInApp: false,
      title: 'Guardar tarjeta en tu iPhone',
      subtitle: isSafari
        ? 'Sigue estos 2 pasos en Safari para tener tu tarjeta como app en tu pantalla:'
        : 'Para crear un acceso directo en iPhone, abre este enlace en Safari:',
      steps: isSafari
        ? [
            {
              text: 'Toca el botón Compartir (cuadro con flecha hacia arriba) en la barra de Safari.',
              badge: 'Compartir',
              icon: Share,
            },
            {
              text: 'Desliza hacia abajo, elige "Agregar a inicio" y pulsa "Agregar".',
              badge: 'Agregar a inicio',
              icon: PlusSquare,
            },
          ]
        : [
            {
              text: 'Copia el enlace o toca Compartir y elige "Abrir en Safari".',
              badge: 'Safari',
              icon: Compass,
            },
            {
              text: 'En Safari, toca Compartir y selecciona "Agregar a inicio".',
              badge: 'Agregar a inicio',
              icon: PlusSquare,
            },
          ],
    };
  }

  if (isAndroid) {
    return {
      platform: 'android',
      isInApp: false,
      title: 'Guardar tarjeta en tu Android',
      subtitle: isChromeAndroid
        ? 'Crea un acceso directo en tu pantalla principal con 2 toques:'
        : 'Agrega tu tarjeta a la pantalla principal desde tu navegador:',
      steps: [
        {
          text: 'Toca el menú de tres puntos (⋮) en la esquina superior derecha.',
          badge: 'Menú (⋮)',
          icon: MoreVertical,
        },
        {
          text: 'Selecciona "Agregar a la pantalla principal" o "Instalar aplicación".',
          badge: 'Agregar a inicio',
          icon: PlusSquare,
        },
      ],
    };
  }

  return {
    platform: 'other',
    isInApp: false,
    title: 'Guardar acceso rápido',
    subtitle: 'Guarda el enlace directo de tu tarjeta para abrirla al instante en caja:',
    steps: [
      {
        text: 'Copia el enlace de tu tarjeta o guárdalo en marcadores.',
        badge: 'Copiar enlace',
        icon: Copy,
      },
      {
        text: 'Ábrelo en tu celular cada vez que vayas a sumar o canjear.',
        badge: 'Listo en caja',
        icon: Smartphone,
      },
    ],
  };
}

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
  const [submitting, setSubmitting] = useState(false);

  // Tarjeta activa (/wallet/:qrToken)
  const [cardData, setCardData] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [stampPage, setStampPage] = useState(1);
  const STAMPS_PER_PAGE = 10;

  // Filtro amigable de beneficios
  const [rewardFilter, setRewardFilter] = useState('all'); // 'all' | 'available'
  const [rewardSearch, setRewardSearch] = useState('');

  // PWA / Guardar en teléfono + Notificaciones Push
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [installGuideReason, setInstallGuideReason] = useState('install'); // 'install' | 'push_ios'
  const [copied, setCopied] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushPermission, setPushPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [subscribingPush, setSubscribingPush] = useState(false);
  const [pushFeedback, setPushFeedback] = useState('');

  const deviceGuide = detectDeviceGuide(window.navigator.userAgent);
  const isIosDevice = deviceGuide.platform === 'ios' || deviceGuide.platform === 'ios-inapp';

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

  // Si alguien entra a "/" sin slug ni token, redirigir automáticamente a su última tarjeta guardada
  useEffect(() => {
    if (!slug && !qrToken) {
      const lastToken = localStorage.getItem('last_wallet_token');
      if (lastToken) {
        navigate(`/wallet/${lastToken}`, { replace: true });
      }
    }
  }, [slug, qrToken, navigate]);

  // Actualizar dinámicamente el manifest.json con el start_url exacto de /wallet/:qrToken
  // Esto garantiza que "Agregar a Inicio" en iOS y Android guarde el link de la tarjeta y no "/"
  useEffect(() => {
    if (!qrToken || !cardData?.business) return;
    const biz = cardData.business;
    const origin = window.location.origin;
    const walletUrl = `${origin}/wallet/${qrToken}`;

    document.title = `${biz.name} — Tarjeta Digital`;

    const dynamicManifest = {
      name: `${biz.name} — FidelizApp`,
      short_name: biz.name.slice(0, 14),
      description: `Tarjeta digital de ${biz.name}`,
      start_url: walletUrl,
      scope: `${origin}/`,
      display: 'standalone',
      background_color: biz.card_bg_color || '#060911',
      theme_color: biz.card_bg_color || '#060911',
      icons: [
        {
          src: `${origin}/favicon.png`,
          sizes: '192x192',
          type: 'image/png',
        },
        {
          src: `${origin}/favicon.png`,
          sizes: '512x512',
          type: 'image/png',
        },
      ],
    };

    const encoded = encodeURIComponent(JSON.stringify(dynamicManifest));
    const dataUri = `data:application/manifest+json;charset=utf-8,${encoded}`;

    let linkEl = document.getElementById('app-manifest');
    if (!linkEl) {
      linkEl = document.createElement('link');
      linkEl.id = 'app-manifest';
      linkEl.rel = 'manifest';
      document.head.appendChild(linkEl);
    }
    linkEl.setAttribute('href', dataUri);
  }, [qrToken, cardData]);

  // Verificar si este navegador ya tiene una suscripción push activa
  useEffect(() => {
    if (!qrToken) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (sub) {
          setPushSubscribed(true);
          const subJson = sub.toJSON();
          if (subJson?.endpoint && subJson?.keys) {
            apiRequest(`/api/public/cards/${qrToken}/push-subscribe`, {
              method: 'POST',
              body: JSON.stringify({
                endpoint: subJson.endpoint,
                keys: subJson.keys,
              }),
            }).catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, [qrToken]);

  useEffect(() => {
    if (slug) {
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
    if (qrToken) {
      loadCard(qrToken);
      setStampPage(1);
    }
  }, [qrToken]);

  const handleSaveToPhone = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return;
    }
    setInstallGuideReason('install');
    setShowInstallGuide(true);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: cardData?.business?.name || 'Mi Tarjeta Digital',
          url: window.location.href,
        });
      } catch {
        // Usuario canceló la hoja de compartir
      }
    } else {
      handleCopyLink();
    }
  };

  const handleEnablePush = async () => {
    if (subscribingPush) return;
    setPushFeedback('');

    // En iPhone/iPad, Apple exige abrir la app desde el ícono de inicio para mostrar el permiso nativo
    if (isIosDevice && !isStandalone) {
      setInstallGuideReason('push_ios');
      setShowInstallGuide(true);
      return;
    }

    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
      setPushFeedback('Tu navegador actual no soporta notificaciones push. Ábrelo en Chrome o Safari.');
      return;
    }

    setSubscribingPush(true);
    try {
      // 1. Solicitar permiso inmediatamente dentro del gesto de clic para que el navegador muestre el diálogo nativo
      const permission = await requestBrowserNotificationPermission();
      setPushPermission(permission);

      if (permission !== 'granted') {
        setPushFeedback(
          isIosDevice
            ? 'El permiso está bloqueado. Actívalo en Ajustes > Notificaciones > FidelizApp.'
            : 'Permiso bloqueado en el navegador. Toca el ícono de configuración junto a la URL, permite las notificaciones y pulsa Reintentar.'
        );
        return;
      }

      // 2. Registrar Service Worker y obtener clave pública VAPID
      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      let publicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
      if (!publicKey) {
        const keyRes = await apiRequest('/api/public/push/vapid-public-key');
        publicKey = (keyRes?.public_key || '').trim();
      }
      if (!publicKey) {
        setPushFeedback('Las notificaciones aún no están configuradas en el servidor.');
        return;
      }

      // 3. Crear o recuperar suscripción PushManager y guardarla en el backend
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const subJson = subscription.toJSON();
      await apiRequest(`/api/public/cards/${qrToken}/push-subscribe`, {
        method: 'POST',
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        }),
      });

      setPushSubscribed(true);
      setPushFeedback('¡Listo! Recibirás avisos de tus sellos, puntos y promociones.');
    } catch (err) {
      setPushFeedback(err.message || 'No se pudieron activar las notificaciones.');
    } finally {
      setSubscribingPush(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleAccess = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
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
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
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
    } finally {
      setSubmitting(false);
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

    const availableRewardsCount = rewards.filter((r) => card.points_balance >= r.points_cost).length;
    const filteredRewards = rewards.filter((r) => {
      if (rewardFilter === 'available' && card.points_balance < r.points_cost) return false;
      if (rewardSearch.trim()) {
        const q = rewardSearch.toLowerCase().trim();
        const matchTitle = r.title.toLowerCase().includes(q);
        const matchDesc = (r.description || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }
      return true;
    });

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

            {isStamps ? (() => {
              const totalStampPages = Math.max(1, Math.ceil(stampsGoal / STAMPS_PER_PAGE));
              const activeAutoPage = Math.max(
                1,
                Math.min(totalStampPages, Math.ceil(Math.max(1, card.points_balance) / STAMPS_PER_PAGE))
              );
              const currentStampPage = Math.min(stampPage || activeAutoPage, totalStampPages);

              const startStamp = (currentStampPage - 1) * STAMPS_PER_PAGE;
              const pageCount = Math.min(STAMPS_PER_PAGE, stampsGoal - startStamp);
              const filledInPage = Math.max(0, Math.min(pageCount, card.points_balance - startStamp));
              const remainingToGoal = Math.max(0, stampsGoal - card.points_balance);
              const stampProgressPct = Math.min(100, Math.round((card.points_balance / stampsGoal) * 100));

              return (
                <div className="px-6 py-3 relative z-10 space-y-3.5">
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider opacity-70">Tus sellos</div>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span
                          className="text-4xl font-black tracking-tight leading-none"
                          style={{ color: b.card_accent_color }}
                        >
                          {card.points_balance}
                        </span>
                        <span className="text-xs font-medium opacity-75">/ {stampsGoal} meta</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider opacity-60">Titular</div>
                      <div className="text-sm font-semibold truncate max-w-[140px]">{customer.full_name}</div>
                    </div>
                  </div>

                  {/* Barra de avance general */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] opacity-85">
                      <span>
                        {remainingToGoal === 0
                          ? '¡Meta de sellos completada!'
                          : `Te faltan ${remainingToGoal} sello${remainingToGoal === 1 ? '' : 's'}`}
                      </span>
                      <span className="font-bold">{stampProgressPct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-black/35 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${stampProgressPct}%`, backgroundColor: b.card_accent_color }}
                      />
                    </div>
                  </div>

                  {/* Cuponera paginada de 10 en 10 con símbolo */}
                  <div className="bg-black/25 border border-white/10 rounded-2xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-wider opacity-75">
                      <span>
                        Sellos {startStamp + 1}–{startStamp + pageCount}
                      </span>
                      <span>
                        Pág. {currentStampPage}/{totalStampPages}
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {Array.from({ length: pageCount }).map((_, idx) => {
                        const isFilled = idx < filledInPage;
                        return (
                          <div
                            key={startStamp + idx}
                            className="h-9 rounded-xl flex items-center justify-center text-xs font-extrabold border transition-all"
                            style={{
                              backgroundColor: isFilled ? b.card_accent_color : 'rgba(255,255,255,0.05)',
                              borderColor: isFilled ? b.card_accent_color : 'rgba(255,255,255,0.14)',
                              color: isFilled ? '#05070e' : 'inherit',
                            }}
                          >
                            {isFilled ? '✓' : <Award className="w-3.5 h-3.5 opacity-45" />}
                          </div>
                        );
                      })}
                    </div>

                    {totalStampPages > 1 && (
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          disabled={currentStampPage <= 1}
                          onClick={() => setStampPage(currentStampPage - 1)}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                        </button>

                        <div className="flex items-center gap-1">
                          {Array.from({ length: totalStampPages }).map((_, pIdx) => (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={() => setStampPage(pIdx + 1)}
                              className={`w-6 h-6 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                                currentStampPage === pIdx + 1
                                  ? 'bg-white/25 text-white'
                                  : 'bg-white/5 text-white/50 hover:text-white'
                              }`}
                            >
                              {pIdx + 1}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          disabled={currentStampPage >= totalStampPages}
                          onClick={() => setStampPage(currentStampPage + 1)}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition"
                        >
                          Siguiente <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })() : (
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

          {/* BOTONES DE ACCIÓN RÁPIDA (Guardar en inicio + Copiar link) */}
          <div className="grid grid-cols-5 gap-2">
            {!isStandalone && (
              <button
                type="button"
                onClick={handleSaveToPhone}
                className="col-span-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-3 px-4 rounded-2xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/15 cursor-pointer transition"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                Guardar en inicio
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyLink}
              className={`${isStandalone ? 'col-span-5' : 'col-span-2'} bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-medium py-3 px-3 rounded-2xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition`}
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado' : 'Copiar link'}
            </button>
          </div>

          {/* TARJETA DE NOTIFICACIONES PUSH */}
          <div className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    pushSubscribed
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : pushPermission === 'denied'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-sky-500/15 text-sky-400'
                  }`}
                >
                  {pushSubscribed ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100">
                    {pushSubscribed
                      ? 'Notificaciones activadas'
                      : pushPermission === 'denied'
                        ? 'Notificaciones bloqueadas'
                        : 'Avisos de puntos y premios'}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug">
                    {pushSubscribed
                      ? 'Te avisaremos cuando sumes en caja o tengas un premio.'
                      : isIosDevice && !isStandalone
                        ? 'Guarda la tarjeta en tu inicio primero para recibir avisos en tu iPhone.'
                        : 'Entérate al instante cuando sumes o desbloquees premios.'}
                  </div>
                </div>
              </div>

              {pushSubscribed ? (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 shrink-0 flex items-center gap-1">
                  <Check className="w-3 h-3" /> Activo
                </span>
              ) : (
                <button
                  type="button"
                  disabled={subscribingPush}
                  onClick={handleEnablePush}
                  className={`px-3.5 py-2 rounded-xl disabled:opacity-60 font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                    pushPermission === 'denied'
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                  }`}
                >
                  {subscribingPush ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Activando...
                    </>
                  ) : pushPermission === 'denied' ? (
                    'Reintentar'
                  ) : (
                    'Activar'
                  )}
                </button>
              )}
            </div>

            {pushFeedback && (
              <p
                className={`text-[11px] rounded-xl px-3 py-2 leading-relaxed ${
                  pushSubscribed || pushPermission === 'granted'
                    ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                }`}
              >
                {pushFeedback}
              </p>
            )}
          </div>

          {/* SECCIÓN DE BENEFICIOS MEJORADA */}
          <div className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Gift className="w-4 h-4 text-emerald-400" /> Premios del Comercio
                </h2>
                <p className="text-[11px] text-slate-400">
                  {availableRewardsCount > 0
                    ? `Tienes ${availableRewardsCount} premio${availableRewardsCount === 1 ? '' : 's'} listo${availableRewardsCount === 1 ? '' : 's'} para canjear en caja`
                    : 'Sigue sumando para desbloquear tu próximo beneficio'}
                </p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-slate-300 shrink-0">
                {availableRewardsCount}/{rewards.length}
              </span>
            </div>

            {rewards.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-[11px] shrink-0">
                  <button
                    type="button"
                    onClick={() => setRewardFilter('all')}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition ${
                      rewardFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setRewardFilter('available')}
                    className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition ${
                      rewardFilter === 'available'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Listos ({availableRewardsCount})
                  </button>
                </div>

                {rewards.length > 3 && (
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={rewardSearch}
                      onChange={(e) => setRewardSearch(e.target.value)}
                      placeholder="Buscar premio..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}
              </div>
            )}

            {rewards.length === 0 && (
              <p className="text-xs text-slate-400 py-2">Este comercio aún no cargó beneficios.</p>
            )}

            {rewards.length > 0 && filteredRewards.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-4">
                No hay premios que coincidan con tu filtro.
              </p>
            )}

            <div className="space-y-2.5">
              {filteredRewards.map((r) => {
                const unlocked = card.points_balance >= r.points_cost;
                const missing = Math.max(0, r.points_cost - card.points_balance);
                const itemPct = Math.min(100, Math.round((card.points_balance / Math.max(1, r.points_cost)) * 100));

                return (
                  <div
                    key={r.id}
                    className={`p-3.5 rounded-2xl border space-y-2 transition ${
                      unlocked
                        ? 'border-emerald-500/45 bg-emerald-500/10'
                        : 'border-slate-800/90 bg-slate-950/75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                          <span className="truncate">{r.title}</span>
                          {unlocked && <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>
                        {r.description && (
                          <div className="text-xs text-slate-400 mt-0.5 line-clamp-2">{r.description}</div>
                        )}
                      </div>

                      <span
                        className={`text-xs font-extrabold px-2.5 py-1 rounded-full shrink-0 ${
                          unlocked
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {r.points_cost} {unitLabel}
                      </span>
                    </div>

                    <div className="pt-1 flex items-center justify-between gap-3">
                      <div className="flex-1 h-1.5 rounded-full bg-black/40 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${itemPct}%`,
                            backgroundColor: unlocked ? '#10b981' : b.card_accent_color,
                          }}
                        />
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 flex items-center gap-1 ${
                          unlocked ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {unlocked ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Disponible para canje
                          </>
                        ) : (
                          `Faltan ${missing} ${unitLabel}`
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* GUÍA RÁPIDA Y CLARA PARA AGREGAR A INICIO */}
        {showInstallGuide && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">{deviceGuide.title}</h3>
                <button
                  type="button"
                  onClick={() => setShowInstallGuide(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {installGuideReason === 'push_ios' && (
                <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/25 text-xs text-sky-200 leading-relaxed">
                  En iPhone, iOS requiere que primero guardes la tarjeta en tu pantalla de inicio. Al abrirla desde el ícono podrás activar las notificaciones.
                </div>
              )}

              <p className="text-xs text-slate-300 leading-relaxed">{deviceGuide.subtitle}</p>

              <ol className="space-y-3 text-xs text-slate-200 bg-slate-950 border border-slate-800 rounded-2xl p-4">
                {deviceGuide.steps.map((st, idx) => {
                  const StepIcon = st.icon;
                  return (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="space-y-1">
                        <div className="leading-snug">{st.text}</div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                          <StepIcon className="w-3 h-3" /> {st.badge}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>

              {/* Botón directo para abrir la hoja de Compartir nativa del celular */}
              {typeof navigator !== 'undefined' && navigator.share && !deviceGuide.isInApp && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="w-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Share className="w-4 h-4" /> Abrir menú Compartir ahora
                </button>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Link copiado' : 'Copiar link'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowInstallGuide(false)}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Entendido
                </button>
              </div>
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
                disabled={submitting || step === 'PIN' || step === 'REGISTER'}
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
                    disabled={submitting}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Tu nombre completo"
                    className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-60"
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
                      disabled={submitting}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="Ej. 2580"
                      className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.5em] disabled:opacity-60"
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
                  disabled={submitting}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.5em] disabled:opacity-60"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 disabled:cursor-not-allowed text-slate-950 font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer transition"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {step === 'REGISTER'
                      ? 'Creando tarjeta...'
                      : step === 'PIN'
                        ? 'Verificando PIN...'
                        : 'Verificando...'}
                  </span>
                </>
              ) : step === 'REGISTER' ? (
                'Crear mi Tarjeta Protegida'
              ) : step === 'PIN' ? (
                'Desbloquear mi Tarjeta'
              ) : (
                'Continuar'
              )}
            </button>

            {step !== 'IDENTIFY' && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setStep('IDENTIFY'); setPin(''); setError(''); }}
                className="w-full text-xs text-slate-400 hover:text-slate-200 disabled:opacity-40 py-1 cursor-pointer"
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
              disabled={submitting}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="123456"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-center font-mono text-lg tracking-widest disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 disabled:cursor-not-allowed text-slate-950 font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer transition"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verificando...</span>
                </>
              ) : (
                'Verificar y Abrir Tarjeta'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}