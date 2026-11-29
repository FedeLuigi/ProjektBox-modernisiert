import { useEffect, useId, type ReactNode } from 'react';
import { ArrowLeft, Download, RefreshCw, Vibrate, Volume2, VolumeX } from 'lucide-react';
import { OpenButton } from './OpenSubpageUI';

interface SettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  vibrationEnabled: boolean;
  onToggleVibration: (enabled: boolean) => void;
  onInstall?: () => void;
  onApplyUpdate?: () => void;
}

function SettingToggleRow({
  label,
  description,
  enabled,
  onToggle,
  icon,
}: {
  label: string;
  description: string;
  enabled: boolean;
  onToggle: (next: boolean) => void;
  icon: ReactNode;
}) {
  const labelId = useId();

  return (
    <div className="flex w-full items-center justify-between gap-4 border-b border-white/12 py-4 landscape:py-2.5">
      <div className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden="true"
          className={`shrink-0 transition-colors ${
            enabled
              ? 'text-[#FBBF24] drop-shadow-[0_0_12px_rgba(245,158,11,0.45)]'
              : 'text-slate-400'
          }`}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div
            id={labelId}
            className="font-arcade text-sm sm:text-base tracking-wider text-white uppercase"
          >
            {label}
          </div>
          <div className="text-xs sm:text-sm text-slate-400 truncate">{description}</div>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-labelledby={labelId}
        aria-checked={enabled}
        onClick={() => onToggle(!enabled)}
        className="group inline-flex min-h-[44px] min-w-[56px] shrink-0 items-center justify-end py-1.5 cursor-pointer focus-visible:outline-none"
      >
        <span
          aria-hidden="true"
          className={`relative inline-flex h-8 w-14 items-center rounded-full border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-[#FBBF24] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#0B1120] ${
            enabled
              ? 'border-[#FBBF24] bg-[#F59E0B] shadow-[0_0_16px_rgba(245,158,11,0.3)]'
              : 'border-white/20 bg-white/10'
          }`}
        >
          <span
            className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
              enabled ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </span>
      </button>
    </div>
  );
}

/**
 * Einstellungen für Audio, Haptik & App-Installation im ruhigen Open-Design.
 */
export function SettingsSheet({
  isOpen,
  onClose,
  soundEnabled,
  onToggleSound,
  vibrationEnabled,
  onToggleVibration,
  onInstall,
  onApplyUpdate,
}: SettingsSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Einstellungen"
      data-tv-scope="modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex w-full flex-col items-center justify-between overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0B1120]/90 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(14px+env(safe-area-inset-bottom,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pb-[calc(28px+env(safe-area-inset-bottom,0px))] sm:pl-[max(32px,env(safe-area-inset-left,0px))] sm:pr-[max(32px,env(safe-area-inset-right,0px))] backdrop-blur-xl select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-1 min-h-0 w-full max-w-6xl flex-col justify-between"
      >
        <div className="flex items-center justify-start">
          <button
            type="button"
            data-tv-autofocus="true"
            onClick={onClose}
            className="font-arcade inline-flex min-h-[44px] h-10 lg:h-11 landscape:min-h-[38px] landscape:h-9.5 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.06] px-4 text-xs lg:text-sm tracking-wider text-white/90 uppercase transition-colors hover:bg-white/12 hover:text-white cursor-pointer active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>ZURÜCK</span>
          </button>
        </div>

        <div className="my-auto mx-auto flex w-full max-w-4xl flex-col items-center gap-6 sm:gap-8 landscape:gap-3 px-2 sm:px-6 py-4 landscape:py-2">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="font-arcade text-[10px] sm:text-xs tracking-[0.24em] text-[#FBBF24]/85 uppercase">
              KONSOLE
            </span>
            <h2 className="font-arcade text-2xl sm:text-3xl lg:text-4xl landscape:text-xl tracking-wider text-white uppercase">
              EINSTELLUNGEN
            </h2>
          </div>

          <div className="grid w-full grid-cols-1 lg:grid-cols-2 gap-1 sm:gap-3 lg:gap-12 border-t border-white/12">
            <SettingToggleRow
              label="MUSIK & TON"
              description={soundEnabled ? 'Aktiviert' : 'Stummgeschaltet'}
              enabled={soundEnabled}
              onToggle={onToggleSound}
              icon={soundEnabled ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}
            />

            <SettingToggleRow
              label="HAPTIK & VIBRATION"
              description={vibrationEnabled ? 'Aktiviert' : 'Deaktiviert'}
              enabled={vibrationEnabled}
              onToggle={onToggleVibration}
              icon={<Vibrate className="h-6 w-6" />}
            />
          </div>

          {(onInstall || onApplyUpdate) && (
            <div className="flex w-full max-w-md flex-col sm:flex-row items-stretch justify-center gap-2.5 pt-1">
              {onInstall && (
                <OpenButton size="md" variant="outline-amber" fullWidth onClick={onInstall}>
                  <Download className="h-4 w-4 shrink-0" />
                  <span>APP INSTALLIEREN</span>
                </OpenButton>
              )}

              {onApplyUpdate && (
                <OpenButton size="md" variant="amber" fullWidth onClick={onApplyUpdate}>
                  <RefreshCw className="h-4 w-4 shrink-0" />
                  <span>UPDATE VERFÜGBAR (NEU LADEN)</span>
                </OpenButton>
              )}
            </div>
          )}

          <div className="w-full max-w-xs pt-2 landscape:pt-1">
            <OpenButton size="lg" variant="primary" onClick={onClose} fullWidth>
              FERTIG
            </OpenButton>
          </div>
        </div>

        <div aria-hidden="true" className="h-4 landscape:h-1" />
      </div>
    </div>
  );
}

export default SettingsSheet;
