import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';

export const StudentProfilePage: React.FC = () => {
  const { profile, settings, refreshSession } = useAuth();
  const { notify } = useToast();

  const [form, setForm] = useState({
    fullName: '',
    usn: '',
    department: '',
    semester: '',
    phone: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        fullName: profile.fullName || '',
        usn: profile.usn || '',
        department: profile.department || '',
        semester: profile.semester ? String(profile.semester) : '',
        phone: profile.phone || '',
      });
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: form.fullName,
          usn: form.usn || null,
          department: form.department || null,
          semester: form.semester ? Number(form.semester) : null,
          phone: form.phone || null,
        }),
      });
      notify('Profile updated', 'success');
      await refreshSession();
    } catch (err: unknown) {
      notify('Update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
          My Academic Profile
        </h1>
        <p className="text-sm text-[#5B677D] mt-0.5">
          Keep your USN, department, and contact information current for circulation desk lookup.
        </p>
      </div>

      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#0F1F3D]/10">
          <div>
            <p className="text-sm font-semibold text-[#0F1F3D]">{profile?.email}</p>
            <p className="text-xs text-[#5B677D] mt-0.5">
              Role: <span className="capitalize font-medium text-[#0F1F3D]">{profile?.role}</span> ·
              Loan limit: {settings?.maxBooksPerStudent ?? 3} books /{' '}
              {settings?.borrowingDurationDays ?? 14} days
            </p>
          </div>
          {profile && <StatusText status={profile.accountStatus} />}
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Full Name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                University Seat Number (USN)
              </label>
              <input
                value={form.usn}
                onChange={(e) => setForm({ ...form, usn: e.target.value.toUpperCase() })}
                placeholder="e.g. 1RV22CS042"
                className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Department</label>
              <input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="Computer Science & Engineering"
                className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Semester</label>
              <input
                type="number"
                min={1}
                max={10}
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value })}
                className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0F1F3D] mb-1">Phone Number</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 98450 00000"
              className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Update Profile'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
