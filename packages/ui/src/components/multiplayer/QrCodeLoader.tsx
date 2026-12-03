export interface QrCodeLoaderProps {
  variant?: 'tv' | 'smartphone';
  showLabel?: boolean;
}

export function QrCodeLoader({
  variant = 'tv',
  showLabel = false,
}: QrCodeLoaderProps) {
  const sizeClasses =
    variant === 'tv'
      ? 'h-[clamp(220px,42vh,360px)] w-[clamp(220px,42vh,360px)] rounded-3xl'
      : 'h-44 w-44 sm:h-56 sm:w-56 landscape:h-[clamp(124px,36dvh,184px)] landscape:w-[clamp(124px,36dvh,184px)] rounded-2xl';

  return (
    <div
      role="status"
      aria-label="QR-Code wird geladen"
      className="flex flex-col items-center justify-center gap-4 text-center"
    >
      <div
        className={`flex items-center justify-center border border-white/12 bg-white/[0.04] ${sizeClasses}`}
      >
        <div
          aria-hidden="true"
          className="h-11 w-11 sm:h-12 sm:w-12 rounded-full border-2 border-white/12 border-t-[#E50914] animate-spin"
        />
      </div>

      {showLabel && (
        <span className="font-arcade text-xs sm:text-sm tracking-[0.2em] text-white/55 uppercase">
          QR-CODE WIRD GELADEN…
        </span>
      )}
    </div>
  );
}
