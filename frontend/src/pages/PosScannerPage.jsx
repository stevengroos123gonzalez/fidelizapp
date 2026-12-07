import { useState, useEffect } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Link } from 'react-router-dom';
import { ScanLine, ArrowLeft, PlusCircle, Gift, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function PosScannerPage() {
  const { user, business, logout } = useAuth();
  const [manualToken, setManualToken] = useState('');
  const [scannedData, setScannedData] = useState(null);
  const [amount, setAmount] = useState('');
  const [selectedReward, setSelectedReward] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const lookupCard = async (token) => {
    setError('');
    setFeedback('');
    try {
      const data = await apiRequest(`/api/pos/lookup/${token.trim()}`);
      setScannedData(data);
    } catch (err) {
      setError(err.message);
      setScannedData(null);
    }
  };

  useEffect(() => {
    const scanner = new Html5QrcodeScanner('qr-reader', { fps: 10, qrbox: { width: 230, height: 230 } }, false);
    scanner.render(
      (decodedText) => {
        const token = decodedText.includes('/wallet/') ? decodedText.split('/wallet/').pop() : decodedText;
        lookupCard(token);
      },
      () => {}
    );
    return () => {
      scanner.clear().catch(() => {});
    };
  }, []);

  const handleEarn = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/api/pos/transactions', {
        method: 'POST',
        body: JSON.stringify({
          qr_token: scannedData.card.qr_token,
          tx_type: 'earn',
          purchase_amount: business?.earn_mode === 'amount' ? Number(amount) : null,
        }),
      });
      setFeedback(`+${res.delta} puntos acreditados. Nuevo saldo: ${res.new_balance} pts.`);
      setAmount('');
      lookupCard(scannedData.card.qr_token);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRedeem = async () => {
    if (!selectedReward) return;
    setError('');
    try {
      const res = await apiRequest('/api/pos/transactions', {
        method: 'POST',
        body: JSON.stringify({
          qr_token: scannedData.card.qr_token,
          tx_type: 'redeem',
          reward_id: selectedReward,
        }),
      });
      setFeedback(`Canje exitoso: ${res.reward_title}. Nuevo saldo: ${res.new_balance} pts.`);
      setSelectedReward('');
      lookupCard(scannedData.card.qr_token);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          {user?.role === 'merchant_owner' ? (
            <Link to="/merchant" className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" /> Volver al Panel
            </Link>
          ) : (
            <span className="text-sm font-semibold">{business?.name} · Caja</span>
          )}
          <button onClick={logout} className="text-xs text-slate-400 hover:text-white cursor-pointer">
            Cerrar sesión
          </button>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <h1 className="text-base font-semibold mb-3 flex items-center gap-2">
            <ScanLine className="w-5 h-5 text-emerald-400" /> Escanear Tarjeta del Cliente
          </h1>
          <div id="qr-reader" className="rounded-xl overflow-hidden bg-slate-950" />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupCard(manualToken);
            }}
            className="mt-4 flex gap-2"
          >
            <input
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="O pega el código de tarjeta (ly_...)"
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono"
            />
            <button type="submit" className="bg-slate-800 hover:bg-slate-700 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
              Buscar
            </button>
          </form>
        </div>

        {error && <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {feedback}
          </div>
        )}

        {scannedData && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Cliente identificado</div>
                <div className="text-lg font-bold">{scannedData.customer_name}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400">Saldo actual</div>
                <div className="text-2xl font-bold text-emerald-400">{scannedData.card.points_balance} pts</div>
              </div>
            </div>

            {/* Sumar Puntos */}
            <form onSubmit={handleEarn} className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Acreditar Puntos</div>
              {scannedData.business.earn_mode === 'amount' && (
                <input
                  type="number"
                  required
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`Monto de compra (1 pt cada ${scannedData.business.amount_step})`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              )}
              <button
                type="submit"
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                {scannedData.business.earn_mode === 'visit'
                  ? `Sumar +${scannedData.business.points_per_unit} punto(s) por visita`
                  : 'Calcular y Sumar Puntos'}
              </button>
            </form>

            {/* Canjear Beneficio */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Canjear Beneficio</div>
              <select
                value={selectedReward}
                onChange={(e) => setSelectedReward(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="">Selecciona un premio...</option>
                {scannedData.rewards.map((r) => (
                  <option
                    key={r.id}
                    value={r.id}
                    disabled={scannedData.card.points_balance < r.points_cost}
                  >
                    {r.title} ({r.points_cost} pts) {scannedData.card.points_balance < r.points_cost ? '— Puntos insuficientes' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedReward}
                onClick={handleRedeem}
                className="w-full bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-semibold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Gift className="w-4 h-4" /> Confirmar Canje
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}