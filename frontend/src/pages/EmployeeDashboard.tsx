import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, CheckCircle2, ChevronDown, Clock, FileText, MessageSquare, PlayCircle, Search, XCircle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import LeaveRequestForm from '../components/LeaveRequestForm';
import DashboardShell from '../components/DashboardShell';
import ConversationThread from '../components/ConversationThread';
import AttendanceHistoryContent from '../components/AttendanceHistoryContent';
import {
  checkOut,
  checkIn,
  fetchAttendanceRecords,
  fetchEmployeeWarnings,
  getAttendanceStats,
  getCurrentUserProfile,
  getLeaveRequests,
} from '../services/api';
import { groupByDate } from '../utils/dateGroups';

interface AttendanceRecord {
  id: number;
  date: string;
  check_in_time: string | null;
  check_out_time: string | null;
  status: 'present' | 'absent' | 'late' | 'on_leave';
  late_minutes?: number;
  working_hours?: number;
}

interface CurrentUser {
  id?: number;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  username?: string;
  email?: string;
  position?: string | null;
  profile_photo_url?: string | null;
}

interface EmployeeWarning {
  id: number;
  employee?: number;
  employee_name?: string;
  author_name?: string | null;
  subject: string;
  message: string;
  response?: string | null;
  responded_at?: string | null;
  created_at: string;
}

interface LeaveRequest {
  id: number;
  start_date: string;
  end_date: string;
  reason?: string | null;
  rejection_reason?: string | null;
  status: 'pending' | 'approved' | 'rejected';
}

const dateToInputValue = (date: Date) => {
  const copy = new Date(date);
  copy.setMinutes(copy.getMinutes() - copy.getTimezoneOffset());
  return copy.toISOString().slice(0, 10);
};

const statusLabel = (status?: string) => {
  if (status === 'present') return 'Présent';
  if (status === 'late') return 'Retard';
  if (status === 'absent') return 'Absent';
  if (status === 'on_leave') return 'Congé';
  return 'En attente';
};

const statusClasses = (status?: string) => {
  if (status === 'present') return 'bg-emerald-100 text-emerald-700';
  if (status === 'late') return 'bg-amber-100 text-amber-700';
  if (status === 'absent') return 'bg-rose-100 text-rose-700';
  if (status === 'on_leave') return 'bg-blue-100 text-blue-700';
  return 'bg-slate-100 text-slate-700';
};

