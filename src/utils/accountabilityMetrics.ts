/**
 * @fileoverview Pure Civic Accountability Summary Metrics Calculator
 *
 * Feature Description:
 * Computes live dashboard statistics for the top 3-card Civic Accountability Summary
 * Strip in the 'SLA Escalation Tracker' tab:
 * 1. Resolution Score: Total Resolved vs. Active Open Tickets plus formatted average
 *    resolution duration once at least 1 ticket has been resolved.
 * 2. Tier Breakdown: Live active (unresolved) ticket counts across Tier 0, Tier 1,
 *    Tier 2, and Tier 3.
 * 3. Ward Hotspot Alert: Detects whenever 2 or more unresolved tickets share the same
 *    ward/locality, surfacing affected wards ready for a Tier 3 MLA Dossier.
 *
 * Use Cases:
 * 1. Feeding live KPI cards at the top of SlaTrackerView without duplicating logic in JSX.
 * 2. Formatting elapsed resolution durations cleanly in minutes, hours/minutes, or days.
 */

import { findLocalityByName } from '../config/appConfig.ts';
import type {
  CivicComplaintRecord,
  EscalationTierLevel,
} from '../types/complaint.ts';
import {
  detectDuplicateClusters,
  isTicketResolved,
} from './clusterDetection.ts';
import { logFunctionCall } from './logger.ts';

/** Single hotspot ward with 2 or more unresolved active tickets. */
export interface WardHotspotItem {
  localityName: string;
  wardLabel: string;
  activeCount: number;
}

/** Complete computed metrics for the 3-card Civic Accountability Summary Strip. */
export interface AccountabilitySummaryMetrics {
  totalTickets: number;
  resolvedCount: number;
  activeCount: number;
  averageResolutionMs: number | null;
  averageResolutionLabel: string | null;
  activeTierCounts: Record<EscalationTierLevel, number>;
  wardHotspots: WardHotspotItem[];
}

/**
 * Formats a duration in milliseconds into a crisp human-readable resolution time string
 * (minutes, hours/minutes, or days/hours).
 *
 * @param durationMs - Average resolution time in milliseconds.
 * @returns Formatted duration label such as "18m", "2h 15m", or "1d 4h".
 */
export function formatAverageResolutionDuration(durationMs: number): string {
  const safeMs = Math.max(60_000, durationMs);
  const totalMinutes = Math.round(safeMs / 60_000);

  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }

  const totalHours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;

  if (totalHours < 24) {
    return remainingMinutes > 0
      ? `${totalHours}h ${remainingMinutes}m`
      : `${totalHours}h`;
  }

  const days = Math.floor(totalHours / 24);
  const remainingHours = totalHours % 24;
  return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
}

/**
 * Computes Resolution Score, active Tier 0–3 Breakdown, and Ward Hotspot Alert metrics
 * from the persisted citizen complaint list.
 *
 * @param complaints - All tracked civic grievance tickets.
 * @returns AccountabilitySummaryMetrics for the top summary strip.
 */
export function computeAccountabilitySummary(
  complaints: CivicComplaintRecord[]
): AccountabilitySummaryMetrics {
  logFunctionCall('accountabilityMetrics', 'computeAccountabilitySummary', {
    totalComplaints: complaints.length,
  });

  const activeTierCounts: Record<EscalationTierLevel, number> = {
    'Tier 0': 0,
    'Tier 1': 0,
    'Tier 2': 0,
    'Tier 3': 0,
  };

  let resolvedCount = 0;
  let activeCount = 0;
  const resolutionDurationsMs: number[] = [];

  for (const ticket of complaints) {
    if (isTicketResolved(ticket)) {
      resolvedCount += 1;
      const startMs = Date.parse(ticket.createdAtIso);
      const endMs = Date.parse(ticket.resolvedAtIso || '');
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        resolutionDurationsMs.push(endMs - startMs);
      } else {
        // Fallback minimum duration if legacy resolved record lacked resolvedAtIso
        resolutionDurationsMs.push(60_000);
      }
    } else {
      activeCount += 1;
      const tier = ticket.currentTier ?? 'Tier 1';
      if (tier in activeTierCounts) {
        activeTierCounts[tier] += 1;
      }
    }
  }

  let averageResolutionMs: number | null = null;
  let averageResolutionLabel: string | null = null;
  if (resolvedCount > 0 && resolutionDurationsMs.length > 0) {
    const sum = resolutionDurationsMs.reduce((acc, value) => acc + value, 0);
    averageResolutionMs = sum / resolutionDurationsMs.length;
    averageResolutionLabel = formatAverageResolutionDuration(averageResolutionMs);
  }

  const { clusters } = detectDuplicateClusters(complaints);
  const wardHotspots: WardHotspotItem[] = clusters.map((cluster) => {
    const locConfig = findLocalityByName(cluster.localityName);
    return {
      localityName: cluster.localityName,
      wardLabel: locConfig?.wardLabel || cluster.localityName,
      activeCount: cluster.count,
    };
  });

  return {
    totalTickets: complaints.length,
    resolvedCount,
    activeCount,
    averageResolutionMs,
    averageResolutionLabel,
    activeTierCounts,
    wardHotspots,
  };
}
