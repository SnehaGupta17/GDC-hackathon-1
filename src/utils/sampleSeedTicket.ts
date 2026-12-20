/**
 * @fileoverview Pre-Loaded Realistic Dighi Ward Sample Seed Ticket Generator (Starts at Tier 1)
 *
 * Feature Description:
 * Generates 1 realistic open civic grievance ticket on first load—an uncollected
 * garbage cluster in Dighi Ward (PCMC) starting directly at Tier 1 (Official PCMC
 * Portal & WhatsApp — NO personal technician phone number at Tier 0)—complete with
 * a clean inline SVG watermarked thumbnail labeled with exact GPS coordinates and
 * local timestamp, persisted tierStartedAt & tierDeadlineAt timestamps, and full
 * 3-tier municipal progression (Tier 1 -> Tier 2 -> Tier 3).
 *
 * Use Cases:
 * 1. Seeding the SLA Escalation Tracker cleanly on initial visit.
 * 2. Triggering active Duplicate Cluster Detection when another active Dighi ticket is filed.
 */

import { GEMINI_CONFIG } from '../config/appConfig.ts';
import { buildEscalationDirectoryForComplaint } from '../config/civicDirectory.ts';
import type { CivicComplaintRecord } from '../types/complaint.ts';
import { computeTierDeadlineIso } from './clusterDetection.ts';
import { logFunctionCall } from './logger.ts';

/**
 * Generates a crisp inline SVG data URL depicting an uncollected roadside garbage cluster
 * with the standard NagarSetu semi-transparent GPS + timestamp watermark banner.
 *
 * @param displayDate - Formatted capture date string.
 * @param displayTime - Formatted capture time string.
 * @returns Self-contained data:image/svg+xml data URL safe for <img> and localStorage.
 */
