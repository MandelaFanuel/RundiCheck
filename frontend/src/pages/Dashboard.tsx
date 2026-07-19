import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calendar, 
  FileText,
  Users, 
  Clock, 
  Activity, 
  ChevronLeft,
  ChevronRight,
  UserCheck,
  XCircle,
  Wifi,
  WifiOff,
  Search,
  LogOut,
  MoreVertical,
  MessageSquare,
  UserX,
  AlertCircle,
  PlayCircle,
  StopCircle,
  History
} from 'lucide-react';
import { closeWorkShift, fetchEmployees, getAttendanceStats, markAttendanceStatus, scheduleWorkShift, startWorkShift } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import DashboardShell from '../components/DashboardShell';
import AdminLeaveRequestsContent from '../components/AdminLeaveRequestsContent';
import AdminWarningsContent from '../components/AdminWarningsContent';
import AttendanceHistoryContent from '../components/AttendanceHistoryContent';

interface AttendanceRecord {
  id: number;
  user: number;
  username: string;
  first_name: string;
  last_name: string;
  profile_photo_url?: string | null;
  date: string;
  check_in_time: string | null;
  check_out_time: string | null;
  status: 'present' | 'absent' | 'late' | 'on_leave';
  late_minutes?: number;
}

interface KPIData {
  presenceRate: number;
  lateRate: number;
  absenceRate: number;
  lateWorkImpactRate: number;
}

interface EmployeeStats {
  id: number;
  full_name: string;
  username: string;
  presence_rate: number;
  late_rate: number;
  absence_rate: number;
  late_minutes: number;
}

interface EmployeeOption {
  id: number;
  first_name: string;
  last_name: string;
  username: string;
  is_active: boolean;
}

interface ShiftState {
  is_active: boolean;
  is_closed: boolean;
  started_at?: string | null;
  closed_at?: string | null;
  auto_start_at?: string | null;
  scheduled_start_time?: string | null;
  schedule_overridden_at?: string | null;
}

const dateToInputValue = (date: Date) => {
  const copy = new Date(date);
  copy.setMinutes(copy.getMinutes() - copy.getTimezoneOffset());
  return copy.toISOString().slice(0, 10);
};

