import { useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { Button } from '../common/Button';
import { Input } from '../common/Input';

export function OtpFallbackForm({ defaultRecoveryId = '', onSubmit, submitting = false }) {
  const [recoveryId, setRecoveryId] = useState(defaultRecoveryId);
  const [otp, setOtp] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({ recoveryId: recoveryId.trim(), otp: otp.trim() });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label="Recovery ID"
        placeholder="REC-XXXX-XXXX"
        value={recoveryId}
        onChange={(e) => setRecoveryId(e.target.value)}
        required
      />

      <Input
        label="6-Digit Backup OTP"
        leftIcon={KeyRound}
        placeholder="Enter 6-digit code from receiver"
        value={otp}
        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
        minLength={6}
        maxLength={6}
        required
      />

      <Button type="submit" disabled={submitting || otp.length !== 6} className="w-full">
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            Verifying OTP...
          </>
        ) : (
          'Verify Backup OTP'
        )}
      </Button>
    </form>
  );
}
