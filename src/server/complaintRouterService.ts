/**
 * @fileoverview Server-Side Gemini Multimodal Authenticity Guard & 4-Tier Civic Router
 *
 * Feature Description:
 * Invokes the server-side @google/genai Interactions API (ai.interactions.create) using
 * primary model 'gemini-4-hydrogen' (thinking_level: 'low') with automatic retry and
 * seamless fallback to 'gemini-3.1-flash-lite' on 503 high-demand errors. Analyzes all
 * three citizen inputs together—captured/uploaded photo, selected Pune/PCMC locality,
 * and Marathi/Hindi/English complaint description—to perform:
 * 1. AI Authenticity & Spoof Guard (rejects AI-generated art, photos of digital screens/
 *    monitors, selfies, or unrelated images with a clear explanation).
 * 2. Smart Classification into 6 canonical civic categories mapped to 3 problem-adaptive
 *    4-tier SLA schedules (Fast-Fix Daily, Medium-Repair, Heavy Civil Work).
 * 3. Formal Bilingual Complaint Drafting in both English and Devanagari Marathi.
 * 4. Deterministic 4-Tier Authority & Portal Mapping (PMC, PCMC, MSEDCL).
 *
 * Use Cases:
 * 1. Blocking fake/spoofed photos before any citizen ticket is stored.
 * 2. Routing authentic Pune/PCMC grievances directly to Tier 0 ground technicians and
 *    Tier 1 portals (PCMC Smart Sarathi, PMC Care PGRS, MSEDCL ICRS).
 * 3. Recovering automatically from transient 503 high-demand spikes via 'gemini-3.1-flash-lite'.
 */

import { findLocalityByName } from '../config/appConfig.ts';
import {
  CIVIC_ISSUE_CATEGORIES,
  buildEscalationDirectoryForComplaint,
} from '../config/civicDirectory.ts';
import type {
  AuthenticityRejectionResult,
  AuthenticityVerdict,
  CivicIssueCategory,
  ComplaintRoutingResult,
  ComplaintSeverity,
  UiLanguage,
  VerifyComplaintRequest,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { invokeResilientGeminiJson } from './geminiInvoker.ts';

/** Supported raster image MIME types accepted from the canvas watermark pipeline. */
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Discriminated result returned by verifyAndRouteComplaint. */
export type ComplaintVerificationOutcome =
  | { authentic: true; routing: ComplaintRoutingResult }
  | { authentic: false; rejection: AuthenticityRejectionResult };

/** Strict JSON Schema enforcing Spoof Guard, 6-category classification, and bilingual formal drafts. */
const ROUTING_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    isAuthenticCivicIssue: {
      type: 'boolean',
      description:
        'True ONLY if the photo shows a genuine real-world civic infrastructure, utility, sanitation, road, streetlight, drainage, water, or electricity issue. False if AI-generated, a photo of a digital screen/monitor/phone, a selfie/portrait, meme, blank room, or unrelated object.',
    },
    authenticityVerdict: {
      type: 'string',
      enum: [
        'Verified Real-World Civic Issue',
        'Rejected: AI-Generated Image',
        'Rejected: Digital Screen / Monitor Photo',
        'Rejected: Unrelated / Selfie / Non-Civic',
      ],
      description: 'Authenticity verification verdict from visual inspection.',
    },
    authenticityReason: {
      type: 'string',
      description:
        'Clear 1-2 sentence explanation of what is visually seen in the photo and why it was verified as genuine OR rejected as spoofed/unrelated.',
    },
    issueCategory: {
      type: 'string',
      enum: [
        'Apartment / Home Power Outage',
        'Solid Waste / Garbage',
        'Streetlight Issue',
        'Minor Water / Drainage',
        'Roads / Potholes',
        'Major Pipeline',
      ],
      description:
        'Exact civic category from the 6 supported categories. Strictly separate "Apartment / Home Power Outage" (MSEDCL household/building supply outage) from "Streetlight Issue" (municipal street lamp/pole issue).',
    },
    severity: {
      type: 'string',
      enum: ['Critical', 'High', 'Medium', 'Low'],
      description: 'Assessed severity based on citizen safety hazard, urgency, and visual evidence.',
    },
    summaryEnglish: {
      type: 'string',
      description: 'Concise 1-2 sentence factual English summary of the civic grievance.',
    },
    summaryMarathi: {
      type: 'string',
      description: 'Concise 1-2 sentence factual Devanagari Marathi summary of the civic grievance.',
    },
    formalDraftEnglish: {
      type: 'string',
      description:
        'Crisp, ready-to-send formal grievance message in English addressed to the civic authority, explicitly including the issue category, verified locality & GPS (or Manual Locality), capture timestamp, urgency/severity, and specific requested ground action.',
    },
    formalDraftMarathi: {
      type: 'string',
      description:
        'Crisp, respectful, ready-to-send formal grievance message in Devanagari Marathi addressed to the civic authority, explicitly including the issue category, verified locality & GPS (or Manual Locality), capture timestamp, urgency/severity, and requested ground action.',
    },
    photoVerificationNote: {
      type: 'string',
      description:
        'Brief visual confirmation noting key observable details in the photo matching the citizen report, written in the requested UI language.',
    },
    localizedCategoryLabel: {
      type: 'string',
      description:
        'Display label for the classified civic issue category written in the requested UI language (natural Devanagari Marathi when UI language is mr, English when en).',
    },
    localizedUrgencyLabel: {
      type: 'string',
      description:
        'Short urgency/severity display label written in the requested UI language (e.g., "अतितातडीचे" / "उच्च प्राधान्य" when mr, or "Critical" / "High" when en).',
    },
  },
  required: [
    'isAuthenticCivicIssue',
    'authenticityVerdict',
    'authenticityReason',
    'issueCategory',
    'severity',
    'summaryEnglish',
    'summaryMarathi',
    'formalDraftEnglish',
    'formalDraftMarathi',
    'photoVerificationNote',
    'localizedCategoryLabel',
    'localizedUrgencyLabel',
  ],
};

