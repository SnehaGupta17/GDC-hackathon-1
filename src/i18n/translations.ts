/**
 * @fileoverview Complete Bilingual UI Translation Dictionary (English & Pune/PCMC Marathi)
 *
 * Feature Description:
 * Provides natural, everyday Pune and Pimpri-Chinchwad (PCMC) civic Marathi (Devanagari
 * script) and English translations for every visible UI label across NagarSetu (नगरसेतू),
 * covering navigation, camera capture & watermark controls, live GPS & manual locality
 * selectors, multilingual voice input, the mandatory 24-hour waiting gate, 4-tier locked
 * escalation actions, the Civic Accountability Summary Strip, deadline check-ins,
 * escalation notices, and the shareable PNG card modal. Also exports Devanagari digit
 * conversion and localized duration/number formatters.
 *
 * Use Cases:
 * 1. Instant global UI switching between English ('en') and Marathi ('mr') via LanguageContext.
 * 2. Converting Western Arabic numerals (0–9) into Devanagari numerals (०–९) for Marathi counters and timers.
 * 3. Translating stored canonical enums (category, severity, tier, locality, ward, SLA windows) live on switch.
 */

import { SUPPORTED_LOCALITIES } from '../config/appConfig.ts';
import type {
  AuthenticityVerdict,
  AuthorityEscalationMap,
  CaptureVerificationMode,
  CivicIssueCategory,
  ComplaintSeverity,
  EscalationTierLevel,
  ResponsibleAuthority,
  SlaEffortGroup,
  SlaSchedule,
  Tier0GroundContact,
  UiLanguage,
} from '../types/complaint.ts';

/** Devanagari digit lookup table for indices 0–9. */
const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'] as const;

/**
 * Converts ASCII digits (0–9) inside any string or number into Devanagari digits (०–९).
 *
 * @param value - Number or string containing standard digits.
 * @returns String with every 0–9 digit replaced by its Devanagari equivalent.
 */
export function toDevanagariDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => DEVANAGARI_DIGITS[Number(digit)] ?? digit);
}

/**
 * Formats a numeric value or string according to the active UI language.
 *
 * @param value - Numeric value or string.
 * @param lang - Active UI language ('en' or 'mr').
 * @returns Devanagari-digit string in Marathi mode, or standard digits in English mode.
 */
export function formatNumberForLang(value: string | number, lang: UiLanguage): string {
  return lang === 'mr' ? toDevanagariDigits(value) : String(value);
}

/**
 * Formats a millisecond duration into a clean, localized human-readable string.
 *
 * @param durationMs - Duration in milliseconds.
 * @param lang - Active UI language ('en' or 'mr').
 * @returns Formatted duration (e.g., "1d 4h" or "१ दि. ४ ता.", "2h 15m" or "२ ता. १५ मि.").
 */
export function formatDurationForLang(durationMs: number, lang: UiLanguage): string {
  const safeMs = Math.max(0, Math.round(durationMs));
  const totalMinutes = Math.max(1, Math.round(safeMs / (60 * 1000)));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (lang === 'mr') {
    if (days >= 1) {
      return hours > 0
        ? `${toDevanagariDigits(days)} दि. ${toDevanagariDigits(hours)} ता.`
        : `${toDevanagariDigits(days)} दिवस`;
    }
    if (hours >= 1) {
      return minutes > 0
        ? `${toDevanagariDigits(hours)} ता. ${toDevanagariDigits(minutes)} मि.`
        : `${toDevanagariDigits(hours)} तास`;
    }
    return `${toDevanagariDigits(minutes)} मि.`;
  }

  if (days >= 1) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours >= 1) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

/**
 * Formats a live SLA countdown (milliseconds remaining) for English or Marathi display.
 * In Marathi mode uses Devanagari numerals and concise civic units like "२दि ०३ ता ४८मि ०४ से".
 *
 * @param remainingMs - Remaining milliseconds until deadline.
 * @param isOverdue - Whether the deadline has passed.
 * @param lang - Active UI language.
 * @returns Localized live countdown string.
 */
