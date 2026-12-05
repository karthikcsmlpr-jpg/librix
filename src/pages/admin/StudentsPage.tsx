import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Edit3, Eye, Ban, CheckCircle2 } from 'lucide-react';
import { apiRequest, formatCurrency, formatDate } from '../../lib/api.ts';
import { AccountStatus, StudentSummary } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { Modal } from '../../components/ui/Modal.tsx';

interface StudentDetailResponse {
  student: StudentSummary;
  currentBorrowings: Array<{
    id: string;
    accessionNumber: string;
    bookTitle: string;
    dueDate: string;
    overdueDays: number;
    fineAmount: number;
  }>;
  overdueBorrowings: Array<{
    id: string;
    accessionNumber: string;
    bookTitle: string;
    overdueDays: number;
    fineAmount: number;
  }>;
  borrowingHistory: Array<{
    id: string;
    accessionNumber: string;
    bookTitle: string;
    issueDate: string;
    dueDate: string;
    returnDate: string | null;
    status: string;
  }>;
  fines: Array<{
    id: string;
    bookTitle: string;
    amount: string;
    status: string;
    createdAt: string;
  }>;
}

const emptyStudent = {
  fullName: '',
  usn: '',
  email: '',
  department: 'Computer Science & Engineering',
  semester: '5',
  phone: '',
  accountStatus: 'active' as AccountStatus,
};

