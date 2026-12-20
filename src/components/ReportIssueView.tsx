/**
 * @fileoverview 'Report Issue' Tab Orchestration View for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Orchestrates the complete mobile-first civic grievance intake workflow:
 * 1. Strictly on-demand Anti-Fake Live Capture viewfinder (or Judge Demo Mode upload)
 *    with compressed HTML5 GPS + timestamp watermarking (max 800px width, 0.7 JPEG).
 * 2. GPS-First automatic location detection (no static default) with Haversine Pune PMC /
 *    PCMC ward matching, optional Nominatim street enrichment, manual fallback dropdown,
 *    and instant watermark re-stamping if location changes after capture.
 * 3. Multilingual description textarea + Marathi/Hindi/English SpeechRecognition dictation.
 * 4. Mandatory 24-Hour Confirmation Gate right above 'Verify & Route Complaint' (disables
 *    submit and shows a calm patience notice when unchecked).
 * 5. Calls the server-side Gemini multimodal Spoof Guard & MSEDCL/PCMC/PMC Router endpoint,
 *    blocking spoofed/AI-generated/unrelated photos without saving a ticket, and auto-saving
 *    verified grievances in localStorage synced with the active location source, ward, and
 *    coordinates (or null when manual).
 *
 * Use Cases:
 * 1. End-to-end citizen civic complaint capture, GPS ward locking or manual fallback,
 *    24-hour gate confirmation, spoof verification, and verified MSEDCL / PCMC / PMC dispatch.
 * 2. Responsive layout expanding from single-column mobile to balanced two-column desktop
 *    with a full-width verified resolution & action-launcher workspace below.
 */

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Send } from 'lucide-react';
import { findLocalityByName } from '../config/appConfig.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useGeolocation } from '../hooks/useGeolocation.ts';
import { getLocalizedLocalityName } from '../i18n/translations.ts';
import {
  ComplaintApiError,
  submitComplaintForVerification,
} from '../services/complaintApi.ts';
import type {
  AuthenticityRejectionResult,
  CapturedEvidence,
  CivicComplaintRecord,
  LocationSource,
  VoiceLanguageCode,
} from '../types/complaint.ts';
import { computeTierDeadlineIso } from '../utils/clusterDetection.ts';
import { generateComplaintTicketId } from '../utils/complaintStorage.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { reWatermarkCapturedEvidence } from '../utils/watermarkCanvas.ts';
import { LiveCapturePanel } from './LiveCapturePanel.tsx';
import { LocationSelector } from './LocationSelector.tsx';
import { MultilingualInputPanel } from './MultilingualInputPanel.tsx';
import { RoutingResultCard } from './RoutingResultCard.tsx';
import {
  WaitConfirmationGate,
  WaitConfirmationPatienceNotice,
} from './WaitConfirmationGate.tsx';

/** Props for the ReportIssueView component. */
export interface ReportIssueViewProps {
  isTabActive: boolean;
  isJudgeDemoMode: boolean;
  onEnableJudgeDemoMode: () => void;
  onComplaintSubmitted: (record: CivicComplaintRecord) => void;
  onNavigateToTracker: () => void;
}

/**
 * Renders the complete 'Report Issue' tab intake flow, GPS-first ward matching with manual
 * fallback, mandatory 24-hour confirmation gate, and verified MSEDCL/PCMC/PMC routing output.
 *
 * @param props - Tab active state, Judge Demo Mode controls, and persistence callbacks.
 */
