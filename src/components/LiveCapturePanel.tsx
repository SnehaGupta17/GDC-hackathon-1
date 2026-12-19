/**
 * @fileoverview Anti-Fake Live Camera Capture & Judge Demo Mode Upload Panel
 *
 * Feature Description:
 * Implements strictly on-demand Anti-Fake Live Capture Mode using an in-app HTML5 video
 * viewfinder powered by useLiveCamera. The camera stays completely off on load, on tab
 * switch, and after retake/reset until the citizen explicitly clicks 'Open Live Camera'.
 * Prefers the rear camera on mobile with automatic webcam fallback on desktop, sets
 * playsInline and muted on <video>, and immediately stops all MediaStream tracks on
 * capture, on clicking 'Close Camera', on toggling Judge Demo Mode ON, on tab switch,
 * and on unmount. Disables gallery uploads by default; when Judge Demo Mode is ON,
 * shows a dedicated sample upload picker that runs through the identical compressed
 * HTML5 canvas watermark pipeline (max 800px width, 0.7 JPEG quality, tagged 'DEMO SAMPLE').
 * Preview controls include 'Retake Photo' and a compact 'Download Watermarked Photo' button.
 *
 * Use Cases:
 * 1. Capturing real-time civic photos on-site stamped with 'LIVE VERIFIED' + GPS + timestamp.
 * 2. Handling denied or unavailable camera permissions with a clear inline message pointing
 *    directly to the 'Judge Demo Mode (Sample Upload)' toggle.
 * 3. Allowing judges to test sample civic images indoors tagged 'DEMO SAMPLE'.
 * 4. Downloading the compressed watermarked JPEG directly for PMC/PCMC WhatsApp helplines.
 */

