import { useId, type ReactNode } from 'react';
import { Bot, Download, RefreshCw, Vibrate, Volume2, VolumeX } from 'lucide-react';
import { CinemaModalShell } from './cinema/CinemaModalShell';
import { OpenButton } from './OpenSubpageUI';

interface SettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  vibrationEnabled: boolean;
  onToggleVibration: (enabled: boolean) => void;
  onOpenSimulation?: () => void;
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
    <div className="flex w-full items-center justify-between gap-4 border-b border-white/10 py-4 landscape:py-2.5">
      <div className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden="true"
          className={`shrink-0 transition-colors ${
            enabled ? 'text-white' : 'text-white/40'
          }`}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div
            id={labelId}
            className="text-sm sm:text-base font-semibold tracking-wider text-white uppercase"
          >
            {label}
          </div>
          <div className="text-xs sm:text-sm text-white/55 truncate">{description}</div>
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
          className={`relative inline-flex h-8 w-14 items-center rounded-full border transition-colors group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-white ${
            enabled
              ? 'border-[#FF4D57]/60 bg-[#E50914] shadow-[0_0_16px_rgba(229,9,20,0.38)]'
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
 * Einstellungen für Audio, Haptik & App-Installation im einheitlichen Cinema-Modal.
 */
export function SettingsSheet({
  isOpen,
  onClose,
  soundEnabled,
  onToggleSound,
  vibrationEnabled,
  onToggleVibration,
  onOpenSimulation,
  onInstall,
  onApplyUpdate,
}: SettingsSheetProps) {
  return (
    <CinemaModalShell
      isOpen={isOpen}
      title="EINSTELLUNGEN"
      subtitle="Audio, Haptik & App-Steuerung"
      maxWidthClass="max-w-3xl"
      onClose={onClose}
      footer={
        <div className="mx-auto flex w-full max-w-xs justify-center">
          <OpenButton size="lg" variant="primary" onClick={onClose} fullWidth>
            FERTIG
          </OpenButton>
        </div>
      }
    >
      <div className="flex w-full flex-col gap-6 sm:gap-8 landscape:gap-4">
        <div className="grid w-full grid-cols-1 lg:grid-cols-2 gap-1 sm:gap-3 lg:gap-10 border-t border-white/10">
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

        {(onOpenSimulation || onInstall || onApplyUpdate) && (
          <div className="flex w-full flex-col sm:flex-row flex-wrap items-stretch gap-3">
            {onOpenSimulation && (
              <OpenButton
                size="md"
                variant="secondary"
                onClick={() => {
                  onClose();
                  onOpenSimulation();
                }}
              >
                <Bot className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                <span>BOT-TESTDURCHLAUF STARTEN</span>
              </OpenButton>
            )}

            {onInstall && (
              <OpenButton size="md" variant="secondary" onClick={onInstall}>
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>APP INSTALLIEREN</span>
              </OpenButton>
            )}

            {onApplyUpdate && (
              <OpenButton size="md" variant="rose" onClick={onApplyUpdate}>
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>UPDATE VERFÜGBAR (NEU LADEN)</span>
              </OpenButton>
            )}
          </div>
        )}
      </div>
    </CinemaModalShell>
  );
}

export default SettingsSheet;
