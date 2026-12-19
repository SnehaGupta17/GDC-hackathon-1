/**
 * @fileoverview Express Route Handler for POST /api/generate-escalation
 *
 * Feature Description:
 * Validates incoming SLA breach simulation / tier advancement payloads, delegates
 * urgent formal Escalation Notice drafting to the server-side Gemini escalation service,
 * and returns structured JSON or clear, safe error responses so the client UI can display
 * an inline retry fallback without corrupting ticket state.
 *
 * Use Cases:
 * 1. Handling 'Simulate SLA Breach (Advance Tier)' clicks for Tier 1, Tier 2, and Tier 3.
 * 2. Validating locality, category, target tier, elapsed hours, and prior unresolved steps.
 */

import type { Request, Response } from 'express';
import { SUPPORTED_LOCALITIES } from '../config/appConfig.ts';
import { CIVIC_ISSUE_CATEGORIES } from '../config/civicDirectory.ts';
import type {
  CivicIssueCategory,
  GenerateEscalationRequest,
  UiLanguage,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { generateSlaEscalationNotice } from './escalationNoticeService.ts';

const VALID_LOCALITIES = new Set(SUPPORTED_LOCALITIES.map((loc) => loc.name));
const VALID_CATEGORIES = new Set<string>(CIVIC_ISSUE_CATEGORIES);
const VALID_TARGET_TIERS = new Set<'Tier 1' | 'Tier 2' | 'Tier 3'>([
  'Tier 1',
  'Tier 2',
  'Tier 3',
]);

/**
 * Validates and sanitizes an untrusted POST /api/generate-escalation body.
 *
 * @param body - Raw Express request body.
 * @returns Discriminated validation result containing typed GenerateEscalationRequest or error.
 */
function validateEscalationBody(
  body: unknown
): { ok: true; data: GenerateEscalationRequest } | { ok: false; error: string } {
  logFunctionCall('generateEscalationRoute', 'validateEscalationBody', {
    hasBody: Boolean(body && typeof body === 'object'),
  });

  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const ticketId = typeof record.ticketId === 'string' ? record.ticketId.trim().slice(0, 64) : '';
  const localityName = typeof record.localityName === 'string' ? record.localityName.trim() : '';
  const rawCategory = typeof record.issueCategory === 'string' ? record.issueCategory.trim() : '';
  const issueCategory =
    rawCategory === 'Electricity / Power Cut'
      ? 'Apartment / Home Power Outage'
      : rawCategory === 'Streetlights'
        ? 'Streetlight Issue'
        : rawCategory;
  const targetTier = typeof record.targetTier === 'string' ? record.targetTier.trim() : '';
  const elapsedHoursNum = Number(record.elapsedHours);
  const elapsedLabel =
    typeof record.elapsedLabel === 'string' && record.elapsedLabel.trim()
      ? record.elapsedLabel.trim().slice(0, 80)
      : `${Math.max(1, Math.round(elapsedHoursNum || 48))} hours`;
  const complaintSummary =
    typeof record.complaintSummary === 'string'
      ? record.complaintSummary.trim().slice(0, 1000)
      : '';
  const capturedAtIso =
    typeof record.capturedAtIso === 'string' && !Number.isNaN(Date.parse(record.capturedAtIso))
      ? record.capturedAtIso
      : new Date().toISOString();
  const duplicateClusterCount = Math.max(
    1,
    Math.min(500, Math.round(Number(record.duplicateClusterCount) || 1))
  );

  if (!ticketId) {
    return { ok: false, error: 'ticketId is required.' };
  }
  if (!VALID_LOCALITIES.has(localityName)) {
    return { ok: false, error: 'Unsupported Pune/PCMC locality.' };
  }
  if (!VALID_CATEGORIES.has(issueCategory)) {
    return { ok: false, error: 'Unsupported civic issue category.' };
  }
  if (!VALID_TARGET_TIERS.has(targetTier as 'Tier 1' | 'Tier 2' | 'Tier 3')) {
    return { ok: false, error: 'targetTier must be Tier 1, Tier 2, or Tier 3.' };
  }
  if (!Number.isFinite(elapsedHoursNum) || elapsedHoursNum < 1 || elapsedHoursNum > 5000) {
    return { ok: false, error: 'elapsedHours must be a valid positive number.' };
  }

  const rawSteps = Array.isArray(record.priorUnresolvedSteps) ? record.priorUnresolvedSteps : [];
  const priorUnresolvedSteps = rawSteps
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, 6)
    .map((item) => item.trim().slice(0, 260));

  if (priorUnresolvedSteps.length === 0) {
    priorUnresolvedSteps.push('Tier 0 initial field resolution window elapsed without closure.');
  }

  const coordinatesText =
    typeof record.coordinatesText === 'string' && record.coordinatesText.trim()
      ? record.coordinatesText.trim().slice(0, 120)
      : 'Manual Locality';
  const isFinalReminder = record.isFinalReminder === true && targetTier === 'Tier 3';
  const rawLang = typeof record.lang === 'string' ? record.lang.trim().toLowerCase() : 'en';
  const lang: UiLanguage = rawLang === 'mr' ? 'mr' : 'en';

  return {
    ok: true,
    data: {
      ticketId,
      issueCategory: issueCategory as CivicIssueCategory,
      localityName,
      coordinatesText,
      targetTier: targetTier as 'Tier 1' | 'Tier 2' | 'Tier 3',
      isFinalReminder,
      elapsedHours: Math.round(elapsedHoursNum),
      elapsedLabel,
      priorUnresolvedSteps,
      complaintSummary: complaintSummary || `${issueCategory} reported in ${localityName}.`,
      duplicateClusterCount,
      capturedAtIso,
      lang,
    },
  };
}

/**
 * Express POST handler for /api/generate-escalation.
 *
 * @param req - Incoming Express request.
 * @param res - Outgoing Express response.
 */
export async function handleGenerateEscalation(req: Request, res: Response): Promise<void> {
  logFunctionCall('generateEscalationRoute', 'handleGenerateEscalation', {
    method: req.method,
    path: req.path,
  });

  const validation = validateEscalationBody(req.body);
  if (!validation.ok) {
    res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      error: validation.error,
    });
    return;
  }

  try {
    const escalationLetter = await generateSlaEscalationNotice(validation.data);
    res.status(200).json({
      ok: true,
      escalationLetter,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (/GEMINI_API_KEY/i.test(msg)) {
      res.status(503).json({
        ok: false,
        code: 'API_KEY_MISSING',
        error: 'Gemini API key is not configured on the server. Check Settings > Secrets.',
      });
      return;
    }
    if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(msg)) {
      res.status(403).json({
        ok: false,
        code: 'API_KEY_INVALID',
        error: 'Gemini API key was rejected. Please verify your API key in Settings > Secrets.',
      });
      return;
    }
    if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'AI escalation service is temporarily busy. Click Retry to generate the notice.',
      });
      return;
    }

    res.status(502).json({
      ok: false,
      code: 'UPSTREAM_ERROR',
      error:
        'Could not generate the formal escalation notice right now. Your ticket tier was preserved—click Retry to try again.',
    });
  }
}
