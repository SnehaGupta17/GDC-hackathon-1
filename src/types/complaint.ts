/**
 * @fileoverview Shared Domain Types for NagarSetu (नगरसेतू) Civic Grievance System
 *
 * Feature Description:
 * Defines all TypeScript interfaces and literal union types shared across the client
 * intake flow, 24-hour confirmation gate, HTML5 watermarking utility, 6-category
 * problem-adaptive SLA schedules (strictly separating Apartment / Home Power Outage
 * from Streetlight Issue), MSEDCL / PCMC / PMC verified action cards, bilingual formal
 * complaint drafts, localStorage persistence, and server-side Gemini API endpoints.
 *
 * Use Cases:
 * 1. Typing live camera vs. Judge Demo Mode photo capture payloads and verification tags.
 * 2. Modeling AI Authenticity & Spoof Guard pass/rejection verdicts.
 * 3. Representing the 6 civic categories, 3 effort-based SLA tracks, and exact MSEDCL/PCMC/PMC dispatch actions.
 * 4. Structuring active citizen tickets auto-saved in localStorage (Tier 0 for MSEDCL, Tier 1 for municipal).
 */

/** Active top-level navigation tab identifier. */
export type ActiveTab = 'report' | 'tracker';

/** Supported application UI display languages. */
export type UiLanguage = 'en' | 'mr';

/** Capture provenance tag burned into the watermark and stored with each complaint. */
export type CaptureVerificationMode = 'LIVE VERIFIED' | 'DEMO SAMPLE';

/** Active location acquisition source used for watermarking and authority routing. */
export type LocationSource = 'GPS LOCKED' | 'MANUAL LOCALITY';

/** Supported civic authorities covering Pune and Pimpri-Chinchwad regions. */
export type ResponsibleAuthority = 'Pune PMC' | 'PCMC' | 'MSEDCL';

/** Supported 6 civic categories mapped to 3 effort-based SLA schedules. */
export type CivicIssueCategory =
  | 'Apartment / Home Power Outage'
  | 'Solid Waste / Garbage'
  | 'Streetlight Issue'
  | 'Minor Water / Drainage'
  | 'Roads / Potholes'
  | 'Major Pipeline';

/** Effort classification grouping determining realistic SLA windows. */
export type SlaEffortGroup =
  | 'Fast-Fix Daily Issues'
  | 'Medium-Repair Issues'
  | 'Heavy Civil Work';

/** 4-tier escalation level identifier. */
export type EscalationTierLevel = 'Tier 0' | 'Tier 1' | 'Tier 2' | 'Tier 3';

/** Legacy/high-level suggested tier compatibility alias. */
export type SuggestedTier = EscalationTierLevel;

/** Severity level assigned by the AI triage engine. */
export type ComplaintSeverity = 'Critical' | 'High' | 'Medium' | 'Low';

/** Lifecycle status for complaints shown in the SLA Escalation Tracker. */
export type ComplaintStatus =
  | 'Verified & Routed'
  | 'SLA Escalation Ready'
  | 'Pending Verification'
  | 'Resolved';

/** Supported BCP-47 speech recognition languages for multilingual citizen intake. */
export type VoiceLanguageCode = 'mr-IN' | 'hi-IN' | 'en-IN';

/** Strict forensic authenticity verdict returned by the upgraded Spoof Guard. */
export type ForensicAuthenticityVerdict = 'REJECTED' | 'NEEDS_REVIEW' | 'VERIFIED';

/** AI authenticity check verdict label (supports both strict forensic enum and legacy stored records). */
export type AuthenticityVerdict =
  | ForensicAuthenticityVerdict
  | 'Verified Real-World Civic Issue'
  | 'Rejected: AI-Generated Image'
  | 'Rejected: Digital Screen / Monitor Photo'
  | 'Rejected: Unrelated / Selfie / Non-Civic';

/** Structured pixel-level forensic inspection flags audited before deciding verdict. */
export interface ForensicSpoofFlags {
  moireOrPixelGrid: boolean;
  screenGlareOrBacklight: boolean;
  visibleDeviceEdgeOrUI: boolean;
  aiGeneratedOrUnrelated: boolean;
}

/** Geographic coordinates captured via browser geolocation. */
export interface GpsCoordinates {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  capturedAtIso: string;
}

/** Configuration entry for a supported Pune or Pimpri-Chinchwad locality. */
export interface LocalityConfig {
  id: string;
  name: string;
  marathiName: string;
  lat: number;
  lng: number;
  municipalBody: 'Pune PMC' | 'PCMC';
  wardLabel: string;
  zoneLabel: string;
  wardOfficeNote: string;
}

/** Result of matching live GPS coordinates to the nearest configured Pune/PCMC locality. */
export interface MatchedLocalityResult {
  locality: LocalityConfig;
  distanceKm: number;
  distanceLabel: string;
}

