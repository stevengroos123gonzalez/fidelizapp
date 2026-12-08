import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Store, Plus, LogOut, ExternalLink, CreditCard, Search, Power, KeyRound, Eye, EyeOff, X, Activity,
  ChevronDown, ChevronLeft, ChevronRight, Download, Users, Gift, Award, Shield, CheckCircle2,
  AlertTriangle, Loader2, Pencil, BarChart3, Clock, Unlock,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import LogoutConfirmModal from '../components/LogoutConfirmModal';

const ROLE_BADGES = {
  merchant_owner: { label: 'Dueño', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25' },
  store_manager: { label: 'Admin Local', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/25' },
  supervisor: { label: 'Supervisor', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/25' },
  cashier: { label: 'Cajero', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/25' },
};

const AUDIT_LABELS = {
  LOGIN_SUCCESS: { label: 'Inicio de sesión exitoso', cls: 'bg-emerald-500/10 text-emerald-300' },
  LOGIN_FAILED_BAD_PASSWORD: { label: 'Contraseña incorrecta', cls: 'bg-red-500/10 text-red-300' },
  LOGIN_FAILED_UNKNOWN_USER: { label: 'Usuario inexistente', cls: 'bg-red-500/10 text-red-300' },
  BUSINESS_CREATED: { label: 'Alta de comercio', cls: 'bg-emerald-500/15 text-emerald-300' },
  BUSINESS_UPDATED_ADMIN: { label: 'Comercio editado (Admin)', cls: 'bg-sky-500/10 text-sky-300' },
  BUSINESS_STATUS_TOGGLED: { label: 'Estado de comercio cambiado', cls: 'bg-amber-500/15 text-amber-300' },
  OWNER_PASSWORD_RESET: { label: 'Clave de dueño restablecida', cls: 'bg-amber-500/15 text-amber-300' },
  ADMIN_USER_PASSWORD_RESET: { label: 'Clave de usuario restablecida', cls: 'bg-amber-500/15 text-amber-300' },
  ADMIN_USER_TOGGLED: { label: 'Estado de usuario cambiado', cls: 'bg-amber-500/15 text-amber-300' },
  STAFF_CREATED: { label: 'Integrante de equipo creado', cls: 'bg-indigo-500/10 text-indigo-300' },
  STAFF_UPDATED: { label: 'Integrante actualizado', cls: 'bg-indigo-500/10 text-indigo-300' },
  STAFF_DELETED: { label: 'Integrante eliminado', cls: 'bg-red-500/10 text-red-300' },
  REWARD_CREATED: { label: 'Beneficio creado', cls: 'bg-emerald-500/10 text-emerald-300' },
  REWARD_UPDATED: { label: 'Beneficio editado', cls: 'bg-sky-500/10 text-sky-300' },
  REWARD_DELETED: { label: 'Beneficio eliminado', cls: 'bg-red-500/10 text-red-300' },
  POINTS_EARNED: { label: 'Acreditación en caja', cls: 'bg-emerald-500/10 text-emerald-300' },
  REWARD_REDEEMED: { label: 'Canje de beneficio', cls: 'bg-purple-500/10 text-purple-300' },
};

// Selector buscable estilo Select2 para Comercios
function BusinessSelect2({ items, value, onChange, placeholder = 'Buscar comercio, slug o dueño...' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selected = items.find((i) => i.business.id === value);
  const filtered = items.filter(({ business: b, owner_name, owner_username }) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      b.slug.toLowerCase().includes(q) ||
      (owner_name || '').toLowerCase().includes(q) ||
      (owner_username || '').toLowerCase().includes(q)
    );
  });

  return (
    <div ref={boxRef} className="relative w-full sm:w-80">
      <div
        onClick={() => setOpen((prev) => !prev)}
        className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          {selected ? (
            <span className="truncate text-slate-100 font-medium">
              {selected.business.name}{' '}
              <span className="text-slate-400 font-mono">(/c/{selected.business.slug})</span>
            </span>
          ) : (
            <span className="text-slate-400 truncate">{placeholder}</span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {selected && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setQuery('');
              }}
              className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="Limpiar filtro"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {open && (
        <div className="absolute z-40 mt-1.5 w-full bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-slate-800">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Escribe comercio, slug o @usuario..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/50">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
                setQuery('');
              }}
              className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-800/80 cursor-pointer flex items-center justify-between ${
                !value ? 'text-emerald-400 font-semibold bg-emerald-500/5' : 'text-slate-300'
              }`}
            >
              <span>Todos los comercios</span>
              <span className="text-[11px] text-slate-500">{items.length}</span>
            </button>

            {filtered.length === 0 ? (
              <div className="px-3.5 py-4 text-xs text-slate-500 text-center">
                Sin coincidencias para "{query}"
              </div>
            ) : (
              filtered.map(({ business: b, owner_username, total_cards }) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onChange(b.id);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-800/80 cursor-pointer flex items-center justify-between gap-2 ${
                    value === b.id ? 'bg-emerald-500/10 text-emerald-300' : 'text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate flex items-center gap-1.5">
                      <span>{b.name}</span>
                      {!b.is_active && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-red-500/15 text-red-400">Susp.</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      @{owner_username} · /c/{b.slug}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">
                    {total_cards} tarj.
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('businesses'); // 'businesses' | 'reports' | 'audit'
  const [items, setItems] = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  // Filtros y Paginación de Comercios
  const [selectedBizFilter, setSelectedBizFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'suspended'
  const [programFilter, setProgramFilter] = useState('all'); // 'all' | 'stamps' | 'points'
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'cards' | 'tx' | 'inactive'
  const [bizPage, setBizPage] = useState(1);
  const [bizPageSize, setBizPageSize] = useState(6);

  // Modales Crear / Editar Comercio
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [creatingBiz, setCreatingBiz] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    owner_name: '',
    owner_username: '',
    owner_password: '',
  });

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', slug: '', owner_name: '', owner_username: '' });
  const [confirmEditOpen, setConfirmEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal Confirmar Suspender / Reactivar Comercio
  const [toggleTarget, setToggleTarget] = useState(null);
  const [togglingBiz, setTogglingBiz] = useState(false);

  // Modal Resetear Contraseña (sirve para dueño o cualquier integrante)
  const [resetTarget, setResetTarget] = useState(null); // { id, name, username, isOwner }
  const [newPwd, setNewPwd] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resettingPwd, setResettingPwd] = useState(false);

  // Modal Ficha 360° de Comercio (con buscador y paginación interna)
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailSubTab, setDetailSubTab] = useState('staff'); // 'staff' | 'rewards' | 'cards' | 'transactions'
  const [detailSearch, setDetailSearch] = useState('');
  const [detailPage, setDetailPage] = useState(1);
  const [togglingUserId, setTogglingUserId] = useState(null);
  const DETAIL_PAGE_SIZE = 6;

  // Auditoría de Seguridad
  const [auditBizFilter, setAuditBizFilter] = useState('');
  const [auditCategory, setAuditCategory] = useState('all');
  const [auditPage, setAuditPage] = useState(1);
  const [auditData, setAuditData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Toast superior + Logout Modal
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const toastTimerRef = useRef(null);

  const notify = (text) => {
    setToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 4000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const loadBusinesses = useCallback(() => {
    setLoadingList(true);
    apiRequest('/api/admin/businesses')
      .then(setItems)
      .catch((err) => setError(err.message))
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    loadBusinesses();
  }, [loadBusinesses]);

  // Cargar Auditoría
  const loadAuditLogs = useCallback(() => {
    if (activeTab !== 'audit') return;
    setLoadingAudit(true);
    const params = new URLSearchParams({
      page: String(auditPage),
      page_size: '10',
    });
    if (auditBizFilter) params.set('business_id', auditBizFilter);
    if (auditCategory !== 'all') params.set('category', auditCategory);

    apiRequest(`/api/admin/audit-logs?${params.toString()}`)
      .then(setAuditData)
      .catch(console.error)
      .finally(() => setLoadingAudit(false));
  }, [activeTab, auditPage, auditBizFilter, auditCategory]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  // Abrir Ficha 360° de un Comercio
  const openBusinessDetail = async (bizId, initialTab = 'staff') => {
    setDetailSubTab(initialTab);
    setDetailSearch('');
    setDetailPage(1);
    setDetailModalOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const data = await apiRequest(`/api/admin/businesses/${bizId}/detail`);
      setDetailData(data);
    } catch (err) {
      setError(err.message);
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleStaffFromAdmin = async (targetUser) => {
    if (togglingUserId === targetUser.id) return;
    setTogglingUserId(targetUser.id);
    try {
      const res = await apiRequest(`/api/admin/users/${targetUser.id}/toggle`, { method: 'PATCH' });
      setDetailData((prev) =>
        prev
          ? {
              ...prev,
              staff: prev.staff.map((u) =>
                u.id === targetUser.id ? { ...u, is_active: res.is_active, is_locked: false } : u
              ),
            }
          : prev
      );
      loadBusinesses();
      notify(res.is_active ? `Usuario @${targetUser.username} activado` : `Usuario @${targetUser.username} suspendido`);
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleNameChange = (val) => {
    const slug = val
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    setForm({ ...form, name: val, slug });
  };

  // --- Alta de Comercio ---
  const handleRequestConfirmCreate = (e) => {
    e.preventDefault();
    if (creatingBiz) return;
    setError('');
    setConfirmCreateOpen(true);
  };

  const handleConfirmCreate = async () => {
    if (creatingBiz) return;
    setCreatingBiz(true);
    setError('');
    try {
      await apiRequest('/api/admin/businesses', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      notify(`Comercio "${form.name}" dado de alta correctamente`);
      setForm({ name: '', slug: '', owner_name: '', owner_username: '', owner_password: '' });
      setConfirmCreateOpen(false);
      setShowCreateModal(false);
      loadBusinesses();
    } catch (err) {
      setConfirmCreateOpen(false);
      setError(err.message);
    } finally {
      setCreatingBiz(false);
    }
  };

  // --- Edición de Comercio ---
  const openEditBusinessModal = (row) => {
    setEditTarget(row.business);
    setEditForm({
      name: row.business.name,
      slug: row.business.slug,
      owner_name: row.owner_name || '',
      owner_username: row.owner_username || '',
    });
    setError('');
  };

  const handleRequestConfirmEdit = (e) => {
    e.preventDefault();
    if (savingEdit) return;
    setError('');
    setConfirmEditOpen(true);
  };

  const handleConfirmEdit = async () => {
    if (!editTarget || savingEdit) return;
    setSavingEdit(true);
    setError('');
    try {
      await apiRequest(`/api/admin/businesses/${editTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      notify(`Comercio "${editForm.name}" actualizado`);
      setConfirmEditOpen(false);
      setEditTarget(null);
      loadBusinesses();
    } catch (err) {
      setConfirmEditOpen(false);
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  // --- Suspender / Reactivar Comercio ---
  const handleConfirmToggleStatus = async () => {
    if (!toggleTarget || togglingBiz) return;
    setTogglingBiz(true);
    setError('');
    try {
      await apiRequest(`/api/admin/businesses/${toggleTarget.id}/toggle`, { method: 'PATCH' });
      notify(
        toggleTarget.is_active
          ? `Comercio "${toggleTarget.name}" suspendido`
          : `Comercio "${toggleTarget.name}" reactivado`
      );
      setToggleTarget(null);
      loadBusinesses();
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingBiz(false);
    }
  };

  // --- Restablecer Contraseña ---
  const handleRequestConfirmReset = (e) => {
    e.preventDefault();
    if (resettingPwd) return;
    setError('');
    setConfirmResetOpen(true);
  };

  const handleConfirmResetPassword = async () => {
    if (!resetTarget || resettingPwd) return;
    setResettingPwd(true);
    setError('');
    try {
      const endpoint = resetTarget.isOwner
        ? `/api/admin/businesses/${resetTarget.id}/reset-owner-password`
        : `/api/admin/users/${resetTarget.id}/reset-password`;

      await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({ new_password: newPwd }),
      });
      notify(`Contraseña actualizada para ${resetTarget.name}`);
      setConfirmResetOpen(false);
      setResetTarget(null);
      setNewPwd('');
      loadBusinesses();
    } catch (err) {
      setConfirmResetOpen(false);
      setError(err.message);
    } finally {
      setResettingPwd(false);
    }
  };

  // --- Exportar Reporte CSV de Comercios ---
  const handleExportBusinessesCsv = (rowsToExport) => {
    const headers = [
      'Comercio',
      'Slug',
      'Estado',
      'Programa',
      'Dueno',
      'Usuario Dueno',
      'Equipo Total',
      'Beneficios Activos',
      'Beneficios Totales',
      'Tarjetas Emitidas',
      'Operaciones Totales',
      'Unidades Entregadas',
      'Unidades Canjeadas',
      'Ultima Actividad',
      'Fecha Alta',
    ];
    const csvLines = [
      headers.join(','),
      ...rowsToExport.map((r) => {
        const b = r.business;
        const lastAct = r.last_activity_at ? new Date(r.last_activity_at).toLocaleDateString('es-PY') : 'Sin actividad';
        const created = b.created_at ? new Date(b.created_at).toLocaleDateString('es-PY') : '';
        return [
          `"${b.name.replace(/"/g, '""')}"`,
          `"${b.slug}"`,
          b.is_active ? 'Activo' : 'Suspendido',
          b.program_type === 'stamps' ? 'Sellos' : 'Puntos',
          `"${(r.owner_name || '').replace(/"/g, '""')}"`,
          `"${r.owner_username || ''}"`,
          r.total_staff,
          r.active_rewards,
          r.total_rewards,
          r.total_cards,
          r.total_transactions,
          r.total_earned,
          r.total_redeemed,
          `"${lastAct}"`,
          `"${created}"`,
        ].join(',');
      }),
    ];

    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte_comercios_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(`Reporte CSV descargado (${rowsToExport.length} comercios)`);
  };

  const formatDate = (iso) => {
    if (!iso) return 'Sin actividad';
    try {
      return new Intl.DateTimeFormat('es-PY', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  const formatDateTime = (iso) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('es-PY', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  // Filtrado y ordenamiento de comercios
  const filteredBusinesses = items
    .filter((row) => {
      if (selectedBizFilter && row.business.id !== selectedBizFilter) return false;
      if (statusFilter === 'active' && !row.business.is_active) return false;
      if (statusFilter === 'suspended' && row.business.is_active) return false;
      if (programFilter !== 'all' && row.business.program_type !== programFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'cards') return b.total_cards - a.total_cards;
      if (sortBy === 'tx') return b.total_transactions - a.total_transactions;
      if (sortBy === 'inactive') {
        const tA = a.last_activity_at ? new Date(a.last_activity_at).getTime() : 0;
        const tB = b.last_activity_at ? new Date(b.last_activity_at).getTime() : 0;
        return tA - tB;
      }
      return 0; // 'recent' (ya viene ordenado por created_at desc desde backend)
    });

  const totalBizPages = Math.max(1, Math.ceil(filteredBusinesses.length / bizPageSize));
  const safeBizPage = Math.min(bizPage, totalBizPages);
  const paginatedBusinesses = filteredBusinesses.slice(
    (safeBizPage - 1) * bizPageSize,
    safeBizPage * bizPageSize
  );

  // KPIs Globales
  const activeBusinessesCount = items.filter((i) => i.business.is_active).length;
  const totalStaffAll = items.reduce((acc, i) => acc + (i.total_staff || 0), 0);
  const totalRewardsAll = items.reduce((acc, i) => acc + (i.total_rewards || 0), 0);
  const totalCardsAll = items.reduce((acc, i) => acc + (i.total_cards || 0), 0);
  const totalTxAll = items.reduce((acc, i) => acc + (i.total_transactions || 0), 0);

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100">
      {/* Notificación superior destacada */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-6 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-2rem)] max-w-md bg-slate-900/95 backdrop-blur-md border-2 border-emerald-500 text-white px-4 py-3.5 rounded-2xl shadow-[0_20px_50px_rgba(16,185,129,0.28)] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <span className="text-sm font-semibold text-slate-100 truncate">{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast('')}
            aria-label="Cerrar notificación"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Principal */}
      <header className="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base block leading-tight">LoyaltyCloud SuperAdmin</span>
              <span className="text-[11px] text-slate-400">
                Administración central de comercios, usuarios y reportes
              </span>
            </div>
          </div>

          {/* Navegación por pestañas */}
          <nav className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
            {[
              { id: 'businesses', label: 'Comercios', icon: Store },
              { id: 'reports', label: 'Reportes y Ranking', icon: BarChart3 },
              { id: 'audit', label: 'Auditoría y Seguridad', icon: Shield },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => { setActiveTab(id); setError(''); }}
                className={`px-3.5 py-2 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer transition ${
                  activeTab === id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-slate-800/60 cursor-pointer transition"
          >
            <LogOut className="w-4 h-4" /> Cerrar sesión
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-red-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPIs GLOBALES */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-emerald-400" /> Comercios activos
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold mt-1.5">
              {activeBusinessesCount}{' '}
              <span className="text-xs font-normal text-slate-500">/ {items.length}</span>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-400" /> Usuarios / Equipo
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-sky-400 mt-1.5">{totalStaffAll}</div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-emerald-400" /> Tarjetas emitidas
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 mt-1.5">{totalCardsAll}</div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-amber-400" /> Beneficios creados
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-400 mt-1.5">{totalRewardsAll}</div>
          </div>

          <div className="col-span-2 sm:col-span-1 bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-indigo-400" /> Movimientos totales
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-indigo-400 mt-1.5">{totalTxAll}</div>
          </div>
        </div>

        {/* =========================================================
            TAB 1: COMERCIOS Y OPERACIÓN
           ========================================================= */}
        {activeTab === 'businesses' && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-5">
            {/* Barra de herramientas con Select2, filtros, orden, CSV y alta */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <BusinessSelect2
                  items={items}
                  value={selectedBizFilter}
                  onChange={(val) => {
                    setSelectedBizFilter(val);
                    setBizPage(1);
                  }}
                />

                {/* Filtro Estado */}
                <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
                  {[
                    { id: 'all', label: 'Todos' },
                    { id: 'active', label: 'Activos' },
                    { id: 'suspended', label: 'Suspendidos' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setStatusFilter(st.id);
                        setBizPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition ${
                        statusFilter === st.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {/* Filtro Programa */}
                <select
                  value={programFilter}
                  onChange={(e) => {
                    setProgramFilter(e.target.value);
                    setBizPage(1);
                  }}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">Todos los esquemas</option>
                  <option value="stamps">Solo Sellos</option>
                  <option value="points">Solo Puntos</option>
                </select>

                {/* Ordenamiento */}
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setBizPage(1);
                  }}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
                >
                  <option value="recent">Orden: Más recientes</option>
                  <option value="cards">Orden: Más tarjetas</option>
                  <option value="tx">Orden: Más operaciones</option>
                  <option value="inactive">Orden: Menor actividad</option>
                </select>
              </div>

              <div className="flex items-center gap-2 self-start xl:self-auto">
                <button
                  type="button"
                  disabled={filteredBusinesses.length === 0}
                  onClick={() => handleExportBusinessesCsv(filteredBusinesses)}
                  className="bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-slate-200 font-medium px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer transition"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" /> Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setShowPwd(false);
                    setForm({ name: '', slug: '', owner_name: '', owner_username: '', owner_password: '' });
                    setShowCreateModal(true);
                  }}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/10 cursor-pointer transition"
                >
                  <Plus className="w-4 h-4" /> Nuevo Comercio
                </button>
              </div>
            </div>

            {/* Listado de Comercios */}
            {loadingList ? (
              <div className="py-12 text-center text-xs text-slate-400">Cargando comercios...</div>
            ) : paginatedBusinesses.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-800 rounded-2xl space-y-2">
                <Store className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs font-medium text-slate-300">No se encontraron comercios con esos filtros</p>
              </div>
            ) : (
              <div className="space-y-3">
                {paginatedBusinesses.map((row) => {
                  const {
                    business: b,
                    owner_name,
                    owner_username,
                    owner_locked,
                    total_staff,
                    total_rewards,
                    active_rewards,
                    total_cards,
                    total_transactions,
                    last_activity_at,
                  } = row;
                  const isStamps = b.program_type === 'stamps';

                  return (
                    <div
                      key={b.id}
                      className={`bg-slate-950/80 border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition ${
                        b.is_active ? 'border-slate-800 hover:border-slate-700' : 'border-red-900/50 opacity-75'
                      }`}
                    >
                      {/* Identidad del Comercio */}
                      <div className="flex items-start sm:items-center gap-4 min-w-0">
                        <div
                          className="w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg overflow-hidden border border-white/10 shrink-0"
                          style={{ backgroundColor: b.card_bg_color, color: b.card_text_color }}
                        >
                          {b.logo_url ? (
                            <img src={b.logo_url} alt={b.name} className="w-full h-full object-cover" />
                          ) : (
                            b.name[0]
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-base text-slate-100 truncate">{b.name}</h3>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                b.is_active
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-red-500/15 text-red-400'
                              }`}
                            >
                              {b.is_active ? 'Activo' : 'Suspendido'}
                            </span>
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                              {isStamps ? `Sellos (${b.stamps_goal})` : 'Puntos'}
                            </span>
                            {owner_locked && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" /> Cuenta bloqueada
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-400 truncate">
                            Dueño: <span className="text-slate-200 font-medium">{owner_name}</span> (
                            <span className="font-mono text-emerald-400">@{owner_username}</span>) · Portal:{' '}
                            <span className="font-mono text-slate-300">/c/{b.slug}</span>
                          </p>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                            <span>Alta: {formatDate(b.created_at)}</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Última mov.:{' '}
                              <span className={last_activity_at ? 'text-slate-300' : 'text-amber-400/80'}>
                                {formatDate(last_activity_at)}
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Métricas por Comercio + Acciones */}
                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-800/80">
                        <div className="grid grid-cols-4 gap-3 text-center bg-slate-900/90 border border-slate-800/80 rounded-xl px-3 py-2">
                          <button
                            type="button"
                            onClick={() => openBusinessDetail(b.id, 'staff')}
                            className="hover:text-sky-400 transition cursor-pointer"
                            title="Ver equipo del comercio"
                          >
                            <div className="text-xs font-bold text-slate-100">{total_staff}</div>
                            <div className="text-[10px] text-slate-400">Usuarios</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => openBusinessDetail(b.id, 'rewards')}
                            className="hover:text-amber-400 transition cursor-pointer"
                            title="Ver beneficios del comercio"
                          >
                            <div className="text-xs font-bold text-slate-100">
                              {active_rewards}/{total_rewards}
                            </div>
                            <div className="text-[10px] text-slate-400">Premios</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => openBusinessDetail(b.id, 'cards')}
                            className="hover:text-emerald-400 transition cursor-pointer"
                            title="Ver tarjetas emitidas"
                          >
                            <div className="text-xs font-bold text-emerald-400">{total_cards}</div>
                            <div className="text-[10px] text-slate-400">Tarjetas</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => openBusinessDetail(b.id, 'transactions')}
                            className="hover:text-indigo-400 transition cursor-pointer"
                            title="Ver últimos movimientos"
                          >
                            <div className="text-xs font-bold text-indigo-400">{total_transactions}</div>
                            <div className="text-[10px] text-slate-400">Movs.</div>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openBusinessDetail(b.id, 'staff')}
                            className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer transition"
                          >
                            Ficha 360°
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditBusinessModal(row)}
                            title="Editar datos del comercio y dueño"
                            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white cursor-pointer transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget({
                                id: b.id,
                                name: `${b.name} (@${owner_username})`,
                                isOwner: true,
                              });
                              setNewPwd('');
                              setError('');
                            }}
                            title="Restablecer contraseña del dueño"
                            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-300 cursor-pointer transition"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setToggleTarget(b)}
                            title={b.is_active ? 'Suspender comercio' : 'Reactivar comercio'}
                            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer transition"
                          >
                            <Power className={`w-4 h-4 ${b.is_active ? 'text-emerald-400' : 'text-red-400'}`} />
                          </button>
                          <a
                            href={`/c/${b.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir tarjeta pública del cliente"
                            className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Paginación de Comercios */}
            {filteredBusinesses.length > 0 && (
              <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400">
                <div className="flex items-center gap-3">
                  <span>
                    Mostrando <strong className="text-slate-200">{paginatedBusinesses.length}</strong> de{' '}
                    <strong className="text-slate-200">{filteredBusinesses.length}</strong> · Página{' '}
                    <strong className="text-slate-200">{safeBizPage}</strong> de{' '}
                    <strong className="text-slate-200">{totalBizPages}</strong>
                  </span>
                  <select
                    value={bizPageSize}
                    onChange={(e) => {
                      setBizPageSize(Number(e.target.value));
                      setBizPage(1);
                    }}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-300"
                  >
                    <option value={6}>6 / pág</option>
                    <option value={12}>12 / pág</option>
                    <option value={24}>24 / pág</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeBizPage <= 1}
                    onClick={() => setBizPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                  </button>
                  <button
                    type="button"
                    disabled={safeBizPage >= totalBizPages}
                    onClick={() => setBizPage((p) => Math.min(totalBizPages, p + 1))}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    Siguiente <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================
            TAB 2: REPORTES Y RANKING DE PLATAFORMA
           ========================================================= */}
        {activeTab === 'reports' && (() => {
          const maxCards = Math.max(1, ...items.map((i) => i.total_cards));
          const maxTx = Math.max(1, ...items.map((i) => i.total_transactions));
          const stampsCount = items.filter((i) => i.business.program_type === 'stamps').length;
          const pointsCount = items.length - stampsCount;

          const globalRoles = items.reduce(
            (acc, i) => {
              const bd = i.staff_breakdown || {};
              acc.merchant_owner += bd.merchant_owner || 0;
              acc.store_manager += bd.store_manager || 0;
              acc.supervisor += bd.supervisor || 0;
              acc.cashier += bd.cashier || 0;
              return acc;
            },
            { merchant_owner: 0, store_manager: 0, supervisor: 0, cashier: 0 }
          );

          const inactiveBusinesses = items.filter((i) => !i.last_activity_at && i.business.is_active);
          const avgCardsPerBiz = items.length ? (totalCardsAll / items.length).toFixed(1) : '0';
          const avgTxPerCard = totalCardsAll ? (totalTxAll / totalCardsAll).toFixed(1) : '0';

          return (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">Reportes Ejecutivos y Uso del SaaS</h2>
                  <p className="text-xs text-slate-400">
                    Métricas de adopción, rendimiento comparativo por comercio y alertas operativas
                  </p>
                </div>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={() => handleExportBusinessesCsv(items)}
                  className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer self-start sm:self-auto"
                >
                  <Download className="w-4 h-4" /> Descargar Reporte Completo (.CSV)
                </button>
              </div>

              {/* Indicadores de salud del SaaS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
                  <div className="text-xs text-slate-400">Promedio tarjetas / comercio</div>
                  <div className="text-3xl font-extrabold text-emerald-400 mt-1">{avgCardsPerBiz}</div>
                  <div className="text-[11px] text-slate-500 mt-1">Clientes afiliados por local</div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
                  <div className="text-xs text-slate-400">Frecuencia de uso / tarjeta</div>
                  <div className="text-3xl font-extrabold text-indigo-400 mt-1">{avgTxPerCard}x</div>
                  <div className="text-[11px] text-slate-500 mt-1">Operaciones promedio por cliente</div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
                  <div className="text-xs text-slate-400">Esquema preferido</div>
                  <div className="text-xl font-extrabold text-slate-100 mt-2">
                    {stampsCount} Sellos · {pointsCount} Puntos
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5">Distribución de configuración</div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
                  <div className="text-xs text-slate-400">Comercios sin movimientos</div>
                  <div className="text-3xl font-extrabold text-amber-400 mt-1">{inactiveBusinesses.length}</div>
                  <div className="text-[11px] text-slate-500 mt-1">Requieren seguimiento o onboarding</div>
                </div>
              </div>

              {/* Ranking de Comercios */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold">Ranking por Tarjetas Emitidas</h3>
                  <div className="space-y-3">
                    {[...items]
                      .sort((a, b) => b.total_cards - a.total_cards)
                      .slice(0, 8)
                      .map((r, idx) => {
                        const pct = Math.round((r.total_cards / maxCards) * 100);
                        return (
                          <div key={r.business.id} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium text-slate-200 truncate">
                                <span className="text-slate-500 font-mono mr-1.5">#{idx + 1}</span>
                                {r.business.name}
                              </span>
                              <span className="font-bold text-emerald-400 shrink-0">{r.total_cards} tarjetas</span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{ width: `${Math.max(pct, r.total_cards > 0 ? 4 : 0)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold">Ranking por Actividad en Caja</h3>
                  <div className="space-y-3">
                    {[...items]
                      .sort((a, b) => b.total_transactions - a.total_transactions)
                      .slice(0, 8)
                      .map((r, idx) => {
                        const pct = Math.round((r.total_transactions / maxTx) * 100);
                        return (
                          <div key={r.business.id} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium text-slate-200 truncate">
                                <span className="text-slate-500 font-mono mr-1.5">#{idx + 1}</span>
                                {r.business.name}
                              </span>
                              <span className="font-bold text-indigo-400 shrink-0">
                                {r.total_transactions} operaciones
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-indigo-500"
                                style={{ width: `${Math.max(pct, r.total_transactions > 0 ? 4 : 0)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* Desglose global de roles */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold">Distribución de Usuarios y Roles en la Plataforma</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(ROLE_BADGES).map(([roleKey, info]) => (
                    <div key={roleKey} className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${info.cls}`}>
                        {info.label}
                      </span>
                      <span className="text-2xl font-extrabold text-slate-100">{globalRoles[roleKey] || 0}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* =========================================================
            TAB 3: AUDITORÍA Y SEGURIDAD (ISO 27001)
           ========================================================= */}
        {activeTab === 'audit' && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Registro de Auditoría y Seguridad</h2>
                <p className="text-[11px] text-slate-400">
                  Trazabilidad de accesos, bloqueos, cambios de contraseña y operaciones ({auditData.total} eventos)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <BusinessSelect2
                  items={items}
                  value={auditBizFilter}
                  onChange={(val) => {
                    setAuditBizFilter(val);
                    setAuditPage(1);
                  }}
                  placeholder="Filtrar eventos por comercio..."
                />

                <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
                  {[
                    { id: 'all', label: 'Todos' },
                    { id: 'auth', label: 'Accesos' },
                    { id: 'failed', label: 'Fallidos' },
                    { id: 'security', label: 'Seguridad' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setAuditCategory(cat.id);
                        setAuditPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition ${
                        auditCategory === cat.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {loadingAudit ? (
              <div className="py-10 text-center text-xs text-slate-400">Cargando registros de auditoría...</div>
            ) : auditData.items.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-800 rounded-2xl text-xs text-slate-500">
                No hay eventos registrados para este filtro.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 font-medium">Evento</th>
                      <th className="py-2.5 px-3 font-medium">Comercio</th>
                      <th className="py-2.5 px-3 font-medium">Usuario</th>
                      <th className="py-2.5 px-3 font-medium hidden md:table-cell">IP</th>
                      <th className="py-2.5 px-3 font-medium text-right">Fecha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {auditData.items.map((ev) => {
                      const info = AUDIT_LABELS[ev.action] || {
                        label: ev.action,
                        cls: 'bg-slate-800 text-slate-300',
                      };
                      return (
                        <tr key={ev.id} className="hover:bg-slate-800/30 transition">
                          <td className="py-3 px-3">
                            <span className={`px-2.5 py-0.5 rounded-full font-medium ${info.cls}`}>
                              {info.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-200">{ev.business_name}</td>
                          <td className="py-3 px-3 text-slate-300">
                            {ev.actor_name}{' '}
                            {ev.actor_username && (
                              <span className="font-mono text-slate-500">(@{ev.actor_username})</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-400 hidden md:table-cell">{ev.ip_address}</td>
                          <td className="py-3 px-3 text-right text-slate-400 whitespace-nowrap">
                            {formatDateTime(ev.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {auditData.total_pages > 1 && (
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Página <strong className="text-slate-200">{auditData.page}</strong> de{' '}
                  <strong className="text-slate-200">{auditData.total_pages}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={auditData.page <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                  </button>
                  <button
                    type="button"
                    disabled={auditData.page >= auditData.total_pages}
                    onClick={() => setAuditPage((p) => Math.min(auditData.total_pages, p + 1))}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    Siguiente <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* =========================================================
          MODAL FICHA 360° DEL COMERCIO (Equipo, Beneficios, Tarjetas, Movimientos)
         ========================================================= */}
      {detailModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {detailData?.business && (
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center font-bold shrink-0"
                    style={{
                      backgroundColor: detailData.business.card_bg_color,
                      color: detailData.business.card_text_color,
                    }}
                  >
                    {detailData.business.name[0]}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-bold truncate">
                    {detailData?.business?.name || 'Cargando comercio...'}
                  </h2>
                  {detailData?.business && (
                    <p className="text-xs text-slate-400 font-mono truncate">
                      /c/{detailData.business.slug} ·{' '}
                      {detailData.business.program_type === 'stamps'
                        ? `Cuponera de ${detailData.business.stamps_goal} sellos`
                        : 'Acumulación de puntos'}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !detailData ? (
              <div className="py-16 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                <span>Consultando información del comercio...</span>
              </div>
            ) : (
              <>
                {/* Sub-navegación + Buscador interno */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                  <div className="flex flex-wrap gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
                    {[
                      { id: 'staff', label: `Equipo (${detailData.staff.length})`, icon: Users },
                      { id: 'rewards', label: `Beneficios (${detailData.rewards.length})`, icon: Gift },
                      {
                        id: 'cards',
                        label: `Tarjetas (${detailData.total_cards ?? detailData.cards.length})`,
                        icon: CreditCard,
                      },
                      {
                        id: 'transactions',
                        label: `Movimientos (${detailData.total_transactions ?? detailData.recent_transactions.length})`,
                        icon: Activity,
                      },
                    ].map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setDetailSubTab(id);
                          setDetailSearch('');
                          setDetailPage(1);
                        }}
                        className={`px-3 py-2 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer transition ${
                          detailSubTab === id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={detailSearch}
                      onChange={(e) => {
                        setDetailSearch(e.target.value);
                        setDetailPage(1);
                      }}
                      placeholder="Buscar en esta pestaña..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Contenido paginado de la Ficha */}
                {(() => {
                  const q = detailSearch.toLowerCase().trim();
                  const sourceList =
                    detailSubTab === 'staff'
                      ? detailData.staff.filter(
                          (u) =>
                            !q ||
                            u.full_name.toLowerCase().includes(q) ||
                            u.username.toLowerCase().includes(q)
                        )
                      : detailSubTab === 'rewards'
                        ? detailData.rewards.filter(
                            (r) =>
                              !q ||
                              r.title.toLowerCase().includes(q) ||
                              (r.description || '').toLowerCase().includes(q)
                          )
                        : detailSubTab === 'cards'
                          ? detailData.cards.filter(
                              (c) =>
                                !q ||
                                c.customer_name.toLowerCase().includes(q) ||
                                c.customer_phone.toLowerCase().includes(q) ||
                                c.qr_token.toLowerCase().includes(q)
                            )
                          : detailData.recent_transactions.filter(
                              (tx) =>
                                !q ||
                                tx.customer_name.toLowerCase().includes(q) ||
                                (tx.note || '').toLowerCase().includes(q) ||
                                (tx.processed_by || '').toLowerCase().includes(q)
                            );

                  const totalPages = Math.max(1, Math.ceil(sourceList.length / DETAIL_PAGE_SIZE));
                  const safePage = Math.min(detailPage, totalPages);
                  const pagedItems = sourceList.slice(
                    (safePage - 1) * DETAIL_PAGE_SIZE,
                    safePage * DETAIL_PAGE_SIZE
                  );

                  return (
                    <>
                      <div className="overflow-y-auto flex-1 pr-1 space-y-3">
                        {/* SUB-TAB 1: EQUIPO Y USUARIOS */}
                        {detailSubTab === 'staff' && (
                          <div className="space-y-2.5">
                            {pagedItems.length === 0 ? (
                              <p className="py-8 text-center text-xs text-slate-500">Sin resultados.</p>
                            ) : (
                              pagedItems.map((u) => {
                                const badge = ROLE_BADGES[u.role] || ROLE_BADGES.cashier;
                                const isToggling = togglingUserId === u.id;
                                return (
                                  <div
                                    key={u.id}
                                    className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                  >
                                    <div>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold text-sm text-slate-100">{u.full_name}</span>
                                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                                          {badge.label}
                                        </span>
                                        <span
                                          className={`text-[10px] px-2 py-0.5 rounded-full ${
                                            u.is_active ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                                          }`}
                                        >
                                          {u.is_active ? 'Activo' : 'Suspendido'}
                                        </span>
                                        {u.is_locked && (
                                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">
                                            Bloqueado por intentos
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-slate-400 font-mono mt-0.5">@{u.username}</div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setResetTarget({
                                            id: u.id,
                                            name: `${u.full_name} (@${u.username})`,
                                            isOwner: false,
                                          });
                                          setNewPwd('');
                                          setError('');
                                        }}
                                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <KeyRound className="w-3.5 h-3.5 text-amber-400" /> Cambiar clave
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isToggling}
                                        onClick={() => handleToggleStaffFromAdmin(u)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                                          u.is_active
                                            ? 'bg-red-500/10 text-red-300 hover:bg-red-500/20'
                                            : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                        }`}
                                      >
                                        {isToggling ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : u.is_locked ? (
                                          <Unlock className="w-3.5 h-3.5" />
                                        ) : (
                                          <Power className="w-3.5 h-3.5" />
                                        )}
                                        {u.is_locked ? 'Desbloquear' : u.is_active ? 'Suspender' : 'Activar'}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}

                        {/* SUB-TAB 2: BENEFICIOS DEL COMERCIO */}
                        {detailSubTab === 'rewards' && (
                          <div className="space-y-2.5">
                            {pagedItems.length === 0 ? (
                              <p className="py-8 text-center text-xs text-slate-500">Sin beneficios para mostrar.</p>
                            ) : (
                              pagedItems.map((r) => {
                                const unit = detailData.business.program_type === 'stamps' ? 'sellos' : 'pts';
                                return (
                                  <div
                                    key={r.id}
                                    className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                                        <Award className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="font-semibold text-sm text-slate-100 truncate">{r.title}</div>
                                        <div className="text-xs text-slate-400 truncate">
                                          {r.description || 'Sin descripción'}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400">
                                        {r.points_cost} {unit}
                                      </span>
                                      <span
                                        className={`text-[11px] px-2 py-0.5 rounded-full ${
                                          r.is_active ? 'bg-slate-800 text-slate-300' : 'bg-red-500/10 text-red-400'
                                        }`}
                                      >
                                        {r.is_active ? 'Activo' : 'Pausado'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}

                        {/* SUB-TAB 3: TARJETAS / CLIENTES AFILIADOS */}
                        {detailSubTab === 'cards' && (
                          <div className="overflow-x-auto border border-slate-800 rounded-2xl bg-slate-950">
                            {pagedItems.length === 0 ? (
                              <p className="py-8 text-center text-xs text-slate-500">Sin tarjetas para mostrar.</p>
                            ) : (
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                                    <th className="py-2.5 px-4">Cliente</th>
                                    <th className="py-2.5 px-4">Contacto</th>
                                    <th className="py-2.5 px-4">Token</th>
                                    <th className="py-2.5 px-4 text-right">Saldo</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/60">
                                  {pagedItems.map((c) => {
                                    const unit = detailData.business.program_type === 'stamps' ? 'sellos' : 'pts';
                                    return (
                                      <tr key={c.id} className="hover:bg-slate-900/60">
                                        <td className="py-2.5 px-4 font-medium text-slate-100">{c.customer_name}</td>
                                        <td className="py-2.5 px-4 font-mono text-slate-400">{c.customer_phone}</td>
                                        <td className="py-2.5 px-4 font-mono text-slate-500">{c.qr_token}</td>
                                        <td className="py-2.5 px-4 text-right font-bold text-emerald-400">
                                          {c.points_balance} {unit}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}

                        {/* SUB-TAB 4: MOVIMIENTOS */}
                        {detailSubTab === 'transactions' && (
                          <div className="overflow-x-auto border border-slate-800 rounded-2xl bg-slate-950">
                            {pagedItems.length === 0 ? (
                              <p className="py-8 text-center text-xs text-slate-500">Sin movimientos para mostrar.</p>
                            ) : (
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-500">
                                    <th className="py-2.5 px-4">Cliente</th>
                                    <th className="py-2.5 px-4">Detalle</th>
                                    <th className="py-2.5 px-4">Procesado por</th>
                                    <th className="py-2.5 px-4 text-right">Cantidad</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/60">
                                  {pagedItems.map((tx) => {
                                    const unit = detailData.business.program_type === 'stamps' ? 'sellos' : 'pts';
                                    const isEarn = tx.tx_type === 'earn';
                                    return (
                                      <tr key={tx.id} className="hover:bg-slate-900/60">
                                        <td className="py-2.5 px-4 font-medium text-slate-100">{tx.customer_name}</td>
                                        <td className="py-2.5 px-4 text-slate-300">{tx.note}</td>
                                        <td className="py-2.5 px-4 text-slate-400">{tx.processed_by}</td>
                                        <td
                                          className={`py-2.5 px-4 text-right font-bold ${
                                            isEarn ? 'text-emerald-400' : 'text-indigo-400'
                                          }`}
                                        >
                                          {isEarn ? `+${tx.points}` : `-${tx.points}`} {unit}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Barra de Paginación del Modal */}
                      {sourceList.length > 0 && (
                        <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 shrink-0">
                          <span>
                            Mostrando <strong className="text-slate-200">{pagedItems.length}</strong> de{' '}
                            <strong className="text-slate-200">{sourceList.length}</strong> · Página{' '}
                            <strong className="text-slate-200">{safePage}</strong> de{' '}
                            <strong className="text-slate-200">{totalPages}</strong>
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={safePage <= 1}
                              onClick={() => setDetailPage((p) => Math.max(1, p - 1))}
                              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                            </button>
                            <button
                              type="button"
                              disabled={safePage >= totalPages}
                              onClick={() => setDetailPage((p) => Math.min(totalPages, p + 1))}
                              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                            >
                              Siguiente <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL ALTA DE COMERCIO + CONFIRMACIÓN
         ========================================================= */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="font-bold text-base">Dar de alta nuevo comercio</h2>
              <button
                type="button"
                disabled={creatingBiz}
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRequestConfirmCreate} autoComplete="off" className="space-y-3">
              <div>
                <label className="text-xs text-slate-400">Nombre comercial</label>
                <input
                  required
                  disabled={creatingBiz}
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
                  disabled={creatingBiz}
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
                  disabled={creatingBiz}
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
                  disabled={creatingBiz}
                  autoComplete="new-username"
                  value={form.owner_username}
                  onChange={(e) => setForm({ ...form, owner_username: e.target.value.replace(/\s+/g, '') })}
                  placeholder="ej. cafecentral"
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Contraseña (mín. 8 car., mayús, minús y número)</label>
                <div className="relative mt-1">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    disabled={creatingBiz}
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
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={creatingBiz}
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingBiz}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Continuar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmCreateOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">¿Confirmar alta de comercio?</h3>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Comercio:</span>
                <span className="font-semibold text-slate-100">{form.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Slug:</span>
                <span className="font-mono text-emerald-400">/c/{form.slug}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Dueño:</span>
                <span className="text-slate-200">{form.owner_name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Usuario:</span>
                <span className="font-mono text-slate-200">@{form.owner_username}</span>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={creatingBiz}
                onClick={() => setConfirmCreateOpen(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Revisar
              </button>
              <button
                type="button"
                disabled={creatingBiz}
                onClick={handleConfirmCreate}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {creatingBiz ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creando...</span>
                  </>
                ) : (
                  'Sí, dar de alta'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL EDITAR COMERCIO + CONFIRMACIÓN
         ========================================================= */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="font-bold text-base">Editar Comercio y Dueño</h2>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditTarget(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRequestConfirmEdit} className="space-y-3">
              <div>
                <label className="text-xs text-slate-400">Nombre comercial</label>
                <input
                  required
                  disabled={savingEdit}
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Enlace público (Slug)</label>
                <input
                  required
                  disabled={savingEdit}
                  value={editForm.slug}
                  onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-emerald-400"
                />
              </div>
              <hr className="border-slate-800" />
              <div>
                <label className="text-xs text-slate-400">Nombre del dueño</label>
                <input
                  required
                  disabled={savingEdit}
                  value={editForm.owner_name}
                  onChange={(e) => setEditForm({ ...editForm, owner_name: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Usuario del dueño</label>
                <input
                  required
                  disabled={savingEdit}
                  value={editForm.owner_username}
                  onChange={(e) => setEditForm({ ...editForm, owner_username: e.target.value.replace(/\s+/g, '') })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditTarget(null)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmEditOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">¿Confirmar actualización?</h3>
            <p className="text-xs text-slate-300">
              Se actualizarán los datos de <strong className="text-white">{editForm.name}</strong> (
              <span className="font-mono text-emerald-400">/c/{editForm.slug}</span>).
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setConfirmEditOpen(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Volver
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleConfirmEdit}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingEdit ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  'Sí, actualizar'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL CONFIRMAR SUSPENDER / REACTIVAR COMERCIO
         ========================================================= */}
      {toggleTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">
              {toggleTarget.is_active ? '¿Suspender comercio?' : '¿Reactivar comercio?'}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {toggleTarget.is_active ? (
                <>
                  Al suspender <strong className="text-white">{toggleTarget.name}</strong>, ningún usuario del local podrá iniciar sesión ni escanear tarjetas hasta que lo reactives.
                </>
              ) : (
                <>
                  Al reactivar <strong className="text-white">{toggleTarget.name}</strong>, su equipo y clientes volverán a operar con normalidad.
                </>
              )}
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={togglingBiz}
                onClick={() => setToggleTarget(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={togglingBiz}
                onClick={handleConfirmToggleStatus}
                className={`flex-1 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 ${
                  toggleTarget.is_active
                    ? 'bg-red-500 hover:bg-red-400 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                {togglingBiz ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : toggleTarget.is_active ? (
                  'Sí, suspender'
                ) : (
                  'Sí, reactivar'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL RESETEAR CONTRASEÑA + CONFIRMACIÓN
         ========================================================= */}
      {resetTarget && (
        <div className="fixed inset-0 z-[55] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="font-bold text-sm truncate pr-2">Nueva clave · {resetTarget.name}</h2>
              <button
                type="button"
                disabled={resettingPwd}
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRequestConfirmReset} className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Nueva contraseña (mín. 8 car., mayús, minús y número)
                </label>
                <input
                  type="text"
                  required
                  disabled={resettingPwd}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  placeholder="Ej. NuevaClave2026"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={resettingPwd}
                  onClick={() => setResetTarget(null)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resettingPwd}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Continuar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmResetOpen && resetTarget && (
        <div className="fixed inset-0 z-[65] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">¿Confirmar cambio de contraseña?</h3>
            <p className="text-xs text-slate-300">
              Se actualizará la contraseña y se desbloqueará el acceso de{' '}
              <strong className="text-white">{resetTarget.name}</strong>.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={resettingPwd}
                onClick={() => setConfirmResetOpen(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Volver
              </button>
              <button
                type="button"
                disabled={resettingPwd}
                onClick={handleConfirmResetPassword}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {resettingPwd ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Actualizando...</span>
                  </>
                ) : (
                  'Sí, cambiar clave'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR CIERRE DE SESIÓN */}
      <LogoutConfirmModal
        open={logoutModalOpen}
        userName={user?.full_name || 'Administrador'}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={() => {
          setLogoutModalOpen(false);
          logout();
        }}
      />
    </div>
  );
}