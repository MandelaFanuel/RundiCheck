import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Loader2, MessageSquare, RefreshCw, Send } from 'lucide-react';
import { createEmployeeWarning, fetchEmployees, fetchEmployeeWarnings } from '../services/api';
import ConversationThread from './ConversationThread';
import { groupByDate } from '../utils/dateGroups';

interface Employee {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  is_active: boolean;
}

interface Warning {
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

const AdminWarningsContent: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  }, []);

  const selectedEmployee = useMemo(
    () => employees.find((employee) => String(employee.id) === selectedEmployeeId),
    [employees, selectedEmployeeId],
  );

  const loadEmployees = useCallback(async () => {
    const data = await fetchEmployees();
    const active = Array.isArray(data) ? data.filter((employee) => employee.is_active) : [];
    setEmployees(active);
    if (!selectedEmployeeId && active.length > 0) {
      setSelectedEmployeeId(String(active[0].id));
    }
  }, [selectedEmployeeId]);

  const loadWarnings = useCallback(async () => {
    if (!selectedEmployeeId) {
      setWarnings([]);
      return;
    }
    const data = await fetchEmployeeWarnings(selectedEmployeeId);
    setWarnings(Array.isArray(data) ? data : []);
  }, [selectedEmployeeId]);

  useEffect(() => {
    setLoading(true);
    loadEmployees().finally(() => setLoading(false));
  }, [loadEmployees]);

  useEffect(() => {
    const handleRealtimeChange = () => {
      loadEmployees();
      loadWarnings();
    };
    window.addEventListener('rundicheck:data-changed', handleRealtimeChange);
    loadWarnings();
    const interval = window.setInterval(loadWarnings, 5000);
    return () => {
      window.removeEventListener('rundicheck:data-changed', handleRealtimeChange);
      window.clearInterval(interval);
    };
  }, [loadEmployees, loadWarnings]);

  useEffect(() => {
    setPage(1);
  }, [selectedEmployeeId, warnings.length]);

  const paginatedWarnings = useMemo(() => warnings.slice((page - 1) * 5, page * 5), [page, warnings]);
  const totalPages = Math.max(Math.ceil(warnings.length / 5), 1);
  const mobileGroups = useMemo(() => groupByDate(warnings, (warning) => warning.created_at.slice(0, 10)), [warnings]);

  const submitWarning = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedEmployeeId || !subject.trim() || !message.trim()) {
      setFeedback('Employé, sujet et message sont obligatoires.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await createEmployeeWarning(selectedEmployeeId, { subject, message });
      setSubject('');
      setMessage('');
      setFeedback('Avertissement envoyé et notifié à l’employé.');
      await loadWarnings();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-amber-50 p-3 text-amber-600">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Avertissements</h1>
              <p className="text-sm text-slate-500">Envoi écrit, notification employé et discussion instantanée.</p>
            </div>
          </div>
          <button onClick={loadWarnings} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" />
            Actualiser
          </button>
        </div>
      </section>

      {feedback && <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">{feedback}</div>}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[380px_1fr]">
        <form onSubmit={submitWarning} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Nouvel avertissement</h2>
          <select
            value={selectedEmployeeId}
            onChange={(event) => setSelectedEmployeeId(event.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {`${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.username} · {employee.email}
              </option>
            ))}
          </select>
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="Sujet"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={5}
            placeholder="Message écrit à envoyer..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button disabled={saving || loading} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Envoyer l'avertissement
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Historique {selectedEmployee ? `· ${selectedEmployee.first_name || selectedEmployee.username}` : ''}
          </h2>
          <div className="mt-4 hidden space-y-3 md:block">
            {warnings.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">Aucun avertissement pour cet employé.</p>
            ) : paginatedWarnings.map((warning) => (
              <article key={warning.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
                <div>
                  <p className="font-semibold text-slate-900">{warning.subject}</p>
                  <p className="mt-1 text-sm text-slate-500">{warning.message}</p>
                </div>
                <ConversationThread
                  type="warning"
                  threadId={warning.id}
                  employeeId={Number(selectedEmployeeId)}
                  currentUserId={currentUser.id}
                  title="Fil de discussion avertissement"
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
                      senderName: warning.employee_name || selectedEmployee?.username || 'Employé',
                      senderIsAdmin: false,
                      createdAt: warning.responded_at || warning.created_at,
                    }] : []),
                  ]}
                />
              </article>
            ))}
          </div>
          <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 md:hidden">
            {warnings.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">Aucun avertissement pour cet employé.</p>
            ) : mobileGroups.map((group) => (
              <div key={group.key}>
                <button
                  onClick={() => setOpenGroups((current) => ({ ...current, [group.key]: !current[group.key] }))}
                  className="flex w-full items-center justify-between px-4 py-4 text-left"
                >
                  <span className="font-semibold text-slate-900">{group.label}</span>
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                    {group.items.length}
                    <ChevronDown className={`h-4 w-4 transition-transform ${openGroups[group.key] ? 'rotate-180' : ''}`} />
                  </span>
                </button>
                {openGroups[group.key] && (
                  <div className="space-y-3 p-3">
                    {group.items.map((warning) => (
                      <article key={warning.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
                        <div>
                          <p className="font-semibold text-slate-900">{warning.subject}</p>
                          <p className="mt-1 text-sm text-slate-500">{warning.message}</p>
                        </div>
                        <ConversationThread
                          type="warning"
                          threadId={warning.id}
                          employeeId={Number(selectedEmployeeId)}
                          currentUserId={currentUser.id}
                          title="Fil de discussion avertissement"
                          seeds={[{
                            id: `warning-${warning.id}-seed`,
                            body: warning.message,
                            senderName: warning.author_name || 'Administration',
                            senderIsAdmin: true,
                            createdAt: warning.created_at,
                          }]}
                        />
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          {warnings.length > 5 && (
            <div className="mt-4 hidden items-center justify-between text-sm text-slate-500 md:flex">
              <span>Page {page} / {totalPages}</span>
              <div className="flex gap-2">
                <button onClick={() => setPage((value) => Math.max(value - 1, 1))} disabled={page <= 1} className="rounded-lg border border-slate-200 px-3 py-2 font-semibold disabled:opacity-40">Précédent</button>
                <button onClick={() => setPage((value) => Math.min(value + 1, totalPages))} disabled={page >= totalPages} className="rounded-lg border border-slate-200 px-3 py-2 font-semibold disabled:opacity-40">Suivant</button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default AdminWarningsContent;
