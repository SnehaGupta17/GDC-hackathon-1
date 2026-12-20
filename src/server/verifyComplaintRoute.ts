/**
 * @fileoverview Express Route Handler for POST /api/verify-complaint
 *
 * Feature Description:
 * Validates incoming citizen grievance verification payloads (watermarked image data URL,
 * complaint text, locality, language preference, and capture mode), delegates multimodal
 * triage to the server-side Gemini router service, and maps upstream API or validation
 * failures into clear, actionable HTTP JSON error responses without exposing secrets.
 *
 * Use Cases:
 * 1. Handling live-verified citizen submissions from the Report Issue tab.
 * 2. Handling Judge Demo Mode sample submissions through the exact same AI pipeline.
 * 3. Rejecting malformed, oversized, or missing payloads with HTTP 400.
 * 4. Propagating Gemini API quota/key/network failures cleanly so the UI can show a graceful fallback.
 */

import type { Request, Response } from 'express';
import { API_CONFIG, SUPPORTED_LOCALITIES, VOICE_LANGUAGES } from '../config/appConfig.ts';
import type {
  CaptureVerificationMode,
  LocationSource,
  UiLanguage,
  VerifyComplaintRequest,
  VoiceLanguageCode,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { verifyAndRouteComplaint } from './complaintRouterService.ts';

const VALID_LOCALITY_NAMES = new Set(SUPPORTED_LOCALITIES.map((loc) => loc.name));
const VALID_LANGUAGE_CODES = new Set<string>(VOICE_LANGUAGES.map((lang) => lang.code));
const VALID_VERIFICATION_MODES = new Set<CaptureVerificationMode>([
  'LIVE VERIFIED',
  'DEMO SAMPLE',
]);

/**
 * Validates and extracts a typed VerifyComplaintRequest from an untrusted request body.
 *
 * @param body - Parsed JSON request body from Express.
 * @returns Either a validated payload or an error string describing what failed.
 */
function validateRequestBody(
  body: unknown
): { ok: true; data: VerifyComplaintRequest } | { ok: false; error: string } {
  logFunctionCall('verifyComplaintRoute', 'validateRequestBody', {
    hasBody: Boolean(body && typeof body === 'object'),
  });

  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const imageDataUrl = typeof record.imageDataUrl === 'string' ? record.imageDataUrl.trim() : '';
  const complaintText = typeof record.complaintText === 'string' ? record.complaintText.trim() : '';
  const localityName = typeof record.localityName === 'string' ? record.localityName.trim() : '';
  const languageCode = typeof record.languageCode === 'string' ? record.languageCode.trim() : 'en-IN';
  const verificationMode =
    typeof record.verificationMode === 'string'
      ? (record.verificationMode.trim() as CaptureVerificationMode)
      : 'LIVE VERIFIED';
  const capturedAtIso =
    typeof record.capturedAtIso === 'string' && !Number.isNaN(Date.parse(record.capturedAtIso))
      ? record.capturedAtIso
      : new Date().toISOString();

  if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
    return {
      ok: false,
      error: 'A watermarked photo is required before verifying and routing a complaint.',
    };
  }

  if (imageDataUrl.length > API_CONFIG.maxImageBase64Chars) {
    return {
      ok: false,
      error: 'Captured image exceeds maximum allowed size. Please retake the photo.',
    };
  }

  if (complaintText.length > API_CONFIG.maxComplaintChars) {
    return {
      ok: false,
      error: `Complaint description must be under ${API_CONFIG.maxComplaintChars} characters.`,
    };
  }

  if (!VALID_LOCALITY_NAMES.has(localityName)) {
    return {
      ok: false,
      error: 'Please select a supported Pune or PCMC locality.',
    };
  }

  if (!VALID_LANGUAGE_CODES.has(languageCode)) {
    return {
      ok: false,
      error: 'Unsupported voice/text language code.',
    };
  }

  if (!VALID_VERIFICATION_MODES.has(verificationMode)) {
    return {
      ok: false,
      error: 'Invalid capture verification mode.',
    };
  }

  const rawLocationSource =
    typeof record.locationSource === 'string' ? record.locationSource.trim() : '';
  const locationSource: LocationSource | undefined =
    rawLocationSource === 'GPS LOCKED' || rawLocationSource === 'MANUAL LOCALITY'
      ? rawLocationSource
      : undefined;

  const wardLabel =
    typeof record.wardLabel === 'string' && record.wardLabel.trim()
      ? record.wardLabel.trim().slice(0, 120)
      : undefined;

  const streetLabel =
    typeof record.streetLabel === 'string' && record.streetLabel.trim()
      ? record.streetLabel.trim().slice(0, 140)
      : null;

  let coordinates: { latitude: number; longitude: number } | null = null;
  if (
    locationSource !== 'MANUAL LOCALITY' &&
    record.coordinates &&
    typeof record.coordinates === 'object'
  ) {
    const coordsObj = record.coordinates as Record<string, unknown>;
    const lat = Number(coordsObj.latitude);
    const lng = Number(coordsObj.longitude);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      coordinates = { latitude: lat, longitude: lng };
    }
  }

  const rawLang =
    typeof record.lang === 'string'
      ? record.lang.trim().toLowerCase()
      : typeof record.uiLang === 'string'
        ? record.uiLang.trim().toLowerCase()
        : 'en';
  const lang: UiLanguage = rawLang === 'mr' ? 'mr' : 'en';

  return {
    ok: true,
    data: {
      imageDataUrl,
      complaintText,
      localityName,
      locationSource: locationSource ?? (coordinates ? 'GPS LOCKED' : 'MANUAL LOCALITY'),
      wardLabel,
      streetLabel,
      languageCode: languageCode as VoiceLanguageCode,
      lang,
      verificationMode,
      coordinates,
      capturedAtIso,
    },
  };
}

