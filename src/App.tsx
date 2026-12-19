/**
 * @fileoverview Root Application Shell for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Coordinates top-level navigation between the 'Report Issue' and 'SLA Escalation Tracker'
 * tabs, manages persistent complaint lifecycle state synchronized with browser localStorage
 * (tier transitions, persisted tierStartedAt/tierDeadlineAt timestamps, awaiting_checkin
 * prompts, citizen resolution notes, and generated escalation notices), and controls the
 * discrete 'Judge Demo Mode (Sample Upload)' toggle (OFF by default).
 *
 * Use Cases:
 * 1. Hydrating saved & seeded Pune/PCMC civic grievances from localStorage on initial load.
 * 2. Persisting citizen-confirmed check-ins, unlocked tier transitions, escalation notices,
 *    and early/post-deadline resolution notes across page refreshes.
 * 3. Ensuring live camera tracks shut down cleanly whenever switching to the Tracker tab.
 */

import { useCallback, useEffect, useState } from 'react';
import { AppFooter } from './components/AppFooter.tsx';
import { AppHeader } from './components/AppHeader.tsx';
import { MobileTabBar } from './components/MobileTabBar.tsx';
import { ReportIssueView } from './components/ReportIssueView.tsx';
import { SlaTrackerView } from './components/SlaTrackerView.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import type {
  ActiveTab,
  CivicComplaintRecord,
  EscalationLetterRecord,
} from './types/complaint.ts';
import {
  computeTierDeadlineIso,
  getTicketSlaSchedule,
  getTierWindowHoursFromSchedule,
  isTicketResolved,
} from './utils/clusterDetection.ts';
import {
  loadStoredComplaints,
  saveStoredComplaints,
} from './utils/complaintStorage.ts';
import { logFunctionCall } from './utils/logger.ts';

/**
 * Root React component for the NagarSetu civic grievance web application.
 */
