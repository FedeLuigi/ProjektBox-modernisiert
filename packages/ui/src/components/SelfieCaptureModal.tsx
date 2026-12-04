import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RefreshCw, Upload } from 'lucide-react';
import { CinemaModalShell } from './cinema/CinemaModalShell';
import { OpenButton } from './OpenSubpageUI';

export interface SelfieCaptureModalProps {
  onCancel: () => void;
  onCapture: (imageDataUrl: string) => void;
}

const OUTPUT_SIZE = 160;
const JPEG_QUALITY = 0.74;

function cropCenterSquareToDataUrl(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  mirror: boolean
): string {
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const side = Math.min(srcWidth, srcHeight);
  const sx = (srcWidth - side) / 2;
  const sy = (srcHeight - side) / 2;

  ctx.save();
  if (mirror) {
    ctx.translate(OUTPUT_SIZE, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

/**
 * Kamera-Selfie-Studio: Nimmt ein quadratisches Kopffoto auf (inkl. Datei-/Kamera-Fallback),
 * damit der eigene Kopf direkt zum Avatar wird.
 */
export function SelfieCaptureModal({ onCancel, onCapture }: SelfieCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live-Kamera nicht verfügbar. Bitte Foto direkt auswählen.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 480 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraReady(true);
    } catch {
      setCameraError('Kein Kamerazugriff. Du kannst stattdessen ein Foto wählen.');
    }
  }, [stopStream]);

  useEffect(() => {
    if (!previewDataUrl) {
      void startCamera();
    }
    return () => {
      stopStream();
    };
  }, [previewDataUrl, startCamera, stopStream]);

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const dataUrl = cropCenterSquareToDataUrl(video, video.videoWidth, video.videoHeight, true);
    if (dataUrl) {
      stopStream();
      setPreviewDataUrl(dataUrl);
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const dataUrl = cropCenterSquareToDataUrl(img, img.width, img.height, false);
        if (dataUrl) {
          stopStream();
          setPreviewDataUrl(dataUrl);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConfirm = () => {
    if (!previewDataUrl) return;
    stopStream();
    onCapture(previewDataUrl);
  };

  const content = (
    <CinemaModalShell
      isOpen={true}
      title="SELFIE"
      accentWord="AUFNEHMEN"
      onClose={() => {
        stopStream();
        onCancel();
      }}
      maxWidthClass="max-w-md"
      zIndexClass="z-[70]"
    >
      <div className="flex w-full flex-col items-center gap-5 py-2 text-center">
        {/* Kreisförmige Kopf-Vorschau */}
        <div className="relative flex h-56 w-56 sm:h-64 sm:w-64 items-center justify-center overflow-hidden rounded-full border-2 border-[#E50914]/80 bg-black shadow-[0_0_40px_rgba(229,9,20,0.28)]">
          {previewDataUrl ? (
            <img
              src={previewDataUrl}
              alt="Selfie Vorschau"
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover -scale-x-100 transition-opacity duration-200 ${
                  cameraReady ? 'opacity-100' : 'opacity-0'
                }`}
              />
              {!cameraReady && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-5 text-center">
                  <Camera className="h-8 w-8 text-white/45" aria-hidden="true" />
                  <span className="text-xs font-medium text-white/60">
                    {cameraError || 'Kamera wird gestartet…'}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="user"
          onChange={handleFileSelected}
          className="hidden"
        />

        <div className="flex w-full flex-col gap-2.5">
          {previewDataUrl ? (
            <div className="flex w-full items-center gap-2.5">
              <OpenButton
                size="md"
                variant="secondary"
                onClick={() => setPreviewDataUrl(null)}
                className="flex-1 min-h-[46px]"
              >
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>NEU</span>
              </OpenButton>
              <OpenButton
                size="md"
                variant="primary"
                onClick={handleConfirm}
                className="flex-[1.5] min-h-[46px]"
              >
                <span>ALS KOPF NUTZEN</span>
              </OpenButton>
            </div>
          ) : (
            <>
              {cameraReady && (
                <OpenButton
                  size="lg"
                  variant="primary"
                  fullWidth
                  onClick={handleTakePhoto}
                  className="min-h-[48px]"
                >
                  <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>FOTO MACHEN</span>
                </OpenButton>
              )}

              <OpenButton
                size="md"
                variant={cameraReady ? 'secondary' : 'primary'}
                fullWidth
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[46px]"
              >
                <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{cameraReady ? 'FOTO AUSWÄHLEN' : 'FOTO / KAMERA ÖFFNEN'}</span>
              </OpenButton>
            </>
          )}
        </div>
      </div>
    </CinemaModalShell>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
}

export default SelfieCaptureModal;
