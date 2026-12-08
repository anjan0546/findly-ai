import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Image as ImageIcon,
  MapPin,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Modal } from '../common/Modal';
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

function ComparisonColumn({ item, label, badgeVariant, scanning = false }) {
  const [zoomed, setZoomed] = useState(false);
  const imageSrc = getImageSrc(item?.image?.url);

  return (
    <div className="space-y-3 rounded-2xl border border-blue-100 bg-[#F7FAFF] p-4">
      <div className="flex items-center justify-between">
        <Badge variant={badgeVariant}>{label}</Badge>
        <span className="text-xs text-slate-500">{item?.category || 'Other'}</span>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-blue-100 bg-white">
        {imageSrc ? (
          <>
            <img
              src={imageSrc}
              alt={item?.title || label}
              onClick={() => setZoomed((z) => !z)}
              className={`h-full w-full cursor-zoom-in object-contain transition-transform duration-300 ${
                zoomed ? 'scale-150 cursor-zoom-out' : ''
              }`}
            />
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-label={zoomed ? 'Zoom out image' : 'Zoom in image'}
              className="absolute bottom-2 right-2 rounded-lg bg-[#102A56]/75 p-1.5 text-white backdrop-blur-sm hover:bg-[#102A56]"
            >
              {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
            </button>
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-slate-300">
            <ImageIcon className="h-7 w-7" strokeWidth={1.5} />
            <span className="mt-1 text-xs">No photograph uploaded</span>
          </div>
        )}
        {scanning && (
          <div
            aria-hidden="true"
            className="animate-scan-line pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#2563EB] to-transparent"
          />
        )}
      </div>

      <div>
        <h3 className="text-sm font-bold text-[#102A56]">{item?.title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{item?.description}</p>
      </div>

      <div className="space-y-1.5 border-t border-blue-100 pt-2.5 text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={1.75} />
          <span className="font-medium text-[#102A56]">{item?.location?.zone}</span>
          {item?.location?.details && <span>({item.location.details})</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={1.75} />
          <span>{item?.date ? new Date(item.date).toLocaleDateString() : '—'}</span>
        </div>
      </div>

      {item?.aiAnalysis?.tags?.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1">
          {item.aiAnalysis.tags.map((tag) => (
            <Badge key={tag} variant="blue">
              #{tag}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export function MatchDetails({
  match,
  onClose,
  onDismiss,
  dismissing,
  canClaim = false,
  onClaim,
  claiming = false,
}) {
  if (!match) return null;

  const consistency =
    CONSISTENCY_META[match.visualConsistency] || CONSISTENCY_META.uncertain;

  const attributeRows = [
    {
      label: 'Category',
      lost: match.lostItem?.category || '—',
      found: match.foundItem?.category || '—',
    },
    {
      label: 'Detected Brand',
      lost: match.lostItem?.aiAnalysis?.brand || '—',
      found: match.foundItem?.aiAnalysis?.brand || '—',
    },
    {
      label: 'Campus Zone',
      lost: match.lostItem?.location?.zone || '—',
      found: match.foundItem?.location?.zone || '—',
    },
  ];

  return (
    <Modal
      open={Boolean(match)}
      onClose={onClose}
      maxWidth="max-w-4xl"
      title="Side-by-Side AI Match Comparison"
      subtitle="Similarity score is a heuristic signal, not ownership probability."
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="blue" className="px-2.5 py-1 text-xs font-bold">
            <AnimatedScore value={match.similarityScore} /> Similarity Score
          </Badge>
          <Badge variant={consistency.variant}>{consistency.label}</Badge>
          <Badge variant="neutral">
            {match.matchingStatus === 'potential'
              ? 'Potential Match'
              : match.matchingStatus === 'confirmed_by_users'
                ? 'Verified'
                : 'Dismissed'}
          </Badge>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <ComparisonColumn
            item={match.lostItem}
            label="Lost Item"
            badgeVariant="error"
            scanning={match.visualConsistency === 'consistent'}
          />
          <ComparisonColumn
            item={match.foundItem}
            label="Found Item"
            badgeVariant="success"
            scanning={match.visualConsistency === 'consistent'}
          />
        </div>

        {/* Attribute Comparison Rows */}
        <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white">
          <div className="grid grid-cols-3 border-b border-blue-50 bg-[#F7FAFF] px-4 py-2 text-[11px] font-semibold text-slate-500">
            <span>Attribute</span>
            <span>Lost Report</span>
            <span>Found Report</span>
          </div>
          {attributeRows.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-3 border-b border-blue-50/60 px-4 py-2.5 text-xs last:border-b-0"
            >
              <span className="font-medium text-slate-500">{row.label}</span>
              <span className="font-semibold text-[#102A56]">{row.lost}</span>
              <span className="font-semibold text-[#102A56]">{row.found}</span>
            </div>
          ))}
        </div>

        <div className="space-y-4 rounded-2xl border border-blue-100 bg-white p-4">
          <div>
            <h4 className="text-xs font-semibold text-slate-500">AI Match Explanation</h4>
            <p className="mt-1 text-sm text-[#102A56]">{match.matchReason}</p>
          </div>

          <div className="grid gap-4 border-t border-blue-50 pt-3 sm:grid-cols-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                Matching Features
              </h4>
              {match.matchingFeatures?.length ? (
                <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-[#102A56]">
                  {match.matchingFeatures.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-slate-500">None listed</p>
              )}
            </div>

            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                <AlertCircle className="h-4 w-4" strokeWidth={1.75} />
                Observed Differences
              </h4>
              {match.differences?.length ? (
                <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-[#102A56]">
                  {match.differences.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-slate-500">No major differences noted</p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2.5 border-t border-blue-50 pt-4">
          {canClaim && match.matchingStatus === 'potential' && (
            <Button onClick={() => onClaim(match.id)} disabled={claiming}>
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
              {claiming ? 'Starting Claim...' : 'Claim This Item'}
            </Button>
          )}
          {match.matchingStatus !== 'dismissed' && (
            <Button
              variant="secondary"
              onClick={() => onDismiss(match.id)}
              disabled={dismissing}
            >
              Dismiss Match
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
