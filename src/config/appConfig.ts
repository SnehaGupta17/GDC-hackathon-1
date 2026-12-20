/**
 * @fileoverview Single Centralized Configuration File for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Single source of truth for ALL configurable items across client and server:
 * - Gemini primary ('gemini-4-hydrogen', thinking_level: 'low') and 503-fallback
 *   ('gemini-3.1-flash-lite') model settings
 * - Express API route paths and payload limits
 * - Verified official portal URLs, WhatsApp dispatch numbers, 24x7 toll-free helplines,
 *   missed-call & SMS auto-registration channels for MSEDCL, PCMC, and Pune PMC
 * - All 6 canonical civic issue categories and 3 problem-adaptive realistic SLA schedules
 * - Supported Pune & Pimpri-Chinchwad (PCMC) localities, Ward Officers, Nagarsevaks, and MLAs
 * - Mandatory 24-hour confirmation gate copy, voice languages, watermark settings, and storage keys
 *
 * Use Cases:
 * 1. Updating any portal URL, helpline number, SLA window, or Gemini model in one place.
 * 2. Supplying deterministic routing metadata to server services and client UI components.
 */

import type {
  CivicIssueCategory,
  LocalityConfig,
  ResponsibleAuthority,
  SlaSchedule,
  VoiceLanguageOption,
} from '../types/complaint.ts';

/** Server-side and client-referenced Gemini API configuration (no paid-only models). */
export const GEMINI_CONFIG = {
  modelName: 'gemini-4-hydrogen',
  fallbackModelName: 'gemini-3.1-flash-lite',
  /** Fast low-thinking preset for non-spoof tasks such as escalation notice drafting. */
  thinkingLevel: 'low' as const,
  /** Higher reasoning budget on gemini-4-hydrogen specifically for forensic spoof-guard inspection. */
  verificationThinkingLevel: 'high' as const,
  maxRetriesPerModel: 1,
  retryBaseDelayMs: 600,
  userAgent: 'aistudio-build',
} as const;

/** Server runtime and HTTP API route paths. */
export const API_CONFIG = {
  port: 3000,
  verifyComplaintEndpoint: '/api/verify-complaint',
  generateEscalationEndpoint: '/api/generate-escalation',
  reverseGeocodeEndpoint: '/api/reverse-geocode',
  healthEndpoint: '/api/health',
  maxPayloadBytesLabel: '12mb',
  maxImageBase64Chars: 8_500_000,
  maxComplaintChars: 2000,
} as const;

/** Server-side OpenStreetMap Nominatim reverse-geocoding settings (enrichment only; Haversine is source of truth). */
export const REVERSE_GEOCODE_CONFIG = {
  nominatimBaseUrl: 'https://nominatim.openstreetmap.org/reverse',
  userAgent: 'NagarSetu-CivicApp/1.0 (+https://nagarsetu.local)',
  timeoutMs: 4000,
  zoomLevel: 16,
} as const;

/** Mandatory 24-hour confirmation gate UI text centralized for exact copy consistency. */
export const WAIT_CONFIRMATION_GATE_CONFIG = {
  checkboxLabel:
    'I confirm I have waited at least 24 hours for routine resolution before raising this complaint.',
  emergencyHelperNote:
    '(For live electrical hazards or burst water mains, you may check this immediately to contact Tier 0 emergency support.)',
  patienceNoticeText:
    'Please have patience and wait 24 hours for routine municipal/utility service to resolve this automatically. Once 24 hours have passed, check the box above to verify and escalate your complaint.',
} as const;

/** Canonical list of the 6 supported civic grievance categories (power outage strictly separate from streetlights). */
export const CIVIC_ISSUE_CATEGORIES: readonly CivicIssueCategory[] = [
  'Apartment / Home Power Outage',
  'Solid Waste / Garbage',
  'Streetlight Issue',
  'Minor Water / Drainage',
  'Roads / Potholes',
  'Major Pipeline',
] as const;

