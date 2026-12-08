import { Card } from './Card';

export function StatCard({ label, value, icon: Icon, accent = 'blue', subtext }) {
  const accents = {
    blue: 'bg-[#EFF6FF] text-[#2563EB]',
    navy: 'bg-[#102A56]/10 text-[#102A56]',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
  };

  return (
    <Card hoverable className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[#102A56]">{value}</p>
          {subtext && <p className="mt-1 text-[11px] text-slate-500">{subtext}</p>}
        </div>
        {Icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              accents[accent] || accents.blue
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={1.85} />
          </div>
        )}
      </div>
    </Card>
  );
}
