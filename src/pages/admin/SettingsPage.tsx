import React, { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest, formatDate } from '../../lib/api.ts';
import { LibrarySettings } from '../../types/librix.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

interface ActivityLogRow {
  id: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export const SettingsPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const { notify } = useToast();

  const [form, setForm] = useState({
    libraryName: 'LIBRIX Central Academic Library',
    maxBooksPerStudent: '3',
    borrowingDurationDays: '14',
    dailyFineRate: '2',
    reservationHoldHours: '48',
    maxActiveReservations: '2',
  });
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [settings, activity] = await Promise.all([
        apiRequest<LibrarySettings>('/api/settings'),
        apiRequest<ActivityLogRow[]>('/api/activity-logs'),
      ]);
      setForm({
        libraryName: settings.libraryName,
        maxBooksPerStudent: String(settings.maxBooksPerStudent),
        borrowingDurationDays: String(settings.borrowingDurationDays),
        dailyFineRate: String(Number(settings.dailyFineRate)),
        reservationHoldHours: String(settings.reservationHoldHours),
        maxActiveReservations: String(settings.maxActiveReservations),
      });
      setLogs(activity);
    } catch (err: unknown) {
      notify('Failed to load settings', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          libraryName: form.libraryName,
          maxBooksPerStudent: Number(form.maxBooksPerStudent),
          borrowingDurationDays: Number(form.borrowingDurationDays),
          dailyFineRate: Number(form.dailyFineRate),
          reservationHoldHours: Number(form.reservationHoldHours),
          maxActiveReservations: Number(form.maxActiveReservations),
        }),
      });
      notify('Library policy saved', 'success');
      await refreshSession();
      await loadAll();
    } catch (err: unknown) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 bg-white border border-[#0F1F3D]/10 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
          Library Circulation Policy &amp; Audit Log
        </h1>
        <p className="text-sm text-[#5B677D] mt-0.5">
          Configure institutional borrowing limits, loan durations, daily overdue fine rates, and
          reservation hold windows.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-[#0F1F3D]/10 rounded-xl p-6 space-y-5 max-w-3xl"
      >
        <div>
          <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
            Library Display Name *
          </label>
          <input
            required
            value={form.libraryName}
            onChange={(e) => setForm({ ...form, libraryName: e.target.value })}
            className="w-full h-10 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Max Books / Student *
            </label>
            <input
              type="number"
              required
              min={1}
              max={20}
              value={form.maxBooksPerStudent}
              onChange={(e) => setForm({ ...form, maxBooksPerStudent: e.target.value })}
              className="w-full h-10 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Loan Period (Days) *
            </label>
            <input
              type="number"
              required
              min={1}
              max={180}
              value={form.borrowingDurationDays}
              onChange={(e) => setForm({ ...form, borrowingDurationDays: e.target.value })}
              className="w-full h-10 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Daily Fine Rate (₹) *
            </label>
            <input
              type="number"
              required
              min={0}
              step="0.5"
              value={form.dailyFineRate}
              onChange={(e) => setForm({ ...form, dailyFineRate: e.target.value })}
              className="w-full h-10 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Reservation Hold (Hours) *
            </label>
            <input
              type="number"
              required
              min={1}
              max={336}
              value={form.reservationHoldHours}
              onChange={(e) => setForm({ ...form, reservationHoldHours: e.target.value })}
              className="w-full h-10 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
              Max Active Reservations *
            </label>
            <input
              type="number"
              required
              min={1}
              max={10}
              value={form.maxActiveReservations}
              onChange={(e) => setForm({ ...form, maxActiveReservations: e.target.value })}
              className="w-full h-10 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving Policy...' : 'Save Library Policy'}</span>
          </button>
        </div>
      </form>

      {/* Admin Audit Activity Logs */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#0F1F3D]/10">
          <h2 className="text-base font-semibold text-[#0F1F3D]">Administrative Audit Log</h2>
          <p className="text-xs text-[#5B677D]">Latest 50 recorded system mutations</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
              <tr>
                <th className="py-2.5 px-4 font-medium">Timestamp</th>
                <th className="py-2.5 px-4 font-medium">Action</th>
                <th className="py-2.5 px-4 font-medium">Actor</th>
                <th className="py-2.5 px-4 font-medium">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F1F3D]/8">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-[#F7F6F2]/60">
                  <td className="py-2.5 px-4 font-mono-tabular text-xs text-[#5B677D] whitespace-nowrap">
                    {formatDate(log.createdAt)}
                  </td>
                  <td className="py-2.5 px-4 font-mono-tabular text-xs font-semibold text-[#0F1F3D]">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#5B677D]">
                    {log.actorEmail || 'System'}
                  </td>
                  <td className="py-2.5 px-4 font-mono-tabular text-xs text-[#5B677D]">
                    {log.entityType}
                    {log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