/** Verified official portals, WhatsApp numbers, helplines, missed-call, and SMS channels. */
export const OFFICIAL_PORTALS_AND_HELPLINES = {
  MSEDCL: {
    portalName: 'Mahavitaran MSEDCL Web Self Service',
    portalUrl:
      'https://wss.mahadiscom.in/wss/wss?Lang=English&uiActionName=getServiceRequestConsumerDetailsLink',
    missedCallTelHref: 'tel:02250897100',
    missedCallDisplay: '022-5089-7100',
    missedCallNote: 'Give a missed call from your MSEDCL-registered mobile number',
    tollFreePrimaryTelHref: 'tel:1912',
    tollFreePrimaryDisplay: '1912',
    tollFreeAlternates: ['19120', '1800-212-3435', '1800-233-3435'] as const,
    smsNumber: '9930399303',
    smsBodyTemplate: 'NOPOWER <12-digit Consumer Number>',
    smsHref: 'sms:9930399303?body=NOPOWER%20<12-digit%20Consumer%20Number>',
    smsHelperNote:
      "Replace '<12-digit Consumer Number>' with your actual 12-digit MSEDCL consumer number before sending.",
    whatsappNumber: '919822000012',
    whatsappLabel: 'MSEDCL Sub-Division Fault Desk (Sample Placeholder)',
    baseEmail: 'subdivision-pune@mahadiscom.example.in',
  },
  PCMC: {
    portalName: 'PCMC Smart Sarathi Grievance Portal',
    portalUrl: 'https://grievance.pcmcindia.gov.in:8443/Grievance/citizen/',
    whatsappNumber: '919922501450',
    whatsappLabel: 'PCMC Smart Sarathi WhatsApp / SMS (+91 99225 01450)',
    whatsappReminderNote:
      'If not registered on PCMC Sarathi, include your Full Name and Address in the message.',
    baseEmail: 'sarathi-grievance@pcmcindia.example.in',
  },
  'Pune PMC': {
    portalName: 'PMC Care Complaint Portal',
    portalUrl: 'https://complaint.pmc.gov.in/?language=en',
    whatsappNumber: '919689900002',
    whatsappLabel: 'PMC Care Official WhatsApp (+91 96899 00002)',
    whatsappReminderNote:
      'Attach your downloaded watermarked photo and include your Full Name & Email ID in the message for PMC Care feedback.',
    tollFreeTelHref: 'tel:18001030222',
    tollFreeDisplay: '1800-103-0222',
    baseEmail: 'pmccare-grievance@punecorporation.example.org',
  },
} as const;