export function formatCountdownRemaining(
  remainingMs: number,
  isOverdue: boolean,
  lang: UiLanguage
): string {
  if (isOverdue || remainingMs <= 0) {
    return lang === 'mr'
      ? '० ता ००मि ०० से · तपासणी प्रलंबित'
      : '00h 00m 00s · Check-in due';
  }
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number): string => String(n).padStart(2, '0');

  if (lang === 'mr') {
    if (days > 0) {
      return `${toDevanagariDigits(days)}दि ${toDevanagariDigits(pad(hours))} ता ${toDevanagariDigits(pad(minutes))}मि ${toDevanagariDigits(pad(seconds))} से`;
    }
    if (hours > 0) {
      return `${toDevanagariDigits(hours)} ता ${toDevanagariDigits(pad(minutes))}मि ${toDevanagariDigits(pad(seconds))} से`;
    }
    return `${toDevanagariDigits(minutes)}मि ${toDevanagariDigits(pad(seconds))} से`;
  }

  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  if (hours > 0) {
    return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

/**
 * Formats a compact parenthesized SLA window tag such as "(७२तास मुदत)" in Marathi
 * or "(72h SLA)" in English.
 *
 * @param windowHours - SLA window duration in hours.
 * @param lang - Active UI language.
 * @returns Localized SLA window tag string.
 */
export function formatSlaWindowTagForLang(windowHours: number, lang: UiLanguage): string {
  const safeHours = Math.max(1, Math.round(windowHours));
  if (lang === 'mr') {
    return `(${toDevanagariDigits(safeHours)}तास मुदत)`;
  }
  return `(${safeHours}h SLA)`;
}

/**
 * Replaces any stray English "Tier 0"–"Tier 3" labels inside dynamic text with
 * Marathi "टप्पा ०"–"टप्पा ३" when Marathi mode is active.
 *
 * @param text - Raw display string that may contain "Tier 0/1/2/3".
 * @param lang - Active UI language.
 * @returns Localized string with zero stray English "Tier X" references in Marathi mode.
 */
export function localizeTierReferencesInText(text: string, lang: UiLanguage): string {
  if (lang !== 'mr' || !text) {
    return text;
  }
  return text
    .replace(/\bTier\s*0\b/gi, 'टप्पा ०')
    .replace(/\bTier\s*1\b/gi, 'टप्पा १')
    .replace(/\bTier\s*2\b/gi, 'टप्पा २')
    .replace(/\bTier\s*3\b/gi, 'टप्पा ३');
}

/**
 * Formats elapsed hours (e.g., 48 hrs or 3 days) in English or Marathi.
 *
 * @param hours - Number of hours elapsed.
 * @param lang - Active UI language.
 * @returns Localized elapsed label.
 */
export function formatElapsedHoursForLang(hours: number, lang: UiLanguage): string {
  const safeHours = Math.max(0, Math.round(hours));
  if (lang === 'mr') {
    if (safeHours >= 48) {
      const days = Math.floor(safeHours / 24);
      const rem = safeHours % 24;
      return rem > 0
        ? `${toDevanagariDigits(days)} दिवस ${toDevanagariDigits(rem)} तास`
        : `${toDevanagariDigits(days)} दिवस (${toDevanagariDigits(safeHours)} तास)`;
    }
    return `${toDevanagariDigits(safeHours)} तास`;
  }
  if (safeHours >= 48) {
    const days = Math.floor(safeHours / 24);
    const rem = safeHours % 24;
    return rem > 0 ? `${days} days ${rem} hrs` : `${days} days (${safeHours} hrs)`;
  }
  return `${safeHours} hrs`;
}

/** Marathi translations for all 6 canonical civic categories. */
const CATEGORY_MARATHI_MAP: Record<CivicIssueCategory, string> = {
  'Apartment / Home Power Outage': 'घर / सोसायटी वीज पुरवठा खंडित',
  'Solid Waste / Garbage': 'कचरा / घनकचरा समस्या',
  'Streetlight Issue': 'रस्त्यावरील पथदिवे बंद',
  'Minor Water / Drainage': 'पाणी गळती / ड्रेनेज समस्या',
  'Roads / Potholes': 'रस्ते / खड्डे दुरुस्ती',
  'Major Pipeline': 'मुख्य जलवाहिनी फुटणे / मोठी गळती',
};

/**
 * Returns the display label for a canonical CivicIssueCategory in the active language.
 *
 * @param category - Canonical English category key.
 * @param lang - Active UI language.
 * @returns Localized category label.
 */
export function getLocalizedCategoryLabel(
  category: CivicIssueCategory,
  lang: UiLanguage
): string {
  return lang === 'mr' ? CATEGORY_MARATHI_MAP[category] ?? category : category;
}

/** Marathi translations for severity badges. */
const SEVERITY_MARATHI_MAP: Record<ComplaintSeverity, string> = {
  Critical: 'अतितातडीचे',
  High: 'उच्च प्राधान्य',
  Medium: 'मध्यम',
  Low: 'सामान्य',
};

/**
 * Returns a localized severity label.
 *
 * @param severity - Canonical severity value.
 * @param lang - Active UI language.
 * @returns Localized severity badge text.
 */
export function getLocalizedSeverityLabel(
  severity: ComplaintSeverity,
  lang: UiLanguage
): string {
  return lang === 'mr' ? SEVERITY_MARATHI_MAP[severity] ?? severity : severity;
}

/** Marathi translations for effort-group SLA tags. */
const EFFORT_GROUP_MARATHI_MAP: Record<SlaEffortGroup, string> = {
  'Fast-Fix Daily Issues': 'त्वरित दैनंदिन निवारण',
  'Medium-Repair Issues': 'मध्यम दुरुस्ती कामे',
  'Heavy Civil Work': 'मोठी अभियांत्रिकी कामे',
};

/**
 * Returns a localized SLA effort-group label.
 *
 * @param group - Canonical effort group.
 * @param lang - Active UI language.
 * @returns Localized label.
 */
export function getLocalizedEffortGroup(group: SlaEffortGroup, lang: UiLanguage): string {
  return lang === 'mr' ? EFFORT_GROUP_MARATHI_MAP[group] ?? group : group;
}

/** Localized tier badge labels. */
const TIER_SHORT_MARATHI_MAP: Record<EscalationTierLevel, string> = {
  'Tier 0': 'टप्पा ०',
  'Tier 1': 'टप्पा १',
  'Tier 2': 'टप्पा २',
  'Tier 3': 'टप्पा ३',
};

/** Localized compact tier role labels for progress bar & summary strip. */
const TIER_ROLE_EN_MAP: Record<EscalationTierLevel, string> = {
  'Tier 0': 'MSEDCL Instant',
  'Tier 1': 'Dept / Portal',
  'Tier 2': 'Ward Officer / Nagarsevak',
  'Tier 3': 'Local MLA',
};

const TIER_ROLE_MR_MAP: Record<EscalationTierLevel, string> = {
  'Tier 0': 'महावितरण तात्काळ',
  'Tier 1': 'विभाग / पोर्टल',
  'Tier 2': 'प्रभाग अधिकारी / नगरसेवक',
  'Tier 3': 'स्थानिक आमदार',
};

/**
 * Returns the localized tier code ("Tier 1" or "टप्पा १").
 *
 * @param tier - Escalation tier level.
 * @param lang - Active UI language.
 * @returns Localized tier code.
 */
export function getLocalizedTierCode(tier: EscalationTierLevel, lang: UiLanguage): string {
  return lang === 'mr' ? TIER_SHORT_MARATHI_MAP[tier] : tier;
}

/**
 * Returns the localized tier role title.
 *
 * @param tier - Escalation tier level.
 * @param lang - Active UI language.
 * @returns Localized tier role label.
 */
export function getLocalizedTierRole(tier: EscalationTierLevel, lang: UiLanguage): string {
  return lang === 'mr' ? TIER_ROLE_MR_MAP[tier] : TIER_ROLE_EN_MAP[tier];
}

/** Localized authority display names. */
const AUTHORITY_MARATHI_MAP: Record<ResponsibleAuthority, string> = {
  'Pune PMC': 'पुणे मनपा (PMC)',
  PCMC: 'पिंपरी-चिंचवड मनपा (PCMC)',
  MSEDCL: 'महावितरण (MSEDCL)',
};

/**
 * Returns a localized civic authority label.
 *
 * @param authority - Canonical authority key.
 * @param lang - Active UI language.
 * @returns Localized authority label.
 */
export function getLocalizedAuthorityLabel(
  authority: ResponsibleAuthority,
  lang: UiLanguage
): string {
  return lang === 'mr' ? AUTHORITY_MARATHI_MAP[authority] ?? authority : authority;
}

/** Marathi ward office labels keyed by locality English name. */
const WARD_MARATHI_MAP: Record<string, string> = {
  Dighi: 'पीसीएमसी दिघी प्रभाग (ई-झोन)',
  Bhosari: 'पीसीएमसी भोसरी प्रभाग (सी-झोन)',
  Shivajinagar: 'पुणे मनपा शिवाजीनगर–घोले रोड प्रभाग',
  Hinjewadi: 'पीसीएमसी / पीएमआरडीए हिंजवडी प्रभाग',
  Kothrud: 'पुणे मनपा कोथरूड–बावधन प्रभाग',
  'Wadgaon Sheri': 'पुणे मनपा नगर रोड–वडगाव शेरी प्रभाग',
};

/**
 * Returns a localized display string for any of the 6 configured Pune/PCMC localities.
 *
 * @param localityName - Canonical locality English name (e.g., "Dighi").
 * @param lang - Active UI language.
 * @returns Marathi Devanagari name in Marathi mode, or English name in English mode.
 */
export function getLocalizedLocalityName(localityName: string, lang: UiLanguage): string {
  const match = SUPPORTED_LOCALITIES.find(
    (loc) => loc.name.toLowerCase() === localityName.trim().toLowerCase()
  );
  if (!match) return localityName;
  return lang === 'mr' ? match.marathiName : match.name;
}

/**
 * Returns a bilingual locality label ("दिघी / Dighi" in Marathi mode, "Dighi (दिघी)" in English).
 *
 * @param localityName - Canonical English locality name.
 * @param lang - Active UI language.
 * @returns Bilingual display string.
 */
export function getBilingualLocalityDisplay(localityName: string, lang: UiLanguage): string {
  const match = SUPPORTED_LOCALITIES.find(
    (loc) => loc.name.toLowerCase() === localityName.trim().toLowerCase()
  );
  if (!match) return localityName;
  return lang === 'mr'
    ? `${match.marathiName} / ${match.name}`
    : `${match.name} (${match.marathiName})`;
}

/**
 * Returns a localized PMC/PCMC ward label for a locality.
 *
 * @param localityName - Canonical English locality name.
 * @param fallbackWard - Fallback English ward label stored on the record.
 * @param lang - Active UI language.
 * @returns Localized ward label.
 */
export function getLocalizedWardLabel(
  localityName: string,
  fallbackWard: string | undefined,
  lang: UiLanguage
): string {
  if (lang === 'mr') {
    const mapped = WARD_MARATHI_MAP[localityName];
    if (mapped) return mapped;
  }
  if (fallbackWard) return fallbackWard;
  const match = SUPPORTED_LOCALITIES.find(
    (loc) => loc.name.toLowerCase() === localityName.trim().toLowerCase()
  );
  return match ? match.wardLabel : localityName;
}

/**
 * Localizes standard SLA window strings such as "24–48 hrs", "3 days", "Day 8+".
 *
 * @param windowLabel - Canonical English window label.
 * @param lang - Active UI language.
 * @returns Localized window label.
 */
export function getLocalizedWindowLabel(windowLabel: string, lang: UiLanguage): string {
  if (lang !== 'mr') return windowLabel;
  const map: Record<string, string> = {
    '24–48 hrs': '२४–४८ तास',
    '48 hrs': '४८ तास',
    '3 days': '३ दिवस',
    '4 days': '४ दिवस',
    '5 days': '५ दिवस',
    '7 days': '७ दिवस',
    'Day 8+': 'दिवस ८+',
    'Day 11+': 'दिवस ११+',
    'Day 14+': 'दिवस १४+',
  };
  if (map[windowLabel]) return map[windowLabel];
  return toDevanagariDigits(windowLabel)
    .replace(/hrs/gi, 'तास')
    .replace(/days/gi, 'दिवस')
    .replace(/Day/gi, 'दिवस');
}

/**
 * Localizes the CaptureVerificationMode badge text.
 *
 * @param mode - LIVE VERIFIED or DEMO SAMPLE.
 * @param lang - Active UI language.
 * @returns Localized badge label.
 */
export function getLocalizedVerificationMode(
  mode: CaptureVerificationMode,
  lang: UiLanguage
): string {
  if (lang === 'mr') {
    return mode === 'LIVE VERIFIED' ? 'थेट प्रमाणित (LIVE)' : 'डेमो नमुना (DEMO)';
  }
  return mode;
}

/**
 * Localizes an AuthenticityVerdict string for Spoof Guard display.
 *
 * @param verdict - Canonical AuthenticityVerdict.
 * @param lang - Active UI language.
 * @returns Localized verdict label.
 */
export function getLocalizedAuthenticityVerdict(
  verdict: AuthenticityVerdict,
  lang: UiLanguage
): string {
  if (lang !== 'mr') {
    const enMap: Partial<Record<AuthenticityVerdict, string>> = {
      VERIFIED: 'Verified Real-World Civic Issue',
      NEEDS_REVIEW: 'Needs Review · Low-Light / Blurry Photo',
      REJECTED: 'Rejected by AI Authenticity & Spoof Guard',
    };
    return enMap[verdict] ?? verdict;
  }
  const map: Record<AuthenticityVerdict, string> = {
    VERIFIED: 'खरी नागरी समस्या प्रमाणित',
    NEEDS_REVIEW: 'पुनरावलोकन आवश्यक · कमी प्रकाश / धूसर फोटो',
    REJECTED: 'AI सत्यता तपासणीमध्ये नाकारले',
    'Verified Real-World Civic Issue': 'खरी नागरी समस्या प्रमाणित',
    'Rejected: AI-Generated Image': 'नाकारले: AI-निर्मित फोटो आढळला',
    'Rejected: Digital Screen / Monitor Photo': 'नाकारले: मोबाईल किंवा स्क्रीनचा फोटो आढळला',
    'Rejected: Unrelated / Selfie / Non-Civic': 'नाकारले: असंबद्ध किंवा सेल्फी फोटो',
  };
  return map[verdict] ?? verdict;
}

/**
 * Formats an ISO timestamp cleanly for English or Marathi UI display.
 *
 * @param iso - ISO timestamp string.
 * @param lang - Active UI language.
 * @returns Localized readable date & time string.
 */
export function formatDateTimeForLang(iso: string, lang: UiLanguage): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const formatted = date.toLocaleString(lang === 'mr' ? 'mr-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return lang === 'mr' ? toDevanagariDigits(formatted) : formatted;
}

/** Marathi translations for canonical department names from appConfig.ts. */
const DEPARTMENT_MARATHI_MAP: Record<string, string> = {
  'MSEDCL Distribution & Fault Control Sub-Division':
    'महावितरण वीज वितरण व बिघाड निवारण उपविभाग',
  'PCMC Health & Solid Waste Management Dept':
    'पीसीएमसी आरोग्य व घनकचरा व्यवस्थापन विभाग',
  'PMC Solid Waste Management (SWM) Dept':
    'पुणे मनपा घनकचरा व्यवस्थापन (SWM) विभाग',
  'Municipal Solid Waste Management Dept':
    'महापालिका घनकचरा व्यवस्थापन विभाग',
  'PCMC Electrical & Street Lighting Dept':
    'पीसीएमसी विद्युत व पथदिवे विभाग',
  'PMC Electrical (Streetlight) Dept':
    'पुणे मनपा विद्युत (पथदिवे) विभाग',
  'Municipal Electrical Dept':
    'महापालिका विद्युत विभाग',
  'PCMC Water Supply & Drainage Maintenance Dept':
    'पीसीएमसी पाणीपुरवठा व ड्रेनेज देखभाल विभाग',
  'PMC Drainage & Water Supply Dept':
    'पुणे मनपा ड्रेनेज व पाणीपुरवठा विभाग',
  'Municipal Water & Drainage Dept':
    'महापालिका पाणीपुरवठा व ड्रेनेज विभाग',
  'PCMC Civil & Road Engineering Dept':
    'पीसीएमसी स्थापत्य व रस्ते अभियांत्रिकी विभाग',
  'PMC Road & Traffic Infrastructure Dept':
    'पुणे मनपा रस्ते व वाहतूक पायाभूत विभाग',
  'Municipal Road Dept':
    'महापालिका रस्ते विभाग',
  'PCMC Major Water Supply & Trunk Pipeline Division':
    'पीसीएमसी मुख्य पाणीपुरवठा व जलवाहिनी विभाग',
  'PMC Water Supply Project & Pipeline Division':
    'पुणे मनपा पाणीपुरवठा प्रकल्प व जलवाहिनी विभाग',
  'Municipal Water Supply Division':
    'महापालिका पाणीपुरवठा विभाग',
};

/**
 * Translates a canonical English department name into natural Pune/PCMC civic Marathi.
 *
 * @param deptName - Canonical English department string.
 * @param lang - Active UI language.
 * @returns Localized department name.
 */
export function getLocalizedDepartmentName(deptName: string, lang: UiLanguage): string {
  if (lang !== 'mr' || !deptName) {
    return deptName;
  }
  return DEPARTMENT_MARATHI_MAP[deptName] ?? deptName;
}

/** Marathi translations for official portal names. */
const PORTAL_NAME_MARATHI_MAP: Record<string, string> = {
  'Mahavitaran MSEDCL Web Self Service': 'महावितरण वेब सेल्फ सर्व्हिस (WSS) पोर्टल',
  'PCMC Smart Sarathi Grievance Portal': 'पीसीएमसी स्मार्ट सारथी तक्रार पोर्टल',
  'PMC Care Complaint Portal': 'पुणे मनपा (PMC Care) तक्रार पोर्टल',
};

/**
 * Returns the localized official portal name.
 *
 * @param portalName - Canonical English portal name.
 * @param lang - Active UI language.
 * @returns Localized portal name.
 */
export function getLocalizedPortalName(portalName: string, lang: UiLanguage): string {
  if (lang !== 'mr') {
    return portalName;
  }
  return PORTAL_NAME_MARATHI_MAP[portalName] ?? portalName;
}

/**
 * Returns localized Step 1 official portal filing instructions in Marathi or English.
 *
 * @param authority - Responsible authority (MSEDCL, PCMC, Pune PMC).
 * @param portalName - Official portal name.
 * @param portalCategory - Exact English dropdown category on the government portal.
 * @param fallbackInstructions - Original English instructions string.
 * @param lang - Active UI language.
 * @returns Localized instructions copy.
 */
export function getLocalizedPortalInstructions(
  authority: ResponsibleAuthority,
  portalName: string,
  portalCategory: string,
  fallbackInstructions: string,
  lang: UiLanguage
): string {
  if (lang !== 'mr') {
    return fallbackInstructions;
  }
  const localizedPortal = getLocalizedPortalName(portalName, 'mr');
  if (authority === 'MSEDCL') {
    return `${localizedPortal} उघडा, तुमचा १२-अंकी ग्राहक क्रमांक (Consumer Number) टाका, खालील नेमकी तक्रार श्रेणी निवडा ("${portalCategory}"), आणि अधिकृत तक्रार मजकूर पेस्ट करून नोंदवा.`;
  }
  return `${localizedPortal} उघडा, खालील नेमकी तक्रार श्रेणी निवडा ("${portalCategory}"), वॉटरमार्क असलेला फोटो जोडा आणि अधिकृत मराठी/इंग्रजी मसुदा पेस्ट करा.`;
}

/**
 * Returns localized WhatsApp dispatch channel label for PCMC, Pune PMC, or MSEDCL.
 *
 * @param authority - Responsible authority.
 * @param fallbackLabel - Canonical English WhatsApp label.
 * @param lang - Active UI language.
 * @returns Localized WhatsApp label.
 */
export function getLocalizedWhatsappLabel(
  authority: ResponsibleAuthority,
  fallbackLabel: string,
  lang: UiLanguage
): string {
  if (lang !== 'mr') {
    return fallbackLabel;
  }
  if (authority === 'PCMC') {
    return 'पीसीएमसी स्मार्ट सारथी WhatsApp / SMS (+९१ ९९२२५ ०१४५०)';
  }
  if (authority === 'Pune PMC') {
    return 'पुणे मनपा (PMC Care) अधिकृत WhatsApp (+९१ ९६८९९ ००००२)';
  }
  return 'महावितरण उपविभाग बिघाड कक्ष (डेमो नमुना)';
}

/**
 * Returns localized WhatsApp reminder guidance note for PCMC / Pune PMC.
 *
 * @param authority - Responsible authority.
 * @param fallbackNote - Original English reminder note.
 * @param lang - Active UI language.
 * @returns Localized reminder text or undefined.
 */
export function getLocalizedWhatsappReminder(
  authority: ResponsibleAuthority,
  fallbackNote: string | undefined,
  lang: UiLanguage
): string | undefined {
  if (!fallbackNote) {
    return undefined;
  }
  if (lang !== 'mr') {
    return fallbackNote;
  }
  if (authority === 'PCMC') {
    return 'तुम्ही पीसीएमसी सारथीवर नोंदणीकृत नसल्यास, WhatsApp संदेशामध्ये तुमचे पूर्ण नाव आणि पत्ता अवश्य लिहा.';
  }
  if (authority === 'Pune PMC') {
    return 'डाउनलोड केलेला वॉटरमार्क फोटो जोडा आणि PMC Care कडून प्रतिसादासाठी संदेशामध्ये तुमचे पूर्ण नाव व ईमेल आयडी अवश्य लिहा.';
  }
  return fallbackNote;
}

/**
 * Returns localized Hinjewadi/corridor jurisdiction advisory note when present.
 *
 * @param localityName - Canonical locality name.
 * @param fallbackNote - Original English jurisdiction note.
 * @param lang - Active UI language.
 * @returns Localized jurisdiction note or undefined.
 */
export function getLocalizedJurisdictionNote(
  localityName: string,
  fallbackNote: string | undefined,
  lang: UiLanguage
): string | undefined {
  if (!fallbackNote) {
    return undefined;
  }
  if (lang !== 'mr') {
    return fallbackNote;
  }
  if (localityName.trim().toLowerCase() === 'hinjewadi') {
    return 'हिंजवडी परिसर पीसीएमसी संलग्न / पीएमआरडीए ग्रामपंचायत क्षेत्रात येतो; कृपया पीसीएमसी स्मार्ट सारथी व स्थानिक हिंजवडी प्रभाग कक्षाशी समन्वय साधावा.';
  }
  return fallbackNote;
}

/**
 * Builds a clean localized 4-tier SLA schedule summary line for Result Card overview.
 *
 * @param slaSchedule - Problem-adaptive SlaSchedule object.
 * @param lang - Active UI language.
 * @returns Localized summary line with zero stray English "Tier X" labels in Marathi mode.
 */
export function getLocalizedSlaScheduleSummary(
  slaSchedule: SlaSchedule,
  lang: UiLanguage
): string {
  if (lang !== 'mr') {
    return slaSchedule.summaryLine;
  }
  const w0 = getLocalizedWindowLabel(slaSchedule.tiers.tier0.windowLabel, 'mr');
  const w1 = getLocalizedWindowLabel(slaSchedule.tiers.tier1.windowLabel, 'mr');
  const w2 = getLocalizedWindowLabel(slaSchedule.tiers.tier2.windowLabel, 'mr');
  const w3 = getLocalizedWindowLabel(slaSchedule.tiers.tier3.windowLabel, 'mr');

  if (slaSchedule.effortGroup === 'Fast-Fix Daily Issues') {
    return `टप्पा ० (${w0} थेट निवारण) → टप्पा १ (${w1} विभाग कार्यवाही) → टप्पा २ (${w2} प्रभाग अधिकारी व नगरसेवक) → टप्पा ३ (${w3} स्थानिक आमदार)`;
  }
  if (slaSchedule.effortGroup === 'Medium-Repair Issues') {
    return `टप्पा ० (${w0} जागेवर पाहणी) → टप्पा १ (${w1} विभाग दुरुस्ती) → टप्पा २ (${w2} प्रभाग अधिकारी व नगरसेवक) → टप्पा ३ (${w3} स्थानिक आमदार)`;
  }
  return `टप्पा ० (${w0} पाहणी व सुरक्षा बॅरिकेड) → टप्पा १ (${w1} कार्यादेश व काम) → टप्पा २ (${w2} प्रभाग अधिकारी व नगरसेवक पाठपुरावा) → टप्पा ३ (${w3} स्थानिक आमदार)`;
}

/** Localized MSEDCL Tier 0 text bundle. */
export interface LocalizedMsedclTier0Copy {
  name: string;
  role: string;
  phoneDisplay: string;
  actionGoal: string;
  missedCallNote: string;
  smsHelperNote: string;
  missedCallDisplay: string;
  tollFreePrimaryDisplay: string;
  tollFreeAlternates: string;
  smsNumber: string;
}

/**
 * Localizes all MSEDCL Tier 0 lineman, missed-call, helpline, and SMS instructions.
 *
 * @param tier0 - Tier0GroundContact object from authorityMap.
 * @param lang - Active UI language.
 * @returns Localized strings for Tier 0 MSEDCL card.
 */
export function getLocalizedMsedclTier0Copy(
  tier0: Tier0GroundContact,
  lang: UiLanguage
): LocalizedMsedclTier0Copy {
  const instant = tier0.msedclInstantActions;
  if (lang !== 'mr') {
    return {
      name: tier0.name,
      role: tier0.role,
      phoneDisplay: tier0.phoneDisplay,
      actionGoal: tier0.actionGoal,
      missedCallNote: instant?.missedCallNote ?? '',
      smsHelperNote: instant?.smsHelperNote ?? '',
      missedCallDisplay: instant?.missedCallDisplay ?? '022-5089-7100',
      tollFreePrimaryDisplay: instant?.tollFreePrimaryDisplay ?? '1912',
      tollFreeAlternates: instant?.tollFreeAlternates.join(', ') ?? '',
      smsNumber: instant?.smsNumber ?? '9930399303',
    };
  }
  return {
    name: 'सुरेश देशमुख (डेमो नमुना)',
    role: 'महावितरण सब-स्टेशन लाइनमन / फीडर पर्यवेक्षक',
    phoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
    actionGoal:
      'थेट फीडर / वीज पुरवठा बिघाड दुरुस्ती (मिस्ड कॉल, २४×७ हेल्पलाइन किंवा स्थानिक लाइनमन संपर्क)',
    missedCallNote: 'तुमच्या महावितरणकडे नोंदणीकृत मोबाईल क्रमांकावरून मिस्ड कॉल द्या',
    smsHelperNote:
      "पाठवण्यापूर्वी '<12-digit Consumer Number>' ऐवजी तुमचा खरा १२-अंकी महावितरण ग्राहक क्रमांक टाका.",
    missedCallDisplay: toDevanagariDigits(instant?.missedCallDisplay ?? '022-5089-7100'),
    tollFreePrimaryDisplay: toDevanagariDigits(instant?.tollFreePrimaryDisplay ?? '1912'),
    tollFreeAlternates: toDevanagariDigits(instant?.tollFreeAlternates.join(', ') ?? ''),
    smsNumber: toDevanagariDigits(instant?.smsNumber ?? '9930399303'),
  };
}

/** Marathi lookup table for Tier 2 Ward Officers / Nagarsevaks and Tier 3 MLAs across all 6 localities. */
interface LocalizedOfficialsBundle {
  wardOfficerName: string;
  nagarsevakName: string;
  wardOfficeDetails: string;
  wardPhoneDisplay: string;
  mlaName: string;
  constituency: string;
  mlaOfficeDetails: string;
  mlaPhoneDisplay: string;
}

const LOCALITY_OFFICIALS_MARATHI_MAP: Record<string, LocalizedOfficialsBundle> = {
  Dighi: {
    wardOfficerName: 'श्री. प्रदीप कुलकर्णी (नमुना प्रभाग अधिकारी)',
    nagarsevakName: 'श्रीम. सुनीता जगताप (नमुना स्थानिक नगरसेवक)',
    wardOfficeDetails: 'पीसीएमसी ई-झोन क्षेत्रीय प्रभाग कार्यालय, दिघी-आळंदी रोड',
    wardPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
    mlaName: 'मा. आमदार कार्यालय — भोसरी मतदारसंघ (नमुना)',
    constituency: 'भोसरी विधानसभा मतदारसंघ (पीसीएमसी)',
    mlaOfficeDetails: 'मतदारसंघ जनसंपर्क व तक्रार कक्ष, लांडेवाडी-भोसरी',
    mlaPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
  },
  Bhosari: {
    wardOfficerName: 'श्री. राजेश्वर पाटील (नमुना प्रभाग अधिकारी)',
    nagarsevakName: 'श्री. महेश लांडगे कक्ष (नमुना स्थानिक नगरसेवक)',
    wardOfficeDetails: 'पीसीएमसी सी-झोन क्षेत्रीय प्रभाग कार्यालय, भोसरी एमआयडीसी',
    wardPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
    mlaName: 'मा. आमदार कार्यालय — भोसरी मतदारसंघ (नमुना)',
    constituency: 'भोसरी विधानसभा मतदारसंघ (पीसीएमसी)',
    mlaOfficeDetails: 'मतदारसंघ जनसंपर्क व तक्रार कक्ष, भोसरी चौक',
    mlaPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
  },
  Shivajinagar: {
    wardOfficerName: 'श्रीम. वंदना देशपांडे (नमुना प्रभाग अधिकारी)',
    nagarsevakName: 'श्री. मिलिंद जोशी (नमुना स्थानिक नगरसेवक)',
    wardOfficeDetails: 'पुणे मनपा घोले रोड क्षेत्रीय प्रभाग कार्यालय, शिवाजीनगर',
    wardPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
    mlaName: 'मा. आमदार कार्यालय — शिवाजीनगर मतदारसंघ (नमुना)',
    constituency: 'शिवाजीनगर विधानसभा मतदारसंघ (पुणे)',
    mlaOfficeDetails: 'मतदारसंघ तक्रार कक्ष, जंगली महाराज रोड',
    mlaPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
  },
  Hinjewadi: {
    wardOfficerName: 'श्री. संतोष गायकवाड (नमुना प्रभाग / कॉरिडॉर अधिकारी)',
    nagarsevakName: 'श्रीम. प्रिया पवार (नमुना स्थानिक लोकप्रतिनिधी)',
    wardOfficeDetails: 'हिंजवडी प्रभाग कार्यालय / पीसीएमसी-पीएमआरडीए आयटी कॉरिडॉर कक्ष',
    wardPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
    mlaName: 'मा. आमदार कार्यालय — भोर-मुळशी / हिंजवडी कॉरिडॉर (नमुना)',
    constituency: 'मुळशी / हिंजवडी आयटी कॉरिडॉर विधानसभा विभाग',
    mlaOfficeDetails: 'मतदारसंघ नागरी समन्वय कार्यालय, फेज १ हिंजवडी',
    mlaPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
  },
  Kothrud: {
    wardOfficerName: 'श्री. अमोल गोखले (नमुना प्रभाग अधिकारी)',
    nagarsevakName: 'श्रीम. माधुरी सहस्रबुद्धे (नमुना स्थानिक नगरसेवक)',
    wardOfficeDetails: 'पुणे मनपा कोथरूड-बावधन क्षेत्रीय प्रभाग कार्यालय, पौड रोड',
    wardPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
    mlaName: 'मा. आमदार कार्यालय — कोथरूड मतदारसंघ (नमुना)',
    constituency: 'कोथरूड विधानसभा मतदारसंघ (पुणे)',
    mlaOfficeDetails: 'मतदारसंघ जनसंपर्क कार्यालय, कर्वे पुतळा रोड, कोथरूड',
    mlaPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
  },
  'Wadgaon Sheri': {
    wardOfficerName: 'श्री. नितीन भोसले (नमुना प्रभाग अधिकारी)',
    nagarsevakName: 'श्री. सचिन टिंगरे कक्ष (नमुना स्थानिक नगरसेवक)',
    wardOfficeDetails: 'पुणे मनपा नगर रोड-वडगाव शेरी क्षेत्रीय प्रभाग कार्यालय',
    wardPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
    mlaName: 'मा. आमदार कार्यालय — वडगाव शेरी मतदारसंघ (नमुना)',
    constituency: 'वडगाव शेरी विधानसभा मतदारसंघ (पुणे)',
    mlaOfficeDetails: 'मतदारसंघ नागरिक कक्ष, नगर रोड, वडगाव शेरी',
    mlaPhoneDisplay: '+९१ ९८२२० XXXXX (नमुना)',
  },
};

/**
 * Returns localized Tier 2 (Ward Officer & Nagarsevak) and Tier 3 (MLA) official details.
 *
 * @param localityName - Canonical locality English name.
 * @param authorityMap - AuthorityEscalationMap attached to the complaint.
 * @param lang - Active UI language.
 * @returns Localized official names, offices, constituencies, and phone displays.
 */
export function getLocalizedLocalityOfficials(
  localityName: string,
  authorityMap: AuthorityEscalationMap,
  lang: UiLanguage
): LocalizedOfficialsBundle {
  if (lang === 'mr') {
    const matchKey = Object.keys(LOCALITY_OFFICIALS_MARATHI_MAP).find(
      (key) => key.toLowerCase() === localityName.trim().toLowerCase()
    );
    if (matchKey) {
      return LOCALITY_OFFICIALS_MARATHI_MAP[matchKey];
    }
  }
  return {
    wardOfficerName: authorityMap.tier2.wardOfficerName,
    nagarsevakName: authorityMap.tier2.nagarsevakName,
    wardOfficeDetails: authorityMap.tier2.wardOfficeDetails,
    wardPhoneDisplay: authorityMap.tier2.phoneDisplay,
    mlaName: authorityMap.tier3.mlaName,
    constituency: authorityMap.tier3.constituency,
    mlaOfficeDetails: authorityMap.tier3.officeDetails,
    mlaPhoneDisplay: authorityMap.tier3.phoneDisplay ?? '',
  };
}

/**
 * Translates an EscalationLetterRecord's recipientRole string cleanly into Marathi,
 * replacing English tier codes and official role titles.
 *
 * @param role - Stored recipientRole string from escalation letter.
 * @param lang - Active UI language.
 * @returns Localized recipient role string.
 */
export function getLocalizedRecipientRole(role: string, lang: UiLanguage): string {
  if (lang !== 'mr' || !role) {
    return role;
  }
  return localizeTierReferencesInText(role, 'mr')
    .replace(/Ward Officer & Local Nagarsevak/gi, 'प्रभाग अधिकारी व स्थानिक नगरसेवक')
    .replace(/Ward Escalation/gi, 'प्रभाग स्तरीय वाढीव तक्रार')
    .replace(/Constituency MLA/gi, 'मतदारसंघ आमदार')
    .replace(/Final Public \/ MLA Reminder/gi, 'अंतिम सार्वजनिक / आमदार स्मरणपत्र')
    .replace(/Department Portal Escalation/gi, 'अधिकृत विभाग पोर्टल वाढीव तक्रार')
    .replace(/\(Sample\)/gi, '(नमुना)');
}

/** Strongly-typed UI dictionary structure shared by English and Marathi locales. */
export interface TranslationDictionary {
  header: {
    brandEnglish: string;
    brandMarathi: string;
    subtitle: string;
    tabReport: string;
    tabTracker: string;
    viewTracker: string;
    reportNewIssue: string;
    languageSelectAria: string;
    mobileNavAria: string;
    primaryNavAria: string;
  };
  footer: {
    civicTagline: string;
    judgeDemoToggleLabel: string;
    judgeDemoToggleTitle: string;
    active: string;
    off: string;
    demoHelperNote: string;
  };
  reportView: {
    pageTitle: string;
    pageSubtitle: string;
    verifyingButton: string;
    verifyAndRouteButton: string;
    captureRequiredHint: string;
    locationRequiredHint: string;
    descriptionRequiredHint: string;
    waitGateRequiredHint: string;
    readyHint: string;
    spoofRejectedTitle: string;
    spoofRejectedSubtitle: string;
    spoofBlockedBadge: string;
    visualInspectionNoteLabel: string;
    spoofQueueReminder: string;
    retakeLiveCivicPhoto: string;
    needsReviewBadge: string;
    auditedByModelPrefix: string;
    fallbackBadgeSuffix: string;
    retakeClearPhoto: string;
    fallbackTitle: string;
    retryVerification: string;
    viewSavedInTracker: string;
    validationNeedPhoto: string;
    validationNeedLocation: string;
    validationNeedDescription: string;
    validationNeed24h: string;
    errorFallbackPrefix: string;
    gpsRefreshedBanner: string;
  };
  camera: {
    sectionTitle: string;
    demoSampleModeBadge: string;
    liveCaptureOnlyBadge: string;
    strictOnDemandTag: string;
    cameraActiveLive: string;
    captureLivePhoto: string;
    closeCamera: string;
    idleHeadline: string;
    idleBody: string;
    openLiveCamera: string;
    startingCamera: string;
    demoModeActiveTitle: string;
    demoModeActiveBody: string;
    uploadSamplePhoto: string;
    stampingPhoto: string;
    retakePhoto: string;
    downloadStampedPhoto: string;
    downloadWatermarkedPhoto: string;
    watermarkAlt: string;
    cameraPermissionDenied: string;
    cameraNotFound: string;
    cameraUnavailable: string;
    cameraUnsupported: string;
    captureFrameFailed: string;
    invalidImageFile: string;
    fileTooLarge: string;
    demoProcessError: string;
    liveVerifiedWatermarkHint: string;
    demoSampleWatermarkHint: string;
  };
  location: {
    sectionTitle: string;
    detectingGpsBadge: string;
    gpsLockedBadge: string;
    manualLocalityBadge: string;
    detectingHeadline: string;
    detectingSubtext: string;
    useManualNow: string;
    refreshGps: string;
    gpsInaccurateLink: string;
    fromWardCenter: string;
    gpsUnavailableTitle: string;
    gpsUnavailableBody: string;
    gpsDeniedError: string;
    gpsTimeoutError: string;
    gpsPositionUnavailable: string;
    gpsUnsupportedError: string;
    manualDropdownLabel: string;
    manualPlaceholder: string;
    retryLiveGps: string;
    detectedStreetPrefix: string;
    wardPrefix: string;
    coordsPrefix: string;
    authorityPrefix: string;
    photoStampedWithPrefix: string;
    reStampButton: string;
    selectedManuallyNote: string;
  };
  multilingualInput: {
    sectionTitle: string;
    voiceUnsupportedNote: string;
    speakInLabel: string;
    stopVoice: string;
    startVoice: string;
    listeningIndicator: string;
    placeholderFallback: string;
    charactersLabel: string;
    voiceTip: string;
    micDeniedError: string;
    micNoSpeechError: string;
    micGenericError: string;
    voiceLangNames: {
      'mr-IN': string;
      'hi-IN': string;
      'en-IN': string;
    };
  };
  waitGate: {
    checkboxLabel: string;
    emergencyHelperNote: string;
    patienceNoticeTitle: string;
    patienceNoticeText: string;
  };
  routingResult: {
    authenticityVerifiedBadge: string;
    savedToTrackerBadge: string;
    fallbackModelUsed: string;
    ticketIdLabel: string;
    issueCategoryLabel: string;
    authorityLabel: string;
    severityLabel: string;
    slaWindowLabel: string;
    currentActiveTierLabel: string;
    photoAuditNoteLabel: string;
    aiSummaryLabel: string;
    slaRoadmapHeading: string;
    slaRoadmapSubtitle: string;
    reportAnotherIssue: string;
    openInTracker: string;
    resolvedEarlyBanner: string;
  };
  bilingualDraft: {
    sectionTitle: string;
    sectionSubtitle: string;
    tabEnglish: string;
    tabMarathi: string;
    tabSideBySide: string;
    copyOfficialText: string;
    copiedToast: string;
    englishColumnTitle: string;
    marathiColumnTitle: string;
  };
  tierLadder: {
    activeTierBadge: string;
    lockedRoadmapHeading: string;
    lockedTierBadge: string;
    passedHistoryHeading: string;
    passedTierBadge: string;
    resolvedNotice: string;
    downloadWatermarkedPhoto: string;
    photoDownloadedToast: string;
    copyCategoryLabel: string;
    copiedCategoryToast: string;
    copyComplaintText: string;
    copiedComplaintToast: string;
    portalCategoryInstruction: string;
    openOfficialPortal: string;
    sendWhatsApp: string;
    callTollFree: string;
    sendOfficialEmail: string;
    msedclInstantHeading: string;
    msedclMissedCallBtn: string;
    msedclHelplineBtn: string;
    msedclSmsBtn: string;
    msedclLinemanLabel: string;
    msedclCallLinemanBtn: string;
    msedclAlternateHelplines: string;
    msedclSampleDisclaimer: string;
    wardOfficerLabel: string;
    nagarsevakLabel: string;
    wardOfficeLabel: string;
    emailWardOfficerBtn: string;
    whatsAppWardDeskBtn: string;
    mlaOfficeLabel: string;
    constituencyLabel: string;
    emailMlaOfficeBtn: string;
    whatsAppMlaDeskBtn: string;
    lockedUnlockHint: string;
    lockedTier1MsedclDesc: string;
    lockedTier1MunicipalDesc: string;
    lockedTier2Desc: string;
    lockedTier3Desc: string;
    passedTier0Summary: string;
    passedTier1Summary: string;
    passedTier2Summary: string;
    slaWindowPrefix: string;
    samplePlaceholderNote: string;
  };
  tierProgress: {
    statusPassed: string;
    statusActive: string;
    statusCheckInDue: string;
    statusLocked: string;
    statusResolved: string;
    startingTierNote: string;
  };
  earlyResolution: {
    markAsResolvedBtn: string;
    promptTitle: string;
    notePlaceholder: string;
    confirmResolvedBtn: string;
    cancelBtn: string;
  };
  deadlineCheckIn: {
    badge: string;
    title: string;
    descriptionPrefix: string;
    descriptionSuffix: string;
    tier3Title: string;
    tier3Description: string;
    yesMarkResolved: string;
    noEscalatePrefix: string;
    draftFinalReminderBtn: string;
    draftingNoticeBtn: string;
    retryNoticeBtn: string;
  };
  summaryStrip: {
    resolutionScoreTitle: string;
    resolvedCountLabel: string;
    activeOpenLabel: string;
    avgResolutionLabel: string;
    noResolutionsYet: string;
    tierBreakdownTitle: string;
    activeTicketsSuffix: string;
    wardHotspotTitle: string;
    hotspotExactBadge: string;
    hotspotActiveIssuesSuffix: string;
    hotspotMoreAreasPrefix: string;
    noHotspotHeadline: string;
    noHotspotBody: string;
  };
  trackerView: {
    pageTitle: string;
    pageSubtitle: string;
    reportNewIssueBtn: string;
    duplicateClusterBannerTitle: string;
    duplicateClusterBannerDesc: string;
    activeIssuesUnit: string;
    filterActive: string;
    filterResolved: string;
    filterAll: string;
    authorityAll: string;
    emptyTitle: string;
    emptyActiveDesc: string;
    emptyResolvedDesc: string;
    emptyFilteredDesc: string;
    emptyCta: string;
  };
  ticketCard: {
    seedSampleBadge: string;
    duplicateClusterBadge: string;
    statusActive: string;
    statusCheckInDue: string;
    statusResolved: string;
    recordedAtPrefix: string;
    slaDeadlineLabel: string;
    simulateDeadlineBtn: string;
    simulatedDoneNote: string;
    resolvedBannerTitle: string;
    resolvedOnPrefix: string;
    resolutionNotePrefix: string;
    downloadEvidenceBtn: string;
    showDetailsBtn: string;
    hideDetailsBtn: string;
    activeStepHeading: string;
    escalationHistoryHeading: string;
    citizenNoteLabel: string;
    previewDownloadCardBtn: string;
    finalReminderBadge: string;
  };
  escalationNotice: {
    headingPrefix: string;
    finalReminderTitle: string;
    generatedByPrefix: string;
    recipientLabel: string;
    subjectLabel: string;
    urgencyDirectiveLabel: string;
    tabEnglish: string;
    tabMarathi: string;
    copyNoticeBtn: string;
    copiedNoticeToast: string;
    sendEmailBtn: string;
    sendWhatsAppBtn: string;
    previewDownloadCardBtn: string;
    elapsedAtEscalationLabel: string;
  };
  escalationCardModal: {
    modalTitle: string;
    modalSubtitle: string;
    generatingPreview: string;
    renderFailed: string;
    downloadPngBtn: string;
    closeBtn: string;
    shareTip: string;
  };
}

/** Complete English and Pune/PCMC Marathi translation dictionaries. */
export const TRANSLATIONS: Record<UiLanguage, TranslationDictionary> = {
  en: {
    header: {
      brandEnglish: 'NagarSetu',
      brandMarathi: 'नगरसेतू',
      subtitle: 'Pune & PCMC Civic Assistant',
      tabReport: 'Report Issue',
      tabTracker: 'SLA Escalation Tracker',
      viewTracker: 'View Tracker',
      reportNewIssue: 'Report New Issue',
      languageSelectAria: 'Select application language',
      mobileNavAria: 'Mobile navigation tabs',
      primaryNavAria: 'Primary navigation tabs',
    },
    footer: {
      civicTagline: 'NagarSetu (नगरसेतू) · Civic Grievance & SLA Accountability for Pune PMC, PCMC & MSEDCL',
      judgeDemoToggleLabel: 'Judge Demo Mode (Sample Upload)',
      judgeDemoToggleTitle: 'Enable sample image upload for hackathon demonstrations without a rear camera',
      active: 'ON',
      off: 'OFF',
      demoHelperNote: 'Demo Mode enabled: Sample uploads are stamped DEMO SAMPLE in the watermark.',
    },
    reportView: {
      pageTitle: 'Report a Civic Issue',
      pageSubtitle:
        'Capture a live photo, confirm GPS or ward location, describe the issue in Marathi, Hindi, or English, and route it directly to the verified Pune PMC, PCMC, or MSEDCL desk.',
      verifyingButton: 'Verifying Photo & Routing Complaint...',
      verifyAndRouteButton: 'Verify & Route Complaint',
      captureRequiredHint: 'Capture a live evidence photo first.',
      locationRequiredHint: 'Waiting for GPS fix or select a locality manually.',
      descriptionRequiredHint: 'Add a short description (voice or text) of the issue.',
      waitGateRequiredHint: 'Check the 24-hour waiting confirmation box above to proceed.',
      readyHint: 'All checks complete — ready for AI verification & official routing.',
      spoofRejectedTitle: 'Submission Blocked by AI Authenticity Guard',
      spoofRejectedSubtitle:
        'To prevent fake complaints, NagarSetu only accepts real-world civic photos. No ticket was created.',
      spoofBlockedBadge: 'AI Authenticity & Spoof Guard · Submission Blocked',
      visualInspectionNoteLabel: 'Visual Inspection Note:',
      spoofQueueReminder:
        'To keep Pune (PMC), Pimpri-Chinchwad (PCMC), and MSEDCL queues clean, only genuine real-world civic or utility photos are routed.',
      retakeLiveCivicPhoto: 'Retake Live Civic Photo',
      needsReviewBadge: 'Needs Review · Low-Light / Blurry Real-World Photo',
      auditedByModelPrefix: 'Audited by',
      fallbackBadgeSuffix: '(503 fallback)',
      retakeClearPhoto: 'Retake Genuine Photo',
      fallbackTitle: 'Verification Service Temporarily Unavailable',
      retryVerification: 'Retry Verification',
      viewSavedInTracker: 'View Saved Entry in Tracker',
      validationNeedPhoto: 'Please capture a live photo of the civic issue before submitting.',
      validationNeedLocation: 'Please wait for GPS location lock or choose your locality manually.',
      validationNeedDescription: 'Please describe the civic issue (at least 5 characters) using voice or text.',
      validationNeed24h:
        'Please confirm you have waited at least 24 hours (or checked for an emergency hazard).',
      errorFallbackPrefix: 'Your draft was saved safely in the tracker for retry.',
      gpsRefreshedBanner: 'Live GPS updated and photo watermark refreshed.',
    },
    camera: {
      sectionTitle: '1. Live Camera Evidence Capture',
      demoSampleModeBadge: 'Judge Demo Mode · Sample Upload',
      liveCaptureOnlyBadge: 'Anti-Fake Live Capture Only',
      strictOnDemandTag: 'Camera stays off until you tap Open Live Camera',
      cameraActiveLive: 'LIVE VIEWFINDER',
      captureLivePhoto: 'Capture Live Photo',
      closeCamera: 'Close Camera',
      idleHeadline: 'Camera is Off (On-Demand Privacy Mode)',
      idleBody:
        'Standard gallery uploads are disabled to block AI-generated or recycled images. Open the live camera to capture and GPS-stamp the issue on site.',
      openLiveCamera: 'Open Live Camera',
      startingCamera: 'Opening Camera...',
      demoModeActiveTitle: 'Judge Demo Mode Active',
      demoModeActiveBody:
        'Upload a test civic image for live judging. It will be watermarked with DEMO SAMPLE, timestamp, and location.',
      uploadSamplePhoto: 'Upload Demo Sample Photo',
      stampingPhoto: 'Stamping GPS & Timestamp Watermark...',
      retakePhoto: 'Retake Photo',
      downloadStampedPhoto: 'Download Stamped Photo',
      downloadWatermarkedPhoto: 'Download Watermarked Photo',
      watermarkAlt: 'Watermarked civic issue evidence photo',
      cameraPermissionDenied:
        'Camera permission was denied. Please allow camera access in browser settings or enable Judge Demo Mode in the footer.',
      cameraNotFound:
        'No camera device was detected on this device. You can enable Judge Demo Mode in the footer for desktop testing.',
      cameraUnavailable:
        'Unable to access the camera stream right now. Close other apps using the camera and try again.',
      cameraUnsupported:
        'Your browser does not support live camera capture (getUserMedia). Try Chrome/Safari or enable Judge Demo Mode in the footer.',
      captureFrameFailed: 'Could not read the camera frame yet. Wait a second and tap Capture Live Photo again.',
      invalidImageFile: 'Please select a valid image file (JPG, PNG, or WebP).',
      fileTooLarge: 'Image file is too large (max 15 MB). Please choose a smaller photo.',
      demoProcessError: 'Could not process the selected sample image. Please try another photo.',
      liveVerifiedWatermarkHint: 'Burned-in LIVE VERIFIED stamp with timestamp & location.',
      demoSampleWatermarkHint: 'Burned-in DEMO SAMPLE stamp for judging transparency.',
    },
    location: {
      sectionTitle: '2. Location & GPS Watermark Tag',
      detectingGpsBadge: 'DETECTING GPS...',
      gpsLockedBadge: 'GPS LOCKED',
      manualLocalityBadge: 'MANUAL LOCALITY',
      detectingHeadline: 'Detecting location from GPS...',
      detectingSubtext:
        'Fetching live coordinates to automatically map your nearest Pune PMC or PCMC ward office.',
      useManualNow: 'Select locality manually instead',
      refreshGps: 'Refresh GPS',
      gpsInaccurateLink: 'GPS inaccurate? Select manually',
      fromWardCenter: 'from ward center',
      gpsUnavailableTitle: 'Live GPS unavailable — select your locality manually',
      gpsUnavailableBody:
        'Choose your Pune or Pimpri-Chinchwad area below so we route to the exact PMC/PCMC ward office and stamp your photo accurately.',
      gpsDeniedError: 'Location permission was blocked by the browser.',
      gpsTimeoutError: 'GPS signal timed out after 10 seconds.',
      gpsPositionUnavailable: 'Device GPS position is currently unavailable.',
      gpsUnsupportedError: 'Geolocation is not supported in this browser.',
      manualDropdownLabel: 'Select Pune / PCMC Locality',
      manualPlaceholder: 'Choose a locality...',
      retryLiveGps: 'Retry Live GPS',
      detectedStreetPrefix: 'Detected area:',
      wardPrefix: 'Ward:',
      coordsPrefix: 'Coordinates:',
      authorityPrefix: 'Municipal Body:',
      photoStampedWithPrefix: 'Captured photo currently stamped with',
      reStampButton: 'Update Photo Stamp',
      selectedManuallyNote: 'Manual locality selected (GPS coordinates not attached).',
    },
    multilingualInput: {
      sectionTitle: '3. Describe the Issue (Marathi / Hindi / English)',
      voiceUnsupportedNote: 'Browser voice dictation is unavailable here — you can type freely in Marathi, Hindi, or English.',
      speakInLabel: 'Voice input:',
      stopVoice: 'Stop Listening',
      startVoice: 'Speak Issue',
      listeningIndicator: 'Listening... speak clearly in',
      placeholderFallback: 'Describe the civic issue, nearest landmark, and how long it has been unresolved...',
      charactersLabel: 'characters',
      voiceTip: 'Voice language auto-syncs with your UI language; switch to Hindi anytime if needed.',
      micDeniedError: 'Microphone permission was denied. Please allow mic access or type your complaint.',
      micNoSpeechError: 'No speech detected. Tap Speak Issue and try again.',
      micGenericError: 'Voice dictation encountered an error. You can continue typing below.',
      voiceLangNames: {
        'mr-IN': 'मराठी',
        'hi-IN': 'हिन्दी',
        'en-IN': 'English',
      },
    },
    waitGate: {
      checkboxLabel:
        'I confirm I have waited at least 24 hours for routine resolution before raising this complaint.',
      emergencyHelperNote:
        '(For live electrical hazards or burst water mains, you may check this immediately to contact Tier 0 emergency support.)',
      patienceNoticeTitle: 'Routine Resolution Patience Notice',
      patienceNoticeText:
        'Please have patience and wait 24 hours for routine municipal/utility service to resolve this automatically. Once 24 hours have passed, check the box above to verify and escalate your complaint.',
    },
    routingResult: {
      authenticityVerifiedBadge: 'Gemini Authenticity Verified',
      savedToTrackerBadge: 'Auto-Saved to SLA Tracker',
      fallbackModelUsed: 'Verified via Resilient Fallback Model',
      ticketIdLabel: 'Ticket ID',
      issueCategoryLabel: 'Issue Category',
      authorityLabel: 'Responsible Authority',
      severityLabel: 'Urgency / Severity',
      slaWindowLabel: 'Active SLA Window',
      currentActiveTierLabel: 'Current Active Tier',
      photoAuditNoteLabel: 'Photo Evidence Note',
      aiSummaryLabel: 'Civic Assessment',
      slaRoadmapHeading: 'Problem-Adaptive 4-Tier SLA Roadmap',
      slaRoadmapSubtitle: 'Only your current active tier is unlocked. Future tiers unlock strictly if unresolved after SLA check-in.',
      reportAnotherIssue: 'Report Another Issue',
      openInTracker: 'Open in SLA Tracker',
      resolvedEarlyBanner: 'Marked Resolved — Escalation Stopped',
    },
    bilingualDraft: {
      sectionTitle: 'Official Bilingual Complaint Copy',
      sectionSubtitle: 'Ready to paste into PMC Care, PCMC Smart Sarathi, MSEDCL Portal, WhatsApp, or Email.',
      tabEnglish: 'English',
      tabMarathi: 'मराठी',
      tabSideBySide: 'Side-by-Side',
      copyOfficialText: 'Copy Official Text',
      copiedToast: 'Copied!',
      englishColumnTitle: 'Formal English Draft',
      marathiColumnTitle: 'औपचारिक मराठी मसुदा',
    },
    tierLadder: {
      activeTierBadge: 'ACTIVE TIER · TAKE ACTION NOW',
      lockedRoadmapHeading: 'Upcoming Escalation Roadmap (Locked Until SLA Check-In)',
      lockedTierBadge: 'LOCKED',
      passedHistoryHeading: 'Completed / Passed Tiers',
      passedTierBadge: 'PASSED',
      resolvedNotice: 'This grievance is marked Resolved. All escalation channels are closed.',
      downloadWatermarkedPhoto: 'Download Watermarked Photo',
      photoDownloadedToast: 'Photo Downloaded!',
      copyCategoryLabel: 'Copy Portal Category',
      copiedCategoryToast: 'Category Copied!',
      copyComplaintText: 'Copy Official Text',
      copiedComplaintToast: 'Copied!',
      portalCategoryInstruction: 'Select this exact category on the portal:',
      openOfficialPortal: 'Open Official Portal',
      sendWhatsApp: 'Send on WhatsApp',
      callTollFree: 'Call Toll-Free',
      sendOfficialEmail: 'Send Official Email',
      msedclInstantHeading: 'Instant MSEDCL Power Outage Registration',
      msedclMissedCallBtn: 'Missed Call',
      msedclHelplineBtn: '24x7 Helpline',
      msedclSmsBtn: 'Send Instant SMS',
      msedclLinemanLabel: 'Local Sub-Station / Lineman',
      msedclCallLinemanBtn: 'Call Lineman',
      msedclAlternateHelplines: 'Alternate 24x7 numbers:',
      msedclSampleDisclaimer: 'Local lineman number shown is a demo placeholder; official MSEDCL 1912 / 022-5089-7100 / 9930399303 channels are live.',
      wardOfficerLabel: 'Ward Officer',
      nagarsevakLabel: 'Local Nagarsevak',
      wardOfficeLabel: 'Ward Office',
      emailWardOfficerBtn: 'Email Ward Officer',
      whatsAppWardDeskBtn: 'WhatsApp Ward Desk',
      mlaOfficeLabel: 'Constituency MLA Office',
      constituencyLabel: 'Constituency',
      emailMlaOfficeBtn: 'Email MLA Office',
      whatsAppMlaDeskBtn: 'WhatsApp MLA Desk',
      lockedUnlockHint: 'Unlocks only if the issue remains unresolved after the active SLA check-in.',
      lockedTier1MsedclDesc: 'Mahavitaran WSS Official Portal & Sub-Division Fault Desk',
      lockedTier1MunicipalDesc: 'Official PMC / PCMC Portal, WhatsApp & Department Desk',
      lockedTier2Desc: 'Ward Officer & Local Nagarsevak Administrative Escalation',
      lockedTier3Desc: 'Local MLA Constituency Escalation & Public Dossier',
      passedTier0Summary: 'Initial field / instant outage channel attempted.',
      passedTier1Summary: 'Official department portal & WhatsApp complaint logged.',
      passedTier2Summary: 'Ward Officer & Local Nagarsevak escalation initiated.',
      slaWindowPrefix: 'SLA Window:',
      samplePlaceholderNote: 'Demo directory contact placeholder for Pune/PCMC ward accountability.',
    },
    tierProgress: {
      statusPassed: 'Passed',
      statusActive: 'Active',
      statusCheckInDue: 'Check-In Due',
      statusLocked: 'Locked',
      statusResolved: 'Resolved',
      startingTierNote: 'Municipal issues start directly at Tier 1 official portal.',
    },
    earlyResolution: {
      markAsResolvedBtn: 'Mark as Resolved',
      promptTitle: 'Confirm Issue Resolution',
      notePlaceholder: 'Optional note (e.g., "Garbage truck cleared the spot today morning")...',
      confirmResolvedBtn: 'Confirm Resolved',
      cancelBtn: 'Cancel',
    },
    deadlineCheckIn: {
      badge: 'SLA DEADLINE REACHED · CITIZEN CHECK-IN',
      title: 'Has this civic issue been resolved?',
      descriptionPrefix: 'The SLA window for',
      descriptionSuffix:
        'has elapsed. Confirm resolution to close this ticket, or escalate to the next locked tier.',
      tier3Title: 'Still unresolved at Tier 3 (MLA Level)?',
      tier3Description:
        'The Tier 3 MLA SLA window has elapsed. Mark resolved if fixed, or generate a final formal public / MLA reminder dossier.',
      yesMarkResolved: 'Yes, Mark Resolved',
      noEscalatePrefix: 'No, Escalate to',
      draftFinalReminderBtn: 'Still Unresolved — Draft Public / MLA Reminder',
      draftingNoticeBtn: 'Drafting Formal Escalation Notice...',
      retryNoticeBtn: 'Retry Drafting Escalation Notice',
    },
    summaryStrip: {
      resolutionScoreTitle: 'Resolution Score',
      resolvedCountLabel: 'Resolved',
      activeOpenLabel: 'Active Open',
      avgResolutionLabel: 'Avg. resolution time:',
      noResolutionsYet: 'Resolve a ticket to compute avg. time',
      tierBreakdownTitle: 'Active Tier Breakdown',
      activeTicketsSuffix: 'active',
      wardHotspotTitle: 'Ward Hotspot Alert',
      hotspotExactBadge: 'Clustered Ward Issue — Ready for Tier 3 MLA Dossier',
      hotspotActiveIssuesSuffix: 'active issues',
      hotspotMoreAreasPrefix: 'Also clustered:',
      noHotspotHeadline: 'No clustered ward hotspots right now',
      noHotspotBody: 'Hotspot alerts trigger automatically when 2+ unresolved tickets share a ward.',
    },
    trackerView: {
      pageTitle: 'SLA Escalation Tracker',
      pageSubtitle:
        'Track active Pune PMC, PCMC, and MSEDCL complaints with live SLA countdowns, citizen-verified tier unlocks, and shareable escalation notices.',
      reportNewIssueBtn: 'Report New Issue',
      duplicateClusterBannerTitle: 'Detect Duplicate Cluster',
      duplicateClusterBannerDesc:
        'Multiple active complaints detected in the same locality — stronger collective evidence for Ward & MLA escalation:',
      activeIssuesUnit: 'active tickets',
      filterActive: 'Active',
      filterResolved: 'Resolved',
      filterAll: 'All',
      authorityAll: 'All Authorities',
      emptyTitle: 'No matching complaints found',
      emptyActiveDesc: 'All tracked civic issues are resolved or none have been filed yet.',
      emptyResolvedDesc: 'No tickets have been marked resolved yet.',
      emptyFilteredDesc: 'Try switching the authority or status filter above.',
      emptyCta: 'Report a Civic Issue',
    },
    ticketCard: {
      seedSampleBadge: 'Sample Ticket',
      duplicateClusterBadge: 'Detect Duplicate Cluster',
      statusActive: 'Active SLA',
      statusCheckInDue: 'Check-In Due',
      statusResolved: 'Resolved',
      recordedAtPrefix: 'Filed',
      slaDeadlineLabel: 'Active SLA Timer',
      simulateDeadlineBtn: 'Simulate SLA Deadline Reached',
      simulatedDoneNote: 'Deadline check-in active below',
      resolvedBannerTitle: 'Issue Resolved & Closed',
      resolvedOnPrefix: 'Resolved on',
      resolutionNotePrefix: 'Citizen Note:',
      downloadEvidenceBtn: 'Download Photo',
      showDetailsBtn: 'Expand Actions & Escalation',
      hideDetailsBtn: 'Collapse Details',
      activeStepHeading: 'Active Tier Action Card',
      escalationHistoryHeading: 'Generated Escalation Notices',
      citizenNoteLabel: 'Citizen Description',
      previewDownloadCardBtn: 'Preview & Download Escalation Card',
      finalReminderBadge: 'Final Public / MLA Reminder',
    },
    escalationNotice: {
      headingPrefix: 'Escalation Notice',
      finalReminderTitle: 'Final Public / MLA Reminder Notice',
      generatedByPrefix: 'Drafted via',
      recipientLabel: 'Addressed To',
      subjectLabel: 'Subject',
      urgencyDirectiveLabel: 'Urgency Directive',
      tabEnglish: 'English',
      tabMarathi: 'मराठी',
      copyNoticeBtn: 'Copy Official Text',
      copiedNoticeToast: 'Copied!',
      sendEmailBtn: 'Send Escalation Email',
      sendWhatsAppBtn: 'Send via WhatsApp',
      previewDownloadCardBtn: 'Preview & Download Escalation Card',
      elapsedAtEscalationLabel: 'Unresolved Duration:',
    },
    escalationCardModal: {
      modalTitle: 'Shareable Civic Escalation Card (PNG)',
      modalSubtitle: 'High-resolution 1080×1350 visual dossier ready for X/Twitter, WhatsApp groups, and civic portals.',
      generatingPreview: 'Rendering high-resolution escalation card...',
      renderFailed: 'Unable to render the escalation card image. Please close and try again.',
      downloadPngBtn: 'Download PNG',
      closeBtn: 'Close',
      shareTip: 'Includes stamped photo evidence, SLA breach details, and official @PCMCIndia / @PMCPune / @MSEDCL tags.',
    },
  },

  mr: {
    header: {
      brandEnglish: 'नगरसेतू',
      brandMarathi: 'NagarSetu',
      subtitle: 'पुणे व पिंपरी-चिंचवड नागरी तक्रार सहाय्यक',
      tabReport: 'तक्रार नोंदवा',
      tabTracker: 'SLA ट्रॅकर',
      viewTracker: 'ट्रॅकर पहा',
      reportNewIssue: 'नवीन तक्रार नोंदवा',
      languageSelectAria: 'अ‍ॅपची भाषा निवडा',
      mobileNavAria: 'मोबाईल नेव्हिगेशन टॅब',
      primaryNavAria: 'मुख्य नेव्हिगेशन टॅब',
    },
    footer: {
      civicTagline: 'नगरसेतू (NagarSetu) · पुणे मनपा (PMC), पिंपरी-चिंचवड (PCMC) आणि महावितरण नागरी तक्रार व SLA ट्रॅकिंग',
      judgeDemoToggleLabel: 'जज डेमो मोड (नमुना फोटो अपलोड)',
      judgeDemoToggleTitle: 'कॅमेऱ्याशिवाय डेमो तपासणीसाठी नमुना फोटो अपलोड सुरू करा',
      active: 'सुरू',
      off: 'बंद',
      demoHelperNote: 'डेमो मोड सुरू आहे: अपलोड केलेल्या फोटोवर DEMO SAMPLE वॉटरमार्क छापला जाईल.',
    },
    reportView: {
      pageTitle: 'नागरी तक्रार नोंदवा',
      pageSubtitle:
        'जागेवरून थेट फोटो काढा, GPS किंवा प्रभाग निश्चित करा, मराठी/हिंदी/इंग्रजीत तक्रार सांगा आणि थेट पुणे मनपा, PCMC किंवा महावितरणच्या अधिकृत विभागाकडे पाठवा.',
      verifyingButton: 'फोटो तपासणी व विभाग निश्चिती सुरू आहे...',
      verifyAndRouteButton: 'तक्रार तपासा आणि योग्य विभागाकडे पाठवा',
      captureRequiredHint: 'कृपया आधी थेट कॅमेऱ्यातून पुराव्याचा फोटो काढा.',
      locationRequiredHint: 'GPS लोकेशनची प्रतीक्षा सुरू आहे किंवा परिसर मॅन्युअली निवडा.',
      descriptionRequiredHint: 'समस्येचे थोडक्यात वर्णन (बोलून किंवा टाइप करून) लिहा.',
      waitGateRequiredHint: 'पुढे जाण्यासाठी वरील २४ तास प्रतीक्षेची खात्री टिक करा.',
      readyHint: 'सर्व माहिती पूर्ण आहे — AI तपासणी व अधिकृत नोंदणीसाठी तयार.',
      spoofRejectedTitle: 'AI सत्यता तपासणीमध्ये फोटो नाकारला गेला',
      spoofRejectedSubtitle:
        'बनावट तक्रारी टाळण्यासाठी नगरसेतू फक्त प्रत्यक्ष नागरी समस्येचे खरे फोटो स्वीकारते. कोणतीही तक्रार नोंदवली गेली नाही.',
      spoofBlockedBadge: 'AI सत्यता व बनावट प्रतिबंध · तक्रार थांबवली',
      visualInspectionNoteLabel: 'दृश्य तपासणी नोंद:',
      spoofQueueReminder:
        'पुणे मनपा (PMC), पिंपरी-चिंचवड (PCMC) आणि महावितरणच्या तक्रार रांगा स्वच्छ व अचूक ठेवण्यासाठी फक्त प्रत्यक्ष नागरी किंवा वीज समस्येचे खरे फोटोच पुढे पाठवले जातात.',
      retakeLiveCivicPhoto: 'पुन्हा थेट नागरी फोटो काढा',
      needsReviewBadge: 'पुनरावलोकन आवश्यक · कमी प्रकाश / धूसर प्रत्यक्ष फोटो',
      auditedByModelPrefix: 'तपासणी मॉडेल:',
      fallbackBadgeSuffix: '(५०३ बॅकअप)',
      retakeClearPhoto: 'पुन्हा खरा फोटो काढा',
      fallbackTitle: 'तपासणी सेवा तात्पुरती उपलब्ध नाही',
      retryVerification: 'पुन्हा प्रयत्न करा',
      viewSavedInTracker: 'जतन केलेली नोंद ट्रॅकरमध्ये पहा',
      validationNeedPhoto: 'कृपया तक्रार पाठवण्यापूर्वी समस्येचा थेट फोटो काढा.',
      validationNeedLocation: 'कृपया GPS लोकेशन मिळेपर्यंत थांबा किंवा परिसर मॅन्युअली निवडा.',
      validationNeedDescription: 'कृपया समस्येचे किमान ५ अक्षरांचे वर्णन बोलून किंवा टाइप करून द्या.',
      validationNeed24h:
        'कृपया २४ तास प्रतीक्षा केल्याची (किंवा तात्काळ धोक्याची) खात्री टिक करा.',
      errorFallbackPrefix: 'तुमची तक्रार सुरक्षितपणे ट्रॅकरमध्ये जतन केली आहे — नंतर पुन्हा प्रयत्न करता येईल.',
      gpsRefreshedBanner: 'थेट GPS अपडेट झाले आणि फोटोचा वॉटरमार्क अद्ययावत केला आहे.',
    },
    camera: {
      sectionTitle: '१. थेट कॅमेरा पुरावा फोटो',
      demoSampleModeBadge: 'जज डेमो मोड · नमुना अपलोड',
      liveCaptureOnlyBadge: 'फक्त थेट कॅमेरा फोटो (बनावट प्रतिबंध)',
      strictOnDemandTag: 'तुम्ही क्लिक केल्याशिवाय कॅमेरा सुरू होणार नाही',
      cameraActiveLive: 'थेट कॅमेरा सुरू',
      captureLivePhoto: 'थेट फोटो काढा',
      closeCamera: 'कॅमेरा बंद करा',
      idleHeadline: 'कॅमेरा सध्या बंद आहे (गोपनीयता मोड)',
      idleBody:
        'बनावट किंवा AI-निर्मित फोटो रोखण्यासाठी गॅलरी अपलोड बंद ठेवले आहे. जागेवरून GPS आणि वेळेच्या शिक्क्यासह थेट फोटो काढण्यासाठी कॅमेरा सुरू करा.',
      openLiveCamera: 'थेट कॅमेरा सुरू करा',
      startingCamera: 'कॅमेरा सुरू होत आहे...',
      demoModeActiveTitle: 'जज डेमो मोड सुरू आहे',
      demoModeActiveBody:
        'डेमो तपासणीसाठी चाचणी फोटो अपलोड करा. त्यावर DEMO SAMPLE, वेळ आणि परिसराचा वॉटरमार्क आपोआप छापला जाईल.',
      uploadSamplePhoto: 'नमुना फोटो अपलोड करा',
      stampingPhoto: 'फोटोवर GPS व वेळेचा शिक्का छापत आहे...',
      retakePhoto: 'पुन्हा फोटो घ्या',
      downloadStampedPhoto: 'शिक्का असलेला फोटो डाउनलोड करा',
      downloadWatermarkedPhoto: 'वॉटरमार्क फोटो डाउनलोड करा',
      watermarkAlt: 'GPS व वेळेचा शिक्का असलेला नागरी समस्येचा फोटो',
      cameraPermissionDenied:
        'कॅमेरा परवानगी नाकारली गेली. ब्राउझर सेटिंगमध्ये कॅमेरा परवानगी द्या किंवा तळाशी जज डेमो मोड सुरू करा.',
      cameraNotFound:
        'या डिव्हाइसवर कॅमेरा आढळला नाही. डेस्कटॉप चाचणीसाठी तळाशी जज डेमो मोड सुरू करू शकता.',
      cameraUnavailable:
        'सध्या कॅमेरा सुरू करता येत नाही. कॅमेरा वापरणारे इतर अ‍ॅप्स बंद करून पुन्हा प्रयत्न करा.',
      cameraUnsupported:
        'हा ब्राउझर थेट कॅमेरा कॅप्चरला सपोर्ट करत नाही. Chrome/Safari वापरा किंवा तळाशी जज डेमो मोड सुरू करा.',
      captureFrameFailed: 'कॅमेरा फ्रेम तयार झाली नाही. एक सेकंद थांबून पुन्हा थेट फोटो काढा वर क्लिक करा.',
      invalidImageFile: 'कृपया वैध फोटो फाइल निवडा (JPG, PNG किंवा WebP).',
      fileTooLarge: 'फोटो फाइल खूप मोठी आहे (कमाल १५ MB). कृपया लहान फोटो निवडा.',
      demoProcessError: 'निवडलेला नमुना फोटो प्रक्रिया करता आला नाही. कृपया दुसरा फोटो निवडा.',
      liveVerifiedWatermarkHint: 'थेट प्रमाणित (LIVE VERIFIED) शिक्का, वेळ आणि लोकेशनसह जतन.',
      demoSampleWatermarkHint: 'पारदर्शकतेसाठी DEMO SAMPLE शिक्का फोटोवर छापला आहे.',
    },
    location: {
      sectionTitle: '२. परिसर आणि GPS लोकेशन टॅग',
      detectingGpsBadge: 'GPS शोध सुरू...',
      gpsLockedBadge: 'GPS लॉक झाले',
      manualLocalityBadge: 'मॅन्युअल परिसर',
      detectingHeadline: 'GPS वरून तुमचे लोकेशन शोधत आहे...',
      detectingSubtext:
        'तुमच्या जवळचे पुणे मनपा (PMC) किंवा पिंपरी-चिंचवड (PCMC) प्रभाग कार्यालय आपोआप निवडले जात आहे.',
      useManualNow: 'ऐवजी परिसर मॅन्युअली निवडा',
      refreshGps: 'GPS रिफ्रेश करा',
      gpsInaccurateLink: 'GPS अचूक नाही? परिसर मॅन्युअली निवडा',
      fromWardCenter: 'प्रभाग केंद्रापासून अंतर',
      gpsUnavailableTitle: 'थेट GPS उपलब्ध नाही — कृपया परिसर निवडा',
      gpsUnavailableBody:
        'अचूक पुणे मनपा / PCMC प्रभाग कार्यालयाकडे तक्रार पाठवण्यासाठी आणि फोटोवर शिक्का मारण्यासाठी खालील यादीतून तुमचा परिसर निवडा.',
      gpsDeniedError: 'ब्राउझरमध्ये लोकेशन परवानगी बंद आहे.',
      gpsTimeoutError: '१० सेकंदांनंतर GPS सिग्नल मिळाला नाही.',
      gpsPositionUnavailable: 'सध्या डिव्हाइसचे GPS लोकेशन उपलब्ध नाही.',
      gpsUnsupportedError: 'या ब्राउझरमध्ये GPS लोकेशन सुविधा उपलब्ध नाही.',
      manualDropdownLabel: 'पुणे / PCMC परिसर निवडा',
      manualPlaceholder: 'परिसर निवडा...',
      retryLiveGps: 'पुन्हा थेट GPS तपासा',
      detectedStreetPrefix: 'ओळखलेला परिसर:',
      wardPrefix: 'प्रभाग:',
      coordsPrefix: 'अक्षांश-रेखांश:',
      authorityPrefix: 'महापालिका:',
      photoStampedWithPrefix: 'सध्या फोटोवर नोंदवलेला परिसर:',
      reStampButton: 'फोटो शिक्का अपडेट करा',
      selectedManuallyNote: 'परिसर मॅन्युअली निवडला आहे (थेट GPS निर्देशांक जोडलेले नाहीत).',
    },
    multilingualInput: {
      sectionTitle: '३. समस्येचे वर्णन (मराठी / हिन्दी / English)',
      voiceUnsupportedNote: 'या ब्राउझरमध्ये व्हॉइस टायपिंग उपलब्ध नाही — तुम्ही मराठी, हिंदी किंवा इंग्रजीत थेट टाइप करू शकता.',
      speakInLabel: 'बोलण्याची भाषा:',
      stopVoice: 'ऐकणे थांबवा',
      startVoice: 'बोलून नोंदवा',
      listeningIndicator: 'ऐकत आहे... स्पष्टपणे बोला:',
      placeholderFallback: 'समस्येचे वर्णन, जवळची खूण (Landmark) आणि किती दिवसांपासून समस्या आहे ते लिहा...',
      charactersLabel: 'अक्षरे',
      voiceTip: 'बोलण्याची भाषा अ‍ॅपच्या भाषेनुसार आपोआप सेट होते; हवे असल्यास हिंदी किंवा इंग्रजी निवडू शकता.',
      micDeniedError: 'मायक्रोफोन परवानगी नाकारली गेली. कृपया परवानगी द्या किंवा खाली टाइप करा.',
      micNoSpeechError: 'आवाज ऐकू आला नाही. बोलून नोंदवा वर क्लिक करून पुन्हा प्रयत्न करा.',
      micGenericError: 'व्हॉइस टायपिंगमध्ये अडचण आली. तुम्ही खाली टाइप करू शकता.',
      voiceLangNames: {
        'mr-IN': 'मराठी',
        'hi-IN': 'हिन्दी',
        'en-IN': 'English',
      },
    },
    waitGate: {
      checkboxLabel:
        'मी खात्री देतो/देते की ही तक्रार नोंदवण्यापूर्वी नियमित निवारणासाठी मी किमान २४ तास प्रतीक्षा केली आहे.',
      emergencyHelperNote:
        '(जीवितहानीचा धोका असलेल्या उघड्या विद्युत तारा किंवा फुटलेल्या मुख्य जलवाहिनीसाठी तुम्ही लगेच टिक करून टप्पा ० तात्काळ मदत संपर्क करू शकता.)',
      patienceNoticeTitle: 'नियमित निवारणासाठी २४ तास प्रतीक्षा सूचना',
      patienceNoticeText:
        'कृपया थोडा संयम बाळगा आणि नियमित महापालिका/वीज सेवेकडून समस्येचे निवारण होण्यासाठी २४ तास प्रतीक्षा करा. २४ तास पूर्ण झाल्यानंतर वरील चौकटीत टिक करून तक्रार तपासा आणि पुढील टप्प्यावर पाठवा.',
    },
    routingResult: {
      authenticityVerifiedBadge: 'Gemini सत्यता प्रमाणित',
      savedToTrackerBadge: 'SLA ट्रॅकरमध्ये जतन केले',
      fallbackModelUsed: 'बॅकअप AI मॉडेलद्वारे प्रमाणित',
      ticketIdLabel: 'तक्रार क्रमांक',
      issueCategoryLabel: 'समस्येचा प्रकार',
      authorityLabel: 'जबाबदार प्राधिकरण',
      severityLabel: 'तातडीची पातळी',
      slaWindowLabel: 'सध्याची SLA मुदत',
      currentActiveTierLabel: 'सध्या सुरू असलेला टप्पा',
      photoAuditNoteLabel: 'फोटो पुरावा निरीक्षण',
      aiSummaryLabel: 'नागरी समस्या आढावा',
      slaRoadmapHeading: 'समस्येनुसार ४-टप्प्यांची SLA नियमावली',
      slaRoadmapSubtitle:
        'सध्या फक्त सुरू असलेला टप्पा खुला आहे. मुदतीनंतर समस्या न सुटल्यासच पुढील टप्पे खुले होतील.',
      reportAnotherIssue: 'आणखी एक तक्रार नोंदवा',
      openInTracker: 'SLA ट्रॅकरमध्ये पहा',
      resolvedEarlyBanner: 'समस्या सुटल्याची नोंद झाली — पुढील वाढीव कार्यवाही थांबवली आहे',
    },
    bilingualDraft: {
      sectionTitle: 'अधिकृत द्विभाषिक तक्रार मसुदा',
      sectionSubtitle: 'PMC Care, PCMC Smart Sarathi, महावितरण पोर्टल, WhatsApp किंवा ईमेलवर थेट पेस्ट करण्यासाठी तयार.',
      tabEnglish: 'English',
      tabMarathi: 'मराठी',
      tabSideBySide: 'दोन्ही एकत्र',
      copyOfficialText: 'अधिकृत मजकूर कॉपी करा',
      copiedToast: 'कॉपी झाले!',
      englishColumnTitle: 'इंग्रजी अधिकृत मसुदा (English)',
      marathiColumnTitle: 'औपचारिक मराठी मसुदा',
    },
    tierLadder: {
      activeTierBadge: 'सुरू असलेला टप्पा · आता कार्यवाही करा',
      lockedRoadmapHeading: 'पुढील टप्प्यांची नियमावली (SLA तपासणीनंतर खुले होतील)',
      lockedTierBadge: 'बंद (लॉक)',
      passedHistoryHeading: 'मागील पूर्ण झालेले टप्पे',
      passedTierBadge: 'पूर्ण झाले',
      resolvedNotice: 'ही तक्रार सुटल्याची नोंद झाली आहे. सर्व पुढील कार्यवाही बंद केली आहे.',
      downloadWatermarkedPhoto: 'वॉटरमार्क फोटो डाउनलोड करा',
      photoDownloadedToast: 'फोटो डाउनलोड झाला!',
      copyCategoryLabel: 'पोर्टल श्रेणी कॉपी करा',
      copiedCategoryToast: 'श्रेणी कॉपी झाली!',
      copyComplaintText: 'अधिकृत मजकूर कॉपी करा',
      copiedComplaintToast: 'कॉपी झाले!',
      portalCategoryInstruction: 'पोर्टलवर नेमकी ही श्रेणी निवडा:',
      openOfficialPortal: 'अधिकृत पोर्टल उघडा',
      sendWhatsApp: 'WhatsApp वर पाठवा',
      callTollFree: 'टोल-फ्री कॉल करा',
      sendOfficialEmail: 'अधिकृत ईमेल पाठवा',
      msedclInstantHeading: 'महावितरण तात्काळ वीज तक्रार नोंदणी',
      msedclMissedCallBtn: 'मिस्ड कॉल द्या',
      msedclHelplineBtn: '२४×७ हेल्पलाइन',
      msedclSmsBtn: 'तात्काळ SMS पाठवा',
      msedclLinemanLabel: 'स्थानिक सब-स्टेशन / लाइनमन',
      msedclCallLinemanBtn: 'लाइनमनला कॉल करा',
      msedclAlternateHelplines: 'पर्यायी २४×७ क्रमांक:',
      msedclSampleDisclaimer:
        'स्थानिक लाइनमन क्रमांक डेमो नमुना आहे; अधिकृत महावितरण १९१२ / ०२२-५०८९-७१०० / ९९३०३९९३०३ सेवा थेट सुरू आहेत.',
      wardOfficerLabel: 'प्रभाग अधिकारी',
      nagarsevakLabel: 'स्थानिक नगरसेवक',
      wardOfficeLabel: 'प्रभाग कार्यालय',
      emailWardOfficerBtn: 'प्रभाग अधिकाऱ्यांना ईमेल करा',
      whatsAppWardDeskBtn: 'प्रभाग कार्यालयाला WhatsApp करा',
      mlaOfficeLabel: 'स्थानिक आमदार कार्यालय',
      constituencyLabel: 'मतदारसंघ',
      emailMlaOfficeBtn: 'आमदार कार्यालयाला ईमेल करा',
      whatsAppMlaDeskBtn: 'आमदार कार्यालयाला WhatsApp करा',
      lockedUnlockHint: 'सध्याच्या टप्प्याची SLA मुदत संपून समस्या न सुटल्यासच हा टप्पा खुला होईल.',
      lockedTier1MsedclDesc: 'महावितरण WSS अधिकृत पोर्टल आणि उपविभाग तक्रार कक्ष',
      lockedTier1MunicipalDesc: 'अधिकृत PMC / PCMC पोर्टल, WhatsApp आणि विभाग कक्ष',
      lockedTier2Desc: 'प्रभाग अधिकारी आणि स्थानिक नगरसेवक यांच्याकडे तक्रार वाढवा',
      lockedTier3Desc: 'स्थानिक आमदार मतदारसंघ कार्यालय आणि सार्वजनिक अहवाल',
      passedTier0Summary: 'प्रारंभिक तात्काळ सेवा / लाइनमन संपर्क टप्पा पूर्ण.',
      passedTier1Summary: 'अधिकृत विभाग पोर्टल व WhatsApp तक्रार टप्पा पूर्ण.',
      passedTier2Summary: 'प्रभाग अधिकारी व नगरसेवक यांच्याकडे वाढीव तक्रार पाठवली.',
      slaWindowPrefix: 'SLA मुदत:',
      samplePlaceholderNote: 'पुणे/PCMC प्रभाग जबाबदारीसाठी डेमो संपर्क नमुना.',
    },
    tierProgress: {
      statusPassed: 'पूर्ण',
      statusActive: 'सुरू',
      statusCheckInDue: 'तपासणी प्रलंबित',
      statusLocked: 'लॉक',
      statusResolved: 'सुटले',
      startingTierNote: 'महापालिका तक्रारी थेट टप्पा १ अधिकृत पोर्टलपासून सुरू होतात.',
    },
    earlyResolution: {
      markAsResolvedBtn: 'समस्या सुटली म्हणून नोंदवा',
      promptTitle: 'समस्या सुटल्याची खात्री करा',
      notePlaceholder: 'ऐच्छिक नोंद (उदा. "आज सकाळी कचरा गाडीने परिसर स्वच्छ केला")...',
      confirmResolvedBtn: 'सुटल्याची खात्री करा',
      cancelBtn: 'रद्द करा',
    },
    deadlineCheckIn: {
      badge: 'SLA मुदत संपली · नागरिक खात्री तपासणी',
      title: 'ही नागरी समस्या आता सुटली आहे का?',
      descriptionPrefix: 'या टप्प्याची',
      descriptionSuffix:
        'SLA मुदत संपली आहे. समस्या सुटली असल्यास तक्रार बंद करा, किंवा पुढील बंद टप्पा खुला करा.',
      tier3Title: 'टप्पा ३ (आमदार स्तर) वरही समस्या सुटली नाही का?',
      tier3Description:
        'टप्पा ३ ची SLA मुदत संपली आहे. समस्या सुटली असल्यास बंद करा, किंवा अंतिम सार्वजनिक / आमदार स्मरणपत्र तयार करा.',
      yesMarkResolved: 'हो, समस्या सुटली',
      noEscalatePrefix: 'नाही, पुढील टप्प्यावर पाठवा:',
      draftFinalReminderBtn: 'अजूनही न सुटलेली — सार्वजनिक / आमदार स्मरणपत्र तयार करा',
      draftingNoticeBtn: 'अधिकृत वाढीव नोटीस तयार होत आहे...',
      retryNoticeBtn: 'नोटीस पुन्हा तयार करा',
    },
    summaryStrip: {
      resolutionScoreTitle: 'निवारण गुणांकन',
      resolvedCountLabel: 'सुटलेल्या',
      activeOpenLabel: 'सक्रिय प्रलंबित',
      avgResolutionLabel: 'सरासरी निवारण वेळ:',
      noResolutionsYet: 'सरासरी वेळेसाठी किमान १ तक्रार सुटलेली हवी',
      tierBreakdownTitle: 'सक्रिय टप्प्यानुसार तक्रारी',
      activeTicketsSuffix: 'सक्रिय',
      wardHotspotTitle: 'प्रभाग हॉटस्पॉट इशारा',
      hotspotExactBadge: 'प्रभागातील सामूहिक समस्या — टप्पा ३ आमदार अहवालासाठी तयार',
      hotspotActiveIssuesSuffix: 'सक्रिय तक्रारी',
      hotspotMoreAreasPrefix: 'इतर सामूहिक प्रभाग:',
      noHotspotHeadline: 'सध्या कोणताही प्रभाग हॉटस्पॉट नाही',
      noHotspotBody: 'एकाच प्रभागात २ किंवा अधिक प्रलंबित तक्रारी आल्यास हॉटस्पॉट इशारा आपोआप दिसतो.',
    },
    trackerView: {
      pageTitle: 'SLA ट्रॅकर (तक्रार पाठपुरावा)',
      pageSubtitle:
        'पुणे मनपा, PCMC आणि महावितरण तक्रारींचा थेट SLA काउंटडाउन, नागरिक खात्रीने टप्पा वाढ आणि शेअर करण्यायोग्य नोटीस कार्ड ट्रॅक करा.',
      reportNewIssueBtn: 'नवीन तक्रार नोंदवा',
      duplicateClusterBannerTitle: 'समान परिसरातील सामूहिक तक्रारी आढळल्या',
      duplicateClusterBannerDesc:
        'एकाच परिसरात अनेक सक्रिय तक्रारी नोंदवल्या गेल्या आहेत — प्रभाग अधिकारी व आमदार पाठपुराव्यासाठी मजबूत पुरावा:',
      activeIssuesUnit: 'सक्रिय तक्रारी',
      filterActive: 'सक्रिय',
      filterResolved: 'सुटलेल्या',
      filterAll: 'सर्व',
      authorityAll: 'सर्व प्राधिकरणे',
      emptyTitle: 'जुळणाऱ्या तक्रारी आढळल्या नाहीत',
      emptyActiveDesc: 'सर्व तक्रारी सुटल्या आहेत किंवा अद्याप कोणतीही तक्रार नोंदवलेली नाही.',
      emptyResolvedDesc: 'अद्याप कोणतीही तक्रार सुटलेली म्हणून नोंदवलेली नाही.',
      emptyFilteredDesc: 'कृपया वरील प्राधिकरण किंवा स्थिती फिल्टर बदलून पहा.',
      emptyCta: 'नागरी तक्रार नोंदवा',
    },
    ticketCard: {
      seedSampleBadge: 'नमुना तक्रार',
      duplicateClusterBadge: 'सामूहिक प्रभाग तक्रार',
      statusActive: 'सक्रिय SLA',
      statusCheckInDue: 'तपासणी प्रलंबित',
      statusResolved: 'सुटलेली',
      recordedAtPrefix: 'नोंदणी:',
      slaDeadlineLabel: 'सक्रिय SLA काउंटडाउन',
      simulateDeadlineBtn: 'SLA मुदत संपल्याचे सिम्युलेट करा',
      simulatedDoneNote: 'खाली नागरिक तपासणी सुरू झाली आहे',
      resolvedBannerTitle: 'समस्या सुटली व तक्रार बंद केली',
      resolvedOnPrefix: 'निवारण दिनांक:',
      resolutionNotePrefix: 'नागरिकाची नोंद:',
      downloadEvidenceBtn: 'फोटो डाउनलोड',
      showDetailsBtn: 'कार्यवाही व टप्पे पहा',
      hideDetailsBtn: 'तपशील लपवा',
      activeStepHeading: 'सध्याच्या टप्प्याची कार्यवाही',
      escalationHistoryHeading: 'तयार केलेल्या वाढीव नोटिसा',
      citizenNoteLabel: 'नागरिकाचे वर्णन',
      previewDownloadCardBtn: 'वाढीव नोटीस कार्ड पहा आणि डाउनलोड करा',
      finalReminderBadge: 'अंतिम सार्वजनिक / आमदार स्मरणपत्र',
    },
    escalationNotice: {
      headingPrefix: 'वाढीव तक्रार नोटीस',
      finalReminderTitle: 'अंतिम सार्वजनिक / आमदार स्मरणपत्र नोटीस',
      generatedByPrefix: 'मसुदा निर्मिती:',
      recipientLabel: 'प्रति (अधिकारी)',
      subjectLabel: 'विषय',
      urgencyDirectiveLabel: 'तातडीची कार्यवाही सूचना',
      tabEnglish: 'English',
      tabMarathi: 'मराठी',
      copyNoticeBtn: 'अधिकृत मजकूर कॉपी करा',
      copiedNoticeToast: 'कॉपी झाले!',
      sendEmailBtn: 'वाढीव ईमेल पाठवा',
      sendWhatsAppBtn: 'WhatsApp वर पाठवा',
      previewDownloadCardBtn: 'वाढीव नोटीस कार्ड पहा आणि डाउनलोड करा',
      elapsedAtEscalationLabel: 'प्रलंबित कालावधी:',
    },
    escalationCardModal: {
      modalTitle: 'शेअर करण्यायोग्य नागरी वाढीव नोटीस कार्ड (PNG)',
      modalSubtitle: 'X/Twitter, WhatsApp गट आणि अधिकृत पोर्टलसाठी तयार १०८०×१३५० उच्च-दर्जाचे व्हिज्युअल कार्ड.',
      generatingPreview: 'उच्च-दर्जाचे नोटीस कार्ड तयार होत आहे...',
      renderFailed: 'नोटीस कार्ड इमेज तयार करण्यात अडचण आली. कृपया बंद करून पुन्हा प्रयत्न करा.',
      downloadPngBtn: 'PNG डाउनलोड करा',
      closeBtn: 'बंद करा',
      shareTip: 'यामध्ये GPS शिक्का असलेला फोटो, SLA उल्लंघनाचा तपशील आणि @PCMCIndia / @PMCPune / @MSEDCL टॅग समाविष्ट आहेत.',
    },
  },
};
