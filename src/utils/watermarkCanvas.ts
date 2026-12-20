/**
 * @fileoverview HTML5 Canvas GPS & Timestamp Watermark Processor
 *
 * Feature Description:
 * Captures frames from either a live camera video stream or a Judge Demo Mode uploaded
 * image file, resizes them cleanly to an upload-friendly resolution (max 800px width,
 * 0.7 JPEG quality), keeps an in-memory clean scaled frame for instant re-stamping if
 * the citizen changes location after capture, and permanently burns a crisp
 * semi-transparent verification banner onto the HTML5 canvas displaying:
 * - Live coordinates + locality/ward + 'GPS LOCKED' when resolved via GPS, OR
 * - 'Manual Locality' + selected locality/ward (never printing null/undefined coordinates)
 * alongside the exact date, time, and 'LIVE VERIFIED' or 'DEMO SAMPLE' badge.
 *
 * Use Cases:
 * 1. Anti-Fake Live Capture: burning live camera frames with LIVE VERIFIED + GPS LOCKED / Manual Locality.
 * 2. Judge Demo Mode: processing indoor uploaded sample photos stamped DEMO SAMPLE.
 * 3. Instant Re-Stamping: updating the photo watermark banner from the clean in-memory frame
 *    when the citizen refreshes GPS or switches to manual locality after taking a photo.
 */

import { WATERMARK_CONFIG, findLocalityByName } from '../config/appConfig.ts';
import type {
  CaptureVerificationMode,
  CapturedEvidence,
  GpsCoordinates,
  LocationSource,
  WatermarkMetadata,
} from '../types/complaint.ts';
import { logFunctionCall } from './logger.ts';

/**
 * Formats a Date into crisp Indian-locale date and 12h time strings for the watermark.
 *
 * @param date - Capture timestamp Date instance.
 * @returns Formatted displayDate and displayTime strings.
 */
export function formatWatermarkTimestamp(date: Date): {
  displayDate: string;
  displayTime: string;
} {
  logFunctionCall('watermarkCanvas', 'formatWatermarkTimestamp', {
    iso: date.toISOString(),
  });

  const displayDate = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const displayTime = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);

  return { displayDate, displayTime };
}

/**
 * Formats the location/coordinates line for the watermark banner.
 * Explicitly displays "GPS LOCKED · <lat>, <lng>" when GPS-resolved, or
 * "Manual Locality · <Ward>" when selected manually—never printing null or undefined.
 *
 * @param coordinates - Live GPS coordinates or null when manual/unavailable.
 * @param locationSource - Active location source ('GPS LOCKED' | 'MANUAL LOCALITY').
 * @param wardLabel - Optional ward office label to display for Manual Locality.
 * @returns Human-readable coordinate/location status line for the watermark banner.
 */
export function formatCoordinatesForBanner(
  coordinates: GpsCoordinates | null,
  locationSource: LocationSource = coordinates ? 'GPS LOCKED' : 'MANUAL LOCALITY',
  wardLabel?: string
): string {
  logFunctionCall('watermarkCanvas', 'formatCoordinatesForBanner', {
    hasCoordinates: Boolean(coordinates),
    locationSource,
  });

  if (
    locationSource === 'GPS LOCKED' &&
    coordinates &&
    Number.isFinite(coordinates.latitude) &&
    Number.isFinite(coordinates.longitude)
  ) {
    const latDir = coordinates.latitude >= 0 ? 'N' : 'S';
    const lngDir = coordinates.longitude >= 0 ? 'E' : 'W';
    return `GPS LOCKED · ${Math.abs(coordinates.latitude).toFixed(5)}° ${latDir}, ${Math.abs(
      coordinates.longitude
    ).toFixed(5)}° ${lngDir}`;
  }

  return wardLabel ? `Manual Locality · ${wardLabel}` : 'Manual Locality';
}

/**
 * Draws a rounded rectangle path on a 2D canvas context.
 *
 * @param ctx - Canvas 2D rendering context.
 * @param x - Top-left X coordinate.
 * @param y - Top-left Y coordinate.
 * @param width - Rectangle width.
 * @param height - Rectangle height.
 * @param radius - Corner radius in pixels.
 */
