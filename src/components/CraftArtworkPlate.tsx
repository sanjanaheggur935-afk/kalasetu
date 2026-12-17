import { useState, type MouseEvent } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

interface CraftArtworkPlateProps {
  image?: string;
  title: string;
  category: string;
  accessionCode: string;
  state: string;
  className?: string;
  zoomable?: boolean;
}

function getPlateVariant(category: string): 'rosewood' | 'madhubani' | 'pashmina' | 'vessel' {
  const lower = category.toLowerCase();
  if (lower.includes('wood')) return 'rosewood';
  if (lower.includes('paint')) return 'madhubani';
  if (lower.includes('textile') || lower.includes('cloth')) return 'pashmina';
  return 'vessel';
}

export function CraftArtworkPlate({
  image,
  title,
  category,
  accessionCode,
  state,
  className = 'aspect-[4/3]',
  zoomable = false,
}: CraftArtworkPlateProps) {
  const [imgError, setImgError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragOrigin, setDragOrigin] = useState({ x: 0, y: 0 });

  const variant = getPlateVariant(category);
  const showImage = Boolean(image && !imgError);

  const handleZoomIn = () => setZoom((z) => Math.min(3.0, Number((z + 0.5).toFixed(1))));
  const handleZoomOut = () =>
    setZoom((z) => {
      const next = Math.max(0.5, Number((z - 0.5).toFixed(1)));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!zoomable || zoom <= 1) return;
    setDragging(true);
    setDragOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };
  const onMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setPan({ x: e.clientX - dragOrigin.x, y: e.clientY - dragOrigin.y });
  };
  const onMouseUp = () => setDragging(false);

  return (
    <div className="relative overflow-hidden bg-[#2C221E]">
      <div
        className={`relative w-full overflow-hidden select-none ${className} ${
          zoomable && zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
      >
        {showImage ? (
          <img
            src={image}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            draggable={false}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="w-full h-full object-cover"
          />
        ) : (
          <div
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="w-full h-full bg-[#2C221E] text-[#F7F2E9] flex flex-col items-center justify-center p-6 relative"
          >
            <svg viewBox="0 0 240 160" className="w-40 h-28 text-[#D4AF6E]/80 mb-3" fill="none">
              {variant === 'rosewood' && (
                <>
                  <rect x="30" y="24" width="180" height="112" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M70 40 C95 65, 145 65, 170 40" stroke="currentColor" strokeWidth="1.2" />
                  <path d="M70 120 C95 95, 145 95, 170 120" stroke="currentColor" strokeWidth="1.2" />
                  <circle cx="120" cy="80" r="22" stroke="currentColor" strokeWidth="1.2" />
                </>
              )}
              {variant === 'madhubani' && (
                <>
                  <rect x="28" y="20" width="184" height="120" stroke="currentColor" strokeWidth="1.4" />
                  <circle cx="120" cy="80" r="34" stroke="currentColor" strokeWidth="1.3" />
                  <path d="M120 34 L132 68 L166 80 L132 92 L120 126 L108 92 L74 80 L108 68 Z" stroke="currentColor" strokeWidth="1.2" />
                </>
              )}
              {variant === 'pashmina' && (
                <>
                  <path d="M40 30 L200 30 L185 130 L55 130 Z" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M60 55 H180 M65 80 H175 M70 105 H170" stroke="currentColor" strokeWidth="1.1" strokeDasharray="4 4" />
                </>
              )}
              {variant === 'vessel' && (
                <>
                  <path d="M98 28 H142 L134 52 C158 68, 162 112, 138 134 H102 C78 112, 82 68, 106 52 Z" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M88 86 H152" stroke="currentColor" strokeWidth="1.1" />
                </>
              )}
            </svg>
            <p className="font-mono text-[11px] tracking-widest text-[#D4AF6E]">{accessionCode}</p>
            <p className="font-serif-display text-lg text-center mt-1 line-clamp-1">{title}</p>
            <p className="text-xs text-[#F7F2E9]/70 mt-0.5">{state}</p>
          </div>
        )}
      </div>

      {zoomable && (
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#EFE8DA] border-t border-[#242421]/10">
          <span className="font-mono text-xs tabular-nums text-[#242421]/75">
            Zoom {zoom.toFixed(1)}× (0.5× – 3.0×)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Zoom out artwork"
              className="p-1.5 bg-[#FBF8F2] border border-[#242421]/15 hover:border-[#183C32] text-[#242421] cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Zoom in artwork"
              className="p-1.5 bg-[#FBF8F2] border border-[#242421]/15 hover:border-[#183C32] text-[#242421] cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset zoom"
              className="p-1.5 bg-[#FBF8F2] border border-[#242421]/15 hover:border-[#183C32] text-[#242421] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
