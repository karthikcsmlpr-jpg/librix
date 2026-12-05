import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer } from 'lucide-react';

interface QrLabelCardProps {
  qrToken: string;
  accessionNumber: string;
  bookTitle: string;
  bookAuthor?: string;
  shelfLocation?: string | null;
  compact?: boolean;
}

export const QrLabelCard: React.FC<QrLabelCardProps> = ({
  qrToken,
  accessionNumber,
  bookTitle,
  bookAuthor,
  shelfLocation,
  compact = false,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrToken, {
      width: compact ? 140 : 200,
      margin: 1,
      color: {
        dark: '#0F1F3D',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation error:', err);
      });
    return () => {
      active = false;
    };
  }, [qrToken, compact]);

  return (
    <div className="bg-white border border-[#0F1F3D]/15 rounded-lg p-4 flex items-center gap-4 print-break-inside-avoid">
      <div className="shrink-0 bg-white border border-[#0F1F3D]/10 rounded p-1.5">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR code for ${accessionNumber}`}
            className={compact ? 'w-20 h-20' : 'w-28 h-28'}
          />
        ) : (
          <div
            className={`${compact ? 'w-20 h-20' : 'w-28 h-28'} bg-[#F7F6F2] animate-pulse rounded`}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tabular text-xs font-semibold text-[#C2592B]">
            LIBRIX ASSET
          </span>
          {shelfLocation && (
            <span className="font-mono-tabular text-[11px] text-[#5B677D] truncate">
              {shelfLocation}
            </span>
          )}
        </div>
        <p className="text-sm font-semibold text-[#0F1F3D] mt-1 line-clamp-2">
          {bookTitle}
        </p>
        {bookAuthor && (
          <p className="text-xs text-[#5B677D] truncate mt-0.5">{bookAuthor}</p>
        )}
        <div className="mt-2 pt-2 border-t border-[#0F1F3D]/10 flex flex-col gap-0.5">
          <span className="font-mono-tabular text-xs font-semibold text-[#0F1F3D]">
            {accessionNumber}
          </span>
          <span className="font-mono-tabular text-[10px] text-[#5B677D] truncate">
            {qrToken}
          </span>
        </div>
      </div>
    </div>
  );
};

export const PrintQrButton: React.FC<{ label?: string }> = ({
  label = 'Print Labels',
}) => (
  <button
    type="button"
    onClick={() => window.print()}
    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#0F1F3D] text-white rounded-lg hover:bg-[#1A2F57] transition-colors whitespace-nowrap shrink-0 no-print"
  >
    <Printer className="w-3.5 h-3.5" />
    <span>{label}</span>
  </button>
);
