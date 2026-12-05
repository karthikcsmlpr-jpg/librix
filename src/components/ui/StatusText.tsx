import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  BookmarkCheck,
  XCircle,
  Ban,
} from 'lucide-react';

interface StatusTextProps {
  status: string;
  label?: string;
}

export const StatusText: React.FC<StatusTextProps> = ({ status, label }) => {
  const normalized = status.toLowerCase();
  const display =
    label || normalized.charAt(0).toUpperCase() + normalized.slice(1);

  if (['available', 'active', 'paid', 'fulfilled'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{display}</span>
      </span>
    );
  }

  if (['reserved', 'pending', 'approved', 'waived'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] whitespace-nowrap">
        {normalized === 'reserved' || normalized === 'approved' ? (
          <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Clock className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{display}</span>
      </span>
    );
  }

  if (['issued', 'returned'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F1F3D] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0 text-[#5B677D]" />
        <span>{display}</span>
      </span>
    );
  }

  if (['overdue', 'unpaid', 'lost', 'damaged', 'suspended'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C] whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{display}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B677D] whitespace-nowrap">
      {normalized === 'cancelled' || normalized === 'rejected' ? (
        <XCircle className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <Ban className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{display}</span>
    </span>
  );
};
