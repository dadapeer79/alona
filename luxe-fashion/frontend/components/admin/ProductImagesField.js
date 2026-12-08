// ============================================
// REUSABLE ADMIN MULTI-IMAGE GALLERY FIELD
// Supports multi-file selection, instant local previews (never saved as blob:),
// immediate or save-time upload via /api/upload/products, per-file progress &
// error reporting, Primary image designation (index 0), left/right reordering,
// and clean URL removal without touching existing Storage files.
// ============================================
import { useState, useEffect, useRef } from 'react';
import { validateProductImageFile } from '../../lib/mediaUpload';

function makeLocalKey(file) {
  return `${file.name}_${file.size}_${file.lastModified}`;
}

export default function ProductImagesField({
  label = 'Product Images (JPG, PNG, WebP · max 10 MB each)',
  images = [],
  onImagesChange,
  pendingFiles = [],
  onPendingFilesChange,
  onUploadPendingNow,
  uploading = false,
  uploadProgress = null,
  uploadErrors = [],
  maxImages = 12,
}) {
  const fileInputRef = useRef(null);
  const [selectionErrors, setSelectionErrors] = useState([]);
  const [previewItems, setPreviewItems] = useState([]);

  // Manage temporary object URLs cleanly and revoke them on removal/unmount
  useEffect(() => {
    const next = pendingFiles.map((file) => ({
      key: makeLocalKey(file),
      file,
      previewUrl: URL.createObjectURL(file),
      sizeKb: Math.max(1, Math.round((file.size || 0) / 1024)),
    }));
    setPreviewItems(next);

    return () => {
      next.forEach((item) => {
        try {
          URL.revokeObjectURL(item.previewUrl);
        } catch {
          // ignore
        }
      });
    };
  }, [pendingFiles]);

  const handleSelectFiles = (e) => {
    const incoming = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!incoming.length) return;

    const existingKeys = new Set(pendingFiles.map(makeLocalKey));
    const accepted = [];
    const nextErrors = [];
    const currentTotal = images.length + pendingFiles.length;

    for (const file of incoming) {
      if (currentTotal + accepted.length >= maxImages) {
        nextErrors.push(`Maximum ${maxImages} images allowed per product.`);
        break;
      }
      const check = validateProductImageFile(file);
      if (!check.valid) {
        nextErrors.push(check.error);
        continue;
      }
      const key = makeLocalKey(file);
      if (existingKeys.has(key)) {
        nextErrors.push(`${file.name} is already queued.`);
        continue;
      }
      existingKeys.add(key);
      accepted.push(file);
    }

    setSelectionErrors(nextErrors);
    if (accepted.length > 0) {
      onPendingFilesChange?.([...pendingFiles, ...accepted]);
    }
  };

  const handleMove = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];
    onImagesChange?.(next);
  };

  const handleSetPrimary = (index) => {
    if (index <= 0 || index >= images.length) return;
    const next = [...images];
    const [picked] = next.splice(index, 1);
    next.unshift(picked);
    onImagesChange?.(next);
  };

  const handleRemoveUploaded = (index) => {
    const next = images.filter((_, idx) => idx !== index);
    onImagesChange?.(next);
  };

  const handleRemovePending = (key) => {
    onPendingFilesChange?.(pendingFiles.filter((file) => makeLocalKey(file) !== key));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="label-alona">{label}</label>
          <p className="text-[11px] text-white/40 mt-0.5">
            First image acts as the storefront Primary cover &amp; WhatsApp reference photo. ({images.length}/{maxImages} uploaded)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            multiple
            onChange={handleSelectFiles}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading || images.length + pendingFiles.length >= maxImages}
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors disabled:opacity-40"
          >
            + Add Images
          </button>

          {pendingFiles.length > 0 && onUploadPendingNow && (
            <button
              type="button"
              disabled={uploading}
              onClick={onUploadPendingNow}
              className="px-3.5 py-2 rounded-xl bg-neon/15 hover:bg-neon/25 border border-neon/40 text-xs font-bold text-neon transition-colors disabled:opacity-40"
            >
              {uploading ? 'Uploading...' : `Upload ${pendingFiles.length} Now`}
            </button>
          )}
        </div>
      </div>

      {/* Upload progress bar */}
      {uploading && uploadProgress && (
        <div className="p-3 rounded-xl bg-neon/10 border border-neon/30 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-neon font-semibold">
            <span>
              Uploading {uploadProgress.current} of {uploadProgress.total}: {uploadProgress.fileName}
            </span>
            <span>{Math.round((uploadProgress.current / Math.max(uploadProgress.total, 1)) * 100)}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-black/50 overflow-hidden">
            <div
              className="h-full bg-neon transition-all"
              style={{ width: `${Math.round((uploadProgress.current / Math.max(uploadProgress.total, 1)) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Client validation / API upload errors */}
      {(selectionErrors.length > 0 || uploadErrors.length > 0) && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 space-y-1 text-xs text-red-300">
          {selectionErrors.map((err, i) => (
            <p key={`sel-${i}`}>• {err}</p>
          ))}
          {uploadErrors.map((err, i) => (
            <p key={`up-${i}`}>• {err.fileName}: {err.error}</p>
          ))}
        </div>
      )}

      {/* Uploaded Gallery */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
          {images.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className={`rounded-xl overflow-hidden border bg-white/[0.03] flex flex-col ${
                idx === 0 ? 'border-neon/60 ring-1 ring-neon/40' : 'border-white/10'
              }`}
            >
              <div className="relative aspect-square bg-black/40">
                <img src={url} alt={`Product image ${idx + 1}`} className="w-full h-full object-cover" />
                {idx === 0 ? (
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-neon text-black text-[10px] font-bold uppercase tracking-wider">
                    Primary
                  </span>
                ) : (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white/75 text-[10px]">
                    #{idx + 1}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveUploaded(idx)}
                  aria-label={`Remove uploaded image ${idx + 1}`}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white text-xs flex items-center justify-center transition-colors"
                >
                  ✕
                </button>
              </div>
              <div className="p-1.5 flex items-center justify-between gap-1 bg-black/40 border-t border-white/5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="Move left"
                    className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-xs text-white/75 disabled:opacity-25"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    disabled={idx === images.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="Move right"
                    className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-xs text-white/75 disabled:opacity-25"
                  >
                    →
                  </button>
                </div>
                {idx !== 0 && (
                  <button
                    type="button"
                    onClick={() => handleSetPrimary(idx)}
                    className="px-1.5 py-0.5 rounded bg-neon/10 hover:bg-neon/25 text-[10px] font-semibold text-neon"
                  >
                    Primary
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pending local previews (not saved until uploaded) */}
      {previewItems.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
            Ready to Upload ({previewItems.length} file{previewItems.length === 1 ? '' : 's'})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {previewItems.map((item) => (
              <div
                key={item.key}
                className="rounded-xl overflow-hidden border border-amber-400/35 bg-amber-500/5 flex flex-col"
              >
                <div className="relative aspect-square bg-black/40">
                  <img src={item.previewUrl} alt={item.file.name} className="w-full h-full object-cover opacity-90" />
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-amber-400 text-black text-[10px] font-bold">
                    Queued
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemovePending(item.key)}
                    aria-label={`Remove pending ${item.file.name}`}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white text-xs flex items-center justify-center"
                  >
                    ✕
                  </button>
                </div>
                <div className="px-2 py-1 text-[10px] text-white/70 truncate">
                  {item.file.name} · {item.sizeKb} KB
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
