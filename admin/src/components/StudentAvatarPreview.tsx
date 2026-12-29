import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface StudentAvatarPreviewProps {
  src: string | null;
  alt: string;
  open: boolean;
  onClose: () => void;
}

export const StudentAvatarPreview: React.FC<StudentAvatarPreviewProps> = ({
  src,
  alt,
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !src) return null;

  return (
    <div
      className="fixed inset-0 z-[700] flex items-center justify-center bg-black/90 backdrop-blur-sm p-3 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Full-size student profile photo"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 z-[1] flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-slate-900/80 text-white shadow-lg transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-400"
        aria-label="Close photo preview"
      >
        <X className="h-5 w-5" />
      </button>
      <img
        src={src}
        alt={alt}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[92dvh] max-w-[94vw] select-none object-contain"
        draggable={false}
      />
    </div>
  );
};
