import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, formatCurrency, formatDate } from '../../lib/api.ts';
import { FineItem } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const StudentFinesPage: React.FC = () => {
  const { notify } = useToast();
  const [fines, setFines] = useState<FineItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest<FineItem[]>('/api/fines');
      setFines(data);
    } catch (err: unknown) {
      notify('Unable to load fines', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const unpaidTotal = fines
    .filter((f) => f.status === 'unpaid')
    .reduce((sum, f) => sum + Number(f.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            My Fine Ledger
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Review overdue charges and payment clearances at the library desk.
          </p>
        </div>

        <div className="bg-white border border-[#0F1F3D]/10 rounded-xl px-5 py-3">
          <span className="text-xs text-[#5B677D]">Outstanding Balance</span>
          <p
            className={`font-mono-tabular text-lg font-bold ${
              unpaidTotal > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
            }`}
          >
            {formatCurrency(unpaidTotal)}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F7F6F2] rounded animate-pulse" />
            ))}
          </div>
        ) : fines.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5B677D]">
            You have zero fines on record.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Book &amp; Accession</th>
                  <th className="py-3 px-4 font-medium">Due Date</th>
                  <th className="py-3 px-4 font-medium">Returned Date</th>
                  <th className="py-3 px-4 font-medium text-right">Overdue Days</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {fines.map((f) => (
                  <tr key={f.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1F3D]">{f.bookTitle}</p>
                      <p className="font-mono-tabular text-xs text-[#5B677D]">
                        {f.accessionNumber}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(f.dueDate)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(f.returnDate)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#0F1F3D]">
                      {f.overdueDays}d
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-sm font-bold text-[#0F1F3D]">
                      {formatCurrency(f.amount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={f.status} />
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