export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('report');
  const [isJudgeDemoMode, setIsJudgeDemoMode] = useState<boolean>(false);
  const [complaints, setComplaints] = useState<CivicComplaintRecord[]>(() =>
    loadStoredComplaints()
  );

  // Sync all complaint lifecycle updates cleanly to localStorage
  useEffect(() => {
    saveStoredComplaints(complaints);
  }, [complaints]);

  const activeComplaintCount = complaints.filter((item) => !isTicketResolved(item)).length;

  /**
   * Switches active navigation tab and scrolls to top smoothly.
   *
   * @param nextTab - Target navigation tab ('report' | 'tracker').
   */
  const handleTabChange = useCallback((nextTab: ActiveTab) => {
    logFunctionCall('App', 'handleTabChange', { nextTab });
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  /**
   * Prepends a newly submitted civic grievance record so it appears immediately in the tracker.
   *
   * @param newRecord - Newly verified or fallback-saved CivicComplaintRecord.
   */
  const handleComplaintSubmitted = useCallback((newRecord: CivicComplaintRecord) => {
    logFunctionCall('App', 'handleComplaintSubmitted', {
      id: newRecord.id,
      status: newRecord.status,
      startingTier: newRecord.currentTier,
      authority: newRecord.routing?.responsibleAuthority ?? 'Unassigned',
    });
    setComplaints((prev) => [newRecord, ...prev]);
  }, []);

  /**
   * Transitions an active ticket to persisted `awaiting_checkin` state when its SLA
   * countdown reaches 0 or the user clicks 'Simulate SLA Deadline Reached' (no silent jump).
   *
   * @param ticketId - Ticket ID whose active tier deadline has ended.
   */
  const handleDeadlineReached = useCallback((ticketId: string) => {
    logFunctionCall('App', 'handleDeadlineReached', { ticketId });
    const nowIso = new Date().toISOString();
    setComplaints((prev) =>
      prev.map((item) => {
        if (item.id !== ticketId || isTicketResolved(item)) {
          return item;
        }
        return {
          ...item,
          lifecycleStatus: 'awaiting_checkin',
          status: 'SLA Escalation Ready',
          tierDeadlineAt: nowIso,
        };
      })
    );
  }, []);

  /**
   * Unlocks the next tier after explicit citizen check-in confirmation ('No, Escalate to Tier [Next]'),
   * marks the previous tier in `passedTiers`, resets `tierStartedAt` and `tierDeadlineAt`, and
   * persists immediately so upstream API failures never revert tier progression.
   *
   * @param ticketId - Ticket ID being escalated.
   * @param nextTier - Next tier to unlock ('Tier 1' | 'Tier 2' | 'Tier 3').
   * @param elapsedHours - Cumulative elapsed SLA hours.
   */
  const handleUnlockNextTier = useCallback(
    (
      ticketId: string,
      nextTier: 'Tier 1' | 'Tier 2' | 'Tier 3',
      elapsedHours: number
    ) => {
      logFunctionCall('App', 'handleUnlockNextTier', {
        ticketId,
        nextTier,
        elapsedHours,
      });

      const nowIso = new Date().toISOString();
      setComplaints((prev) =>
        prev.map((item) => {
          if (item.id !== ticketId || isTicketResolved(item)) {
            return item;
          }
          const schedule = getTicketSlaSchedule(item);
          const nextWindowHours = getTierWindowHoursFromSchedule(schedule, nextTier);
          const nextDeadlineAt = computeTierDeadlineIso(nowIso, nextWindowHours);
          const nextPassedTiers = item.passedTiers.includes(item.currentTier)
            ? item.passedTiers
            : [...item.passedTiers, item.currentTier];

          return {
            ...item,
            currentTier: nextTier,
            passedTiers: nextPassedTiers,
            lifecycleStatus: 'active',
            status: 'SLA Escalation Ready',
            tierStartedAt: nowIso,
            tierDeadlineAt: nextDeadlineAt,
            tierEnteredAtIso: nowIso,
            simulatedElapsedHours: elapsedHours,
          };
        })
      );
    },
    []
  );

  /**
   * Resumes Tier 3 active monitoring after citizen requests a Final Public / MLA Reminder,
   * restarting the persisted Tier 3 follow-up window without inventing a Tier 4.
   *
   * @param ticketId - Ticket ID at Tier 3.
   * @param elapsedHours - Cumulative elapsed hours including Tier 3 breach.
   */
  const handleResumeTier3AfterReminder = useCallback(
    (ticketId: string, elapsedHours: number) => {
      logFunctionCall('App', 'handleResumeTier3AfterReminder', {
        ticketId,
        elapsedHours,
      });

      const nowIso = new Date().toISOString();
      setComplaints((prev) =>
        prev.map((item) => {
          if (item.id !== ticketId || isTicketResolved(item)) {
            return item;
          }
          const nextDeadlineAt = computeTierDeadlineIso(nowIso, 72);
          return {
            ...item,
            lifecycleStatus: 'active',
            status: 'SLA Escalation Ready',
            tierStartedAt: nowIso,
            tierDeadlineAt: nextDeadlineAt,
            tierEnteredAtIso: nowIso,
            simulatedElapsedHours: elapsedHours,
          };
        })
      );
    },
    []
  );

  /**
   * Appends a Gemini-generated Escalation Notice (or Tier 3 Final Reminder) to a ticket
   * and persists it in localStorage.
   *
   * @param ticketId - Ticket ID receiving the escalation letter.
   * @param letter - Newly generated EscalationLetterRecord.
   */
  const handleAttachEscalationLetter = useCallback(
    (ticketId: string, letter: EscalationLetterRecord) => {
      logFunctionCall('App', 'handleAttachEscalationLetter', {
        ticketId,
        letterId: letter.id,
        tier: letter.tier,
        isFinalReminder: Boolean(letter.isFinalReminder),
      });

      setComplaints((prev) =>
        prev.map((item) => {
          if (item.id !== ticketId) {
            return item;
          }
          return {
            ...item,
            escalationLetters: [...item.escalationLetters, letter],
          };
        })
      );
    },
    []
  );

  /**
   * Marks a tracked civic complaint as Resolved with an optional citizen resolution note
   * and exact resolution timestamp, stopping the countdown and moving it into 'Resolved'.
   *
   * @param ticketId - Ticket ID being resolved.
   * @param resolutionNote - Optional quick resolution note entered by the citizen.
   */
  const handleConfirmResolved = useCallback(
    (ticketId: string, resolutionNote: string) => {
      logFunctionCall('App', 'handleConfirmResolved', {
        ticketId,
        hasNote: Boolean(resolutionNote.trim()),
      });

      const nowIso = new Date().toISOString();
      setComplaints((prev) =>
        prev.map((item) => {
          if (item.id !== ticketId) {
            return item;
          }
          return {
            ...item,
            lifecycleStatus: 'resolved',
            status: 'Resolved',
            resolutionNote: resolutionNote.trim() || undefined,
            resolvedAtIso: nowIso,
          };
        })
      );
    },
    []
  );

  /**
   * Removes a complaint record from local React state and localStorage.
   *
   * @param id - Ticket ID to delete from local history.
   */
  const handleRemoveComplaint = useCallback((id: string) => {
    logFunctionCall('App', 'handleRemoveComplaint', { id });
    setComplaints((prev) => prev.filter((item) => item.id !== id));
  }, []);

  /**
   * Enables Judge Demo Mode directly (used by footer toggle or camera permission fallback CTA).
   *
   * @param enabled - Desired Judge Demo Mode boolean state.
   */
  const handleToggleJudgeDemoMode = useCallback((enabled: boolean) => {
    logFunctionCall('App', 'handleToggleJudgeDemoMode', { enabled });
    setIsJudgeDemoMode(enabled);
  }, []);

  return (
    <LanguageProvider>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <AppHeader
          activeTab={activeTab}
          complaintCount={activeComplaintCount}
          onTabChange={handleTabChange}
        />

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
          {activeTab === 'report' ? (
            <ReportIssueView
              isTabActive={activeTab === 'report'}
              isJudgeDemoMode={isJudgeDemoMode}
              onEnableJudgeDemoMode={() => handleToggleJudgeDemoMode(true)}
              onComplaintSubmitted={handleComplaintSubmitted}
              onNavigateToTracker={() => handleTabChange('tracker')}
            />
          ) : (
            <SlaTrackerView
              complaints={complaints}
              onDeadlineReached={handleDeadlineReached}
              onUnlockNextTier={handleUnlockNextTier}
              onResumeTier3AfterReminder={handleResumeTier3AfterReminder}
              onAttachEscalationLetter={handleAttachEscalationLetter}
              onConfirmResolved={handleConfirmResolved}
              onRemoveComplaint={handleRemoveComplaint}
              onNavigateToReport={() => handleTabChange('report')}
            />
          )}
        </main>

        <AppFooter
          isJudgeDemoMode={isJudgeDemoMode}
          onToggleJudgeDemoMode={handleToggleJudgeDemoMode}
        />

        <MobileTabBar
          activeTab={activeTab}
          complaintCount={activeComplaintCount}
          onTabChange={handleTabChange}
        />
      </div>
    </LanguageProvider>
  );
}
