import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, History, Search } from 'lucide-react';
import { getAttendanceHistory } from '../services/api';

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
  working_hours?: number;
}

interface HistoryResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  date?: string | null;
  available_dates: string[];
  results: AttendanceRecord[];
}

interface AttendanceHistoryContentProps {
  isAdmin?: boolean;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

const statusLabel = (status: string) => {
  if (status === 'present') return 'Présent';
  if (status === 'late') return 'Retard';
  if (status === 'absent') return 'Absent';
  if (status === 'on_leave') return 'Congé';
  return status;
};

const statusClass = (status: string) => {
  if (status === 'present') return 'bg-emerald-100 text-emerald-700';
  if (status === 'late') return 'bg-amber-100 text-amber-700';
  if (status === 'absent') return 'bg-rose-100 text-rose-700';
  return 'bg-blue-100 text-blue-700';
};

const formatTime = (value?: string | null) => {
  if (!value) return '-';
  return new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

const AttendanceHistoryContent: React.FC<AttendanceHistoryContentProps> = ({ isAdmin = true }) => {
  const [selectedDate, setSelectedDate] = useState('');
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAttendanceHistory({
        date: selectedDate || undefined,
        page,
        page_size: 5,
      });
      setHistory(data);
    } finally {
      setLoading(false);
    }
  }, [page, selectedDate]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filteredRecords = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    const records = history?.results || [];
    if (!normalized) return records;
    return records.filter((record) => {
      const name = `${record.first_name} ${record.last_name} ${record.username}`.toLowerCase();
      return name.includes(normalized);
    });
  }, [history, search]);

  return (
    <div className="w-full space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-indigo-50 p-3 text-indigo-600">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{isAdmin ? 'Historique global' : 'Mon historique'}</h1>
              <p className="text-sm text-slate-500">
                {isAdmin ? "Historique immuable des pointages de l'entreprise." : 'Votre historique personnel en lecture seule stricte.'}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]">
            <label className="relative">
              <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(event) => {
                  setSelectedDate(event.target.value);
                  setPage(1);
                }}
                max={todayIso()}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <button
              onClick={() => {
                setSelectedDate('');
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Toutes les dates
            </button>
            <button
              onClick={() => {
                setSelectedDate(todayIso());
                setPage(1);
              }}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Aujourd'hui
            </button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Pointages enregistrés</h2>
            <p className="text-sm text-slate-500">{history?.count || 0} résultat(s), triés du plus récent au plus ancien.</p>
          </div>
          <label className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500 sm:w-72"
            />
          </label>
        </div>

        <div className="divide-y divide-slate-200">
          {loading ? (
            <p className="py-12 text-center text-sm text-slate-500">Chargement de l'historique...</p>
          ) : filteredRecords.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">Aucun pointage trouvé.</p>
          ) : filteredRecords.map((record) => (
            <article key={record.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-indigo-600 text-sm font-bold text-white">
                    {record.profile_photo_url ? (
                      <img src={record.profile_photo_url} alt={record.full_name || record.username} className="h-full w-full object-cover" />
                    ) : (
                      (record.full_name || record.username).slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{record.full_name || `${record.first_name} ${record.last_name}`.trim() || record.username}</p>
                    <p className="text-xs text-slate-500">{record.date} · @{record.username}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-slate-500">Arrivée</p>
                    <p className="font-semibold text-slate-900">{formatTime(record.check_in_time)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Départ</p>
                    <p className="font-semibold text-slate-900">{formatTime(record.check_out_time)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Retard</p>
                    <p className="font-semibold text-slate-900">{record.late_minutes || 0} min</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Statut</p>
                    <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(record.status)}`}>
                      {statusLabel(record.status)}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">
            Page {history?.page || page} / {history?.total_pages || 1}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((value) => Math.max(value - 1, 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Précédent
            </button>
            <button
              onClick={() => setPage((value) => Math.min(value + 1, history?.total_pages || value + 1))}
              disabled={page >= (history?.total_pages || 1)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
            >
              Suivant
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Clock className="h-4 w-4" />
          Les enregistrements historiques sont exposés en lecture seule et ne proposent aucune action de modification.
        </div>
      </section>
    </div>
  );
};

export default AttendanceHistoryContent;