/** Problem-adaptive realistic 4-tier SLA schedules grouped into 3 effort tiers. */
export const CATEGORY_SLA_SCHEDULES: Record<CivicIssueCategory, SlaSchedule> = {
  'Apartment / Home Power Outage': {
    effortGroup: 'Fast-Fix Daily Issues',
    summaryLine:
      'Tier 0 (24–48 hrs direct fix) → Tier 1 (3 days dept clearance) → Tier 2 (3 days Ward Officer & Nagarsevak) → Tier 3 (MLA on Day 8+)',
    tiers: {
      tier0: {
        tier: 'Tier 0',
        windowLabel: '24–48 hrs',
        windowHours: 48,
        milestoneLabel: 'Direct feeder/line fault restoration',
      },
      tier1: {
        tier: 'Tier 1',
        windowLabel: '3 days',
        windowHours: 72,
        milestoneLabel: 'MSEDCL sub-division clearance',
      },
      tier2: {
        tier: 'Tier 2',
        windowLabel: '3 days',
        windowHours: 72,
        milestoneLabel: 'Ward Officer & Nagarsevak escalation',
      },
      tier3: {
        tier: 'Tier 3',
        windowLabel: 'Day 8+',
        windowHours: 192,
        milestoneLabel: 'Local MLA escalation for systemic outages',
      },
    },
  },
  'Solid Waste / Garbage': {
    effortGroup: 'Fast-Fix Daily Issues',
    summaryLine:
      'Tier 0 (24–48 hrs direct fix) → Tier 1 (3 days dept clearance) → Tier 2 (3 days Ward Officer & Nagarsevak) → Tier 3 (MLA on Day 8+)',
    tiers: {
      tier0: {
        tier: 'Tier 0',
        windowLabel: '24–48 hrs',
        windowHours: 48,
        milestoneLabel: 'Direct garbage pickup & spot clearance',
      },
      tier1: {
        tier: 'Tier 1',
        windowLabel: '3 days',
        windowHours: 72,
        milestoneLabel: 'Solid Waste Dept route clearance',
      },
      tier2: {
        tier: 'Tier 2',
        windowLabel: '3 days',
        windowHours: 72,
        milestoneLabel: 'Ward Officer & Nagarsevak review',
      },
      tier3: {
        tier: 'Tier 3',
        windowLabel: 'Day 8+',
        windowHours: 192,
        milestoneLabel: 'Local MLA escalation for chronic dumping',
      },
    },
  },
  'Streetlight Issue': {
    effortGroup: 'Medium-Repair Issues',
    summaryLine:
      'Tier 0 (48 hrs inspection) → Tier 1 (5 days dept repair) → Tier 2 (4 days Ward Officer & Nagarsevak) → Tier 3 (MLA on Day 11+)',
    tiers: {
      tier0: {
        tier: 'Tier 0',
        windowLabel: '48 hrs',
        windowHours: 48,
        milestoneLabel: 'On-site pole & timer inspection',
      },
      tier1: {
        tier: 'Tier 1',
        windowLabel: '5 days',
        windowHours: 120,
        milestoneLabel: 'Electrical Dept lamp/fixture repair',
      },
      tier2: {
        tier: 'Tier 2',
        windowLabel: '4 days',
        windowHours: 96,
        milestoneLabel: 'Ward Officer & Nagarsevak intervention',
      },
      tier3: {
        tier: 'Tier 3',
        windowLabel: 'Day 11+',
        windowHours: 264,
        milestoneLabel: 'Local MLA escalation for dark-stretch hazards',
      },
    },
  },
  'Minor Water / Drainage': {
    effortGroup: 'Medium-Repair Issues',
    summaryLine:
      'Tier 0 (48 hrs inspection) → Tier 1 (5 days dept repair) → Tier 2 (4 days Ward Officer & Nagarsevak) → Tier 3 (MLA on Day 11+)',
    tiers: {
      tier0: {
        tier: 'Tier 0',
        windowLabel: '48 hrs',
        windowHours: 48,
        milestoneLabel: 'Valve / chamber inspection & jetting check',
      },
      tier1: {
        tier: 'Tier 1',
        windowLabel: '5 days',
        windowHours: 120,
        milestoneLabel: 'Water & Drainage Dept repair',
      },
      tier2: {
        tier: 'Tier 2',
        windowLabel: '4 days',
        windowHours: 96,
        milestoneLabel: 'Ward Officer & Nagarsevak escalation',
      },
      tier3: {
        tier: 'Tier 3',
        windowLabel: 'Day 11+',
        windowHours: 264,
        milestoneLabel: 'Local MLA escalation for recurring waterlogging',
      },
    },
  },
  'Roads / Potholes': {
    effortGroup: 'Heavy Civil Work',
    summaryLine:
      'Tier 0 (48 hrs site visit & safety barricade) → Tier 1 (7 days work order) → Tier 2 (5 days Nagarsevak budget push) → Tier 3 (MLA on Day 14+)',
    tiers: {
      tier0: {
        tier: 'Tier 0',
        windowLabel: '48 hrs',
        windowHours: 48,
        milestoneLabel: 'Site visit, cold-mix patch & safety barricade',
      },
      tier1: {
        tier: 'Tier 1',
        windowLabel: '7 days',
        windowHours: 168,
        milestoneLabel: 'Civil Engineering work order & resurfacing',
      },
      tier2: {
        tier: 'Tier 2',
        windowLabel: '5 days',
        windowHours: 120,
        milestoneLabel: 'Ward Officer & Nagarsevak budget push',
      },
      tier3: {
        tier: 'Tier 3',
        windowLabel: 'Day 14+',
        windowHours: 336,
        milestoneLabel: 'Local MLA escalation for corridor reconstruction',
      },
    },
  },
  'Major Pipeline': {
    effortGroup: 'Heavy Civil Work',
    summaryLine:
      'Tier 0 (48 hrs site visit & safety barricade) → Tier 1 (7 days work order) → Tier 2 (5 days Nagarsevak budget push) → Tier 3 (MLA on Day 14+)',
    tiers: {
      tier0: {
        tier: 'Tier 0',
        windowLabel: '48 hrs',
        windowHours: 48,
        milestoneLabel: 'Site visit, isolation valve shutoff & safety barricade',
      },
      tier1: {
        tier: 'Tier 1',
        windowLabel: '7 days',
        windowHours: 168,
        milestoneLabel: 'Major Water Supply work order & pipe replacement',
      },
      tier2: {
        tier: 'Tier 2',
        windowLabel: '5 days',
        windowHours: 120,
        milestoneLabel: 'Ward Officer & Nagarsevak emergency budget push',
      },
      tier3: {
        tier: 'Tier 3',
        windowLabel: 'Day 14+',
        windowHours: 336,
        milestoneLabel: 'Local MLA escalation for trunk-line replacement',
      },
    },
  },
};