function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates TWO frames from a live video stream or uploaded image:
 * 1. `forensicImage`: sharp, un-watermarked frame scaled to max 1280px width (JPEG 0.92)
 *    captured BEFORE any watermark banner so moiré stripes, pixel grids, bezels, and screen
 *    glare remain completely intact for Gemini forensic spoof inspection.
 * 2. `watermarkedThumbnail`: compressed display/storage frame scaled to max 800px width
 *    (JPEG 0.7) WITH the semi-transparent NagarSetu GPS/timestamp verification banner.
 *
 * @param source - Live HTMLVideoElement or decoded HTMLImageElement.
 * @param sourceWidth - Natural source width in pixels.
 * @param sourceHeight - Natural source height in pixels.
 * @param localityName - Active Pune/PCMC area name (or empty string if location still pending).
 * @param coordinates - Live GPS coordinates (or null when manual/unavailable).
 * @param verificationMode - Either "LIVE VERIFIED" or "DEMO SAMPLE".
 * @param locationSource - Either "GPS LOCKED" or "MANUAL LOCALITY".
 * @param preserveTimestamp - Optional Date to preserve original capture time during re-stamping.
 * @param preservedForensicImage - Optional pre-existing sharp forensicImage preserved verbatim on re-stamp.
 * @returns CapturedEvidence containing both forensicImage and watermarkedThumbnail alongside metadata.
 */
