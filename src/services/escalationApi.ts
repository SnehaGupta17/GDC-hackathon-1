/**
 * @fileoverview Client-Side API Wrapper for Server-Side SLA Escalation Notice Generation
 *
 * Feature Description:
 * Calls POST /api/generate-escalation when a user or judge clicks 'Simulate SLA Breach
 * (Advance Tier)' on an open ticket in the SLA Escalation Tracker, returning the newly
 * generated formal EscalationLetterRecord or throwing a typed EscalationApiError for
 * graceful inline retry without breaking ticket state.
 *
 * Use Cases:
 * 1. Requesting a live Tier 1, Tier 2, or Tier 3 Escalation Notice from the server-side Gemini API.
 * 2. Surfacing readable error messages to the ticket card's inline retry banner on failure.
 */

import { API_CONFIG } from '../config/appConfig.ts';
import type {
  EscalationLetterRecord,
  GenerateEscalationRequest,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Typed API error for graceful inline escalation retry UI. */
export class EscalationApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  /**
   * Creates an EscalationApiError instance.
   *
   * @param message - Plain-language error message.
   * @param status - HTTP status code (0 for network errors).
   * @param code - Error code string.
   */
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'EscalationApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Calls POST /api/generate-escalation to draft an urgent formal Escalation Notice
 * addressed to the target escalated authority.
 *
 * @param payload - GenerateEscalationRequest detailing ticket, target tier, elapsed hours, and prior steps.
 * @returns Newly generated EscalationLetterRecord.
 * @throws EscalationApiError if the server returns an error or network fails.
 */
export async function requestEscalationNotice(
  payload: GenerateEscalationRequest
): Promise<EscalationLetterRecord> {
  logFunctionCall('escalationApi', 'requestEscalationNotice', {
    endpoint: API_CONFIG.generateEscalationEndpoint,
    ticketId: payload.ticketId,
    targetTier: payload.targetTier,
    elapsedHours: payload.elapsedHours,
    duplicateClusterCount: payload.duplicateClusterCount,
    lang: payload.lang ?? 'en',
  });

  let response: Response;
  try {
    response = await fetch(API_CONFIG.generateEscalationEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new EscalationApiError(
      'Unable to reach the NagarSetu escalation server. Check your connection and retry.',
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

  if (!response.ok || !data || data.ok !== true || !data.escalationLetter) {
    const errorMessage =
      typeof data?.error === 'string'
        ? data.error
        : `Escalation notice generation failed (HTTP ${response.status}).`;
    const errorCode = typeof data?.code === 'string' ? data.code : 'ESCALATION_FAILED';
    throw new EscalationApiError(errorMessage, response.status, errorCode);
  }

  return data.escalationLetter as EscalationLetterRecord;
}
