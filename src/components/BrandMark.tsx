interface BrandMarkProps {
  onClick?: () => void;
  light?: boolean;
}

export function BrandMark({ onClick, light = false }: BrandMarkProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="font-serif-display text-2xl sm:text-3xl font-semibold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#183C32] cursor-pointer"
      aria-label="KalaSetu Home"
    >
      <span className={light ? 'text-[#FBF8F2]' : 'text-[#4A251B]'}>Kala</span>
      <span className="text-[#B99A62]">Setu</span>
    </button>
  );
}
