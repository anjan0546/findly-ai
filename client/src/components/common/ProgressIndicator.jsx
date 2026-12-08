import { Check } from 'lucide-react';

export function ProgressIndicator({ steps = [], currentStep = 0, onStepClick }) {
  return (
    <nav aria-label="Progress" className="w-full space-y-3">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFF6FF]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#60A5FA] transition-all duration-300"
          style={{ width: `${((currentStep + 1) / Math.max(1, steps.length)) * 100}%` }}
        />
      </div>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map((step, index) => {
          const isCompleted = index < currentStep;
          const isCurrent = index === currentStep;
          const clickable = typeof onStepClick === 'function' && index <= currentStep;

          return (
            <li key={step.id || step.label}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStepClick(index)}
                className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all duration-150 ${
                  isCurrent
                    ? 'border-[#2563EB] bg-[#EFF6FF]/70 shadow-sm'
                    : isCompleted
                      ? 'border-blue-200 bg-white hover:border-blue-300'
                      : 'border-slate-200/80 bg-white/60 opacity-65'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    isCurrent
                      ? 'bg-[#2563EB] text-white'
                      : isCompleted
                        ? 'bg-[#60A5FA] text-white'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isCompleted ? <Check className="h-3 w-3" strokeWidth={2.5} /> : index + 1}
                </span>
                <span className="min-w-0 truncate text-xs font-medium text-[#102A56]">
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
