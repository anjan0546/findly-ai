import { useState } from 'react';
import { HelpCircle, Loader2, Send } from 'lucide-react';
import { Button } from '../common/Button';
import { Input } from '../common/Input';

export function VerificationQuestions({ questions = [], onSubmit, submitting }) {
  const [answers, setAnswers] = useState(() =>
    Object.fromEntries(questions.map((q) => [q.questionId, '']))
  );

  const handleChange = (questionId, value) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = questions.map((q) => ({
      questionId: q.questionId,
      answer: answers[q.questionId] || '',
    }));
    onSubmit(payload);
  };

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-[#102A56]">
        No private verification questions are attached to this found report yet. Your claim is
        routed to the finder or campus staff for manual review.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {questions.map((q, idx) => (
        <div
          key={q.questionId}
          className="space-y-2.5 rounded-2xl border border-blue-100 bg-[#F7FAFF] p-4"
        >
          <div className="flex items-start gap-2 text-sm font-medium text-[#102A56]">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={1.75} />
            <span>
              {idx + 1}. {q.prompt}
            </span>
          </div>
          <Input
            aria-label={`Answer for question ${idx + 1}`}
            type="text"
            required
            placeholder="Enter your answer..."
            value={answers[q.questionId] || ''}
            onChange={(e) => handleChange(q.questionId, e.target.value)}
          />
        </div>
      ))}

      <Button type="submit" size="lg" disabled={submitting} className="w-full">
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            Submitting for Human Review...
          </>
        ) : (
          <>
            <Send className="h-4 w-4" strokeWidth={1.75} />
            Submit Verification Answers
          </>
        )}
      </Button>
    </form>
  );
}
