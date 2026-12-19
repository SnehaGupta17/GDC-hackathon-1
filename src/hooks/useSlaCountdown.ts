/**
 * @fileoverview Persisted-Timestamp Live SLA Countdown Hook (No Silent Auto-Jump)
 *
 * Feature Description:
 * Drives a 1-second live ticking countdown calculated directly from persisted
 * `tierStartedAt` and `tierDeadlineAt` timestamps matching each ticket's problem-adaptive
 * SLA window (Fast-Fix, Medium-Repair, or Heavy Civil Work). Immediately halts all
 * interval timers when the ticket enters `awaiting_checkin` or `resolved`. When an
 * active ticket's countdown naturally reaches 0, invokes `onDeadlineReached` to enter
 * the citizen check-in prompt—NEVER silently advancing tiers.
 *
 * Use Cases:
 * 1. Displaying a live tabular countdown on every active ticket in SLA Escalation Tracker.
 * 2. Halting cleanly when awaiting citizen check-in or marked resolved.
 * 3. Triggering the 'awaiting_checkin' transition automatically if remaining time hits 0.
 */

import { useEffect, useRef, useState } from 'react';
import type { CivicComplaintRecord } from '../types/complaint.ts';
import { getActiveTierWindowHours } from '../utils/clusterDetection.ts';

/** Live countdown state returned by useSlaCountdown. */
export interface SlaCountdownState {
  formattedRemaining: string;
  remainingMs: number;
  totalWindowHours: number;
  isAwaitingCheckIn: boolean;
  isResolved: boolean;
  percentElapsed: number;
}

/**
 * Pads a non-negative integer to two digits with a leading zero.
 *
 * @param value - Integer to format.
 * @returns Two-character zero-padded string.
 */
function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

/**
 * Formats a millisecond duration into a compact tabular countdown string.
 *
 * @param durationMs - Milliseconds remaining.
 * @returns Formatted string such as "2d 17h 58m 42s" or "41h 59m 12s".
 */
function formatCountdownDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${padTwo(hours)}h ${padTwo(minutes)}m ${padTwo(seconds)}s`;
  }
  return `${padTwo(hours)}h ${padTwo(minutes)}m ${padTwo(seconds)}s`;
}

/**
 * Computes live countdown metrics strictly from persisted `tierStartedAt` and `tierDeadlineAt`.
 *
 * @param complaint - Tracked civic complaint record.
 * @param nowMs - Current epoch timestamp in milliseconds.
 * @returns Computed SlaCountdownState snapshot.
 */
function computeCountdownSnapshot(
  complaint: CivicComplaintRecord,
  nowMs: number
): SlaCountdownState {
  const isResolved =
    complaint.lifecycleStatus === 'resolved' || complaint.status === 'Resolved';
  const isAwaitingCheckIn = !isResolved && complaint.lifecycleStatus === 'awaiting_checkin';
  const totalWindowHours = getActiveTierWindowHours(complaint);

  const startedMs = Date.parse(
    complaint.tierStartedAt || complaint.tierEnteredAtIso || complaint.createdAtIso
  );
  const safeStartedMs = Number.isNaN(startedMs) ? nowMs : startedMs;

  const parsedDeadlineMs = Date.parse(complaint.tierDeadlineAt || '');
  const safeDeadlineMs = Number.isNaN(parsedDeadlineMs)
    ? safeStartedMs + Math.max(1, totalWindowHours) * 3600 * 1000
    : parsedDeadlineMs;

  const totalWindowMs = Math.max(1000, safeDeadlineMs - safeStartedMs);
  const remainingMs =
    isResolved || isAwaitingCheckIn ? 0 : Math.max(0, safeDeadlineMs - nowMs);
  const elapsedMs = Math.max(0, totalWindowMs - remainingMs);
  const percentElapsed = isResolved
    ? 100
    : isAwaitingCheckIn
      ? 100
      : Math.min(100, Math.round((elapsedMs / totalWindowMs) * 100));

  const formattedRemaining = isResolved
    ? 'Stopped · Resolved'
    : isAwaitingCheckIn
      ? '00h 00m 00s · Check-In Due'
      : remainingMs <= 0
        ? '00h 00m 00s'
        : formatCountdownDuration(remainingMs);

  return {
    formattedRemaining,
    remainingMs,
    totalWindowHours,
    isAwaitingCheckIn,
    isResolved,
    percentElapsed,
  };
}

/**
 * React hook providing a live 1-second SLA countdown from persisted `tierStartedAt` / `tierDeadlineAt`.
 * Stops ticking immediately on `awaiting_checkin` or `resolved`, and calls `onDeadlineReached`
 * when remaining time hits zero on an active ticket.
 *
 * @param complaint - Tracked CivicComplaintRecord.
 * @param onDeadlineReached - Optional callback fired once when active countdown hits 0.
 * @returns Live SlaCountdownState values.
 */
export function useSlaCountdown(
  complaint: CivicComplaintRecord,
  onDeadlineReached?: (ticketId: string) => void
): SlaCountdownState {
  const isStopped =
    complaint.lifecycleStatus === 'resolved' ||
    complaint.lifecycleStatus === 'awaiting_checkin' ||
    complaint.status === 'Resolved';

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const notifiedDeadlineRef = useRef<string | null>(null);

  useEffect(() => {
    if (isStopped) {
      return undefined;
    }

    setNowMs(Date.now());
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isStopped, complaint.tierStartedAt, complaint.tierDeadlineAt, complaint.currentTier]);

  const snapshot = computeCountdownSnapshot(complaint, nowMs);

  // Trigger check-in transition naturally when remainingMs hits 0 (never silent auto-escalation)
  useEffect(() => {
    if (
      !isStopped &&
      snapshot.remainingMs <= 0 &&
      onDeadlineReached &&
      notifiedDeadlineRef.current !== `${complaint.id}:${complaint.tierDeadlineAt}`
    ) {
      notifiedDeadlineRef.current = `${complaint.id}:${complaint.tierDeadlineAt}`;
      onDeadlineReached(complaint.id);
    }
  }, [
    isStopped,
    snapshot.remainingMs,
    onDeadlineReached,
    complaint.id,
    complaint.tierDeadlineAt,
  ]);

  return snapshot;
}