/** Supported Pune and Pimpri-Chinchwad (PCMC) localities with reference coordinates and ward labels. */
export const SUPPORTED_LOCALITIES: readonly LocalityConfig[] = [
  {
    id: 'wadgaon-sheri',
    name: 'Wadgaon Sheri',
    marathiName: 'वडगाव शेरी',
    lat: 18.547,
    lng: 73.925,
    municipalBody: 'Pune PMC',
    wardLabel: 'PMC Nagar Road–Wadgaon Sheri Ward',
    zoneLabel: 'PMC Nagar Road–Wadgaon Sheri Ward',
    wardOfficeNote: 'PMC Nagar Road-Wadgaon Sheri Regional Ward Office, Viman Nagar Link',
  },
  {
    id: 'shivajinagar',
    name: 'Shivajinagar',
    marathiName: 'शिवाजीनगर',
    lat: 18.5314,
    lng: 73.8446,
    municipalBody: 'Pune PMC',
    wardLabel: 'PMC Shivajinagar–Ghole Road Ward',
    zoneLabel: 'PMC Shivajinagar–Ghole Road Ward',
    wardOfficeNote: 'PMC Ghole Road Regional Ward Office, Shivajinagar',
  },
  {
    id: 'kothrud',
    name: 'Kothrud',
    marathiName: 'कोथरूड',
    lat: 18.5074,
    lng: 73.8077,
    municipalBody: 'Pune PMC',
    wardLabel: 'PMC Kothrud–Bavdhan Ward',
    zoneLabel: 'PMC Kothrud–Bavdhan Ward',
    wardOfficeNote: 'PMC Kothrud-Bavdhan Regional Ward Office, Paud Road',
  },
  {
    id: 'dighi',
    name: 'Dighi',
    marathiName: 'दिघी',
    lat: 18.617,
    lng: 73.875,
    municipalBody: 'PCMC',
    wardLabel: 'PCMC Dighi Ward',
    zoneLabel: 'PCMC Dighi Ward',
    wardOfficeNote: 'PCMC E-Zone Regional Ward Office, Bhosari-Dighi Belt',
  },
  {
    id: 'bhosari',
    name: 'Bhosari',
    marathiName: 'भोसरी',
    lat: 18.6298,
    lng: 73.8479,
    municipalBody: 'PCMC',
    wardLabel: 'PCMC Bhosari Ward',
    zoneLabel: 'PCMC Bhosari Ward',
    wardOfficeNote: 'PCMC C-Zone Regional Ward Office, Spine Road / Bhosari',
  },
  {
    id: 'hinjewadi',
    name: 'Hinjewadi',
    marathiName: 'हिंजवडी',
    lat: 18.5913,
    lng: 73.7389,
    municipalBody: 'PCMC',
    wardLabel: 'PCMC Hinjewadi Zone',
    zoneLabel: 'PCMC Hinjewadi Zone',
    wardOfficeNote:
      'Hinjewadi falls across PCMC-adjacent / PMRDA Gram Panchayat corridor; coordinate with PCMC Smart Sarathi & Local Hinjewadi Ward Desk.',
  },
] as const;

/** Safe sample placeholder Tier 2 Ward Officers / Nagarsevaks and Tier 3 MLAs per locality. */
export interface LocalityOfficialsConfig {
  wardOfficerName: string;
  nagarsevakName: string;
  wardOfficeDetails: string;
  wardPhoneDisplay: string;
  wardEmail: string;
  mlaName: string;
  constituency: string;
  mlaOfficeDetails: string;
  mlaPhoneDisplay: string;
  mlaEmail: string;
}

