import { AlertTriangle, Clock, RefreshCw, Sparkles } from 'lucide-react';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

export function AiTagPreview({ aiAnalysis, analysisStatus, onRetry, retrying = false }) {
  if (analysisStatus === 'pending') {
    return (
      <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-4 text-sm text-[#2563EB]">
        <div className="flex items-center gap-2 font-medium">
          <Clock className="h-4 w-4 animate-pulse" strokeWidth={1.75} />
          Analyzing visible item attributes with Gemini...
        </div>
      </div>
    );
  }

  if (analysisStatus === 'failed') {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-semibold text-[#102A56]">
              <AlertTriangle className="h-4 w-4 text-amber-600" strokeWidth={1.75} />
              AI analysis unavailable
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Your item report was saved safely. You can retry extracting visible attributes.
            </p>
          </div>
          {onRetry && (
            <Button size="sm" variant="secondary" onClick={onRetry} disabled={retrying}>
              <RefreshCw
                className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              {retrying ? 'Retrying...' : 'Retry AI Analysis'}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const hasAnyField =
    aiAnalysis?.category ||
    aiAnalysis?.brand ||
    aiAnalysis?.extractedText ||
    aiAnalysis?.color?.length > 0 ||
    aiAnalysis?.distinctiveFeatures?.length > 0 ||
    aiAnalysis?.tags?.length > 0;

  if (!hasAnyField) return null;

  return (
    <div className="rounded-2xl border border-blue-100 bg-[#F7FAFF] p-4">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
        <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
        Gemini Visible Attribute Analysis
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-[11px] font-medium text-slate-500">Category</dt>
          <dd className="mt-0.5 text-xs font-semibold text-[#102A56]">
            {aiAnalysis.category || '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-slate-500">Brand</dt>
          <dd className="mt-0.5 text-xs font-semibold text-[#102A56]">
            {aiAnalysis.brand || '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-slate-500">Colors</dt>
          <dd className="mt-0.5 text-xs font-semibold text-[#102A56]">
            {aiAnalysis.color?.length ? aiAnalysis.color.join(', ') : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium text-slate-500">Visible text</dt>
          <dd className="mt-0.5 text-xs font-semibold text-[#102A56]">
            {aiAnalysis.extractedText || '—'}
          </dd>
        </div>
      </dl>

      {aiAnalysis.distinctiveFeatures?.length > 0 && (
        <div className="mt-3 border-t border-blue-100 pt-3">
          <p className="text-[11px] font-medium text-slate-500">Distinctive features</p>
          <ul className="mt-1 list-inside list-disc text-xs text-[#102A56]">
            {aiAnalysis.distinctiveFeatures.map((feature, idx) => (
              <li key={idx}>{feature}</li>
            ))}
          </ul>
        </div>
      )}

      {aiAnalysis.tags?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {aiAnalysis.tags.map((tag) => (
            <Badge key={tag} variant="blue">
              #{tag}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