/** System instruction combining Spoof Guard rules, 6-category taxonomy, and formal bilingual drafting. */
const SYSTEM_INSTRUCTION = [
  'You are NagarSetu (नगरसेतू), an official civic grievance verification, spoof-guard, and routing AI for Pune and Pimpri-Chinchwad (PCMC), Maharashtra, India.',
  'You analyze THREE inputs together: (1) the submitted photograph, (2) the selected Pune/PCMC locality & GPS/timestamp, and (3) the citizen complaint description in Marathi, Hindi, or English.',
  '',
  'STEP 1 — AI AUTHENTICITY & SPOOF GUARD (CRITICAL):',
  '- Note that the semi-transparent dark verification footer strip at the very bottom reading "NagarSetu · <Area>" with "LIVE VERIFIED" or "DEMO SAMPLE" is added automatically by our own app canvas. NEVER reject an image because of this NagarSetu watermark strip.',
  '- Inspect the MAIN PHOTOGRAPH itself:',
  '  * Reject as "Rejected: AI-Generated Image" if it shows obvious AI synthesis, glossy/impossible textures, warped text/signs, or CGI rendering.',
  '  * Reject as "Rejected: Digital Screen / Monitor Photo" if it is a photo taken of another laptop/phone/TV screen (visible bezels, moire pixel grids, browser UI, cursor).',
  '  * Reject as "Rejected: Unrelated / Selfie / Non-Civic" if it is a selfie, human portrait, indoor desk/bedroom, food, pet, blank wall, meme, or anything not showing a real-world civic/utility issue.',
  '  * Note: For legitimate power-outage reports, a real dark street/dark room/switched-off meter box/sparking pole/blackout scene matching a power cut complaint IS a valid real-world civic issue.',
  '- If rejected, set isAuthenticCivicIssue = false and give a clear, polite, specific authenticityReason explaining exactly what was detected.',
  '',
  'STEP 2 — SMART CLASSIFICATION INTO EXACTLY ONE OF 6 CATEGORIES (STRICTLY SEPARATE POWER OUTAGE FROM STREETLIGHTS):',
  '1. "Apartment / Home Power Outage" — residential/apartment/home/society power cut, feeder outage, fuse off, meter-room outage, transformer spark, snapped supply wire (handled by MSEDCL / Mahavitaran). NEVER use this for road streetlights.',
  '2. "Solid Waste / Garbage" — uncollected garbage piles, overflowing bins, illegal waste dumping, uncleared street waste (municipal).',
  '3. "Streetlight Issue" — non-functional public street lamps, flickering/broken road light poles, dark public roads or footpaths (municipal Electrical Dept — NEVER classify streetlights as power outage).',
  '4. "Minor Water / Drainage" — clogged storm drains, minor gutter/chamber overflow, localized water stagnation, minor tap/service pipe leak (municipal).',
  '5. "Roads / Potholes" — potholes, broken/uneven road surfaces, damaged footpaths, dug-up uncapped roads (municipal).',
  '6. "Major Pipeline" — burst main water supply pipeline, heavy pressurized gushing water leak, major trunk sewer rupture (municipal).',
  '',
  'STEP 3 — FORMAL BILINGUAL COMPLAINT DRAFTS (ENGLISH & MARATHI):',
  '- Write crisp, ready-to-paste formal complaints in BOTH English (formalDraftEnglish) and accurate Devanagari Marathi (formalDraftMarathi).',
  '- Each draft MUST include: Issue Category, Verified Locality & GPS (or Manual Locality), Capture Date/Time, Urgency/Severity, and a clear request for immediate inspection and resolution.',
  '- Keep drafts professional, concise (5-8 lines each), and free of markdown fences or placeholder brackets like [Your Name].',
].join('\n');

