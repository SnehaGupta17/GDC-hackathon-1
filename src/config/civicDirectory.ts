/**
 * @fileoverview Authority & Escalation Directory Resolver (Backed by Centralized appConfig.ts)
 *
 * Feature Description:
 * Pure helper functions that resolve the authoritative civic agency (MSEDCL, PCMC,
 * or Pune PMC), starting ticket tier ('Tier 0' for Apartment / Home Power Outage,
 * 'Tier 1' for all municipal issues), and full 4-tier escalation directory strictly
 * from the single centralized configuration file (/src/config/appConfig.ts).
 *
 * Use Cases:
 * 1. Routing Apartment / Home Power Outage to MSEDCL starting at Tier 0 with instant helplines.
 * 2. Routing Streetlight Issue and all municipal categories to PCMC or PMC starting at Tier 1.
 * 3. Re-exporting centralized category and SLA schedule tables for callers.
 */

import type {
  AuthorityEscalationMap,
  CivicIssueCategory,
  ResponsibleAuthority,
  SlaSchedule,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import {
  CATEGORY_ROUTING_TEMPLATES,
  CATEGORY_SLA_SCHEDULES,
  CIVIC_ISSUE_CATEGORIES,
  LOCALITY_OFFICIALS_DIRECTORY,
  OFFICIAL_PORTALS_AND_HELPLINES,
  findLocalityByName,
} from './appConfig.ts';

export { CATEGORY_SLA_SCHEDULES, CIVIC_ISSUE_CATEGORIES };

/**
 * Resolves the authoritative civic agency (MSEDCL, PCMC, or Pune PMC) from locality + category.
 * Apartment / Home Power Outage always routes to MSEDCL; Dighi/Bhosari/Hinjewadi route to PCMC;
 * Shivajinagar/Kothrud/Wadgaon Sheri route to Pune PMC (including Streetlight Issue).
 *
 * @param localityName - Selected Pune or PCMC locality name.
 * @param category - Classified civic issue category.
 * @returns ResponsibleAuthority identifier.
 */
export function resolveResponsibleAuthority(
  localityName: string,
  category: CivicIssueCategory
): ResponsibleAuthority {
  logFunctionCall('civicDirectory', 'resolveResponsibleAuthority', {
    localityName,
    category,
  });

  if (category === 'Apartment / Home Power Outage') {
    return 'MSEDCL';
  }
  const locality = findLocalityByName(localityName);
  return locality?.municipalBody === 'PCMC' ? 'PCMC' : 'Pune PMC';
}

/**
 * Resolves the initial active SLA tier for a newly verified civic ticket:
 * - 'Tier 0' for MSEDCL Apartment / Home Power Outage
 * - 'Tier 1' for all PCMC / PMC Municipal issues
 *
 * @param category - Classified CivicIssueCategory.
 * @returns Initial tier ('Tier 0' | 'Tier 1').
 */
export function resolveStartingTierForCategory(
  category: CivicIssueCategory
): 'Tier 0' | 'Tier 1' {
  return category === 'Apartment / Home Power Outage' ? 'Tier 0' : 'Tier 1';
}

/**
 * Builds the complete 4-tier SLA schedule and authority/portal action directory from
 * the centralized /src/config/appConfig.ts tables.
 *
 * @param localityName - Selected Pune or PCMC locality name.
 * @param category - Classified CivicIssueCategory.
 * @returns Matched responsibleAuthority, startingTier, SlaSchedule, and AuthorityEscalationMap.
 */
export function buildEscalationDirectoryForComplaint(
  localityName: string,
  category: CivicIssueCategory
): {
  responsibleAuthority: ResponsibleAuthority;
  startingTier: 'Tier 0' | 'Tier 1';
  slaSchedule: SlaSchedule;
  authorityMap: AuthorityEscalationMap;
} {
  logFunctionCall('civicDirectory', 'buildEscalationDirectoryForComplaint', {
    localityName,
    category,
  });

  const responsibleAuthority = resolveResponsibleAuthority(localityName, category);
  const startingTier = resolveStartingTierForCategory(category);
  const slaSchedule = CATEGORY_SLA_SCHEDULES[category];
  const template = CATEGORY_ROUTING_TEMPLATES[category];
  const localityConfig = findLocalityByName(localityName);
  const resolvedLocalityName = localityConfig?.name ?? localityName;
  const officials =
    LOCALITY_OFFICIALS_DIRECTORY[resolvedLocalityName] ??
    LOCALITY_OFFICIALS_DIRECTORY.Shivajinagar;

  const portalDropdownCategory = template.portalDropdownByAuthority[responsibleAuthority];
  const departmentName = template.departmentByAuthority[responsibleAuthority];
  const isMsedcl = responsibleAuthority === 'MSEDCL';
  const isPmc = responsibleAuthority === 'Pune PMC';
  const isPcmc = responsibleAuthority === 'PCMC';

  const msedclCfg = OFFICIAL_PORTALS_AND_HELPLINES.MSEDCL;
  const pcmcCfg = OFFICIAL_PORTALS_AND_HELPLINES.PCMC;
  const pmcCfg = OFFICIAL_PORTALS_AND_HELPLINES['Pune PMC'];

  const portal = isMsedcl ? msedclCfg : isPcmc ? pcmcCfg : pmcCfg;

  const authorityMap: AuthorityEscalationMap = {
    tier0: {
      applicableForIssue: template.hasTier0FieldContact && isMsedcl,
      name: template.technicianName,
      role: `${template.technicianRole} · ${resolvedLocalityName}`,
      phoneDisplay: template.technicianPhoneDisplay,
      phoneTelHref: template.technicianTelHref,
      isSamplePlaceholder: true,
      slaWindowLabel: slaSchedule.tiers.tier0.windowLabel,
      actionGoal: slaSchedule.tiers.tier0.milestoneLabel,
      msedclInstantActions: isMsedcl
        ? {
            missedCallTelHref: msedclCfg.missedCallTelHref,
            missedCallDisplay: msedclCfg.missedCallDisplay,
            missedCallNote: msedclCfg.missedCallNote,
            tollFreePrimaryTelHref: msedclCfg.tollFreePrimaryTelHref,
            tollFreePrimaryDisplay: msedclCfg.tollFreePrimaryDisplay,
            tollFreeAlternates: msedclCfg.tollFreeAlternates,
            smsHref: msedclCfg.smsHref,
            smsNumber: msedclCfg.smsNumber,
            smsBodyTemplate: msedclCfg.smsBodyTemplate,
            smsHelperNote: msedclCfg.smsHelperNote,
          }
        : undefined,
    },
    tier1: {
      authority: responsibleAuthority,
      departmentName,
      portalName: portal.portalName,
      portalUrl: portal.portalUrl,
      portalCategoryToSelect: portalDropdownCategory,
      portalInstructions: `Open ${portal.portalName}, select "${portalDropdownCategory}", attach your downloaded watermarked photo, and paste the official complaint draft below.`,
      whatsappNumber: portal.whatsappNumber,
      whatsappLabel: portal.whatsappLabel,
      whatsappReminderNote: isPcmc
        ? pcmcCfg.whatsappReminderNote
        : isPmc
          ? pmcCfg.whatsappReminderNote
          : undefined,
      includeDownloadPhotoAction: isPmc,
      tollFreeTelHref: isPmc ? pmcCfg.tollFreeTelHref : undefined,
      tollFreeDisplay: isPmc ? pmcCfg.tollFreeDisplay : undefined,
      officialEmail: template.emailByAuthority[responsibleAuthority] || portal.baseEmail,
      emailSubjectPrefix: `[NagarSetu Verified] ${category} — ${resolvedLocalityName}`,
      slaWindowLabel: slaSchedule.tiers.tier1.windowLabel,
      jurisdictionNote:
        resolvedLocalityName === 'Hinjewadi' && !isMsedcl
          ? localityConfig?.wardOfficeNote
          : undefined,
    },
    tier2: {
      wardOfficerName: officials.wardOfficerName,
      nagarsevakName: officials.nagarsevakName,
      wardOfficeDetails: officials.wardOfficeDetails,
      phoneDisplay: officials.wardPhoneDisplay,
      officialEmail: officials.wardEmail,
      slaWindowLabel: slaSchedule.tiers.tier2.windowLabel,
    },
    tier3: {
      mlaName: officials.mlaName,
      constituency: officials.constituency,
      officeDetails: officials.mlaOfficeDetails,
      phoneDisplay: officials.mlaPhoneDisplay,
      officialEmail: officials.mlaEmail,
      triggerLabel: `${slaSchedule.tiers.tier3.windowLabel} — ${slaSchedule.tiers.tier3.milestoneLabel}`,
    },
  };

  return {
    responsibleAuthority,
    startingTier,
    slaSchedule,
    authorityMap,
  };
}
