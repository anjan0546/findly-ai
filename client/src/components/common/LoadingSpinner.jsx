import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...', size = 'md' }) {
  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-7 w-7',
  };

  return (
    <div className="flex items-center justify-center gap-2.5 py-10 text-sm text-slate-500">
      <Loader2
        className={`${sizes[size] || sizes.md} animate-spin text-[#2563EB]`}
        strokeWidth={1.75}
      />
      <span>{label}</span>
    </div>
  );
}