/**
 * Extracts raw MIME type and base64 payload from a validated image data URL.
 *
 * @param imageDataUrl - Base64 data URL (e.g. data:image/jpeg;base64,...).
 * @returns Object containing verified mimeType and raw base64 string.
 * @throws Error if format or MIME type is invalid.
 */
function parseImageDataUrl(imageDataUrl: string): { mimeType: string; base64Data: string } {
  logFunctionCall('complaintRouterService', 'parseImageDataUrl', {
    imageDataUrl,
  });

  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)$/);
  if (!match) {
    throw new Error('Invalid image format. Expected a base64 encoded JPEG, PNG, or WebP image.');
  }

  const mimeType = match[1].toLowerCase();
  const base64Data = match[2].replace(/\s+/g, '');

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`Unsupported image MIME type: ${mimeType}.`);
  }
  if (!base64Data) {
    throw new Error('Image payload is empty.');
  }

  return { mimeType, base64Data };
}

/**
 * Formats an ISO timestamp into a readable IST/en-IN string for formal complaint drafts.
 *
 * @param iso - Capture ISO timestamp.
 * @returns Formatted date and time string.
 */
function formatTimestampForPrompt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

/**
 * Builds the multimodal text prompt combining locality context, GPS, timestamp, and citizen description.
 *
 * @param request - Validated complaint verification request payload.
 * @returns Structured plain-text prompt for the Gemini Interactions call.
 */
