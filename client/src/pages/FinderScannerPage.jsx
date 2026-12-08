import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, QrCode, ShieldCheck } from 'lucide-react';
import {
  confirmRecoveryHandover,
  getRecoveryForClaim,
  initiateRecoverySession,
  verifyHandover,
} from '../api/recoveryApi';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { QRScanner } from '../components/recovery/QRScanner';
import { OtpFallbackForm } from '../components/recovery/OtpFallbackForm';

export function FinderScannerPage() {
  const { claimId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [recovery, setRecovery] = useState(null);
  const [mode, setMode] = useState('qr');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let rec;
      try {
        rec = await getRecoveryForClaim(claimId);
      } catch (err) {
        if (err.response?.status === 404) {
          rec = await initiateRecoverySession(claimId);
        } else {
          throw err;
        }
      }
      setRecovery(rec);
      if (rec.status === 'completed') {
        navigate(`/recovery/${rec.recoveryId}/success`, { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Unable to load handover session.');
    } finally {
      setLoading(false);
    }
  }, [claimId, navigate]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const handleQrDecoded = async (decodedText) => {
    setVerifying(true);
    setError('');
    try {
      let parsedRecoveryId = recovery?.recoveryId || '';
      let qrToken = decodedText.trim();

      try {
        const parsed = JSON.parse(decodedText);
        if (parsed.recoveryId) parsedRecoveryId = parsed.recoveryId;
        if (parsed.qrToken) qrToken = parsed.qrToken;
      } catch {
        // Fallback if plain token scanned
      }

      const updated = await verifyHandover({
        recoveryId: parsedRecoveryId,
        qrToken,
      });
      setRecovery(updated);
      showToast({
        type: 'success',
        title: 'QR verified',
        message: 'Confirm physical handover to complete recovery.',
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'QR verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleOtpSubmit = async ({ recoveryId, otp }) => {
    setVerifying(true);
    setError('');
    try {
      const updated = await verifyHandover({ recoveryId, otp });
      setRecovery(updated);
      showToast({
        type: 'success',
        title: 'OTP verified',
        message: 'Confirm physical handover to complete recovery.',
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'OTP verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmHandover = async () => {
    if (!recovery) return;
    setConfirming(true);
    setError('');
    try {
      const updated = await confirmRecoveryHandover(recovery.recoveryId);
      setRecovery(updated);
      showToast({
        type: 'success',
        title: 'Handover confirmed',
        message:
          updated.status === 'completed'
            ? 'Recovery completed!'
            : 'Waiting for receiver confirmation.',
      });
      if (updated.status === 'completed') {
        navigate(`/recovery/${updated.recoveryId}/success`);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to confirm handover.');
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading finder handover scanner..." />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to={`/claims/${claimId}/review`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
        Back to Claim Review
      </Link>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {recovery && (
        <Card className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-50 pb-5">
            <div>
              <p className="text-xs font-semibold text-[#2563EB]">Finder Handover Scanner</p>
              <h1 className="mt-0.5 text-2xl font-bold text-[#102A56]">{recovery.recoveryId}</h1>
              <p className="mt-1 text-sm text-slate-500">
                Item: <span className="font-semibold text-[#102A56]">{recovery.foundItem?.title}</span>
              </p>
            </div>
            <Badge variant={recovery.verifiedAt ? 'success' : 'blue'}>
              {recovery.status.replace(/_/g, ' ')}
            </Badge>
          </div>

          {!recovery.verifiedAt ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={mode === 'qr' ? 'primary' : 'secondary'}
                  onClick={() => setMode('qr')}
                >
                  <QrCode className="h-4 w-4" strokeWidth={1.75} />
                  Scan QR Code
                </Button>
                <Button
                  size="sm"
                  variant={mode === 'otp' ? 'primary' : 'secondary'}
                  onClick={() => setMode('otp')}
                >
                  <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                  Manual OTP Fallback
                </Button>
              </div>

              {mode === 'qr' ? (
                <QRScanner
                  onScanSuccess={handleQrDecoded}
                  onSwitchToOtp={() => setMode('otp')}
                  disabled={verifying}
                />
              ) : (
                <OtpFallbackForm
                  defaultRecoveryId={recovery.recoveryId}
                  onSubmit={handleOtpSubmit}
                  submitting={verifying}
                />
              )}
            </>
          ) : (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                Receiver Verified via {recovery.verifiedMethod?.toUpperCase()}
              </div>
              <p className="text-xs text-[#102A56]">
                Hand the item to the verified receiver and confirm physical handover below.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  onClick={handleConfirmHandover}
                  disabled={confirming || Boolean(recovery.finderConfirmedAt)}
                >
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                  {recovery.finderConfirmedAt
                    ? 'Handover Confirmed — Waiting for Receiver'
                    : confirming
                      ? 'Confirming...'
                      : 'Confirm Physical Handover'}
                </Button>
                <Button size="sm" variant="secondary" onClick={loadSession}>
                  Refresh Status
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
