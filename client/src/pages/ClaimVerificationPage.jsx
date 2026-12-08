import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, QrCode, ShieldCheck, XCircle } from 'lucide-react';
import { getClaimById, submitClaimAnswers } from '../api/claimApi';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { VerificationTimeline } from '../components/common/VerificationTimeline';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { VerificationQuestions } from '../components/claims/VerificationQuestions';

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
      { label: 'Verification', detail: 'Answer questions', state: 'current' },
      { label: 'Human Review', state: 'upcoming' },
      { label: 'Approved', state: 'upcoming' },
    ];
  }
  if (status === 'needs_review' || status === 'ready_for_review') {
    return [
      { label: 'Potential Match', state: 'completed' },
      { label: 'Verification', state: 'completed' },
      { label: 'Human Review', detail: 'Finder / staff checking', state: 'current' },
      { label: 'Approved', state: 'upcoming' },
    ];
  }
  if (status === 'approved' || status === 'completed') {
    return [
      { label: 'Potential Match', state: 'completed' },
      { label: 'Verification', state: 'completed' },
      { label: 'Human Review', state: 'completed' },
      { label: 'Approved', detail: 'Ready for QR handover', state: 'completed' },
    ];
  }
  return [
    { label: 'Potential Match', state: 'completed' },
    { label: 'Verification', state: 'completed' },
    { label: 'Human Review', state: 'completed' },
    { label: 'Rejected', state: 'rejected' },
  ];
}

export function ClaimVerificationPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    getClaimById(id)
      .then((data) => setClaim(data))
      .catch((err) => setError(err.response?.data?.error?.message || 'Failed to load claim'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAnswerSubmit = async (answers) => {
    setSubmitting(true);
    setError('');
    try {
      const updated = await submitClaimAnswers(id, answers);
      setClaim(updated);
      showToast({
        type: 'success',
        title: 'Answers submitted',
        message: 'Your claim is now awaiting human review.',
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to submit answers');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading ownership verification..." />;
  }

  if (error && !claim) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card className="border-red-200 bg-red-50 text-sm text-red-700">{error}</Card>
      </div>
    );
  }

  const statusInfo = STATUS_META[claim?.status] || {
    label: claim?.status?.replace(/_/g, ' '),
    variant: 'neutral',
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to="/matches"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
        Back to Matches
      </Link>

      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-50 pb-5">
          <div>
            <h1 className="text-xl font-bold text-[#102A56]">Ownership Verification</h1>
            <p className="mt-1 text-sm text-slate-500">
              Item: <span className="font-semibold text-[#102A56]">{claim?.foundItem?.title}</span>
            </p>
          </div>
          <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-[#F7FAFF] p-4">
          <VerificationTimeline steps={buildClaimTimeline(claim?.status)} />
        </div>

        <p className="text-xs leading-relaxed text-slate-500">
          Answer the finder-provided questions below. All claims are reviewed by the finder or
          campus staff before ownership is approved—AI never independently approves ownership.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {claim?.status === 'pending_answers' && (
          <VerificationQuestions
            questions={claim.questions}
            onSubmit={handleAnswerSubmit}
            submitting={submitting}
          />
        )}

        {(claim?.status === 'needs_review' || claim?.status === 'ready_for_review') && (
          <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2563EB]">
              <Clock className="h-4 w-4" strokeWidth={1.75} />
              Awaiting Human Review
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#102A56]">
              Your verification answers have been recorded. The finder or authorized campus staff
              will review your responses before any approval.
            </p>
          </div>
        )}

        {claim?.status === 'approved' && (
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
              Ownership Claim Approved
            </div>
            {claim.humanReview?.reason && (
              <p className="text-xs text-[#102A56]">
                Reviewer note: {claim.humanReview.reason}
              </p>
            )}
            <Link to={`/recovery/claim/${claim.id}/receive`} className="inline-block">
              <Button size="sm">
                <QrCode className="h-4 w-4" />
                Open QR Recovery Pass
              </Button>
            </Link>
          </div>
        )}

        {claim?.status === 'rejected' && (
          <div className="rounded-2xl border border-red-200 bg-red-50/70 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-700">
              <XCircle className="h-4 w-4" strokeWidth={1.75} />
              Ownership Claim Rejected
            </div>
            {claim.humanReview?.reason && (
              <p className="mt-1.5 text-xs text-[#102A56]">Reason: {claim.humanReview.reason}</p>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 border-t border-blue-50 pt-4 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
          Private verification evidence is protected and never exposed to claimants.
        </div>
      </Card>
    </div>
  );
}
