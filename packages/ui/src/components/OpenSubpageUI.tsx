import { type ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';

export type OpenButtonVariant =
  | 'primary'
  | 'amber'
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
    'border border-[#6EE7B7]/35 bg-[#10B981] text-white hover:bg-[#059669] shadow-sm',
  amber:
    'border border-[#FDE68A]/40 bg-[#F59E0B] text-[#0B1120] hover:bg-[#D97706] shadow-sm',
  indigo:
    'border border-[#A5B4FC]/35 bg-[#6366F1] text-white hover:bg-[#4F46E5] shadow-sm',
  rose:
    'border border-[#FDA4AF]/35 bg-[#E11D48] text-white hover:bg-[#BE123C] shadow-sm',
  secondary:
    'border border-white/12 bg-white/[0.06] text-white/90 hover:bg-white/12 hover:text-white',
  'outline-amber':
    'border border-[#F59E0B]/45 bg-[#F59E0B]/[0.06] text-[#FDE68A] hover:bg-[#F59E0B]/15',
};

const BUTTON_SIZES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'min-h-[40px] h-10 px-3.5 text-xs rounded-xl',
  md: 'min-h-[44px] h-11 px-4 text-xs sm:text-sm rounded-xl',
  lg: 'min-h-[44px] h-11 sm:h-12 px-5 text-sm sm:text-base rounded-xl',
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
      className={`font-arcade inline-flex items-center justify-center gap-2 tracking-wider uppercase transition-colors cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100 ${
        BUTTON_VARIANTS[variant]
      } ${BUTTON_SIZES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Durchgängige Kopfzeile für Vollbild-Unterseiten (Lobby, QR-Scanner, TV-Ansicht)
 * im ruhigen Open-Design mit feiner 1px-Haarlinie und klarer Typografie.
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
      <header className="tablet-header relative z-30 flex w-full flex-nowrap items-center justify-between gap-3 border-b border-white/12 py-2.5 landscape:py-1.5">
        <button
          type="button"
          onClick={onBack}
          className="font-arcade inline-flex min-h-[44px] h-10 sm:h-11 landscape:min-h-[38px] landscape:h-9 shrink-0 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 text-xs tracking-wider text-white/90 uppercase transition-colors hover:bg-white/12 hover:text-white cursor-pointer active:scale-[0.98]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>{backLabel}</span>
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 select-none">
            <span className="font-arcade block truncate text-sm sm:text-lg md:text-xl tracking-wider text-white uppercase">
              {title}
              {accentWord && <span className="text-[#FBBF24]"> {accentWord}</span>}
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
 * Dunkler, ruhiger Studio-Glas-Dialog im Open-Design mit sauberem Scrollverhalten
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
      className={`relative flex w-full max-h-[calc(100dvh-16px)] sm:max-h-[calc(100dvh-32px)] landscape:max-h-[calc(100dvh-12px)] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0F172A]/92 text-white backdrop-blur-xl shadow-[0_24px_64px_rgba(2,6,23,0.72)] ${className}`}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/12 px-4 sm:px-6 py-2.5 sm:py-3 landscape:py-1.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-4 w-[3px] shrink-0 rounded-full bg-[#F59E0B]/85"
          />
          <h2 className="font-arcade min-w-0 truncate text-sm sm:text-lg tracking-wider text-white uppercase select-none">
            {title}
            {accentWord && <span className="text-[#FBBF24]"> {accentWord}</span>}
          </h2>
          {headerAction}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Schließen"
          className="flex h-10 w-10 sm:h-11 sm:w-11 landscape:h-9 landscape:w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-white/80 transition-colors hover:bg-white/12 hover:text-white cursor-pointer active:scale-[0.98]"
        >
          <X className="h-4 w-4" />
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
