import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { BookItem, Category } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { BookCover } from '../../components/ui/BookCover.tsx';

interface BookFormState {
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  categoryId: string;
  publicationYear: string;
  language: string;
  shelfLocation: string;
  coverImage: string;
  description: string;
  initialCopies: string;
}

const emptyBookForm = (defaultCategoryId = ''): BookFormState => ({
  isbn: '',
  title: '',
  author: '',
  publisher: '',
  categoryId: defaultCategoryId,
  publicationYear: String(new Date().getFullYear()),
  language: 'English',
  shelfLocation: '',
  coverImage: '',
  description: '',
  initialCopies: '2',
});

export const BooksCatalogPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [books, setBooks] = useState<BookItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [categoryId, setCategoryId] = useState('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [sortBy, setSortBy] = useState<'createdAt' | 'publicationYear' | 'title'>('createdAt');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BookItem | null>(null);
  const [form, setForm] = useState<BookFormState>(emptyBookForm());
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<BookItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCat, setNewCat] = useState({ name: '', code: '', description: '' });

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
    if (searchParams.get('action') === 'new') {
      setEditingBook(null);
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadCategories = useCallback(async () => {
    try {
      const cats = await apiRequest<Category[]>('/api/categories');
      setCategories(cats);
      setForm((prev) => ({
        ...prev,
        categoryId: prev.categoryId || cats[0]?.id || '',
      }));
    } catch {
      // surfaced in books error if critical
    }
  }, []);

  const loadBooks = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        page: String(page),
        limit: '10',
        sortBy,
        sortOrder,
      });
      if (search.trim()) params.set('search', search.trim());
      if (categoryId !== 'all') params.set('categoryId', categoryId);

      const data = await apiRequest<{
        items: BookItem[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/api/books?${params.toString()}`);

      setBooks(data.items);
      setTotalPages(data.pagination.totalPages);
      setTotalItems(data.pagination.total);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fetch books.');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortOrder, search, categoryId]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  const openCreateModal = () => {
    setEditingBook(null);
    setForm(emptyBookForm(categories[0]?.id || ''));
    setModalOpen(true);
  };

  const openEditModal = (book: BookItem) => {
    setEditingBook(book);
    setForm({
      isbn: book.isbn,
      title: book.title,
      author: book.author,
      publisher: book.publisher,
      categoryId: book.categoryId,
      publicationYear: String(book.publicationYear),
      language: book.language,
      shelfLocation: book.shelfLocation || '',
      coverImage: book.coverImage || '',
      description: book.description || '',
      initialCopies: String(book.totalCopies),
    });
    setModalOpen(true);
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.categoryId) {
      notify('Select a category first', 'error', 'Create a category if none exist yet.');
      return;
    }

    try {
      setSaving(true);
      if (editingBook) {
        await apiRequest(`/api/books/${editingBook.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            isbn: form.isbn,
            title: form.title,
            author: form.author,
            publisher: form.publisher,
            categoryId: form.categoryId,
            publicationYear: Number(form.publicationYear),
            language: form.language,
            shelfLocation: form.shelfLocation || null,
            coverImage: form.coverImage || null,
            description: form.description,
          }),
        });
        notify('Book updated', 'success', form.title);
      } else {
        await apiRequest('/api/books', {
          method: 'POST',
          body: JSON.stringify({
            isbn: form.isbn,
            title: form.title,
            author: form.author,
            publisher: form.publisher,
            categoryId: form.categoryId,
            publicationYear: Number(form.publicationYear),
            language: form.language,
            shelfLocation: form.shelfLocation || null,
            coverImage: form.coverImage || null,
            description: form.description,
            initialCopies: Number(form.initialCopies),
          }),
        });
        notify('Book & physical copies added', 'success', `${form.title} (${form.initialCopies} copies)`);
      }
      setModalOpen(false);
      await loadBooks();
    } catch (err: unknown) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBook = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiRequest(`/api/books/${deleteTarget.id}`, { method: 'DELETE' });
      notify('Book deleted', 'info', deleteTarget.title);
      setDeleteTarget(null);
      await loadBooks();
    } catch (err: unknown) {
      notify('Cannot delete book', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<Category>('/api/categories', {
        method: 'POST',
        body: JSON.stringify(newCat),
      });
      notify('Category created', 'success', created.name);
      setCatModalOpen(false);
      setNewCat({ name: '', code: '', description: '' });
      await loadCategories();
    } catch (err: unknown) {
      notify('Category error', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            Books Catalog
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Manage bibliographic records, categories, and physical copy inventories.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-[#0F1F3D]/15 text-[#0F1F3D] rounded-lg hover:bg-[#F7F6F2] whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>New Category</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Book</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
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
            placeholder="Search by title, ISBN, author, or publisher..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-[#F7F6F2] border border-[#0F1F3D]/12 rounded-lg text-[#0F1F3D] focus:outline-none focus:border-[#C2592B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={categoryId}
            onChange={(e) => {
              setPage(1);
              setCategoryId(e.target.value);
            }}
            className="h-9 px-3 text-xs font-medium bg-white border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D] focus:outline-none focus:border-[#C2592B]"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [field, ord] = e.target.value.split(':') as [
                'createdAt' | 'publicationYear' | 'title',
                'asc' | 'desc',
              ];
              setSortBy(field);
              setSortOrder(ord);
            }}
            className="h-9 px-3 text-xs font-medium bg-white border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D] focus:outline-none focus:border-[#C2592B]"
          >
            <option value="createdAt:desc">Newest Added</option>
            <option value="publicationYear:desc">Publication Year (Newest)</option>
            <option value="publicationYear:asc">Publication Year (Oldest)</option>
            <option value="title:asc">Title (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-14 bg-[#F7F6F2] rounded animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-[#B91C1C]">{error}</div>
        ) : books.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-semibold text-[#0F1F3D]">No books matched your filters</p>
            <p className="text-sm text-[#5B677D] mt-1">
              Adjust your search terms or add a new book title to the collection.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Book</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Title &amp; Author</th>
                  <th className="py-3 px-4 font-medium">ISBN</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Year</th>
                  <th className="py-3 px-4 font-medium text-right">Copies</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {books.map((book) => (
                  <tr key={book.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <BookCover
                          title={book.title}
                          author={book.author}
                          categoryCode={book.categoryCode}
                          coverImage={book.coverImage}
                          className="w-10 h-14"
                        />
                        <div className="min-w-0 max-w-md">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/books/${book.id}`)}
                            className="font-semibold text-[#0F1F3D] hover:text-[#C2592B] text-left line-clamp-1"
                          >
                            {book.title}
                          </button>
                          <p className="text-xs text-[#5B677D] truncate mt-0.5">
                            {book.author} · {book.publisher}
                            {book.isDemo ? ' · Demo' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#0F1F3D]">
                      {book.isbn}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5B677D]">
                      {book.categoryName || 'Uncategorized'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#0F1F3D]">
                      {book.publicationYear}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs">
                      <span className="font-semibold text-[#15803D]">
                        {book.availableCopies}
                      </span>
                      <span className="text-[#5B677D]"> / {book.totalCopies} avail</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/books/${book.id}`)}
                          className="p-2 rounded-lg text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]"
                          title="Book details & copies"
                          aria-label="View book details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(book)}
                          className="p-2 rounded-lg text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]"
                          title="Edit book"
                          aria-label="Edit book"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(book)}
                          className="p-2 rounded-lg text-[#5B677D] hover:text-[#B91C1C] hover:bg-[#B91C1C]/8"
                          title="Delete book"
                          aria-label="Delete book"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-[#0F1F3D]/10 flex items-center justify-between text-xs text-[#5B677D]">
          <span className="font-mono-tabular">
            {totalItems} title{totalItems === 1 ? '' : 's'} · Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 border border-[#0F1F3D]/15 rounded-md disabled:opacity-40 hover:bg-[#F7F6F2] inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1.5 border border-[#0F1F3D]/15 rounded-md disabled:opacity-40 hover:bg-[#F7F6F2] inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Book Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBook ? 'Edit Book Details' : 'Register New Book Title'}
        subtitle={
          editingBook
            ? `ISBN ${editingBook.isbn}`
            : 'Generates unique accession numbers and QR tokens for each initial physical copy'
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveBook} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">ISBN *</label>
              <input
                required
                value={form.isbn}
                onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                placeholder="9780262046305"
                className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Category *</label>
              <select
                required
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
              >
                <option value="" disabled>
                  Select category
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Book Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Introduction to Algorithms"
              className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Author(s) *</label>
              <input
                required
                value={form.author}
                onChange={(e) => setForm({ ...form, author: e.target.value })}
                placeholder="Thomas H. Cormen"
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Publisher *</label>
              <input
                required
                value={form.publisher}
                onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                placeholder="MIT Press"
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Year *</label>
              <input
                type="number"
                required
                min={1450}
                max={2100}
                value={form.publicationYear}
                onChange={(e) => setForm({ ...form, publicationYear: e.target.value })}
                className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Language *</label>
              <input
                required
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Shelf Rack</label>
              <input
                value={form.shelfLocation}
                onChange={(e) => setForm({ ...form, shelfLocation: e.target.value })}
                placeholder="Rack A-101"
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
              />
            </div>
            {!editingBook && (
              <div>
                <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                  Initial Copies *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={50}
                  value={form.initialCopies}
                  onChange={(e) => setForm({ ...form, initialCopies: e.target.value })}
                  className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Cover Image URL (Optional)
            </label>
            <input
              value={form.coverImage}
              onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
              placeholder="Leave blank for Swiss typographic cover or enter https://..."
              className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Academic syllabus topics, edition notes, and scope..."
              className="w-full p-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#0F1F3D]/10">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#5B677D] hover:text-[#0F1F3D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingBook ? 'Save Changes' : 'Create Book & Copies'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Book Title"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-[#5B677D]">
          Are you sure you want to delete{' '}
          <strong className="text-[#0F1F3D]">{deleteTarget?.title}</strong>? Books with active or
          historical borrowing records cannot be deleted to preserve audit integrity.
        </p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 text-xs font-medium text-[#5B677D]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDeleteBook}
            disabled={deleting}
            className="px-4 py-2 text-xs font-medium bg-[#B91C1C] text-white rounded-lg hover:bg-[#991B1B] disabled:opacity-60"
          >
            {deleting ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </Modal>

      {/* New Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Create Academic Category"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Category Name *
            </label>
            <input
              required
              value={newCat.name}
              onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
              placeholder="Discrete Mathematics"
              className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Subject Code *</label>
            <input
              required
              value={newCat.code}
              onChange={(e) => setNewCat({ ...newCat, code: e.target.value.toUpperCase() })}
              placeholder="MA-DM"
              className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Description</label>
            <input
              value={newCat.description}
              onChange={(e) => setNewCat({ ...newCat, description: e.target.value })}
              className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#5B677D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg"
            >
              Create Category
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
