/**
 * @fileoverview Server-Side Gemini Multimodal Forensic Spoof Guard & 4-Tier Civic Router
 *
 * Feature Description:
 * Invokes the server-side @google/genai Interactions API (ai.interactions.create) using
 * primary model 'gemini-4-hydrogen' with high thinking budget (verificationThinkingLevel:
 * 'high') for strict pixel-level spoof auditing, with automatic retry and seamless fallback
 * to 'gemini-3.1-flash-lite' on HTTP 503 high-demand errors. Receives the sharp, un-watermarked
 * forensic image (max 1280px, JPEG 0.92) alongside the Pune/PCMC locality and Marathi/Hindi/
 * English complaint description to perform:
 * 1. Strict Forensic Spoof Guard: Inspects moire/pixel grids, digital screen glare/backlight,
 *    visible phone/monitor bezels or UI overlays, and AI-generated/unrelated scenes BEFORE
 *    emitting authenticityVerdict ('REJECTED' | 'NEEDS_REVIEW' | 'VERIFIED'). Enforces a
 *    deterministic server-side rule blocking submission if ANY spoof flag is true.
 * 2. Smart Classification into 6 canonical civic categories mapped to 3 problem-adaptive
 *    4-tier SLA schedules (Fast-Fix Daily, Medium-Repair, Heavy Civil Work).
 * 3. Formal Bilingual Complaint Drafting in both English and Devanagari Marathi.
 * 4. Deterministic 4-Tier Authority & Portal Mapping (PMC, PCMC, MSEDCL).
 *
 * Use Cases:
 * 1. Reliably catching photos taken of phone/laptop/monitor screens, AI renders, and selfies.
 * 2. Routing authentic Pune/PCMC grievances directly to Tier 0 ground technicians (MSEDCL) or
 *    Tier 1 official portals (PCMC Smart Sarathi, PMC Care, Mahavitaran WSS).
 * 3. Surfacing exact modelUsed and usedFallbackModel transparency in API responses and UI.
 */

