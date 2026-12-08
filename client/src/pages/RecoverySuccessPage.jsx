import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';

export function RecoverySuccessPage() {
  const { recoveryId } = useParams();
  const completedTimestamp = new Date().toLocaleString();

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <Card className="space-y-6 p-8 text-center">
        <div className="animate-pop-check mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-emerald-100">
          <CheckCircle2 className="h-8 w-8" strokeWidth={2} />
        </div>

        <div>
          <Badge variant="success">Recovery Completed</Badge>
          <h1 className="mt-3 text-2xl font-bold text-[#102A56]">
            Item Handover Verified &amp; Recorded
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Recovery session{' '}
            <span className="font-mono font-semibold text-[#2563EB]">{recoveryId}</span> has been
            mutually confirmed by both the finder and receiver.
          </p>
        </div>

        <div className="mx-auto flex max-w-sm items-center justify-center gap-2 rounded-xl border border-blue-100 bg-[#F7FAFF] px-4 py-2.5 text-xs text-slate-600">
          <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Confirmed on {completedTimestamp}</span>
        </div>

        <div className="flex flex-wrap justify-center gap-3 border-t border-blue-50 pt-5">
          <Link to="/dashboard">
            <Button>
              Return to Command Center
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Button>
          </Link>
          <Link to="/claims">
            <Button variant="secondary">View Claims History</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