export const LOCALITY_OFFICIALS_DIRECTORY: Record<string, LocalityOfficialsConfig> = {
  Dighi: {
    wardOfficerName: 'Shri Pradeep Kulkarni (Sample Ward Officer)',
    nagarsevakName: 'Smt. Sunita Jagtap (Sample Local Nagarsevak)',
    wardOfficeDetails: 'PCMC E-Zone Regional Ward Office, Dighi-Alandi Road',
    wardPhoneDisplay: '+91 98220 XXXXX (Sample)',
    wardEmail: 'ezone-wardofficer-dighi@pcmcindia.example.in',
    mlaName: 'Office of Hon. MLA — Bhosari Constituency (Sample)',
    constituency: 'Bhosari Assembly Constituency (PCMC)',
    mlaOfficeDetails: 'Constituency Public Grievance Desk, Landewadi-Bhosari',
    mlaPhoneDisplay: '+91 98220 XXXXX (Sample)',
    mlaEmail: 'mla-bhosari-desk@maharashtra-assembly.example.org',
  },
  Bhosari: {
    wardOfficerName: 'Shri Rajeshwar Patil (Sample Ward Officer)',
    nagarsevakName: 'Shri Mahesh Landge Desk (Sample Local Nagarsevak)',
    wardOfficeDetails: 'PCMC C-Zone Regional Ward Office, Bhosari MIDC',
    wardPhoneDisplay: '+91 98220 XXXXX (Sample)',
    wardEmail: 'czone-wardofficer-bhosari@pcmcindia.example.in',
    mlaName: 'Office of Hon. MLA — Bhosari Constituency (Sample)',
    constituency: 'Bhosari Assembly Constituency (PCMC)',
    mlaOfficeDetails: 'Constituency Public Grievance Desk, Bhosari Chowk',
    mlaPhoneDisplay: '+91 98220 XXXXX (Sample)',
    mlaEmail: 'mla-bhosari-desk@maharashtra-assembly.example.org',
  },
  Shivajinagar: {
    wardOfficerName: 'Smt. Vandana Deshpande (Sample Ward Officer)',
    nagarsevakName: 'Shri Milind Joshi (Sample Local Nagarsevak)',
    wardOfficeDetails: 'PMC Ghole Road Regional Ward Office, Shivajinagar',
    wardPhoneDisplay: '+91 98220 XXXXX (Sample)',
    wardEmail: 'wardofficer-shivajinagar@punecorporation.example.org',
    mlaName: 'Office of Hon. MLA — Shivajinagar Constituency (Sample)',
    constituency: 'Shivajinagar Assembly Constituency (Pune)',
    mlaOfficeDetails: 'Constituency Grievance Cell, Jangli Maharaj Road',
    mlaPhoneDisplay: '+91 98220 XXXXX (Sample)',
    mlaEmail: 'mla-shivajinagar-desk@maharashtra-assembly.example.org',
  },
  Hinjewadi: {
    wardOfficerName: 'Shri Santosh Gaikwad (Sample Ward / Corridor Officer)',
    nagarsevakName: 'Smt. Priya Pawar (Sample Local Representative)',
    wardOfficeDetails: 'Hinjewadi Ward Office / PCMC-PMRDA Infotech Corridor Desk',
    wardPhoneDisplay: '+91 98220 XXXXX (Sample)',
    wardEmail: 'corridor-warddesk-hinjewadi@pcmcindia.example.in',
    mlaName: 'Office of Hon. MLA — Bhor-Mulshi / Hinjewadi Corridor (Sample)',
    constituency: 'Mulshi / Hinjewadi IT Corridor Assembly Segment',
    mlaOfficeDetails: 'Constituency Civic Coordination Office, Phase 1 Hinjewadi',
    mlaPhoneDisplay: '+91 98220 XXXXX (Sample)',
    mlaEmail: 'mla-hinjewadi-corridor@maharashtra-assembly.example.org',
  },
  Kothrud: {
    wardOfficerName: 'Shri Amol Gokhale (Sample Ward Officer)',
    nagarsevakName: 'Smt. Madhuri Sahasrabuddhe (Sample Local Nagarsevak)',
    wardOfficeDetails: 'PMC Kothrud-Bavdhan Regional Ward Office, Paud Road',
    wardPhoneDisplay: '+91 98220 XXXXX (Sample)',
    wardEmail: 'wardofficer-kothrud@punecorporation.example.org',
    mlaName: 'Office of Hon. MLA — Kothrud Constituency (Sample)',
    constituency: 'Kothrud Assembly Constituency (Pune)',
    mlaOfficeDetails: 'Constituency Public Desk, Karve Statue Road, Kothrud',
    mlaPhoneDisplay: '+91 98220 XXXXX (Sample)',
    mlaEmail: 'mla-kothrud-desk@maharashtra-assembly.example.org',
  },
  'Wadgaon Sheri': {
    wardOfficerName: 'Shri Nitin Bhosale (Sample Ward Officer)',
    nagarsevakName: 'Shri Sachin Tingre Desk (Sample Local Nagarsevak)',
    wardOfficeDetails: 'PMC Nagar Road-Wadgaon Sheri Regional Ward Office',
    wardPhoneDisplay: '+91 98220 XXXXX (Sample)',
    wardEmail: 'wardofficer-wadgaonsheri@punecorporation.example.org',
    mlaName: 'Office of Hon. MLA — Vadgaon Sheri Constituency (Sample)',
    constituency: 'Vadgaon Sheri Assembly Constituency (Pune)',
    mlaOfficeDetails: 'Constituency Citizen Desk, Nagar Road, Wadgaon Sheri',
    mlaPhoneDisplay: '+91 98220 XXXXX (Sample)',
    mlaEmail: 'mla-wadgaonsheri-desk@maharashtra-assembly.example.org',
  },
};

