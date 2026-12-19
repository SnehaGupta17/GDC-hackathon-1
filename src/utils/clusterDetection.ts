/**
 * @fileoverview Active Duplicate Locality Cluster Detection & SLA Escalation Helpers
 *
 * Feature Description:
 * Analyzes tracked civic tickets to detect duplicate/clustered grievances whenever 2 or
 * more ACTIVE (unresolved) tickets exist in the same Pune/PCMC locality, and provides pure
 * SLA lifecycle helpers (deadline computation from persisted timestamps, next tier lookup,
 * active tier window hours, cumulative elapsed hours, and prior unresolved tier history)
 * shared across the Report Issue result card and SLA Escalation Tracker dashboard.
 *
 * Use Cases:
 * 1. Flagging 'Detect Duplicate Cluster' banners whenever 2+ active tickets share an area.
 * 2. Calculating persisted tierDeadlineAt timestamps for problem-adaptive SLA windows.
 * 3. Computing exact elapsed SLA hours/days and missed-SLA history when escalating or
 *    drafting a Tier 3 Final Public / MLA Reminder.
 */

import { CATEGORY_SLA_SCHEDULES } from '../config/civicDirectory.ts';
import type {
  CivicComplaintRecord,
  EscalationTierLevel,
  SlaSchedule,
} from '../types/complaint.ts';
import { logFunctionCall } from './logger.ts';

/** Detected duplicate cluster summary for a Pune/PCMC locality (active unresolved tickets only). */
export interface LocalityClusterInfo {
  localityName: string;
  count: number;
  openCount: number;
  ticketIds: string[];
}

/**
 * Checks whether a civic complaint ticket is currently resolved.
 *
 * @param complaint - Tracked civic complaint record.
 * @returns True if resolved.
 */
export function isTicketResolved(complaint: CivicComplaintRecord): boolean {
  return complaint.lifecycleStatus === 'resolved' || complaint.status === 'Resolved';
}

/**
 * Detects localities with 2 or more ACTIVE (unresolved) civic tickets (Duplicate Clusters).
 *
 * @param complaints - All tracked civic complaint records.
 * @returns Map keyed by lowercase locality name plus sorted array of detected active clusters.
 */
export function detectDuplicateClusters(complaints: CivicComplaintRecord[]): {
  clusterByLocalityKey: Record<string, LocalityClusterInfo>;
  clusters: LocalityClusterInfo[];
} {
  logFunctionCall('clusterDetection', 'detectDuplicateClusters', {
    totalComplaints: complaints.length,
  });

  const grouped: Record<string, LocalityClusterInfo> = {};

  for (const item of complaints) {
    if (isTicketResolved(item)) {
      continue;
    }

    const key = item.localityName.trim().toLowerCase();
    if (!key) continue;

    if (!grouped[key]) {
      grouped[key] = {
        localityName: item.localityName.trim(),
        count: 0,
        openCount: 0,
        ticketIds: [],
      };
    }
    grouped[key].count += 1;
    grouped[key].openCount += 1;
    grouped[key].ticketIds.push(item.id);
  }

  const clusterByLocalityKey: Record<string, LocalityClusterInfo> = {};
  const clusters: LocalityClusterInfo[] = [];

  for (const [key, info] of Object.entries(grouped)) {
    if (info.count >= 2) {
      clusterByLocalityKey[key] = info;
      clusters.push(info);
    }
  }

  clusters.sort((a, b) => b.count - a.count);

  return { clusterByLocalityKey, clusters };
}

/**
 * Resolves the SlaSchedule for a complaint (using routing schedule or safe default).
 *
 * @param complaint - Tracked civic complaint record.
 * @returns Matching SlaSchedule object.
 */
export function getTicketSlaSchedule(complaint: CivicComplaintRecord): SlaSchedule {
  if (complaint.routing?.slaSchedule) {
    return complaint.routing.slaSchedule;
  }
  return CATEGORY_SLA_SCHEDULES['Solid Waste / Garbage'];
}

/**
 * Returns the next escalation tier one step ahead, or null if already at Tier 3.
 *
 * @param currentTier - Ticket's current EscalationTierLevel.
 * @returns Next tier ('Tier 1' | 'Tier 2' | 'Tier 3') or null.
 */
export function getNextEscalationTier(
  currentTier: EscalationTierLevel
): 'Tier 1' | 'Tier 2' | 'Tier 3' | null {
  switch (currentTier) {
    case 'Tier 0':
      return 'Tier 1';
    case 'Tier 1':
      return 'Tier 2';
    case 'Tier 2':
      return 'Tier 3';
    default:
      return null;
  }
}

/**
 * Returns the SLA window duration in hours for a specific tier of a schedule.
 *
 * @param schedule - Problem-adaptive SlaSchedule.
 * @param tier - Escalation tier level.
 * @returns Window duration in hours.
 */
export function getTierWindowHoursFromSchedule(
  schedule: SlaSchedule,
  tier: EscalationTierLevel
): number {
  switch (tier) {
    case 'Tier 0':
      return schedule.tiers.tier0.windowHours;
    case 'Tier 1':
      return schedule.tiers.tier1.windowHours;
    case 'Tier 2':
      return schedule.tiers.tier2.windowHours;
    case 'Tier 3':
      return schedule.tiers.tier3.windowHours;
  }
}

/**
 * Returns the active SLA window in hours for the ticket's current tier.
 *
 * @param complaint - Tracked civic complaint record.
 * @returns Window duration in hours (e.g., 48 for Tier 0, 72/120/168 for Tier 1).
 */
