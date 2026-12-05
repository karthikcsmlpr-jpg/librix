import React, { useCallback, useEffect, useState } from 'react';
import { QrCode, Search, Printer } from 'lucide-react';
import { apiRequest, formatDate } from '../../lib/api.ts';
import { BookCopy, CopyStatus } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { PrintQrButton, QrLabelCard } from '../../components/ui/QrLabelCard.tsx';

export const PhysicalCopiesPage: React.FC = () => {
  const { notify } = useToast();

  const [copies, setCopies] = useState<BookCopy[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkPrintMode, setBulkPrintMode] = useState(false);
  const [previewCopy, setPreviewCopy] = useState<BookCopy | null>(null);

  const loadCopies = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const data = await apiRequest<BookCopy[]>(`/api/copies?${params.toString()}`);
      setCopies(data);
    } catch (err: unknown) {
      notify('Failed to load copies', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, notify]);

  useEffect(() => {
    loadCopies();
  }, [loadCopies]);

  const handleStatusChange = async (copy: BookCopy, nextStatus: CopyStatus) => {
    try {
      await apiRequest(`/api/copies/${copy.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      notify('Copy status updated', 'success', `${copy.accessionNumber} marked ${nextStatus}`);
      await loadCopies();
    } catch (err: unknown) {
      notify('Update blocked', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === copies.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(copies.map((c) => c.id)));
    }
  };

  const copiesForPrint =
    selectedIds.size > 0 ? copies.filter((c) => selectedIds.has(c.id)) : copies;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            Physical Copies &amp; QR Labels
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Track individual copy UUIDs, accession numbers, condition states, and printable QR
            stickers.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setBulkPrintMode((b) => !b)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>
              {bulkPrintMode
                ? 'Exit Print Sheet'
                : `Bulk Print QR (${selectedIds.size > 0 ? selectedIds.size : copies.length})`}
            </span>
          </button>
          {bulkPrintMode && <PrintQrButton label="Print Selected Labels" />}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between no-print">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5B677D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Lookup by accession number, QR token, ISBN, or title..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-[#F7F6F2] border border-[#0F1F3D]/12 rounded-lg text-[#0F1F3D] focus:outline-none focus:border-[#C2592B]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 text-xs font-medium bg-white border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D]"
        >
          <option value="all">All Copy Statuses</option>
          <option value="available">Available</option>
          <option value="issued">Issued</option>
          <option value="reserved">Reserved</option>
          <option value="damaged">Damaged</option>
          <option value="lost">Lost</option>
        </select>
      </div>

      {bulkPrintMode ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {copiesForPrint.map((copy) => (
            <QrLabelCard
              key={copy.id}
              qrToken={copy.qrToken}
              accessionNumber={copy.accessionNumber}
              bookTitle={copy.bookTitle || 'Untitled Volume'}
              bookAuthor={copy.bookAuthor}
              shelfLocation={copy.shelfLocation}
              compact
            />
          ))}
        </div>
      ) : (
        <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden no-print">
          {loading ? (
            <div className="p-8 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 bg-[#F7F6F2] rounded animate-pulse" />
              ))}
            </div>
          ) : copies.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5B677D]">
              No physical copies match your lookup criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={copies.length > 0 && selectedIds.size === copies.length}
                        onChange={toggleSelectAll}
                        aria-label="Select all copies"
                      />
                    </th>
                    <th className="py-3 px-4 font-medium">Accession No.</th>
                    <th className="py-3 px-4 font-medium">Book Title</th>
                    <th className="py-3 px-4 font-medium">QR Token</th>
                    <th className="py-3 px-4 font-medium">Added</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F1F3D]/8">
                  {copies.map((copy) => (
                    <tr key={copy.id} className="hover:bg-[#F7F6F2]/60">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(copy.id)}
                          onChange={() => toggleSelect(copy.id)}
                          aria-label={`Select ${copy.accessionNumber}`}
                        />
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[#0F1F3D]">
                        {copy.accessionNumber}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="font-medium text-[#0F1F3D] truncate">{copy.bookTitle}</p>
                        <p className="font-mono-tabular text-[11px] text-[#5B677D]">
                          Copy UUID: {copy.id.slice(0, 8)}...
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                        {copy.qrToken}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                        {formatDate(copy.addedDate)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={copy.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <select
                            value={copy.status}
                            disabled={copy.status === 'issued'}
                            onChange={(e) =>
                              handleStatusChange(copy, e.target.value as CopyStatus)
                            }
                            className="h-8 px-2 text-xs border border-[#0F1F3D]/15 rounded-md bg-white disabled:opacity-50"
                            title={
                              copy.status === 'issued'
                                ? 'Return issued book via QR scanner first'
                                : 'Change copy status'
                            }
                          >
                            <option value="available">Available</option>
                            <option value="issued" disabled>
                              Issued
                            </option>
                            <option value="reserved">Reserved</option>
                            <option value="damaged">Damaged</option>
                            <option value="lost">Lost</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setPreviewCopy(copy)}
                            className="p-2 rounded-lg border border-[#0F1F3D]/12 text-[#0F1F3D] hover:bg-[#F7F6F2]"
                            title="Preview QR label"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={Boolean(previewCopy)}
        onClose={() => setPreviewCopy(null)}
        title="Physical Copy QR Label"
        subtitle={previewCopy ? `UUID ${previewCopy.id}` : undefined}
        maxWidthClass="max-w-md"
      >
        {previewCopy && (
          <div className="space-y-4">
            <QrLabelCard
              qrToken={previewCopy.qrToken}
              accessionNumber={previewCopy.accessionNumber}
              bookTitle={previewCopy.bookTitle || 'Untitled Volume'}
              bookAuthor={previewCopy.bookAuthor}
              shelfLocation={previewCopy.shelfLocation}
            />
            <div className="flex justify-end">
              <PrintQrButton label="Print Label" />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