const Dashboard: React.FC = () => {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const today = useMemo(() => dateToInputValue(new Date()), []);
  const yesterday = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return dateToInputValue(date);
  }, []);
  const [analysisDate, setAnalysisDate] = useState<string>(today);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [attendanceData, setAttendanceData] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [absentEmployeeId, setAbsentEmployeeId] = useState<string>('');
  const [absenceSaving, setAbsenceSaving] = useState<boolean>(false);
  const [kpiData, setKpiData] = useState<KPIData>({
    presenceRate: 0,
    lateRate: 0,
    absenceRate: 0,
    lateWorkImpactRate: 0,
  });
  const [employeeStats, setEmployeeStats] = useState<EmployeeStats[]>([]);
  const [statsMeta, setStatsMeta] = useState({
    workDays: 0,
    employeeCount: 0,
    expectedTotal: 0,
    lateMinutes: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [mobileFiltersPosition, setMobileFiltersPosition] = useState({ top: 0, left: 16, width: 256 });
  const [shiftState, setShiftState] = useState<ShiftState | null>(null);
  const [shiftSaving, setShiftSaving] = useState<'start' | 'close' | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return dateToInputValue(date);
  });
  const [scheduleTime, setScheduleTime] = useState<string>('09:00');
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const mobileFiltersButtonRef = useRef<HTMLButtonElement | null>(null);
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const dashboardView = new URLSearchParams(location.search).get('view');

  // Fonction pour récupérer les données de présence
  const fetchAttendanceData = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const stats = await getAttendanceStats(period, analysisDate);
      setAttendanceData(stats.latest_records || []);
      setEmployeeStats(stats.per_employee || []);
      setKpiData({
        presenceRate: stats.presence_rate || 0,
        lateRate: stats.late_rate || 0,
        absenceRate: stats.absence_rate || 0,
        lateWorkImpactRate: stats.late_work_impact_rate || 0,
      });
      setStatsMeta({
        workDays: stats.work_days || 0,
        employeeCount: stats.employee_count || 0,
        expectedTotal: stats.expected_total || 0,
        lateMinutes: stats.late_minutes || 0,
      });
      setShiftState(stats.shift || null);
      setError(null);
    } catch (error) {
      console.error('Error fetching attendance data:', error);
      setError("Impossible de charger les présences depuis le serveur.");
      setAttendanceData([]);
      setEmployeeStats([]);
      setKpiData({
        presenceRate: 0,
        lateRate: 0,
        absenceRate: 0,
        lateWorkImpactRate: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [period, analysisDate]);

  const loadEmployees = useCallback(async () => {
    try {
      const data = await fetchEmployees();
      const activeEmployees = Array.isArray(data) ? data.filter((employee) => employee.is_active) : [];
      setEmployees(activeEmployees);
      if (!absentEmployeeId && activeEmployees.length > 0) {
        setAbsentEmployeeId(String(activeEmployees[0].id));
      }
    } catch {
      setEmployees([]);
    }
  }, [absentEmployeeId]);

  // Effet pour les événements réseau et chargement initial
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleRealtimeChange = () => fetchAttendanceData(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('rundicheck:data-changed', handleRealtimeChange);
    fetchAttendanceData(true);
    loadEmployees();
    const refreshInterval = window.setInterval(() => fetchAttendanceData(false), 5000);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('rundicheck:data-changed', handleRealtimeChange);
      window.clearInterval(refreshInterval);
    };
  }, [fetchAttendanceData, loadEmployees]);

  const markEmployeeAbsent = async () => {
    if (!absentEmployeeId) return;
    setAbsenceSaving(true);
    setError(null);
    try {
      await markAttendanceStatus({
        user_id: Number(absentEmployeeId),
        date: today,
        status: 'absent',
      });
      setAnalysisDate(today);
      await fetchAttendanceData(false);
    } catch (error: any) {
      setError(error.response?.data?.error || "Impossible de signaler l'absence.");
    } finally {
      setAbsenceSaving(false);
    }
  };

  const handleStartShift = async () => {
    setShiftSaving('start');
    setError(null);
    try {
      const shift = await startWorkShift();
      setShiftState(shift);
      await fetchAttendanceData(false);
    } catch (error: any) {
      setError(error.response?.data?.error || "Impossible de commencer le travail.");
    } finally {
      setShiftSaving(null);
    }
  };

  const handleCloseShift = async () => {
    setShiftSaving('close');
    setError(null);
    try {
      const shift = await closeWorkShift();
      setShiftState(shift);
      await fetchAttendanceData(false);
    } catch (error: any) {
      setError(error.response?.data?.error || "Impossible de terminer le travail global.");
    } finally {
      setShiftSaving(null);
    }
  };

  const handleScheduleShift = async () => {
    setScheduleSaving(true);
    setError(null);
    try {
      const shift = await scheduleWorkShift({ date: scheduleDate, scheduled_start_time: scheduleTime });
      setShiftState(shift);
      await fetchAttendanceData(false);
    } catch (error: any) {
      setError(error.response?.data?.scheduled_start_time || error.response?.data?.date || error.response?.data?.error || "Impossible d'ajuster l'horaire.");
    } finally {
      setScheduleSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'present': return 'bg-emerald-100 text-emerald-700';
      case 'late': return 'bg-amber-100 text-amber-700';
      case 'absent': return 'bg-rose-100 text-rose-700';
      case 'on_leave': return 'bg-blue-100 text-blue-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'present': return <UserCheck className="w-4 h-4" />;
      case 'late': return <Clock className="w-4 h-4" />;
      case 'absent': return <XCircle className="w-4 h-4" />;
      default: return <Calendar className="w-4 h-4" />;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'present': return 'Présent';
      case 'late': return 'Retard';
      case 'absent': return 'Absent';
      case 'on_leave': return 'Congé';
      default: return 'Inconnu';
    }
  };

  const getCommentText = (record: AttendanceRecord) => {
    if (record.status === 'late') return 'Arrivé avec retard';
    if (record.status === 'present') return 'Pointage OK';
    if (record.status === 'absent') return 'Non justifié';
    if (record.status === 'on_leave') return 'Congé approuvé';
    return 'En attente';
  };

  const formatDateTime = (value?: string | null) => {
    if (!value) return '-';
    return new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const getInitials = (firstName: string, lastName: string) => {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  };

  const filteredData = attendanceData.filter(record => 
    `${record.first_name} ${record.last_name}`.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openMobileFilters = () => {
    const button = mobileFiltersButtonRef.current;
    if (!button) {
      setMobileFiltersOpen((value) => !value);
      return;
    }

    const rect = button.getBoundingClientRect();
    const panelWidth = Math.min(288, window.innerWidth - 32);
    const left = Math.min(Math.max(rect.left, 16), window.innerWidth - panelWidth - 16);
    setMobileFiltersPosition({
      top: rect.bottom + 8,
      left,
      width: panelWidth,
    });
    setMobileFiltersOpen((value) => !value);
  };

  const closeMobileFilters = () => setMobileFiltersOpen(false);

  const mobileFilterMenu = mobileFiltersOpen ? createPortal(
    <>
      <div className="fixed inset-0 z-[90] md:hidden" onClick={closeMobileFilters} />
      <motion.div
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        transition={{ duration: 0.16 }}
        className="fixed z-[100] md:hidden rounded-xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        style={{
          top: mobileFiltersPosition.top,
          left: mobileFiltersPosition.left,
          width: mobileFiltersPosition.width,
        }}
      >
        {(['weekly', 'monthly', 'yearly'] as const).map((p) => (
          <button
            key={p}
            onClick={() => {
              setPeriod(p);
              closeMobileFilters();
            }}
            className={`w-full rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors ${
              period === p
                ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {p === 'weekly' ? 'Hebdomadaire' : p === 'monthly' ? 'Mensuel' : 'Annuel'}
          </button>
        ))}
        <div className="my-2 h-px bg-slate-100 dark:bg-slate-700" />
        <button
          onClick={() => {
            setAnalysisDate(today);
            closeMobileFilters();
          }}
          className={`w-full rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors ${
            analysisDate === today
              ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
              : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          Analyse du jour
        </button>
        <button
          onClick={() => {
            setAnalysisDate(yesterday);
            closeMobileFilters();
          }}
          className={`w-full rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors ${
            analysisDate === yesterday
              ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
              : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          Voir l'analyse d'hier
        </button>
      </motion.div>
    </>,
    document.body,
  ) : null;

  const kpiColorClasses = {
    emerald: { iconBg: 'bg-emerald-50', text: 'text-emerald-600', bar: 'bg-emerald-500' },
    amber: { iconBg: 'bg-amber-50', text: 'text-amber-600', bar: 'bg-amber-500' },
    rose: { iconBg: 'bg-rose-50', text: 'text-rose-600', bar: 'bg-rose-500' },
    blue: { iconBg: 'bg-blue-50', text: 'text-blue-600', bar: 'bg-blue-500' },
  };

  if (dashboardView === 'leaves') {
    return (
      <DashboardShell title="Gestion des congés" subtitle="Approbation, refus motivé et discussion par demande.">
        <AdminLeaveRequestsContent />
      </DashboardShell>
    );
  }

  if (dashboardView === 'warnings') {
    return (
      <DashboardShell title="Avertissements" subtitle="Envoi écrit, notification employé et discussion instantanée.">
        <AdminWarningsContent />
      </DashboardShell>
    );
  }

  if (dashboardView === 'history') {
    return (
      <DashboardShell title="Historique global" subtitle="Historique immuable des pointages de l'entreprise.">
        <AttendanceHistoryContent isAdmin />
      </DashboardShell>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50">

      {/* Sidebar */}
      <motion.aside
        animate={{ width: sidebarCollapsed ? 80 : 280 }}
        transition={{ duration: 0.3 }}
        className="desktop-dashboard-sidebar fixed left-0 top-16 bottom-0 z-20 hidden flex-col overflow-hidden border-r border-slate-200 bg-white shadow-sm lg:flex"
      >
        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200">
          <AnimatePresence mode="wait">
            {!sidebarCollapsed && (
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex items-center gap-2"
              >
                <img 
                  src="/images/RundiCheck.png" 
                  alt="RundiCheck Logo" 
                  className="logo-mark h-8 w-auto object-contain"
                />
                <span className="font-bold text-slate-900 text-lg">RundiCheck</span>
              </motion.div>
            )}
          </AnimatePresence>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            {sidebarCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {[
            { icon: <Activity className="w-5 h-5" />, label: 'Dashboard', path: '/dashboard' },
            { icon: <Users className="w-5 h-5" />, label: 'Employés', path: '/employees' },
            { icon: <Calendar className="w-5 h-5" />, label: 'Présences', path: '/attendance' },
            { icon: <FileText className="w-5 h-5" />, label: 'Congés', path: '/dashboard?view=leaves' },
            { icon: <MessageSquare className="w-5 h-5" />, label: 'Avertissements', path: '/dashboard?view=warnings' },
            { icon: <History className="w-5 h-5" />, label: 'Historique', path: '/dashboard?view=history' },
          ].map((item, index) => (
            <button
              key={index}
              onClick={() => {
                navigate(item.path);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors group ${
                `${location.pathname}${location.search}` === item.path || (!item.path.includes('?') && location.pathname === item.path && !location.search)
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

        {/* Footer Sidebar */}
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

      {/* Main Content */}
      <div className={`dashboard-content-shell flex-1 min-w-0 overflow-auto transition-[margin] duration-200 ease-out ${sidebarCollapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'}`}>
        {/* Header */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
          <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src="/images/RundiCheck.png" alt="RundiCheck" className="logo-mark h-8 w-auto object-contain" />
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Tableau de bord</h1>
                <p className="text-slate-600 text-sm mt-1">Aperçu des présences et performances</p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {/* Period Selector */}
              <div className="hidden md:flex gap-2 bg-slate-100 rounded-lg p-1">
                {(['weekly', 'monthly', 'yearly'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                      period === p
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p === 'weekly' ? 'Hebdomadaire' : p === 'monthly' ? 'Mensuel' : 'Annuel'}
                  </button>
                ))}
              </div>
              <div className="hidden md:flex gap-2 bg-slate-100 rounded-lg p-1">
                <button
                  onClick={() => setAnalysisDate(today)}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                    analysisDate === today ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Analyse du jour
                </button>
                <button
                  onClick={() => setAnalysisDate(yesterday)}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                    analysisDate === yesterday ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Voir l'analyse d'hier
                </button>
              </div>
              <div className="relative md:hidden">
                <button
                  ref={mobileFiltersButtonRef}
                  onClick={openMobileFilters}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  aria-label="Options d'analyse"
                  aria-expanded={mobileFiltersOpen}
                >
                  <MoreVertical className="h-5 w-5" />
                </button>
                {mobileFilterMenu}
              </div>
              
              {/* Status Badge */}
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${
                isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
              }`}>
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                <span className="hidden sm:inline">{isOnline ? 'Temps réel actif' : 'Mode local'}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Content */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {[
              {
                title: 'Taux de présence',
                value: kpiData.presenceRate,
                color: 'emerald',
                icon: <UserCheck className="w-6 h-6" />,
                description: 'Employés présents aujourd\'hui'
              },
              {
                title: 'Taux de retard',
                value: kpiData.lateRate,
                color: 'amber',
                icon: <Clock className="w-6 h-6" />,
                description: 'Arrivées en retard'
              },
              {
                title: "Taux d'absence",
                value: kpiData.absenceRate,
                color: 'rose',
                icon: <XCircle className="w-6 h-6" />,
                description: 'Absences non justifiées'
              },
              {
                title: 'Impact des retards',
                value: kpiData.lateWorkImpactRate,
                color: 'blue',
                icon: <Clock className="w-6 h-6" />,
                description: `${statsMeta.lateMinutes} minutes perdues`
              },
            ].map((kpi, index) => {
              const styles = kpiColorClasses[kpi.color as keyof typeof kpiColorClasses];
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-slate-200 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className={`p-3 rounded-lg ${styles.iconBg}`}>
                      <div className={styles.text}>{kpi.icon}</div>
                    </div>
                    <span className={`text-2xl sm:text-3xl font-bold ${styles.text}`}>
                      {kpi.value.toFixed(1)}%
                    </span>
                  </div>
                  <h3 className="text-slate-900 text-sm sm:text-base font-semibold mb-1">{kpi.title}</h3>
                  <p className="text-slate-500 text-xs">{kpi.description}</p>
                  <div className="mt-3 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(kpi.value, 100)}%` }}
                      transition={{ duration: 1, delay: index * 0.2 }}
                      className={`h-full ${styles.bar} rounded-full`}
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div className="bg-white rounded-xl p-4 sm:p-5 shadow-sm border border-slate-200">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className={`rounded-lg p-3 ${shiftState?.is_closed ? 'bg-rose-50 text-rose-600' : shiftState?.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Cycle de travail quotidien</h2>
                  <p className="text-sm text-slate-500">
                    {shiftState?.is_closed
                      ? `Clôturé à ${formatDateTime(shiftState.closed_at)}`
                      : shiftState?.is_active
                        ? `Pointage actif depuis ${formatDateTime(shiftState.started_at || shiftState.auto_start_at)}`
                        : `Pointage en attente. Activation automatique à ${shiftState?.scheduled_start_time || '09:00'}.`}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={handleStartShift}
                  disabled={shiftSaving !== null || shiftState?.is_active || shiftState?.is_closed}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <PlayCircle className="w-4 h-4" />
                  Commencer le travail
                </button>
                <button
                  onClick={handleCloseShift}
                  disabled={shiftSaving !== null || shiftState?.is_closed}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <StopCircle className="w-4 h-4" />
                  Terminer le travail global
                </button>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-1 lg:grid-cols-[1fr_auto_auto] gap-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Horaire ajusté pour une date</p>
                <p className="text-xs text-slate-500">Remplace 09:00 pour le jour choisi et notifie les employés.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={scheduleDate}
                  min={today}
                  onChange={(event) => setScheduleDate(event.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <input
                  type="time"
                  value={scheduleTime}
                  onChange={(event) => setScheduleTime(event.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                onClick={handleScheduleShift}
                disabled={scheduleSaving}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Clock className="w-4 h-4" />
                Enregistrer l'horaire
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-4 sm:p-5 shadow-sm border border-slate-200">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-rose-50 p-3 text-rose-600">
                  <UserX className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Signaler une absence aujourd'hui</h2>
                  <p className="text-sm text-slate-500">Action administrateur exclusive pour le jour J ({today}).</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={absentEmployeeId}
                  onChange={(event) => setAbsentEmployeeId(event.target.value)}
                  className="min-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {`${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.username}
                    </option>
                  ))}
                </select>
                <button
                  onClick={markEmployeeAbsent}
                  disabled={!absentEmployeeId || absenceSaving || shiftState?.is_closed || !shiftState?.is_active}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {absenceSaving ? <Clock className="w-4 h-4 animate-spin" /> : <AlertCircle className="w-4 h-4" />}
                  Marquer absent
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Périmètre analysé</h2>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Jours ouvrés</p>
                  <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900">{statsMeta.workDays}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Employés</p>
                  <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900">{statsMeta.employeeCount}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Attendues</p>
                  <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900">{statsMeta.expectedTotal}</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Évolution individuelle</h2>
              <p className="text-sm text-slate-500 mt-1">Présences, retards et absences par employé</p>

              <div className="mt-5 space-y-4 max-h-72 overflow-auto pr-1">
                {employeeStats.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-8">Aucune donnée statistique disponible</p>
                ) : (
                  employeeStats.map((employee) => (
                    <div key={employee.id} className="rounded-lg border border-slate-100 p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{employee.full_name}</p>
                          <p className="text-xs text-slate-500">@{employee.username}</p>
                        </div>
                        <p className="text-xs text-slate-500">{employee.late_minutes} min de retard</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          { label: 'Présence', value: employee.presence_rate, bar: 'bg-emerald-500' },
                          { label: 'Retard', value: employee.late_rate, bar: 'bg-amber-500' },
                          { label: 'Absence', value: employee.absence_rate, bar: 'bg-rose-500' },
                        ].map((metric) => (
                          <div key={metric.label}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-slate-500">{metric.label}</span>
                              <span className="font-semibold text-slate-700">{metric.value}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div className={`h-full rounded-full ${metric.bar}`} style={{ width: `${Math.min(metric.value, 100)}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Real-time Table */}
          {error && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {error}
            </div>
          )}

          {/* Real-time Table */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"
          >
            <div className="p-6 border-b border-slate-200 bg-slate-50/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Flux en temps réel
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Pointages strictement filtrés pour le {analysisDate}
                  </p>
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="text"
                    placeholder="Rechercher un employé..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 pr-4 py-2 w-64 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Employé
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Fonction
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Heure d'arrivée
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Heure de départ
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Statut
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Commentaires
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                          <p className="text-slate-500 text-sm">Chargement des données...</p>
                        </div>
                      </td>
                    </tr>
                  ) : filteredData.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center">
                        <p className="text-slate-500 text-sm">Aucun employé trouvé</p>
                      </td>
                    </tr>
                  ) : (
                    filteredData.map((record, index) => (
                      <motion.tr
                        key={record.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.05 }}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-full flex items-center justify-center shadow-sm overflow-hidden">
                              {record.profile_photo_url ? (
                                <img src={record.profile_photo_url} alt={`${record.first_name} ${record.last_name}`} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-white text-sm font-semibold">
                                  {getInitials(record.first_name, record.last_name)}
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {record.first_name} {record.last_name}
                              </p>
                              <p className="text-xs text-slate-500">
                                @{record.username}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          Développeur
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {record.check_in_time 
                            ? formatDateTime(record.check_in_time)
                            : 'Non pointé'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                          {record.check_out_time ? formatDateTime(record.check_out_time) : '-'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${getStatusColor(record.status)}`}>
                            {getStatusIcon(record.status)}
                            {getStatusText(record.status)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-500">
                          {getCommentText(record)}
                        </td>
                      </motion.tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
