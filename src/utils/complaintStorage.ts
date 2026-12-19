/**
 * @fileoverview LocalStorage Persistence & First-Load Seed Helpers for Civic Complaints
 *
 * Feature Description:
 * Manages reading, saving, hydrating, normalizing, and seeding civic complaint records
 * in browser localStorage. Seeds 1 realistic open sample ticket in Dighi Ward (PCMC)
 * starting at Tier 1 (Official PCMC Portal & WhatsApp) on first load, and cleanly
 * upgrades any previously stored records to include persisted lifecycleStatus,
 * tierStartedAt, tierDeadlineAt, passedTiers, and refreshed verified authority mappings.
 *
 * Use Cases:
 * 1. Hydrating React state on initial page load with saved + seeded complaints.
 * 2. Persisting newly verified grievances, check-in states, tier transitions, escalation
 *    notices, and citizen resolution notes across reloads.
 * 3. Safely upgrading any older stored tickets missing newer lifecycle fields.
 */

import { STORAGE_KEYS } from '../config/appConfig.ts';
import { buildEscalationDirectoryForComplaint } from '../config/civicDirectory.ts';
import type {
  CivicComplaintRecord,
  EscalationTierLevel,
  TicketLifecycleStatus,
} from '../types/complaint.ts';
import {
  computeTierDeadlineIso,
  getTierWindowHoursFromSchedule,
} from './clusterDetection.ts';
import { logFunctionCall } from './logger.ts';
import { createDighiSampleSeedTicket } from './sampleSeedTicket.ts';

/**
 * Generates a readable NagarSetu ticket reference ID (e.g., NS-2026-4821).
 *
 * @returns Unique ticket ID string.
 */
export function generateComplaintTicketId(): string {
  const year = new Date().getFullYear();
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const id = `NS-${year}-${randomSuffix}`;
  logFunctionCall('complaintStorage', 'generateComplaintTicketId', { id });
  return id;
}

/**
 * Normalizes a stored complaint record so older localStorage entries safely include
 * lifecycleStatus, tierStartedAt, tierDeadlineAt, passedTiers, resolutionNote, and
 * up-to-date verified authority/portal metadata.
 *
 * @param item - Raw deserialized complaint object.
 * @returns Fully normalized CivicComplaintRecord.
 */
