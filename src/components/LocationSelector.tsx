/**
 * @fileoverview GPS-First Location Detection & Manual Pune/PCMC Fallback Selector
 *
 * Feature Description:
 * Implements Section '2. Location & GPS Watermark Tag' on the 'Report Issue' tab:
 * 1. Primary Mode (Automatic GPS Detection): Starts in a "Detecting location from GPS..."
 *    state with no static default, requests fresh coordinates ({ enableHighAccuracy: true,
 *    timeout: 10000, maximumAge: 0 }), and locks onto the Haversine-matched Pune PMC or PCMC
 *    locality, Marathi name, authority, ward label, proximity distance, live coordinates,
 *    and optional street/sub-area line as a clean read-only 'GPS LOCKED' card.
 * 2. Manual Fallback Mode: Automatically activates if GPS is denied, times out, or is
 *    unavailable—or when the user taps 'GPS inaccurate? Select manually'—revealing a calm
 *    inline notice and clean 6-locality dropdown starting on "— Select Pune / PCMC locality —"
 *    when no prior match exists. Tags selections as 'MANUAL LOCALITY' (never printing null
 *    or undefined coordinates) while keeping 'Refresh GPS' ready to switch back to 'GPS LOCKED'.
 * 3. Photo Watermark Sync Prompt: Alerts the user whenever a photo was captured before a
 *    location change, offering one-tap 'Re-stamp Watermark' or 'Retake Photo'.
 *
 * Use Cases:
 * 1. Automatic outdoor ward detection and live GPS lock for Pune/PCMC civic reporting.
 * 2. Smooth indoor/denied-GPS fallback with mandatory locality selection before verification.
 * 3. Keeping the captured photo's watermark aligned with the routed PMC/PCMC/MSEDCL ward.
 */

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { SUPPORTED_LOCALITIES, findLocalityByName } from '../config/appConfig.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { GeolocationStatus } from '../hooks/useGeolocation.ts';
import {
  formatNumberForLang,
  getLocalizedAuthorityLabel,
  getLocalizedLocalityName,
  getLocalizedWardLabel,
} from '../i18n/translations.ts';
import type {
  GpsCoordinates,
  LocationSource,
  MatchedLocalityResult,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the GPS-first LocationSelector component. */
export interface LocationSelectorProps {
  /** Whether the user explicitly switched to manual mode (or GPS failed). */
  isManualMode: boolean;
  /** True when the user explicitly clicked 'GPS inaccurate? Select manually'. */
  wasManuallySwitched: boolean;
  /** Currently selected manual locality name ('' when placeholder is active). */
  manualLocalityName: string;
  /** Active resolved locality name across GPS or manual mode ('' when unresolved). */
  activeLocalityName: string;
  /** Active location source ('GPS LOCKED' | 'MANUAL LOCALITY'). */
  activeLocationSource: LocationSource;
  /** Live GPS coordinates from useGeolocation. */
  coordinates: GpsCoordinates | null;
  /** Haversine nearest-ward match from live GPS coordinates. */
  matchedLocality: MatchedLocalityResult | null;
  /** Optional street/sub-area label from server-side Nominatim reverse-geocode. */
  streetLabel: string | null;
  /** True while optional street reverse-geocode is in flight. */
  isResolvingStreet: boolean;
  /** Current browser geolocation lifecycle status. */
  gpsStatus: GeolocationStatus;
  /** Calm explanation when GPS failed, timed out, or was denied. */
  gpsError: string | null;
  /** True when a captured photo has a different stamped locality/source than active location. */
  isPhotoLocationMismatch: boolean;
  /** Human-readable summary of the location currently burned onto the captured photo. */
  stampedLocationSummary: string | null;
  /** True when the photo can be instantly re-stamped from its clean in-memory frame. */
  canInstantRestamp: boolean;
  /** True while canvas re-stamping is running. */
  isRestampingPhoto: boolean;
  /** Callback when user picks a locality from the manual dropdown. */
  onManualLocalityChange: (nextLocality: string) => void;
  /** Callback when user clicks 'GPS inaccurate? Select manually'. */
  onSwitchToManual: () => void;
  /** Callback when user clicks 'Refresh GPS'. */
  onRefreshGps: () => void;
  /** Callback to instantly re-stamp the captured photo watermark with active location. */
  onRestampWatermark: () => void;
  /** Callback to clear/retake the photo so user can recapture with active location. */
  onRetakePhoto: () => void;
}

/**
 * Renders the GPS-first '2. Location & GPS Watermark Tag' section with automatic
 * Haversine ward locking, manual fallback dropdown, and photo watermark sync prompt.
 *
 * @param props - Geolocation state, manual fallback state, watermark sync state, and callbacks.
 */
export function LocationSelector({
  isManualMode,
  wasManuallySwitched,
  manualLocalityName,
  activeLocalityName,
  activeLocationSource,
  coordinates,
  matchedLocality,
  streetLabel,
  isResolvingStreet,
  gpsStatus,
  gpsError,
  isPhotoLocationMismatch,
  stampedLocationSummary,
  canInstantRestamp,
  isRestampingPhoto,
  onManualLocalityChange,
  onSwitchToManual,
  onRefreshGps,
  onRestampWatermark,
  onRetakePhoto,
}: LocationSelectorProps) {
  const { lang, t } = useLanguage();
  const isDetectingGps = !isManualMode && gpsStatus === 'locating';
  const isGpsLocked =
    !isManualMode &&
    gpsStatus === 'acquired' &&
    Boolean(matchedLocality && coordinates && Number.isFinite(coordinates.latitude));
  const showManualFallback = isManualMode || (!isDetectingGps && !isGpsLocked);

  const selectedManualConfig = findLocalityByName(manualLocalityName);
  const activeLocalityConfig = findLocalityByName(activeLocalityName);

  /**
   * Handles manual Pune/PCMC locality dropdown selection.
   *
   * @param event - Select change event.
   */
  function handleManualSelectChange(event: React.ChangeEvent<HTMLSelectElement>): void {
    const nextValue = event.target.value;
    logFunctionCall('LocationSelector', 'handleManualSelectChange', { nextValue });
    onManualLocalityChange(nextValue);
  }

  return (
    <section
      aria-labelledby="location-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Header Row with Refresh GPS Button */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="location-heading" className="text-base font-semibold text-slate-900">
            {t.location.sectionTitle}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.location.detectingSubtext}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            logFunctionCall('LocationSelector', 'onRefreshGpsClick');
            onRefreshGps();
          }}
          disabled={gpsStatus === 'locating'}
          aria-label={t.location.refreshGps}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${gpsStatus === 'locating' ? 'animate-spin text-blue-700' : ''}`}
          />
          <span>
            {gpsStatus === 'locating' ? t.location.detectingGpsBadge : t.location.refreshGps}
          </span>
        </button>
      </div>

      {/* STATE 1: Initial / Refreshing Automatic GPS Detection (No Static Default) */}
      {isDetectingGps && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-blue-200 flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 text-blue-700 animate-spin" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                {t.location.detectingHeadline}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.location.detectingSubtext}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={() => {
                logFunctionCall('LocationSelector', 'onSwitchToManualWhileLocating');
                onSwitchToManual();
              }}
              className="text-xs font-medium text-slate-600 hover:text-blue-700 underline underline-offset-2 transition-colors"
            >
              {t.location.gpsInaccurateLink}
            </button>
          </div>
        </div>
      )}

      {/* STATE 2: Primary Mode — Clean Read-Only 'GPS LOCKED' Ward Card */}
      {isGpsLocked && matchedLocality && coordinates && (
        <div className="space-y-2.5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
            {/* Top Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-bold tracking-wide">
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{t.location.gpsLockedBadge}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 bg-white border border-emerald-200 rounded-md px-2.5 py-1">
                <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  {getLocalizedAuthorityLabel(matchedLocality.locality.municipalBody, lang)}
                </span>
              </span>
            </div>

            {/* Matched Locality (English + Marathi) & Ward Office */}
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <p className="text-base font-bold text-slate-900">
                  {lang === 'mr'
                    ? matchedLocality.locality.marathiName
                    : matchedLocality.locality.name}
                </p>
                <span className="text-sm font-semibold text-slate-600">
                  (
                  {lang === 'mr'
                    ? matchedLocality.locality.name
                    : matchedLocality.locality.marathiName}
                  )
                </span>
              </div>

              <p className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  {getLocalizedWardLabel(
                    matchedLocality.locality.name,
                    matchedLocality.locality.wardLabel,
                    lang
                  )}
                </span>
              </p>

              {/* Optional Nominatim Street / Sub-Area Enrichment Line */}
              {streetLabel ? (
                <p className="text-xs text-slate-600 pl-5">
                  {t.location.detectedStreetPrefix}{' '}
                  <span className="font-medium text-slate-800">{streetLabel}</span>
                </p>
              ) : isResolvingStreet ? (
                <p className="text-[11px] text-slate-500 pl-5">
                  {t.location.detectingGpsBadge}
                </p>
              ) : null}
            </div>

            {/* Live Coordinates & Ward Center Distance */}
            <div className="pt-2.5 border-t border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-mono text-slate-800 tabular-nums">
                <Navigation className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  {formatNumberForLang(coordinates.latitude.toFixed(5), lang)}° N,{' '}
                  {formatNumberForLang(coordinates.longitude.toFixed(5), lang)}° E
                </span>
                {coordinates.accuracyMeters !== null && (
                  <span className="text-[11px] text-slate-500">
                    (±{formatNumberForLang(coordinates.accuracyMeters, lang)}m)
                  </span>
                )}
              </div>

              <span className="text-[11px] font-medium text-emerald-900">
                {lang === 'mr'
                  ? `~${formatNumberForLang(matchedLocality.distanceKm.toFixed(1), lang)} किमी ${t.location.fromWardCenter}`
                  : matchedLocality.distanceLabel}
              </span>
            </div>
          </div>

          {/* Subtle Manual Override Link */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[11px] text-slate-500">
              {t.location.gpsLockedBadge}
            </span>
            <button
              type="button"
              onClick={() => {
                logFunctionCall('LocationSelector', 'onSwitchToManualFromGpsLock');
                onSwitchToManual();
              }}
              className="text-xs font-medium text-slate-600 hover:text-blue-700 underline underline-offset-2 transition-colors whitespace-nowrap"
            >
              {t.location.gpsInaccurateLink}
            </button>
          </div>
        </div>
      )}

      {/* STATE 3: Manual Fallback Mode (GPS Failed / Denied / Timed Out OR User Switched) */}
      {showManualFallback && (
        <div className="space-y-3.5">
          {/* Calm Inline Explanation */}
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              {wasManuallySwitched
                ? t.location.gpsUnavailableBody
                : lang === 'mr'
                  ? t.location.gpsUnavailableBody
                  : gpsError || t.location.gpsUnavailableBody}
            </span>
          </div>

          {/* Clean Manual 6-Locality Dropdown */}
          <div className="space-y-1.5">
            <label
              htmlFor="manual-locality-select"
              className="block text-xs font-semibold text-slate-700"
            >
              {t.location.manualDropdownLabel} <span className="text-amber-700">*</span>
            </label>
            <div className="relative">
              <MapPin className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <select
                id="manual-locality-select"
                value={manualLocalityName}
                onChange={handleManualSelectChange}
                className={`w-full min-h-[44px] appearance-none rounded-xl border bg-white pl-10 pr-8 py-2.5 text-sm font-medium focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 ${
                  manualLocalityName
                    ? 'border-slate-300 text-slate-900'
                    : 'border-amber-300 text-slate-600'
                }`}
              >
                <option value="">{t.location.manualPlaceholder}</option>
                {SUPPORTED_LOCALITIES.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {lang === 'mr'
                      ? `${loc.marathiName} / ${loc.name} — ${getLocalizedAuthorityLabel(
                          loc.municipalBody,
                          lang
                        )}`
                      : `${loc.name} (${loc.marathiName}) — ${loc.municipalBody}`}
                  </option>
                ))}
              </select>
            </div>
            {!manualLocalityName && (
              <p className="text-xs text-amber-800">
                {t.reportView.validationNeedLocation}
              </p>
            )}
          </div>

          {/* Immediate Read-Only Ward Summary Card Once Manual Locality Is Picked */}
          {selectedManualConfig && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-800 text-white text-[11px] font-bold tracking-wide">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-300" />
                  <span>{t.location.manualLocalityBadge}</span>
                </span>

                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 bg-white border border-blue-200 rounded-md px-2.5 py-0.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-700" />
                  <span>
                    {getLocalizedAuthorityLabel(selectedManualConfig.municipalBody, lang)}
                  </span>
                </span>
              </div>

              <div className="space-y-0.5">
                <p className="text-sm font-bold text-slate-900">
                  {lang === 'mr' ? selectedManualConfig.marathiName : selectedManualConfig.name}{' '}
                  <span className="font-semibold text-slate-600">
                    (
                    {lang === 'mr' ? selectedManualConfig.name : selectedManualConfig.marathiName}
                    )
                  </span>
                </p>
                <p className="text-xs font-medium text-slate-700">
                  {getLocalizedWardLabel(
                    selectedManualConfig.name,
                    selectedManualConfig.wardLabel,
                    lang
                  )}
                </p>
                <p className="text-[11px] text-slate-500">
                  {t.location.selectedManuallyNote}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Photo Watermark Sync Prompt (Shown When Photo Was Captured Before Location Changed) */}
      {isPhotoLocationMismatch && activeLocalityConfig && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
            <Sparkles className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {t.location.reStampButton} —{' '}
                {getLocalizedLocalityName(activeLocalityConfig.name, lang)}
              </p>
              <p className="text-amber-900/90 mt-0.5">
                {t.location.photoStampedWithPrefix}{' '}
                <strong>{stampedLocationSummary || '—'}</strong> ·{' '}
                {getLocalizedWardLabel(
                  activeLocalityConfig.name,
                  activeLocalityConfig.wardLabel,
                  lang
                )}{' '}
                (
                {activeLocationSource === 'GPS LOCKED'
                  ? t.location.gpsLockedBadge
                  : t.location.manualLocalityBadge}
                )
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-6">
            {canInstantRestamp && (
              <button
                type="button"
                disabled={isRestampingPhoto}
                onClick={() => {
                  logFunctionCall('LocationSelector', 'onRestampWatermarkClick', {
                    targetLocality: activeLocalityConfig.name,
                    targetSource: activeLocationSource,
                  });
                  onRestampWatermark();
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRestampingPhoto ? 'animate-spin' : ''}`} />
                <span>
                  {isRestampingPhoto ? t.camera.stampingPhoto : t.location.reStampButton}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                logFunctionCall('LocationSelector', 'onRetakePhotoForLocationSync');
                onRetakePhoto();
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-amber-950 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.camera.retakePhoto}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
