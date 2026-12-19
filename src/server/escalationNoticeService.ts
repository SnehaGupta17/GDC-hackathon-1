/**
 * @fileoverview Server-Side SLA Escalation Notice Generation Service
 *
 * Feature Description:
 * Reuses the shared resilient server-side Gemini helper ('gemini-4-hydrogen' with
 * thinking_level: 'low', automatic retry + fallback to 'gemini-3.1-flash-lite' on 503)
 * to draft urgent, formal SLA Escalation Notices when a citizen advances an unresolved
 * ticket to Tier 1 (Department), Tier 2 (Ward Officer & Local Nagarsevak), or Tier 3
 * (Local MLA). Explicitly cites the ticket ID, Pune/PCMC locality, exact elapsed SLA
 * hours/days, duplicate cluster volume (if applicable), and prior unresolved tiers/steps.
 *
 * Use Cases:
 * 1. Generating a Tier 1 official department escalation notice after Tier 0 breach.
 * 2. Generating a Tier 2 Ward Officer & Nagarsevak accountability notice after Tier 1 breach.
 * 3. Generating a Tier 3 Local MLA systemic delay escalation notice after Tier 2 breach.
 */

import { buildEscalationDirectoryForComplaint } from '../config/civicDirectory.ts';
import type {
  EscalationLetterRecord,
  GenerateEscalationRequest,
  UiLanguage,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { invokeResilientGeminiJson } from './geminiInvoker.ts';

/** JSON schema enforcing structured formal escalation notice output. */
const ESCALATION_NOTICE_SCHEMA = {
  type: 'object',
  properties: {
    subject: {
      type: 'string',
      description:
        'Urgent official escalation email subject line citing the target tier, issue category, locality, elapsed SLA duration, and ticket ID.',
    },
    noticeEnglish: {
      type: 'string',
      description:
        'Crisp, urgent, formal Escalation Notice in English (6-10 lines) addressed directly to the NEW tier authority, explicitly citing exact elapsed SLA hours/days, ticket ID, locality, duplicate cluster count if >= 2, and every prior unresolved tier/step.',
    },
    noticeMarathi: {
      type: 'string',
      description:
        'Concise, respectful, urgent formal Escalation Notice in Devanagari Marathi (5-8 lines) citing the elapsed SLA duration, prior unresolved tiers, and demanding immediate intervention.',
    },
    urgencyDirective: {
      type: 'string',
      description:
        'One crisp sentence stating the immediate accountability action expected from this authority.',
    },
  },
  required: ['subject', 'noticeEnglish', 'noticeMarathi', 'urgencyDirective'],
};

/** System instruction for generating realistic Pune/PCMC SLA Escalation Notices. */
const ESCALATION_SYSTEM_INSTRUCTION = [
  'You are NagarSetu (नगरसेतू), a civic accountability escalation assistant for Pune and Pimpri-Chinchwad (PCMC) citizens.',
  'Draft a formal, firm, respectful, and urgent SLA Breach Escalation Notice addressed to the newly escalated civic authority.',
  'Requirements:',
  '1. Explicitly state the exact elapsed SLA time (hours and days) since the complaint was logged.',
  '2. Explicitly cite EVERY prior unresolved tier and missed/unfulfilled action step provided in the prompt.',
  '3. If duplicateClusterCount >= 2, explicitly highlight that multiple citizen reports exist in the same locality, indicating a clustered civic backlog.',
  '4. Keep noticeEnglish and noticeMarathi ready to send via email or WhatsApp without markdown fences or empty placeholders like [Insert Date].',
].join('\n');

/**
 * Resolves the exact recipient name, role, email, and WhatsApp destination for a target tier.
 *
 * @param request - Validated escalation request containing locality, category, and target tier.
 * @returns Matched recipient details from the centralized Pune/PCMC/MSEDCL directory.
 */
function resolveTargetAuthority(request: GenerateEscalationRequest): {
  recipientName: string;
  recipientRole: string;
  recipientEmail: string;
  whatsappNumber: string;
  authorityLabel: string;
} {
  const { responsibleAuthority, authorityMap } = buildEscalationDirectoryForComplaint(
    request.localityName,
    request.issueCategory
  );

  if (request.targetTier === 'Tier 1') {
    return {
      recipientName: authorityMap.tier1.departmentName,
      recipientRole: `${responsibleAuthority} · Official Department Desk (${authorityMap.tier1.portalName})`,
      recipientEmail: authorityMap.tier1.officialEmail,
      whatsappNumber: authorityMap.tier1.whatsappNumber,
      authorityLabel: `${responsibleAuthority} (${authorityMap.tier1.departmentName})`,
    };
  }

  if (request.targetTier === 'Tier 2') {
    return {
      recipientName: `${authorityMap.tier2.wardOfficerName} & ${authorityMap.tier2.nagarsevakName}`,
      recipientRole: `Tier 2 Ward Escalation · ${authorityMap.tier2.wardOfficeDetails}`,
      recipientEmail:
        authorityMap.tier2.officialEmail || authorityMap.tier1.officialEmail,
      whatsappNumber: authorityMap.tier1.whatsappNumber,
      authorityLabel: `${authorityMap.tier2.wardOfficerName} / ${authorityMap.tier2.nagarsevakName}`,
    };
  }

  return {
    recipientName: authorityMap.tier3.mlaName,
    recipientRole: `Tier 3 Constituency Escalation · ${authorityMap.tier3.constituency}`,
    recipientEmail:
      authorityMap.tier3.officialEmail || authorityMap.tier1.officialEmail,
    whatsappNumber: authorityMap.tier1.whatsappNumber,
    authorityLabel: `${authorityMap.tier3.mlaName} (${authorityMap.tier3.constituency})`,
  };
}

/**
 * Generates an urgent formal SLA Escalation Notice via the shared resilient server-side
 * Gemini helper ('gemini-4-hydrogen' -> 'gemini-3.1-flash-lite' on 503).
 *
 * @param request - Validated GenerateEscalationRequest payload.
 * @returns Persisted-ready EscalationLetterRecord with English & Marathi notices and recipient contacts.
 */
export async function generateSlaEscalationNotice(
  request: GenerateEscalationRequest
): Promise<EscalationLetterRecord> {
  const uiLang: UiLanguage = request.lang === 'mr' ? 'mr' : 'en';
  logFunctionCall('escalationNoticeService', 'generateSlaEscalationNotice', {
    ticketId: request.ticketId,
    issueCategory: request.issueCategory,
    localityName: request.localityName,
    targetTier: request.targetTier,
    isFinalReminder: Boolean(request.isFinalReminder),
    elapsedHours: request.elapsedHours,
    duplicateClusterCount: request.duplicateClusterCount,
    lang: uiLang,
  });

  const target = resolveTargetAuthority(request);
  const priorStepsBlock = request.priorUnresolvedSteps
    .map((step, index) => `${index + 1}. ${step}`)
    .join('\n');

  const isFinalReminder = Boolean(request.isFinalReminder && request.targetTier === 'Tier 3');
  const gpsLine = request.coordinatesText?.trim() || 'Manual Locality';
  const formattedSubmissionTime = (() => {
    const parsedDate = new Date(request.capturedAtIso);
    if (Number.isNaN(parsedDate.getTime())) {
      return request.capturedAtIso;
    }
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(parsedDate);
  })();

  const noticeTypeLine = isFinalReminder
    ? 'FINAL PUBLIC ACCOUNTABILITY & MLA FOLLOW-UP REMINDER (Tier 3 SLA Deadline Expired Without Resolution)'
    : `Formal ${request.targetTier} SLA Breach Escalation Notice`;

  const uiLangInstruction =
    uiLang === 'mr'
      ? 'ACTIVE UI LANGUAGE IS MARATHI (mr): Write "subject" and "urgencyDirective" in natural, formal Pune/PCMC civic Marathi (Devanagari script). Still ALWAYS provide BOTH complete "noticeEnglish" AND complete "noticeMarathi" for bilingual dispatch.'
      : 'ACTIVE UI LANGUAGE IS ENGLISH (en): Write "subject" and "urgencyDirective" in crisp English, and ALWAYS provide BOTH complete "noticeEnglish" AND complete "noticeMarathi".';

  const prompt = [
    `Generate an urgent ${noticeTypeLine} with these exact verified facts:`,
    `- Ticket Reference: ${request.ticketId}`,
    `- Civic Issue Category: ${request.issueCategory}`,
    `- Locality / Ward: ${request.localityName}`,
    `- Verified GPS / Location: ${gpsLine}`,
    `- Original Submission Timestamp (IST): ${formattedSubmissionTime}`,
    `- Addressed TO: ${request.targetTier} — ${target.recipientName} (${target.recipientRole})`,
    `- Exact Elapsed SLA Time: ${request.elapsedHours} hours (${request.elapsedLabel})`,
    `- Active Duplicate Cluster Count in ${request.localityName}: ${request.duplicateClusterCount} open ticket(s)`,
    `- Issue Summary: ${request.complaintSummary}`,
    `- Active UI Language: ${uiLang}`,
    '- Missed SLA Deadlines & Prior Unresolved Tiers:',
    priorStepsBlock,
    '',
    uiLangInstruction,
    isFinalReminder
      ? 'This ticket already reached Tier 3 (Local MLA) and the final SLA deadline has now expired without resolution. Draft a firm, respectful, high-impact Final Public Accountability & MLA Follow-Up Reminder suitable for email and public citizen sharing, citing the exact elapsed hours/days, GPS/locality, timestamp, and all prior unresolved tiers.'
      : 'Write a crisp, high-impact formal Escalation Notice in English and Devanagari Marathi explicitly citing the missed SLA deadline, exact elapsed hours/days, locality/GPS, timestamp, and every prior unresolved tier above.',
  ].join('\n');

  const { parsed, modelUsed, usedFallbackModel } = await invokeResilientGeminiJson({
    operationName: isFinalReminder ? 'generateFinalMlaReminder' : 'generateSlaEscalationNotice',
    systemInstruction: ESCALATION_SYSTEM_INSTRUCTION,
    input: prompt,
    responseSchema: ESCALATION_NOTICE_SCHEMA,
  });

  const subjectPrefix = isFinalReminder
    ? `FINAL PUBLIC / MLA ACCOUNTABILITY REMINDER (${request.elapsedLabel} Unresolved)`
    : `URGENT ${request.targetTier} SLA Breach Escalation (${request.elapsedLabel})`;

  const subject = String(
    parsed.subject ||
      `${subjectPrefix} — ${request.issueCategory} at ${request.localityName} [${request.ticketId}]`
  ).trim();

  const noticeEnglish = String(
    parsed.noticeEnglish ||
      `To,\n${target.recipientName}\n${target.recipientRole}\n\nSubject: ${subject}\n\nTicket ${request.ticketId} regarding ${request.issueCategory} at ${request.localityName} (${gpsLine}), originally submitted on ${formattedSubmissionTime}, remains unresolved after ${request.elapsedHours} hours (${request.elapsedLabel}). Missed SLA deadlines:\n${priorStepsBlock}\n\nWe request immediate ${isFinalReminder ? 'publicly accountable intervention and written status confirmation from the Hon. MLA office' : `${request.targetTier} intervention and written resolution confirmation`}.`
  ).trim();

  const noticeMarathi = String(
    parsed.noticeMarathi ||
      `प्रति,\n${target.recipientName}\n\nविषय: ${isFinalReminder ? 'अंतिम सार्वजनिक व आमदार स्तरावरील स्मरणपत्र' : `तातडीची ${request.targetTier} SLA उल्लंघन तक्रार`} (${request.elapsedLabel}) — ${request.localityName} [${request.ticketId}]\n\n${request.localityName} (${gpsLine}) येथील ${request.issueCategory} संदर्भातील तक्रार (नोंदणी: ${formattedSubmissionTime}) ${request.elapsedHours} तास (${request.elapsedLabel}) उलटूनही प्रलंबित आहे. कृपया तात्काळ कारवाई करावी.`
  ).trim();

  const urgencyDirective = String(
    parsed.urgencyDirective ||
      (isFinalReminder
        ? `Final Tier 3 deadline breached after ${request.elapsedLabel}; immediate public-record intervention from the Constituency Office is requested.`
        : `Immediate ${request.targetTier} intervention required after ${request.elapsedLabel} of unresolved SLA breach.`)
  ).trim();

  return {
    id: `ESC-${request.ticketId}-${request.targetTier.replace(/\s+/g, '')}-${isFinalReminder ? 'REM-' : ''}${Date.now()}`,
    tier: request.targetTier,
    isFinalReminder,
    generatedAtIso: new Date().toISOString(),
    recipientName: target.recipientName,
    recipientRole: target.recipientRole,
    recipientEmail: target.recipientEmail,
    whatsappNumber: target.whatsappNumber,
    subject,
    noticeEnglish,
    noticeMarathi,
    urgencyDirective,
    elapsedHours: request.elapsedHours,
    elapsedLabel: request.elapsedLabel,
    priorUnresolvedSteps: request.priorUnresolvedSteps,
    modelUsed,
    usedFallbackModel,
  };
}