function normalizeStoredRecord(item: Partial<CivicComplaintRecord>): CivicComplaintRecord {
  const createdAt = item.createdAtIso || new Date().toISOString();
  let normalizedRouting = item.routing ?? null;

  if (normalizedRouting) {
    const rawCat = String(normalizedRouting.issueCategory);
    const migratedCat =
      rawCat === 'Electricity / Power Cut'
        ? 'Apartment / Home Power Outage'
        : rawCat === 'Streetlights'
          ? 'Streetlight Issue'
          : normalizedRouting.issueCategory;

    const refreshedDir = buildEscalationDirectoryForComplaint(
      item.localityName || 'Shivajinagar',
      migratedCat
    );

    normalizedRouting = {
      ...normalizedRouting,
      issueCategory: migratedCat,
      responsibleAuthority: refreshedDir.responsibleAuthority,
      startingTier: refreshedDir.startingTier,
      slaSchedule: refreshedDir.slaSchedule,
      authorityMap: refreshedDir.authorityMap,
    };
  }

  // Upgrade older un-escalated Dighi municipal seed ticket from Tier 0 -> Tier 1 cleanly
  let currentTier: EscalationTierLevel =
    item.currentTier ?? normalizedRouting?.startingTier ?? 'Tier 1';
  if (
    item.isSeedSample &&
    currentTier === 'Tier 0' &&
    (!Array.isArray(item.escalationLetters) || item.escalationLetters.length === 0)
  ) {
    currentTier = 'Tier 1';
  }

  const lifecycleStatus: TicketLifecycleStatus =
    item.lifecycleStatus ??
    (item.status === 'Resolved' ? 'resolved' : 'active');

  const tierStartedAt = item.tierStartedAt ?? item.tierEnteredAtIso ?? createdAt;
  const windowHours = normalizedRouting
    ? getTierWindowHoursFromSchedule(normalizedRouting.slaSchedule, currentTier)
    : 72;
  const tierDeadlineAt =
    item.tierDeadlineAt ?? computeTierDeadlineIso(tierStartedAt, windowHours);

  const defaultPassedTiers: EscalationTierLevel[] = [];
  if (Array.isArray(item.passedTiers)) {
    defaultPassedTiers.push(...item.passedTiers);
  } else {
    const startingTier = normalizedRouting?.startingTier ?? 'Tier 1';
    const fullOrder: EscalationTierLevel[] =
      startingTier === 'Tier 0'
        ? ['Tier 0', 'Tier 1', 'Tier 2', 'Tier 3']
        : ['Tier 1', 'Tier 2', 'Tier 3'];
    const activeIdx = fullOrder.indexOf(currentTier);
    if (activeIdx > 0) {
      defaultPassedTiers.push(...fullOrder.slice(0, activeIdx));
    }
  }

  return {
    ...(item as CivicComplaintRecord),
    routing: normalizedRouting,
    status: lifecycleStatus === 'resolved' ? 'Resolved' : (item.status ?? 'Verified & Routed'),
    lifecycleStatus,
    currentTier,
    passedTiers: defaultPassedTiers,
    tierStartedAt,
    tierDeadlineAt,
    tierEnteredAtIso: tierStartedAt,
    simulatedElapsedHours:
      typeof item.simulatedElapsedHours === 'number' && Number.isFinite(item.simulatedElapsedHours)
        ? item.simulatedElapsedHours
        : 0,
    escalationLetters: Array.isArray(item.escalationLetters) ? item.escalationLetters : [],
  };
}

/**
 * Loads all saved civic complaint records from localStorage, seeding 1 realistic open
 * Dighi Ward sample ticket (starting at Tier 1) on very first visit.
 *
 * @returns Array of CivicComplaintRecord items sorted newest-first.
 */
export function loadStoredComplaints(): CivicComplaintRecord[] {
  logFunctionCall('complaintStorage', 'loadStoredComplaints');
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.complaints);
    const hasSeededBefore = window.localStorage.getItem(STORAGE_KEYS.seedInitialized) === 'true';

    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const normalized = (parsed as Partial<CivicComplaintRecord>[]).map(normalizeStoredRecord);
        if (normalized.length === 0 && !hasSeededBefore) {
          const seed = createDighiSampleSeedTicket();
          window.localStorage.setItem(STORAGE_KEYS.seedInitialized, 'true');
          saveStoredComplaints([seed]);
          return [seed];
        }
        return normalized;
      }
    }

    if (!hasSeededBefore) {
      const seed = createDighiSampleSeedTicket();
      window.localStorage.setItem(STORAGE_KEYS.seedInitialized, 'true');
      saveStoredComplaints([seed]);
      return [seed];
    }

    return [];
  } catch (error) {
    console.warn('[WARN][complaintStorage] Failed to load stored complaints:', error);
    return [createDighiSampleSeedTicket()];
  }
}

/**
 * Persists the current array of civic complaint records into localStorage.
 * Automatically trims oldest entries if browser storage quota is exceeded.
 *
 * @param complaints - Full list of complaints to store.
 * @returns True if persistence succeeded, false if storage was unavailable.
 */
export function saveStoredComplaints(complaints: CivicComplaintRecord[]): boolean {
  logFunctionCall('complaintStorage', 'saveStoredComplaints', {
    count: complaints.length,
  });

  try {
    window.localStorage.setItem(STORAGE_KEYS.complaints, JSON.stringify(complaints));
    return true;
  } catch (error) {
    if (complaints.length > 10) {
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.complaints,
          JSON.stringify(complaints.slice(0, 10))
        );
        return true;
      } catch {
        console.warn('[WARN][complaintStorage] Storage quota exceeded:', error);
      }
    }
    return false;
  }
}
