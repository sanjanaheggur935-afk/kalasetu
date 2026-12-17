import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';
import { compressImageFileToDataUrl } from '../lib/api.ts';

interface VisualLensModalProps {
  open: boolean;
  onClose: () => void;
  onSearchWithImage: (dataUrl: string, note: string) => void;
}

export function VisualLensModal({ open, onClose, onSearchWithImage }: VisualLensModalProps) {
  const [tab, setTab] = useState<'camera' | 'upload'>('upload');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [previewUrl, setPreviewUrl] = useState('');
  const [note, setNote] = useState('');
  const [camError, setCamError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }
    if (tab !== 'camera') {
      stopStream();
      return;
    }

    let cancelled = false;
    setCamError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Camera API is unavailable in this browser. Please switch to Upload Photo.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode } })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        setCamError('Could not access camera permission. You can upload a craft photograph instead.');
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, tab, facingMode]);

  if (!open) return null;

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    const maxDim = 960;
    let w = video.videoWidth || 640;
    let h = video.videoHeight || 480;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    setPreviewUrl(canvas.toDataURL('image/jpeg', 0.82));
  };

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setCamError('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 960, 0.82);
      setPreviewUrl(dataUrl);
    } catch (err) {
      setCamError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1B0F0A]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Visual Craft Lens">
      <div className="bg-[#FBF8F2] border border-[#242421]/15 max-w-xl w-full p-6">
        <div className="flex items-center justify-between border-b border-[#242421]/10 pb-3">
          <div>
            <h3 className="font-serif-display text-2xl text-[#242421]">Visual Craft Lens</h3>
            <p className="text-xs text-[#242421]/70">Match patterns, silhouettes, or craft motifs with live artisan pieces.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Visual Craft Lens" className="p-1.5 hover:bg-[#EFE8DA] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`flex-1 py-2 text-xs font-semibold border cursor-pointer ${
              tab === 'upload' ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]' : 'bg-[#EFE8DA] text-[#242421] border-[#242421]/15'
            }`}
          >
            <Upload className="w-3.5 h-3.5 inline mr-1.5" />
            Upload Photo
          </button>
          <button
            type="button"
            onClick={() => setTab('camera')}
            className={`flex-1 py-2 text-xs font-semibold border cursor-pointer ${
              tab === 'camera' ? 'bg-[#183C32] text-[#F7F2E9] border-[#183C32]' : 'bg-[#EFE8DA] text-[#242421] border-[#242421]/15'
            }`}
          >
            <Camera className="w-3.5 h-3.5 inline mr-1.5" />
            Live Camera
          </button>
        </div>

        <div className="mt-4">
          {tab === 'camera' ? (
            <div className="space-y-3">
              {camError ? (
                <div className="p-3 bg-[#A65F45]/12 text-[#7A341C] text-xs">{camError}</div>
              ) : (
                <div className="relative bg-[#22140E] aspect-[4/3] overflow-hidden">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="px-3 py-2 text-xs border border-[#242421]/20 bg-[#EFE8DA] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Flip Camera
                </button>
                <button
                  type="button"
                  onClick={captureFromVideo}
                  className="flex-1 py-2 text-xs font-semibold bg-[#5C2B20] text-[#FBF8F2] cursor-pointer"
                >
                  Capture Frame
                </button>
              </div>
            </div>
          ) : (
            <label className="block border border-dashed border-[#242421]/30 bg-[#F7F2E9] p-6 text-center cursor-pointer hover:border-[#183C32]">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
                className="sr-only"
              />
              <Upload className="w-6 h-6 mx-auto text-[#5C2B20] mb-2" />
              <p className="text-sm font-medium text-[#242421]">Select a craft photograph (JPEG, PNG, WebP)</p>
              <p className="text-xs text-[#242421]/60 mt-1">Automatically compressed to ≤ 960px for instant visual search</p>
            </label>
          )}
        </div>

        {previewUrl && (
          <div className="mt-4 flex items-center gap-4 bg-[#EFE8DA] p-3 border border-[#242421]/10">
            <img src={previewUrl} alt="Visual search preview" className="w-20 h-20 object-cover border border-[#242421]/15" />
            <div className="flex-1">
              <label className="block text-xs font-medium text-[#242421] mb-1">Optional motif or craft note</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., cobalt ceramic vase or handloom silk..."
                className="w-full px-3 py-1.5 text-xs bg-[#FBF8F2] border border-[#242421]/15"
              />
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs border border-[#242421]/20 cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            disabled={!previewUrl}
            onClick={() => {
              onSearchWithImage(previewUrl, note);
              onClose();
            }}
            className="px-5 py-2 text-xs font-semibold bg-[#183C32] text-[#F7F2E9] disabled:opacity-45 cursor-pointer"
          >
            Search Matching Crafts
          </button>
        </div>
      </div>
    </div>
  );
}
