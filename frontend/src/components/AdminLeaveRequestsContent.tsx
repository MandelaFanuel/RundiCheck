import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, FileText, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { approveLeaveRequest, getLeaveRequests, rejectLeaveRequestWithReason } from '../services/api';
import ConversationThread from './ConversationThread';
import { groupByDate } from '../utils/dateGroups';

interface LeaveRequest {
  id: number;
  user?: number;
  user_name?: string;
  request_date?: string;
  start_date: string;
  end_date: string;
  reason?: string | null;
  rejection_reason?: string | null;
  status: 'pending' | 'approved' | 'rejected';
}

const PAGE_SIZE = 5;

const statusText = (status: LeaveRequest['status']) => {
  if (status === 'approved') return 'Approuvé';
  if (status === 'rejected') return 'Annulé';
  return 'En attente';
};

const statusClass = (status: LeaveRequest['status']) => {
  if (status === 'approved') return 'bg-emerald-100 text-emerald-700';
  if (status === 'rejected') return 'bg-rose-100 text-rose-700';
  return 'bg-amber-100 text-amber-700';
};

const AdminLeaveRequestsContent: React.FC = () => {
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState<string | null>(null);

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  }, []);

  const loadRequests = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const data = await getLeaveRequests();
      setRequests(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleRealtimeChange = () => loadRequests(false);
    window.addEventListener('rundicheck:data-changed', handleRealtimeChange);
    loadRequests(true);
    const interval = window.setInterval(() => loadRequests(false), 5000);
    return () => {
      window.removeEventListener('rundicheck:data-changed', handleRealtimeChange);
      window.clearInterval(interval);
    };
  }, [loadRequests]);

  useEffect(() => {
    setPage(1);
  }, [requests.length]);

  const totalPages = Math.max(Math.ceil(requests.length / PAGE_SIZE), 1);
  const paginatedRequests = useMemo(
    () => requests.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [page, requests],
  );
  const mobileGroups = useMemo(
    () => groupByDate(requests, (request) => request.request_date || request.start_date),
    [requests],
  );

  const approve = async (id: number) => {
    setSavingId(id);
    setMessage(null);
    try {
      await approveLeaveRequest(String(id));
      setMessage('Demande approuvée.');
      await loadRequests(false);
    } finally {
      setSavingId(null);
    }
  };

  const cancel = async () => {
    if (!cancelId) return;
    const reason = cancelReason.trim();
    if (!reason) {
      setMessage("Le motif d'annulation est obligatoire.");
      return;
    }
    setSavingId(cancelId);
    setMessage(null);
    try {
      await rejectLeaveRequestWithReason(String(cancelId), reason);
      setMessage("Demande annulée avec motif envoyé.");
      setCancelId(null);
      setCancelReason('');
      await loadRequests(false);
    } finally {
      setSavingId(null);
    }
  };

  const requestCard = (request: LeaveRequest) => (
    <article key={request.id} className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{request.user_name || 'Employé'} · {request.start_date} au {request.end_date}</p>
          <p className="mt-1 text-sm text-slate-500">{request.reason || 'Aucune raison fournie.'}</p>
          {request.rejection_reason && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Motif: {request.rejection_reason}</p>}
        </div>
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusClass(request.status)}`}>
          {statusText(request.status)}
        </span>
      </div>

      {request.status === 'pending' && (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button onClick={() => approve(request.id)} disabled={savingId === request.id} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            <CheckCircle2 className="h-4 w-4" />
            Approuver
          </button>
          <button onClick={() => setCancelId(request.id)} disabled={savingId === request.id} className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            <XCircle className="h-4 w-4" />
            Annuler
          </button>
        </div>
      )}

      <ConversationThread
        type="leave"
        threadId={request.id}
        currentUserId={currentUser.id}
        title="Fil de discussion congé"
        seeds={[{
          id: `leave-${request.id}-seed`,
          body: request.reason || 'Demande de congé enregistrée.',
          senderName: request.user_name || 'Employé',
          senderIsAdmin: false,
          createdAt: `${request.start_date}T00:00:00`,
        }]}
      />
    </article>
  );

  return (
    <div className="w-full space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-indigo-50 p-3 text-indigo-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Gestion des congés</h1>
              <p className="text-sm text-slate-500">Approbation directe, annulation motivée et discussion par demande.</p>
            </div>
          </div>
          <button onClick={() => loadRequests(true)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" />
            Actualiser
          </button>
        </div>
      </section>

      {message && <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">{message}</div>}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-10 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Chargement des demandes...
          </div>
        ) : requests.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Aucune demande de congé.</p>
        ) : (
          <>
            <div className="hidden divide-y divide-slate-200 md:block">
              {paginatedRequests.map(requestCard)}
            </div>

            <div className="divide-y divide-slate-200 md:hidden">
              {mobileGroups.map((group) => (
                <div key={group.key}>
                  <button
                    onClick={() => setOpenGroups((current) => ({ ...current, [group.key]: !current[group.key] }))}
                    className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
                  >
                    <span className="font-semibold text-slate-900">{group.label}</span>
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                      {group.items.length}
                      <ChevronDown className={`h-4 w-4 transition-transform ${openGroups[group.key] ? 'rotate-180' : ''}`} />
                    </span>
                  </button>
                  {openGroups[group.key] && <div className="divide-y divide-slate-100">{group.items.map(requestCard)}</div>}
                </div>
              ))}
            </div>
          </>
        )}

        {requests.length > PAGE_SIZE && (
          <div className="hidden items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500 md:flex">
            <span>Page {page} / {totalPages}</span>
            <div className="flex gap-2">
              <button onClick={() => setPage((value) => Math.max(value - 1, 1))} disabled={page <= 1} className="rounded-lg border border-slate-200 px-3 py-2 font-semibold disabled:opacity-40">Précédent</button>
              <button onClick={() => setPage((value) => Math.min(value + 1, totalPages))} disabled={page >= totalPages} className="rounded-lg border border-slate-200 px-3 py-2 font-semibold disabled:opacity-40">Suivant</button>
            </div>
          </div>
        )}
      </section>

      {cancelId && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-lg rounded-t-xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-xl">
            <h2 className="text-lg font-bold text-slate-900">Motif d'annulation</h2>
            <textarea
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              rows={4}
              className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Expliquez le motif obligatoire..."
            />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => { setCancelId(null); setCancelReason(''); }} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Fermer</button>
              <button onClick={cancel} disabled={savingId === cancelId} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Valider</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminLeaveRequestsContent;