function buildComplaintPrompt(request: VerifyComplaintRequest): string {
  logFunctionCall('complaintRouterService', 'buildComplaintPrompt', {
    localityName: request.localityName,
    languageCode: request.languageCode,
    verificationMode: request.verificationMode,
    hasCoordinates: Boolean(request.coordinates),
    complaintLength: request.complaintText.length,
  });

  const localityInfo = findLocalityByName(request.localityName);
  const wardDisplay = request.wardLabel || localityInfo?.wardLabel || localityInfo?.zoneLabel || '';
  const jurisdictionHint = localityInfo
    ? `${localityInfo.name} (${localityInfo.marathiName}) — Municipal Jurisdiction: ${localityInfo.municipalBody}${wardDisplay ? ` (${wardDisplay})` : ''}`
    : request.localityName;

  const isManual = request.locationSource === 'MANUAL LOCALITY' || !request.coordinates;
  const gpsLine = !isManual && request.coordinates
    ? `GPS LOCKED · ${request.coordinates.latitude.toFixed(5)}° N, ${request.coordinates.longitude.toFixed(5)}° E`
    : 'Manual Locality';

  const formattedTime = formatTimestampForPrompt(request.capturedAtIso);
  const uiLang: UiLanguage = request.lang === 'mr' ? 'mr' : 'en';
  const uiLanguageInstruction =
    uiLang === 'mr'
      ? 'ACTIVE UI LANGUAGE IS MARATHI (mr): Write authenticityReason, photoVerificationNote, localizedCategoryLabel, and localizedUrgencyLabel in natural, everyday Pune/PCMC civic Marathi (Devanagari script). Still keep canonical English enum values for issueCategory, authenticityVerdict, and severity, AND ALWAYS provide BOTH formalDraftEnglish and formalDraftMarathi.'
      : 'ACTIVE UI LANGUAGE IS ENGLISH (en): Write authenticityReason, photoVerificationNote, localizedCategoryLabel, and localizedUrgencyLabel in clear English, AND ALWAYS provide BOTH formalDraftEnglish and formalDraftMarathi.';

  return [
    'Citizen Civic Grievance Submission (Analyze Photo + Locality + Description Together):',
    `- Locality / Ward: ${jurisdictionHint}`,
    ...(request.streetLabel ? [`- Detected Street / Sub-Area: ${request.streetLabel}`] : []),
    `- Location Tag & Coordinates: ${gpsLine}`,
    `- Capture Timestamp (IST): ${formattedTime}`,
    `- Capture Mode Badge: ${request.verificationMode}`,
    `- Active UI Display Language: ${uiLang}`,
    `- Citizen Input Language: ${request.languageCode}`,
    `- Citizen Complaint Description: ${request.complaintText.trim()}`,
    '',
    uiLanguageInstruction,
    'First perform the AI Authenticity & Spoof Guard check on the photo. If genuine, classify into one of the 6 categories and draft formal English and Marathi grievance letters containing the category, locality/ward/GPS (or Manual Locality), timestamp, and urgency.',
  ].join('\n');
}

/**
 * Maps any model-returned category string cleanly into one of the 6 canonical CivicIssueCategory values.
 *
 * @param rawCategory - Raw issueCategory string from Gemini JSON output.
 * @returns Validated CivicIssueCategory.
 */
function normalizeIssueCategory(rawCategory: unknown): CivicIssueCategory {
  const str = String(rawCategory || '').trim();
  if (CIVIC_ISSUE_CATEGORIES.includes(str as CivicIssueCategory)) {
    return str as CivicIssueCategory;
  }
  // Check Streetlight BEFORE generic electric/power terms to strictly separate them
  if (/street\s*light|lamp|pole\s*light|dark\s*road/i.test(str)) {
    return 'Streetlight Issue';
  }
  if (/power|electric|msedcl|wire|transformer|outage|fuse|blackout/i.test(str)) {
    return 'Apartment / Home Power Outage';
  }
  if (/garbage|waste|trash|dump|sanit/i.test(str)) {
    return 'Solid Waste / Garbage';
  }
  if (/major|burst|trunk|main.*pipe/i.test(str)) {
    return 'Major Pipeline';
  }
  if (/road|pothole|footpath|asphalt/i.test(str)) {
    return 'Roads / Potholes';
  }
  return 'Minor Water / Drainage';
}

/**
 * Validates and enriches parsed JSON from Gemini into either a Spoof Guard rejection
 * or a complete ComplaintRoutingResult with 4-tier SLA schedules and authority portals.
 *
 * @param raw - Parsed JSON object returned by Gemini.
 * @param request - Original validated citizen request.
 * @param modelUsed - Exact Gemini model ID that produced the output.
 * @param usedFallbackModel - True when fallback model ('gemini-3.1-flash-lite') served the response.
 * @returns Discriminated ComplaintVerificationOutcome.
 */
