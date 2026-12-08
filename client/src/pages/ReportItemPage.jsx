import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Sparkles } from 'lucide-react';
import { createItem } from '../api/itemApi';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { ItemForm } from '../components/items/ItemForm';
import { AiTagPreview } from '../components/items/AiTagPreview';

export function ReportItemPage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const initialType = searchParams.get('type') === 'found' ? 'found' : 'lost';

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdItem, setCreatedItem] = useState(null);

  const handleSubmit = async (formData) => {
    setError('');
    setSubmitting(true);
    try {
      const item = await createItem(formData);
      setCreatedItem(item);
      showToast({
        type: 'success',
        title: 'Report submitted',
        message: 'Saved to campus registry and evaluated for matches.',
      });
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        'Could not submit the report. Please review your entries and try again.';
      setError(msg);
      showToast({ type: 'error', title: 'Submission failed', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Command Center
      </Link>

      {createdItem ? (
        <Card className="space-y-6 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#102A56]">
                Report Submitted: {createdItem.title}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Your {createdItem.type} report is active and automatically checked for matches.
              </p>
            </div>
          </div>

          <AiTagPreview
            aiAnalysis={createdItem.aiAnalysis}
            analysisStatus={createdItem.analysisStatus}
          />

          <div className="flex flex-wrap gap-3 border-t border-blue-50 pt-4">
            <Link to={`/items/${createdItem.id}`}>
              <Button>View Item Details</Button>
            </Link>
            <Link to={`/matches?itemId=${createdItem.id}`}>
              <Button variant="secondary">
                <Sparkles className="h-4 w-4 text-[#2563EB]" />
                Explore Potential Matches
              </Button>
            </Link>
            <Button variant="ghost" onClick={() => setCreatedItem(null)}>
              Report Another Item
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-[#102A56]">Report a Lost or Found Item</h1>
          <p className="mt-1 text-sm text-slate-500">
            Follow the guided steps below to submit your report with AI attribute extraction.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div className="mt-6">
            <ItemForm
              initialType={initialType}
              onSubmit={handleSubmit}
              submitting={submitting}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