const EmployeeDashboard: React.FC = () => {
  const today = useMemo(() => dateToInputValue(new Date()), []);
  const yesterday = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return dateToInputValue(date);
  }, []);
  const [selectedDate, setSelectedDate] = useState(today);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<EmployeeWarning[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [stats, setStats] = useState({ presence: 0, late: 0, absence: 0, lateMinutes: 0 });
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const location = useLocation();
  const activeView = new URLSearchParams(location.search).get('view') || 'overview';

  const loadData = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const profile = await getCurrentUserProfile();
      const [attendance, leaveData, warningData, statData] = await Promise.all([
        fetchAttendanceRecords({ date: selectedDate }),
        getLeaveRequests(),
        profile?.id ? fetchEmployeeWarnings(String(profile.id)) : Promise.resolve([]),
        getAttendanceStats('monthly'),
      ]);
      setUser(profile);
      setRecords(Array.isArray(attendance) ? attendance : []);
      setLeaveRequests(Array.isArray(leaveData) ? leaveData : []);
      setWarnings(Array.isArray(warningData) ? warningData : []);
      const currentStats = Array.isArray(statData?.per_employee) ? statData.per_employee[0] : null;
      setStats({
        presence: currentStats?.presence_rate || 0,
        late: currentStats?.late_rate || 0,
        absence: currentStats?.absence_rate || 0,
        lateMinutes: currentStats?.late_minutes || 0,
      });
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    const handleRealtimeChange = () => loadData(false);
    window.addEventListener('rundicheck:data-changed', handleRealtimeChange);
    loadData(true);
    const interval = window.setInterval(() => loadData(false), 10000);
    return () => {
      window.removeEventListener('rundicheck:data-changed', handleRealtimeChange);
      window.clearInterval(interval);
    };
  }, [loadData]);

  const currentRecord = records[0] || null;
  const fullName = `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || user?.full_name || user?.username || 'Employé';
  const initials = fullName.split(' ').filter(Boolean).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
  const isToday = selectedDate === today;
  const leaveGroups = useMemo(() => groupByDate(leaveRequests, (request) => request.start_date), [leaveRequests]);
  const warningGroups = useMemo(() => groupByDate(warnings, (warning) => warning.created_at.slice(0, 10)), [warnings]);
  const canStart = isToday && !saving && (!currentRecord?.check_in_time || Boolean(currentRecord?.check_out_time));
  const canFinish = isToday && !saving && Boolean(currentRecord?.check_in_time) && !currentRecord?.check_out_time;

  const syncCurrentRecord = (record: AttendanceRecord) => {
    setRecords((current) => {
      const remaining = current.filter((item) => item.id !== record.id);
      return [record, ...remaining];
    });
  };

  const handleCheckIn = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const record = await checkIn();
      syncCurrentRecord(record);
      setMessage('Travail commencé.');
      await loadData(false);
    } catch (error: any) {
      setMessage(error.response?.data?.error || 'Impossible de commencer le travail.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckOut = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const record = await checkOut();
      syncCurrentRecord(record);
      setMessage('Départ pointé avec succès.');
      await loadData(false);
    } catch (error: any) {
      setMessage(error.response?.data?.error || 'Impossible de pointer le départ.');
    } finally {
      setSaving(false);
    }
  };

  const profileCard = (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-indigo-600">
            {user?.profile_photo_url ? (
              <img src={user.profile_photo_url} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              <span className="font-bold text-white">{initials}</span>
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Espace employé</h1>
            <p className="text-sm text-slate-500">{fullName} · {user?.position || 'Fonction non définie'}</p>
          </div>
        </div>
        <span className="w-fit rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          Communicator
        </span>
      </div>
    </section>
  );

  const overviewContent = (
    <>
      {profileCard}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Historique par date</h2>
            <p className="text-sm text-slate-500">Une page affiche uniquement les pointages d'une seule date.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button onClick={() => setSelectedDate(today)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${selectedDate === today ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
              Aujourd'hui
            </button>
            <button onClick={() => setSelectedDate(yesterday)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${selectedDate === yesterday ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
              Voir hier
            </button>
            <label className="relative">
              <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500" />
            </label>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <motion.div layout className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Pointage du {selectedDate}</h2>
              <p className="text-sm text-slate-500">Les autres dates restent cachées par défaut.</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${statusClasses(currentRecord?.status)}`}>
              {statusLabel(currentRecord?.status)}
            </span>
          </div>

            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">Chargement...</p>
            ) : (
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Arrivée</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {currentRecord?.check_in_time ? new Date(currentRecord.check_in_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Départ</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {currentRecord?.check_out_time ? new Date(currentRecord.check_out_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Retard</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">{currentRecord?.late_minutes || 0} min</p>
                </div>
              </div>
            )}

            {message && <div className="mt-4 rounded-lg bg-indigo-50 px-4 py-3 text-sm text-indigo-700">{message}</div>}
        </motion.div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Actions rapides</h2>
            <div className="mt-4 space-y-3">
              <button disabled={!canStart} onClick={handleCheckIn} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                <PlayCircle className="h-4 w-4" />
                Commencer le travail
              </button>
              <button disabled={!canFinish} onClick={handleCheckOut} className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                <CheckCircle2 className="h-4 w-4" />
                Terminer le travail
              </button>
              <button type="button" onClick={() => setShowLeaveForm(true)} className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                <FileText className="h-4 w-4" />
                Demander congé
              </button>
              {!isToday && <p className="text-xs text-slate-500">Les actions de pointage ne sont actives que pour aujourd'hui.</p>}
              {isToday && <p className="text-xs text-slate-500">Le retard est calculé automatiquement avec l'horaire du jour.</p>}
            </div>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Présence', value: `${stats.presence.toFixed(1)}%`, color: 'text-emerald-600' },
            { label: 'Retard', value: `${stats.late.toFixed(1)}%`, color: 'text-amber-600' },
            { label: 'Absence', value: `${stats.absence.toFixed(1)}%`, color: 'text-rose-600' },
            { label: 'Minutes perdues', value: `${stats.lateMinutes}`, color: 'text-blue-600' },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">{item.label}</p>
              <p className={`mt-2 text-2xl font-bold ${item.color}`}>{item.value}</p>
            </div>
          ))}
      </section>
    </>
  );

  const warningsContent = (
    <>
      {profileCard}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-amber-500" />
          <h2 className="text-lg font-semibold text-slate-900">Avertissements et discussion</h2>
            </div>
            <div className="mt-4 hidden space-y-3 md:block">
              {warnings.length === 0 ? (
                <p className="text-sm text-slate-500">Aucun avertissement.</p>
              ) : warnings.map((warning) => (
            <div key={warning.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
                  <p className="font-semibold text-slate-900">{warning.subject}</p>
                  <p className="mt-1 text-sm text-slate-500">{warning.message}</p>
              <ConversationThread
                type="warning"
                threadId={warning.id}
                employeeId={user?.id}
                currentUserId={user?.id}
                title="Fil de discussion avertissement"
                defaultOpen={!warning.response}
                seeds={[
                  {
                    id: `warning-${warning.id}-seed`,
                    body: warning.message,
                    senderName: warning.author_name || 'Administration',
                    senderIsAdmin: true,
                    createdAt: warning.created_at,
                  },
                  ...(warning.response ? [{
                    id: `warning-${warning.id}-response`,
                    body: warning.response,
                    senderName: fullName,
                    senderIsAdmin: false,
                    createdAt: warning.responded_at || warning.created_at,
                  }] : []),
                ]}
              />
            </div>
              ))}
            </div>
            <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 md:hidden">
              {warnings.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">Aucun avertissement.</p>
              ) : warningGroups.map((group) => (
                <div key={group.key}>
                  <button onClick={() => setOpenGroups((current) => ({ ...current, [`warning-${group.key}`]: !current[`warning-${group.key}`] }))} className="flex w-full items-center justify-between px-4 py-4 text-left">
                    <span className="font-semibold text-slate-900">{group.label}</span>
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">{group.items.length}<ChevronDown className={`h-4 w-4 transition-transform ${openGroups[`warning-${group.key}`] ? 'rotate-180' : ''}`} /></span>
                  </button>
                  {openGroups[`warning-${group.key}`] && <div className="space-y-3 p-3">{group.items.map((warning) => (
                    <div key={warning.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
                      <p className="font-semibold text-slate-900">{warning.subject}</p>
                      <p className="mt-1 text-sm text-slate-500">{warning.message}</p>
                      <ConversationThread type="warning" threadId={warning.id} employeeId={user?.id} currentUserId={user?.id} title="Fil de discussion avertissement" defaultOpen={!warning.response} seeds={[{ id: `warning-${warning.id}-seed`, body: warning.message, senderName: warning.author_name || 'Administration', senderIsAdmin: true, createdAt: warning.created_at }]} />
                    </div>
                  ))}</div>}
                </div>
              ))}
            </div>
      </section>
    </>
  );

  const leavesContent = (
    <>
      {profileCard}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-500" />
              <h2 className="text-lg font-semibold text-slate-900">Mes demandes de congé</h2>
            </div>
        <button type="button" onClick={() => setShowLeaveForm(true)} className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
          <FileText className="h-4 w-4" />
          Demander congé
        </button>
            <div className="mt-4 hidden space-y-3 md:block">
              {leaveRequests.length === 0 ? (
                <p className="text-sm text-slate-500">Aucune demande enregistrée.</p>
              ) : leaveRequests.map((request) => (
            <div key={request.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-slate-900">{request.start_date} au {request.end_date}</p>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      request.status === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                      request.status === 'rejected' ? 'bg-rose-100 text-rose-700' :
                      'bg-amber-100 text-amber-700'
                    }`}>
                      {request.status === 'approved' ? 'Approuvé' : request.status === 'rejected' ? 'Refusé' : 'En attente'}
                    </span>
                  </div>
                  {request.rejection_reason && (
                    <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Motif: {request.rejection_reason}</p>
                  )}
              <ConversationThread
                type="leave"
                threadId={request.id}
                currentUserId={user?.id}
                title="Fil de discussion congé"
                seeds={[{
                  id: `leave-${request.id}-seed`,
                  body: request.reason || 'Demande de congé enregistrée.',
                  senderName: fullName,
                  senderIsAdmin: false,
                  createdAt: `${request.start_date}T00:00:00`,
                }]}
              />
            </div>
              ))}
            </div>
            <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 md:hidden">
              {leaveRequests.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">Aucune demande enregistrée.</p>
              ) : leaveGroups.map((group) => (
                <div key={group.key}>
                  <button onClick={() => setOpenGroups((current) => ({ ...current, [`leave-${group.key}`]: !current[`leave-${group.key}`] }))} className="flex w-full items-center justify-between px-4 py-4 text-left">
                    <span className="font-semibold text-slate-900">{group.label}</span>
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">{group.items.length}<ChevronDown className={`h-4 w-4 transition-transform ${openGroups[`leave-${group.key}`] ? 'rotate-180' : ''}`} /></span>
                  </button>
                  {openGroups[`leave-${group.key}`] && <div className="space-y-3 p-3">{group.items.map((request) => (
                    <div key={request.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-semibold text-slate-900">{request.start_date} au {request.end_date}</p>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${request.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : request.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>{request.status === 'approved' ? 'Approuvé' : request.status === 'rejected' ? 'Annulé' : 'En attente'}</span>
                      </div>
                      {request.rejection_reason && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Motif: {request.rejection_reason}</p>}
                      <ConversationThread type="leave" threadId={request.id} currentUserId={user?.id} title="Fil de discussion congé" seeds={[{ id: `leave-${request.id}-seed`, body: request.reason || 'Demande de congé enregistrée.', senderName: fullName, senderIsAdmin: false, createdAt: `${request.start_date}T00:00:00` }]} />
                    </div>
                  ))}</div>}
                </div>
              ))}
            </div>
      </section>
    </>
  );

  const detailsContent = activeView === 'history' ? (
    <AttendanceHistoryContent isAdmin={false} />
  ) : activeView === 'leaves' ? leavesContent : activeView === 'warnings' ? warningsContent : (
    <>
      {overviewContent}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 p-5 flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-400" />
            <h2 className="text-lg font-semibold text-slate-900">Détails de la date</h2>
          </div>
          <div className="p-5">
            {records.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-8">Aucun pointage enregistré pour cette date.</p>
            ) : records.map((record) => (
              <div key={record.id} className="rounded-lg border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{record.date}</p>
                  <p className="text-sm text-slate-500">{statusLabel(record.status)} · {record.working_hours || 0}h travaillées</p>
                </div>
                <div className="flex items-center gap-2">
                  {record.status === 'absent' ? <XCircle className="h-5 w-5 text-rose-500" /> : <Clock className="h-5 w-5 text-indigo-500" />}
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${statusClasses(record.status)}`}>{statusLabel(record.status)}</span>
                </div>
              </div>
            ))}
          </div>
      </section>
    </>
  );

  return (
    <DashboardShell employee title="Espace employé" subtitle="Consultation personnelle, congés, avertissements et départ.">
      <div className="w-full space-y-4 sm:space-y-5">
        {detailsContent}
      </div>
      {showLeaveForm && (
        <LeaveRequestForm
          onClose={() => setShowLeaveForm(false)}
          onSuccess={() => {
            setMessage('Demande de congé envoyée.');
            loadData(false);
          }}
        />
      )}
    </DashboardShell>
  );
};

export default EmployeeDashboard;
