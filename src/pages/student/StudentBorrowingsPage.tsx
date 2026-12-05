import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, formatCurrency, formatDate } from '../../lib/api.ts';
import { BorrowingItem } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const StudentBorrowingsPage: React.FC = () => {
  const { notify } = useToast();
  const [items, setItems] = useState<BorrowingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'current' | 'all'>('current');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ items: BorrowingItem[] }>(
        `/api/borrowings?status=${tab}&limit=50`
      );
      setItems(res.items);
    } catch (err: unknown) {
      notify('Unable to load borrowings', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [tab, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            My Borrowings &amp; History
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Track currently checked-out books, due dates, and past returns.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#0F1F3D]/10 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('current')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'current'
                ? 'bg-[#0F1F3D] text-white'
                : 'text-[#5B677D] hover:text-[#0F1F3D]'
            }`}
          >
            Currently Borrowed
          </button>
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'all'
                ? 'bg-[#0F1F3D] text-white'
                : 'text-[#5B677D] hover:text-[#0F1F3D]'
            }`}
          >
            Full History
          </button>
        </div>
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
            {tab === 'current'
              ? 'You have no books currently checked out.'
              : 'You have not borrowed any books yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Book Title</th>
                  <th className="py-3 px-4 font-medium">Accession No.</th>
                  <th className="py-3 px-4 font-medium">Issued</th>
                  <th className="py-3 px-4 font-medium">Due Date</th>
                  <th className="py-3 px-4 font-medium">Returned</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Fine</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1F3D]">{item.bookTitle}</p>
                      <p className="text-xs text-[#5B677D]">{item.bookAuthor}</p>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#0F1F3D]">
                      {item.accessionNumber}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(item.issueDate)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs font-medium text-[#0F1F3D]">
                      {formatDate(item.dueDate)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(item.returnDate)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText
                        status={item.overdueDays > 0 && !item.returnDate ? 'overdue' : item.status}
                        label={
                          item.overdueDays > 0 && !item.returnDate
                            ? `Overdue (${item.overdueDays}d)`
                            : undefined
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs font-semibold">
                      {item.accruedFine > 0 ? (
                        <span className="text-[#B91C1C]">{formatCurrency(item.accruedFine)}</span>
                      ) : (
                        <span className="text-[#5B677D]">—</span>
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