/** Configuration entry for a supported voice-to-text language option. */
export interface VoiceLanguageOption {
  code: VoiceLanguageCode;
  label: string;
  nativeLabel: string;
  placeholder: string;
}

/** Metadata embedded into the canvas watermark banner during capture or sample upload. */
export interface WatermarkMetadata {
  capturedAtIso: string;
  displayDate: string;
  displayTime: string;
  localityName: string;
  wardLabel?: string;
  locationSource?: LocationSource;
  coordinates: GpsCoordinates | null;
  verificationMode: CaptureVerificationMode;
}

/** Dual-resolution evidence capture produced by the HTML5 canvas processor. */
export interface CapturedEvidence {
  /** Compressed watermarked thumbnail (max 800px, JPEG 0.7) for UI preview, download, and localStorage tickets. */
  dataUrl: string;
  /** Explicit alias for the compressed watermarked thumbnail (max 800px, JPEG 0.7). */
  watermarkedThumbnail: string;
  /** Sharp un-watermarked frame (max 1280px, JPEG 0.92) sent strictly to Gemini for spoof inspection (never persisted in localStorage). */
  forensicImage: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  metadata: WatermarkMetadata;
  /** In-memory unwatermarked frame reference for instant re-stamping when location changes (never persisted). */
  rawSourceDataUrl?: string;
}

/** Request payload sent from the browser to POST /api/verify-complaint. */
export interface VerifyComplaintRequest {
  imageDataUrl: string;
  complaintText: string;
  localityName: string;
  locationSource?: LocationSource;
  wardLabel?: string;
  streetLabel?: string | null;
  languageCode: VoiceLanguageCode;
  uiLang?: UiLanguage;
  lang?: UiLanguage;
  verificationMode: CaptureVerificationMode;
  coordinates: {
    latitude: number;
    longitude: number;
  } | null;
  capturedAtIso: string;
}

/** Single tier definition inside a problem-adaptive 4-tier SLA schedule. */
export interface SlaTierStep {
  tier: EscalationTierLevel;
  windowLabel: string;
  windowHours: number;
  milestoneLabel: string;
}

/** Complete problem-adaptive SLA schedule for a verified civic category. */
export interface SlaSchedule {
  effortGroup: SlaEffortGroup;
  summaryLine: string;
  tiers: {
    tier0: SlaTierStep;
    tier1: SlaTierStep;
    tier2: SlaTierStep;
    tier3: SlaTierStep;
  };
}

/** Instant MSEDCL one-tap channels displayed at Tier 0 for Apartment / Home Power Outage. */
export interface MsedclInstantActions {
  missedCallTelHref: string;
  missedCallDisplay: string;
  missedCallNote: string;
  tollFreePrimaryTelHref: string;
  tollFreePrimaryDisplay: string;
  tollFreeAlternates: readonly string[];
  smsHref: string;
  smsNumber: string;
  smsBodyTemplate: string;
  smsHelperNote: string;
}

/** Tier 0: Local MSEDCL Sub-Station / Lineman contact details (used for power outages only). */
export interface Tier0GroundContact {
  applicableForIssue: boolean;
  name: string;
  role: string;
  phoneDisplay: string;
  phoneTelHref: string;
  isSamplePlaceholder: boolean;
  slaWindowLabel: string;
  actionGoal: string;
  msedclInstantActions?: MsedclInstantActions;
}

/** Tier 1: Official municipal/utility department, verified portal link, WhatsApp, Call, and Email. */
export interface Tier1DepartmentPortal {
  authority: ResponsibleAuthority;
  departmentName: string;
  portalName: string;
  portalUrl: string;
  portalCategoryToSelect: string;
  portalInstructions: string;
  whatsappNumber: string;
  whatsappLabel: string;
  whatsappReminderNote?: string;
  includeDownloadPhotoAction?: boolean;
  tollFreeTelHref?: string;
  tollFreeDisplay?: string;
  officialEmail: string;
  emailSubjectPrefix: string;
  slaWindowLabel: string;
  jurisdictionNote?: string;
}

/** Tier 2: Ward Officer & Local Nagarsevak escalation contact. */
export interface Tier2WardEscalation {
  wardOfficerName: string;
  nagarsevakName: string;
  wardOfficeDetails: string;
  phoneDisplay: string;
  officialEmail?: string;
  slaWindowLabel: string;
}

/** Tier 3: Local MLA constituency escalation contact for systemic/clustered delays. */
export interface Tier3MlaEscalation {
  mlaName: string;
  constituency: string;
  officeDetails: string;
  phoneDisplay?: string;
  officialEmail?: string;
  triggerLabel: string;
}

/** Complete 4-Tier authority mapping attached to every verified complaint. */
export interface AuthorityEscalationMap {
  tier0: Tier0GroundContact;
  tier1: Tier1DepartmentPortal;
  tier2: Tier2WardEscalation;
  tier3: Tier3MlaEscalation;
}

/** Formal bilingual grievance drafts returned by Gemini. */
export interface BilingualFormalDrafts {
  english: string;
  marathi: string;
}

