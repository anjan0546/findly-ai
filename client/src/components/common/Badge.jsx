const VARIANTS = {
  neutral: 'border-slate-200 bg-slate-50 text-slate-600',
  blue: 'border-blue-200 bg-[#EFF6FF] text-[#2563EB]',
  gold: 'border-blue-200 bg-[#EFF6FF] text-[#2563EB]',
  navy: 'border-[#102A56]/20 bg-[#102A56]/5 text-[#102A56]',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-700',
  error: 'border-red-200 bg-red-50 text-red-700',
};

export function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-medium ${
        VARIANTS[variant] || VARIANTS.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
