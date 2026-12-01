import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraOff, Flashlight, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';
import jsQR from 'jsqr';
import { parseLobbyCode, triggerHapticFeedback } from '@projektbox/ui';

const CAMERA_CONSENT_KEY = 'projektbox_camera_granted';

interface InlineQrScannerProps {
  onScanSuccess: (code: string) => void;
}

interface ZoomCapabilities {
  min: number;
  max: number;
  step: number;
  supported: boolean;
}

export function InlineQrScanner({ onScanSuccess }: InlineQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const onScanSuccessRef = useRef(onScanSuccess);
  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  const [hasScanned, setHasScanned] = useState(false);
  const [errorType, setErrorType] = useState<
    'none' | 'permission_denied' | 'no_camera' | 'unsupported' | 'generic'
  >('none');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const [zoom, setZoom] = useState(1);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [zoomCaps, setZoomCaps] = useState<ZoomCapabilities>({
    min: 1,
    max: 3,
    step: 0.1,
    supported: false,
  });

  const applyZoom = useCallback(
    async (nextRaw: number) => {
      const clamped = Math.min(zoomCaps.max, Math.max(zoomCaps.min, Number(nextRaw.toFixed(2))));
      setZoom(clamped);

      const track = videoTrackRef.current;
      if (track && zoomCaps.supported) {
        try {
          await track.applyConstraints({
            advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
          });
        } catch {
          // Fallback auf CSS-Zoom bleibt aktiv, falls Browser Constraint ablehnt
        }
      }
    },
    [zoomCaps]
  );

  useEffect(() => {
    let active = true;

    const stopCamera = () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      videoTrackRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const startScanningLoop = () => {
      let detector: any = null;
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
        } catch {
          detector = null;
        }
      }

      const scanFrame = async () => {
        if (!active) return;
        const video = videoRef.current;
        if (!video || video.readyState !== video.HAVE_ENOUGH_DATA) {
          animFrameRef.current = requestAnimationFrame(scanFrame);
          return;
        }

        let detectedCode: string | null = null;

        if (detector) {
          try {
            const barcodes = await detector.detect(video);
            if (barcodes && barcodes.length > 0) {
              detectedCode = parseLobbyCode(barcodes[0].rawValue);
            }
          } catch {
            detector = null;
          }
        }

        if (!detectedCode) {
          let canvas = canvasRef.current;
          if (!canvas) {
            canvas = document.createElement('canvas');
            canvasRef.current = canvas;
          }

          const width = video.videoWidth;
          const height = video.videoHeight;
          if (width > 0 && height > 0) {
            canvas.width = Math.min(width, 640);
            canvas.height = Math.min(height, 480);
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const qrResult = jsQR(imgData.data, canvas.width, canvas.height, {
                inversionAttempts: 'attemptBoth',
              });
              if (qrResult && qrResult.data) {
                detectedCode = parseLobbyCode(qrResult.data);
              }
            }
          }
        }

        if (detectedCode) {
          setHasScanned(true);
          triggerHapticFeedback(25);
          stopCamera();
          onScanSuccessRef.current(detectedCode);
          return;
        }

        animFrameRef.current = requestAnimationFrame(scanFrame);
      };

      animFrameRef.current = requestAnimationFrame(scanFrame);
    };

    async function startCamera() {
      try {
        setErrorType('none');
        setErrorMessage(null);
        setIsInitializing(true);

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setErrorType('unsupported');
          setErrorMessage('Dein Browser unterstützt keinen direkten Kamera-Zugriff.');
          setIsInitializing(false);
          return;
        }

        if (navigator.permissions?.query) {
          try {
            const perm = await navigator.permissions.query({
              name: 'camera' as PermissionName,
            });
            if (perm.state === 'denied') {
              try {
                localStorage.removeItem(CAMERA_CONSENT_KEY);
              } catch {
                // ignore
              }
              setErrorType('permission_denied');
              setErrorMessage(
                'Kamera ist blockiert. Erlaube sie einmalig in den Browser-Einstellungen oder nutze unten den 4-stelligen Code.'
              );
              setIsInitializing(false);
              return;
            }
          } catch {
            // Safari wirft bei permissions.query('camera') ggf. TypeError -> normal mit getUserMedia fortfahren
          }
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        try {
          localStorage.setItem(CAMERA_CONSENT_KEY, 'true');
        } catch {
          // ignore
        }

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0] || null;
        videoTrackRef.current = videoTrack;

        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min: number; max: number; step?: number };
            torch?: boolean;
          };
          if (caps?.torch) {
            setTorchSupported(true);
          }
          if (caps?.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > caps.zoom.min) {
            const minZ = Math.max(1, caps.zoom.min || 1);
            const maxZ = Math.min(5, caps.zoom.max);
            setZoomCaps({
              min: minZ,
              max: maxZ,
              step: caps.zoom.step || 0.1,
              supported: true,
            });
            setZoom(minZ);
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          await videoRef.current.play();
        }

        setIsInitializing(false);
        startScanningLoop();
      } catch (err: any) {
        if (!active) return;
        setIsInitializing(false);

        if (
          err.name === 'NotAllowedError' ||
          err.name === 'PermissionDeniedError' ||
          err.message?.includes('Permission')
        ) {
          setErrorType('permission_denied');
          setErrorMessage(
            'Kamera-Zugriff wurde verweigert. Bitte erlaube den Kamera-Zugriff oder gib den Code manuell ein.'
          );
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          setErrorType('no_camera');
          setErrorMessage('Keine Kamera gefunden. Du kannst den Code manuell eingeben.');
        } else {
          setErrorType('generic');
          setErrorMessage('Kamera konnte nicht gestartet werden.');
        }
      }
    }

    void startCamera();

    return () => {
      active = false;
      stopCamera();
    };
  }, [retryTick]);

  const toggleTorch = async () => {
    const track = videoTrackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore if unsupported
    }
  };

  const getTouchDistance = (touches: React.TouchList) => {
    const t0 = touches[0];
    const t1 = touches[1];
    if (!t0 || !t1) return 0;
    return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        dist: getTouchDistance(e.touches),
        zoom,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dist = getTouchDistance(e.touches);
      if (pinchStartRef.current.dist > 0) {
        const ratio = dist / pinchStartRef.current.dist;
        void applyZoom(pinchStartRef.current.zoom * ratio);
      }
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
  };

  if (errorType !== 'none') {
    return (
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-5 text-center">
        <CameraOff className="h-9 w-9 text-[#FDA4AF]" />
        <p className="text-xs sm:text-sm text-white/75 leading-relaxed">{errorMessage}</p>
        <button
          type="button"
          onClick={() => setRetryTick((t) => t + 1)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.09] px-4 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.17] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>KAMERA ERNEUT STARTEN</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-2.5 text-center">
      {/* Sucher mit Cinema-Klammern, Pinch-to-Zoom & optionaler Taschenlampe */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="qr-scanner-landscape relative w-full max-w-[min(240px,34dvh)] sm:max-w-[min(270px,36dvh)] aspect-square overflow-hidden rounded-2xl border border-white/15 bg-[#090A0F] shadow-[0_20px_50px_rgba(0,0,0,0.55)] flex items-center justify-center touch-none"
      >
        <video
          ref={videoRef}
          style={!zoomCaps.supported ? { transform: `scale(${zoom})` } : undefined}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-100"
          muted
          playsInline
        />

        <div className="relative z-10 w-[64%] h-[64%] pointer-events-none flex items-center justify-center">
          <span aria-hidden="true" className="absolute top-0 left-0 h-6 w-6 rounded-tl-lg border-t-[3px] border-l-[3px] border-[#E50914]" />
          <span aria-hidden="true" className="absolute top-0 right-0 h-6 w-6 rounded-tr-lg border-t-[3px] border-r-[3px] border-[#E50914]" />
          <span aria-hidden="true" className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-lg border-b-[3px] border-l-[3px] border-[#E50914]" />
          <span aria-hidden="true" className="absolute bottom-0 right-0 h-6 w-6 rounded-br-lg border-b-[3px] border-r-[3px] border-[#E50914]" />
          {hasScanned && (
            <span className="font-arcade rounded-full bg-emerald-500 px-4 py-1.5 text-xs text-white uppercase shadow-lg">
              GEFUNDEN!
            </span>
          )}
        </div>

        {torchSupported && !isInitializing && (
          <button
            type="button"
            onClick={() => void toggleTorch()}
            aria-label={torchOn ? 'Taschenlampe ausschalten' : 'Taschenlampe einschalten'}
            className={`absolute right-2.5 bottom-2.5 z-20 flex h-10 w-10 items-center justify-center rounded-full border transition-colors cursor-pointer ${
              torchOn
                ? 'border-[#E50914] bg-[#E50914] text-white'
                : 'border-white/20 bg-[#090A0F]/75 text-white/85 hover:bg-[#090A0F]'
            }`}
          >
            <Flashlight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {isInitializing && (
          <div className="font-arcade absolute inset-0 bg-[#090A0F]/85 flex items-center justify-center text-xs text-white/80 uppercase tracking-wider">
            KAMERA STARTET...
          </div>
        )}
      </div>

      {/* Kompakter Zoom-Regler */}
      <div className="flex w-full max-w-[260px] items-center gap-2 px-1">
        <button
          type="button"
          onClick={() => void applyZoom(zoom - 0.25)}
          disabled={zoom <= zoomCaps.min}
          aria-label="Herauszoomen"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-white/85 hover:bg-white/15 disabled:opacity-35 cursor-pointer active:scale-95"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>

        <input
          type="range"
          min={zoomCaps.min}
          max={zoomCaps.max}
          step={zoomCaps.step}
          value={zoom}
          onChange={(e) => void applyZoom(parseFloat(e.target.value))}
          aria-label="Kamera-Zoom"
          className="h-1.5 flex-1 cursor-pointer accent-[#E50914]"
        />

        <button
          type="button"
          onClick={() => void applyZoom(zoom + 0.25)}
          disabled={zoom >= zoomCaps.max}
          aria-label="Hereinzoomen"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-white/85 hover:bg-white/15 disabled:opacity-35 cursor-pointer active:scale-95"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>

        <span className="font-arcade w-9 text-right text-[11px] text-white/65 tabular-nums">
          {zoom.toFixed(1)}×
        </span>
      </div>
    </div>
  );
}
