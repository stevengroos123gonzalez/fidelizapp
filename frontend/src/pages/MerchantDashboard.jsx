import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  LayoutDashboard, Palette, Gift, Users, QrCode, ScanLine, LogOut, Upload,
  AlertTriangle, CheckCircle2, Copy, ExternalLink, Sparkles, Power,
  Search, ChevronDown, X, Download, ChevronLeft, ChevronRight, ArrowUpRight,
  ArrowDownLeft, Phone, UserCheck, Plus, Pencil, Trash2, Award, Loader2,
  Shield, UserPlus, KeyRound, Bell, Send, RotateCcw,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getContrastRatio } from '../utils/contrast';
import LogoutConfirmModal from '../components/LogoutConfirmModal';

const COLOR_PRESETS = [
  { name: 'Obsidiana & Esmeralda', bg: '#0F172A', text: '#F8FAFC', accent: '#10B981' },
  { name: 'Café & Crema', bg: '#291D18', text: '#FAF5F0', accent: '#F59E0B' },
  { name: 'Azul Real & Cian', bg: '#0C1E3E', text: '#FFFFFF', accent: '#38BDF8' },
  { name: 'Blanco Minimalista', bg: '#F8FAFC', text: '#0F172A', accent: '#059669' },
  { name: 'Borgoña & Dorado', bg: '#3B0D1D', text: '#FFF1F2', accent: '#FBBF24' },
];

