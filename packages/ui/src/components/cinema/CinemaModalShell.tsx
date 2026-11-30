import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

export interface CinemaModalShellProps {
  isOpen: boolean;
  title: string;
  accentWord?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
  closeDisabled?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Einheitliche Fullscreen-Cinema-Hülle für alle Menüs und Modals auf TV & Smartphone.
 * Enthält Capture-Phase Escape, `data-tv-scope="modal"`, Safe-Area-Paddings
 * und einen sauber scrollbaren Inhaltsbereich ohne vertikales `items-center`-Clipping.
 */
export function CinemaModalShell({
  isOpen,
  title,
  accentWord,
  subtitle,
  headerRight,
  footer,
  maxWidthClass = 'max-w-5xl',
  zIndexClass = 'z-50',
  closeDisabled = false,
  onClose,
  children,
}: CinemaModalShellProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || closeDisabled) return;

      // Bei verschachtelten Modals nur das oberste aktive Modal schließen
      const activeDialogs = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"]')
      ).filter((el) => !el.closest('[inert]') && !el.closest('[aria-hidden="true"]'));

      if (
        activeDialogs.length > 0 &&
        dialogRef.current &&
        activeDialogs[activeDialogs.length - 1] !== dialogRef.current
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, closeDisabled]);

  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-tv-scope="modal"
      className={`fixed inset-0 ${zIndexClass} flex flex-col overflow-hidden bg-[#090A0F]/95 text-white backdrop-blur-2xl select-none animate-fade-in`}
    >
      {/* Dezenter Cinema-Ambient-Verlauf */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 42% at 20% 0%, rgba(229, 9, 20, 0.11) 0%, transparent 68%)',
        }}
      />

      {/* Einheitliche Top-Bar */}
      <div className="relative z-10 w-full shrink-0 pt-[max(12px,env(safe-area-inset-top,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-[max(20px,env(safe-area-inset-top,0px))] sm:pl-[max(28px,env(safe-area-inset-left,0px))] sm:pr-[max(28px,env(safe-area-inset-right,0px))]">
        <div
          className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-3 py-2 landscape:py-1`}
        >
          <button
            type="button"
            data-tv-autofocus="true"
            disabled={closeDisabled}
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.09] px-4 sm:px-5 text-xs sm:text-sm font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.17] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          {headerRight ? (
            <div className="flex min-w-0 items-center justify-end gap-2">{headerRight}</div>
          ) : (
            <div aria-hidden="true" />
          )}
        </div>
      </div>

      {/* Scrollbarer Inhalt ohne vertikales items-center-Clipping */}
      <div className="relative z-10 flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pl-[max(28px,env(safe-area-inset-left,0px))] sm:pr-[max(28px,env(safe-area-inset-right,0px))]">
        <div
          className={`mx-auto flex w-full ${maxWidthClass} flex-col pt-3 sm:pt-5 landscape:pt-2 ${
            footer
              ? 'pb-6 sm:pb-8 landscape:pb-3'
              : 'pb-[max(24px,env(safe-area-inset-bottom,0px))] landscape:pb-[max(12px,env(safe-area-inset-bottom,0px))]'
          }`}
        >
          {/* Einheitlicher Titel-Block */}
          <div className="mb-5 sm:mb-7 landscape:mb-3">
            <h1
              id={titleId}
              className="font-arcade text-2xl sm:text-4xl lg:text-5xl landscape:text-2xl leading-none tracking-wide text-white uppercase"
            >
              {title}
              {accentWord && <span className="text-[#E50914]"> {accentWord}</span>}
            </h1>
            <span
              aria-hidden="true"
              className="mt-2.5 landscape:mt-1.5 block h-[3px] w-12 rounded-full bg-[#E50914]"
            />
            {subtitle && (
              <p className="mt-2.5 landscape:mt-1.5 max-w-2xl text-sm sm:text-base landscape:text-xs text-white/65">
                {subtitle}
              </p>
            )}
          </div>

          {children}
        </div>
      </div>

      {/* Optionaler sicherer Footer */}
      {footer && (
        <div className="relative z-10 w-full shrink-0 border-t border-white/10 bg-[#090A0F]/90 backdrop-blur-xl pt-3 pb-[max(14px,env(safe-area-inset-bottom,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-4 sm:pb-[max(20px,env(safe-area-inset-bottom,0px))] sm:pl-[max(28px,env(safe-area-inset-left,0px))] sm:pr-[max(28px,env(safe-area-inset-right,0px))] landscape:pt-2 landscape:pb-[max(10px,env(safe-area-inset-bottom,0px))]">
          <div className={`mx-auto w-full ${maxWidthClass}`}>{footer}</div>
        </div>
      )}
    </div>
  );
}

export default CinemaModalShell;
