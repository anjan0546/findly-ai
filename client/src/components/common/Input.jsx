import { useId } from 'react';

export function Input({
  label,
  hint,
  error,
  leftIcon: LeftIcon,
  rightElement,
  className = '',
  id: providedId,
  ...props
}) {
  const generatedId = useId();
  const inputId = providedId || generatedId;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-[#102A56]">
          {label}
        </label>
      )}
      <div className="relative">
        {LeftIcon && (
          <LeftIcon
            aria-hidden="true"
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
        )}
        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          className={`w-full rounded-xl border bg-white py-2.5 text-sm text-[#102A56] placeholder:text-slate-400 transition-colors duration-150 focus:outline-none focus:ring-2 ${
            LeftIcon ? 'pl-9' : 'px-3.5'
          } ${rightElement ? 'pr-10' : 'pr-3.5'} ${
            error
              ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
              : 'border-blue-100 hover:border-blue-200 focus:border-[#2563EB] focus:ring-[#2563EB]/20'
          } ${className}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">{rightElement}</div>
        )}
      </div>
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
