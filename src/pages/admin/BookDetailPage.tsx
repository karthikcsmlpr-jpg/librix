import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, QrCode, BookmarkCheck } from 'lucide-react';
import { apiRequest, formatDate } from '../../lib/api.ts';
import { BookCopy, BookDetail } from '../../types/librix.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { BookCover } from '../../components/ui/BookCover.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { PrintQrButton, QrLabelCard } from '../../components/ui/QrLabelCard.tsx';

export const BookDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, viewMode } = useAuth();
  const { notify } = useToast();

  const isAdmin = profile?.role === 'admin' && viewMode === 'admin';

  const [book, setBook] = useState<BookDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addCount, setAddCount] = useState('1');
  const [addPrefix, setAddPrefix] = useState('LIB');
  const [adding, setAdding] = useState(false);

  const [selectedQrCopy, setSelectedQrCopy] = useState<BookCopy | null>(null);
  const [reserving, setReserving] = useState(false);
  const [printMode, setPrintMode] = useState(false);

  const loadBook = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const data = await apiRequest<BookDetail>(`/api/books/${id}`);
      setBook(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load book details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadBook();
  }, [loadBook]);

  const handleAddCopies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      setAdding(true);
      await apiRequest(`/api/books/${id}/copies`, {
        method: 'POST',
        body: JSON.stringify({
          count: Number(addCount),
          accessionPrefix: addPrefix,
        }),
      });
      notify('Physical copies added', 'success', `Generated ${addCount} new QR-tagged copies`);
      await loadBook();
    } catch (err: unknown) {
      notify('Failed to add copies', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setAdding(false);
    }
  };

  const handleReserveBook = async () => {
    if (!book) return;
    try {
      setReserving(true);
      await apiRequest('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({ bookId: book.id }),
      });
      notify('Reservation submitted', 'success', `Added to queue for ${book.title}`);
      await loadBook();
    } catch (err: unknown) {
      notify('Reservation blocked', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setReserving(false);
    }
  };

  if (loading) {
    return <div className="h-64 bg-white border border-[#0F1F3D]/10 rounded-xl animate-pulse" />;
  }

  if (error || !book) {
    return (
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-8 text-center">
        <p className="text-sm text-[#B91C1C]">{error || 'Book not found'}</p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-4 px-4 py-2 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg"
        >
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 no-print">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#5B677D] hover:text-[#0F1F3D]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Catalogue</span>
        </button>

        {isAdmin && book.copies.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintMode((p) => !p)}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D] hover:bg-[#F7F6F2]"
            >
              {printMode ? 'Table View' : 'Bulk QR Label Sheet'}
            </button>
            {printMode && <PrintQrButton label="Print All Labels" />}
          </div>
        )}
      </div>

      {/* Book Summary Card */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-6 flex flex-col md:flex-row gap-6 no-print">
        <BookCover
          title={book.title}
          author={book.author}
          categoryCode={book.categoryCode}
          coverImage={book.coverImage}
          className="w-32 h-44 mx-auto md:mx-0"
        />

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B677D]">
            <span>{book.categoryName || 'General'}</span>
            <span aria-hidden="true">·</span>
            <span>Published {book.publicationYear}</span>
            <span aria-hidden="true">·</span>
            <span>{book.language}</span>
            {book.shelfLocation && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-[#0F1F3D]">{book.shelfLocation}</span>
              </>
            )}
          </div>

          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] mt-1.5">
            {book.title}
          </h1>
          <p className="text-sm text-[#5B677D] mt-1">
            By <span className="text-[#0F1F3D] font-medium">{book.author}</span> ·{' '}
            {book.publisher}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-6 text-xs">
            <div>
              <span className="text-[#5B677D]">ISBN</span>
              <p className="font-mono-tabular font-semibold text-[#0F1F3D] mt-0.5">{book.isbn}</p>
            </div>
            <div>
              <span className="text-[#5B677D]">Available Copies</span>
              <p className="font-mono-tabular font-semibold text-[#15803D] mt-0.5">
                {book.availableCopies} of {book.totalCopies}
              </p>
            </div>
            <div>
              <span className="text-[#5B677D]">Issued</span>
              <p className="font-mono-tabular font-semibold text-[#0F1F3D] mt-0.5">
                {book.issuedCopies}
              </p>
            </div>
            <div>
              <span className="text-[#5B677D]">Active Queue</span>
              <p className="font-mono-tabular font-semibold text-[#B45309] mt-0.5">
                {book.activeReservationCount} request{book.activeReservationCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {book.description && (
            <p className="mt-4 text-sm text-[#5B677D] leading-relaxed max-w-3xl">
              {book.description}
            </p>
          )}

          {!isAdmin && (
            <div className="mt-5 pt-4 border-t border-[#0F1F3D]/10 flex items-center gap-3">
              <button
                type="button"
                onClick={handleReserveBook}
                disabled={reserving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-60"
              >
                <BookmarkCheck className="w-4 h-4" />
                <span>{reserving ? 'Submitting...' : 'Request / Reserve Book'}</span>
              </button>
              <span className="text-xs text-[#5B677D]">
                {book.availableCopies > 0
                  ? 'Copies available for desk pickup upon approval.'
                  : 'All copies currently issued — join the reservation queue.'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Admin Add Copies Form */}
      {isAdmin && (
        <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div>
            <h2 className="text-sm font-semibold text-[#0F1F3D]">
              Add Physical Copies to Inventory
            </h2>
            <p className="text-xs text-[#5B677D]">
              Each copy receives a unique UUID, accession number, and cryptographic QR token.
            </p>
          </div>
          <form onSubmit={handleAddCopies} className="flex items-center gap-2.5">
            <input
              type="text"
              value={addPrefix}
              onChange={(e) => setAddPrefix(e.target.value.toUpperCase())}
              placeholder="Prefix"
              className="w-20 h-9 px-2.5 text-xs font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
              required
            />
            <input
              type="number"
              min={1}
              max={50}
              value={addCount}
              onChange={(e) => setAddCount(e.target.value)}
              className="w-20 h-9 px-2.5 text-xs font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
              required
            />
            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{adding ? 'Adding...' : 'Generate Copies'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Copies View: Printable Grid or Data Table */}
      {isAdmin && printMode ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {book.copies.map((copy) => (
            <QrLabelCard
              key={copy.id}
              qrToken={copy.qrToken}
              accessionNumber={copy.accessionNumber}
              bookTitle={book.title}
              bookAuthor={book.author}
              shelfLocation={book.shelfLocation}
              compact
            />
          ))}
        </div>
      ) : (
        <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden no-print">
          <div className="px-6 py-4 border-b border-[#0F1F3D]/10">
            <h2 className="text-base font-semibold text-[#0F1F3D]">
              Physical Copy Inventory ({book.copies.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Accession Number</th>
                  {isAdmin && <th className="py-2.5 px-4 font-medium">Copy UUID</th>}
                  {isAdmin && <th className="py-2.5 px-4 font-medium">QR Token</th>}
                  <th className="py-2.5 px-4 font-medium">Added Date</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  {isAdmin && <th className="py-2.5 px-4 font-medium text-right">QR Label</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {book.copies.map((copy) => (
                  <tr key={copy.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[#0F1F3D]">
                      {copy.accessionNumber}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 font-mono-tabular text-[11px] text-[#5B677D]">
                        {copy.id.slice(0, 8)}...{copy.id.slice(-4)}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                        {copy.qrToken}
                      </td>
                    )}
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(copy.addedDate)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={copy.status} />
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedQrCopy(copy)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D] hover:bg-[#F7F6F2]"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>QR Preview</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Single QR Preview Modal */}
      <Modal
        open={Boolean(selectedQrCopy)}
        onClose={() => setSelectedQrCopy(null)}
        title="Printable Physical Copy QR Label"
        subtitle={`Accession ${selectedQrCopy?.accessionNumber}`}
        maxWidthClass="max-w-md"
      >
        {selectedQrCopy && (
          <div className="space-y-4">
            <QrLabelCard
              qrToken={selectedQrCopy.qrToken}
              accessionNumber={selectedQrCopy.accessionNumber}
              bookTitle={book.title}
              bookAuthor={book.author}
              shelfLocation={book.shelfLocation}
            />
            <div className="flex items-center justify-between pt-2">
              <span className="font-mono-tabular text-[11px] text-[#5B677D]">
                UUID: {selectedQrCopy.id}
              </span>
              <PrintQrButton label="Print Label" />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