import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  RotateCcw,
  ShieldCheck,
  Upload,
  VideoOff,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  getLocalizedLocalityName,
  getLocalizedVerificationMode,
  toDevanagariDigits,
} from '../i18n/translations.ts';
import { useLiveCamera } from '../hooks/useLiveCamera.ts';
import type {
  CapturedEvidence,
  GpsCoordinates,
  LocationSource,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import {
  downloadWatermarkedPhoto,
  renderWatermarkedCanvas,
  watermarkUploadedImageFile,
} from '../utils/watermarkCanvas.ts';

/** Props for the LiveCapturePanel component. */
export interface LiveCapturePanelProps {
  isTabActive: boolean;
  isJudgeDemoMode: boolean;
  localityName: string;
  locationSource: LocationSource;
  coordinates: GpsCoordinates | null;
  capturedEvidence: CapturedEvidence | null;
  photoValidationError: string | null;
  onEvidenceCaptured: (evidence: CapturedEvidence | null) => void;
  onEnableJudgeDemoMode: () => void;
}

/**
 * Renders the on-demand live camera card, watermarked preview with download/retake controls,
 * and conditional Judge Demo Mode upload picker.
 *
 * @param props - Active tab status, demo mode flag, location context, validation state, and callbacks.
 */
export function LiveCapturePanel({
  isTabActive,
  isJudgeDemoMode,
  localityName,
  locationSource,
  coordinates,
  capturedEvidence,
  photoValidationError,
  onEvidenceCaptured,
  onEnableJudgeDemoMode,
}: LiveCapturePanelProps) {
  const { lang, t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  // Cleanly stop all MediaStream tracks when switching tabs, capturing, or toggling Judge Demo Mode ON
  const shouldAllowCamera = isTabActive && !capturedEvidence && !isJudgeDemoMode;
  const {
    videoRef,
    status: cameraStatus,
    errorMessage: cameraError,
    cameraLabel,
    startCamera,
    stopCamera,
  } = useLiveCamera(shouldAllowCamera);

  /**
   * Captures the active live video frame, scales & burns the LIVE VERIFIED GPS/timestamp
   * watermark onto the HTML5 canvas, and shuts down camera tracks immediately.
   */
  function handleCaptureLiveFrame(): void {
    logFunctionCall('LiveCapturePanel', 'handleCaptureLiveFrame', {
      localityName,
      hasCoordinates: Boolean(coordinates),
      cameraStatus,
    });

    const videoEl = videoRef.current;
    if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      setCaptureError(t.camera.captureFrameFailed);
      return;
    }

    setCaptureError(null);
    setIsProcessingImage(true);
    try {
      const evidence = renderWatermarkedCanvas(
        videoEl,
        videoEl.videoWidth,
        videoEl.videoHeight,
        localityName,
        coordinates,
        'LIVE VERIFIED',
        locationSource
      );
      stopCamera();
      onEvidenceCaptured(evidence);
    } catch (err) {
      setCaptureError(
        err instanceof Error ? err.message : 'Unable to capture live frame from camera.'
      );
    } finally {
      setIsProcessingImage(false);
    }
  }

  /**
   * Processes a sample image selected in Judge Demo Mode through the identical compressed
   * canvas watermark pipeline tagged as DEMO SAMPLE.
   *
   * @param event - File input change event.
   */
  async function handleDemoFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    logFunctionCall('LiveCapturePanel', 'handleDemoFileChange', {
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      localityName,
    });

    setCaptureError(null);
    setIsProcessingImage(true);
    try {
      stopCamera();
      const evidence = await watermarkUploadedImageFile(
        file,
        localityName,
        coordinates,
        locationSource
      );
      onEvidenceCaptured(evidence);
    } catch (err) {
      setCaptureError(
        err instanceof Error ? err.message : 'Unable to process uploaded sample image.'
      );
    } finally {
      setIsProcessingImage(false);
    }
  }

  /**
   * Clears the current watermarked photo and returns to the off-by-default 'Open Live Camera'
   * card (or back to the upload picker when Judge Demo Mode is ON) without auto-starting camera.
   */
  function handleRetake(): void {
    logFunctionCall('LiveCapturePanel', 'handleRetake', { isJudgeDemoMode });
    setCaptureError(null);
    stopCamera();
    onEvidenceCaptured(null);
  }

  /**
   * Downloads the compressed watermarked JPEG photo so citizens can share it on PMC WhatsApp.
   */
  function handleDownloadPhoto(): void {
    if (!capturedEvidence) {
      return;
    }
    logFunctionCall('LiveCapturePanel', 'handleDownloadPhoto', {
      verificationMode: capturedEvidence.metadata.verificationMode,
      localityName: capturedEvidence.metadata.localityName,
    });
    downloadWatermarkedPhoto(capturedEvidence);
  }

  /**
   * Opens the live camera stream strictly on user click.
   */
  function handleOpenCamera(): void {
    logFunctionCall('LiveCapturePanel', 'handleOpenCamera');
    setCaptureError(null);
    void startCamera();
  }

  return (
    <section
      aria-labelledby="evidence-capture-heading"
      className={`bg-white border rounded-2xl p-4 sm:p-5 space-y-4 transition-colors ${
        photoValidationError ? 'border-amber-400' : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="evidence-capture-heading"
            className="text-base font-semibold text-slate-900"
          >
            {t.camera.sectionTitle}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isJudgeDemoMode ? t.camera.demoSampleWatermarkHint : t.camera.strictOnDemandTag}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
          <ShieldCheck
            className={`w-4 h-4 ${isJudgeDemoMode ? 'text-amber-600' : 'text-emerald-600'}`}
          />
          <span>
            {isJudgeDemoMode ? t.camera.demoSampleModeBadge : t.camera.liveCaptureOnlyBadge}
          </span>
        </span>
      </div>

      {/* State A: Watermarked compressed JPEG preview */}
      {capturedEvidence ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
            <img
              src={capturedEvidence.dataUrl}
              alt={`${t.camera.watermarkAlt} — ${getLocalizedLocalityName(
                capturedEvidence.metadata.localityName,
                lang
              )}`}
              referrerPolicy="no-referrer"
              className="w-full h-auto max-h-[380px] object-contain mx-auto block"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  capturedEvidence.metadata.verificationMode === 'LIVE VERIFIED'
                    ? 'text-emerald-600'
                    : 'text-amber-600'
                }`}
              />
              <span>
                <strong className="font-semibold text-slate-900">
                  {getLocalizedVerificationMode(capturedEvidence.metadata.verificationMode, lang)}
                </strong>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-semibold text-slate-800">
                  {(capturedEvidence.metadata.locationSource ??
                    (capturedEvidence.metadata.coordinates ? 'GPS LOCKED' : 'MANUAL LOCALITY')) ===
                  'GPS LOCKED'
                    ? t.location.gpsLockedBadge
                    : t.location.manualLocalityBadge}
                </span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono tabular-nums">
                  {lang === 'mr'
                    ? toDevanagariDigits(
                        `${capturedEvidence.metadata.displayDate}, ${capturedEvidence.metadata.displayTime}`
                      )
                    : `${capturedEvidence.metadata.displayDate}, ${capturedEvidence.metadata.displayTime}`}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPhoto}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>{t.camera.downloadWatermarkedPhoto}</span>
              </button>

              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t.camera.retakePhoto}</span>
              </button>
            </div>
          </div>
        </div>
      ) : isJudgeDemoMode ? (
        /* State B: Judge Demo Mode Upload Picker (camera cleanly stopped) */
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-white border border-amber-200 flex items-center justify-center">
            <Upload className="w-6 h-6 text-amber-700" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <p className="text-sm font-semibold text-slate-900">
              {t.camera.demoModeActiveTitle}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              {t.camera.demoModeActiveBody}
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleDemoFileChange}
            className="hidden"
            aria-label={t.camera.uploadSamplePhoto}
          />

          <button
            type="button"
            disabled={isProcessingImage}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-amber-950 bg-white hover:bg-amber-100 border border-amber-300 rounded-xl transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>{isProcessingImage ? t.camera.stampingPhoto : t.camera.uploadSamplePhoto}</span>
          </button>
        </div>
      ) : (
        /* State C: Strictly On-Demand Live Camera Activation Card & Viewfinder */
        <div className="space-y-3">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-900 border border-slate-200 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                cameraStatus === 'active' ? 'block' : 'hidden'
              }`}
            />

            {cameraStatus === 'active' && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 py-3 flex items-center justify-between text-xs text-white">
                <span className="truncate max-w-[65%]">
                  {cameraLabel || t.camera.cameraActiveLive} ·{' '}
                  {localityName
                    ? getLocalizedLocalityName(localityName, lang)
                    : t.location.detectingGpsBadge}
                </span>
                <span className="font-mono text-[11px] text-emerald-300 font-semibold whitespace-nowrap">
                  {t.camera.cameraActiveLive}
                </span>
              </div>
            )}

            {cameraStatus === 'starting' && (
              <div className="text-center px-6 py-8 text-slate-200 space-y-2">
                <Camera className="w-8 h-8 mx-auto text-blue-400" />
                <p className="text-sm font-medium">{t.camera.startingCamera}</p>
              </div>
            )}

            {cameraStatus === 'idle' && (
              <div className="text-center px-6 py-8 text-slate-200 space-y-3 max-w-sm">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center">
                  <Camera className="w-6 h-6 text-slate-100" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    {t.camera.idleHeadline}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {t.camera.idleBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenCamera}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.camera.openLiveCamera}</span>
                </button>
              </div>
            )}

            {cameraStatus === 'error' && (
              <div className="text-center px-5 py-6 text-slate-100 space-y-3 max-w-md">
                <div className="mx-auto w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
                  <VideoOff className="w-5 h-5 text-amber-300" />
                </div>
                <p className="text-sm font-semibold text-white">
                  {t.camera.cameraUnavailable}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {cameraError}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleOpenCamera}
                    className="min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl transition-colors whitespace-nowrap"
                  >
                    {t.camera.openLiveCamera}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logFunctionCall('LiveCapturePanel', 'enableDemoFromCameraError');
                      onEnableJudgeDemoMode();
                    }}
                    className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap"
                  >
                    {t.footer.judgeDemoToggleLabel}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Active camera controls: Capture Live Photo + Close Camera */}
          {cameraStatus === 'active' && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={isProcessingImage}
                onClick={handleCaptureLiveFrame}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>{isProcessingImage ? t.camera.stampingPhoto : t.camera.captureLivePhoto}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  logFunctionCall('LiveCapturePanel', 'handleCloseCameraClick');
                  stopCamera();
                }}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap"
              >
                {t.camera.closeCamera}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Inline Photo-Required Validation Notice */}
      {photoValidationError && !capturedEvidence && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{photoValidationError}</span>
        </div>
      )}

      {/* Capture / Decode Error Notice */}
      {captureError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{captureError}</span>
        </div>
      )}
    </section>
  );
}
