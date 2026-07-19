import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Ban,
  Briefcase,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  History,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { banEmployee, createEmployee, createEmployeeWarning, fetchEmployeeWarnings, fetchEmployees, unbanEmployee, updateEmployee } from '../services/api';
import { useAuth } from '../hooks/useAuth';

type EmployeeType = 'internal' | 'external';

interface Employee {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  position?: string | null;
  department?: string | null;
  phone_number?: string | null;
  employee_type: EmployeeType;
  profile_photo_url?: string | null;
  is_active: boolean;
  is_staff: boolean;
}

interface EmployeeForm {
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  position: string;
  department: string;
  phone_number: string;
  employee_type: EmployeeType;
  profile_photo: File | null;
}

interface EmployeeWarning {
  id: number;
  subject: string;
  message: string;
  emailed: boolean;
  created_at: string;
  author_name?: string;
}

const emptyForm: EmployeeForm = {
  first_name: '',
  last_name: '',
  username: '',
  email: '',
  position: '',
  department: '',
  phone_number: '',
  employee_type: 'internal',
  profile_photo: null,
};

const PAGE_SIZE = 5;

const compressImage = (file: File): Promise<File> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 720;
        const scale = Math.min(maxSize / image.width, maxSize / image.height, 1);
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        if (!context) {
          resolve(file);
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.78);
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
};