/** Category-specific department names, portal dropdown categories, emails, and MSEDCL Tier 0 lineman. */
export interface CategoryRoutingTemplateConfig {
  hasTier0FieldContact: boolean;
  technicianName: string;
  technicianRole: string;
  technicianPhoneDisplay: string;
  technicianTelHref: string;
  departmentByAuthority: Record<ResponsibleAuthority, string>;
  portalDropdownByAuthority: Record<ResponsibleAuthority, string>;
  emailByAuthority: Record<ResponsibleAuthority, string>;
}

export const CATEGORY_ROUTING_TEMPLATES: Record<
  CivicIssueCategory,
  CategoryRoutingTemplateConfig
> = {
  'Apartment / Home Power Outage': {
    hasTier0FieldContact: true,
    technicianName: 'Suresh Deshmukh (Sample)',
    technicianRole: 'MSEDCL Sub-Station Lineman / Feeder Supervisor',
    technicianPhoneDisplay: '+91 98220 XXXXX (Sample)',
    technicianTelHref: 'tel:+919822000001',
    departmentByAuthority: {
      MSEDCL: 'MSEDCL Distribution & Fault Control Sub-Division',
      PCMC: 'MSEDCL Distribution & Fault Control Sub-Division',
      'Pune PMC': 'MSEDCL Distribution & Fault Control Sub-Division',
    },
    portalDropdownByAuthority: {
      MSEDCL: 'Supply Related → No Power Supply / Fuse Off / Feeder Outage',
      PCMC: 'Supply Related → No Power Supply / Fuse Off / Feeder Outage',
      'Pune PMC': 'Supply Related → No Power Supply / Fuse Off / Feeder Outage',
    },
    emailByAuthority: {
      MSEDCL: 'subdivision-faultdesk@mahadiscom.example.in',
      PCMC: 'subdivision-faultdesk@mahadiscom.example.in',
      'Pune PMC': 'subdivision-faultdesk@mahadiscom.example.in',
    },
  },
  'Solid Waste / Garbage': {
    hasTier0FieldContact: false,
    technicianName: 'Municipal Solid Waste Field Unit',
    technicianRole: 'Ward Sanitary & Collection Route Team',
    technicianPhoneDisplay: 'Routed via Official Municipal Portal & WhatsApp',
    technicianTelHref: '',
    departmentByAuthority: {
      PCMC: 'PCMC Health & Solid Waste Management Dept',
      'Pune PMC': 'PMC Solid Waste Management (SWM) Dept',
      MSEDCL: 'Municipal Solid Waste Management Dept',
    },
    portalDropdownByAuthority: {
      PCMC: 'Health / Solid Waste Management → Garbage Not Lifted / Open Dumping',
      'Pune PMC': 'Solid Waste Management → Garbage Pile / Irregular Collection',
      MSEDCL: 'Solid Waste Management → Garbage Pile / Irregular Collection',
    },
    emailByAuthority: {
      PCMC: 'swm-sarathi@pcmcindia.example.in',
      'Pune PMC': 'swm-pmccare@punecorporation.example.org',
      MSEDCL: 'swm-pmccare@punecorporation.example.org',
    },
  },
  'Streetlight Issue': {
    hasTier0FieldContact: false,
    technicianName: 'Municipal Electrical Maintenance Unit',
    technicianRole: 'Streetlight Pole & Feeder Maintenance Team',
    technicianPhoneDisplay: 'Routed via Official Municipal Portal & WhatsApp',
    technicianTelHref: '',
    departmentByAuthority: {
      PCMC: 'PCMC Electrical & Street Lighting Dept',
      'Pune PMC': 'PMC Electrical (Streetlight) Dept',
      MSEDCL: 'Municipal Electrical Dept',
    },
    portalDropdownByAuthority: {
      PCMC: 'Electrical Department → Street Light Not Working / Pole Fault',
      'Pune PMC': 'Electrical → Street Light Not Working / Flickering Lamp',
      MSEDCL: 'Electrical → Street Light Not Working / Flickering Lamp',
    },
    emailByAuthority: {
      PCMC: 'electrical-sarathi@pcmcindia.example.in',
      'Pune PMC': 'electrical-pmccare@punecorporation.example.org',
      MSEDCL: 'electrical-pmccare@punecorporation.example.org',
    },
  },
  'Minor Water / Drainage': {
    hasTier0FieldContact: false,
    technicianName: 'Municipal Water & Drainage Unit',
    technicianRole: 'Area Valve & Drainage Maintenance Team',
    technicianPhoneDisplay: 'Routed via Official Municipal Portal & WhatsApp',
    technicianTelHref: '',
    departmentByAuthority: {
      PCMC: 'PCMC Water Supply & Drainage Maintenance Dept',
      'Pune PMC': 'PMC Drainage & Water Supply Dept',
      MSEDCL: 'Municipal Water & Drainage Dept',
    },
    portalDropdownByAuthority: {
      PCMC: 'Drainage / Water Supply → Chamber Overflow / Minor Pipe Leakage',
      'Pune PMC': 'Drainage Department → Blocked Storm Drain / Minor Water Leak',
      MSEDCL: 'Drainage Department → Blocked Storm Drain / Minor Water Leak',
    },
    emailByAuthority: {
      PCMC: 'water-sarathi@pcmcindia.example.in',
      'Pune PMC': 'drainage-pmccare@punecorporation.example.org',
      MSEDCL: 'drainage-pmccare@punecorporation.example.org',
    },
  },
  'Roads / Potholes': {
    hasTier0FieldContact: false,
    technicianName: 'Municipal Civil & Road Unit',
    technicianRole: 'Ward Road Maintenance Engineering Team',
    technicianPhoneDisplay: 'Routed via Official Municipal Portal & WhatsApp',
    technicianTelHref: '',
    departmentByAuthority: {
      PCMC: 'PCMC Civil & Road Engineering Dept',
      'Pune PMC': 'PMC Road & Traffic Infrastructure Dept',
      MSEDCL: 'Municipal Road Dept',
    },
    portalDropdownByAuthority: {
      PCMC: 'Civil / Road Department → Pothole Repair & Road Resurfacing',
      'Pune PMC': 'Road Department → Potholes on Main / Internal Road',
      MSEDCL: 'Road Department → Potholes on Main / Internal Road',
    },
    emailByAuthority: {
      PCMC: 'roads-sarathi@pcmcindia.example.in',
      'Pune PMC': 'roads-pmccare@punecorporation.example.org',
      MSEDCL: 'roads-pmccare@punecorporation.example.org',
    },
  },
  'Major Pipeline': {
    hasTier0FieldContact: false,
    technicianName: 'Municipal Water Supply Pipeline Division',
    technicianRole: 'Trunk Pipeline & Emergency Isolation Unit',
    technicianPhoneDisplay: 'Routed via Official Municipal Portal & WhatsApp',
    technicianTelHref: '',
    departmentByAuthority: {
      PCMC: 'PCMC Major Water Supply & Trunk Pipeline Division',
      'Pune PMC': 'PMC Water Supply Project & Pipeline Division',
      MSEDCL: 'Municipal Water Supply Division',
    },
    portalDropdownByAuthority: {
      PCMC: 'Water Supply → Main Distribution Pipeline Burst / Heavy Leakage',
      'Pune PMC': 'Water Supply → Major Pipeline Burst / Valve Chamber Failure',
      MSEDCL: 'Water Supply → Major Pipeline Burst / Valve Chamber Failure',
    },
    emailByAuthority: {
      PCMC: 'pipeline-sarathi@pcmcindia.example.in',
      'Pune PMC': 'water-pmccare@punecorporation.example.org',
      MSEDCL: 'water-pmccare@punecorporation.example.org',
    },
  },
};

