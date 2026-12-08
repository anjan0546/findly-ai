import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  confirmRecoveryHandover,
  getRecoveryForClaim,
  initiateRecoverySession,
  issueReceiverCredentials,
} from '../api/recoveryApi';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

function formatCountdown(expiresAt) {
  if (!expiresAt) return '00:00';
  const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  const mins = String(Math.floor(diff / 60)).padStart(2, '0');
  const secs = String(diff % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function ReceiverRecoveryPage() {
  const { claimId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [recovery, setRecovery] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [showOtp, setShowOtp] = useState(false);
  const [countdown, setCountdown] = useState('05:00');
  const [loading, setLoading] = useState(true);
  const [rotating, setRotating] = useState(false);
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
        return;
      }

      if (rec.status === 'pending_scan' || rec.status === 'expired') {
        const creds = await issueReceiverCredentials(claimId);
        setCredentials(creds);
        setCountdown(formatCountdown(creds.credentialsExpiresAt));
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Unable to load recovery pass.');
    } finally {
      setLoading(false);
    }
  }, [claimId, navigate]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (!credentials?.credentialsExpiresAt) return undefined;
    const timer = setInterval(() => {
      setCountdown(formatCountdown(credentials.credentialsExpiresAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [credentials?.credentialsExpiresAt]);

  const handleRefreshCredentials = async () => {
    setRotating(true);
    setError('');
    try {
      const creds = await issueReceiverCredentials(claimId);
      setCredentials(creds);
      setShowOtp(false);
      setCountdown(formatCountdown(creds.credentialsExpiresAt));
      showToast({
        type: 'info',
        title: 'Credentials refreshed',
        message: 'Issued a fresh 5-minute QR pass and backup OTP.',
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Could not refresh credentials.');
    } finally {
      setRotating(false);
    }
  };

  const handleConfirmReceived = async () => {
    if (!recovery) return;
    setConfirming(true);
    setError('');
    try {
      const updated = await confirmRecoveryHandover(recovery.recoveryId);
      setRecovery(updated);
      showToast({
        type: 'success',
        title: 'Receipt confirmed',
        message:
          updated.status === 'completed'
            ? 'Item recovery completed!'
            : 'Waiting for finder confirmation.',
      });
      if (updated.status === 'completed') {
        navigate(`/recovery/${updated.recoveryId}/success`);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to confirm receipt.');
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Preparing your secure QR recovery pass..." />;
  }

  const qrPayload = credentials
    ? JSON.stringify({ recoveryId: credentials.recoveryId, qrToken: credentials.qrToken })
    : '';

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to={`/claims/${claimId}`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563EB]"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
        Back to Claim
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
              <p className="text-xs font-semibold text-[#2563EB]">Secure Recovery Pass</p>
              <h1 className="mt-0.5 text-2xl font-bold text-[#102A56]">{recovery.recoveryId}</h1>
              <p className="mt-1 text-sm text-slate-500">
                Item: <span className="font-semibold text-[#102A56]">{recovery.foundItem?.title}</span>
              </p>
            </div>
            <Badge variant={recovery.verifiedAt ? 'success' : 'blue'}>
              {recovery.status.replace(/_/g, ' ')}
            </Badge>
          </div>

          {!recovery.verifiedAt && credentials && (
            <div className="grid items-center gap-6 rounded-2xl border border-blue-100 bg-[#F7FAFF] p-5 sm:grid-cols-2">
              <div className="flex flex-col items-center rounded-2xl border border-blue-100 bg-white p-5 shadow-card">
                <QRCodeSVG value={qrPayload} size={210} level="M" fgColor="#102A56" />
                <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
                  <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Expires in <span className="font-mono">{countdown}</span>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#102A56]">Handover Instructions</h2>
                  <ol className="mt-2 list-inside list-decimal space-y-1.5 text-xs leading-relaxed text-slate-600">
                    <li>Meet the finder at an official campus drop-off desk.</li>
                    <li>Show this dynamic QR code to the finder to scan.</li>
                    <li>Confirm item receipt below after physical handover.</li>
                  </ol>
                </div>

                <div className="rounded-2xl border border-blue-100 bg-white p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Backup 6-Digit OTP</span>
                    <button
                      type="button"
                      onClick={() => setShowOtp((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      {showOtp ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" /> Hide
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" /> Reveal OTP
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 font-mono text-lg font-bold tracking-widest text-[#102A56]">
                    {showOtp ? credentials.otp : '••••••'}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleRefreshCredentials}
                  disabled={rotating}
                  className="w-full"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${rotating ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                  Refresh QR &amp; OTP
                </Button>
              </div>
            </div>
          )}

          {recovery.verifiedAt && (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                Credential Verified via {recovery.verifiedMethod?.toUpperCase()}
              </div>
              <p className="text-xs text-[#102A56]">
                Both the finder and you must confirm physical handover to complete recovery.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  onClick={handleConfirmReceived}
                  disabled={confirming || Boolean(recovery.receiverConfirmedAt)}
                >
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                  {recovery.receiverConfirmedAt
                    ? 'Receipt Confirmed — Waiting for Finder'
                    : confirming
                      ? 'Confirming...'
                      : 'Confirm Item Received'}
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
