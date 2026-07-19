import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  Calendar,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  History,
  Loader2,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { fetchKioskAttendance, markAttendanceStatus } from '../services/api';
import { useAuth } from '../hooks/useAuth';

interface UserProfile {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  position?: string | null;
  department?: string | null;
  profile_photo_url?: string | null;
  is_staff?: boolean;
}

interface AttendanceRecord {
  id: number;
  user: number;
  username: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  profile_photo_url?: string | null;
  date: string;
  check_in_time: string | null;
  check_out_time: string | null;
  status: 'present' | 'absent' | 'late' | 'on_leave';
  late_minutes?: number;
  working_hours?: number | null;
}

interface KioskRow {
  employee: UserProfile;
  attendance: AttendanceRecord | null;
}

type MarkableStatus = 'present' | 'late' | 'absent';

interface ShiftState {
  is_active: boolean;
  is_closed: boolean;
  started_at?: string | null;
  closed_at?: string | null;
  auto_start_at?: string | null;
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const PAGE_SIZE = 5;

const Attendance: React.FC = () => {
  const [rows, setRows] = useState<KioskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [savingId, setSavingId] = useState<number | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [shiftState, setShiftState] = useState<ShiftState | null>(null);
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}') as UserProfile;
    } catch {
      return {} as UserProfile;
    }
  }, []);

  const canMarkAbsent = !!currentUser.is_staff;

  const loadKiosk = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    setRefreshing(true);
    try {
      const data = await fetchKioskAttendance(selectedDate);
      setRows(data.employees || []);
      setShiftState(data.shift || null);
      setLastUpdated(new Date());
      setError(null);
    } catch (error) {
      console.error('Error loading kiosk attendance:', error);
      setError("Impossible de charger la liste des présences.");
      setRows([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleRealtimeChange = () => loadKiosk(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('rundicheck:data-changed', handleRealtimeChange);
    loadKiosk(true);
    const refreshInterval = window.setInterval(() => loadKiosk(false), 3000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('rundicheck:data-changed', handleRealtimeChange);
      window.clearInterval(refreshInterval);
    };
  }, [loadKiosk]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return rows.filter(({ employee }) => {
      const searchable = `${employee.first_name} ${employee.last_name} ${employee.username} ${employee.position || ''}`.toLowerCase();
      return !normalizedSearch || searchable.includes(normalizedSearch);
    });
  }, [rows, searchTerm]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, selectedDate, rows.length]);

  const totalPages = Math.max(Math.ceil(filteredRows.length / PAGE_SIZE), 1);
  const paginatedRows = useMemo(
    () => filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredRows, page],
  );

  const stats = useMemo(() => {
    const total = rows.length;
    const present = rows.filter((row) => row.attendance?.status === 'present').length;
    const late = rows.filter((row) => row.attendance?.status === 'late').length;
    const absent = rows.filter((row) => row.attendance?.status === 'absent').length;
    return { total, present, late, absent, pending: total - present - late - absent };
  }, [rows]);

  const employeeName = (employee: UserProfile) => {
    return `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.full_name || employee.username;
  };

  const initials = (employee: UserProfile) => {
    return employeeName(employee)
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  };

  const markStatus = async (employee: UserProfile, status: MarkableStatus) => {
    if (shiftState?.is_closed || !shiftState?.is_active) {
      setError(shiftState?.is_closed
        ? 'Le travail global est clôturé pour cette journée.'
        : "Le pointage n'est pas encore actif. L'administrateur doit commencer le travail ou attendre 09:00.");
      return;
    }

    const row = rows.find((item) => item.employee.id === employee.id);
    if (row?.attendance?.status && ['present', 'late', 'absent'].includes(row.attendance.status)) {
      setError(`${employeeName(employee)} possède déjà un statut verrouillé pour cette date.`);
      return;
    }

    setSavingId(employee.id);
    setError(null);
    try {
      const updatedRecord = await markAttendanceStatus({
        user_id: employee.id,
        date: selectedDate,
        status,
      });

      setRows((currentRows) =>
        currentRows.map((row) =>
          row.employee.id === employee.id ? { ...row, attendance: updatedRecord } : row
        )
      );
      setSuccess(`${employeeName(employee)} marqué ${status === 'present' ? 'présent' : status === 'late' ? 'en retard' : 'absent'}.`);
      setTimeout(() => setSuccess(null), 2200);
      setLastUpdated(new Date());
    } catch (error: any) {
      const lockedRecord = error.response?.data?.record;
      if (lockedRecord) {
        setRows((currentRows) =>
          currentRows.map((row) =>
            row.employee.id === employee.id ? { ...row, attendance: lockedRecord } : row
          )
        );
      }
      setError(error.response?.data?.error || 'Action impossible pour ce pointage.');
    } finally {
      setSavingId(null);
    }
  };

  const statusBadge = (record: AttendanceRecord | null) => {
    if (!record) return <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">En attente</span>;
    if (record.status === 'present') return <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">Présent</span>;
    if (record.status === 'late') return <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">Retard {record.late_minutes || 0} min</span>;
    if (record.status === 'absent') return <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">Absent</span>;
    return <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">Congé</span>;
  };

  const formatDateTime = (value?: string | null) => {
    if (!value) return '-';
    return new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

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
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex items-center gap-2"
              >
                <img src="/images/RundiCheck.png" alt="RundiCheck Logo" className="logo-mark h-8 w-auto object-contain" />
                <span className="font-bold text-slate-900 text-lg">RundiCheck</span>
              </motion.div>
            )}
          </AnimatePresence>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label={sidebarCollapsed ? 'Ouvrir la navigation' : 'Réduire la navigation'}
          >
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
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors group ${
                `${location.pathname}${location.search}` === item.path || (!item.path.includes('?') && location.pathname === item.path)
                  ? 'bg-indigo-50 text-indigo-600'
                  : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-600'
              }`}
            >
              <div className="flex-shrink-0">{item.icon}</div>
              <AnimatePresence mode="wait">
                {!sidebarCollapsed && (
                  <motion.span
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 'auto' }}
                    exit={{ opacity: 0, width: 0 }}
                    className="text-sm font-medium whitespace-nowrap"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 text-slate-700 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition-colors group"
          >
            <LogOut className="w-5 h-5" />
            <AnimatePresence mode="wait">
              {!sidebarCollapsed && (
                <motion.span
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: 'auto' }}
                  exit={{ opacity: 0, width: 0 }}
                  className="text-sm font-medium"
                >
                  Déconnexion
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      </motion.aside>

      <div className={`dashboard-content-shell flex-1 min-w-0 overflow-auto transition-[margin] duration-200 ease-out ${sidebarCollapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'}`}>
        <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
          <div className="px-6 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src="/images/RundiCheck.png" alt="RundiCheck" className="logo-mark h-8 w-auto object-contain" />
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Présences</h1>
                <p className="text-slate-600 text-sm mt-1">Terminal kiosque pour valider les pointages du jour</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-slate-600">
                Date
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
                />
              </label>
              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${
                  isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                }`}
              >
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                <span>{isOnline ? 'Temps réel actif' : 'Mode local'}</span>
              </div>
              <button
                onClick={() => loadKiosk(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            {[
              { label: 'Employés', value: stats.total, icon: <Users className="w-5 h-5" />, className: 'bg-slate-100 text-slate-700' },
              { label: 'Présents', value: stats.present, icon: <UserCheck className="w-5 h-5" />, className: 'bg-emerald-100 text-emerald-700' },
              { label: 'Retards', value: stats.late, icon: <Clock className="w-5 h-5" />, className: 'bg-amber-100 text-amber-700' },
              { label: 'Absents', value: stats.absent, icon: <XCircle className="w-5 h-5" />, className: 'bg-rose-100 text-rose-700' },
              { label: 'En attente', value: stats.pending, icon: <ShieldCheck className="w-5 h-5" />, className: 'bg-blue-100 text-blue-700' },
            ].map((card) => (
              <div key={card.label} className="bg-white rounded-lg border border-slate-200 p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-500">{card.label}</p>
                    <p className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">{card.value}</p>
                  </div>
                  <div className={`p-3 rounded-lg ${card.className}`}>{card.icon}</div>
                </div>
              </div>
            ))}
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                {error}
              </motion.div>
            )}
            {success && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
              >
                {success}
              </motion.div>
            )}
          </AnimatePresence>

          <div className={`rounded-lg border px-4 py-3 text-sm ${
            shiftState?.is_closed
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : shiftState?.is_active
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}>
            {shiftState?.is_closed
              ? `Travail global clôturé à ${formatDateTime(shiftState.closed_at)}. Les actions sont verrouillées.`
              : shiftState?.is_active
                ? `Pointage actif depuis ${formatDateTime(shiftState.started_at || shiftState.auto_start_at)}.`
                : 'Pointage en attente. Activation automatique à 09:00 ou via le bouton maître admin.'}
          </div>

          <section className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Liste des employés</h2>
                <p className="text-sm text-slate-500 mt-1">
                  {lastUpdated ? `Dernière synchronisation: ${lastUpdated.toLocaleTimeString('fr-FR')}` : 'Synchronisation en cours'}
                </p>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Rechercher un employé..."
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  className="pl-9 pr-4 py-2 w-full sm:w-72 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Employé</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Statut actuel</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Heure</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Actions rapides</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-12 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
                          <p className="text-slate-500 text-sm">Chargement des employés...</p>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-12 text-center text-sm text-slate-500">
                        Aucun employé trouvé
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map(({ employee, attendance }, index) => {
                      const shiftLocked = Boolean(shiftState?.is_closed || !shiftState?.is_active);
                      const isLocked = shiftLocked || Boolean(attendance?.status && ['present', 'late', 'absent'].includes(attendance.status));
                      return (
                      <motion.tr
                        key={employee.id}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.02 }}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center overflow-hidden">
                              {employee.profile_photo_url ? (
                                <img src={employee.profile_photo_url} alt={employeeName(employee)} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-white text-sm font-semibold">{initials(employee)}</span>
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{employeeName(employee)}</p>
                              <p className="text-xs text-slate-500">{employee.position || employee.department || `@${employee.username}`}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">{statusBadge(attendance)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {attendance?.check_in_time
                            ? new Date(attendance.check_in_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                            : '-'}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-row flex-nowrap items-center gap-2">
                            <button
                              onClick={() => markStatus(employee, 'present')}
                              disabled={isLocked || savingId === employee.id}
                              title={isLocked ? 'Statut déjà verrouillé pour cette date' : 'Marquer présent'}
                              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2 sm:px-3 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <CheckCircle className="w-4 h-4" />
                              <span className="hidden sm:inline">Présent</span>
                            </button>

                            <button
                              onClick={() => markStatus(employee, 'late')}
                              disabled={isLocked || savingId === employee.id}
                              title={isLocked ? 'Statut déjà verrouillé pour cette date' : 'Marquer en retard'}
                              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-2 sm:px-3 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Clock className="w-4 h-4" />
                              <span className="hidden sm:inline">Retard</span>
                            </button>

                            <button
                              onClick={() => markStatus(employee, 'absent')}
                              disabled={isLocked || !canMarkAbsent || savingId === employee.id}
                              title={!canMarkAbsent ? "Réservé au secrétaire ou à l'administrateur" : undefined}
                              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-2 sm:px-3 text-white text-sm font-medium hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <XCircle className="w-4 h-4" />
                              <span className="hidden sm:inline">Absent</span>
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    )})
                  )}
                </tbody>
              </table>
            </div>
            {filteredRows.length > PAGE_SIZE && (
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
    </div>
  );
};

export default Attendance;
