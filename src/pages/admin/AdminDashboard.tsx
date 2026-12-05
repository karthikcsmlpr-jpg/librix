import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  ScanLine,
  BookPlus,
  UserPlus,
  Database,
  Trash2,
  ArrowUpRight,
  RefreshCw,
} from 'lucide-react';
import { apiRequest, formatCurrency, formatDate } from '../../lib/api.ts';
import { DashboardStats } from '../../types/librix.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const AdminDashboard: React.FC = () => {
  const { hasDemoData, refreshSession } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiRequest<DashboardStats>('/api/dashboard/stats');
      setStats(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard statistics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleSeedDemo = async () => {
    try {
      setSeeding(true);
      const res = await apiRequest<{ message: string }>('/api/admin/seed-demo', {
        method: 'POST',
      });
      notify('Demonstration data ready', 'success', res.message);
      await refreshSession();
      await loadStats();
    } catch (err: unknown) {
      notify('Seed failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  const handleClearDemo = async () => {
    try {
      setSeeding(true);
      const res = await apiRequest<{ message: string }>('/api/admin/seed-demo', {
        method: 'DELETE',
      });
      notify('Demonstration records removed', 'info', res.message);
      await refreshSession();
      await loadStats();
    } catch (err: unknown) {
      notify('Cleanup failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 bg-white rounded-lg border border-[#0F1F3D]/10 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 bg-white rounded-xl border border-[#0F1F3D]/10 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white rounded-xl border border-[#0F1F3D]/10 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white border border-[#B91C1C]/25 rounded-xl p-8 text-center max-w-lg mx-auto my-8">
        <p className="text-base font-semibold text-[#0F1F3D]">Dashboard Unavailable</p>
        <p className="text-sm text-[#5B677D] mt-1">{error}</p>
        <button
          type="button"
          onClick={loadStats}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const kpis = stats?.kpis;
  const kpiCards = [
    { label: 'Total Book Titles', value: kpis?.totalTitles ?? 0, sub: 'Unique ISBNs' },
    { label: 'Physical Copies', value: kpis?.totalCopies ?? 0, sub: 'Accessioned volumes' },
    { label: 'Available Copies', value: kpis?.availableCopies ?? 0, sub: 'Ready on shelves' },
    { label: 'Currently Issued', value: kpis?.issuedCopies ?? 0, sub: 'Active student loans' },
    { label: 'Registered Students', value: kpis?.registeredStudents ?? 0, sub: 'Active & enrolled' },
    {
      label: 'Overdue Books',
      value: kpis?.overdueBooks ?? 0,
      sub: 'Past due date',
      alert: (kpis?.overdueBooks ?? 0) > 0,
    },
    {
      label: 'Pending Reservations',
      value: kpis?.pendingReservations ?? 0,
      sub: 'Awaiting copy or approval',
    },
    {
      label: 'Outstanding Fines',
      value: formatCurrency(kpis?.outstandingFines ?? 0),
      sub: 'Unpaid overdue ledger',
      alert: (kpis?.outstandingFines ?? 0) > 0,
    },
  ];

  const isEmptyCatalog = (kpis?.totalTitles ?? 0) === 0;

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            Library Operations Overview
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Live circulation metrics, inventory availability, and overdue tracking from PostgreSQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/admin/scanner')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] transition-colors whitespace-nowrap"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>QR Issue / Return</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/books?action=new')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-[#0F1F3D]/15 text-[#0F1F3D] rounded-lg hover:bg-[#F7F6F2] transition-colors whitespace-nowrap"
          >
            <BookPlus className="w-3.5 h-3.5" />
            <span>Add Book</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/students?action=new')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-[#0F1F3D]/15 text-[#0F1F3D] rounded-lg hover:bg-[#F7F6F2] transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Register Student</span>
          </button>
          {!hasDemoData ? (
            <button
              type="button"
              onClick={handleSeedDemo}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? 'Seeding...' : 'Load Demo Data'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClearDemo}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-[#0F1F3D]/15 text-[#5B677D] hover:text-[#B91C1C] rounded-lg hover:bg-[#F7F6F2] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{seeding ? 'Clearing...' : 'Clear Demo Data'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty Catalog Onboarding Banner */}
      {isEmptyCatalog && (
        <div className="bg-white border border-[#0F1F3D]/12 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F1F3D]">
              Your library database is initialized and empty
            </h2>
            <p className="text-sm text-[#5B677D] mt-1 max-w-2xl">
              Add your first academic title manually, or load the demonstration dataset (10 CS
              textbooks, 28 physical copies with QR tokens, 6 demo students, and circulation history)
              to test QR scanning and analytics immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeedDemo}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] shrink-0 whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'Seeding Dataset...' : 'Seed Demonstration Data'}</span>
          </button>
        </div>
      )}

      {/* 8 Database-Driven KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-white border border-[#0F1F3D]/10 rounded-xl p-5 flex flex-col justify-between"
          >
            <span className="text-xs font-medium text-[#5B677D]">{card.label}</span>
            <p
              className={`font-mono-tabular text-2xl font-bold mt-2 ${
                card.alert ? 'text-[#B91C1C]' : 'text-[#0F1F3D]'
              }`}
            >
              {card.value}
            </p>
            <span className="text-[11px] text-[#5B677D] mt-1">{card.sub}</span>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#0F1F3D]/10 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F1F3D]">
                Monthly Borrowing Activity
              </h2>
              <p className="text-xs text-[#5B677D]">
                Books issued vs. returned over the last 6 months
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.monthlyTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#5B677D', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#5B677D', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid rgba(15,31,61,0.12)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="issued" name="Issued" fill="#0F1F3D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="returned" name="Returned" fill="#C2592B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#0F1F3D]/10 rounded-xl p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#0F1F3D]">
              Collection by Category
            </h2>
            <p className="text-xs text-[#5B677D]">
              Physical copies &amp; titles distributed by academic subject
            </p>
          </div>
          <div className="h-64 w-full">
            {stats?.categoryDistribution && stats.categoryDistribution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.categoryDistribution}
                  layout="vertical"
                  margin={{ left: 10, right: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#5B677D', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="code"
                    width={64}
                    tick={{ fill: '#0F1F3D', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid rgba(15,31,61,0.12)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="copies" name="Physical Copies" fill="#0F1F3D" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="titles" name="Unique Titles" fill="#C2592B" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#5B677D]">
                No categories populated yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Overdue Books & Most Borrowed Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#0F1F3D]/10 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F1F3D]">Overdue Books</h2>
              <p className="text-xs text-[#5B677D]">
                Active borrowings past policy due date
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/circulation?status=overdue')}
              className="text-xs font-medium text-[#C2592B] hover:underline inline-flex items-center gap-1"
            >
              <span>View all</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {stats?.overdueBooks && stats.overdueBooks.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Book &amp; Accession</th>
                    <th className="py-2.5 px-4 font-medium">Student</th>
                    <th className="py-2.5 px-4 font-medium text-right">Days Late</th>
                    <th className="py-2.5 px-4 font-medium text-right">Accrued Fine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F1F3D]/8">
                  {stats.overdueBooks.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F7F6F2]/60">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0F1F3D] line-clamp-1">
                          {item.bookTitle}
                        </p>
                        <p className="font-mono-tabular text-xs text-[#5B677D]">
                          {item.accessionNumber} · Due {formatDate(item.dueDate)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#0F1F3D] font-medium">{item.studentName}</p>
                        <p className="font-mono-tabular text-xs text-[#5B677D]">
                          {item.studentUsn || 'No USN'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#B91C1C]">
                        {item.overdueDays}d
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#0F1F3D]">
                        {formatCurrency(item.accruedFine)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-[#5B677D]">
              No overdue books currently active.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#0F1F3D]/10 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F1F3D]">Most Borrowed Titles</h2>
              <p className="text-xs text-[#5B677D]">Cumulative circulation demand</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/reports')}
              className="text-xs font-medium text-[#C2592B] hover:underline inline-flex items-center gap-1"
            >
              <span>Reports</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {stats?.mostBorrowed && stats.mostBorrowed.length > 0 ? (
            <div className="divide-y divide-[#0F1F3D]/8">
              {stats.mostBorrowed.map((book, idx) => (
                <div
                  key={book.bookId}
                  onClick={() => navigate(`/admin/books/${book.bookId}`)}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F6F2]/70 cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="font-mono-tabular text-xs font-semibold text-[#5B677D] mt-0.5">
                      0{idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F1F3D] truncate">{book.title}</p>
                      <p className="text-xs text-[#5B677D] truncate">
                        {book.author} · {book.categoryName}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-[#0F1F3D] shrink-0">
                    {book.borrowCount} loans
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-[#5B677D]">
              Borrowing trends will populate once books are circulated.
            </div>
          )}
        </div>
      </div>

      {/* Recent Circulation Activity */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#0F1F3D]/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F1F3D]">
              Recent Issue &amp; Return Activity
            </h2>
            <p className="text-xs text-[#5B677D]">Latest desk circulation events</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/circulation')}
            className="text-xs font-medium text-[#C2592B] hover:underline inline-flex items-center gap-1"
          >
            <span>All transactions</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
        {stats?.recentCirculation && stats.recentCirculation.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Accession</th>
                  <th className="py-2.5 px-4 font-medium">Book Title</th>
                  <th className="py-2.5 px-4 font-medium">Student</th>
                  <th className="py-2.5 px-4 font-medium">Issued</th>
                  <th className="py-2.5 px-4 font-medium">Due / Returned</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {stats.recentCirculation.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="py-3 px-4 font-mono-tabular text-xs font-medium text-[#0F1F3D]">
                      {row.accessionNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#0F1F3D] max-w-xs truncate">
                      {row.bookTitle}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5B677D]">
                      <span className="text-[#0F1F3D] font-medium">{row.studentName}</span>
                      {row.studentUsn ? ` · ${row.studentUsn}` : ''}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {formatDate(row.issueDate)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#5B677D]">
                      {row.returnDate ? `Ret. ${formatDate(row.returnDate)}` : `Due ${formatDate(row.dueDate)}`}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-[#5B677D]">
            No circulation transactions recorded yet.
          </div>
        )}
      </div>
    </div>
  );
};
