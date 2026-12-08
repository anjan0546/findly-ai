import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Lock, MapPin, Sparkles, User as UserIcon } from 'lucide-react';
import { getItemById, retryItemAnalysis, updateItem } from '../api/itemApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { AiTagPreview } from '../components/items/AiTagPreview';

function getImageSrc(url) {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '';
  const origin = apiBase.replace(/\/api(\/v1)?\/?$/, '');
  return `${origin}${url}`;
}

export function ItemDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);

  useEffect(() => {
    setLoading(true);
    getItemById(id)
      .then((data) => setItem(data))
      .catch((err) => setError(err.response?.data?.error?.message || 'Failed to load item'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleToggleStatus = async () => {
    if (!item) return;
    setUpdating(true);
    try {
      const nextStatus = item.status === 'closed' ? 'open' : 'closed';
      const updated = await updateItem(item.id, { status: nextStatus });
      setItem(updated);
      showToast({
        type: 'success',
        title: `Report ${nextStatus}`,
        message: `Item status updated to ${nextStatus}.`,
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to update status');
    } finally {
      setUpdating(false);
    }
  };

  const handleRetryAnalysis = async () => {
    if (!item) return;
    setRetryingAi(true);
    setError('');
    try {
      const updated = await retryItemAnalysis(item.id);
      setItem((prev) => ({
        ...updated,
        privateEvidence: prev?.privateEvidence,
      }));
      showToast({
        type: updated.analysisStatus === 'completed' ? 'success' : 'info',
        title: 'AI Analysis Updated',
        message: `Analysis status: ${updated.analysisStatus}`,
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to retry AI analysis');
    } finally {
      setRetryingAi(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading item details..." />;
  }

  if (error || !item) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <Card className="border-red-200 bg-red-50 text-red-700">
          <p className="text-sm font-medium">{error || 'Item not found'}</p>
          <Link to="/dashboard" className="mt-3 inline-block text-xs font-semibold underline">
            Return to Command Center
          </Link>
        </Card>
      </div>
    );
  }

  const reporterId = typeof item.reportedBy === 'object' ? item.reportedBy.id : item.reportedBy;
  const canEdit =
    String(reporterId) === String(user?.id) ||
    user?.role === 'staff' ||
    user?.role === 'admin';

  const imageSrc = getImageSrc(item.image?.url);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Command Center
      </Link>

      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-blue-50 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={item.type === 'lost' ? 'error' : 'success'}>
                {item.type === 'lost' ? 'Lost' : 'Found'}
              </Badge>
              <Badge variant="neutral" className="capitalize">
                {item.status}
              </Badge>
              {item.isDemo && <Badge variant="blue">Demo</Badge>}
              <span className="text-xs text-slate-500">{item.category}</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#102A56]">
              {item.title}
            </h1>
          </div>

          {canEdit && ['open', 'closed'].includes(item.status) && (
            <div className="flex flex-wrap gap-2">
              {item.status === 'open' && (
                <Link to={`/matches?itemId=${item.id}`}>
                  <Button size="sm">
                    <Sparkles className="h-3.5 w-3.5" />
                    View Matches
                  </Button>
                </Link>
              )}
              <Button
                size="sm"
                variant="secondary"
                onClick={handleToggleStatus}
                disabled={updating}
              >
                {item.status === 'closed' ? 'Reopen Report' : 'Close Report'}
              </Button>
            </div>
          )}
        </div>

        {imageSrc && (
          <div className="overflow-hidden rounded-2xl border border-blue-100 bg-[#F7FAFF] p-2">
            <img
              src={imageSrc}
              alt={item.title}
              className="mx-auto max-h-96 w-full rounded-xl object-contain"
            />
          </div>
        )}

        <div>
          <h2 className="text-xs font-semibold text-slate-500">Description</h2>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#102A56]">
            {item.description}
          </p>
        </div>

        <div className="grid gap-4 rounded-2xl border border-blue-100 bg-[#F7FAFF] p-4 text-sm sm:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 text-[#2563EB]" />
            <div>
              <p className="text-[11px] font-medium text-slate-500">Campus Zone</p>
              <p className="text-xs font-semibold text-[#102A56]">{item.location?.zone}</p>
              {item.location?.details && (
                <p className="mt-0.5 text-xs text-slate-500">{item.location.details}</p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Calendar className="mt-0.5 h-4 w-4 text-[#2563EB]" />
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {item.type === 'lost' ? 'Date Lost' : 'Date Found'}
              </p>
              <p className="text-xs font-semibold text-[#102A56]">
                {new Date(item.date).toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <UserIcon className="mt-0.5 h-4 w-4 text-[#2563EB]" />
            <div>
              <p className="text-[11px] font-medium text-slate-500">Reported By</p>
              <p className="text-xs font-semibold text-[#102A56]">
                {typeof item.reportedBy === 'object' ? item.reportedBy.name : 'Campus member'}
              </p>
            </div>
          </div>
        </div>

        <AiTagPreview
          aiAnalysis={item.aiAnalysis}
          analysisStatus={item.analysisStatus}
          onRetry={canEdit ? handleRetryAnalysis : undefined}
          retrying={retryingAi}
        />

        {Array.isArray(item.privateEvidence) && item.privateEvidence.length > 0 && (
          <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB]">
              <Lock className="h-3.5 w-3.5" />
              Confidential Private Verification Evidence (Finder &amp; Staff Only)
            </div>
            <ul className="mt-3 space-y-2">
              {item.privateEvidence.map((ev) => (
                <li
                  key={ev.evidenceId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#102A56]">{ev.label}</span>
                    <Badge variant="neutral">{ev.type}</Badge>
                  </div>
                  <span className="font-mono font-medium text-[#2563EB]">{ev.expectedValue}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
