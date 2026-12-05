import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, BookmarkCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { BookItem, Category } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { BookCover } from '../../components/ui/BookCover.tsx';

export const StudentCataloguePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [books, setBooks] = useState<BookItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [categoryId, setCategoryId] = useState('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [reservingId, setReservingId] = useState<string | null>(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  useEffect(() => {
    apiRequest<Category[]>('/api/categories').then(setCategories).catch(() => {});
  }, []);

  const loadBooks = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
        sortBy: 'title',
        sortOrder: 'asc',
      });
      if (search.trim()) params.set('search', search.trim());
      if (categoryId !== 'all') params.set('categoryId', categoryId);
      if (availableOnly) params.set('availableOnly', 'true');

      const data = await apiRequest<{
        items: BookItem[];
        pagination: { totalPages: number };
      }>(`/api/books?${params.toString()}`);

      setBooks(data.items);
      setTotalPages(data.pagination.totalPages);
    } catch (err: unknown) {
      notify('Unable to load catalogue', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryId, availableOnly, notify]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  const handleReserve = async (book: BookItem) => {
    try {
      setReservingId(book.id);
      await apiRequest('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({ bookId: book.id }),
      });
      notify('Reservation placed', 'success', `Added request for "${book.title}"`);
    } catch (err: unknown) {
      notify('Reservation blocked', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setReservingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
          Library Book Catalogue
        </h1>
        <p className="text-sm text-[#5B677D] mt-0.5">
          Search academic holdings, inspect live shelf availability, and request reservations.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5B677D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by title, author, or ISBN..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-[#F7F6F2] border border-[#0F1F3D]/12 rounded-lg focus:outline-none focus:border-[#C2592B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={categoryId}
            onChange={(e) => {
              setPage(1);
              setCategoryId(e.target.value);
            }}
            className="h-9 px-3 text-xs font-medium bg-white border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D]"
          >
            <option value="all">All Subjects</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F1F3D] cursor-pointer">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setPage(1);
                setAvailableOnly(e.target.checked);
              }}
            />
            <span>Available on shelf only</span>
          </label>
        </div>
      </div>

      {/* Catalogue Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-48 bg-white border border-[#0F1F3D]/10 rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-12 text-center text-sm text-[#5B677D]">
          No titles matched your search criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {books.map((book) => (
            <div
              key={book.id}
              className="bg-white border border-[#0F1F3D]/10 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex gap-4">
                <BookCover
                  title={book.title}
                  author={book.author}
                  categoryCode={book.categoryCode}
                  coverImage={book.coverImage}
                  className="w-20 h-28"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-[#5B677D] flex items-center gap-1.5 truncate">
                    <span className="truncate">{book.categoryName || 'General'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{book.publicationYear}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/student/books/${book.id}`)}
                    className="text-sm font-semibold text-[#0F1F3D] hover:text-[#C2592B] text-left mt-1 line-clamp-2"
                  >
                    {book.title}
                  </button>
                  <p className="text-xs text-[#5B677D] truncate mt-1">{book.author}</p>
                  <p className="font-mono-tabular text-[11px] text-[#5B677D] mt-1">
                    ISBN {book.isbn}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#0F1F3D]/10 flex items-center justify-between gap-2">
                <div className="text-xs">
                  {book.availableCopies > 0 ? (
                    <span className="font-medium text-[#15803D] font-mono-tabular">
                      {book.availableCopies} of {book.totalCopies} available
                    </span>
                  ) : (
                    <span className="font-medium text-[#B45309] font-mono-tabular">
                      0 of {book.totalCopies} available
                    </span>
                  )}
                  {book.shelfLocation && (
                    <p className="font-mono-tabular text-[11px] text-[#5B677D]">
                      {book.shelfLocation}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/student/books/${book.id}`)}
                    className="px-3 py-1.5 text-xs font-medium border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D] hover:bg-[#F7F6F2]"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    disabled={reservingId === book.id}
                    onClick={() => handleReserve(book)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-50"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>{reservingId === book.id ? 'Requesting...' : 'Reserve'}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-[#5B677D]">
        <span className="font-mono-tabular">
          Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 bg-white border border-[#0F1F3D]/15 rounded-lg disabled:opacity-40 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 bg-white border border-[#0F1F3D]/15 rounded-lg disabled:opacity-40 inline-flex items-center gap-1"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