const Employees: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<EmployeeType>('internal');
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [editingRoleId, setEditingRoleId] = useState<number | null>(null);
  const [editingRole, setEditingRole] = useState('');
  const [warningEmployee, setWarningEmployee] = useState<Employee | null>(null);
  const [warningForm, setWarningForm] = useState({ subject: '', message: '' });
  const [warningHistory, setWarningHistory] = useState<EmployeeWarning[]>([]);
  const [warningHistoryLoading, setWarningHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}') as Employee;
    } catch {
      return {} as Employee;
    }
  }, []);

  const loadEmployees = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    setRefreshing(true);
    try {
      const data = await fetchEmployees();
      setEmployees(Array.isArray(data) ? data : []);
      setError(null);
    } catch (error) {
      console.error('Error loading employees:', error);
      setError('Impossible de charger les employés.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const handleRealtimeChange = () => loadEmployees(false);
    window.addEventListener('rundicheck:data-changed', handleRealtimeChange);
    loadEmployees(true);
    const refreshInterval = window.setInterval(() => loadEmployees(false), 5000);
    return () => {
      window.removeEventListener('rundicheck:data-changed', handleRealtimeChange);
      window.clearInterval(refreshInterval);
    };
  }, [loadEmployees]);

  const filteredEmployees = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return employees.filter((employee) => {
      const matchesType = employee.employee_type === activeTab;
      const searchable = `${employee.first_name} ${employee.last_name} ${employee.username} ${employee.email} ${employee.position || ''}`.toLowerCase();
      return matchesType && (!normalizedSearch || searchable.includes(normalizedSearch));
    });
  }, [employees, activeTab, searchTerm]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, searchTerm, employees.length]);

  const totalPages = Math.max(Math.ceil(filteredEmployees.length / PAGE_SIZE), 1);
  const paginatedEmployees = useMemo(
    () => filteredEmployees.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredEmployees, page],
  );

  const stats = useMemo(() => ({
    internal: employees.filter((employee) => employee.employee_type === 'internal' && employee.is_active).length,
    external: employees.filter((employee) => employee.employee_type === 'external' && employee.is_active).length,
    banned: employees.filter((employee) => !employee.is_active).length,
  }), [employees]);

  const employeeName = (employee: Employee) => {
    return `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.full_name || employee.username;
  };

  const initials = (employee: Employee) => employeeName(employee)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();

  const resetForm = () => {
    setForm({ ...emptyForm, employee_type: activeTab });
    setPreviewUrl(null);
  };

  const openForm = () => {
    resetForm();
    setShowForm(true);
  };

  const handlePhotoChange = async (file?: File) => {
    if (!file) return;
    const compressed = await compressImage(file);
    setForm((current) => ({ ...current, profile_photo: compressed }));
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(compressed));
  };

  const buildPayload = () => {
    const payload = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (value !== null && value !== '') {
        payload.append(key, value as string | Blob);
      }
    });
    return payload;
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createEmployee(buildPayload());
      setSuccess('Employé enregistré avec succès.');
      setShowForm(false);
      resetForm();
      await loadEmployees();
      setTimeout(() => setSuccess(null), 2400);
    } catch (error: any) {
      setError(error.response?.data ? JSON.stringify(error.response.data) : "Impossible d'enregistrer cet employé.");
    } finally {
      setSaving(false);
    }
  };

  const saveRole = async (employee: Employee) => {
    setSaving(true);
    setError(null);
    try {
      await updateEmployee(String(employee.id), { ...employee, position: editingRole });
      setEmployees((current) => current.map((item) => item.id === employee.id ? { ...item, position: editingRole } : item));
      setEditingRoleId(null);
      setSuccess('Fonction mise à jour.');
      setTimeout(() => setSuccess(null), 2000);
    } catch {
      setError('Impossible de modifier la fonction.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (employee: Employee) => {
    if (employee.id === currentUser.id) {
      setError('Vous ne pouvez pas bannir votre propre compte.');
      return;
    }
    const confirmed = window.confirm(
      employee.is_active
        ? `Bannir ${employeeName(employee)} ? Ses accès seront révoqués.`
        : `Débannir ${employeeName(employee)} ? Il réintégrera les listes actives.`
    );
    if (!confirmed) return;
    setSaving(true);
    try {
      const updated = employee.is_active
        ? await banEmployee(String(employee.id))
        : await unbanEmployee(String(employee.id));
      setEmployees((current) => current.map((item) => item.id === employee.id ? updated : item));
      setSuccess(employee.is_active ? 'Employé banni et retiré des pointages actifs.' : 'Employé débanni et réintégré aux pointages actifs.');
      setTimeout(() => setSuccess(null), 2400);
    } catch (error: any) {
      setError(error.response?.data?.error || "Impossible de modifier l'état de cet employé.");
    } finally {
      setSaving(false);
    }
  };

  const openWarningModal = async (employee: Employee) => {
    setWarningEmployee(employee);
    setWarningForm({ subject: '', message: '' });
    setWarningHistory([]);
    setWarningHistoryLoading(true);
    try {
      const history = await fetchEmployeeWarnings(String(employee.id));
      setWarningHistory(Array.isArray(history) ? history : []);
    } catch {
      setWarningHistory([]);
    } finally {
      setWarningHistoryLoading(false);
    }
  };

  const handleWarningSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!warningEmployee) return;
    setSaving(true);
    setError(null);
    try {
      const warning = await createEmployeeWarning(String(warningEmployee.id), warningForm);
      setWarningHistory((current) => [warning, ...current]);
      setWarningForm({ subject: '', message: '' });
      setSuccess(warning.emailed ? 'Avertissement enregistré et envoyé par email.' : 'Avertissement enregistré. Email non envoyé ou backend email non configuré.');
      setTimeout(() => setSuccess(null), 2800);
    } catch (error: any) {
      setError(error.response?.data ? JSON.stringify(error.response.data) : "Impossible d'envoyer l'avertissement.");
    } finally {
      setSaving(false);
    }
  };

  const EmployeeAvatar = ({ employee }: { employee: Employee }) => (
    <div className="w-11 h-11 rounded-full bg-indigo-600 overflow-hidden flex items-center justify-center shrink-0">
      {employee.profile_photo_url ? (
        <img src={employee.profile_photo_url} alt={employeeName(employee)} className="w-full h-full object-cover" />
      ) : (
        <span className="text-white text-sm font-semibold">{initials(employee)}</span>
      )}
    </div>
  );

  const RoleEditor = ({ employee }: { employee: Employee }) => (
    editingRoleId === employee.id ? (
      <div className="flex items-center gap-2">
        <input
          value={editingRole}
          onChange={(event) => setEditingRole(event.target.value)}
          className="w-full min-w-0 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
          autoFocus
        />
        <button onClick={() => saveRole(employee)} className="p-2 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200" aria-label="Enregistrer">
          <Check className="w-4 h-4" />
        </button>
        <button onClick={() => setEditingRoleId(null)} className="p-2 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200" aria-label="Annuler">
          <X className="w-4 h-4" />
        </button>
      </div>
    ) : (
      <button
        onClick={() => {
          setEditingRoleId(employee.id);
          setEditingRole(employee.position || '');
        }}
        className="inline-flex items-center gap-2 text-sm text-slate-700 hover:text-indigo-600"
      >
        <Briefcase className="w-4 h-4" />
        {employee.position || 'Fonction non définie'}
        <Edit3 className="w-3.5 h-3.5" />
      </button>
    )
  );

  return (
    <div className="flex h-screen bg-slate-50">

      <motion.aside
        animate={{ width: sidebarCollapsed ? 80 : 280 }}
        transition={{ duration: 0.3 }}
        className="desktop-dashboard-sidebar fixed left-0 top-16 bottom-0 z-20 hidden flex-col overflow-hidden border-r border-slate-200 bg-white shadow-sm lg:flex"
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200">
          <AnimatePresence mode="wait">
            {!sidebarCollapsed && (
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex items-center gap-2">
                <img src="/images/RundiCheck.png" alt="RundiCheck Logo" className="logo-mark h-8 w-auto object-contain" />
                <span className="font-bold text-slate-900 text-lg">RundiCheck</span>
              </motion.div>
            )}
          </AnimatePresence>
          <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="p-2 hover:bg-slate-100 rounded-lg transition-colors" aria-label="Navigation">
            {sidebarCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {[
            { icon: <Activity className="w-5 h-5" />, label: 'Dashboard', path: '/dashboard' },
            { icon: <Users className="w-5 h-5" />, label: 'Employés', path: '/employees' },
            { icon: <Calendar className="w-5 h-5" />, label: 'Présences', path: '/attendance' },
            { icon: <FileText className="w-5 h-5" />, label: 'Congés', path: '/dashboard?view=leaves' },
            { icon: <MessageSquare className="w-5 h-5" />, label: 'Avertissements', path: '/dashboard?view=warnings' },
            { icon: <History className="w-5 h-5" />, label: 'Historique', path: '/dashboard?view=history' },
          ].map((item) => (
            <button
              key={item.path}
              onClick={() => {
                navigate(item.path);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                `${location.pathname}${location.search}` === item.path || (!item.path.includes('?') && location.pathname === item.path) ? 'bg-indigo-50 text-indigo-600' : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-600'
              }`}
            >
              {item.icon}
              {!sidebarCollapsed && <span className="text-sm font-medium whitespace-nowrap">{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-2 text-slate-700 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition-colors">
            <LogOut className="w-5 h-5" />
            {!sidebarCollapsed && <span className="text-sm font-medium">Déconnexion</span>}
          </button>
        </div>
      </motion.aside>

      <div className={`dashboard-content-shell flex-1 min-w-0 overflow-auto transition-[margin] duration-200 ease-out ${sidebarCollapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'}`}>
        <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
          <div className="px-4 sm:px-6 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Employés</h1>
                <p className="text-slate-600 text-sm mt-1">Gestion interne/externe, rôles, photos et accès</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => loadEmployees(true)} disabled={refreshing} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
              <button onClick={openForm} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: 'Internes actifs', value: stats.internal, color: 'bg-emerald-100 text-emerald-700' },
              { label: 'Externes actifs', value: stats.external, color: 'bg-blue-100 text-blue-700' },
              { label: 'Bannis', value: stats.banned, color: 'bg-rose-100 text-rose-700' },
            ].map((stat) => (
              <div key={stat.label} className="bg-white rounded-lg border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-500">{stat.label}</p>
                    <p className="mt-1 text-3xl font-bold text-slate-900">{stat.value}</p>
                  </div>
                  <div className={`p-3 rounded-lg ${stat.color}`}><Users className="w-5 h-5" /></div>
                </div>
              </div>
            ))}
          </div>

          <AnimatePresence>
            {error && <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</motion.div>}
            {success && <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</motion.div>}
          </AnimatePresence>

          <section className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                {[
                  { key: 'internal' as const, label: 'Employés internes' },
                  { key: 'external' as const, label: 'Employés externes' },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`px-3 py-2 rounded-md text-sm font-semibold transition-colors ${activeTab === tab.key ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Rechercher..."
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  className="pl-9 pr-4 py-2 w-full sm:w-72 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
                />
              </div>
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Employé</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Contact</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Fonction</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Statut</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr><td colSpan={5} className="px-6 py-12 text-center"><Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" /></td></tr>
                  ) : filteredEmployees.length === 0 ? (
                    <tr><td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-500">Aucun employé trouvé</td></tr>
                  ) : paginatedEmployees.map((employee, index) => (
                    <motion.tr key={employee.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.02 }} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <EmployeeAvatar employee={employee} />
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{employeeName(employee)}</p>
                            <p className="text-xs text-slate-500">@{employee.username}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">{employee.email}</td>
                      <td className="px-6 py-4"><RoleEditor employee={employee} /></td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${employee.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                          {employee.is_active ? 'Actif' : 'Banni'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => openWarningModal(employee)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 text-amber-700 text-sm font-semibold hover:bg-amber-100">
                            <Mail className="w-4 h-4" />
                            Avertir
                          </button>
                          <button disabled={saving || employee.id === currentUser.id} onClick={() => handleToggleActive(employee)} className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold disabled:opacity-40 ${employee.is_active ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
                            {employee.is_active ? <Ban className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                            {employee.is_active ? 'Bannir' : 'Débannir'}
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:hidden p-4 space-y-3">
              {loading ? (
                <div className="py-10 text-center"><Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" /></div>
              ) : filteredEmployees.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">Aucun employé trouvé</p>
              ) : paginatedEmployees.map((employee) => (
                <motion.div key={employee.id} layout className="rounded-lg border border-slate-200 p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <EmployeeAvatar employee={employee} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{employeeName(employee)}</p>
                          <p className="text-xs text-slate-500 break-all">{employee.email}</p>
                        </div>
                        <span className={`shrink-0 px-2 py-1 rounded-full text-xs font-semibold ${employee.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                          {employee.is_active ? 'Actif' : 'Banni'}
                        </span>
                      </div>
                      <div className="mt-3"><RoleEditor employee={employee} /></div>
                      <button onClick={() => openWarningModal(employee)} className="mt-4 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-amber-50 text-amber-700 text-sm font-semibold hover:bg-amber-100">
                        <Mail className="w-4 h-4" />
                        Avertir
                      </button>
                      <button disabled={saving || employee.id === currentUser.id} onClick={() => handleToggleActive(employee)} className={`mt-2 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold disabled:opacity-40 ${employee.is_active ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
                        {employee.is_active ? <Ban className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                        {employee.is_active ? 'Bannir' : 'Débannir'}
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>

            {filteredEmployees.length > PAGE_SIZE && (
              <div className="flex flex-col gap-3 border-t border-slate-200 p-4 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                <span>Page {page} / {totalPages}</span>
                <div className="flex gap-2">
                  <button onClick={() => setPage((value) => Math.max(value - 1, 1))} disabled={page <= 1} className="rounded-lg border border-slate-200 px-3 py-2 font-semibold disabled:opacity-40">Précédent</button>
                  <button onClick={() => setPage((value) => Math.min(value + 1, totalPages))} disabled={page >= totalPages} className="rounded-lg border border-slate-200 px-3 py-2 font-semibold disabled:opacity-40">Suivant</button>
                </div>
              </div>
            )}
          </section>
        </main>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.form onSubmit={handleCreate} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] overflow-auto">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Nouvel employé</h2>
                  <p className="text-sm text-slate-500">Photo, identité, rôle et segmentation</p>
                </div>
                <button type="button" onClick={() => setShowForm(false)} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Fermer"><X className="w-5 h-5" /></button>
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="sm:col-span-2 flex flex-col items-center justify-center gap-3 p-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 cursor-pointer hover:bg-slate-100">
                  {previewUrl ? <img src={previewUrl} alt="Prévisualisation" className="w-24 h-24 rounded-full object-cover" /> : <Camera className="w-8 h-8 text-slate-400" />}
                  <span className="text-sm font-medium text-slate-700">Photo de profil</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(event) => handlePhotoChange(event.target.files?.[0])} />
                </label>

                <input required placeholder="Prénom" value={form.first_name} onChange={(event) => setForm({ ...form, first_name: event.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                <input required placeholder="Nom" value={form.last_name} onChange={(event) => setForm({ ...form, last_name: event.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                <input required placeholder="Nom utilisateur" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                <input required type="email" placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                <select value={form.employee_type} onChange={(event) => setForm({ ...form, employee_type: event.target.value as EmployeeType })} className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                  <option value="internal">Employé interne</option>
                  <option value="external">Employé externe</option>
                </select>
                <input placeholder="Fonction / rôle" value={form.position} onChange={(event) => setForm({ ...form, position: event.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                <input placeholder="Département" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} className="px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                <input placeholder="Téléphone" value={form.phone_number} onChange={(event) => setForm({ ...form, phone_number: event.target.value })} className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>

              <div className="p-5 border-t border-slate-200 flex justify-end gap-3">
                <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50">Annuler</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Enregistrer
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {warningEmployee && (
          <motion.div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.form onSubmit={handleWarningSubmit} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] overflow-auto">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Avertissement écrit</h2>
                  <p className="text-sm text-slate-500">{employeeName(warningEmployee)} recevra cet avertissement par email</p>
                </div>
                <button type="button" onClick={() => setWarningEmployee(null)} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Fermer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-900">Historique des avertissements</h3>
                    {warningHistoryLoading && <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />}
                  </div>
                  <div className="mt-3 max-h-40 space-y-2 overflow-auto pr-1">
                    {warningHistoryLoading ? (
                      <p className="text-sm text-slate-500">Chargement...</p>
                    ) : warningHistory.length === 0 ? (
                      <p className="text-sm text-slate-500">Aucun avertissement enregistré.</p>
                    ) : warningHistory.map((warning) => (
                      <article key={warning.id} className="rounded-lg bg-white border border-slate-200 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-slate-900">{warning.subject}</p>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${warning.emailed ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                            {warning.emailed ? 'Email envoyé' : 'Non envoyé'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{new Date(warning.created_at).toLocaleString()}</p>
                        <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">{warning.message}</p>
                      </article>
                    ))}
                  </div>
                </section>
                <input
                  required
                  placeholder="Objet de l'avertissement"
                  value={warningForm.subject}
                  onChange={(event) => setWarningForm({ ...warningForm, subject: event.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <textarea
                  required
                  rows={6}
                  placeholder="Détail de l'avertissement..."
                  value={warningForm.message}
                  onChange={(event) => setWarningForm({ ...warningForm, message: event.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="p-5 border-t border-slate-200 flex justify-end gap-3">
                <button type="button" onClick={() => setWarningEmployee(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50">Annuler</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-white font-semibold hover:bg-amber-600 disabled:opacity-60">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Envoyer
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Employees;