function buildOutcomeFromModelOutput(
  raw: Record<string, unknown>,
  request: VerifyComplaintRequest,
  modelUsed: string,
  usedFallbackModel: boolean
): ComplaintVerificationOutcome {
  logFunctionCall('complaintRouterService', 'buildOutcomeFromModelOutput', {
    isAuthenticCivicIssue: Boolean(raw.isAuthenticCivicIssue),
    rawVerdict: raw.authenticityVerdict,
    rawCategory: raw.issueCategory,
    modelUsed,
    usedFallbackModel,
  });

  const validVerdicts: AuthenticityVerdict[] = [
    'Verified Real-World Civic Issue',
    'Rejected: AI-Generated Image',
    'Rejected: Digital Screen / Monitor Photo',
    'Rejected: Unrelated / Selfie / Non-Civic',
  ];

  const isAuthentic = raw.isAuthenticCivicIssue === true;
  const verdict = validVerdicts.includes(raw.authenticityVerdict as AuthenticityVerdict)
    ? (raw.authenticityVerdict as AuthenticityVerdict)
    : isAuthentic
      ? 'Verified Real-World Civic Issue'
      : 'Rejected: Unrelated / Selfie / Non-Civic';

  const authenticityReason = String(
    raw.authenticityReason ||
      (isAuthentic
        ? 'Photo visually confirms a real-world civic issue matching the submitted description.'
        : 'Submitted image does not appear to depict a genuine real-world civic issue.')
  ).trim();

  if (!isAuthentic) {
    return {
      authentic: false,
      rejection: {
        verdict:
          verdict === 'Verified Real-World Civic Issue'
            ? 'Rejected: Unrelated / Selfie / Non-Civic'
            : verdict,
        reason: authenticityReason,
        modelUsed,
        usedFallbackModel,
      },
    };
  }

  const issueCategory = normalizeIssueCategory(raw.issueCategory);
  const validSeverities: ComplaintSeverity[] = ['Critical', 'High', 'Medium', 'Low'];
  const severity = validSeverities.includes(raw.severity as ComplaintSeverity)
    ? (raw.severity as ComplaintSeverity)
    : 'High';

  const { responsibleAuthority, startingTier, slaSchedule, authorityMap } =
    buildEscalationDirectoryForComplaint(request.localityName, issueCategory);

  const gpsText = request.coordinates
    ? `${request.coordinates.latitude.toFixed(5)}° N, ${request.coordinates.longitude.toFixed(5)}° E`
    : 'Manual Locality';
  const formattedTime = formatTimestampForPrompt(request.capturedAtIso);

  const summaryEnglish = String(
    raw.summaryEnglish || `${issueCategory} reported in ${request.localityName}.`
  ).trim();
  const summaryMarathi = String(
    raw.summaryMarathi || `${request.localityName} येथे ${issueCategory} संदर्भात नागरी तक्रार नोंदवली आहे.`
  ).trim();

  const isTierZeroStart = startingTier === 'Tier 0';
  const activeTierStep = isTierZeroStart ? slaSchedule.tiers.tier0 : slaSchedule.tiers.tier1;

  const formalDraftEnglish = String(
    raw.formalDraftEnglish ||
      `Subject: Urgent Civic Grievance — ${issueCategory} at ${request.localityName}\n\nTo,\n${authorityMap.tier1.departmentName} (${responsibleAuthority})\n\nI am reporting a verified ${issueCategory} issue at ${request.localityName} (${gpsText}), captured on ${formattedTime} with ${severity} urgency.\n\nDetails: ${request.complaintText.trim()}\n\nKindly arrange immediate inspection and resolution within the ${activeTierStep.windowLabel} ${startingTier} SLA window.`
  ).trim();

  const formalDraftMarathi = String(
    raw.formalDraftMarathi ||
      `विषय: तातडीची नागरी तक्रार — ${issueCategory} (${request.localityName})\n\nप्रति,\n${authorityMap.tier1.departmentName} (${responsibleAuthority})\n\n${request.localityName} (${gpsText}) येथे दिनांक ${formattedTime} रोजी नोंदवलेल्या ${issueCategory} या समस्येबाबत ही अधिकृत तक्रार सादर करीत आहे (तातडीची पातळी: ${severity}).\n\nतपशील: ${request.complaintText.trim()}\n\nकृपया ${activeTierStep.windowLabel} च्या आत तात्काळ पाहणी व निवारण करावे ही नम्र विनंती.`
  ).trim();

  const routing: ComplaintRoutingResult = {
    isAuthenticCivicIssue: true,
    authenticityVerdict: 'Verified Real-World Civic Issue',
    authenticityReason,
    issueCategory,
    responsibleAuthority,
    authorityDepartment: authorityMap.tier1.departmentName,
    startingTier,
    suggestedTier: startingTier,
    tierRationale: isTierZeroStart
      ? `${slaSchedule.effortGroup}: Starts at Tier 0 (${slaSchedule.tiers.tier0.windowLabel} — MSEDCL sub-station lineman & instant missed-call/1912/SMS dispatch).`
      : `${slaSchedule.effortGroup}: Starts directly at Tier 1 (${slaSchedule.tiers.tier1.windowLabel} — ${authorityMap.tier1.portalName} & official WhatsApp dispatch).`,
    severity,
    summaryEnglish,
    summaryMarathi,
    formalDrafts: {
      english: formalDraftEnglish,
      marathi: formalDraftMarathi,
    },
    recommendedNextSlaAction: isTierZeroStart
      ? `Contact MSEDCL Tier 0 lineman, missed-call (022-5089-7100), 1912 helpline, or NOPOWER SMS first, or log a docket on ${authorityMap.tier1.portalName}.`
      : `Submit immediately via ${authorityMap.tier1.portalName} or ${authorityMap.tier1.whatsappLabel} (${slaSchedule.tiers.tier1.windowLabel} Tier 1 SLA).`,
    slaWindowHours: activeTierStep.windowHours,
    photoVerificationNote: String(
      raw.photoVerificationNote || authenticityReason
    ).trim(),
    localizedCategoryLabel:
      typeof raw.localizedCategoryLabel === 'string' && raw.localizedCategoryLabel.trim()
        ? raw.localizedCategoryLabel.trim()
        : undefined,
    localizedUrgencyLabel:
      typeof raw.localizedUrgencyLabel === 'string' && raw.localizedUrgencyLabel.trim()
        ? raw.localizedUrgencyLabel.trim()
        : undefined,
    responseLang: request.lang === 'mr' ? 'mr' : 'en',
    slaSchedule,
    authorityMap,
    modelUsed,
    usedFallbackModel,
  };

  return {
    authentic: true,
    routing,
  };
}

