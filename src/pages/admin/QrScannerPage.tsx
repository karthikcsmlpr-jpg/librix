import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Search,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { apiRequest, formatCurrency, formatDate } from '../../lib/api.ts';
import { BookCopy, LookupResult, StudentSummary } from '../../types/librix.ts';
import { useToast } from '../../components/ui/Toast.tsx';
import { StatusText } from '../../components/ui/StatusText.tsx';
import { BookCover } from '../../components/ui/BookCover.tsx';

export const QrScannerPage: React.FC = () => {
  const { notify } = useToast();

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ value: string; ts: number }>({ value: '', ts: 0 });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [manualInput, setManualInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);

  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [dueDateStr, setDueDateStr] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [processing, setProcessing] = useState(false);

  const [quickCopies, setQuickCopies] = useState<BookCopy[]>([]);
  const [confirmation, setConfirmation] = useState<{
    type: 'issue' | 'return';
    message: string;
    detail: string;
  } | null>(null);

  useEffect(() => {
    apiRequest<StudentSummary[]>('/api/students?status=active')
      .then(setStudents)
      .catch(() => {});
    apiRequest<BookCopy[]>('/api/copies')
      .then((list) => setQuickCopies(list.slice(0, 12)))
      .catch(() => {});
  }, []);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors when unmounting
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const performLookup = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;

      // Guard against duplicate rapid camera frames
      const now = Date.now();
      if (lastScanRef.current.value === code && now - lastScanRef.current.ts < 2500) {
        return;
      }
      lastScanRef.current = { value: code, ts: now };

      try {
        setLookingUp(true);
        setLookupError(null);
        setConfirmation(null);
        const data = await apiRequest<LookupResult>(
          `/api/copies/lookup?q=${encodeURIComponent(code)}`
        );
        setLookupResult(data);
        setManualInput(data.copy.accessionNumber);

        // Pre-fill default due date from server policy
        const due = new Date(
          Date.now() + data.policy.borrowingDurationDays * 24 * 60 * 60 * 1000
        );
        setDueDateStr(due.toISOString().slice(0, 10));

        // If reserved for a specific student, preselect them
        if (data.copy.status === 'reserved' && data.activeReservation?.studentId) {
          setSelectedStudentId(data.activeReservation.studentId);
        } else {
          setSelectedStudentId('');
        }
        setTxNotes('');
      } catch (err: unknown) {
        setLookupResult(null);
        setLookupError(
          err instanceof Error ? err.message : 'Unrecognized QR token or accession number.'
        );
      } finally {
        setLookingUp(false);
      }
    },
    []
  );

  const startCamera = async () => {
    try {
      setCameraError(null);
      const scanner = new Html5Qrcode('librix-qr-reader');
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          performLookup(decodedText);
        },
        () => {
          // Ignore individual frame decode misses
        }
      );
      setCameraActive(true);
    } catch (err: unknown) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Use manual accession or QR token lookup below.`
          : 'Camera permission denied or unavailable. Use manual accession lookup.'
      );
    }
  };

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    lastScanRef.current = { value: '', ts: 0 };
    performLookup(manualInput);
  };

  const handleConfirmIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupResult || !selectedStudentId) return;

    try {
      setProcessing(true);
      const dueIso = dueDateStr
        ? new Date(`${dueDateStr}T23:59:59`).toISOString()
        : undefined;
      await apiRequest('/api/circulation/issue', {
        method: 'POST',
        body: JSON.stringify({
          copyId: lookupResult.copy.id,
          studentId: selectedStudentId,
          dueDate: dueIso,
          notes: txNotes || undefined,
        }),
      });
      const student = students.find((s) => s.id === selectedStudentId);
      setConfirmation({
        type: 'issue',
        message: `Issued ${lookupResult.copy.accessionNumber} to ${student?.fullName || 'Student'}`,
        detail: `Book "${lookupResult.copy.bookTitle}" is due back on ${formatDate(dueIso || new Date())}.`,
      });
      notify('Book issued successfully', 'success', lookupResult.copy.accessionNumber);
      lastScanRef.current = { value: '', ts: 0 };
      await performLookup(lookupResult.copy.accessionNumber);
    } catch (err: unknown) {
      notify('Issue failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmReturn = async () => {
    if (!lookupResult) return;

    try {
      setProcessing(true);
      const res = await apiRequest<{
        overdueInfo: { overdueDays: number; fineAmount: number };
        nextCopyStatus: string;
      }>('/api/circulation/return', {
        method: 'POST',
        body: JSON.stringify({
          copyId: lookupResult.copy.id,
          notes: txNotes || undefined,
        }),
      });

      const fineNote =
        res.overdueInfo.fineAmount > 0
          ? ` Overdue by ${res.overdueInfo.overdueDays} day(s); fine of ${formatCurrency(res.overdueInfo.fineAmount)} recorded.`
          : ' Returned on time with no fine.';

      const holdNote =
        res.nextCopyStatus === 'reserved'
          ? ' Automatically assigned and held for the next queued reservation.'
          : ' Copy status restored to Available.';

      setConfirmation({
        type: 'return',
        message: `Returned ${lookupResult.copy.accessionNumber}`,
        detail: `${fineNote}${holdNote}`,
      });
      notify('Book return recorded', 'success', lookupResult.copy.accessionNumber);
      lastScanRef.current = { value: '', ts: 0 };
      await performLookup(lookupResult.copy.accessionNumber);
    } catch (err: unknown) {
      notify('Return failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setProcessing(false);
    }
  };

  const filteredStudents = students.filter((s) => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      (s.usn && s.usn.toLowerCase().includes(q)) ||
      s.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
          QR Circulation Desk
        </h1>
        <p className="text-sm text-[#5B677D] mt-0.5">
          Scan a physical copy QR label or look up by accession number. Every issue and return
          requires explicit administrator confirmation.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Camera Scanner + Manual Lookup Fallback */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F1F3D]">Camera QR Scanner</h2>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#B91C1C]/10 text-[#B91C1C] rounded-lg hover:bg-[#B91C1C]/15"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  <span>Stop Camera</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820]"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Start Camera</span>
                </button>
              )}
            </div>

            <div
              id="librix-qr-reader"
              className="w-full min-h-[240px] bg-[#0F1F3D]/5 border border-dashed border-[#0F1F3D]/20 rounded-lg overflow-hidden flex items-center justify-center"
            >
              {!cameraActive && (
                <div className="text-center p-6">
                  <Camera className="w-8 h-8 text-[#5B677D] mx-auto mb-2" />
                  <p className="text-xs text-[#5B677D]">
                    Tap &ldquo;Start Camera&rdquo; to scan a copy QR code on desktop or mobile.
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="p-3 rounded-lg bg-[#B45309]/8 border border-[#B45309]/20 text-xs text-[#B45309]">
                {cameraError}
              </div>
            )}

            <form onSubmit={handleManualLookup} className="pt-2 border-t border-[#0F1F3D]/10">
              <label className="block text-xs font-medium text-[#0F1F3D] mb-1.5">
                Manual Accession Number or QR Token Lookup
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#5B677D] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="e.g. DEMO-2026-1001 or LBX-..."
                    className="w-full h-9 pl-9 pr-3 text-sm font-mono-tabular bg-[#F7F6F2] border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookingUp}
                  className="px-4 h-9 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] disabled:opacity-60 whitespace-nowrap"
                >
                  {lookingUp ? 'Finding...' : 'Lookup'}
                </button>
              </div>
            </form>

            {quickCopies.length > 0 && (
              <div className="pt-2 border-t border-[#0F1F3D]/10">
                <label className="block text-[11px] font-medium text-[#5B677D] mb-1.5">
                  Quick Copy Lookup (Shelf Inventory)
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      lastScanRef.current = { value: '', ts: 0 };
                      performLookup(e.target.value);
                    }
                  }}
                  className="w-full h-9 px-3 text-xs font-mono-tabular bg-white border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D]"
                >
                  <option value="">Select a copy to inspect...</option>
                  {quickCopies.map((c) => (
                    <option key={c.id} value={c.qrToken}>
                      {c.accessionNumber} ({c.status}) — {c.bookTitle}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Right: Circulation Transaction Panel */}
        <div className="lg:col-span-7 space-y-4">
          {confirmation && (
            <div className="bg-white border border-[#15803D]/30 rounded-xl p-5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#0F1F3D]">{confirmation.message}</p>
                <p className="text-xs text-[#5B677D] mt-1">{confirmation.detail}</p>
              </div>
            </div>
          )}

          {lookupError && (
            <div className="bg-white border border-[#B91C1C]/25 rounded-xl p-5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#B91C1C]">Scan Lookup Error</p>
                <p className="text-xs text-[#5B677D] mt-1">{lookupError}</p>
              </div>
            </div>
          )}

          {!lookupResult && !lookupError && (
            <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-10 text-center">
              <p className="text-base font-semibold text-[#0F1F3D]">
                Ready for Physical Copy Scan
              </p>
              <p className="text-sm text-[#5B677D] mt-1 max-w-md mx-auto">
                Scan any LIBRIX QR code or enter an accession number on the left to retrieve the
                exact copy record and begin an Issue or Return transaction.
              </p>
            </div>
          )}

          {lookupResult && (
            <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
              {/* Retrieved Copy Header */}
              <div className="p-6 border-b border-[#0F1F3D]/10 flex items-start gap-4">
                <BookCover
                  title={lookupResult.copy.bookTitle}
                  author={lookupResult.copy.bookAuthor}
                  coverImage={lookupResult.copy.bookCoverImage}
                  className="w-16 h-24"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[#C2592B]">
                      {lookupResult.copy.accessionNumber}
                    </span>
                    <StatusText status={lookupResult.copy.status} />
                  </div>
                  <h2 className="text-lg font-semibold text-[#0F1F3D] mt-1">
                    {lookupResult.copy.bookTitle}
                  </h2>
                  <p className="text-xs text-[#5B677D] mt-0.5">
                    {lookupResult.copy.bookAuthor} · ISBN {lookupResult.copy.bookIsbn}
                    {lookupResult.copy.shelfLocation
                      ? ` · ${lookupResult.copy.shelfLocation}`
                      : ''}
                  </p>
                  <p className="font-mono-tabular text-[11px] text-[#5B677D] mt-2">
                    QR Token: {lookupResult.copy.qrToken}
                  </p>
                </div>
              </div>

              {/* ISSUE WORKFLOW */}
              {(lookupResult.copy.status === 'available' ||
                lookupResult.copy.status === 'reserved') && (
                <form onSubmit={handleConfirmIssue} className="p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#0F1F3D]">
                      Issue Physical Copy to Student
                    </h3>
                    <span className="text-xs text-[#5B677D]">
                      Standard loan: {lookupResult.policy.borrowingDurationDays} days · Max{' '}
                      {lookupResult.policy.maxBooksPerStudent} books
                    </span>
                  </div>

                  {lookupResult.copy.status === 'reserved' && lookupResult.activeReservation && (
                    <div className="p-3.5 rounded-lg bg-[#B45309]/8 border border-[#B45309]/25 text-xs text-[#0F1F3D]">
                      Reserved copy held for{' '}
                      <strong>
                        {lookupResult.activeReservation.studentName} (
                        {lookupResult.activeReservation.studentUsn || 'Student'})
                      </strong>
                      . Expires {formatDate(lookupResult.activeReservation.expiresAt)}.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                        Filter Student by USN or Name
                      </label>
                      <input
                        type="text"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                        placeholder="Search USN (e.g. 1RV22CS014)..."
                        className="w-full h-9 px-3 text-sm bg-[#F7F6F2] border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                        Due Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={dueDateStr}
                        onChange={(e) => setDueDateStr(e.target.value)}
                        className="w-full h-9 px-3 text-sm font-mono-tabular border border-[#0F1F3D]/15 rounded-lg focus:outline-none focus:border-[#C2592B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                      Select Student *
                    </label>
                    <select
                      required
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg bg-white focus:outline-none focus:border-[#C2592B]"
                    >
                      <option value="">Choose registered student...</option>
                      {filteredStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.usn || 'NO-USN'} — {s.fullName} ({s.activeBorrowings}/
                          {lookupResult.policy.maxBooksPerStudent} active loans)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                      Circulation Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={txNotes}
                      onChange={(e) => setTxNotes(e.target.value)}
                      placeholder="Condition verified at desk..."
                      className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg"
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={processing || !selectedStudentId}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-60"
                    >
                      <span>{processing ? 'Issuing Copy...' : 'Confirm Book Issue'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* RETURN WORKFLOW */}
              {lookupResult.copy.status === 'issued' && lookupResult.activeBorrowing && (
                <div className="p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#0F1F3D]">
                      Return Active Borrowing
                    </h3>
                    <StatusText
                      status={lookupResult.activeBorrowing.isOverdue ? 'overdue' : 'active'}
                      label={
                        lookupResult.activeBorrowing.isOverdue
                          ? `Overdue (${lookupResult.activeBorrowing.overdueDays}d)`
                          : 'On Schedule'
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-[#F7F6F2] p-4 rounded-lg text-xs">
                    <div>
                      <span className="text-[#5B677D]">Borrower</span>
                      <p className="font-semibold text-[#0F1F3D] mt-0.5">
                        {lookupResult.activeBorrowing.studentName}
                      </p>
                      <p className="font-mono-tabular text-[#5B677D]">
                        {lookupResult.activeBorrowing.studentUsn || 'No USN'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#5B677D]">Issued Date</span>
                      <p className="font-mono-tabular font-semibold text-[#0F1F3D] mt-0.5">
                        {formatDate(lookupResult.activeBorrowing.issueDate)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#5B677D]">Due Date</span>
                      <p className="font-mono-tabular font-semibold text-[#0F1F3D] mt-0.5">
                        {formatDate(lookupResult.activeBorrowing.dueDate)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#5B677D]">Applicable Fine</span>
                      <p
                        className={`font-mono-tabular text-sm font-bold mt-0.5 ${
                          lookupResult.activeBorrowing.fineAmount > 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {formatCurrency(lookupResult.activeBorrowing.fineAmount)}
                      </p>
                      <p className="text-[11px] text-[#5B677D]">
                        {lookupResult.activeBorrowing.overdueDays} overdue day(s) @{' '}
                        {formatCurrency(lookupResult.policy.dailyFineRate)}/day
                      </p>
                    </div>
                  </div>

                  {lookupResult.activeReservation && (
                    <div className="p-3.5 rounded-lg bg-[#B45309]/8 border border-[#B45309]/25 text-xs text-[#0F1F3D]">
                      Pending reservation in queue by{' '}
                      <strong>{lookupResult.activeReservation.studentName}</strong>. Confirming
                      return will automatically hold this copy for them.
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#0F1F3D] mb-1">
                      Return Inspection Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={txNotes}
                      onChange={(e) => setTxNotes(e.target.value)}
                      placeholder="Pages and binding verified..."
                      className="w-full h-9 px-3 text-sm border border-[#0F1F3D]/15 rounded-lg"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleConfirmReturn}
                      disabled={processing}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] disabled:opacity-60"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{processing ? 'Processing Return...' : 'Confirm Book Return'}</span>
                    </button>
                  </div>
                </div>
              )}

              {(lookupResult.copy.status === 'lost' ||
                lookupResult.copy.status === 'damaged') && (
                <div className="p-6 text-sm text-[#B91C1C]">
                  This copy is marked <strong>{lookupResult.copy.status}</strong> and cannot be
                  circulated until restored in Physical Copies inventory.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
