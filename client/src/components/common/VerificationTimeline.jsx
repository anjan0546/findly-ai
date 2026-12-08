import { Check, Clock, X } from 'lucide-react';

export function VerificationTimeline({ steps = [] }) {
  return (
    <ol className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-2">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const stateStyles = {
          completed: 'border-[#2563EB] bg-[#2563EB] text-white',
          current: 'border-[#3B82F6] bg-[#EFF6FF] text-[#2563EB]',
          rejected: 'border-red-600 bg-red-600 text-white',
          upcoming: 'border-slate-200 bg-slate-50 text-slate-400',
        };

        return (
          <li key={step.label} className="flex flex-1 items-center gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                  stateStyles[step.state] || stateStyles.upcoming
                }`}
              >
                {step.state === 'completed' ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                ) : step.state === 'rejected' ? (
                  <X className="h-3.5 w-3.5" strokeWidth={2.25} />
                ) : step.state === 'current' ? (
                  <Clock className="h-3.5 w-3.5" strokeWidth={2} />
                ) : (
                  idx + 1
                )}
              </span>
              <div>
                <p
                  className={`text-xs font-semibold ${
                    step.state === 'upcoming' ? 'text-slate-400' : 'text-[#102A56]'
                  }`}
                >
                  {step.label}
                </p>
                {step.detail && (
                  <p className="text-[11px] text-slate-500">{step.detail}</p>
                )}
              </div>
            </div>
            {!isLast && (
              <div
                aria-hidden="true"
                className={`hidden h-0.5 flex-1 rounded-full sm:block ${
                  step.state === 'completed' ? 'bg-[#3B82F6]/60' : 'bg-slate-200'
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
