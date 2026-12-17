import { useEffect, useState } from 'react';

export function SplashCurtain() {
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    return false;
  });

  useEffect(() => {
    if (gone) return;
    const tFade = setTimeout(() => setFading(true), 1050);
    const tDone = setTimeout(() => setGone(true), 1550);
    return () => {
      clearTimeout(tFade);
      clearTimeout(tDone);
    };
  }, [gone]);

  if (gone) return null;

  return (
    <div
      role="status"
      aria-label="Opening KalaSetu"
      onClick={() => setGone(true)}
      className={`fixed inset-0 z-[100] bg-[#22140E] flex items-center justify-center px-6 cursor-pointer transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="text-center select-none">
        <span className="block text-2xl sm:text-3xl text-[#D4AF6E] mb-3 tracking-widest">✦</span>
        <h1 className="font-serif-display text-5xl sm:text-7xl font-semibold tracking-tight leading-none">
          <span className="text-[#FBF8F2]">Kala</span>
          <span className="italic text-[#D4AF6E]">Setu</span>
        </h1>
        <div className="w-24 h-px bg-[#D4AF6E]/55 mx-auto my-4" />
        <p className="font-mono text-[11px] sm:text-xs tracking-[0.28em] uppercase text-[#E6D3B3]">
          Indian Handmade Heritage
        </p>
      </div>
    </div>
  );
}