/**
 * Verifies image authenticity (Spoof Guard) and routes a civic complaint using the
 * shared resilient server-side Gemini helper ('gemini-4-hydrogen' with thinking_level:
 * 'low', automatic retry + fallback to 'gemini-3.1-flash-lite' on 503 high-demand).
 *
 * @param request - Validated VerifyComplaintRequest payload from the Express route.
 * @returns Discriminated ComplaintVerificationOutcome (verified routing OR spoof rejection).
 */
export async function verifyAndRouteComplaint(
  request: VerifyComplaintRequest
): Promise<ComplaintVerificationOutcome> {
  logFunctionCall('complaintRouterService', 'verifyAndRouteComplaint', {
    localityName: request.localityName,
    languageCode: request.languageCode,
    lang: request.lang ?? 'en',
    verificationMode: request.verificationMode,
    hasCoordinates: Boolean(request.coordinates),
    imageDataUrl: request.imageDataUrl,
  });

  const { mimeType, base64Data } = parseImageDataUrl(request.imageDataUrl);
  const promptText = buildComplaintPrompt(request);

  const { parsed, modelUsed, usedFallbackModel } = await invokeResilientGeminiJson({
    operationName: 'verifyAndRouteComplaint',
    systemInstruction: SYSTEM_INSTRUCTION,
    responseSchema: ROUTING_RESPONSE_SCHEMA,
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: promptText,
      },
    ],
  });

  return buildOutcomeFromModelOutput(parsed, request, modelUsed, usedFallbackModel);
}