function buildDighiWatermarkedThumbnailSvg(
  displayDate: string,
  displayTime: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520" width="800" height="520">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#DBEAFE"/>
      <stop offset="100%" stop-color="#F1F5F9"/>
    </linearGradient>
    <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#64748B"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
  </defs>
  <rect width="800" height="310" fill="url(#sky)"/>
  <rect y="300" width="800" height="220" fill="url(#road)"/>
  <rect y="286" width="800" height="18" fill="#CBD5E1"/>
  <!-- Street boundary wall & civic context -->
  <rect x="0" y="190" width="800" height="98" fill="#E2E8F0"/>
  <rect x="0" y="186" width="800" height="8" fill="#94A3B8"/>
  <rect x="610" y="65" width="12" height="225" fill="#475569"/>
  <path d="M622 72 L670 62 L670 74 L622 82 Z" fill="#64748B"/>
  <!-- Overflowing municipal waste container -->
  <rect x="195" y="218" width="170" height="118" rx="8" fill="#1E3A5F"/>
  <rect x="187" y="206" width="186" height="16" rx="4" fill="#0F172A"/>
  <text x="280" y="280" text-anchor="middle" fill="#93C5FD" font-family="sans-serif" font-size="16" font-weight="700">PCMC SWM BIN</text>
  <!-- Uncollected waste bags & cluster mound -->
  <ellipse cx="388" cy="336" rx="135" ry="42" fill="#475569" opacity="0.35"/>
  <path d="M210 212 C230 165, 290 160, 335 190 C360 172, 410 188, 415 225 L205 225 Z" fill="#334155"/>
  <ellipse cx="425" cy="312" rx="48" ry="34" fill="#1E293B"/>
  <ellipse cx="478" cy="322" rx="42" ry="28" fill="#475569"/>
  <ellipse cx="378" cy="325" rx="38" ry="26" fill="#0F766E"/>
  <ellipse cx="162" cy="324" rx="40" ry="25" fill="#334155"/>
  <rect x="330" y="328" width="38" height="22" rx="3" fill="#D97706" transform="rotate(-11 330 328)"/>
  <rect x="442" y="332" width="44" height="18" rx="3" fill="#E2E8F0" transform="rotate(8 442 332)"/>
  <!-- NagarSetu semi-transparent GPS & Timestamp Watermark Banner -->
  <rect x="0" y="416" width="800" height="104" fill="rgba(15,23,42,0.84)"/>
  <rect x="0" y="416" width="800" height="1" fill="rgba(255,255,255,0.25)"/>
  <rect x="640" y="430" width="136" height="28" rx="6" fill="#D97706"/>
  <text x="708" y="448" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="12" font-weight="700">DEMO SAMPLE</text>
  <text x="24" y="446" fill="#F8FAFC" font-family="sans-serif" font-size="17" font-weight="700">NagarSetu · Dighi · PCMC</text>
  <text x="24" y="472" fill="#CBD5E1" font-family="monospace" font-size="13">${displayDate} | ${displayTime}</text>
  <text x="24" y="496" fill="#CBD5E1" font-family="monospace" font-size="13">GPS 18.61860° N, 73.87320° E · Magazine Chowk, Dighi Ward</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Creates 1 realistic pre-loaded open sample civic ticket in Dighi Ward (PCMC)
 * starting directly at Tier 1 (Official PCMC Portal & WhatsApp — NO personal technician phone).
 *
 * @returns Seeded CivicComplaintRecord for initial SLA Escalation Tracker demonstration.
 */
export function createDighiSampleSeedTicket(): CivicComplaintRecord {
  logFunctionCall('sampleSeedTicket', 'createDighiSampleSeedTicket');

  // Place creation 6 hours ago so the 72h (3-day) Tier 1 live countdown ticks immediately
  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
  const createdAtIso = sixHoursAgo.toISOString();

  const displayDate = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(sixHoursAgo);

  const displayTime = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(sixHoursAgo);

  const { responsibleAuthority, startingTier, slaSchedule, authorityMap } =
    buildEscalationDirectoryForComplaint('Dighi', 'Solid Waste / Garbage');

  const tierDeadlineAt = computeTierDeadlineIso(
    createdAtIso,
    slaSchedule.tiers.tier1.windowHours
  );

  const summaryEnglish =
    'Large uncollected household and market garbage cluster overflowing near Magazine Chowk on Alandi Road approach in Dighi Ward, causing foul odour and stray-animal obstruction.';
  const summaryMarathi =
    'दिघी प्रभागातील मॅगझीन चौक (आळंदी रोड) जवळ मोठ्या प्रमाणावर कचरा साचला असून दुर्गंधी व वाहतुकीस अडथळा निर्माण झाला आहे.';

  const formalDraftEnglish = [
    'Subject: Urgent Civic Grievance — Solid Waste / Garbage Cluster at Dighi Ward (PCMC)',
    '',
    `To, ${authorityMap.tier1.departmentName} (${responsibleAuthority})`,
    `An overflowing uncollected garbage cluster has accumulated near Magazine Chowk, Dighi Ward (GPS 18.61860° N, 73.87320° E), documented on ${displayDate} at ${displayTime} (High urgency).`,
    'Kindly dispatch the PCMC Solid Waste Management clearance team and Ghanta Gadi compaction route within the 3-day Tier 1 SLA window for full spot clearance and disinfection.',
  ].join('\n');

  const formalDraftMarathi = [
    'विषय: तातडीची नागरी तक्रार — दिघी प्रभागात साचलेला कचरा (पीसीएमसी)',
    '',
    'प्रति, पीसीएमसी आरोग्य व घनकचरा व्यवस्थापन विभाग (पिंपरी-चिंचवड मनपा)',
    `दिघी प्रभागातील मॅगझीन चौक (आळंदी रोड) परिसरात (GPS 18.61860° N, 73.87320° E) दिनांक ${displayDate}, ${displayTime} रोजी नोंदवल्याप्रमाणे मोठ्या प्रमाणात कचरा साचला आहे.`,
    'कृपया ३ दिवसांच्या (७२ तास) टप्पा १ मुदतीत पिंपरी-चिंचवड महानगरपालिका घनकचरा विभागामार्फत कचरा संकलन गाडी पाठवून तात्काळ परिसर स्वच्छ करावा ही नम्र विनंती.',
  ].join('\n');

  return {
    id: 'NS-2026-1042',
    createdAtIso,
    localityName: 'Dighi',
    wardLabel: 'PCMC Dighi Ward (E-Zone)',
    streetLabel: 'Magazine Chowk, Alandi Road, Dighi Ward',
    coordinates: {
      latitude: 18.6186,
      longitude: 73.8732,
      accuracyMeters: 14,
      capturedAtIso: createdAtIso,
    },
    verificationMode: 'DEMO SAMPLE',
    languageCode: 'mr-IN',
    complaintText:
      'दिघी मॅगझीन चौकाजवळ गेल्या दोन दिवसांपासून कचरा उचलला गेलेला नाही. मोठ्या प्रमाणात कचरा साचल्याने दुर्गंधी पसरली आहे.',
    watermarkedImageUrl: buildDighiWatermarkedThumbnailSvg(displayDate, displayTime),
    status: 'Verified & Routed',
    lifecycleStatus: 'active',
    currentTier: startingTier, // 'Tier 1' for municipal PCMC issue
    passedTiers: [],
    tierStartedAt: createdAtIso,
    tierDeadlineAt,
    tierEnteredAtIso: createdAtIso,
    simulatedElapsedHours: 6,
    escalationLetters: [],
    isSeedSample: true,
    titleMr: 'कचरा / घनकचरा समस्या — दिघी प्रभाग',
    summaryMr: summaryMarathi,
    addressMr: 'मॅगझीन चौक, आळंदी रोड परिसर, दिघी प्रभाग (ई-झोन), पिंपरी-चिंचवड',
    escalationNoteMr:
      'पीसीएमसी स्मार्ट सारथी पोर्टल किंवा अधिकृत WhatsApp द्वारे ७२ तासांच्या टप्पा १ मुदतीत कचरा संकलन कार्यवाही अपेक्षित आहे; मुदतीत निवारण न झाल्यास टप्पा २ (प्रभाग अधिकारी व नगरसेवक) खुला होईल.',
    wardLabelMr: 'पीसीएमसी दिघी प्रभाग (ई-झोन)',
    authorityLabelMr: 'पिंपरी-चिंचवड मनपा (PCMC)',
    departmentNameMr: 'पीसीएमसी आरोग्य व घनकचरा व्यवस्थापन विभाग',
    routing: {
      isAuthenticCivicIssue: true,
      authenticityVerdict: 'Verified Real-World Civic Issue',
      authenticityReason:
        'Sample seed ticket demonstrating an uncollected roadside waste pile in Dighi Ward (PCMC) starting at Tier 1 (Official PCMC Portal & WhatsApp).',
      issueCategory: 'Solid Waste / Garbage',
      responsibleAuthority,
      authorityDepartment: authorityMap.tier1.departmentName,
      startingTier,
      suggestedTier: startingTier,
      tierRationale: `${slaSchedule.effortGroup}: Starts directly at Tier 1 (${slaSchedule.tiers.tier1.windowLabel} — ${authorityMap.tier1.portalName} & official WhatsApp dispatch).`,
      severity: 'High',
      summaryEnglish,
      summaryMarathi,
      formalDrafts: {
        english: formalDraftEnglish,
        marathi: formalDraftMarathi,
      },
      recommendedNextSlaAction: `Submit via ${authorityMap.tier1.portalName} or ${authorityMap.tier1.whatsappLabel} (${slaSchedule.tiers.tier1.windowLabel} Tier 1 SLA).`,
      slaWindowHours: slaSchedule.tiers.tier1.windowHours,
      photoVerificationNote:
        'Uncollected garbage bags and overflowing municipal bin visible along Dighi roadside.',
      slaSchedule,
      authorityMap,
      modelUsed: GEMINI_CONFIG.modelName,
      usedFallbackModel: false,
    },
  };
}

/**
 * Returns the complete array of pre-seeded initial demo tickets (every object includes
 * full Pune/PCMC Marathi translation fields for instant switching and localStorage backfill).
 *
 * @returns Array of pre-seeded CivicComplaintRecord objects.
 */
export function createInitialSeedTickets(): CivicComplaintRecord[] {
  logFunctionCall('sampleSeedTicket', 'createInitialSeedTickets');
  return [createDighiSampleSeedTicket()];
}