/**
 * Maps upstream Gemini SDK errors to safe, user-facing HTTP status codes and messages.
 *
 * @param error - Unknown error thrown during verification.
 * @returns Tuple-like object with HTTP status code and plain-language message.
 */
function mapErrorToHttpResponse(error: unknown): { status: number; message: string; code: string } {
  const message = error instanceof Error ? error.message : String(error);

  if (/GEMINI_API_KEY/i.test(message)) {
    return {
      status: 503,
      code: 'API_KEY_MISSING',
      message:
        'AI routing service is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(message)) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        'Gemini API key was rejected. Please verify your API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(message)) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message:
        'AI verification quota is temporarily busy. Please wait a moment and try again.',
    };
  }
  if (/Invalid image format|Unsupported image MIME/i.test(message)) {
    return {
      status: 400,
      code: 'INVALID_IMAGE',
      message,
    };
  }

  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message:
      'Could not complete AI verification right now. You can retry or save your complaint locally for follow-up.',
  };
}

/**
 * Express POST route handler for /api/verify-complaint.
 *
 * @param req - Incoming Express request.
 * @param res - Express response object.
 */
export async function handleVerifyComplaint(req: Request, res: Response): Promise<void> {
  logFunctionCall('verifyComplaintRoute', 'handleVerifyComplaint', {
    method: req.method,
    path: req.path,
    contentLength: req.headers['content-length'] ?? null,
  });

  const validation = validateRequestBody(req.body);
  if (!validation.ok) {
    res.status(400).json({
      error: validation.error,
      code: 'VALIDATION_ERROR',
    });
    return;
  }

  try {
    const outcome = await verifyAndRouteComplaint(validation.data);

    logFunctionCall('verifyComplaintRoute', 'sendVerifyComplaintResponse', {
      authentic: outcome.authentic,
      modelUsed: outcome.modelUsed,
      usedFallbackModel: outcome.usedFallbackModel,
    });

    if (!outcome.authentic) {
      res.status(200).json({
        ok: true,
        authentic: false,
        modelUsed: outcome.modelUsed,
        usedFallbackModel: outcome.usedFallbackModel,
        rejection: outcome.rejection,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      authentic: true,
      modelUsed: outcome.modelUsed,
      usedFallbackModel: outcome.usedFallbackModel,
      routing: outcome.routing,
    });
  } catch (error) {
    const mapped = mapErrorToHttpResponse(error);
    res.status(mapped.status).json({
      ok: false,
      error: mapped.message,
      code: mapped.code,
    });
  }
}
