import React, { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiRequest, formatDate } from '../../lib/api.ts';
import { ReservationItem } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const ReservationsPage: React.FC = () => {
  const { notify } = useToast();
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadReservations = useCallback(async () => {
    try {
      setLoading(true);
      const q = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const data = await apiRequest<ReservationItem[]>(`/api/reservations${q}`);
      setItems(data);
    } catch (err: unknown) {
      notify('Unable to load reservations', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, notify]);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  const handleAction = async (
    id: string,
    action: 'approve' | 'reject' | 'cancel'
  ) => {
    try {
      setBusyId(id);
      await apiRequest(`/api/reservations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      notify(`Reservation ${action}d`, 'success');
      await loadReservations();
    } catch (err: unknown) {
      notify('Action failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
          Reservation Queue
        </h1>
        <p className="text-sm text-[#5B677D] mt-0.5">
          Approve student requests to hold an available physical copy, or let returned books
          auto-assign by queue priority.
        </p>
      </div>

      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-3 flex items-center gap-1 overflow-x-auto">
        {['all', 'pending', 'approved', 'fulfilled', 'cancelled', 'rejected'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap ${
              statusFilter === s
                ? 'bg-[#0F1F3D] text-white'
                : 'text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F7F6F2] rounded animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5B677D]">
            No reservation requests found for this status.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Queue</th>
                  <th className="py-3 px-4 font-medium">Book Title</th>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Requested</th>
                  <th className="py-3 px-4 font-medium">Held Copy / Expiry</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {items.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[#5B677D]">
                      #{r.queuePosition ?? 1}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="font-medium text-[#0F1F3D] truncate">{r.bookTitle}</p>
                      <p className="font-mono-tabular text-xs text-[#5B677D]">{r.bookIsbn}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1F3D]">{r.studentName}</p>
                      <p className="font-mono-tabular text-xs text-[#5B677D]">
                        {r.studentUsn || r.studentEmail}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(r.requestedAt)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {r.accessionNumber ? (
                        <span className="text-[#0F1F3D] font-medium">
                          {r.accessionNumber} · Exp. {formatDate(r.expiresAt)}
                        </span>
                      ) : (
                        'Unassigned'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={r.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.status === 'pending' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleAction(r.id, 'approve')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#15803D] text-white rounded-md hover:bg-[#166534] disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleAction(r.id, 'reject')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#B91C1C]/25 text-[#B91C1C] rounded-md hover:bg-[#B91C1C]/5 disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                      {r.status === 'approved' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleAction(r.id, 'cancel')}
                          className="px-2.5 py-1.5 text-xs font-medium border border-[#0F1F3D]/15 text-[#5B677D] rounded-md hover:text-[#B91C1C]"
                        >
                          Release Hold
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