export function renderWatermarkedCanvas(
  source: HTMLVideoElement | HTMLImageElement,
  sourceWidth: number,
  sourceHeight: number,
  localityName: string,
  coordinates: GpsCoordinates | null,
  verificationMode: CaptureVerificationMode,
  locationSource: LocationSource = coordinates ? 'GPS LOCKED' : 'MANUAL LOCALITY',
  preserveTimestamp?: Date,
  preservedForensicImage?: string
): CapturedEvidence {
  const effectiveSource: LocationSource =
    locationSource === 'GPS LOCKED' &&
    coordinates &&
    Number.isFinite(coordinates.latitude) &&
    Number.isFinite(coordinates.longitude)
      ? 'GPS LOCKED'
      : 'MANUAL LOCALITY';
  const effectiveCoordinates = effectiveSource === 'GPS LOCKED' ? coordinates : null;

  logFunctionCall('watermarkCanvas', 'renderWatermarkedCanvas', {
    sourceWidth,
    sourceHeight,
    localityName,
    locationSource: effectiveSource,
    hasCoordinates: Boolean(effectiveCoordinates),
    verificationMode,
    reusingForensicFrame: Boolean(preservedForensicImage),
  });

  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Cannot watermark an empty video frame or image.');
  }

  // Step 1A: Render SHARP, UN-WATERMARKED forensicImage (max 1280px wide, JPEG 0.92) BEFORE burning banner
  let forensicImage = preservedForensicImage ?? '';
  if (!forensicImage) {
    const forensicScale =
      sourceWidth > WATERMARK_CONFIG.forensicMaxWidth
        ? WATERMARK_CONFIG.forensicMaxWidth / sourceWidth
        : 1;
    const forensicWidth = Math.max(1, Math.round(sourceWidth * forensicScale));
    const forensicHeight = Math.max(1, Math.round(sourceHeight * forensicScale));

    const forensicCanvas = document.createElement('canvas');
    forensicCanvas.width = forensicWidth;
    forensicCanvas.height = forensicHeight;
    const forensicCtx = forensicCanvas.getContext('2d');
    if (!forensicCtx) {
      throw new Error('HTML5 Canvas 2D context is unavailable in this browser.');
    }

    forensicCtx.imageSmoothingEnabled = true;
    forensicCtx.imageSmoothingQuality = 'high';
    forensicCtx.drawImage(source, 0, 0, forensicWidth, forensicHeight);
    forensicImage = forensicCanvas.toDataURL(
      'image/jpeg',
      WATERMARK_CONFIG.forensicJpegQuality
    );
  }

  // Step 1B: Scale photo onto thumbnail canvas (max 800px width, strict aspect ratio preserved)
  const scale =
    sourceWidth > WATERMARK_CONFIG.maxCanvasWidth
      ? WATERMARK_CONFIG.maxCanvasWidth / sourceWidth
      : 1;

  const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
  const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('HTML5 Canvas 2D context is unavailable in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  // Step 2: Draw crisp semi-transparent verification banner over the scaled canvas
  const stampDate = preserveTimestamp ?? new Date();
  const { displayDate, displayTime } = formatWatermarkTimestamp(stampDate);
  const safeLocality = localityName?.trim() || 'Location Pending';
  const localityInfo = findLocalityByName(safeLocality);
  const resolvedWardLabel = localityInfo?.wardLabel ?? '';
  const areaLine = localityInfo
    ? `${localityInfo.name} · ${localityInfo.wardLabel}`
    : safeLocality;
  const coordsLine = formatCoordinatesForBanner(
    effectiveCoordinates,
    effectiveSource,
    resolvedWardLabel || undefined
  );

  const rawBannerHeight = Math.round(targetHeight * WATERMARK_CONFIG.bannerHeightRatio);
  const bannerHeight = Math.min(
    Math.min(WATERMARK_CONFIG.maxBannerHeightPx, Math.round(targetHeight * 0.38)),
    Math.max(WATERMARK_CONFIG.minBannerHeightPx, rawBannerHeight)
  );
  const bannerY = targetHeight - bannerHeight;
  const padX = Math.max(12, Math.round(targetWidth * 0.025));
  const padY = Math.max(10, Math.round(bannerHeight * 0.13));

  ctx.fillStyle = WATERMARK_CONFIG.bannerBgColor;
  ctx.fillRect(0, bannerY, targetWidth, bannerHeight);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(0, bannerY, targetWidth, 1);

  const baseFontSize = Math.max(12, Math.min(16, Math.round(targetWidth * 0.021)));
  const subFontSize = Math.max(10, Math.min(13, Math.round(baseFontSize * 0.82)));

  // Verification badge (top-right of banner)
  const badgeText =
    verificationMode === 'LIVE VERIFIED'
      ? WATERMARK_CONFIG.liveBadgeText
      : WATERMARK_CONFIG.demoBadgeText;
  ctx.font = `700 ${subFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const badgeTextWidth = ctx.measureText(badgeText).width;
  const badgePadX = Math.max(8, Math.round(subFontSize * 0.8));
  const badgeHeight = Math.max(22, Math.round(subFontSize * 1.9));
  const badgeWidth = Math.round(badgeTextWidth + badgePadX * 2);
  const badgeX = Math.max(padX, targetWidth - padX - badgeWidth);
  const badgeY = bannerY + padY;

  ctx.fillStyle =
    verificationMode === 'LIVE VERIFIED'
      ? WATERMARK_CONFIG.liveBadgeBgColor
      : WATERMARK_CONFIG.demoBadgeBgColor;
  drawRoundedRect(ctx, badgeX, badgeY, badgeWidth, badgeHeight, 5);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, badgeX + badgePadX, badgeY + badgeHeight / 2);

  // Left-aligned locality/ward, timestamp, and GPS LOCKED / Manual Locality lines
  const maxHeaderWidth = Math.max(140, badgeX - padX - 12);

  ctx.textBaseline = 'top';
  ctx.fillStyle = WATERMARK_CONFIG.textPrimaryColor;
  ctx.font = `700 ${baseFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(`NagarSetu · ${areaLine}`, padX, bannerY + padY, maxHeaderWidth);

  ctx.fillStyle = WATERMARK_CONFIG.textSecondaryColor;
  ctx.font = `500 ${subFontSize}px "JetBrains Mono", monospace`;
  const line2Y = bannerY + padY + Math.round(baseFontSize * 1.45);
  ctx.fillText(`${displayDate} | ${displayTime}`, padX, line2Y, maxHeaderWidth);

  const line3Y = line2Y + Math.round(subFontSize * 1.45);
  ctx.fillText(coordsLine, padX, line3Y, Math.max(140, targetWidth - padX * 2));

  // Step 3: Export compressed watermarked JPEG thumbnail (max 800px, 0.7 quality) safe for localStorage & download
  const watermarkedThumbnail = canvas.toDataURL('image/jpeg', WATERMARK_CONFIG.jpegQuality);

  const metadata: WatermarkMetadata = {
    capturedAtIso: stampDate.toISOString(),
    displayDate,
    displayTime,
    localityName: localityInfo?.name ?? safeLocality,
    wardLabel: resolvedWardLabel || undefined,
    locationSource: effectiveSource,
    coordinates: effectiveCoordinates,
    verificationMode,
  };

  return {
    dataUrl: watermarkedThumbnail,
    watermarkedThumbnail,
    forensicImage,
    mimeType: 'image/jpeg',
    width: targetWidth,
    height: targetHeight,
    metadata,
    rawSourceDataUrl: forensicImage,
  };
}

/**
 * Re-stamps an already captured photo cleanly from its sharp un-watermarked forensic frame
 * when the citizen updates their GPS lock or switches to a manual locality after capture,
 * preserving the original un-watermarked `forensicImage` verbatim.
 *
 * @param existing - Existing CapturedEvidence containing forensicImage / rawSourceDataUrl.
 * @param nextLocalityName - Updated Pune/PCMC locality name.
 * @param nextCoordinates - Updated live GPS coordinates (or null when manual).
 * @param nextLocationSource - Updated source ('GPS LOCKED' | 'MANUAL LOCALITY').
 * @returns Promise resolving to updated CapturedEvidence with synced watermark banner.
 */
export function reWatermarkCapturedEvidence(
  existing: CapturedEvidence,
  nextLocalityName: string,
  nextCoordinates: GpsCoordinates | null,
  nextLocationSource: LocationSource
): Promise<CapturedEvidence> {
  const sourceDataUrl = existing.forensicImage || existing.rawSourceDataUrl;
  logFunctionCall('watermarkCanvas', 'reWatermarkCapturedEvidence', {
    previousLocality: existing.metadata.localityName,
    nextLocalityName,
    nextLocationSource,
    hasRawSource: Boolean(sourceDataUrl),
  });

  if (!sourceDataUrl) {
    return Promise.reject(
      new Error('Original photo frame is unavailable. Please retake the photo to update the stamp.')
    );
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const parsedTime = new Date(existing.metadata.capturedAtIso);
        const preserveDate = Number.isNaN(parsedTime.getTime()) ? new Date() : parsedTime;
        const restamped = renderWatermarkedCanvas(
          img,
          img.naturalWidth,
          img.naturalHeight,
          nextLocalityName,
          nextCoordinates,
          existing.metadata.verificationMode,
          nextLocationSource,
          preserveDate,
          sourceDataUrl
        );
        resolve(restamped);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to re-stamp watermarked photo.'));
      }
    };
    img.onerror = () => {
      reject(new Error('Could not re-stamp the photo. Please retake it to update the watermark.'));
    };
    img.src = sourceDataUrl;
  });
}

