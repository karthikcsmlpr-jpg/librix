import React, { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiRequest, exportRowsToCsv } from '../../lib/api.ts';
import { useToast } from '../../components/ui/Toast.tsx';

const REPORT_TYPES = [
  { id: 'total-books', label: 'Total Books Catalog' },
  { id: 'available-copies', label: 'Available Copies' },
  { id: 'issued-books', label: 'Currently Issued Books' },
  { id: 'overdue-books', label: 'Overdue Books' },
  { id: 'student-borrowings', label: 'Student Borrowings' },
  { id: 'fine-collection', label: 'Fine Collection Ledger' },
  { id: 'monthly-trends', label: 'Monthly Borrowing Trends' },
  { id: 'most-borrowed', label: 'Most Borrowed Books' },
];

export const ReportsPage: React.FC = () => {
  const { notify } = useToast();
  const [activeType, setActiveType] = useState('total-books');
  const [reportTitle, setReportTitle] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(
    async (type: string) => {
      try {
        setLoading(true);
        const data = await apiRequest<{ title: string; rows: Record<string, unknown>[] }>(
          `/api/reports/${type}`
        );
        setReportTitle(data.title);
        setRows(data.rows);
      } catch (err: unknown) {
        notify('Report load failed', 'error', err instanceof Error ? err.message : undefined);
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadReport(activeType);
  }, [activeType, loadReport]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  const formatHeader = (key: string) =>
    key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());

  const formatCell = (val: unknown) => {
    if (val === null || val === undefined) return '—';
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
      return new Date(val).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    return String(val);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F1F3D] tracking-tight">
            Analytics &amp; Printable Reports
          </h1>
          <p className="text-sm text-[#5B677D] mt-0.5">
            Generate real-time PostgreSQL reports for audits, exports, and institutional reviews.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => exportRowsToCsv(`librix-${activeType}.csv`, rows)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl p-3 flex flex-wrap gap-1.5 no-print">
        {REPORT_TYPES.map((rep) => (
          <button
            key={rep.id}
            type="button"
            onClick={() => setActiveType(rep.id)}
            className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeType === rep.id
                ? 'bg-[#0F1F3D] text-white'
                : 'text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]'
            }`}
          >
            {rep.label}
          </button>
        ))}
      </div>

      {/* Report Output */}
      <div className="bg-white border border-[#0F1F3D]/10 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#0F1F3D]/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F1F3D]">{reportTitle}</h2>
            <p className="text-xs text-[#5B677D] font-mono-tabular mt-0.5">
              Generated {new Date().toLocaleDateString('en-IN')} · {rows.length} record
              {rows.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 bg-[#F7F6F2] rounded animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5B677D]">
            No records available for this report.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F6F2] text-xs text-[#5B677D] border-b border-[#0F1F3D]/10">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="py-2.5 px-4 font-medium whitespace-nowrap">
                      {formatHeader(col)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1F3D]/8">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F7F6F2]/60">
                    {columns.map((col) => (
                      <td
                        key={col}
                        className="py-2.5 px-4 text-xs text-[#0F1F3D] font-mono-tabular whitespace-nowrap"
                      >
                        {formatCell(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
