import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  LayoutDashboard, Palette, Gift, Users, QrCode, ScanLine, LogOut, Upload,
  AlertTriangle, CheckCircle2, Copy, ExternalLink, Sparkles, Power,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getContrastRatio } from '../utils/contrast';

const COLOR_PRESETS = [
  { name: 'Obsidiana & Esmeralda', bg: '#0F172A', text: '#F8FAFC', accent: '#10B981' },
  { name: 'Café & Crema', bg: '#291D18', text: '#FAF5F0', accent: '#F59E0B' },
  { name: 'Azul Real & Cian', bg: '#0C1E3E', text: '#FFFFFF', accent: '#38BDF8' },
  { name: 'Blanco Minimalista', bg: '#F8FAFC', text: '#0F172A', accent: '#059669' },
  { name: 'Borgoña & Dorado', bg: '#3B0D1D', text: '#FFF1F2', accent: '#FBBF24' },
];

export default function MerchantDashboard() {
  const { business, setBusiness, logout } = useAuth();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [form, setForm] = useState(null);
  const [rewards, setRewards] = useState([]);
  const [cashiers, setCashiers] = useState([]);
  const [newReward, setNewReward] = useState({ title: '', description: '', points_cost: 50 });
  const [newCashier, setNewCashier] = useState({ full_name: '', username: '', password: '' });
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const notify = (text) => {
    setToast(text);
    setTimeout(() => setToast(''), 3500);
  };

  useEffect(() => {
    if (business) {
      setForm({
        name: business.name,
        logo_url: business.logo_url || '',
        card_bg_color: business.card_bg_color,
        card_text_color: business.card_text_color,
        card_accent_color: business.card_accent_color,
        program_type: business.program_type || 'points',
        stamps_goal: business.stamps_goal || 10,
        earn_mode: business.earn_mode,
        points_per_unit: business.points_per_unit,
        amount_step: Number(business.amount_step),
        verification_mode: business.verification_mode,
      });
      apiRequest('/api/merchant/overview').then(setOverview);
      apiRequest('/api/merchant/rewards').then(setRewards);
      apiRequest('/api/merchant/cashiers').then(setCashiers);
    }
  }, [business]);

  if (!form) return null;

  const contrast = getContrastRatio(form.card_bg_color, form.card_text_color);
  const publicJoinUrl = `${window.location.origin}/c/${business.slug}`;

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const updated = await apiRequest('/api/merchant/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setBusiness(updated);
      notify('Diseño y reglas guardados');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiRequest('/api/merchant/logo', { method: 'POST', body: fd });
      setForm({ ...form, logo_url: res.logo_url });
      setBusiness({ ...business, logo_url: res.logo_url });
      notify('Logo actualizado');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddReward = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const created = await apiRequest('/api/merchant/rewards', {
        method: 'POST',
        body: JSON.stringify(newReward),
      });
      setRewards([...rewards, created].sort((a, b) => a.points_cost - b.points_cost));
      setNewReward({ title: '', description: '', points_cost: 50 });
      notify('Beneficio agregado al catálogo');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleReward = async (id) => {
    const updated = await apiRequest(`/api/merchant/rewards/${id}/toggle`, { method: 'PATCH' });
    setRewards(rewards.map((r) => (r.id === id ? updated : r)));
  };

  const handleAddCashier = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const created = await apiRequest('/api/merchant/cashiers', {
        method: 'POST',
        body: JSON.stringify(newCashier),
      });
      setCashiers([...cashiers, created]);
      setNewCashier({ full_name: '', username: '', password: '' });
      notify('Cajero habilitado');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleCashier = async (id) => {
    const updated = await apiRequest(`/api/merchant/cashiers/${id}/toggle`, { method: 'PATCH' });
    setCashiers(cashiers.map((c) => (c.id === id ? updated : c)));
  };

  const navItems = [
    { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
    { id: 'brand', label: 'Diseño y Reglas', icon: Palette },
    { id: 'rewards', label: 'Beneficios', icon: Gift },
    { id: 'cashiers', label: 'Equipo / Cajeros', icon: Users },
    { id: 'qr', label: 'QR de Mostrador', icon: QrCode },
  ];

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col md:flex-row">
      {/* Sidebar fijo en escritorio */}
      <aside className="w-full md:w-64 bg-slate-900/70 border-b md:border-b-0 md:border-r border-slate-800/80 p-4 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex items-center gap-3 px-2 py-3 mb-4">
            {form.logo_url ? (
              <img src={form.logo_url} alt={business.name} className="w-10 h-10 rounded-xl object-cover bg-white" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center font-bold">
                {business.name[0]}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-semibold text-sm truncate">{business.name}</div>
              <div className="text-[11px] text-slate-400">Panel de Comercio</div>
            </div>
          </div>

          <Link
            to="/pos"
            className="w-full mb-5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/10 transition"
          >
            <ScanLine className="w-4 h-4" /> Abrir Escáner Caja
          </Link>

          <nav className="flex md:flex-col gap-1 overflow-x-auto">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => { setTab(id); setError(''); }}
                className={`px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2.5 whitespace-nowrap transition cursor-pointer ${
                  tab === id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" /> {label}
              </button>
            ))}
          </nav>
        </div>

        <button
          onClick={logout}
          className="hidden md:flex items-center gap-2 px-3.5 py-2.5 text-sm text-slate-400 hover:text-white cursor-pointer"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </aside>

      {/* Área principal */}
      <main className="flex-1 p-6 md:p-8 max-w-6xl">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-slate-900 border border-emerald-500/40 text-emerald-300 px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 text-sm">
            <CheckCircle2 className="w-4 h-4" /> {toast}
          </div>
        )}
        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        {/* TAB 1: RESUMEN */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div>
              <h1 className="text-xl font-bold">Resumen de Fidelización</h1>
              <p className="text-xs text-slate-400 mt-0.5">Actividad reciente de tus clientes y movimientos en caja</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
                <div className="text-xs text-slate-400">Clientes afiliados</div>
                <div className="text-3xl font-bold mt-1">{overview.total_cards}</div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
                <div className="text-xs text-slate-400">
                  {form.program_type === 'stamps' ? 'Sellos entregados' : 'Puntos entregados'}
                </div>
                <div className="text-3xl font-bold text-emerald-400 mt-1">+{overview.total_earned}</div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
                <div className="text-xs text-slate-400">
                  {form.program_type === 'stamps' ? 'Sellos canjeados' : 'Puntos canjeados'}
                </div>
                <div className="text-3xl font-bold text-indigo-400 mt-1">{overview.total_redeemed}</div>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
              <h2 className="text-sm font-semibold mb-4">Últimos movimientos</h2>
              {overview.recent_transactions.length === 0 ? (
                <p className="text-xs text-slate-400">Aún no hay movimientos registrados. Comparte tu QR de mostrador para empezar.</p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {overview.recent_transactions.map((tx) => (
                    <div key={tx.id} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium">{tx.customer_name}</span>
                        <span className="text-xs text-slate-400 block">
                          {tx.note || (tx.tx_type === 'earn' ? 'Acreditación registrada' : 'Canje de premio')}
                        </span>
                      </div>
                      <span className={`font-bold ${tx.tx_type === 'earn' ? 'text-emerald-400' : 'text-indigo-400'}`}>
                        {tx.tx_type === 'earn' ? `+${tx.points}` : `-${tx.points}`}{' '}
                        {form.program_type === 'stamps' ? 'sellos' : 'pts'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: DISEÑO Y REGLAS */}
        {tab === 'brand' && (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-8 items-start">
            <form onSubmit={handleSaveSettings} className="xl:col-span-3 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6">
              <div>
                <h1 className="text-lg font-bold">Personaliza tu Tarjeta Digital</h1>
                <p className="text-xs text-slate-400">Elige una paleta rápida o ajusta los colores exactos de tu marca</p>
              </div>

              {/* Paletas de 1 clic */}
              <div>
                <label className="text-xs text-slate-400 flex items-center gap-1.5 mb-2">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Combinaciones recomendadas
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => setForm({ ...form, card_bg_color: p.bg, card_text_color: p.text, card_accent_color: p.accent })}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-xs cursor-pointer"
                    >
                      <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ backgroundColor: p.bg }} />
                      <span className="w-3.5 h-3.5 rounded-full -ml-2.5 border border-white/20" style={{ backgroundColor: p.accent }} />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Logo y Colores */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Logo</label>
                  <label className="w-full h-10 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Subir PNG/JPG
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="hidden" />
                  </label>
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Fondo</label>
                  <input type="color" value={form.card_bg_color} onChange={(e) => setForm({ ...form, card_bg_color: e.target.value })} className="w-full h-10 rounded-xl bg-slate-950 border border-slate-800 p-1 cursor-pointer" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Texto</label>
                  <input type="color" value={form.card_text_color} onChange={(e) => setForm({ ...form, card_text_color: e.target.value })} className="w-full h-10 rounded-xl bg-slate-950 border border-slate-800 p-1 cursor-pointer" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Acento</label>
                  <input type="color" value={form.card_accent_color} onChange={(e) => setForm({ ...form, card_accent_color: e.target.value })} className="w-full h-10 rounded-xl bg-slate-950 border border-slate-800 p-1 cursor-pointer" />
                </div>
              </div>

              {contrast < 4.5 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Contraste bajo ({contrast}:1). Aumenta la diferencia entre fondo y texto para que se lea bien en el celular.
                </div>
              )}

              <hr className="border-slate-800" />

              {/* Selector Principal: ¿Puntos o Sellos? */}
              <div>
                <h2 className="text-sm font-semibold mb-3">1. Tipo de Tarjeta de Fidelidad</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, program_type: 'stamps', earn_mode: 'visit' })}
                    className={`p-4 rounded-xl border text-left cursor-pointer transition ${
                      form.program_type === 'stamps' ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <div className="font-semibold text-sm">Tarjeta de Sellos (Cuponera)</div>
                    <div className="text-xs text-slate-400 mt-1">Ej. Junta 10 sellos y gana el 11° gratis. Ideal para cafés, barberías y comidas rápidas.</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, program_type: 'points', earn_mode: 'amount' })}
                    className={`p-4 rounded-xl border text-left cursor-pointer transition ${
                      form.program_type === 'points' ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <div className="font-semibold text-sm">Acumulación de Puntos</div>
                    <div className="text-xs text-slate-400 mt-1">Ej. 1 punto cada Gs. 10.000 para canjear por premios escalonados.</div>
                  </button>
                </div>
              </div>

              {/* Configuración específica según Puntos o Sellos */}
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  2. Reglas de {form.program_type === 'stamps' ? 'Sellos' : 'Puntos'}
                </h3>

                {form.program_type === 'stamps' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-400">Cantidad de sellos para llenar la tarjeta</label>
                      <input
                        type="number"
                        min={2}
                        max={30}
                        value={form.stamps_goal}
                        onChange={(e) => setForm({ ...form, stamps_goal: Number(e.target.value) })}
                        className="w-full mt-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">Sellos base por visita</label>
                      <input
                        type="number"
                        min={1}
                        value={form.points_per_unit}
                        onChange={(e) => setForm({ ...form, points_per_unit: Number(e.target.value) })}
                        className="w-full mt-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { id: 'amount', title: 'Por Monto', desc: 'Calcula según el ticket' },
                        { id: 'visit', title: 'Fijo por Visita', desc: 'Mismos pts por compra' },
                        { id: 'manual', title: 'Manual en Caja', desc: 'El cajero escribe los pts' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setForm({ ...form, earn_mode: m.id })}
                          className={`p-3 rounded-xl border text-left cursor-pointer ${
                            form.earn_mode === m.id ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800 bg-slate-900'
                          }`}
                        >
                          <div className="font-semibold text-xs">{m.title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{m.desc}</div>
                        </button>
                      ))}
                    </div>

                    {form.earn_mode !== 'manual' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs text-slate-400">Puntos a otorgar</label>
                          <input
                            type="number"
                            min={1}
                            value={form.points_per_unit}
                            onChange={(e) => setForm({ ...form, points_per_unit: Number(e.target.value) })}
                            className="w-full mt-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                          />
                        </div>
                        {form.earn_mode === 'amount' && (
                          <div>
                            <label className="text-xs text-slate-400">Por cada cuánto consumo (Gs.)</label>
                            <input
                              type="number"
                              min={1}
                              value={form.amount_step}
                              onChange={(e) => setForm({ ...form, amount_step: Number(e.target.value) })}
                              className="w-full mt-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1.5">Método de registro del cliente</label>
                <select
                  value={form.verification_mode}
                  onChange={(e) => setForm({ ...form, verification_mode: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="phone">Teléfono celular + PIN de 4 dígitos</option>
                  <option value="email_otp">Correo electrónico + Código de verificación OTP</option>
                </select>
              </div>

              <button type="submit" className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-3 rounded-xl text-sm cursor-pointer">
                Guardar Diseño y Reglas
              </button>
            </form>

            {/* Marco realista de teléfono con la tarjeta */}
            <div className="xl:col-span-2 flex flex-col items-center">
              <span className="text-xs text-slate-400 mb-3">Vista previa en el celular del cliente</span>
              <div className="w-[300px] bg-slate-900 border-[6px] border-slate-800 rounded-[2.5rem] p-4 shadow-2xl">
                <div className="w-20 h-1.5 bg-slate-800 rounded-full mx-auto mb-4" />
                <div
                  className="rounded-2xl p-5 shadow-lg transition-colors"
                  style={{ backgroundColor: form.card_bg_color, color: form.card_text_color }}
                >
                  <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-2.5">
                      {form.logo_url ? (
                        <img src={form.logo_url} alt="Logo" className="w-9 h-9 rounded-full object-cover bg-white" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center font-bold text-sm">
                          {form.name[0]}
                        </div>
                      )}
                      <span className="font-semibold text-sm">{form.name}</span>
                    </div>
                    <span className="text-[9px] uppercase tracking-widest opacity-70">PASS</span>
                  </div>

                  {form.program_type === 'stamps' ? (
                    <div className="mb-5">
                      <div className="flex justify-between text-[11px] opacity-80 mb-2">
                        <span>Sellos acumulados</span>
                        <span className="font-bold">4 / {form.stamps_goal}</span>
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        {Array.from({ length: Math.min(form.stamps_goal, 15) }).map((_, i) => {
                          const filled = i < 4;
                          return (
                            <div
                              key={i}
                              className="aspect-square rounded-full flex items-center justify-center text-xs font-bold border transition"
                              style={{
                                backgroundColor: filled ? form.card_accent_color : 'rgba(255,255,255,0.08)',
                                borderColor: filled ? form.card_accent_color : 'rgba(255,255,255,0.2)',
                                color: filled ? '#05070e' : 'inherit',
                              }}
                            >
                              {filled ? '✓' : i + 1}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="mb-5">
                      <div className="text-[11px] opacity-75">Tus puntos</div>
                      <div className="text-4xl font-extrabold" style={{ color: form.card_accent_color }}>
                        120 <span className="text-sm font-normal opacity-80">pts</span>
                      </div>
                    </div>
                  )}

                  <div className="bg-white p-3 rounded-xl flex flex-col items-center">
                    <QRCodeSVG value="preview-pass" size={120} />
                    <span className="text-[9px] text-slate-500 font-mono mt-1.5">CLIENTE EJEMPLO</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: BENEFICIOS */}
        {tab === 'rewards' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <form onSubmit={handleAddReward} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-3 h-fit">
              <h2 className="font-semibold text-base">Agregar Beneficio</h2>
              <p className="text-xs text-slate-400">
                Define qué premios pueden canjear tus clientes según sus {form.program_type === 'stamps' ? 'sellos' : 'puntos'}.
              </p>
              <input
                required
                placeholder="Ej. Café Americano Gratis"
                value={newReward.title}
                onChange={(e) => setNewReward({ ...newReward, title: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                placeholder="Condición o detalle (opcional)"
                value={newReward.description}
                onChange={(e) => setNewReward({ ...newReward, description: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <div>
                <label className="text-xs text-slate-400">
                  {form.program_type === 'stamps' ? 'Sellos requeridos' : 'Costo en puntos'}
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={newReward.points_cost}
                  onChange={(e) => setNewReward({ ...newReward, points_cost: Number(e.target.value) })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer">
                Guardar Beneficio
              </button>
            </form>

            <div className="md:col-span-2 space-y-3">
              {rewards.length === 0 && (
                <div className="bg-slate-900/50 border border-dashed border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
                  Todavía no cargaste beneficios. Crea el primero desde el formulario de la izquierda.
                </div>
              )}
              {rewards.map((r) => (
                <div key={r.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{r.title}</span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">
                        {r.points_cost} {form.program_type === 'stamps' ? 'sellos' : 'pts'}
                      </span>
                    </div>
                    {r.description && <p className="text-xs text-slate-400 mt-0.5">{r.description}</p>}
                  </div>
                  <button
                    onClick={() => handleToggleReward(r.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                      r.is_active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {r.is_active ? 'Activo' : 'Pausado'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: CAJEROS */}
        {tab === 'cashiers' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <form onSubmit={handleAddCashier} autoComplete="off" className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-3 h-fit">
              <h2 className="font-semibold text-base">Nuevo Cajero</h2>
              <p className="text-xs text-slate-400">Acceso restringido únicamente al escáner de puntos y canjes.</p>
              <input
                required
                placeholder="Nombre del empleado"
                value={newCashier.full_name}
                onChange={(e) => setNewCashier({ ...newCashier, full_name: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                required
                autoComplete="new-username"
                placeholder="Usuario (ej. caja_turno1)"
                value={newCashier.username}
                onChange={(e) => setNewCashier({ ...newCashier, username: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="Contraseña (mín. 8 car., Mayús y Núm)"
                value={newCashier.password}
                onChange={(e) => setNewCashier({ ...newCashier, password: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button type="submit" className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer">
                Crear Usuario Cajero
              </button>
            </form>

            <div className="md:col-span-2 space-y-3">
              {cashiers.map((c) => (
                <div key={c.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <div className="font-semibold">{c.full_name}</div>
                    <div className="text-xs text-slate-400 font-mono">@{c.username}</div>
                  </div>
                  <button
                    onClick={() => handleToggleCashier(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                      c.is_active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" /> {c.is_active ? 'Habilitado' : 'Bloqueado'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: QR DE MOSTRADOR */}
        {tab === 'qr' && (
          <div className="max-w-md mx-auto bg-slate-900/80 border border-slate-800 rounded-3xl p-8 text-center space-y-5">
            <h2 className="text-lg font-bold">QR de Afiliación para Mostrador</h2>
            <p className="text-xs text-slate-400">
              Coloca este QR cerca de la caja. Cuando un cliente lo escanee con su celular, obtendrá su tarjeta al instante.
            </p>
            <div className="bg-white p-6 rounded-2xl inline-block shadow-lg">
              <QRCodeSVG value={publicJoinUrl} size={210} />
            </div>
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs">
              <span className="truncate font-mono text-emerald-400 flex-1 text-left">{publicJoinUrl}</span>
              <button
                onClick={() => { navigator.clipboard.writeText(publicJoinUrl); notify('Enlace copiado'); }}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Copiar enlace"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <a href={publicJoinUrl} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200">
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}