export const StudentsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useToast();

  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudentSummary | null>(null);
  const [form, setForm] = useState(emptyStudent);
  const [saving, setSaving] = useState(false);

  const [detailData, setDetailData] = useState<StudentDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setEditing(null);
      setForm(emptyStudent);
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadStudents = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const data = await apiRequest<StudentSummary[]>(`/api/students?${params.toString()}`);
      setStudents(data);
    } catch (err: unknown) {
      notify('Unable to load students', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, notify]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyStudent);
    setModalOpen(true);
  };

  const openEdit = (s: StudentSummary) => {
    setEditing(s);
    setForm({
      fullName: s.fullName,
      usn: s.usn || '',
      email: s.email,
      department: s.department || 'Computer Science & Engineering',
      semester: String(s.semester || 1),
      phone: s.phone || '',
      accountStatus: s.accountStatus,
    });
    setModalOpen(true);
  };

  const openDetail = async (id: string) => {
    try {
      setDetailLoading(true);
      const data = await apiRequest<StudentDetailResponse>(`/api/students/${id}`);
      setDetailData(data);
    } catch (err: unknown) {
      notify('Unable to load student history', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        ...form,
        semester: Number(form.semester),
      };
      if (editing) {
        await apiRequest(`/api/students/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Student updated', 'success', form.fullName);
      } else {
        await apiRequest('/api/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Student registered', 'success', `${form.fullName} (${form.usn})`);
      }
      setModalOpen(false);
      await loadStudents();
    } catch (err: unknown) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (student: StudentSummary) => {
    const nextStatus: AccountStatus =
      student.accountStatus === 'active' ? 'inactive' : 'active';
    try {
      await apiRequest(`/api/students/${student.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ accountStatus: nextStatus }),
      });
      notify(
        `Account ${nextStatus === 'active' ? 'activated' : 'deactivated'}`,
        'info',
        student.fullName
      );
      await loadStudents();
    } catch (err: unknown) {
      notify('Status update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            Student Directory
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Register students by USN, inspect active loans and overdue records, and manage account
            eligibility.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Student</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5B677D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by USN, student name, email, or department..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-[#F7F6F2] border border-[#0F1F3D]/12 rounded-lg focus:outline-none focus:border-[#C2592B]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 text-xs font-medium bg-white border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D]"
        >
          <option value="all">All Account Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F7F6F2] rounded animate-pulse" />
            ))}
          </div>
        ) : students.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5B677D]">
            No student records matched your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-3 px-4 font-medium">USN</th>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Department &amp; Sem</th>
                  <th className="py-3 px-4 font-medium text-right">Active Loans</th>
                  <th className="py-3 px-4 font-medium text-right">Overdue</th>
                  <th className="py-3 px-4 font-medium text-right">Unpaid Fines</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[#0F1F3D]">
                      {s.usn || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1F3D]">{s.fullName}</p>
                      <p className="text-xs text-[#5B677D]">{s.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5B677D]">
                      {s.department || '—'}
                      {s.semester ? ` · Sem ${s.semester}` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs font-semibold text-[#0F1F3D]">
                      {s.activeBorrowings}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs font-semibold">
                      {s.overdueBorrowings > 0 ? (
                        <span className="text-[#B91C1C]">{s.overdueBorrowings}</span>
                      ) : (
                        <span className="text-[#5B677D]">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs font-semibold">
                      {s.unpaidFines > 0 ? (
                        <span className="text-[#B91C1C]">{formatCurrency(s.unpaidFines)}</span>
                      ) : (
                        <span className="text-[#5B677D]">₹0</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={s.accountStatus} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(s.id)}
                          className="p-2 rounded-lg text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]"
                          title="Inspect borrowing history"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="p-2 rounded-lg text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]"
                          title="Edit student"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(s)}
                          className="p-2 rounded-lg text-[#5B677D] hover:text-[#C2592B] hover:bg-[#F7F6F2]"
                          title={s.accountStatus === 'active' ? 'Deactivate student' : 'Activate student'}
                        >
                          {s.accountStatus === 'active' ? (
                            <Ban className="w-4 h-4" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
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

      {/* Add / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Student Record' : 'Register New Student'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Full Name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Ananya Sharma"
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">USN *</label>
              <input
                required
                value={form.usn}
                onChange={(e) => setForm({ ...form, usn: e.target.value.toUpperCase() })}
                placeholder="1RV22CS014"
                className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Institutional Email *
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="student@college.edu"
              className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                Department *
              </label>
              <input
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Semester *</label>
              <input
                type="number"
                required
                min={1}
                max={10}
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value })}
                className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                Phone Number *
              </label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98450 11201"
                className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                Account Status
              </label>
              <select
                value={form.accountStatus}
                onChange={(e) =>
                  setForm({ ...form, accountStatus: e.target.value as AccountStatus })
                }
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-[#0F1F3D]/10">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#5B677D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Detail History Modal */}
      <Modal
        open={Boolean(detailData) || detailLoading}
        onClose={() => setDetailData(null)}
        title={detailData ? `${detailData.student.fullName} (${detailData.student.usn || 'No USN'})` : 'Loading Student...'}
        subtitle={
          detailData
            ? `${detailData.student.department || ''} · Semester ${detailData.student.semester || '—'} · ${detailData.student.email}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {detailLoading ? (
          <div className="h-40 bg-[#F7F6F2] rounded-lg animate-pulse" />
        ) : (
          detailData && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-[#0F1F3D] mb-2">
                  Currently Borrowed ({detailData.currentBorrowings.length})
                </h3>
                {detailData.currentBorrowings.length === 0 ? (
                  <p className="text-xs text-[#5B677D]">No books currently checked out.</p>
                ) : (
                  <div className="border border-[#0F1F3D]/10 rounded-lg divide-y divide-[#0F1F3D]/8">
                    {detailData.currentBorrowings.map((b) => (
                      <div key={b.id} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-medium text-[#0F1F3D]">{b.bookTitle}</p>
                          <p className="font-mono-tabular text-[#5B677D]">
                            {b.accessionNumber} · Due {formatDate(b.dueDate)}
                          </p>
                        </div>
                        {b.overdueDays > 0 ? (
                          <span className="font-mono-tabular font-semibold text-[#B91C1C]">
                            {b.overdueDays}d overdue ({formatCurrency(b.fineAmount)})
                          </span>
                        ) : (
                          <StatusText status="active" label="Active" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#0F1F3D] mb-2">
                  Fine Ledger ({detailData.fines.length})
                </h3>
                {detailData.fines.length === 0 ? (
                  <p className="text-xs text-[#5B677D]">No fines recorded.</p>
                ) : (
                  <div className="border border-[#0F1F3D]/10 rounded-lg divide-y divide-[#0F1F3D]/8">
                    {detailData.fines.map((f) => (
                      <div key={f.id} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-medium text-[#0F1F3D]">{f.bookTitle}</p>
                          <p className="text-[#5B677D]">{formatDate(f.createdAt)}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-tabular font-semibold text-[#0F1F3D]">
                            {formatCurrency(f.amount)}
                          </span>
                          <StatusText status={f.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#0F1F3D] mb-2">
                  Complete Borrowing History ({detailData.borrowingHistory.length})
                </h3>
                {detailData.borrowingHistory.length === 0 ? (
                  <p className="text-xs text-[#5B677D]">No borrowing history yet.</p>
                ) : (
                  <div className="border border-[#0F1F3D]/10 rounded-lg divide-y divide-[#0F1F3D]/8 max-h-56 overflow-y-auto">
                    {detailData.borrowingHistory.map((h) => (
                      <div key={h.id} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-medium text-[#0F1F3D]">{h.bookTitle}</p>
                          <p className="font-mono-tabular text-[#5B677D]">
                            {h.accessionNumber} · Issued {formatDate(h.issueDate)} ·{' '}
                            {h.returnDate ? `Returned ${formatDate(h.returnDate)}` : `Due ${formatDate(h.dueDate)}`}
                          </p>
                        </div>
                        <StatusText status={h.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
};
