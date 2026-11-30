import { type ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';

export type OpenButtonVariant =
  | 'primary'
  | 'amber'
  | 'emerald'
  | 'indigo'
  | 'rose'
  | 'secondary'
  | 'outline-amber';

interface OpenButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: OpenButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  children: ReactNode;
}

const BUTTON_VARIANTS: Record<OpenButtonVariant, string> = {
  primary:
    'border border-white/20 bg-white text-[#090A0F] hover:bg-white/92 font-semibold shadow-sm',
  emerald:
    'border border-[#6EE7B7]/35 bg-[#10B981] text-white hover:bg-[#059669] shadow-sm',
  amber:
    'border border-[#FDE68A]/40 bg-[#F59E0B] text-[#090A0F] hover:bg-[#D97706] shadow-sm',
  indigo:
    'border border-[#A5B4FC]/35 bg-[#6366F1] text-white hover:bg-[#4F46E5] shadow-sm',
  rose:
    'border border-[#FF4D57]/40 bg-[#E50914] text-white hover:bg-[#C50812] shadow-sm',
  secondary:
    'border border-white/15 bg-white/[0.08] text-white/95 hover:bg-white/[0.16] hover:text-white',
  'outline-amber':
    'border border-[#F59E0B]/45 bg-[#F59E0B]/[0.08] text-[#FDE68A] hover:bg-[#F59E0B]/18',
};

const BUTTON_SIZES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'min-h-[44px] h-11 px-4 text-xs rounded-full',
  md: 'min-h-[44px] h-11 px-5 text-xs sm:text-sm rounded-full',
  lg: 'min-h-[44px] h-11 sm:h-12 px-6 text-sm sm:text-base rounded-full',
};

export function OpenButton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  type = 'button',
  ...rest
}: OpenButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-semibold tracking-wider uppercase transition-colors cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100 ${
        BUTTON_VARIANTS[variant]
      } ${BUTTON_SIZES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Durchgängige Cinema-Kopfzeile für Vollbild-Unterseiten (Lobby, QR-Scanner, TV-Ansicht)
 * auf `#090A0F` mit feiner 1px-Haarlinie und klarer Pill-Navigation.
 */
export function OpenSubpageHeader({
  backLabel = 'ZURÜCK',
  onBack,
  title,
  accentWord,
  titleAction,
  rightSlot,
}: {
  backLabel?: string;
  onBack: () => void;
  title: string;
  accentWord?: string;
  titleAction?: ReactNode;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[1440px] shrink-0 px-4 sm:px-6 lg:px-8">
      <header className="tablet-header relative z-30 flex w-full flex-nowrap items-center justify-between gap-3 border-b border-white/10 py-2.5 landscape:py-1.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 text-xs sm:text-sm font-semibold tracking-wider text-white/95 uppercase transition-colors hover:bg-white/[0.16] hover:text-white cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{backLabel}</span>
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 select-none">
            <span className="font-arcade block truncate text-sm sm:text-lg md:text-xl tracking-wider text-white uppercase">
              {title}
              {accentWord && <span className="text-[#E50914]"> {accentWord}</span>}
            </span>
          </div>
          {titleAction}
        </div>

        <div className="shrink-0 flex items-center">{rightSlot}</div>
      </header>
    </div>
  );
}

/**
 * Dunkler Cinema-Dialog auf `#090A0F` mit sauberem Scrollverhalten
 * auf Desktop, Smartphone und im mobilen Quermodus.
 */
export function OpenModalFrame({
  title,
  accentWord,
  headerAction,
  onClose,
  children,
  className = '',
  contentClassName = '',
}: {
  title: string;
  accentWord?: string;
  headerAction?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`relative flex w-full max-h-[calc(100dvh-16px)] sm:max-h-[calc(100dvh-32px)] landscape:max-h-[calc(100dvh-12px)] flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#090A0F]/95 text-white backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.78)] ${className}`}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 sm:px-6 py-2.5 sm:py-3 landscape:py-1.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-4 w-[3px] shrink-0 rounded-full bg-[#E50914]"
          />
          <h2 className="font-arcade min-w-0 truncate text-sm sm:text-lg tracking-wider text-white uppercase select-none">
            {title}
            {accentWord && <span className="text-[#E50914]"> {accentWord}</span>}
          </h2>
          {headerAction}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Schließen"
          className="flex min-h-[44px] min-w-[44px] h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white/85 transition-colors hover:bg-white/[0.16] hover:text-white cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div
        className={`flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6 landscape:p-3.5 ${contentClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
