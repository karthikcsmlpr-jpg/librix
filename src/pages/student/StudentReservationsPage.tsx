import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest, formatDate } from '../../lib/api.ts';
import { ReservationItem } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const StudentReservationsPage: React.FC = () => {
  const { notify } = useToast();
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest<ReservationItem[]>('/api/reservations');
      setItems(data);
    } catch (err: unknown) {
      notify('Unable to load reservations', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCancel = async (id: string) => {
    try {
      setCancellingId(id);
      await apiRequest(`/api/reservations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'cancel' }),
      });
      notify('Reservation cancelled', 'info');
      await loadData();
    } catch (err: unknown) {
      notify('Cancel failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
          My Book Reservations
        </h1>
        <p className="text-sm text-[#5B677D] mt-0.5">
          View queue status, desk pickup holds, or cancel active requests.
        </p>
      </div>

      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F7F6F2] rounded animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5B677D]">
            You have no book reservations. Browse the catalogue to request a title.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Book Title</th>
                  <th className="py-3 px-4 font-medium">Queue Position</th>
                  <th className="py-3 px-4 font-medium">Requested On</th>
                  <th className="py-3 px-4 font-medium">Pickup Copy / Expiry</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {items.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1F3D]">{r.bookTitle}</p>
                      <p className="text-xs text-[#5B677D]">{r.bookAuthor}</p>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#0F1F3D]">
                      #{r.queuePosition ?? 1}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(r.requestedAt)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {r.accessionNumber ? (
                        <span className="text-[#15803D] font-medium">
                          Ready: {r.accessionNumber} (until {formatDate(r.expiresAt)})
                        </span>
                      ) : (
                        'Awaiting copy assignment'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={r.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {['pending', 'approved'].includes(r.status) && (
                        <button
                          type="button"
                          disabled={cancellingId === r.id}
                          onClick={() => handleCancel(r.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#0F1F3D]/15 rounded-lg text-[#5B677D] hover:text-[#B91C1C]"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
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
