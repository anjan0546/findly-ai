import { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { Button } from './Button';

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export function ImageUploader({ file, previewUrl, onFileSelect, error, onError }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const validateAndEmit = (selectedFile) => {
    onError?.('');
    if (!selectedFile) return;

    if (!ALLOWED_TYPES.includes(selectedFile.type)) {
      onError?.('Please choose a JPEG, PNG, or WEBP image file.');
      return;
    }
    if (selectedFile.size > MAX_SIZE_BYTES) {
      onError?.('This image exceeds 5 MB. Please upload a smaller photograph.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      onFileSelect(selectedFile, reader.result);
    };
    reader.readAsDataURL(selectedFile);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) validateAndEmit(dropped);
  };

  const handleRemove = () => {
    onError?.('');
    if (inputRef.current) inputRef.current.value = '';
    onFileSelect(null, null);
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => validateAndEmit(e.target.files?.[0])}
        className="hidden"
        aria-label="Upload item photograph"
      />

      {!previewUrl ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all duration-150 ${
            dragging
              ? 'border-[#2563EB] bg-[#EFF6FF]'
              : 'border-blue-200 bg-[#F7FAFF] hover:border-[#3B82F6] hover:bg-[#EFF6FF]/60'
          }`}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#2563EB] shadow-card">
            <UploadCloud className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#102A56]">
            Drop an item photo here, or <span className="text-[#2563EB]">browse</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            JPEG, PNG, or WEBP up to 5 MB. Clear lighting improves Gemini visual matching.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-card">
          <div className="relative flex max-h-64 items-center justify-center bg-[#F7FAFF] p-3">
            <img
              src={previewUrl}
              alt={file?.name || 'Uploaded item preview'}
              className="max-h-56 rounded-xl object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-50 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ImagePlus className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
              <span className="max-w-[200px] truncate font-medium text-[#102A56]">
                {file?.name || 'Selected image'}
              </span>
              {file?.size && <span>({(file.size / 1024).toFixed(0)} KB)</span>}
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => inputRef.current?.click()}
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                Replace
              </Button>
              <Button size="sm" variant="ghost" onClick={handleRemove}>
                <Trash2 className="h-3.5 w-3.5 text-red-600" strokeWidth={1.75} />
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
