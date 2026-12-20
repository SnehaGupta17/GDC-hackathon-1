/**
 * @fileoverview Client-Side API Service for Server-Side Grievance Verification
 *
 * Feature Description:
 * Communicates with the Express server endpoint POST /api/verify-complaint to submit
 * the compressed watermarked civic photo, multilingual complaint text, and location
 * metadata for server-side Gemini Authenticity Guard & 4-tier routing. Returns either
 * a verified ComplaintRoutingResult or an AuthenticityRejectionResult without ever
 * exposing GEMINI_API_KEY in browser code.
 *
 * Use Cases:
 * 1. Submitting a live-verified or demo-sample grievance from the Report Issue view.
 * 2. Handling Spoof Guard rejections distinctly from API/network failures.
 * 3. Surfacing structured server error codes and messages to trigger the graceful fallback UI.
 */

import { API_CONFIG } from '../config/appConfig.ts';
import type {
  AuthenticityRejectionResult,
  ComplaintRoutingResult,
  VerifyComplaintApiResponse,
  VerifyComplaintRequest,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Custom error carrying server error codes for graceful fallback UI presentation. */
export class ComplaintApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  /**
   * Creates a typed ComplaintApiError instance.
   *
   * @param message - Human-readable error message from the backend or network layer.
   * @param status - HTTP status code (0 for network offline errors).
   * @param code - Machine-readable error code returned by the API.
   */
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ComplaintApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Sends a watermarked grievance payload to the server-side Gemini routing endpoint.
 *
 * @param payload - VerifyComplaintRequest containing image, text, locality, and metadata.
 * @returns Discriminated VerifyComplaintApiResponse (authentic routing OR spoof rejection).
 * @throws ComplaintApiError when the server returns a non-OK response or network fails.
 */
export async function submitComplaintForVerification(
  payload: VerifyComplaintRequest
): Promise<VerifyComplaintApiResponse> {
  logFunctionCall('complaintApi', 'submitComplaintForVerification', {
    endpoint: API_CONFIG.verifyComplaintEndpoint,
    localityName: payload.localityName,
    languageCode: payload.languageCode,
    lang: payload.lang ?? 'en',
    verificationMode: payload.verificationMode,
    hasCoordinates: Boolean(payload.coordinates),
    imageDataUrl: payload.imageDataUrl,
  });

  let response: Response;
  try {
    response = await fetch(API_CONFIG.verifyComplaintEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ComplaintApiError(
      'Unable to reach the NagarSetu verification server. Please check your connection and retry.',
      0,
      'NETWORK_ERROR'
    );
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }

  if (!response.ok || !data || data.ok !== true) {
    const errorMessage =
      typeof data?.error === 'string'
        ? data.error
        : `Verification failed with status ${response.status}.`;
    const errorCode = typeof data?.code === 'string' ? data.code : 'REQUEST_FAILED';
    throw new ComplaintApiError(errorMessage, response.status, errorCode);
  }

  if (data.authentic === false && data.rejection) {
    const rejection = data.rejection as AuthenticityRejectionResult;
    const modelUsed =
      typeof data.modelUsed === 'string' && data.modelUsed.trim()
        ? data.modelUsed
        : rejection.modelUsed;
    const usedFallbackModel =
      typeof data.usedFallbackModel === 'boolean'
        ? data.usedFallbackModel
        : Boolean(rejection.usedFallbackModel);

    return {
      ok: true,
      authentic: false,
      modelUsed,
      usedFallbackModel,
      rejection: {
        ...rejection,
        modelUsed,
        usedFallbackModel,
      },
    };
  }

  if (data.authentic === true && data.routing) {
    const routing = data.routing as ComplaintRoutingResult;
    const modelUsed =
      typeof data.modelUsed === 'string' && data.modelUsed.trim()
        ? data.modelUsed
        : routing.modelUsed;
    const usedFallbackModel =
      typeof data.usedFallbackModel === 'boolean'
        ? data.usedFallbackModel
        : Boolean(routing.usedFallbackModel);

    return {
      ok: true,
      authentic: true,
      modelUsed,
      usedFallbackModel,
      routing: {
        ...routing,
        modelUsed,
        usedFallbackModel,
      },
    };
  }

  throw new ComplaintApiError(
    'Unexpected verification response format from server.',
    response.status,
    'INVALID_RESPONSE'
  );
}
