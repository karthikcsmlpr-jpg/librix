import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, ScanLine, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest, formatCurrency, formatDate } from '../../lib/api.ts';
import { BorrowingItem } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const CirculationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [borrowings, setBorrowings] = useState<BorrowingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [returningId, setReturningId] = useState<string | null>(null);

  const loadBorrowings = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
      });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const data = await apiRequest<{
        items: BorrowingItem[];
        pagination: { totalPages: number };
      }>(`/api/borrowings?${params.toString()}`);

      setBorrowings(data.items);
      setTotalPages(data.pagination.totalPages);
    } catch (err: unknown) {
      notify('Unable to load borrowings', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, notify]);

  useEffect(() => {
    loadBorrowings();
  }, [loadBorrowings]);

  const handleQuickReturn = async (item: BorrowingItem) => {
    try {
      setReturningId(item.id);
      await apiRequest('/api/circulation/return', {
        method: 'POST',
        body: JSON.stringify({ copyId: item.copyId }),
      });
      notify('Book returned', 'success', `${item.accessionNumber} checked back in`);
      await loadBorrowings();
    } catch (err: unknown) {
      notify('Return failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setReturningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            Borrowing &amp; Circulation Ledger
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Monitor active loans, overdue books, due dates, and return history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin/scanner')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] whitespace-nowrap"
        >
          <ScanLine className="w-3.5 h-3.5" />
          <span>Open QR Issue / Return Desk</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-4 flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5B677D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by book title, accession no., student name, or USN..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-[#F7F6F2] border border-[#0F1F3D]/12 rounded-lg focus:outline-none focus:border-[#C2592B]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-lg overflow-x-auto">
          {[
            { id: 'all', label: 'All' },
            { id: 'current', label: 'Current Loans' },
            { id: 'overdue', label: 'Overdue' },
            { id: 'returned', label: 'Returned' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(tab.id);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                statusFilter === tab.id
                  ? 'bg-white text-[#0F1F3D] shadow-sm'
                  : 'text-[#5B677D] hover:text-[#0F1F3D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F7F6F2] rounded animate-pulse" />
            ))}
          </div>
        ) : borrowings.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5B677D]">
            No borrowing records matched this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Accession &amp; Book</th>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Issued</th>
                  <th className="py-3 px-4 font-medium">Due Date</th>
                  <th className="py-3 px-4 font-medium">Returned</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Fine</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {borrowings.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4 max-w-xs">
                      <p className="font-medium text-[#0F1F3D] truncate">{item.bookTitle}</p>
                      <p className="font-mono-tabular text-xs text-[#5B677D]">
                        {item.accessionNumber}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1F3D]">{item.studentName}</p>
                      <p className="font-mono-tabular text-xs text-[#5B677D]">
                        {item.studentUsn || item.studentEmail}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(item.issueDate)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#0F1F3D]">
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
                    <td className="py-3 px-4 text-right">
                      {!item.returnDate ? (
                        <button
                          type="button"
                          onClick={() => handleQuickReturn(item)}
                          disabled={returningId === item.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{returningId === item.id ? 'Returning...' : 'Return'}</span>
                        </button>
                      ) : (
                        <span className="text-xs text-[#5B677D]">Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 border-t border-[#0F1F3D]/10 flex items-center justify-between text-xs text-[#5B677D]">
          <span className="font-mono-tabular">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 border border-[#0F1F3D]/15 rounded-md disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1.5 border border-[#0F1F3D]/15 rounded-md disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
