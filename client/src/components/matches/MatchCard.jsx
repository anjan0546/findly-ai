import { Calendar, Eye, Image as ImageIcon, MapPin, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { AnimatedScore } from '../common/AnimatedScore';

function getImageSrc(url) {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '';
  const origin = apiBase.replace(/\/api(\/v1)?\/?$/, '');
  return `${origin}${url}`;
}

const CONSISTENCY_META = {
  consistent: { label: 'Visually consistent', variant: 'success' },
  uncertain: { label: 'Uncertain evidence', variant: 'warning' },
  contradictory: { label: 'Contradictory evidence', variant: 'error' },
};

function ItemMiniPanel({ item, label, badgeVariant }) {
  const imageSrc = getImageSrc(item?.image?.url);
  return (
    <div className="rounded-2xl border border-blue-100 bg-[#F7FAFF] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <Badge variant={badgeVariant}>{label}</Badge>
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <Calendar className="h-3 w-3" strokeWidth={1.75} />
          {item?.date ? new Date(item.date).toLocaleDateString() : '—'}
        </span>
      </div>

      <div className="mt-3 flex gap-3">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-blue-100 bg-white">
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={item?.title || label}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-300">
              <ImageIcon className="h-5 w-5" strokeWidth={1.5} />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#102A56]">
            {item?.title || 'Unknown Item'}
          </p>
          <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item?.description}</p>
          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
            <MapPin className="h-3 w-3 text-[#2563EB]" strokeWidth={1.75} />
            {item?.location?.zone || '—'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function MatchCard({
  match,
  onViewDetails,
  onDismiss,
  dismissing,
  canClaim = false,
  onClaim,
  claiming = false,
}) {
  const consistency =
    CONSISTENCY_META[match.visualConsistency] || CONSISTENCY_META.uncertain;

  const scoreVariant =
    match.similarityScore >= 75
      ? 'success'
      : match.similarityScore >= 55
        ? 'blue'
        : 'warning';

  const statusLabel =
    match.matchingStatus === 'potential'
      ? 'Potential Match'
      : match.matchingStatus === 'confirmed_by_users'
        ? 'Verified'
        : 'Dismissed';

  return (
    <Card
      hoverable
      onClick={() => onViewDetails(match)}
      className="cursor-pointer space-y-4 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={scoreVariant} className="px-2.5 py-1 text-xs font-bold">
            <AnimatedScore value={match.similarityScore} /> Similarity Score
          </Badge>
          <Badge variant={consistency.variant}>{consistency.label}</Badge>
          <Badge variant="neutral">{statusLabel}</Badge>
        </div>
        <span className="text-[11px] text-slate-400">
          Heuristic similarity — not ownership probability
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <ItemMiniPanel item={match.lostItem} label="Lost Report" badgeVariant="error" />
        <ItemMiniPanel item={match.foundItem} label="Found Report" badgeVariant="success" />
      </div>

      <div className="rounded-2xl border border-blue-100 bg-[#EFF6FF]/40 p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
          <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
          AI Match Explanation
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#102A56]">{match.matchReason}</p>

        {match.matchingFeatures?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {match.matchingFeatures.slice(0, 4).map((feat, i) => (
              <Badge key={i} variant="success">
                + {feat}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-50 pt-3.5">
        <div className="flex flex-wrap gap-4 text-xs text-slate-500">
          <span>
            Attributes:{' '}
            <strong className="text-[#102A56]">
              {match.scoreBreakdown?.attributeScore ?? 0}/100
            </strong>
          </span>
          <span>
            Location &amp; Time:{' '}
            <strong className="text-[#102A56]">
              {match.scoreBreakdown?.locationTimeScore ?? 0}/100
            </strong>
          </span>
          <span>
            AI Visual:{' '}
            <strong className="text-[#102A56]">
              {match.scoreBreakdown?.aiComparisonScore !== null &&
              match.scoreBreakdown?.aiComparisonScore !== undefined
                ? `${match.scoreBreakdown.aiComparisonScore}/100`
                : 'N/A'}
            </strong>
          </span>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          {canClaim && match.matchingStatus === 'potential' && (
            <Button size="sm" onClick={() => onClaim(match.id)} disabled={claiming}>
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
              {claiming ? 'Starting Claim...' : 'Claim This Item'}
            </Button>
          )}
          {match.matchingStatus !== 'dismissed' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onDismiss(match.id)}
              disabled={dismissing}
            >
              <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
              Dismiss
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => onViewDetails(match)}>
            <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
            Compare
          </Button>
        </div>
      </div>
    </Card>
  );
}