/** Rejection payload when the strict AI Authenticity & Spoof Guard blocks a non-genuine image. */
export interface AuthenticityRejectionResult {
  authenticityVerdict: 'REJECTED';
  verdict: AuthenticityVerdict;
  rejectionHeadline: string;
  rejectionReason: string;
  visualInspectionNote: string;
  /** Legacy alias kept in sync with rejectionReason. */
  reason: string;
  forensicFlags: ForensicSpoofFlags;
  modelUsed: string;
  usedFallbackModel: boolean;
}

/** Structured verification and routing result returned by the server-side Gemini endpoint. */
export interface ComplaintRoutingResult {
  isAuthenticCivicIssue: true;
  authenticityVerdict: AuthenticityVerdict;
  authenticityReason: string;
  visualInspectionNote?: string;
  forensicFlags?: ForensicSpoofFlags;
  issueCategory: CivicIssueCategory;
  responsibleAuthority: ResponsibleAuthority;
  authorityDepartment: string;
  startingTier: 'Tier 0' | 'Tier 1';
  suggestedTier: EscalationTierLevel;
  tierRationale: string;
  severity: ComplaintSeverity;
  summaryEnglish: string;
  summaryMarathi: string;
  formalDrafts: BilingualFormalDrafts;
  recommendedNextSlaAction: string;
  slaWindowHours: number;
  photoVerificationNote: string;
  slaSchedule: SlaSchedule;
  authorityMap: AuthorityEscalationMap;
  localizedCategoryLabel?: string;
  localizedUrgencyLabel?: string;
  responseLang?: UiLanguage;
  modelUsed: string;
  usedFallbackModel: boolean;
}

/** Unified API response from POST /api/verify-complaint. */
export type VerifyComplaintApiResponse =
  | {
      ok: true;
      authentic: true;
      modelUsed: string;
      usedFallbackModel: boolean;
      routing: ComplaintRoutingResult;
    }
  | {
      ok: true;
      authentic: false;
      modelUsed: string;
      usedFallbackModel: boolean;
      rejection: AuthenticityRejectionResult;
    };

/** Request payload sent to POST /api/generate-escalation when advancing a ticket tier or drafting a Tier 3 final reminder. */
export interface GenerateEscalationRequest {
  ticketId: string;
  issueCategory: CivicIssueCategory;
  localityName: string;
  coordinatesText?: string;
  targetTier: 'Tier 1' | 'Tier 2' | 'Tier 3';
  isFinalReminder?: boolean;
  elapsedHours: number;
  elapsedLabel: string;
  priorUnresolvedSteps: string[];
  complaintSummary: string;
  duplicateClusterCount: number;
  capturedAtIso: string;
  lang?: UiLanguage;
}

/** Formal Escalation Notice generated by Gemini and persisted on the ticket. */
export interface EscalationLetterRecord {
  id: string;
  tier: 'Tier 1' | 'Tier 2' | 'Tier 3';
  isFinalReminder?: boolean;
  generatedAtIso: string;
  recipientName: string;
  recipientRole: string;
  recipientEmail: string;
  whatsappNumber: string;
  subject: string;
  noticeEnglish: string;
  noticeMarathi: string;
  urgencyDirective: string;
  elapsedHours: number;
  elapsedLabel: string;
  priorUnresolvedSteps: string[];
  modelUsed: string;
  usedFallbackModel: boolean;
}

/** Strict citizen-driven lifecycle status persisted in localStorage. */
export type TicketLifecycleStatus = 'active' | 'awaiting_checkin' | 'resolved';

/** Full citizen grievance record stored in React state and localStorage. */
export interface CivicComplaintRecord {
  id: string;
  createdAtIso: string;
  localityName: string;
  wardLabel?: string;
  locationSource?: LocationSource;
  streetLabel?: string | null;
  coordinates: GpsCoordinates | null;
  verificationMode: CaptureVerificationMode;
  languageCode: VoiceLanguageCode;
  complaintText: string;
  watermarkedImageUrl: string;
  status: ComplaintStatus;
  lifecycleStatus: TicketLifecycleStatus;
  currentTier: EscalationTierLevel;
  passedTiers: EscalationTierLevel[];
  tierStartedAt: string;
  tierDeadlineAt: string;
  tierEnteredAtIso: string;
  simulatedElapsedHours: number;
  escalationLetters: EscalationLetterRecord[];
  resolutionNote?: string;
  resolvedAtIso?: string;
  isSeedSample?: boolean;
  /** Natural Pune/PCMC civic Marathi ticket-level display fields (used when lang === 'mr'). */
  titleMr?: string;
  summaryMr?: string;
  addressMr?: string;
  escalationNoteMr?: string;
  wardLabelMr?: string;
  authorityLabelMr?: string;
  departmentNameMr?: string;
  resolutionNoteMr?: string;
  routing: ComplaintRoutingResult | null;
  errorNote?: string;
}
