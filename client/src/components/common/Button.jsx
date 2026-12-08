export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  className = '',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50';

  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-5 py-3 text-sm font-semibold',
  };

  const variants = {
    primary:
      'bg-gradient-to-r from-[#2563EB] to-[#3B82F6] text-white shadow-sm hover:from-[#1D4ED8] hover:to-[#2563EB] hover:shadow',
    dark: 'bg-[#102A56] text-white shadow-sm hover:bg-[#173B7A]',
    secondary:
      'border border-blue-200/80 bg-white text-[#102A56] shadow-sm hover:border-blue-300 hover:bg-[#EFF6FF]/60',
    ghost: 'text-slate-600 hover:bg-[#EFF6FF] hover:text-[#2563EB]',
    danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${sizes[size] || sizes.md} ${variants[variant] || variants.primary} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
