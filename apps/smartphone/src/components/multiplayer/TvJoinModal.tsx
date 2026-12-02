import { useCallback, useEffect, useId, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { OpenButton } from '@projektbox/ui';
import { InlineQrScanner } from './InlineQrScanner';

interface TvJoinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onJoin: (code: string) => Promise<void> | void;
  isJoining?: boolean;
  errorMessage?: string | null;
}

/**
 * Kombinierter TV-Beitritts-Screen:
 * Live QR-Scanner + 4-stellige Raumcode-Eingabe (mit Auto-Join) in einer einzigen Ansicht,
 * ohne Tab-Unterteilung und ohne öffentliche Raumliste.
 */
export function TvJoinModal({
  isOpen,
  onClose,
  onJoin,
  isJoining = false,
  errorMessage = null,
}: TvJoinModalProps) {
  const headingId = useId();
  const codeInputId = useId();
  const [code, setCode] = useState('');

  const handleClose = useCallback(() => {
    setCode('');
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        if (!isJoining) {
          handleClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, isJoining, handleClose]);

  if (!isOpen) return null;

  const cleanCode = code.trim().toUpperCase();
  const isValidCode = cleanCode.length === 4;

  const handleCodeChange = (rawValue: string) => {
    const trimmed = rawValue.trim();
    const urlMatch = /[?&](?:join|code)=([A-Za-z0-9]{4,6})/i.exec(trimmed);
    const extracted = urlMatch ? urlMatch[1] : trimmed.replace(/[^A-Za-z0-9]/g, '');
    const normalized = extracted.toUpperCase().slice(0, 4);
    setCode(normalized);

    if (normalized.length === 4 && !isJoining) {
      void onJoin(normalized);
    }
  };

  const handleSubmitCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (isValidCode && !isJoining) {
      void onJoin(cleanCode);
    }
  };

  const handleQrScan = (scannedCode: string) => {
    if (isJoining) return;
    const normalized = scannedCode.trim().toUpperCase().slice(0, 4);
    setCode(normalized);
    void onJoin(normalized);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={() => {
        if (!isJoining) handleClose();
      }}
      className="fixed inset-0 z-50 flex w-full flex-col overflow-hidden overscroll-contain bg-[#090A0F]/95 pt-[calc(10px+env(safe-area-inset-top,0px))] pb-[calc(12px+env(safe-area-inset-bottom,0px))] pl-[max(14px,env(safe-area-inset-left,0px))] pr-[max(14px,env(safe-area-inset-right,0px))] sm:pt-[calc(20px+env(safe-area-inset-top,0px))] sm:pb-[calc(20px+env(safe-area-inset-bottom,0px))] sm:pl-[max(24px,env(safe-area-inset-left,0px))] sm:pr-[max(24px,env(safe-area-inset-right,0px))] backdrop-blur-2xl select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex flex-1 min-h-0 w-full max-w-4xl flex-col gap-3 sm:gap-4"
      >
        {/* Einheitlicher Cinema-Header */}
        <header className="flex w-full shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <button
            type="button"
            disabled={isJoining}
            onClick={handleClose}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] disabled:opacity-50 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          <div className="flex flex-col items-center gap-0.5 text-center">
            <h1
              id={headingId}
              className="font-arcade text-base sm:text-xl tracking-wider text-white uppercase whitespace-nowrap"
            >
              AM TV <span className="text-[#E50914]">SPIELEN</span>
            </h1>
            <span aria-hidden="true" className="h-[2px] w-10 rounded-full bg-[#E50914]" />
          </div>

          <span className="w-[88px] shrink-0" aria-hidden="true" />
        </header>

        {errorMessage && (
          <div
            role="alert"
            className="font-arcade shrink-0 rounded-xl border-l-2 border-[#FDA4AF] bg-[#E11D48]/15 px-3 py-2 text-xs text-[#FECDD3] uppercase"
          >
            {errorMessage}
          </div>
        )}

        {/* Kombinierte QR-Scan + 4-Code-Eingabe */}
        <div className="no-scrollbar my-auto flex flex-1 min-h-0 w-full flex-col lg:flex-row landscape:flex-row items-center justify-center gap-5 sm:gap-8 overflow-y-auto py-1">
          <div className="flex w-full max-w-xs flex-col items-center gap-2 shrink-0">
            <InlineQrScanner onScanSuccess={handleQrScan} />
          </div>

          <form
            onSubmit={handleSubmitCode}
            className="flex w-full max-w-xs flex-col items-center gap-3.5 text-center shrink-0"
          >
            <span className="font-arcade text-xs sm:text-sm tracking-[0.18em] text-white/60 uppercase">
              ODER CODE EINGEBEN
            </span>

            <div className="relative w-full py-1">
              <label htmlFor={codeInputId} className="sr-only">
                4-stelliger Lobby-Code
              </label>
              <div className="grid grid-cols-4 gap-3 pointer-events-none">
                {[0, 1, 2, 3].map((idx) => {
                  const char = cleanCode[idx] || '';
                  const isActive = cleanCode.length === idx;
                  return (
                    <div
                      key={idx}
                      className={`flex h-14 landscape:h-12 items-center justify-center rounded-xl border-b-2 bg-white/[0.04] font-arcade text-2xl sm:text-3xl transition-colors ${
                        char
                          ? 'border-[#E50914] text-white'
                          : isActive
                            ? 'border-white text-white/30'
                            : 'border-white/20 text-white/15'
                      }`}
                    >
                      {char || '•'}
                    </div>
                  );
                })}
              </div>
              <input
                id={codeInputId}
                type="text"
                maxLength={16}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                className="absolute inset-0 h-full w-full opacity-0 cursor-text focus-visible:opacity-10"
              />
            </div>

            <OpenButton
              type="submit"
              fullWidth
              size="lg"
              variant="primary"
              disabled={!isValidCode || isJoining}
              className="min-h-[48px]"
            >
              {isJoining ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>VERBINDE...</span>
                </>
              ) : (
                <span>BEITRETEN</span>
              )}
            </OpenButton>
          </form>
        </div>
      </div>
    </div>
  );
}
