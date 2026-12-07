import { useState, useEffect } from 'react';
import {
  Store, Plus, LogOut, ExternalLink, CreditCard, Search, Power, KeyRound, Eye, EyeOff, X, Activity,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboard() {
  const { logout } = useAuth();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPwd, setNewPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [form, setForm] = useState({
    name: '',
    slug: '',
    owner_name: '',
    owner_username: '',
    owner_password: '',
  });
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const notify = (t) => {
    setToast(t);
    setTimeout(() => setToast(''), 3500);
  };

  const loadBusinesses = () => {
    apiRequest('/api/admin/businesses').then(setItems).catch(console.error);
  };

  useEffect(() => {
    loadBusinesses();
  }, []);

  const handleNameChange = (val) => {
    const slug = val
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    setForm({ ...form, name: val, slug });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/businesses', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      notify(`Comercio "${form.name}" dado de alta`);
      setForm({ name: '', slug: '', owner_name: '', owner_username: '', owner_password: '' });
      setShowCreateModal(false);
      loadBusinesses();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleStatus = async (bizId) => {
    await apiRequest(`/api/admin/businesses/${bizId}/toggle`, { method: 'PATCH' });
    loadBusinesses();
    notify('Estado del comercio actualizado');
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest(`/api/admin/businesses/${resetTarget.id}/reset-owner-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password: newPwd }),
      });
      notify(`Contraseña actualizada para ${resetTarget.name}`);
      setResetTarget(null);
      setNewPwd('');
    } catch (err) {
      setError(err.message);
    }
  };

  const filtered = items.filter(
    ({ business: b, owner_username }) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.slug.toLowerCase().includes(search.toLowerCase()) ||
      (owner_username || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalCards = items.reduce((acc, i) => acc + i.total_cards, 0);
  const totalTx = items.reduce((acc, i) => acc + i.total_transactions, 0);

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <span className="font-semibold block leading-none">LoyaltyCloud Admin</span>
            <span className="text-[11px] text-slate-400">Gestión central de comercios</span>
          </div>
        </div>
        <button onClick={logout} className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5 cursor-pointer">
          <LogOut className="w-4 h-4" /> Salir
        </button>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 border border-emerald-500/40 text-emerald-300 px-4 py-3 rounded-xl shadow-xl text-sm">
          {toast}
        </div>
      )}

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {/* Métricas globales */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-5">
            <div className="text-xs text-slate-400 flex items-center gap-1.5"><Store className="w-3.5 h-3.5 text-emerald-400" /> Comercios activos</div>
            <div className="text-3xl font-bold mt-1">{items.filter((i) => i.business.is_active).length} <span className="text-sm font-normal text-slate-500">/ {items.length}</span></div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-5">
            <div className="text-xs text-slate-400 flex items-center gap-1.5"><CreditCard className="w-3.5 h-3.5 text-emerald-400" /> Tarjetas emitidas</div>
            <div className="text-3xl font-bold mt-1">{totalCards}</div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-5">
            <div className="text-xs text-slate-400 flex items-center gap-1.5"><Activity className="w-3.5 h-3.5 text-emerald-400" /> Movimientos totales</div>
            <div className="text-3xl font-bold mt-1">{totalTx}</div>
          </div>
        </div>

        {/* Barra de búsqueda + Botón Nuevo Comercio */}
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por comercio, slug o usuario..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            onClick={() => { setError(''); setShowPwd(false); setShowCreateModal(true); }}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Nuevo Comercio
          </button>
        </div>

        {/* Tabla / Tarjetas de Comercios */}
        <div className="space-y-3">
          {filtered.map(({ business: b, owner_name, owner_username, total_cards, total_transactions }) => (
            <div
              key={b.id}
              className={`bg-slate-900/80 border rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                b.is_active ? 'border-slate-800/80' : 'border-red-900/40 opacity-65'
              }`}
            >
              <div className="flex items-center gap-4">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg overflow-hidden border border-white/10 shrink-0"
                  style={{ backgroundColor: b.card_bg_color, color: b.card_text_color }}
                >
                  {b.logo_url ? <img src={b.logo_url} alt={b.name} className="w-full h-full object-cover" /> : b.name[0]}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base">{b.name}</h3>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${b.is_active ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                      {b.is_active ? 'Activo' : 'Suspendido'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Dueño: <span className="text-slate-200">{owner_name}</span> (<span className="font-mono text-emerald-400">@{owner_username}</span>) · URL: <span className="font-mono">/c/{b.slug}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 self-end sm:self-center">
                <div className="text-right mr-2">
                  <div className="text-sm font-semibold">{total_cards} tarjetas</div>
                  <div className="text-[11px] text-slate-400">{total_transactions} operaciones</div>
                </div>
                <button
                  onClick={() => { setResetTarget(b); setNewPwd(''); setError(''); }}
                  title="Restablecer contraseña del dueño"
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleToggleStatus(b.id)}
                  title={b.is_active ? 'Suspender comercio' : 'Reactivar comercio'}
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <Power className={`w-4 h-4 ${b.is_active ? 'text-emerald-400' : 'text-red-400'}`} />
                </button>
                <a
                  href={`/c/${b.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Ver portal público del cliente"
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* Modal Alta de Comercio (con autoComplete="off" para evitar que rellene tu usuario admin) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Dar de alta nuevo comercio</h2>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">{error}</div>}

            <form onSubmit={handleCreate} autoComplete="off" className="space-y-3">
              <div>
                <label className="text-xs text-slate-400">Nombre comercial</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Ej. Café Central"
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Enlace público (Slug)</label>
                <input
                  required
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-emerald-400"
                />
              </div>
              <hr className="border-slate-800" />
              <div>
                <label className="text-xs text-slate-400">Nombre del dueño</label>
                <input
                  required
                  value={form.owner_name}
                  onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                  placeholder="Ej. Carlos Gómez"
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Usuario del comercio</label>
                <input
                  required
                  autoComplete="new-username"
                  value={form.owner_username}
                  onChange={(e) => setForm({ ...form, owner_username: e.target.value })}
                  placeholder="ej. cafecentral"
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Contraseña (mín. 8 car., mayús, minús y número)</label>
                <div className="relative mt-1">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={form.owner_password}
                    onChange={(e) => setForm({ ...form, owner_password: e.target.value })}
                    placeholder="Ej. Cafe2026!"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 pr-10 py-2.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button type="submit" className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer">
                Crear Comercio
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Resetear Contraseña */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">Nueva clave para {resetTarget.name}</h2>
              <button onClick={() => setResetTarget(null)} className="text-slate-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">{error}</div>}
            <form onSubmit={handleResetPassword} className="space-y-3">
              <input
                type="text"
                required
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="Ej. NuevaClave2026"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button type="submit" className="w-full bg-emerald-500 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer">
                Actualizar Contraseña
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}