export function ReportIssueView({
  isTabActive,
  isJudgeDemoMode,
  onEnableJudgeDemoMode,
  onComplaintSubmitted,
  onNavigateToTracker,
}: ReportIssueViewProps) {
  const { lang, t } = useLanguage();
  const {
    coordinates: gpsCoordinates,
    matchedLocality,
    streetLabel,
    isResolvingStreet,
    status: gpsStatus,
    errorMessage: gpsError,
    fixRevision,
    refreshLocation,
  } = useGeolocation();

  const resultSectionRef = useRef<HTMLDivElement | null>(null);
  const lastHandledFixRevisionRef = useRef<number>(0);

  // GPS-first location state: NO static default locality on initial load
  const [isManualMode, setIsManualMode] = useState<boolean>(false);
  const [wasManuallySwitched, setWasManuallySwitched] = useState<boolean>(false);
  const [manualLocalityName, setManualLocalityName] = useState<string>('');
  const [isRestampingPhoto, setIsRestampingPhoto] = useState<boolean>(false);

  const [capturedEvidence, setCapturedEvidence] = useState<CapturedEvidence | null>(null);
  // Dual-frame React state: sharp un-watermarked frame for Gemini spoof audit vs. compressed watermarked thumbnail for UI/storage
  const [forensicImage, setForensicImage] = useState<string | null>(null);
  const [watermarkedThumbnail, setWatermarkedThumbnail] = useState<string | null>(null);
  // Default voice language follows active UI language ('mr' -> 'mr-IN', 'en' -> 'en-IN'), with manual override allowed
  const [languageCode, setLanguageCode] = useState<VoiceLanguageCode>(() =>
    lang === 'mr' ? 'mr-IN' : 'en-IN'
  );
  const [complaintText, setComplaintText] = useState<string>('');
  const [hasConfirmedWait24h, setHasConfirmedWait24h] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Cleanly separated validation states so photo checks pair smoothly with the 24h checkbox gate
  const [photoValidationError, setPhotoValidationError] = useState<string | null>(null);
  const [descriptionValidationError, setDescriptionValidationError] = useState<string | null>(null);

  const [apiError, setApiError] = useState<{ message: string; code: string } | null>(null);
  const [authenticityRejection, setAuthenticityRejection] =
    useState<AuthenticityRejectionResult | null>(null);
  const [latestRecord, setLatestRecord] = useState<CivicComplaintRecord | null>(null);

  // Automatically sync speech recognition language whenever the global UI language dropdown changes
  useEffect(() => {
    const syncedVoiceLang: VoiceLanguageCode = lang === 'mr' ? 'mr-IN' : 'en-IN';
    logFunctionCall('ReportIssueView', 'syncVoiceLanguageToUiLang', {
      uiLang: lang,
      syncedVoiceLang,
    });
    setLanguageCode(syncedVoiceLang);
  }, [lang]);

  // Whenever a fresh GPS fix succeeds (initial or after tapping 'Refresh GPS'), switch cleanly to GPS LOCKED
  useEffect(() => {
    if (fixRevision > lastHandledFixRevisionRef.current && gpsStatus === 'acquired' && matchedLocality) {
      lastHandledFixRevisionRef.current = fixRevision;
      logFunctionCall('ReportIssueView', 'onFreshGpsLock', {
        fixRevision,
        matchedLocality: matchedLocality.locality.name,
        wardLabel: matchedLocality.locality.wardLabel,
      });
      setIsManualMode(false);
      setWasManuallySwitched(false);
    }
  }, [fixRevision, gpsStatus, matchedLocality]);

  // If Judge Demo Mode is toggled back OFF, clear any unsubmitted 'DEMO SAMPLE' photo
  useEffect(() => {
    if (!isJudgeDemoMode && capturedEvidence?.metadata.verificationMode === 'DEMO SAMPLE') {
      logFunctionCall('ReportIssueView', 'clearUnsubmittedDemoSamplePhoto', {
        reason: 'Judge Demo Mode toggled OFF',
      });
      setCapturedEvidence(null);
      setForensicImage(null);
      setWatermarkedThumbnail(null);
      setPhotoValidationError(null);
      setAuthenticityRejection(null);
    }
  }, [isJudgeDemoMode, capturedEvidence]);

  // Derived active location state used across Watermark, Gemini API, Portal Routing & Saved Tickets
  const isGpsLocked =
    !isManualMode &&
    gpsStatus === 'acquired' &&
    Boolean(matchedLocality && gpsCoordinates && Number.isFinite(gpsCoordinates.latitude));

  const activeLocationSource: LocationSource = isGpsLocked ? 'GPS LOCKED' : 'MANUAL LOCALITY';
  const activeLocalityConfig = isGpsLocked
    ? matchedLocality!.locality
    : findLocalityByName(manualLocalityName) ?? null;
  const activeLocalityName = activeLocalityConfig?.name ?? '';
  const activeWardLabel = activeLocalityConfig?.wardLabel ?? '';
  const activeCoordinates = isGpsLocked ? gpsCoordinates : null;
  const activeStreetLabel = isGpsLocked ? streetLabel : null;

  // Detect if a photo was already captured before the user changed location (via Refresh GPS or manual select)
  const stampedLocality = capturedEvidence?.metadata.localityName ?? '';
  const stampedSource: LocationSource =
    capturedEvidence?.metadata.locationSource ??
    (capturedEvidence?.metadata.coordinates ? 'GPS LOCKED' : 'MANUAL LOCALITY');
  const stampedCoords = capturedEvidence?.metadata.coordinates ?? null;
  const coordsDriftedSignificantly = Boolean(
    isGpsLocked &&
      activeCoordinates &&
      stampedCoords &&
      (Math.abs(activeCoordinates.latitude - stampedCoords.latitude) > 0.0005 ||
        Math.abs(activeCoordinates.longitude - stampedCoords.longitude) > 0.0005)
  );
  const isPhotoLocationMismatch = Boolean(
    capturedEvidence &&
      activeLocalityName &&
      (stampedLocality !== activeLocalityName ||
        stampedSource !== activeLocationSource ||
        coordsDriftedSignificantly)
  );
  const stampedLocationSummary = capturedEvidence
    ? `${
        stampedLocality
          ? getLocalizedLocalityName(stampedLocality, lang)
          : t.location.detectingGpsBadge
      } (${
        stampedSource === 'GPS LOCKED'
          ? t.location.gpsLockedBadge
          : t.location.manualLocalityBadge
      })`
    : null;

  /**
   * Switches Section 2 into Manual Fallback Mode when the user clicks 'GPS inaccurate? Select manually'.
   */
  function handleSwitchToManual(): void {
    logFunctionCall('ReportIssueView', 'handleSwitchToManual', {
      hadGpsMatch: Boolean(matchedLocality),
    });
    setIsManualMode(true);
    setWasManuallySwitched(true);
    if (!manualLocalityName && matchedLocality) {
      setManualLocalityName(matchedLocality.locality.name);
    }
  }

  /**
   * Triggers a fresh GPS acquisition and switches back toward GPS-first mode.
   */
  function handleRefreshGps(): void {
    logFunctionCall('ReportIssueView', 'handleRefreshGps');
    setIsManualMode(false);
    setWasManuallySwitched(false);
    refreshLocation();
  }

  /**
   * Re-stamps an already captured photo cleanly from its unwatermarked in-memory frame
   * so the photo's watermark banner stays aligned with the newly active locality/ward.
   */
  async function handleRestampWatermark(): Promise<void> {
    if (!capturedEvidence || !activeLocalityName) {
      return;
    }
    logFunctionCall('ReportIssueView', 'handleRestampWatermark', {
      targetLocality: activeLocalityName,
      targetSource: activeLocationSource,
    });
    setIsRestampingPhoto(true);
    try {
      const restamped = await reWatermarkCapturedEvidence(
        capturedEvidence,
        activeLocalityName,
        activeCoordinates,
        activeLocationSource
      );
      setCapturedEvidence(restamped);
      setForensicImage(restamped.forensicImage);
      setWatermarkedThumbnail(restamped.watermarkedThumbnail);
    } catch (err) {
      logFunctionCall('ReportIssueView', 'handleRestampWatermarkError', {
        message: err instanceof Error ? err.message : 'unknown',
      });
    } finally {
      setIsRestampingPhoto(false);
    }
  }

  /**
   * Scrolls smoothly to the verification result or rejection card when it appears.
   */
  function scrollToResult(): void {
    window.setTimeout(() => {
      resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  /**
   * Validates the mandatory 24-hour gate, active locality, photo presence, and description text,
   * calls the server-side Gemini Authenticity Guard & Router, rejects spoofed images without
   * creating tickets, and auto-saves verified grievances synced with the active ward & source.
   */
  async function handleVerifyAndRoute(): Promise<void> {
    logFunctionCall('ReportIssueView', 'handleVerifyAndRoute', {
      hasConfirmedWait24h,
      hasEvidence: Boolean(capturedEvidence),
      verificationMode: capturedEvidence?.metadata.verificationMode ?? null,
      activeLocalityName,
      activeLocationSource,
      activeWardLabel,
      hasActiveCoordinates: Boolean(activeCoordinates),
      languageCode,
      complaintLength: complaintText.trim().length,
    });

    if (isSubmitting || !hasConfirmedWait24h || !activeLocalityName) {
      return;
    }

    // Independent photo-required check (clickable when 24h gate + locality are ready)
    if (!capturedEvidence) {
      setPhotoValidationError(t.reportView.validationNeedPhoto);
      return;
    }
    setPhotoValidationError(null);

    if (!complaintText.trim()) {
      setDescriptionValidationError(t.reportView.validationNeedDescription);
      return;
    }
    setDescriptionValidationError(null);

    setApiError(null);
    setAuthenticityRejection(null);
    setLatestRecord(null);
    setIsSubmitting(true);

    try {
      // Strictly send the sharp, un-watermarked forensicImage (max 1280px, JPEG 0.92) to Gemini for spoof inspection
      const sharpFrameForAudit =
        forensicImage || capturedEvidence.forensicImage || capturedEvidence.dataUrl;
      const thumbnailForStorage =
        watermarkedThumbnail || capturedEvidence.watermarkedThumbnail || capturedEvidence.dataUrl;

      const outcome = await submitComplaintForVerification({
        imageDataUrl: sharpFrameForAudit,
        complaintText: complaintText.trim(),
        localityName: activeLocalityName,
        locationSource: activeLocationSource,
        wardLabel: activeWardLabel || undefined,
        streetLabel: activeStreetLabel,
        languageCode,
        lang,
        verificationMode: capturedEvidence.metadata.verificationMode,
        coordinates: activeCoordinates
          ? {
              latitude: activeCoordinates.latitude,
              longitude: activeCoordinates.longitude,
            }
          : null,
        capturedAtIso: capturedEvidence.metadata.capturedAtIso,
      });

      if (!outcome.authentic) {
        logFunctionCall('ReportIssueView', 'onAuthenticityRejected', {
          authenticityVerdict: outcome.rejection.authenticityVerdict,
          rejectionHeadline: outcome.rejection.rejectionHeadline,
          forensicFlags: outcome.rejection.forensicFlags,
          modelUsed: outcome.rejection.modelUsed,
          usedFallbackModel: outcome.rejection.usedFallbackModel,
        });
        setAuthenticityRejection(outcome.rejection);
        scrollToResult();
        return;
      }

      const nowIso = new Date().toISOString();
      const startingTier = outcome.routing.startingTier;
      const tierDeadlineAt = computeTierDeadlineIso(
        nowIso,
        outcome.routing.slaWindowHours
      );

      const record: CivicComplaintRecord = {
        id: generateComplaintTicketId(),
        createdAtIso: nowIso,
        localityName: activeLocalityName,
        wardLabel: activeWardLabel || undefined,
        locationSource: activeLocationSource,
        streetLabel: activeStreetLabel,
        coordinates: activeCoordinates,
        verificationMode: capturedEvidence.metadata.verificationMode,
        languageCode,
        complaintText: complaintText.trim(),
        watermarkedImageUrl: thumbnailForStorage,
        status: 'Verified & Routed',
        lifecycleStatus: 'active',
        currentTier: startingTier,
        passedTiers: [],
        tierStartedAt: nowIso,
        tierDeadlineAt,
        tierEnteredAtIso: nowIso,
        simulatedElapsedHours: 0,
        escalationLetters: [],
        routing: outcome.routing,
      };

      setLatestRecord(record);
      onComplaintSubmitted(record);
      scrollToResult();
    } catch (err) {
      if (err instanceof ComplaintApiError) {
        setApiError({ message: err.message, code: err.code });
      } else {
        setApiError({
          message: 'An unexpected error occurred while verifying your complaint.',
          code: 'UNKNOWN_ERROR',
        });
      }
      scrollToResult();
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Saves the complaint locally as Pending Verification if the upstream AI API fails,
   * ensuring citizens never lose their watermarked evidence or active ward selection.
   */
  function handleSaveFallbackLocally(): void {
    if (!capturedEvidence || !activeLocalityName) {
      return;
    }

    logFunctionCall('ReportIssueView', 'handleSaveFallbackLocally', {
      localityName: activeLocalityName,
      locationSource: activeLocationSource,
      verificationMode: capturedEvidence.metadata.verificationMode,
    });

    const nowIso = new Date().toISOString();
    const fallbackRecord: CivicComplaintRecord = {
      id: generateComplaintTicketId(),
      createdAtIso: nowIso,
      localityName: activeLocalityName,
      wardLabel: activeWardLabel || undefined,
      locationSource: activeLocationSource,
      streetLabel: activeStreetLabel,
      coordinates: activeCoordinates,
      verificationMode: capturedEvidence.metadata.verificationMode,
      languageCode,
      complaintText: complaintText.trim(),
      watermarkedImageUrl:
        watermarkedThumbnail || capturedEvidence.watermarkedThumbnail || capturedEvidence.dataUrl,
      status: 'Pending Verification',
      lifecycleStatus: 'active',
      currentTier: 'Tier 1',
      passedTiers: [],
      tierStartedAt: nowIso,
      tierDeadlineAt: computeTierDeadlineIso(nowIso, 72),
      tierEnteredAtIso: nowIso,
      simulatedElapsedHours: 0,
      escalationLetters: [],
      routing: null,
      errorNote: apiError?.message,
    };

    setApiError(null);
    setAuthenticityRejection(null);
    setLatestRecord(fallbackRecord);
    onComplaintSubmitted(fallbackRecord);
  }

  /**
   * Clears a rejected photo while keeping the user's description so they return cleanly
   * to the off-by-default 'Open Live Camera' card without auto-starting the camera.
   */
  function handleRetakeAfterRejection(): void {
    logFunctionCall('ReportIssueView', 'handleRetakeAfterRejection');
    setCapturedEvidence(null);
    setForensicImage(null);
    setWatermarkedThumbnail(null);
    setAuthenticityRejection(null);
    setPhotoValidationError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /**
   * Resets the intake form cleanly without auto-starting the camera.
   */
  function handleResetForNewComplaint(): void {
    logFunctionCall('ReportIssueView', 'handleResetForNewComplaint');
    setCapturedEvidence(null);
    setForensicImage(null);
    setWatermarkedThumbnail(null);
    setComplaintText('');
    setHasConfirmedWait24h(false);
    setPhotoValidationError(null);
    setDescriptionValidationError(null);
    setApiError(null);
    setAuthenticityRejection(null);
    setLatestRecord(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const hasActiveLocality = Boolean(activeLocalityName);
  const isButtonHardDisabled = !hasConfirmedWait24h || !hasActiveLocality || isSubmitting;
  const isButtonVisuallyInactive = isButtonHardDisabled || !capturedEvidence;
  const hasResultToDisplay = Boolean(latestRecord || authenticityRejection || apiError);

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="space-y-1.5 max-w-2xl">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
          {t.reportView.pageTitle}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          {t.reportView.pageSubtitle}
        </p>
      </div>

      {/* Responsive 2-column intake grid on desktop, stacked mobile-first flow on phones */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Evidence Capture + GPS-First Location */}
        <div className="lg:col-span-6 space-y-5">
          <LiveCapturePanel
            isTabActive={isTabActive}
            isJudgeDemoMode={isJudgeDemoMode}
            localityName={activeLocalityName}
            locationSource={activeLocationSource}
            coordinates={activeCoordinates}
            capturedEvidence={capturedEvidence}
            photoValidationError={photoValidationError}
            onEvidenceCaptured={(nextEvidence) => {
              setCapturedEvidence(nextEvidence);
              setForensicImage(nextEvidence?.forensicImage ?? null);
              setWatermarkedThumbnail(nextEvidence?.watermarkedThumbnail ?? null);
              if (nextEvidence) {
                setPhotoValidationError(null);
                setAuthenticityRejection(null);
                setLatestRecord(null);
                setApiError(null);
              }
            }}
            onEnableJudgeDemoMode={onEnableJudgeDemoMode}
          />

          <LocationSelector
            isManualMode={isManualMode}
            wasManuallySwitched={wasManuallySwitched}
            manualLocalityName={manualLocalityName}
            activeLocalityName={activeLocalityName}
            activeLocationSource={activeLocationSource}
            coordinates={gpsCoordinates}
            matchedLocality={matchedLocality}
            streetLabel={streetLabel}
            isResolvingStreet={isResolvingStreet}
            gpsStatus={gpsStatus}
            gpsError={gpsError}
            isPhotoLocationMismatch={isPhotoLocationMismatch}
            stampedLocationSummary={stampedLocationSummary}
            canInstantRestamp={Boolean(forensicImage || capturedEvidence?.rawSourceDataUrl)}
            isRestampingPhoto={isRestampingPhoto}
            onManualLocalityChange={(nextLocality) => {
              setManualLocalityName(nextLocality);
              setIsManualMode(true);
            }}
            onSwitchToManual={handleSwitchToManual}
            onRefreshGps={handleRefreshGps}
            onRestampWatermark={() => void handleRestampWatermark()}
            onRetakePhoto={() => {
              setCapturedEvidence(null);
              setForensicImage(null);
              setWatermarkedThumbnail(null);
              setPhotoValidationError(null);
            }}
          />
        </div>

        {/* Right Column: Multilingual Description + Mandatory 24h Gate + Verify CTA */}
        <div className="lg:col-span-6 space-y-5">
          <MultilingualInputPanel
            complaintText={complaintText}
            onComplaintTextChange={(nextText) => {
              setComplaintText(nextText);
              if (descriptionValidationError) {
                setDescriptionValidationError(null);
              }
            }}
            languageCode={languageCode}
            onLanguageChange={setLanguageCode}
            disabled={isSubmitting}
          />

          {/* Mandatory 24-Hour Confirmation Gate Right Above 'Verify & Route Complaint' */}
          <div className="space-y-3">
            <WaitConfirmationGate
              checked={hasConfirmedWait24h}
              disabled={isSubmitting}
              onChange={setHasConfirmedWait24h}
            />

            {!hasActiveLocality && (
              <div
                role="status"
                className="flex items-start gap-2 text-xs font-medium text-blue-950 bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
                <span>
                  {gpsStatus === 'locating' && !isManualMode
                    ? t.reportView.locationRequiredHint
                    : t.reportView.validationNeedLocation}
                </span>
              </div>
            )}

            {photoValidationError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs font-medium text-amber-950 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{photoValidationError}</span>
              </div>
            )}

            {descriptionValidationError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs font-medium text-amber-950 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{descriptionValidationError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={isButtonHardDisabled}
              aria-disabled={isButtonVisuallyInactive}
              onClick={() => void handleVerifyAndRoute()}
              className={`w-full min-h-[52px] px-6 py-3.5 rounded-2xl text-sm sm:text-base font-semibold transition-all flex items-center justify-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 ${
                isSubmitting
                  ? 'bg-blue-700/70 text-white cursor-wait'
                  : !hasConfirmedWait24h || !hasActiveLocality
                    ? 'bg-slate-200 text-slate-400 border border-slate-200 cursor-not-allowed'
                    : !capturedEvidence
                      ? 'bg-slate-200 text-slate-600 border border-slate-300 hover:bg-slate-200/80'
                      : 'bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white shadow-sm'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{t.reportView.verifyingButton}</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{t.reportView.verifyAndRouteButton}</span>
                </>
              )}
            </button>

            {/* Calm, Helpful Notice Card Shown Right Below Button When Checkbox Is Unchecked */}
            {!hasConfirmedWait24h ? (
              <WaitConfirmationPatienceNotice />
            ) : (
              <p className="text-xs text-slate-500 text-center">
                {t.reportView.readyHint}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width Verification Outcome Workspace (Spoof Rejection / Verified MSEDCL-PCMC-PMC Action Cards + Drafts / Fallback) */}
      {hasResultToDisplay && (
        <div ref={resultSectionRef} className="pt-2">
          <RoutingResultCard
            submittedRecord={latestRecord}
            authenticityRejection={authenticityRejection}
            apiError={apiError}
            onRetryVerification={() => void handleVerifyAndRoute()}
            onSaveFallbackLocally={handleSaveFallbackLocally}
            onRetakeAfterRejection={handleRetakeAfterRejection}
            onOpenTracker={onNavigateToTracker}
            onStartNewComplaint={handleResetForNewComplaint}
          />
        </div>
      )}
    </div>
  );
}