export function getActiveTierWindowHours(complaint: CivicComplaintRecord): number {
  const schedule = getTicketSlaSchedule(complaint);
  return getTierWindowHoursFromSchedule(schedule, complaint.currentTier);
}

/**
 * Computes the persisted ISO deadline timestamp by adding SLA window hours to tierStartedAt.
 *
 * @param startedAtIso - ISO timestamp when the tier became active.
 * @param windowHours - SLA window duration in hours.
 * @returns ISO deadline timestamp string.
 */
export function computeTierDeadlineIso(startedAtIso: string, windowHours: number): string {
  const startMs = Date.parse(startedAtIso);
  const safeStartMs = Number.isNaN(startMs) ? Date.now() : startMs;
  return new Date(safeStartMs + Math.max(1, windowHours) * 3600 * 1000).toISOString();
}

/**
 * Formats cumulative elapsed hours cleanly as both hours and days (e.g. "120 hrs (5 days)").
 *
 * @param totalHours - Elapsed hours integer.
 * @returns Readable elapsed duration label.
 */
export function formatElapsedHoursLabel(totalHours: number): string {
  const safeHours = Math.max(1, Math.round(totalHours));
  if (safeHours < 24) {
    return `${safeHours} hrs`;
  }
  const days = (safeHours / 24).toFixed(1).replace(/\.0$/, '');
  return `${safeHours} hrs (${days} ${days === '1' ? 'day' : 'days'})`;
}

/**
 * Formats GPS coordinates on a ticket record into a readable location string or "Manual Locality".
 *
 * @param complaint - Tracked civic complaint record.
 * @returns Formatted GPS string for Gemini escalation notices.
 */
export function formatTicketCoordinatesText(complaint: CivicComplaintRecord): string {
  if (
    complaint.coordinates &&
    Number.isFinite(complaint.coordinates.latitude) &&
    Number.isFinite(complaint.coordinates.longitude)
  ) {
    const lat = Math.abs(complaint.coordinates.latitude).toFixed(5);
    const lng = Math.abs(complaint.coordinates.longitude).toFixed(5);
    return `${lat}° ${complaint.coordinates.latitude >= 0 ? 'N' : 'S'}, ${lng}° ${
      complaint.coordinates.longitude >= 0 ? 'E' : 'W'
    }`;
  }
  return 'Manual Locality';
}

/**
 * Builds the exact elapsed hours and list of missed SLA deadlines / prior unresolved steps
 * when escalating to targetTier (or drafting a final Tier 3 Public / MLA Reminder).
 *
 * @param complaint - Open civic complaint record.
 * @param targetTier - Target escalation tier ('Tier 1' | 'Tier 2' | 'Tier 3').
 * @param isFinalReminder - True when Tier 3 deadline itself ended and a final reminder is drafted.
 * @returns Cumulative elapsedHours, elapsedLabel, and priorUnresolvedSteps list.
 */
export function computeBreachEscalationContext(
  complaint: CivicComplaintRecord,
  targetTier: 'Tier 1' | 'Tier 2' | 'Tier 3',
  isFinalReminder = false
): {
  elapsedHours: number;
  elapsedLabel: string;
  priorUnresolvedSteps: string[];
} {
  const schedule = getTicketSlaSchedule(complaint);
  const authorityMap = complaint.routing?.authorityMap;
  const startedAtTier1 =
    complaint.routing?.startingTier === 'Tier 1' &&
    complaint.currentTier !== 'Tier 0' &&
    !complaint.passedTiers.includes('Tier 0');

  const priorUnresolvedSteps: string[] = [];
  let cumulativeHours = 0;

  if (!startedAtTier1) {
    cumulativeHours += schedule.tiers.tier0.windowHours;
    priorUnresolvedSteps.push(
      `Tier 0 (${schedule.tiers.tier0.windowLabel} — ${authorityMap?.tier0.role ?? 'MSEDCL Field Team'}): ${schedule.tiers.tier0.milestoneLabel} missed SLA deadline without resolution.`
    );
  }

  if (targetTier === 'Tier 2' || targetTier === 'Tier 3') {
    cumulativeHours += schedule.tiers.tier1.windowHours;
    priorUnresolvedSteps.push(
      `Tier 1 (${schedule.tiers.tier1.windowLabel} — ${authorityMap?.tier1.departmentName ?? 'Official Municipal Department'} via ${authorityMap?.tier1.portalName ?? 'Official Portal'}): ${schedule.tiers.tier1.milestoneLabel} missed SLA deadline.`
    );
  }

  if (targetTier === 'Tier 3') {
    cumulativeHours += schedule.tiers.tier2.windowHours;
    priorUnresolvedSteps.push(
      `Tier 2 (${schedule.tiers.tier2.windowLabel} — ${authorityMap?.tier2.wardOfficerName ?? 'Ward Officer'} & ${authorityMap?.tier2.nagarsevakName ?? 'Local Nagarsevak'}): ${schedule.tiers.tier2.milestoneLabel} expired with issue still open.`
    );
  }

  if (isFinalReminder) {
    cumulativeHours += 72;
    priorUnresolvedSteps.push(
      `Tier 3 (${schedule.tiers.tier3.windowLabel} — ${authorityMap?.tier3.mlaName ?? 'Local MLA Office'}): Final constituency SLA deadline expired without citizen-confirmed closure.`
    );
  }

  const elapsedHours = Math.max(cumulativeHours, complaint.simulatedElapsedHours || 0);
  const elapsedLabel = formatElapsedHoursLabel(elapsedHours);

  return {
    elapsedHours,
    elapsedLabel,
    priorUnresolvedSteps,
  };
}
