import React, { useCallback, useEffect, useState } from 'react';
import { Check, Ban } from 'lucide-react';
import { apiRequest, formatCurrency, formatDate } from '../../lib/api.ts';
import { FineItem } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const FinesPage: React.FC = () => {
  const { notify } = useToast();
  const [fines, setFines] = useState<FineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadFines = useCallback(async () => {
    try {
      setLoading(true);
      const q = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const data = await apiRequest<FineItem[]>(`/api/fines${q}`);
      setFines(data);
    } catch (err: unknown) {
      notify('Unable to load fines', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, notify]);

  useEffect(() => {
    loadFines();
  }, [loadFines]);

  const handleFineUpdate = async (id: string, status: 'paid' | 'waived') => {
    try {
      setBusyId(id);
      await apiRequest(`/api/fines/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify(status === 'paid' ? 'Fine marked as paid' : 'Fine waived', 'success');
      await loadFines();
    } catch (err: unknown) {
      notify('Update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const unpaidTotal = fines
    .filter((f) => f.status === 'unpaid')
    .reduce((acc, f) => acc + Number(f.amount), 0);
  const collectedTotal = fines
    .filter((f) => f.status === 'paid')
    .reduce((acc, f) => acc + Number(f.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            Overdue Fines Ledger
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Track overdue assessments, record fee payments, and audit waived fines.
          </p>
        </div>

        <div className="flex items-center gap-6 bg-white border border-[#0F1F3D]/10 rounded-xl px-5 py-3 text-xs">
          <div>
            <span className="text-[#5B677D]">Unpaid Balance</span>
            <p className="font-mono-tabular text-base font-bold text-[#B91C1C]">
              {formatCurrency(unpaidTotal)}
            </p>
          </div>
          <div className="h-8 w-px bg-[#0F1F3D]/10" />
          <div>
            <span className="text-[#5B677D]">Collected</span>
            <p className="font-mono-tabular text-base font-bold text-[#15803D]">
              {formatCurrency(collectedTotal)}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-3 flex items-center gap-1">
        {['all', 'unpaid', 'paid', 'waived'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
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
        ) : fines.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5B677D]">
            No fines recorded for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Book &amp; Accession</th>
                  <th className="py-3 px-4 font-medium text-right">Overdue Days</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Settled Date</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {fines.map((f) => (
                  <tr key={f.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1F3D]">{f.studentName}</p>
                      <p className="font-mono-tabular text-xs text-[#5B677D]">
                        {f.studentUsn || f.studentEmail}
                      </p>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="font-medium text-[#0F1F3D] truncate">{f.bookTitle}</p>
                      <p className="font-mono-tabular text-xs text-[#5B677D]">
                        {f.accessionNumber}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#0F1F3D]">
                      {f.overdueDays}d @ {formatCurrency(f.dailyRate)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-sm font-bold text-[#0F1F3D]">
                      {formatCurrency(f.amount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={f.status} />
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(f.paidAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {f.status === 'unpaid' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === f.id}
                            onClick={() => handleFineUpdate(f.id, 'paid')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#15803D] text-white rounded-md hover:bg-[#166534]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark Paid</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === f.id}
                            onClick={() => handleFineUpdate(f.id, 'waived')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#0F1F3D]/15 text-[#5B677D] rounded-md hover:text-[#0F1F3D]"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Waive</span>
                          </button>
                        </div>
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
