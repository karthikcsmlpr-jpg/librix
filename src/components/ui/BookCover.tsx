import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookCoverProps {
  title: string;
  author: string;
  categoryCode?: string | null;
  coverImage?: string | null;
  className?: string;
}

export const BookCover: React.FC<BookCoverProps> = ({
  title,
  author,
  categoryCode,
  coverImage,
  className = 'w-14 h-20',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (coverImage && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden rounded-md border border-[#0F1F3D]/12 bg-[#F7F6F2] shrink-0 ${className}`}
      >
        <img
          src={coverImage}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-md border border-[#0F1F3D]/15 bg-[#0F1F3D] text-white flex flex-col justify-between p-2 shrink-0 ${className}`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-mono-tabular text-[9px] text-[#F7F6F2]/70 truncate">
          {categoryCode || 'REF'}
        </span>
        <BookOpen className="w-3 h-3 text-[#C2592B] shrink-0" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold leading-tight line-clamp-2 text-white">
          {title}
        </p>
        <p className="text-[8px] text-[#F7F6F2]/65 truncate mt-0.5">{author}</p>
      </div>
    </div>
  );
};
