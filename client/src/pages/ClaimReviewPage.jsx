import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, QrCode, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { getClaimForReview, listClaims, reviewClaim } from '../api/claimApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { VerificationTimeline } from '../components/common/VerificationTimeline';
import { EmptyState } from '../components/common/EmptyState';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const STATUS_META = {
  pending_answers: { label: 'Verification Pending', variant: 'blue' },
  needs_review: { label: 'Awaiting Human Review', variant: 'warning' },
  ready_for_review: { label: 'Awaiting Human Review', variant: 'blue' },
  approved: { label: 'Approved', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'error' },
  completed: { label: 'Completed', variant: 'success' },
};

function buildClaimTimeline(status) {
  if (status === 'pending_answers') {
    return [
      { label: 'Potential Match', state: 'completed' },
      { label: 'Verification', state: 'current' },
      { label: 'Human Review', state: 'upcoming' },
      { label: 'Approved', state: 'upcoming' },
    ];
  }
  if (status === 'needs_review' || status === 'ready_for_review') {
    return [
      { label: 'Potential Match', state: 'completed' },
      { label: 'Verification', state: 'completed' },
      { label: 'Human Review', state: 'current' },
      { label: 'Approved', state: 'upcoming' },
    ];
  }
  if (status === 'approved' || status === 'completed') {
    return [
      { label: 'Potential Match', state: 'completed' },
      { label: 'Verification', state: 'completed' },
      { label: 'Human Review', state: 'completed' },
      { label: 'Approved', state: 'completed' },
    ];
  }
  return [
    { label: 'Potential Match', state: 'completed' },
    { label: 'Verification', state: 'completed' },
    { label: 'Human Review', state: 'completed' },
    { label: 'Rejected', state: 'rejected' },
  ];
}

export function ClaimReviewPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [claimsList, setClaimsList] = useState([]);
  const [reviewData, setReviewData] = useState(null);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (id) {
        const data = await getClaimForReview(id);
        setReviewData(data);
      } else {
        const list = await listClaims();
        setClaimsList(list);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load claim review');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDecision = async (decision) => {
    setSubmitting(true);
    setError('');
    try {
      const updated = await reviewClaim(id, { decision, reason });
      setReviewData(updated);
      showToast({
        type: decision === 'approved' ? 'success' : 'info',
        title: `Claim ${decision}`,
        message: 'Human review decision recorded.',
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to submit review decision');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading claims..." />;
  }

  if (!id) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A56]">
            Ownership Claims &amp; Reviews
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track submitted ownership claims or review incoming claims for items you found.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {claimsList.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No ownership claims yet"
            description="When you claim a potential match or someone claims an item you found, its verification timeline will appear here."
            action={
              <Link to="/matches">
                <Button size="sm" variant="secondary">
                  Explore Matches
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {claimsList.map((c) => {
              const isClaimant = String(c.claimantId) === String(user?.id);
              const targetUrl = isClaimant ? `/claims/${c.id}` : `/claims/${c.id}/review`;
              const statusInfo = STATUS_META[c.status] || {
                label: c.status.replace(/_/g, ' '),
                variant: 'neutral',
              };

              return (
                <Card key={c.id} hoverable className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-base font-bold text-[#102A56]">
                        {c.foundItem?.title || 'Found Item'}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                        <span className="text-xs text-slate-500">
                          {isClaimant ? 'Your Claim' : 'Review Requested'}
                        </span>
                      </div>
                    </div>
                    <Link to={targetUrl}>
                      <Button size="sm" variant={isClaimant ? 'secondary' : 'primary'}>
                        {isClaimant ? 'View My Claim' : 'Review Claim'}
                      </Button>
                    </Link>
                  </div>

                  <div className="border-t border-blue-50 pt-3">
                    <VerificationTimeline steps={buildClaimTimeline(c.status)} />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const reviewStatus = STATUS_META[reviewData?.status] || {
    label: reviewData?.status?.replace(/_/g, ' '),
    variant: 'neutral',
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to="/claims"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
        Back to Claims
      </Link>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {reviewData && (
        <Card className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-50 pb-5">
            <div>
              <h1 className="text-xl font-bold text-[#102A56]">Human Ownership Review</h1>
              <p className="mt-1 text-sm text-slate-500">
                Found Item:{' '}
                <span className="font-semibold text-[#102A56]">{reviewData.foundItem?.title}</span>{' '}
                • Claimant:{' '}
                <span className="font-semibold text-[#102A56]">{reviewData.claimant?.name}</span>
              </p>
            </div>
            <Badge variant={reviewStatus.variant}>{reviewStatus.label}</Badge>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-[#F7FAFF] p-4">
            <VerificationTimeline steps={buildClaimTimeline(reviewData.status)} />
          </div>

          <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB]">
              <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
              Confidential Finder Private Evidence (Authorized View)
            </div>
            {reviewData.privateEvidence?.length ? (
              <ul className="mt-3 space-y-2 text-xs">
                {reviewData.privateEvidence.map((ev) => (
                  <li
                    key={ev.evidenceId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-white px-3.5 py-2.5"
                  >
                    <span className="font-semibold text-[#102A56]">{ev.label}</span>
                    <span className="font-mono font-medium text-[#2563EB]">
                      {ev.expectedValue}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500">No private evidence was provided.</p>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-500">Submitted Claimant Answers</h2>
            {reviewData.submittedAnswers?.length ? (
              <div className="space-y-2.5">
                {reviewData.questions?.map((q) => {
                  const ans = reviewData.submittedAnswers.find(
                    (a) => a.questionId === q.questionId
                  );
                  return (
                    <div
                      key={q.questionId}
                      className="rounded-2xl border border-blue-100 bg-[#F7FAFF] p-3.5 text-sm"
                    >
                      <p className="text-xs font-medium text-slate-500">{q.prompt}</p>
                      <p className="mt-1 font-semibold text-[#102A56]">{ans?.answer || '—'}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Claimant has not submitted answers yet.</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-blue-100 bg-white p-4">
              <p className="text-xs font-bold text-[#102A56]">Deterministic Verification</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {reviewData.deterministicResult?.verificationSummary || 'Pending answers'}
              </p>
            </div>
            <div className="rounded-2xl border border-blue-100 bg-white p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#102A56]">
                <ShieldAlert className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
                Gemini Advisory Note (Non-Binding)
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {reviewData.aiAdvisoryResult?.summary || 'Unavailable'}
              </p>
            </div>
          </div>

          {reviewData.status === 'approved' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="text-xs font-medium text-emerald-700">
                Claim approved. Proceed to physical handover using the Finder QR Scanner.
              </p>
              <Link to={`/recovery/claim/${reviewData.id}/scan`}>
                <Button size="sm">
                  <QrCode className="h-4 w-4" />
                  Open Finder QR Scanner
                </Button>
              </Link>
            </div>
          )}

          {['needs_review', 'ready_for_review', 'pending_answers'].includes(reviewData.status) && (
            <div className="space-y-3 border-t border-blue-50 pt-5">
              <label
                htmlFor="reviewer-notes"
                className="block text-xs font-semibold text-slate-500"
              >
                Reviewer Notes
              </label>
              <textarea
                id="reviewer-notes"
                rows={2}
                placeholder="Explain why you are approving or rejecting this claim..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 text-sm text-[#102A56] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => handleDecision('approved')} disabled={submitting}>
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  Approve Ownership
                </Button>
                <Button
                  variant="danger"
                  onClick={() => handleDecision('rejected')}
                  disabled={submitting}
                >
                  <XCircle className="h-4 w-4" strokeWidth={1.75} />
                  Reject Claim
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