/** Voice recognition language options for Marathi, Hindi, and English citizen reporting. */
export const VOICE_LANGUAGES: readonly VoiceLanguageOption[] = [
  {
    code: 'mr-IN',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    placeholder: 'उदा. शिवाजीनगर मुख्य रस्त्यावर मोठा खड्डा पडला आहे किंवा घरात वीज पुरवठा खंडित झाला आहे...',
  },
  {
    code: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    placeholder: 'उदा. मुख्य सड़क पर बड़ा गड्ढा है या अपार्टमेंट में बिजली आपूर्ति बंद है...',
  },
  {
    code: 'en-IN',
    label: 'English',
    nativeLabel: 'English',
    placeholder: 'Describe the issue, landmark, or how long it has been unresolved (e.g., apartment power outage or broken streetlight)...',
  },
] as const;

/** HTML5 canvas watermarking & sharp forensic frame settings (dual-resolution capture). */
export const WATERMARK_CONFIG = {
  /** Sharp un-watermarked frame sent strictly to Gemini for pixel/moiré/bezel spoof auditing. */
  forensicMaxWidth: 1280,
  forensicJpegQuality: 0.92,
  /** Compressed watermarked thumbnail used for UI preview, WhatsApp download, and localStorage tickets. */
  maxCanvasWidth: 800,
  jpegQuality: 0.7,
  bannerHeightRatio: 0.19,
  minBannerHeightPx: 78,
  maxBannerHeightPx: 112,
  bannerBgColor: 'rgba(15, 23, 42, 0.80)',
  liveBadgeBgColor: '#059669',
  demoBadgeBgColor: '#D97706',
  textPrimaryColor: '#F8FAFC',
  textSecondaryColor: '#CBD5E1',
  liveBadgeText: 'LIVE VERIFIED',
  demoBadgeText: 'DEMO SAMPLE',
} as const;

