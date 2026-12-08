import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, RefreshCw } from 'lucide-react';
import { Button } from '../common/Button';

export function QRScanner({ onScanSuccess, onSwitchToOtp, disabled = false }) {
  const rawId = useId();
  const regionId = `qr-reader-${rawId.replace(/:/g, '')}`;
  const scannerRef = useRef(null);
  const [cameraState, setCameraState] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
  };

  const startScanner = async () => {
    if (disabled) return;
    setErrorMessage('');
    setCameraState('starting');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }

      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        throw new Error('No camera device was detected.');
      }

      const instance = new Html5Qrcode(regionId);
      scannerRef.current = instance;

      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await stopScanner();
          setCameraState('idle');
          onScanSuccess?.(decodedText);
        },
        () => {}
      );

      setCameraState('active');
    } catch (err) {
      await stopScanner();
      setCameraState('error');
      setErrorMessage(
        err?.message ||
          'Camera permission denied or unavailable. Please use the manual OTP fallback.'
      );
    }
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl border border-blue-200 bg-[#F7FAFF] p-4">
        <div className="relative mx-auto max-w-sm overflow-hidden rounded-xl">
          <div id={regionId} className="w-full" />
          {cameraState === 'active' && (
            <div
              aria-hidden="true"
              className="animate-scan-line pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#2563EB] to-transparent"
            />
          )}
        </div>

        {cameraState === 'idle' && (
          <div className="flex flex-col items-center py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <Camera className="h-6 w-6" strokeWidth={1.75} />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#102A56]">
              Ready to Scan Receiver QR Code
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              Point your device camera at the receiver&apos;s QR pass to validate the handover token.
            </p>
            <Button className="mt-4" onClick={startScanner} disabled={disabled}>
              <Camera className="h-4 w-4" strokeWidth={1.75} />
              Start Camera Scanner
            </Button>
          </div>
        )}

        {cameraState === 'starting' && (
          <p className="py-8 text-center text-xs text-slate-500">
            Requesting camera permission...
          </p>
        )}

        {cameraState === 'error' && (
          <div className="flex flex-col items-center py-6 text-center">
            <CameraOff className="h-8 w-8 text-red-600" strokeWidth={1.75} />
            <p className="mt-2 max-w-sm text-xs font-medium text-red-600">{errorMessage}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="secondary" onClick={startScanner}>
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                Retry Camera
              </Button>
              {onSwitchToOtp && (
                <Button size="sm" onClick={onSwitchToOtp}>
                  Use Backup OTP
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {cameraState === 'active' && (
        <div className="flex justify-center">
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await stopScanner();
              setCameraState('idle');
            }}
          >
            Stop Camera
          </Button>
        </div>
      )}
    </div>
  );
}