import { GEMINI_CONFIG, findLocalityByName } from '../config/appConfig.ts';
import {
  CIVIC_ISSUE_CATEGORIES,
  buildEscalationDirectoryForComplaint,
} from '../config/civicDirectory.ts';
import type {
  AuthenticityRejectionResult,
  CivicIssueCategory,
  ComplaintRoutingResult,
  ComplaintSeverity,
  ForensicAuthenticityVerdict,
  ForensicSpoofFlags,
  UiLanguage,
  VerifyComplaintRequest,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { invokeResilientGeminiJson } from './geminiInvoker.ts';

/** Supported raster image MIME types accepted from the forensic canvas pipeline. */
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Discriminated result returned by verifyAndRouteComplaint. */
export type ComplaintVerificationOutcome =
  | {
      authentic: true;
      modelUsed: string;
      usedFallbackModel: boolean;
      routing: ComplaintRoutingResult;
    }
  | {
      authentic: false;
      modelUsed: string;
      usedFallbackModel: boolean;
      rejection: AuthenticityRejectionResult;
    };

/**
 * Strict JSON Schema ordered so the model evaluates all 4 pixel-level spoof indicators and
 * writes a concrete visualInspectionNote BEFORE committing to authenticityVerdict.
 */
const ROUTING_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    moireOrPixelGrid: {
      type: 'boolean',
      description:
        'True if ANY moire interference patterns, curved rainbow bands, diagonal scanlines, or visible LCD/OLED pixel grid or subpixel texture appear anywhere in the photograph.',
    },
    screenGlareOrBacklight: {
      type: 'boolean',
      description:
        'True if the image exhibits flat digital screen backlight emission, unnatural bluish/cyan white balance typical of an illuminated display, screen glare, or uniform glass display reflection.',
    },
    visibleDeviceEdgeOrUI: {
      type: 'boolean',
      description:
        'True if ANY phone, tablet, laptop, TV, or monitor bezel, black screen border, rounded display corner, status bar, clock/battery icon, browser bar, scroll bar, cursor, or on-screen app UI is visible.',
    },
    aiGeneratedOrUnrelated: {
      type: 'boolean',
      description:
        'True if the photo is AI-generated/CGI (warped signs/text, hyper-smooth synthetic textures, impossible geometry), a stock/screenshot graphic, a selfie/portrait, an indoor desk/room, or unrelated to any real-world civic/utility grievance.',
    },
    visualInspectionNote: {
      type: 'string',
      description:
        'Required 1-2 sentence concrete forensic observation describing exactly what the image pixels show (lighting, surface texture, real-world depth vs. screen artifacts/bezels/moire/AI clues), written in the active UI language.',
    },
    rejectionHeadline: {
      type: 'string',
      description:
        'Short bold rejection title when authenticityVerdict is REJECTED (e.g., "Rejected: Photo of a Digital Screen or Monitor Detected", "Rejected: AI-Generated or Synthetic Image Detected", or "Rejected: Unrelated or Non-Civic Photo"), written in the active UI language. Empty string when VERIFIED or NEEDS_REVIEW.',
    },
    authenticityVerdict: {
      type: 'string',
      enum: ['REJECTED', 'NEEDS_REVIEW', 'VERIFIED'],
      description:
        'STRICT RULE: MUST be "REJECTED" if ANY of moireOrPixelGrid, screenGlareOrBacklight, visibleDeviceEdgeOrUI, or aiGeneratedOrUnrelated is true. Reserve "NEEDS_REVIEW" strictly for genuinely blurry or very dark real-world outdoor/utility photos with ZERO screen artifacts. Use "VERIFIED" only for genuine real-world civic/utility photos.',
    },
    rejectionReason: {
      type: 'string',
      description:
        'Clear, polite 1-2 sentence explanation of exactly why the submission was blocked when authenticityVerdict is REJECTED, written in the active UI language. Empty string when VERIFIED or NEEDS_REVIEW.',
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
    'moireOrPixelGrid',
    'screenGlareOrBacklight',
    'visibleDeviceEdgeOrUI',
    'aiGeneratedOrUnrelated',
    'visualInspectionNote',
    'rejectionHeadline',
    'authenticityVerdict',
    'rejectionReason',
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

/**
 * Strict forensic spoof-auditor system instruction.
 * Analyzes the sharp, un-watermarked frame without any lenient bypass wording.
 */
const SYSTEM_INSTRUCTION = [
  'You are NagarSetu (नगरसेतू), a strict forensic civic-photo spoof auditor and official grievance routing AI for Pune and Pimpri-Chinchwad (PCMC), Maharashtra, India.',
  'You receive a clean, un-watermarked photograph captured directly from the citizen camera or test upload, along with the Pune/PCMC locality, GPS/timestamp context, and the Marathi/Hindi/English complaint description.',
  '',
  'STEP 1 — STRICT FORENSIC SPOOF AUDIT (PERFORM FIRST, BEFORE DECIDING VERDICT):',
  'Examine the photograph closely at pixel level for ANY sign of replay spoofing, screen recapture, synthetic generation, or non-civic content:',
  '1. moireOrPixelGrid: Look carefully for moire interference ripples, wavy/curved rainbow color banding, faint diagonal/vertical pixel scanlines, or visible LCD/OLED subpixel dot matrices caused by photographing another display.',
  '2. screenGlareOrBacklight: Look for flat self-luminous display backlighting, unnaturally uniform rectangular glow, cool/bluish display color cast across the entire frame, or specular glass/anti-glare reflections of a room/camera on a flat monitor or phone screen.',
  '3. visibleDeviceEdgeOrUI: Look along all four edges and corners for phone, laptop, tablet, or monitor bezels, dark plastic/metal frames, rounded screen corners, keyboard/desk edges beneath a screen, notification/status bars, timestamps, browser chrome, photo-gallery overlays, or cursors.',
  '4. aiGeneratedOrUnrelated: Check for AI-generated artifacts (hyper-smooth stock/plastic textures, garbled Devanagari/English signage, distorted vehicles/hands/wires, surreal lighting), clean graphic memes/screenshots, selfies, human portraits, indoor bedroom/office shots, pets, food, or scenes unrelated to civic/utility infrastructure.',
  '',
  'MANDATORY DECISION RULES:',
  '- First populate ALL FOUR boolean flags honestly and write a concrete 1-2 sentence visualInspectionNote citing exact visual cues visible in the pixels.',
  '- HARD RULE: If ANY of the four booleans (moireOrPixelGrid, screenGlareOrBacklight, visibleDeviceEdgeOrUI, aiGeneratedOrUnrelated) is true, you MUST set authenticityVerdict = "REJECTED", provide a crisp rejectionHeadline (e.g., "Rejected: Photo of a Digital Screen or Monitor Detected"), and explain clearly in rejectionReason what was caught.',
  '- Do NOT give the benefit of the doubt to photos taken of another phone, laptop, tablet, or monitor screen even if the picture displayed on that screen shows potholes, garbage, or broken wires. Screen-of-a-screen replay photos MUST be REJECTED.',
  '- Reserve authenticityVerdict = "NEEDS_REVIEW" strictly for genuinely blurry, motion-shaken, or very dark real-world photos (such as a dark night blackout or dim electrical meter box matching a power outage report) that have ZERO screen artifacts (all four booleans false).',
  '- Set authenticityVerdict = "VERIFIED" only when all four booleans are false and the photo genuinely depicts a real-world outdoor civic or utility issue.',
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
  const gpsLine =
    !isManual && request.coordinates
      ? `GPS LOCKED · ${request.coordinates.latitude.toFixed(5)}° N, ${request.coordinates.longitude.toFixed(5)}° E`
      : 'Manual Locality';

  const formattedTime = formatTimestampForPrompt(request.capturedAtIso);
  const uiLang: UiLanguage = request.lang === 'mr' ? 'mr' : 'en';
  const uiLanguageInstruction =
    uiLang === 'mr'
      ? 'ACTIVE UI LANGUAGE IS MARATHI (mr): Write visualInspectionNote, rejectionHeadline, rejectionReason, photoVerificationNote, localizedCategoryLabel, and localizedUrgencyLabel in natural, everyday Pune/PCMC civic Marathi (Devanagari script). Keep canonical English enum values for authenticityVerdict (REJECTED | NEEDS_REVIEW | VERIFIED), issueCategory, and severity, AND ALWAYS provide BOTH formalDraftEnglish and formalDraftMarathi.'
      : 'ACTIVE UI LANGUAGE IS ENGLISH (en): Write visualInspectionNote, rejectionHeadline, rejectionReason, photoVerificationNote, localizedCategoryLabel, and localizedUrgencyLabel in clear English. Keep canonical English enum values for authenticityVerdict (REJECTED | NEEDS_REVIEW | VERIFIED), issueCategory, and severity, AND ALWAYS provide BOTH formalDraftEnglish and formalDraftMarathi.';

  return [
    'Citizen Civic Grievance Submission (Strict Forensic Spoof Audit + Routing):',
    `- Locality / Ward: ${jurisdictionHint}`,
    ...(request.streetLabel ? [`- Detected Street / Sub-Area: ${request.streetLabel}`] : []),
    `- Location Tag & Coordinates: ${gpsLine}`,
    `- Capture Timestamp (IST): ${formattedTime}`,
    `- Capture Mode: ${request.verificationMode}`,
    `- Active UI Display Language: ${uiLang}`,
    `- Citizen Input Language: ${request.languageCode}`,
    `- Citizen Complaint Description: ${request.complaintText.trim()}`,
    '',
    uiLanguageInstruction,
    'Inspect the sharp un-watermarked image carefully for any digital screen replay artifacts (moire, pixel grids, backlight glare, bezels/UI) or AI/non-civic content first, fill all 4 boolean flags and visualInspectionNote before choosing authenticityVerdict, and if genuine classify and draft formal English & Marathi grievance letters.',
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
 * Builds localized fallback copy when a rejection headline, reason, or visual note is omitted.
 *
 * @param flags - The 4 forensic boolean indicators from the model.
 * @param lang - Active UI language ('en' or 'mr').
 * @returns Clean fallback strings for headline, reason, and visual inspection note.
 */
function buildRejectionFallbacks(
  flags: ForensicSpoofFlags,
  lang: UiLanguage
): { headline: string; reason: string; note: string } {
  const isScreenReplay =
    flags.moireOrPixelGrid || flags.screenGlareOrBacklight || flags.visibleDeviceEdgeOrUI;

  if (lang === 'mr') {
    if (isScreenReplay) {
      return {
        headline: 'नाकारले: मोबाईल किंवा संगणक स्क्रीनचा फोटो आढळला',
        reason:
          'हा फोटो प्रत्यक्ष जागेवरून काढलेला नसून दुसऱ्या मोबाईल, लॅपटॉप किंवा मॉनिटरच्या स्क्रीनवरून काढलेला असल्याचे आढळले आहे. कृपया प्रत्यक्ष जागेवर जाऊन थेट कॅमेऱ्यातून फोटो काढा.',
        note: 'फोटोमध्ये डिजिटल स्क्रीनचे पिक्सेल ग्रिड, मोइरे पट्टे, बॅकलाइट चमक किंवा स्क्रीनच्या कडा दिसून आल्या आहेत.',
      };
    }
    return {
      headline: 'नाकारले: AI-निर्मित किंवा असंबद्ध फोटो आढळला',
      reason:
        'हा फोटो प्रत्यक्ष नागरी किंवा वीज समस्येचा वाटत नाही (AI-निर्मित, सेल्फी किंवा असंबद्ध दृश्य आढळले). कृपया समस्येचा स्पष्ट व प्रत्यक्ष फोटो काढा.',
      note: 'दृश्य तपासणीमध्ये प्रत्यक्ष नागरी पायाभूत सुविधेच्या समस्येऐवजी कृत्रिम किंवा असंबद्ध दृश्य आढळले आहे.',
    };
  }

  if (isScreenReplay) {
    return {
      headline: 'Rejected: Photo of a Digital Screen or Monitor Detected',
      reason:
        'This photo appears to be taken of another phone, laptop, or monitor display rather than directly on site. Please photograph the real-world civic issue live with your camera.',
      note: 'Pixel-level inspection detected digital display artifacts such as moire patterns, screen backlight glare, or device bezel/UI edges.',
    };
  }

  return {
    headline: 'Rejected: AI-Generated or Unrelated Photo Detected',
    reason:
      'The submitted image appears synthetic, AI-generated, or unrelated to an actual civic or utility issue. Please capture a genuine on-site photo of the problem.',
    note: 'Visual inspection indicates synthetic rendering or non-civic imagery rather than a real-world street or utility issue.',
  };
}

/**
 * Validates and enriches parsed JSON from Gemini into either a strict Spoof Guard rejection
 * or a complete ComplaintRoutingResult with 4-tier SLA schedules and authority portals.
 * Enforces deterministic server-side rejection if ANY of the 4 forensic booleans is true.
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
  const uiLang: UiLanguage = request.lang === 'mr' ? 'mr' : 'en';

  const forensicFlags: ForensicSpoofFlags = {
    moireOrPixelGrid: raw.moireOrPixelGrid === true,
    screenGlareOrBacklight: raw.screenGlareOrBacklight === true,
    visibleDeviceEdgeOrUI: raw.visibleDeviceEdgeOrUI === true,
    aiGeneratedOrUnrelated: raw.aiGeneratedOrUnrelated === true,
  };

  const anySpoofArtifact =
    forensicFlags.moireOrPixelGrid ||
    forensicFlags.screenGlareOrBacklight ||
    forensicFlags.visibleDeviceEdgeOrUI ||
    forensicFlags.aiGeneratedOrUnrelated;

  const rawVerdictStr = String(raw.authenticityVerdict || '')
    .trim()
    .toUpperCase();

  // Deterministic server-side enforcement: ANY true spoof flag forces REJECTED.
  let effectiveVerdict: ForensicAuthenticityVerdict;
  if (anySpoofArtifact || rawVerdictStr === 'REJECTED') {
    effectiveVerdict = 'REJECTED';
  } else if (rawVerdictStr === 'NEEDS_REVIEW') {
    effectiveVerdict = 'NEEDS_REVIEW';
  } else {
    effectiveVerdict = 'VERIFIED';
  }

  logFunctionCall('complaintRouterService', 'buildOutcomeFromModelOutput', {
    forensicFlags,
    anySpoofArtifact,
    rawVerdict: raw.authenticityVerdict,
    effectiveVerdict,
    rawCategory: raw.issueCategory,
    modelUsed,
    usedFallbackModel,
  });

  const fallbacks = buildRejectionFallbacks(forensicFlags, uiLang);
  const visualInspectionNote = String(
    raw.visualInspectionNote ||
      (effectiveVerdict === 'REJECTED'
        ? fallbacks.note
        : uiLang === 'mr'
          ? 'फोटोमध्ये प्रत्यक्ष नागरी समस्येचे नैसर्गिक दृश्य व प्रकाशयोजना स्पष्ट दिसत आहे.'
          : 'Photo shows natural real-world lighting, depth, and surface textures with no screen-replay or synthetic artifacts.')
  ).trim();

  if (effectiveVerdict === 'REJECTED') {
    const rejectionHeadline = String(raw.rejectionHeadline || fallbacks.headline).trim();
    const rejectionReason = String(raw.rejectionReason || fallbacks.reason).trim();

    const rejection: AuthenticityRejectionResult = {
      authenticityVerdict: 'REJECTED',
      verdict: 'REJECTED',
      rejectionHeadline,
      rejectionReason,
      visualInspectionNote,
      reason: rejectionReason,
      forensicFlags,
      modelUsed,
      usedFallbackModel,
    };

    return {
      authentic: false,
      modelUsed,
      usedFallbackModel,
      rejection,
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
    raw.summaryMarathi ||
      `${request.localityName} येथे ${issueCategory} संदर्भात नागरी तक्रार नोंदवली आहे.`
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
    authenticityVerdict: effectiveVerdict,
    authenticityReason: visualInspectionNote,
    visualInspectionNote,
    forensicFlags,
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
    photoVerificationNote: String(raw.photoVerificationNote || visualInspectionNote).trim(),
    localizedCategoryLabel:
      typeof raw.localizedCategoryLabel === 'string' && raw.localizedCategoryLabel.trim()
        ? raw.localizedCategoryLabel.trim()
        : undefined,
    localizedUrgencyLabel:
      typeof raw.localizedUrgencyLabel === 'string' && raw.localizedUrgencyLabel.trim()
        ? raw.localizedUrgencyLabel.trim()
        : undefined,
    responseLang: uiLang,
    slaSchedule,
    authorityMap,
    modelUsed,
    usedFallbackModel,
  };

  return {
    authentic: true,
    modelUsed,
    usedFallbackModel,
    routing,
  };
}

/**
 * Verifies image authenticity via strict forensic Spoof Guard and routes genuine civic
 * complaints using primary model 'gemini-4-hydrogen' with high thinking budget
 * (verificationThinkingLevel: 'high'), plus automatic retry and 503 fallback to
 * 'gemini-3.1-flash-lite'.
 *
 * @param request - Validated VerifyComplaintRequest payload containing sharp forensicImage.
 * @returns Discriminated ComplaintVerificationOutcome with exact modelUsed provenance.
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
    thinkingLevel: GEMINI_CONFIG.verificationThinkingLevel,
    imageDataUrl: request.imageDataUrl,
  });

  const { mimeType, base64Data } = parseImageDataUrl(request.imageDataUrl);
  const promptText = buildComplaintPrompt(request);

  const { parsed, modelUsed, usedFallbackModel } = await invokeResilientGeminiJson({
    operationName: 'verifyAndRouteComplaint',
    systemInstruction: SYSTEM_INSTRUCTION,
    responseSchema: ROUTING_RESPONSE_SCHEMA,
    thinkingLevel: GEMINI_CONFIG.verificationThinkingLevel,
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

  const outcome = buildOutcomeFromModelOutput(parsed, request, modelUsed, usedFallbackModel);

  logFunctionCall('complaintRouterService', 'verifyAndRouteComplaintCompleted', {
    authentic: outcome.authentic,
    modelUsed: outcome.modelUsed,
    usedFallbackModel: outcome.usedFallbackModel,
    authenticityVerdict: outcome.authentic
      ? outcome.routing.authenticityVerdict
      : outcome.rejection.authenticityVerdict,
    forensicFlags: outcome.authentic
      ? outcome.routing.forensicFlags
      : outcome.rejection.forensicFlags,
  });

  return outcome;
}
