import { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Link } from 'react-router-dom';
import {
  ScanLine, ArrowLeft, PlusCircle, Gift, CheckCircle2, Camera, CameraOff, RefreshCw, UserCheck, Loader2,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import LogoutConfirmModal from '../components/LogoutConfirmModal';

export default function PosScannerPage() {
  const { user, business, logout } = useAuth();

  // Periféricos de cámara
  const [cameras, setCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const html5QrRef = useRef(null);
  const lastScannedRef = useRef({ token: '', time: 0 });

  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  // Datos de operación en caja
  const [manualToken, setManualToken] = useState('');
  const [scannedData, setScannedData] = useState(null);
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [selectedReward, setSelectedReward] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);

  const lookupCard = useCallback(async (rawText) => {
    const clean = rawText.includes('/wallet/')
      ? rawText.split('/wallet/').pop().trim()
      : rawText.trim();
    if (!clean) return;

    setError('');
    setFeedback('');
    try {
      const data = await apiRequest(`/api/pos/lookup/${clean}`);
      setScannedData(data);
      setManualToken(clean);
      setQuantity(1);
    } catch (err) {
      setError(err.message);
      setScannedData(null);
    }
  }, []);

  // 1. Detectar todas las cámaras / periféricos conectados a la PC
  const detectCameras = useCallback(async () => {
    setCameraError('');
    try {
      const devices = await Html5Qrcode.getCameras();
      setCameras(devices);
      if (devices.length > 0) {
        const preferred =
          devices.find((d) => /back|rear|trasera|environment/i.test(d.label)) || devices[0];
        setSelectedCameraId((prev) => prev || preferred.id);
      } else {
        setCameraError('No se detectaron cámaras conectadas en este equipo.');
      }
    } catch {
      setCameraError('Permiso de cámara denegado o no disponible. Habilítalo en el candado de la barra de direcciones.');
    }
  }, []);

  useEffect(() => {
    detectCameras();
  }, [detectCameras]);

  // 2. Detener cámara de forma segura
  const stopCamera = useCallback(async () => {
    if (html5QrRef.current) {
      try {
        if (html5QrRef.current.isScanning) {
          await html5QrRef.current.stop();
        }
        html5QrRef.current.clear();
      } catch {
        // Ignorar errores al desmontar
      }
      html5QrRef.current = null;
    }
    setIsScanning(false);
  }, []);

  // 3. Iniciar cámara seleccionada
  const startCamera = useCallback(
    async (camId) => {
      if (!camId) return;
      await stopCamera();
      setCameraError('');

      try {
        const scanner = new Html5Qrcode('qr-reader-box');
        html5QrRef.current = scanner;

        await scanner.start(
          camId,
          {
            fps: 10,
            qrbox: { width: 220, height: 220 },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            const now = Date.now();
            if (
              decodedText === lastScannedRef.current.token &&
              now - lastScannedRef.current.time < 3000
            ) {
              return;
            }
            lastScannedRef.current = { token: decodedText, time: now };
            lookupCard(decodedText);
          },
          () => {}
        );
        setIsScanning(true);
      } catch (err) {
        setCameraError(`No se pudo iniciar la cámara seleccionada: ${err?.message || err}`);
        setIsScanning(false);
      }
    },
    [lookupCard, stopCamera]
  );

  useEffect(() => {
    if (selectedCameraId) {
      startCamera(selectedCameraId);
    }
    return () => {
      stopCamera();
    };
  }, [selectedCameraId, startCamera, stopCamera]);

  const handleCameraChange = (newId) => {
    setSelectedCameraId(newId);
  };

  // Cálculo previo de puntos a acreditar (si es por monto)
  const previewPoints =
    scannedData && scannedData.business.earn_mode === 'amount' && Number(amount) > 0
      ? Math.floor(Number(amount) / Number(scannedData.business.amount_step)) *
        scannedData.business.points_per_unit
      : 0;

  const handleEarn = async (e) => {
    e.preventDefault();
    if (processing) return;
    setProcessing(true);
    setError('');
    const mode = scannedData.business.earn_mode;
    try {
      const res = await apiRequest('/api/pos/transactions', {
        method: 'POST',
        body: JSON.stringify({
          qr_token: scannedData.card.qr_token,
          tx_type: 'earn',
          purchase_amount: mode === 'amount' ? Number(amount) : null,
          quantity: mode !== 'amount' ? Number(quantity) : null,
        }),
      });
      const label = res.unit_label || (scannedData.business.program_type === 'stamps' ? 'sellos' : 'pts');
      setFeedback(`+${res.delta} ${label} acreditados. Nuevo saldo: ${res.new_balance} ${label}.`);
      setAmount('');
      setQuantity(1);
      await lookupCard(scannedData.card.qr_token);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleRedeem = async () => {
    if (!selectedReward || processing) return;
    setProcessing(true);
    setError('');
    const unitShort = scannedData.business.program_type === 'stamps' ? 'sellos' : 'pts';
    try {
      const res = await apiRequest('/api/pos/transactions', {
        method: 'POST',
        body: JSON.stringify({
          qr_token: scannedData.card.qr_token,
          tx_type: 'redeem',
          reward_id: selectedReward,
        }),
      });
      setFeedback(`Canje exitoso: ${res.reward_title}. Nuevo saldo: ${res.new_balance} ${unitShort}.`);
      setSelectedReward('');
      await lookupCard(scannedData.card.qr_token);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const resetCurrentCustomer = () => {
    if (processing) return;
    setScannedData(null);
    setManualToken('');
    setAmount('');
    setQuantity(1);
    setSelectedReward('');
    setFeedback('');
    setError('');
    lastScannedRef.current = { token: '', time: 0 };
  };

  const isStamps = scannedData?.business?.program_type === 'stamps';
  const unitShort = isStamps ? 'sellos' : 'pts';

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 p-4 md:p-6">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Barra superior */}
        <div className="flex items-center justify-between">
          {['merchant_owner', 'store_manager', 'supervisor'].includes(user?.role) ? (
            <Link to="/merchant" className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" /> Volver al Panel
            </Link>
          ) : (
            <span className="text-sm font-semibold">{business?.name} · Caja</span>
          )}
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            className="text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Cerrar sesión
          </button>
        </div>

        {/* Módulo de Escáner y Selector de Periféricos */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-emerald-400" /> Escáner de Caja
            </h1>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={detectCameras}
                title="Actualizar lista de cámaras conectadas"
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              {isScanning ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 rounded-xl bg-red-500/15 text-red-300 border border-red-500/30 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <CameraOff className="w-3.5 h-3.5" /> Apagar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startCamera(selectedCameraId)}
                  disabled={!selectedCameraId}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Camera className="w-3.5 h-3.5" /> Encender
                </button>
              )}
            </div>
          </div>

          {/* Selector de periférico de video */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Periférico de cámara conectado ({cameras.length} detectado{cameras.length === 1 ? '' : 's'})
            </label>
            <select
              value={selectedCameraId}
              onChange={(e) => handleCameraChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              {cameras.length === 0 && <option value="">Sin cámaras detectadas</option>}
              {cameras.map((cam, idx) => (
                <option key={cam.id} value={cam.id}>
                  {cam.label || `Cámara ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          {cameraError && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
              {cameraError}
            </div>
          )}

          {/* Visor de video */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 min-h-[240px] flex items-center justify-center">
            <div id="qr-reader-box" className="w-full" />
            {!isScanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 text-xs gap-2 pointer-events-none">
                <Camera className="w-8 h-8 opacity-40" />
                <span>Cámara detenida</span>
              </div>
            )}
          </div>

          {/* Entrada para lector QR USB o código manual */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupCard(manualToken);
            }}
            className="flex gap-2"
          >
            <input
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="Lector QR USB o código manual (ly_...)"
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="bg-slate-800 hover:bg-slate-700 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Buscar
            </button>
          </form>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}

        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {feedback}
          </div>
        )}

        {/* Ficha del Cliente Escaneado */}
        {scannedData && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Cliente identificado</div>
                  <div className="text-lg font-bold leading-tight">{scannedData.customer_name}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-400">Saldo actual</div>
                <div className="text-2xl font-bold text-emerald-400">
                  {scannedData.card.points_balance}{' '}
                  {isStamps ? `/ ${scannedData.business.stamps_goal} sellos` : 'pts'}
                </div>
              </div>
            </div>

            {/* Sumar Puntos o Sellos */}
            <form onSubmit={handleEarn} className="space-y-3">
              {(() => {
                const unitLabel = isStamps ? 'sello(s)' : 'punto(s)';
                const mode = scannedData.business.earn_mode;
                const totalToGive =
                  mode === 'amount'
                    ? previewPoints
                    : mode === 'manual'
                      ? Number(quantity)
                      : scannedData.business.points_per_unit * Number(quantity);

                return (
                  <>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Acreditar {isStamps ? 'Sellos' : 'Puntos'}
                    </div>

                    {mode === 'amount' ? (
                      <input
                        type="number"
                        required
                        min={1}
                        disabled={processing}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder={`Monto de compra (1 pt cada ${scannedData.business.amount_step})`}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-60"
                      />
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              disabled={processing}
                              onClick={() => setQuantity(n)}
                              className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer transition disabled:opacity-50 ${
                                Number(quantity) === n
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                                  : 'border-slate-800 bg-slate-950 text-slate-400'
                              }`}
                            >
                              {isStamps ? `+${n}` : `${n}x`}
                            </button>
                          ))}
                          <input
                            type="number"
                            min={1}
                            max={100}
                            disabled={processing}
                            value={quantity}
                            onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                            className="w-16 bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-center text-xs font-bold disabled:opacity-60"
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={processing}
                      className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {processing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Procesando...
                        </>
                      ) : (
                        <>
                          <PlusCircle className="w-4 h-4" />
                          {totalToGive > 0 ? `Sumar +${totalToGive} ${unitLabel}` : `Calcular y Sumar ${unitLabel}`}
                        </>
                      )}
                    </button>
                  </>
                );
              })()}
            </form>

            {/* Canjear Beneficio */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Canjear Beneficio</div>
              <select
                disabled={processing}
                value={selectedReward}
                onChange={(e) => setSelectedReward(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-60"
              >
                <option value="">Selecciona un premio...</option>
                {scannedData.rewards.map((r) => (
                  <option
                    key={r.id}
                    value={r.id}
                    disabled={scannedData.card.points_balance < r.points_cost}
                  >
                    {r.title} ({r.points_cost} {unitShort}){' '}
                    {scannedData.card.points_balance < r.points_cost ? `— ${isStamps ? 'Sellos' : 'Puntos'} insuficientes` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedReward || processing}
                onClick={handleRedeem}
                className="w-full bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Procesando canje...
                  </>
                ) : (
                  <>
                    <Gift className="w-4 h-4" /> Confirmar Canje
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              disabled={processing}
              onClick={resetCurrentCustomer}
              className="w-full text-xs text-slate-400 hover:text-slate-200 disabled:opacity-40 pt-2 cursor-pointer"
            >
              Limpiar y escanear siguiente cliente
            </button>
          </div>
        )}
      </div>

      <LogoutConfirmModal
        open={logoutModalOpen}
        userName={user?.full_name}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={async () => {
          setLogoutModalOpen(false);
          await stopCamera();
          logout();
        }}
      />
    </div>
  );
}