const PUSH_SEGMENTS = {
  all: {
    id: 'all',
    label: 'Todos los suscritos',
    desc: 'Envía a todos los clientes del comercio que activaron notificaciones.',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  },
  ready_to_redeem: {
    id: 'ready_to_redeem',
    label: 'Listos para canjear',
    desc: 'Clientes que ya tienen saldo suficiente para reclamar al menos un premio.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  },
  inactive_30d: {
    id: 'inactive_30d',
    label: 'Sin visitas (+30 días)',
    desc: 'Clientes suscritos que no registran movimientos en el último mes.',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  },
};

// Definición de roles predefinidos y sus permisos
const STAFF_ROLES = {
  cashier: {
    id: 'cashier',
    label: 'Cajero',
    shortLabel: 'Cajero',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    description: 'Acceso exclusivo al Escáner de Caja para sumar puntos/sellos y canjear premios.',
    permissions: ['Escáner QR de Caja', 'Acreditar puntos/sellos', 'Canjear beneficios'],
  },
  supervisor: {
    id: 'supervisor',
    label: 'Supervisor de Turno',
    shortLabel: 'Supervisor',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    description: 'Opera en caja, consulta movimientos/clientes, gestiona beneficios, envía notificaciones y descarga el QR.',
    permissions: ['Escáner de Caja', 'Resumen y Clientes', 'Beneficios y Notificaciones', 'QR de Mostrador'],
  },
  store_manager: {
    id: 'store_manager',
    label: 'Administrador de Local',
    shortLabel: 'Admin Local',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    description: 'Control total del comercio: diseño de tarjeta, reglas, premios, notificaciones, caja y equipo.',
    permissions: ['Acceso total al comercio', 'Diseño y Reglas', 'Gestión de Equipo'],
  },
};

const ALL_ROLE_LABELS = {
  merchant_owner: 'Dueño',
  store_manager: 'Administrador',
  supervisor: 'Supervisor',
  cashier: 'Cajero',
};

// Selector buscable estilo Select2 (filtra clientes por nombre o teléfono)
function CustomerSelect2({ customers, value, onChange }) {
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

  const selected = customers.find((c) => c.id === value);
  const filtered = customers.filter((c) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      c.full_name.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div ref={boxRef} className="relative w-full sm:w-72">
      <div
        onClick={() => setOpen((prev) => !prev)}
        className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          {selected ? (
            <span className="truncate text-slate-100 font-medium">
              {selected.full_name}{' '}
              {selected.phone && <span className="text-slate-400 font-mono">({selected.phone})</span>}
            </span>
          ) : (
            <span className="text-slate-400 truncate">Filtrar por cliente o teléfono...</span>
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
              placeholder="Escribe nombre o celular..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/50">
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
              <span>Todos los clientes</span>
              <span className="text-[11px] text-slate-500">{customers.length}</span>
            </button>

            {filtered.length === 0 ? (
              <div className="px-3.5 py-4 text-xs text-slate-500 text-center">
                Sin coincidencias para "{query}"
              </div>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onChange(c.id);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-800/80 cursor-pointer flex items-center justify-between gap-2 ${
                    value === c.id ? 'bg-emerald-500/10 text-emerald-300' : 'text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{c.full_name}</div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {c.phone || c.email || 'Sin teléfono'}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">
                    {c.points_balance}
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

// Selector buscable estilo Select2 para Beneficios
function RewardSelect2({ rewards, value, onChange, unitPlural }) {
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

  const selected = rewards.find((r) => r.id === value);
  const filtered = rewards.filter((r) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q) ||
      String(r.points_cost).includes(q)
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
              {selected.title}{' '}
              <span className="text-emerald-400 font-mono">({selected.points_cost} {unitPlural})</span>
            </span>
          ) : (
            <span className="text-slate-400 truncate">Buscar beneficio por nombre o {unitPlural}...</span>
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
              placeholder={`Escribe nombre o cantidad de ${unitPlural}...`}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/50">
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
              <span>Todos los beneficios</span>
              <span className="text-[11px] text-slate-500">{rewards.length}</span>
            </button>

            {filtered.length === 0 ? (
              <div className="px-3.5 py-4 text-xs text-slate-500 text-center">
                Sin coincidencias para "{query}"
              </div>
            ) : (
              filtered.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onChange(r.id);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-800/80 cursor-pointer flex items-center justify-between gap-2 ${
                    value === r.id ? 'bg-emerald-500/10 text-emerald-300' : 'text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{r.title}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {r.is_active ? 'Activo' : 'Pausado'}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-emerald-400 shrink-0">
                    {r.points_cost} {unitPlural}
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

// Selector buscable estilo Select2 para Equipo / Usuarios
function StaffSelect2({ staffList, value, onChange }) {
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

  const selected = staffList.find((s) => s.id === value);
  const filtered = staffList.filter((s) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    const roleLabel = (STAFF_ROLES[s.role]?.label || s.role).toLowerCase();
    return (
      s.full_name.toLowerCase().includes(q) ||
      s.username.toLowerCase().includes(q) ||
      roleLabel.includes(q)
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
              {selected.full_name}{' '}
              <span className="text-slate-400 font-mono">(@{selected.username})</span>
            </span>
          ) : (
            <span className="text-slate-400 truncate">Buscar por nombre, usuario o rol...</span>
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
              placeholder="Escribe nombre, @usuario o rol..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/50">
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
              <span>Todo el equipo</span>
              <span className="text-[11px] text-slate-500">{staffList.length}</span>
            </button>

            {filtered.length === 0 ? (
              <div className="px-3.5 py-4 text-xs text-slate-500 text-center">
                Sin coincidencias para "{query}"
              </div>
            ) : (
              filtered.map((s) => {
                const roleInfo = STAFF_ROLES[s.role] || STAFF_ROLES.cashier;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onChange(s.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-800/80 cursor-pointer flex items-center justify-between gap-2 ${
                      value === s.id ? 'bg-emerald-500/10 text-emerald-300' : 'text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{s.full_name}</div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">@{s.username}</div>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${roleInfo.badgeClass}`}>
                      {roleInfo.shortLabel}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function MerchantDashboard() {
  const { user, business, setBusiness, logout } = useAuth();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [form, setForm] = useState(null);
  const [rewards, setRewards] = useState([]);
  const [cashiers, setCashiers] = useState([]);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const toastTimerRef = useRef(null);
  const notifComposerRef = useRef(null);

  const canManageAll = ['merchant_owner', 'store_manager'].includes(user?.role);

  // Estados de Beneficios (CRUD + Select2 + Paginado + Estados de carga)
  const [rewardSelectFilter, setRewardSelectFilter] = useState('');
  const [rewardStatusFilter, setRewardStatusFilter] = useState('all');
  const [rewardPage, setRewardPage] = useState(1);
  const [rewardPageSize, setRewardPageSize] = useState(6);
  const [confirmSaveRewardOpen, setConfirmSaveRewardOpen] = useState(false);

  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [editingReward, setEditingReward] = useState(null);
  const [rewardForm, setRewardForm] = useState({ title: '', description: '', points_cost: 10, is_active: true });
  const [deleteRewardTarget, setDeleteRewardTarget] = useState(null);

  const [savingReward, setSavingReward] = useState(false);
  const [deletingReward, setDeletingReward] = useState(false);
  const [togglingRewardId, setTogglingRewardId] = useState(null);

  // Estados de Notificaciones Push (Envío, Segmentación, Historial y Reenvío/Reutilización)
  const [notifStats, setNotifStats] = useState({
    subscribed_customers: 0,
    subscribed_devices: 0,
    ready_devices: 0,
    inactive_devices: 0,
    vapid_configured: true,
  });
  const [notifForm, setNotifForm] = useState({
    title: '',
    body: '',
    target_type: 'all',
  });
  const [confirmSendNotifOpen, setConfirmSendNotifOpen] = useState(false);
  const [sendingNotif, setSendingNotif] = useState(false);
  const [resendTarget, setResendTarget] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [notifSearch, setNotifSearch] = useState('');
  const [notifPage, setNotifPage] = useState(1);
  const [notifData, setNotifData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  // Estados de Equipo / Roles (CRUD + Select2 + Paginado + Estados de carga)
  const [staffSelectFilter, setStaffSelectFilter] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('all');
  const [staffStatusFilter, setStaffStatusFilter] = useState('all');
  const [staffPage, setStaffPage] = useState(1);
  const [staffPageSize, setStaffPageSize] = useState(6);

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState({
    full_name: '',
    username: '',
    password: '',
    role: 'cashier',
    is_active: true,
  });
  const [confirmSaveStaffOpen, setConfirmSaveStaffOpen] = useState(false);
  const [deleteStaffTarget, setDeleteStaffTarget] = useState(null);

  const [savingStaff, setSavingStaff] = useState(false);
  const [deletingStaff, setDeletingStaff] = useState(false);
  const [togglingStaffId, setTogglingStaffId] = useState(null);

  // Estado de Movimientos (Paginado + Filtro Select2)
  const [allCustomers, setAllCustomers] = useState([]);
  const [selectedCustomerFilter, setSelectedCustomerFilter] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txData, setTxData] = useState({ items: [], total: 0, total_pages: 1 });
  const [loadingTx, setLoadingTx] = useState(false);

  // Estado del Modal de Clientes Afiliados
  const [showCustomersModal, setShowCustomersModal] = useState(false);
  const [custSearch, setCustSearch] = useState('');
  const [custPage, setCustPage] = useState(1);
  const [custModalData, setCustModalData] = useState({ items: [], total: 0, total_pages: 1 });
  const [loadingCustModal, setLoadingCustModal] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [loadingBusiness, setLoadingBusiness] = useState(false);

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

  // Si tras iniciar sesión todavía no está cargado `business` en contexto, obtenerlo desde /api/auth/me
  useEffect(() => {
    if (!business && user) {
      setLoadingBusiness(true);
      apiRequest('/api/auth/me')
        .then((res) => {
          if (res?.business) {
            setBusiness(res.business);
          } else {
            setError('No se encontró un comercio asociado a este usuario.');
          }
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoadingBusiness(false));
    }
  }, [business, user, setBusiness]);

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
        verification_mode: 'phone',
      });
      apiRequest('/api/merchant/overview').then(setOverview).catch((err) => setError(err.message));
      apiRequest('/api/merchant/rewards').then(setRewards).catch((err) => setError(err.message));
      apiRequest('/api/merchant/customers?all_records=true')
        .then((res) => setAllCustomers(res.items || []))
        .catch(() => {});
      if (canManageAll) {
        apiRequest('/api/merchant/cashiers').then(setCashiers).catch((err) => setError(err.message));
      }
    }
  }, [business, canManageAll]);

  // Cargar estadísticas e historial de notificaciones
  const loadNotificationStats = useCallback(() => {
    if (!business) return;
    apiRequest('/api/merchant/notifications/stats')
      .then(setNotifStats)
      .catch(console.error);
  }, [business]);

  const loadNotificationsHistory = useCallback(() => {
    if (!business || tab !== 'notifications') return;
    setLoadingNotifs(true);
    const params = new URLSearchParams({
      page: String(notifPage),
      page_size: '6',
    });
    if (notifSearch.trim()) params.set('search', notifSearch.trim());

    apiRequest(`/api/merchant/notifications?${params.toString()}`)
      .then(setNotifData)
      .catch(console.error)
      .finally(() => setLoadingNotifs(false));
  }, [business, tab, notifPage, notifSearch]);

  useEffect(() => {
    if (tab === 'notifications') {
      loadNotificationStats();
      loadNotificationsHistory();
    }
  }, [tab, loadNotificationStats, loadNotificationsHistory]);

  // Cargar movimientos paginados
  const loadTransactions = useCallback(() => {
    if (!business) return;
    setLoadingTx(true);
    const params = new URLSearchParams({
      page: String(txPage),
      page_size: '8',
    });
    if (selectedCustomerFilter) params.set('customer_id', selectedCustomerFilter);
    if (txTypeFilter) params.set('tx_type', txTypeFilter);

    apiRequest(`/api/merchant/transactions?${params.toString()}`)
      .then(setTxData)
      .catch(console.error)
      .finally(() => setLoadingTx(false));
  }, [business, txPage, selectedCustomerFilter, txTypeFilter]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  // Cargar clientes paginados dentro del modal
  const loadModalCustomers = useCallback(() => {
    if (!showCustomersModal) return;
    setLoadingCustModal(true);
    const params = new URLSearchParams({
      page: String(custPage),
      page_size: '8',
    });
    if (custSearch.trim()) params.set('search', custSearch.trim());

    apiRequest(`/api/merchant/customers?${params.toString()}`)
      .then(setCustModalData)
      .catch(console.error)
      .finally(() => setLoadingCustModal(false));
  }, [showCustomersModal, custPage, custSearch]);

  useEffect(() => {
    loadModalCustomers();
  }, [loadModalCustomers]);

  // Descargar CSV completo de clientes afiliados
  const handleDownloadCsv = async () => {
    setExportingCsv(true);
    try {
      const params = new URLSearchParams({ all_records: 'true' });
      if (custSearch.trim()) params.set('search', custSearch.trim());
      const res = await apiRequest(`/api/merchant/customers?${params.toString()}`);
      const rows = res.items || [];

      const unitHeader = form.program_type === 'stamps' ? 'Sellos' : 'Puntos';
      const headers = ['Nombre', 'Telefono', 'Correo', unitHeader, 'Codigo Tarjeta', 'Fecha Registro'];
      const csvLines = [
        headers.join(','),
        ...rows.map((c) => {
          const dateStr = c.created_at ? new Date(c.created_at).toLocaleDateString('es-PY') : '';
          return [
            `"${(c.full_name || '').replace(/"/g, '""')}"`,
            `"${(c.phone || '').replace(/"/g, '""')}"`,
            `"${(c.email || '').replace(/"/g, '""')}"`,
            c.points_balance,
            `"${c.qr_token}"`,
            `"${dateStr}"`,
          ].join(',');
        }),
      ];

      const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `clientes_${business.slug}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(`CSV descargado (${rows.length} clientes)`);
    } catch (err) {
      setError(err.message);
    } finally {
      setExportingCsv(false);
    }
  };

  if (!form) {
    return (
      <div className="min-h-screen bg-[#060911] text-slate-100 flex items-center justify-center p-6">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
          {error ? (
            <>
              <p className="text-xs text-red-300">{error}</p>
              <button
                type="button"
                onClick={logout}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium cursor-pointer"
              >
                Volver a iniciar sesión
              </button>
            </>
          ) : (
            <>
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400 mx-auto" />
              <p className="text-xs text-slate-300">
                {loadingBusiness ? 'Cargando datos del comercio...' : 'Preparando panel...'}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  const isStamps = form.program_type === 'stamps';
  const unitPlural = isStamps ? 'sellos' : 'pts';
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

  // --- Envío, Reenvío y Reutilización de Notificaciones Push ---
  const getDevicesForTarget = (targetType) => {
    if (targetType === 'ready_to_redeem') return notifStats.ready_devices || 0;
    if (targetType === 'inactive_30d') return notifStats.inactive_devices || 0;
    return notifStats.subscribed_devices || 0;
  };

  const handleRequestSendNotif = (e) => {
    e.preventDefault();
    if (sendingNotif) return;
    setError('');
    setConfirmSendNotifOpen(true);
  };

  const handleConfirmSendNotif = async () => {
    if (sendingNotif) return;
    setSendingNotif(true);
    setError('');
    try {
      const res = await apiRequest('/api/merchant/notifications', {
        method: 'POST',
        body: JSON.stringify(notifForm),
      });
      notify(`Notificación enviada a ${res.sent_count} dispositivo(s)`);
      setNotifForm({ title: '', body: '', target_type: 'all' });
      setConfirmSendNotifOpen(false);
      setNotifPage(1);
      loadNotificationStats();
      loadNotificationsHistory();
    } catch (err) {
      setConfirmSendNotifOpen(false);
      setError(err.message);
    } finally {
      setSendingNotif(false);
    }
  };

  const handleConfirmResendNotif = async () => {
    if (!resendTarget || resendingId) return;
    setResendingId(resendTarget.id);
    setError('');
    try {
      const res = await apiRequest(`/api/merchant/notifications/${resendTarget.id}/resend`, {
        method: 'POST',
      });
      notify(`Notificación reenviada a ${res.sent_count} dispositivo(s)`);
      setResendTarget(null);
      loadNotificationStats();
      loadNotificationsHistory();
    } catch (err) {
      setResendTarget(null);
      setError(err.message);
    } finally {
      setResendingId(null);
    }
  };

  const handleReuseNotification = (item) => {
    setNotifForm({
      title: item.title,
      body: item.body,
      target_type: item.target_type || 'all',
    });
    notify('Plantilla cargada en el formulario para editar o enviar');
    notifComposerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // --- CRUD Beneficios ---
  const openCreateRewardModal = () => {
    setEditingReward(null);
    setRewardForm({
      title: '',
      description: '',
      points_cost: form?.program_type === 'stamps' ? (form.stamps_goal || 10) : 50,
      is_active: true,
    });
    setError('');
    setRewardModalOpen(true);
  };

  const openEditRewardModal = (reward) => {
    setEditingReward(reward);
    setRewardForm({
      title: reward.title,
      description: reward.description || '',
      points_cost: reward.points_cost,
      is_active: reward.is_active,
    });
    setError('');
    setRewardModalOpen(true);
  };

  const handleRequestConfirmReward = (e) => {
    e.preventDefault();
    if (savingReward) return;
    setError('');
    setConfirmSaveRewardOpen(true);
  };

  const handleConfirmSaveReward = async () => {
    if (savingReward) return;
    setSavingReward(true);
    setError('');
    try {
      if (editingReward) {
        const updated = await apiRequest(`/api/merchant/rewards/${editingReward.id}`, {
          method: 'PUT',
          body: JSON.stringify(rewardForm),
        });
        setRewards((prev) =>
          prev
            .map((r) => (r.id === updated.id ? updated : r))
            .sort((a, b) => a.points_cost - b.points_cost)
        );
        notify('Beneficio actualizado correctamente');
      } else {
        const created = await apiRequest('/api/merchant/rewards', {
          method: 'POST',
          body: JSON.stringify(rewardForm),
        });
        setRewards((prev) => [...prev, created].sort((a, b) => a.points_cost - b.points_cost));
        notify('Beneficio creado correctamente');
      }
      setConfirmSaveRewardOpen(false);
      setRewardModalOpen(false);
      setEditingReward(null);
    } catch (err) {
      setConfirmSaveRewardOpen(false);
      setError(err.message);
    } finally {
      setSavingReward(false);
    }
  };

  const handleToggleReward = async (id) => {
    if (togglingRewardId === id) return;
    setTogglingRewardId(id);
    try {
      const updated = await apiRequest(`/api/merchant/rewards/${id}/toggle`, { method: 'PATCH' });
      setRewards((prev) => prev.map((r) => (r.id === id ? updated : r)));
      notify(updated.is_active ? 'Beneficio activado' : 'Beneficio pausado');
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingRewardId(null);
    }
  };

  const handleConfirmDeleteReward = async () => {
    if (!deleteRewardTarget || deletingReward) return;
    setDeletingReward(true);
    setError('');
    try {
      await apiRequest(`/api/merchant/rewards/${deleteRewardTarget.id}`, { method: 'DELETE' });
      setRewards((prev) => prev.filter((r) => r.id !== deleteRewardTarget.id));
      if (rewardSelectFilter === deleteRewardTarget.id) setRewardSelectFilter('');
      setDeleteRewardTarget(null);
      notify('Beneficio eliminado correctamente');
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingReward(false);
    }
  };

  // --- CRUD Equipo / Roles ---
  const openCreateStaffModal = () => {
    setEditingStaff(null);
    setStaffForm({
      full_name: '',
      username: '',
      password: '',
      role: 'cashier',
      is_active: true,
    });
    setError('');
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (member) => {
    setEditingStaff(member);
    setStaffForm({
      full_name: member.full_name,
      username: member.username,
      password: '',
      role: member.role || 'cashier',
      is_active: member.is_active,
    });
    setError('');
    setStaffModalOpen(true);
  };

  const handleRequestConfirmStaff = (e) => {
    e.preventDefault();
    if (savingStaff) return;
    setError('');
    setConfirmSaveStaffOpen(true);
  };

  const handleConfirmSaveStaff = async () => {
    if (savingStaff) return;
    setSavingStaff(true);
    setError('');
    try {
      if (editingStaff) {
        const payload = {
          full_name: staffForm.full_name,
          username: staffForm.username,
          role: staffForm.role,
          is_active: staffForm.is_active,
          password: staffForm.password.trim() ? staffForm.password : null,
        };
        const updated = await apiRequest(`/api/merchant/cashiers/${editingStaff.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setCashiers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        notify('Integrante actualizado correctamente');
      } else {
        const created = await apiRequest('/api/merchant/cashiers', {
          method: 'POST',
          body: JSON.stringify(staffForm),
        });
        setCashiers((prev) => [created, ...prev]);
        notify('Integrante creado y habilitado');
      }
      setConfirmSaveStaffOpen(false);
      setStaffModalOpen(false);
      setEditingStaff(null);
    } catch (err) {
      setConfirmSaveStaffOpen(false);
      setError(err.message);
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleCashier = async (id) => {
    if (togglingStaffId === id) return;
    setTogglingStaffId(id);
    try {
      const updated = await apiRequest(`/api/merchant/cashiers/${id}/toggle`, { method: 'PATCH' });
      setCashiers((prev) => prev.map((c) => (c.id === id ? updated : c)));
      notify(updated.is_active ? 'Acceso activado' : 'Acceso suspendido');
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingStaffId(null);
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deleteStaffTarget || deletingStaff) return;
    setDeletingStaff(true);
    setError('');
    try {
      await apiRequest(`/api/merchant/cashiers/${deleteStaffTarget.id}`, { method: 'DELETE' });
      setCashiers((prev) => prev.filter((c) => c.id !== deleteStaffTarget.id));
      if (staffSelectFilter === deleteStaffTarget.id) setStaffSelectFilter('');
      setDeleteStaffTarget(null);
      notify('Integrante eliminado correctamente');
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingStaff(false);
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

  // Navegación filtrada según el rol del usuario logueado
  const allNavItems = [
    { id: 'overview', label: 'Resumen', icon: LayoutDashboard, roles: ['merchant_owner', 'store_manager', 'supervisor'] },
    { id: 'brand', label: 'Diseño y Reglas', icon: Palette, roles: ['merchant_owner', 'store_manager'] },
    { id: 'rewards', label: 'Beneficios', icon: Gift, roles: ['merchant_owner', 'store_manager', 'supervisor'] },
    { id: 'notifications', label: 'Notificaciones', icon: Bell, roles: ['merchant_owner', 'store_manager', 'supervisor'] },
    { id: 'cashiers', label: 'Equipo y Roles', icon: Users, roles: ['merchant_owner', 'store_manager'] },
    { id: 'qr', label: 'QR de Mostrador', icon: QrCode, roles: ['merchant_owner', 'store_manager', 'supervisor'] },
  ];
  const navItems = allNavItems.filter((item) => item.roles.includes(user?.role));

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col md:flex-row">
      {/* Notificación de éxito destacada */}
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
              <div className="text-[11px] text-slate-400 truncate">
                {user?.full_name} · <span className="text-emerald-400 font-medium">{ALL_ROLE_LABELS[user?.role] || 'Panel'}</span>
              </div>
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
          type="button"
          onClick={() => setLogoutModalOpen(true)}
          className="mt-3 md:mt-0 flex items-center gap-2 px-3.5 py-2.5 text-sm text-slate-400 hover:text-white cursor-pointer"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </aside>

      {/* Área principal */}
      <main className="flex-1 p-6 md:p-8 max-w-6xl">
        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-red-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: RESUMEN */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold">Resumen de Fidelización</h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Controla tus clientes afiliados y cada movimiento registrado en caja
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setCustPage(1); setCustSearch(''); setShowCustomersModal(true); }}
                className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-2 cursor-pointer transition"
              >
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                Ver directorio de clientes
              </button>
            </div>

            {/* Tarjetas KPI */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => { setCustPage(1); setCustSearch(''); setShowCustomersModal(true); }}
                className="group text-left bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/50 rounded-2xl p-5 transition cursor-pointer relative overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400 group-hover:text-slate-200 transition">
                    Clientes afiliados
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                    <UserCheck className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <div className="text-3xl font-extrabold tracking-tight">{overview.total_cards}</div>
                  <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                    Ver detalle <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">
                    {isStamps ? 'Sellos entregados' : 'Puntos entregados'}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-3xl font-extrabold text-emerald-400 mt-2">
                  +{overview.total_earned}{' '}
                  <span className="text-xs font-normal text-slate-400">{unitPlural}</span>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">
                    {isStamps ? 'Sellos canjeados' : 'Puntos canjeados'}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                    <Gift className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-3xl font-extrabold text-indigo-400 mt-2">
                  {overview.total_redeemed}{' '}
                  <span className="text-xs font-normal text-slate-400">{unitPlural}</span>
                </div>
              </div>
            </div>

            {/* Historial de Movimientos con Select2 + Filtros + Paginado */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">Historial de Movimientos</h2>
                  <p className="text-[11px] text-slate-400">
                    {txData.total} operación{txData.total === 1 ? '' : 'es'} registrada{txData.total === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <CustomerSelect2
                    customers={allCustomers}
                    value={selectedCustomerFilter}
                    onChange={(val) => {
                      setSelectedCustomerFilter(val);
                      setTxPage(1);
                    }}
                  />

                  <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
                    {[
                      { id: '', label: 'Todos' },
                      { id: 'earn', label: 'Sumados' },
                      { id: 'redeem', label: 'Canjes' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTxTypeFilter(opt.id);
                          setTxPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition ${
                          txTypeFilter === opt.id
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {loadingTx ? (
                <div className="py-10 text-center text-xs text-slate-400">Cargando movimientos...</div>
              ) : txData.items.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-slate-800 rounded-2xl space-y-1">
                  <p className="text-xs font-medium text-slate-300">No hay movimientos para mostrar</p>
                  <p className="text-[11px] text-slate-500">
                    {selectedCustomerFilter || txTypeFilter
                      ? 'Prueba quitando los filtros activos.'
                      : 'Escanea la tarjeta de un cliente desde Modo Caja para registrar el primero.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800/80 text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-3 font-medium">Cliente</th>
                        <th className="py-2.5 px-3 font-medium">Detalle</th>
                        <th className="py-2.5 px-3 font-medium hidden sm:table-cell">Fecha</th>
                        <th className="py-2.5 px-3 font-medium text-right">Cantidad</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 text-sm">
                      {txData.items.map((tx) => {
                        const isEarn = tx.tx_type === 'earn';
                        return (
                          <tr key={tx.id} className="hover:bg-slate-800/30 transition">
                            <td className="py-3 px-3">
                              <div className="font-medium text-slate-100">{tx.customer_name}</div>
                              <div className="text-[11px] text-slate-400 font-mono">{tx.customer_phone}</div>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-medium ${
                                  isEarn
                                    ? 'bg-emerald-500/10 text-emerald-300'
                                    : 'bg-indigo-500/10 text-indigo-300'
                                }`}
                              >
                                {isEarn ? (
                                  <ArrowUpRight className="w-3 h-3" />
                                ) : (
                                  <ArrowDownLeft className="w-3 h-3" />
                                )}
                                {tx.note || (isEarn ? 'Acreditación en caja' : 'Canje de beneficio')}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-xs text-slate-400 hidden sm:table-cell">
                              {formatDateTime(tx.created_at)}
                            </td>
                            <td
                              className={`py-3 px-3 text-right font-bold whitespace-nowrap ${
                                isEarn ? 'text-emerald-400' : 'text-indigo-400'
                              }`}
                            >
                              {isEarn ? `+${tx.points}` : `-${tx.points}`} {unitPlural}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {txData.total_pages > 1 && (
                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Página <strong className="text-slate-200">{txData.page}</strong> de{' '}
                    <strong className="text-slate-200">{txData.total_pages}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={txData.page <= 1}
                      onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                    </button>
                    <button
                      type="button"
                      disabled={txData.page >= txData.total_pages}
                      onClick={() => setTxPage((p) => Math.min(txData.total_pages, p + 1))}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      Siguiente <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: DISEÑO Y REGLAS (Solo Dueño y Admin Local) */}
        {tab === 'brand' && canManageAll && (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-8 items-start">
            <form onSubmit={handleSaveSettings} className="xl:col-span-3 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6">
              <div>
                <h1 className="text-lg font-bold">Personaliza tu Tarjeta Digital</h1>
                <p className="text-xs text-slate-400">Elige una paleta rápida o ajusta los colores exactos de tu marca</p>
              </div>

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

              <div className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-4 space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  2. Reglas de {isStamps ? 'Sellos' : 'Puntos'}
                </h3>

                {isStamps ? (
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
                <div className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-200 flex items-center justify-between">
                  <span>Teléfono celular + PIN de seguridad de 4 dígitos</span>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
                    Activo
                  </span>
                </div>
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

                  {isStamps ? (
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
        {tab === 'rewards' && (() => {
          const filteredRewards = rewards.filter((r) => {
            if (rewardSelectFilter && r.id !== rewardSelectFilter) return false;
            if (rewardStatusFilter === 'active' && !r.is_active) return false;
            if (rewardStatusFilter === 'inactive' && r.is_active) return false;
            return true;
          });

          const totalRewardPages = Math.max(1, Math.ceil(filteredRewards.length / rewardPageSize));
          const safeRewardPage = Math.min(rewardPage, totalRewardPages);
          const paginatedRewards = filteredRewards.slice(
            (safeRewardPage - 1) * rewardPageSize,
            safeRewardPage * rewardPageSize
          );

          const activeCount = rewards.filter((r) => r.is_active).length;

          return (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold">Catálogo de Beneficios</h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configura los premios que tus clientes pueden canjear al juntar {isStamps ? 'sellos' : 'puntos'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateRewardModal}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/10 cursor-pointer transition self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" /> Nuevo Beneficio
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] text-slate-400">Total creados</div>
                  <div className="text-2xl font-bold mt-0.5">{rewards.length}</div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] text-slate-400">Activos en tarjeta</div>
                  <div className="text-2xl font-bold text-emerald-400 mt-0.5">{activeCount}</div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] text-slate-400">Pausados</div>
                  <div className="text-2xl font-bold text-slate-400 mt-0.5">{rewards.length - activeCount}</div>
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <RewardSelect2
                    rewards={rewards}
                    value={rewardSelectFilter}
                    onChange={(val) => {
                      setRewardSelectFilter(val);
                      setRewardPage(1);
                    }}
                    unitPlural={unitPlural}
                  />

                  <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs self-start lg:self-auto">
                    {[
                      { id: 'all', label: 'Todos' },
                      { id: 'active', label: 'Activos' },
                      { id: 'inactive', label: 'Inactivos' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setRewardStatusFilter(st.id);
                          setRewardPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition ${
                          rewardStatusFilter === st.id
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {paginatedRewards.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-slate-800 rounded-2xl space-y-2">
                    <Gift className="w-8 h-8 text-slate-600 mx-auto" />
                    <p className="text-xs font-medium text-slate-300">
                      {rewards.length === 0
                        ? 'Aún no creaste ningún beneficio'
                        : 'No hay beneficios que coincidan con el filtro'}
                    </p>
                    {rewards.length === 0 && (
                      <button
                        type="button"
                        onClick={openCreateRewardModal}
                        className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Crear el primer premio
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {paginatedRewards.map((r) => {
                      const isToggling = togglingRewardId === r.id;
                      return (
                        <div
                          key={r.id}
                          className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition ${
                            r.is_active
                              ? 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                              : 'bg-slate-950/40 border-slate-800/60 opacity-70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                  r.is_active
                                    ? 'bg-emerald-500/10 text-emerald-400'
                                    : 'bg-slate-800 text-slate-500'
                                }`}
                              >
                                <Award className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-semibold text-sm text-slate-100 truncate">{r.title}</h3>
                                <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                                  {r.description || 'Sin descripción adicional'}
                                </p>
                              </div>
                            </div>

                            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 shrink-0">
                              {r.points_cost} {unitPlural}
                            </span>
                          </div>

                          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => handleToggleReward(r.id)}
                              className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
                            >
                              <span
                                className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                                  r.is_active ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                                }`}
                              >
                                <span className="w-4 h-4 rounded-full bg-white shadow" />
                              </span>
                              {isToggling ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Loader2 className="w-3 h-3 animate-spin" /> Actualizando...
                                </span>
                              ) : (
                                <span className={r.is_active ? 'text-emerald-300' : 'text-slate-400'}>
                                  {r.is_active ? 'Activo' : 'Inactivo'}
                                </span>
                              )}
                            </button>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isToggling}
                                onClick={() => openEditRewardModal(r)}
                                title="Editar beneficio"
                                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isToggling}
                                onClick={() => setDeleteRewardTarget(r)}
                                title="Eliminar beneficio"
                                className="p-2 rounded-xl bg-slate-900 hover:bg-red-500/15 border border-slate-800 hover:border-red-500/30 text-slate-400 hover:text-red-300 disabled:opacity-40 cursor-pointer transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {filteredRewards.length > 0 && (
                  <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400">
                    <div className="flex items-center gap-3">
                      <span>
                        Mostrando <strong className="text-slate-200">{paginatedRewards.length}</strong> de{' '}
                        <strong className="text-slate-200">{filteredRewards.length}</strong> · Página{' '}
                        <strong className="text-slate-200">{safeRewardPage}</strong> de{' '}
                        <strong className="text-slate-200">{totalRewardPages}</strong>
                      </span>
                      <select
                        value={rewardPageSize}
                        onChange={(e) => {
                          setRewardPageSize(Number(e.target.value));
                          setRewardPage(1);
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
                        disabled={safeRewardPage <= 1}
                        onClick={() => setRewardPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                      </button>
                      <button
                        type="button"
                        disabled={safeRewardPage >= totalRewardPages}
                        onClick={() => setRewardPage((p) => Math.min(totalRewardPages, p + 1))}
                        className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                      >
                        Siguiente <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 4: NOTIFICACIONES PUSH (Envío, Historial y Reutilización) */}
        {tab === 'notifications' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-xl font-bold">Notificaciones Push</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Envía promociones, recordatorios o avisos directos a los clientes que activaron notificaciones en su tarjeta
              </p>
            </div>

            {!notifStats.vapid_configured && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  El servidor aún no tiene configuradas las claves <strong>VAPID_PUBLIC_KEY</strong> y{' '}
                  <strong>VAPID_PRIVATE_KEY</strong>. Configúralas en Render para habilitar el envío.
                </span>
              </div>
            )}

            {/* KPIs de Audiencia Push */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Clientes suscritos</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 mt-1">
                  {notifStats.subscribed_customers}
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Dispositivos activos</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-100 mt-1">
                  {notifStats.subscribed_devices}
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Con premio disponible</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-amber-400 mt-1">
                  {notifStats.ready_devices}
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Sin visitas (+30 días)</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-sky-400 mt-1">
                  {notifStats.inactive_devices}
                </div>
              </div>
            </div>

            {/* Compositor + Vista Previa */}
            <div ref={notifComposerRef} className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
              <form
                onSubmit={handleRequestSendNotif}
                className="xl:col-span-3 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <Send className="w-4 h-4 text-emerald-400" /> Redactar Nueva Notificación
                  </h2>
                  {(notifForm.title || notifForm.body) && (
                    <button
                      type="button"
                      onClick={() => setNotifForm({ title: '', body: '', target_type: 'all' })}
                      className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      Limpiar campos
                    </button>
                  )}
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <label>Título de la notificación</label>
                    <span className="font-mono text-[11px]">{notifForm.title.length}/90</span>
                  </div>
                  <input
                    required
                    maxLength={90}
                    disabled={sendingNotif}
                    value={notifForm.title}
                    onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
                    placeholder="Ej. ¡Doble sello hoy en tu compra!"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <label>Mensaje</label>
                    <span className="font-mono text-[11px]">{notifForm.body.length}/240</span>
                  </div>
                  <textarea
                    required
                    rows={3}
                    maxLength={240}
                    disabled={sendingNotif}
                    value={notifForm.body}
                    onChange={(e) => setNotifForm({ ...notifForm, body: e.target.value })}
                    placeholder="Ej. Visítanos hoy presentando tu tarjeta digital y suma el doble en todas tus compras."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-2">Destinatarios</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {Object.values(PUSH_SEGMENTS).map((seg) => {
                      const selected = notifForm.target_type === seg.id;
                      const count = getDevicesForTarget(seg.id);
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          disabled={sendingNotif}
                          onClick={() => setNotifForm({ ...notifForm, target_type: seg.id })}
                          className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                            selected
                              ? 'border-emerald-500 bg-emerald-500/10'
                              : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-xs text-slate-100">{seg.label}</span>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-emerald-400">
                              {count}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 leading-snug">{seg.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={sendingNotif || getDevicesForTarget(notifForm.target_type) === 0}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Send className="w-4 h-4" />
                  Enviar a {getDevicesForTarget(notifForm.target_type)} dispositivo(s)
                </button>
              </form>

              {/* Vista previa estilo notificación móvil */}
              <div className="xl:col-span-2 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="text-xs font-semibold text-slate-300">Vista previa en pantalla bloqueada</div>
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2 shadow-xl">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <div className="flex items-center gap-2">
                      {form.logo_url ? (
                        <img src={form.logo_url} alt={business.name} className="w-5 h-5 rounded-md object-cover bg-white" />
                      ) : (
                        <div className="w-5 h-5 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[10px]">
                          {business.name[0]}
                        </div>
                      )}
                      <span className="font-semibold text-slate-200">{business.name}</span>
                    </div>
                    <span>ahora</span>
                  </div>
                  <div className="font-bold text-sm text-white break-words">
                    {notifForm.title.trim() || 'Título de tu notificación'}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed break-words">
                    {notifForm.body.trim() ||
                      'Aquí aparecerá el mensaje que recibirán tus clientes en su teléfono.'}
                  </p>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Al tocar la notificación en su celular, el cliente abrirá directamente su tarjeta de{' '}
                  <strong className="text-slate-300">{business.name}</strong>.
                </p>
              </div>
            </div>

            {/* Historial de Notificaciones Enviadas (Reutilizable y Reenviable) */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">Historial de Notificaciones Enviadas</h2>
                  <p className="text-[11px] text-slate-400">
                    Reutiliza mensajes anteriores o vuelve a enviarlos con un clic ({notifData.total} registradas)
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={notifSearch}
                    onChange={(e) => {
                      setNotifSearch(e.target.value);
                      setNotifPage(1);
                    }}
                    placeholder="Buscar en historial..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {loadingNotifs ? (
                <div className="py-10 text-center text-xs text-slate-400">Cargando historial...</div>
              ) : notifData.items.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-slate-800 rounded-2xl space-y-1">
                  <Bell className="w-7 h-7 text-slate-600 mx-auto" />
                  <p className="text-xs font-medium text-slate-300">Aún no enviaste notificaciones</p>
                  <p className="text-[11px] text-slate-500">
                    Cada campaña que envíes quedará guardada aquí para que puedas reutilizarla cuando quieras.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {notifData.items.map((item) => {
                    const segInfo = PUSH_SEGMENTS[item.target_type] || PUSH_SEGMENTS.all;
                    const isResending = resendingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="bg-slate-950/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-sm text-slate-100">{item.title}</h3>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${segInfo.badgeClass}`}>
                              {segInfo.label}
                            </span>
                            {item.times_sent > 1 && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300">
                                Enviada {item.times_sent}x
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{item.body}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                            <span>Último envío: {formatDateTime(item.last_sent_at)}</span>
                            <span>
                              Entregadas: <strong className="text-emerald-400">{item.sent_count}</strong> /{' '}
                              {item.recipients_count} disp.
                            </span>
                            <span>Por: {item.created_by}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isResending}
                            onClick={() => handleReuseNotification(item)}
                            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
                            title="Cargar en el formulario para editar o enviar"
                          >
                            <Copy className="w-3.5 h-3.5 text-sky-400" /> Reutilizar
                          </button>
                          <button
                            type="button"
                            disabled={isResending}
                            onClick={() => setResendTarget(item)}
                            className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                            title="Volver a enviar esta misma notificación ahora"
                          >
                            {isResending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3.5 h-3.5" />
                            )}
                            Reenviar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {notifData.total_pages > 1 && (
                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Página <strong className="text-slate-200">{notifData.page}</strong> de{' '}
                    <strong className="text-slate-200">{notifData.total_pages}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={notifData.page <= 1}
                      onClick={() => setNotifPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                    </button>
                    <button
                      type="button"
                      disabled={notifData.page >= notifData.total_pages}
                      onClick={() => setNotifPage((p) => Math.min(notifData.total_pages, p + 1))}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      Siguiente <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: EQUIPO Y ROLES REDISEÑADO */}
        {tab === 'cashiers' && canManageAll && (() => {
          const filteredStaff = cashiers.filter((c) => {
            if (staffSelectFilter && c.id !== staffSelectFilter) return false;
            if (staffRoleFilter !== 'all' && c.role !== staffRoleFilter) return false;
            if (staffStatusFilter === 'active' && !c.is_active) return false;
            if (staffStatusFilter === 'inactive' && c.is_active) return false;
            return true;
          });

          const totalStaffPages = Math.max(1, Math.ceil(filteredStaff.length / staffPageSize));
          const safeStaffPage = Math.min(staffPage, totalStaffPages);
          const paginatedStaff = filteredStaff.slice(
            (safeStaffPage - 1) * staffPageSize,
            safeStaffPage * staffPageSize
          );

          const activeStaffCount = cashiers.filter((c) => c.is_active).length;

          return (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold">Equipo y Roles Predefinidos</h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Asigna accesos con permisos específicos para cajeros, supervisores y administradores del local
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateStaffModal}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/10 cursor-pointer transition self-start sm:self-auto"
                >
                  <UserPlus className="w-4 h-4" /> Nuevo Integrante
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {Object.values(STAFF_ROLES).map((roleInfo) => {
                  const countByRole = cashiers.filter((c) => c.role === roleInfo.id).length;
                  return (
                    <div
                      key={roleInfo.id}
                      className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${roleInfo.badgeClass}`}>
                          {roleInfo.label}
                        </span>
                        <span className="text-lg font-extrabold text-slate-100">{countByRole}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{roleInfo.description}</p>
                    </div>
                  );
                })}
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-5">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <StaffSelect2
                    staffList={cashiers}
                    value={staffSelectFilter}
                    onChange={(val) => {
                      setStaffSelectFilter(val);
                      setStaffPage(1);
                    }}
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs overflow-x-auto">
                      {[
                        { id: 'all', label: 'Todos los roles' },
                        { id: 'store_manager', label: 'Admin' },
                        { id: 'supervisor', label: 'Supervisor' },
                        { id: 'cashier', label: 'Cajero' },
                      ].map((rf) => (
                        <button
                          key={rf.id}
                          type="button"
                          onClick={() => {
                            setStaffRoleFilter(rf.id);
                            setStaffPage(1);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer transition ${
                            staffRoleFilter === rf.id
                              ? 'bg-slate-800 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {rf.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
                      {[
                        { id: 'all', label: `Todos (${cashiers.length})` },
                        { id: 'active', label: `Activos (${activeStaffCount})` },
                        { id: 'inactive', label: 'Inactivos' },
                      ].map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setStaffStatusFilter(st.id);
                            setStaffPage(1);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer transition ${
                            staffStatusFilter === st.id
                              ? 'bg-slate-800 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {paginatedStaff.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-slate-800 rounded-2xl space-y-2">
                    <Users className="w-8 h-8 text-slate-600 mx-auto" />
                    <p className="text-xs font-medium text-slate-300">
                      {cashiers.length === 0
                        ? 'Todavía no agregaste integrantes a tu equipo'
                        : 'No hay integrantes que coincidan con los filtros'}
                    </p>
                    {cashiers.length === 0 && (
                      <button
                        type="button"
                        onClick={openCreateStaffModal}
                        className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Crear el primer usuario
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {paginatedStaff.map((member) => {
                      const isToggling = togglingStaffId === member.id;
                      const roleInfo = STAFF_ROLES[member.role] || STAFF_ROLES.cashier;
                      return (
                        <div
                          key={member.id}
                          className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition ${
                            member.is_active
                              ? 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                              : 'bg-slate-950/40 border-slate-800/60 opacity-70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                                  member.is_active
                                    ? 'bg-emerald-500/10 text-emerald-400'
                                    : 'bg-slate-800 text-slate-500'
                                }`}
                              >
                                {member.full_name?.[0]?.toUpperCase() || 'U'}
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-semibold text-sm text-slate-100 truncate">{member.full_name}</h3>
                                <div className="text-xs text-slate-400 font-mono truncate">@{member.username}</div>
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {roleInfo.permissions.map((perm) => (
                                    <span
                                      key={perm}
                                      className="text-[10px] px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-400"
                                    >
                                      {perm}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${roleInfo.badgeClass}`}>
                              {roleInfo.shortLabel}
                            </span>
                          </div>

                          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => handleToggleCashier(member.id)}
                              className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              <span
                                className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                                  member.is_active ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                                }`}
                              >
                                <span className="w-4 h-4 rounded-full bg-white shadow" />
                              </span>
                              {isToggling ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Loader2 className="w-3 h-3 animate-spin" /> Actualizando...
                                </span>
                              ) : (
                                <span className={member.is_active ? 'text-emerald-300' : 'text-slate-400'}>
                                  {member.is_active ? 'Activo' : 'Inactivo'}
                                </span>
                              )}
                            </button>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isToggling}
                                onClick={() => openEditStaffModal(member)}
                                title="Editar usuario y rol"
                                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isToggling}
                                onClick={() => setDeleteStaffTarget(member)}
                                title="Eliminar integrante"
                                className="p-2 rounded-xl bg-slate-900 hover:bg-red-500/15 border border-slate-800 hover:border-red-500/30 text-slate-400 hover:text-red-300 disabled:opacity-40 cursor-pointer transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {filteredStaff.length > 0 && (
                  <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400">
                    <div className="flex items-center gap-3">
                      <span>
                        Mostrando <strong className="text-slate-200">{paginatedStaff.length}</strong> de{' '}
                        <strong className="text-slate-200">{filteredStaff.length}</strong> · Página{' '}
                        <strong className="text-slate-200">{safeStaffPage}</strong> de{' '}
                        <strong className="text-slate-200">{totalStaffPages}</strong>
                      </span>
                      <select
                        value={staffPageSize}
                        onChange={(e) => {
                          setStaffPageSize(Number(e.target.value));
                          setStaffPage(1);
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
                        disabled={safeStaffPage <= 1}
                        onClick={() => setStaffPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                      </button>
                      <button
                        type="button"
                        disabled={safeStaffPage >= totalStaffPages}
                        onClick={() => setStaffPage((p) => Math.min(totalStaffPages, p + 1))}
                        className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                      >
                        Siguiente <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 6: QR DE MOSTRADOR */}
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

      {/* MODAL CONFIRMAR ENVÍO DE NUEVA NOTIFICACIÓN PUSH */}
      {confirmSendNotifOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">¿Confirmar envío de notificación?</h3>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2 text-xs">
              <div>
                <span className="text-slate-400 block">Título:</span>
                <span className="font-bold text-slate-100">{notifForm.title}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Mensaje:</span>
                <span className="text-slate-300">{notifForm.body}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-800">
                <span className="text-slate-400">Alcance estimado:</span>
                <span className="font-bold text-emerald-400">
                  {getDevicesForTarget(notifForm.target_type)} dispositivo(s)
                </span>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={sendingNotif}
                onClick={() => setConfirmSendNotifOpen(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Revisar
              </button>
              <button
                type="button"
                disabled={sendingNotif}
                onClick={handleConfirmSendNotif}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {sendingNotif ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando...</span>
                  </>
                ) : (
                  'Sí, enviar ahora'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR REENVÍO DE NOTIFICACIÓN EXISTENTE */}
      {resendTarget && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">¿Volver a enviar esta notificación?</h3>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-1.5 text-xs">
              <div className="font-bold text-slate-100">{resendTarget.title}</div>
              <p className="text-slate-300">{resendTarget.body}</p>
              <div className="text-[11px] text-emerald-400 pt-1">
                Segmento: {(PUSH_SEGMENTS[resendTarget.target_type] || PUSH_SEGMENTS.all).label}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(resendingId)}
                onClick={() => setResendTarget(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={Boolean(resendingId)}
                onClick={handleConfirmResendNotif}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {resendingId ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Reenviando...</span>
                  </>
                ) : (
                  'Sí, reenviar'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CLIENTES AFILIADOS (Paginado + Buscador + Descarga CSV) */}
      {showCustomersModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" /> Clientes Afiliados ({custModalData.total})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Listado completo de clientes registrados en {business.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomersModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={custSearch}
                  onChange={(e) => {
                    setCustSearch(e.target.value);
                    setCustPage(1);
                  }}
                  placeholder="Buscar por nombre o número de teléfono..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={exportingCsv || custModalData.total === 0}
                className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition shrink-0"
              >
                <Download className="w-4 h-4" />
                {exportingCsv ? 'Generando CSV...' : 'Descargar CSV'}
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-800/80 rounded-2xl bg-slate-950/60">
              {loadingCustModal ? (
                <div className="py-10 text-center text-xs text-slate-400">Cargando clientes...</div>
              ) : custModalData.items.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No se encontraron clientes con ese criterio.
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4 font-medium">Nombre</th>
                      <th className="py-3 px-4 font-medium">Teléfono / Contacto</th>
                      <th className="py-3 px-4 font-medium text-right">
                        {isStamps ? 'Sellos' : 'Puntos'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {custModalData.items.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-900/70 transition">
                        <td className="py-3 px-4 font-medium text-slate-100">{c.full_name}</td>
                        <td className="py-3 px-4 text-slate-300 font-mono">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="w-3 h-3 text-slate-500" />
                            {c.phone || c.email || '—'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-400">
                          {c.points_balance} {unitPlural}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              <span>
                Página <strong className="text-slate-200">{custModalData.page}</strong> de{' '}
                <strong className="text-slate-200">{custModalData.total_pages}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={custModalData.page <= 1}
                  onClick={() => setCustPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                </button>
                <button
                  type="button"
                  disabled={custModalData.page >= custModalData.total_pages}
                  onClick={() => setCustPage((p) => Math.min(custModalData.total_pages, p + 1))}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  Siguiente <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR BENEFICIO */}
      {rewardModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base font-bold">
                {editingReward ? 'Editar Beneficio' : 'Nuevo Beneficio'}
              </h2>
              <button
                type="button"
                disabled={savingReward}
                onClick={() => setRewardModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRequestConfirmReward} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Nombre del premio</label>
                <input
                  required
                  disabled={savingReward}
                  value={rewardForm.title}
                  onChange={(e) => setRewardForm({ ...rewardForm, title: e.target.value })}
                  placeholder="Ej. Café Americano Gratis o 20% de Descuento"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Descripción o condiciones (opcional)</label>
                <textarea
                  rows={2}
                  disabled={savingReward}
                  value={rewardForm.description}
                  onChange={(e) => setRewardForm({ ...rewardForm, description: e.target.value })}
                  placeholder="Ej. Válido de lunes a viernes en local"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  {isStamps ? 'Sellos requeridos para canjear' : 'Puntos requeridos para canjear'}
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  disabled={savingReward}
                  value={rewardForm.points_cost}
                  onChange={(e) => setRewardForm({ ...rewardForm, points_cost: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              <label className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs text-slate-300">Visible y disponible para canje</span>
                <input
                  type="checkbox"
                  disabled={savingReward}
                  checked={rewardForm.is_active}
                  onChange={(e) => setRewardForm({ ...rewardForm, is_active: e.target.checked })}
                  className="accent-emerald-500 w-4 h-4"
                />
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingReward}
                  onClick={() => setRewardModalOpen(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingReward}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  {editingReward ? 'Guardar Cambios' : 'Crear Beneficio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR CREACIÓN / EDICIÓN DE BENEFICIO */}
      {confirmSaveRewardOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">
              {editingReward ? '¿Confirmar cambios del beneficio?' : '¿Confirmar nuevo beneficio?'}
            </h3>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Premio:</span>
                <span className="font-semibold text-slate-100 text-right">{rewardForm.title}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Costo:</span>
                <span className="font-bold text-emerald-400">
                  {rewardForm.points_cost} {unitPlural}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Estado:</span>
                <span className={rewardForm.is_active ? 'text-emerald-300' : 'text-slate-400'}>
                  {rewardForm.is_active ? 'Activo y visible' : 'Pausado'}
                </span>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={savingReward}
                onClick={() => setConfirmSaveRewardOpen(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Volver a revisar
              </button>
              <button
                type="button"
                disabled={savingReward}
                onClick={handleConfirmSaveReward}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 disabled:cursor-not-allowed text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingReward ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : editingReward ? (
                  'Sí, actualizar'
                ) : (
                  'Sí, crear'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR ELIMINACIÓN DE BENEFICIO */}
      {deleteRewardTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">¿Eliminar beneficio?</h3>
            <p className="text-xs text-slate-400">
              Vas a eliminar <strong className="text-slate-200">"{deleteRewardTarget.title}"</strong>. Los canjes ya realizados en el historial se conservarán intactos.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={deletingReward}
                onClick={() => setDeleteRewardTarget(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingReward}
                onClick={handleConfirmDeleteReward}
                className="flex-1 bg-red-500 hover:bg-red-400 disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {deletingReward ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Eliminando...</span>
                  </>
                ) : (
                  'Sí, eliminar'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR INTEGRANTE DEL EQUIPO */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                {editingStaff ? 'Editar Integrante y Rol' : 'Nuevo Integrante del Equipo'}
              </h2>
              <button
                type="button"
                disabled={savingStaff}
                onClick={() => setStaffModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRequestConfirmStaff} autoComplete="off" className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Nombre completo</label>
                  <input
                    required
                    disabled={savingStaff}
                    value={staffForm.full_name}
                    onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                    placeholder="Ej. María González"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Usuario de acceso</label>
                  <input
                    required
                    disabled={savingStaff}
                    autoComplete="new-username"
                    value={staffForm.username}
                    onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value.replace(/\s+/g, '') })}
                    placeholder="Ej. maria_caja"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Selector de Rol Predefinido */}
              <div>
                <label className="text-xs text-slate-400 block mb-2">Rol predefinido y permisos</label>
                <div className="space-y-2">
                  {Object.values(STAFF_ROLES).map((roleOpt) => {
                    const selected = staffForm.role === roleOpt.id;
                    return (
                      <button
                        key={roleOpt.id}
                        type="button"
                        disabled={savingStaff}
                        onClick={() => setStaffForm({ ...staffForm, role: roleOpt.id })}
                        className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer disabled:opacity-60 ${
                          selected
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-slate-800 bg-slate-950/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-slate-100">{roleOpt.label}</span>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${roleOpt.badgeClass}`}>
                            {roleOpt.shortLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">{roleOpt.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 flex items-center gap-1.5 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                  {editingStaff ? 'Nueva contraseña (dejar vacío para mantener actual)' : 'Contraseña de acceso'}
                </label>
                <input
                  type="password"
                  required={!editingStaff}
                  disabled={savingStaff}
                  autoComplete="new-password"
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  placeholder="Mín. 8 caracteres, 1 mayúscula y 1 número"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              <label className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs text-slate-300">Cuenta activa (puede iniciar sesión)</span>
                <input
                  type="checkbox"
                  disabled={savingStaff}
                  checked={staffForm.is_active}
                  onChange={(e) => setStaffForm({ ...staffForm, is_active: e.target.checked })}
                  className="accent-emerald-500 w-4 h-4"
                />
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingStaff}
                  onClick={() => setStaffModalOpen(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  {editingStaff ? 'Guardar Cambios' : 'Crear Integrante'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR CREACIÓN / EDICIÓN DE INTEGRANTE */}
      {confirmSaveStaffOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">
              {editingStaff ? '¿Confirmar cambios del usuario?' : '¿Confirmar nuevo integrante?'}
            </h3>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Nombre:</span>
                <span className="font-semibold text-slate-100 text-right">{staffForm.full_name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Usuario:</span>
                <span className="font-mono text-slate-200">@{staffForm.username}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Rol asignado:</span>
                <span className="font-semibold text-emerald-400">
                  {STAFF_ROLES[staffForm.role]?.label || staffForm.role}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Estado:</span>
                <span className={staffForm.is_active ? 'text-emerald-300' : 'text-slate-400'}>
                  {staffForm.is_active ? 'Activo' : 'Inactivo'}
                </span>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={savingStaff}
                onClick={() => setConfirmSaveStaffOpen(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Volver a revisar
              </button>
              <button
                type="button"
                disabled={savingStaff}
                onClick={handleConfirmSaveStaff}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 disabled:cursor-not-allowed text-slate-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingStaff ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : editingStaff ? (
                  'Sí, actualizar'
                ) : (
                  'Sí, crear'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR ELIMINACIÓN DE INTEGRANTE */}
      {deleteStaffTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">¿Eliminar integrante?</h3>
            <p className="text-xs text-slate-400">
              Vas a revocar el acceso y eliminar a{' '}
              <strong className="text-slate-200">{deleteStaffTarget.full_name}</strong> (
              <span className="font-mono">@{deleteStaffTarget.username}</span>). Los movimientos registrados anteriormente en caja se mantendrán en el historial.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={deletingStaff}
                onClick={() => setDeleteStaffTarget(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingStaff}
                onClick={handleConfirmDeleteStaff}
                className="flex-1 bg-red-500 hover:bg-red-400 disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {deletingStaff ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Eliminando...</span>
                  </>
                ) : (
                  'Sí, eliminar'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR CIERRE DE SESIÓN */}
      <LogoutConfirmModal
        open={logoutModalOpen}
        userName={user?.full_name}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={() => {
          setLogoutModalOpen(false);
          logout();
        }}
      />
    </div>
  );
}