/** Shareable HTML5 canvas Escalation Notice Card layout and official social tag settings. */
export const ESCALATION_CARD_CONFIG = {
  width: 1080,
  height: 1350,
  bannerTitle: 'NAGARSETU · UNRESOLVED CIVIC SLA ESCALATION',
  fileNamePrefix: 'nagarsetu-escalation-',
  officialHandles: {
    PCMC: '@PCMCIndia',
    'Pune PMC': '@PMCPune',
    MSEDCL: '@MSEDCL',
  } as Record<ResponsibleAuthority, string>,
} as const;

/** Geolocation request options for fresh live coordinate acquisition (no stale cached fix). */
export const GEOLOCATION_CONFIG = {
  enableHighAccuracy: true,
  timeoutMs: 10_000,
  maximumAgeMs: 0,
} as const;

/** Client-side storage keys. */
export const STORAGE_KEYS = {
  complaints: 'nagarsetu_civic_complaints_v1',
  seedInitialized: 'nagarsetu_seed_initialized_v1',
  judgeDemoMode: 'nagarsetu_judge_demo_mode_v1',
  language: 'nagarsetu_lang',
} as const;

/** SLA tier reference defaults used for summary tags and tracker overview. */
export const SLA_TIER_INFO = {
  'Tier 0': {
    label: 'Tier 0 · Immediate Field & Instant Action (MSEDCL)',
    defaultWindowHours: 48,
    escalationNote: 'Direct MSEDCL sub-station lineman, missed call, toll-free, or SMS registration.',
  },
  'Tier 1': {
    label: 'Tier 1 · Official Department, Portal & WhatsApp Dispatch',
    defaultWindowHours: 72,
    escalationNote: 'Official PCMC Smart Sarathi / PMC Care / MSEDCL Web Self Service docket.',
  },
  'Tier 2': {
    label: 'Tier 2 · Ward Officer & Local Nagarsevak',
    defaultWindowHours: 96,
    escalationNote: 'Ward-level administrative & elected corporator intervention.',
  },
  'Tier 3': {
    label: 'Tier 3 · Local MLA (Systemic / Clustered Delay)',
    defaultWindowHours: 192,
    escalationNote: 'Constituency-level escalation for chronic or unresolved breaches.',
  },
} as const;

/**
 * Looks up a configured locality object by its display name.
 *
 * @param name - Locality name such as "Dighi" or "Kothrud".
 * @returns Matching LocalityConfig or undefined if not found.
 */
export function findLocalityByName(name: string): LocalityConfig | undefined {
  return SUPPORTED_LOCALITIES.find(
    (locality) => locality.name.toLowerCase() === name.trim().toLowerCase()
  );
}