/**
 * Triggers a client-side file download of a compressed watermarked JPEG data URL
 * so citizens can attach it directly to PMC/PCMC/MSEDCL WhatsApp helplines.
 *
 * @param dataUrl - Compressed watermarked image data URL.
 * @param localityName - Selected Pune/PCMC area name.
 * @param capturedAtIso - Capture ISO timestamp string.
 */
export function downloadWatermarkedDataUrl(
  dataUrl: string,
  localityName: string,
  capturedAtIso: string
): void {
  logFunctionCall('watermarkCanvas', 'downloadWatermarkedDataUrl', {
    localityName,
    capturedAtIso,
  });

  const slugLocality = localityName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const timestampSlug = capturedAtIso.replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `nagarsetu-${slugLocality || 'pune'}-${timestampSlug}.jpg`;

  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

/**
 * Triggers a client-side file download of the compressed watermarked JPEG photo
 * so citizens can attach it directly to PMC/PCMC/MSEDCL WhatsApp helplines.
 *
 * @param evidence - CapturedEvidence containing the compressed JPEG dataUrl and metadata.
 */
export function downloadWatermarkedPhoto(evidence: CapturedEvidence): void {
  logFunctionCall('watermarkCanvas', 'downloadWatermarkedPhoto', {
    localityName: evidence.metadata.localityName,
    verificationMode: evidence.metadata.verificationMode,
    width: evidence.width,
    height: evidence.height,
  });

  downloadWatermarkedDataUrl(
    evidence.dataUrl,
    evidence.metadata.localityName,
    evidence.metadata.capturedAtIso
  );
}

/**
 * Loads an uploaded image File (Judge Demo Mode) into an HTMLImageElement and runs it
 * through the exact same canvas watermark pipeline tagged as "DEMO SAMPLE".
 *
 * @param file - User-selected image file from the Judge Demo Mode file input.
 * @param localityName - Active Pune/PCMC area name.
 * @param coordinates - Live GPS coordinates if GPS LOCKED, or null when manual.
 * @param locationSource - Active location source ('GPS LOCKED' | 'MANUAL LOCALITY').
 * @returns Promise resolving to a DEMO SAMPLE watermarked CapturedEvidence object.
 */
export function watermarkUploadedImageFile(
  file: File,
  localityName: string,
  coordinates: GpsCoordinates | null,
  locationSource: LocationSource = coordinates ? 'GPS LOCKED' : 'MANUAL LOCALITY'
): Promise<CapturedEvidence> {
  logFunctionCall('watermarkCanvas', 'watermarkUploadedImageFile', {
    fileName: file.name,
    fileType: file.type,
    fileSizeBytes: file.size,
    localityName,
    locationSource,
    hasCoordinates: Boolean(coordinates),
  });

  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('Please select a valid image file (JPEG, PNG, or WebP).'));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const result = renderWatermarkedCanvas(
          img,
          img.naturalWidth,
          img.naturalHeight,
          localityName,
          coordinates,
          'DEMO SAMPLE',
          locationSource
        );
        resolve(result);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to watermark uploaded photo.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode the selected image file. Please try another photo.'));
    };

    img.src = objectUrl;
  });
}
