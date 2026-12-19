/**
 * @fileoverview Citizen Deadline Check-In Card ('Resolved vs. Escalate')
 *
 * Feature Description:
 * Rendered prominently inside a ticket whenever its SLA countdown reaches 0 OR when
 * the judge/citizen clicks 'Simulate SLA Deadline Reached' (status = 'awaiting_checkin').
 * Prevents silent auto-escalation by asking the citizen directly:
 *   "The SLA deadline for [Current Tier] has ended. Has your issue been resolved?"
 * Provides:
 * - 'Yes, Mark Resolved' (green) with an optional inline resolution note input.
 * - 'No, Escalate to Tier [Next]' (amber/red) when a next tier exists (Tier 0→1, 1→2, 2→3).
 * - Tier 3 (Final Tier) edge case: 'Still Unresolved — Draft Public / MLA Reminder'
 *   (never displays Tier 4).
 *
 * Use Cases:
 * 1. Requiring explicit citizen confirmation before unlocking the next authority tier.
 * 2. Supporting Tier 3 final public-accountability MLA follow-up reminder drafting.
 */

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Loader2,
  Megaphone,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { getLocalizedTierCode } from '../i18n/translations.ts';
import type { EscalationTierLevel } from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the DeadlineCheckInCard component. */
export interface DeadlineCheckInCardProps {
  ticketId: string;
  currentTier: EscalationTierLevel;
  nextTier: 'Tier 1' | 'Tier 2' | 'Tier 3' | null;
  isBusy: boolean;
  onConfirmResolved: (ticketId: string, resolutionNote: string) => void;
  onEscalateToNextTier: () => void;
  onDraftFinalMlaReminder: () => void;
}

/**
 * Renders the interactive SLA Deadline Check-In card prompting the citizen to confirm
 * resolution or escalate to the next tier (or draft a Tier 3 Public / MLA Reminder).
 *
 * @param props - Ticket ID, current/next tier, busy flag, and resolution/escalation handlers.
 */
export function DeadlineCheckInCard({
  ticketId,
  currentTier,
  nextTier,
  isBusy,
  onConfirmResolved,
  onEscalateToNextTier,
  onDraftFinalMlaReminder,
}: DeadlineCheckInCardProps) {
  const { lang, t } = useLanguage();
  const [resolutionNote, setResolutionNote] = useState<string>('');
  const isFinalTier = nextTier === null;
  const localizedCurrentTier = getLocalizedTierCode(currentTier, lang);
  const localizedNextTier = nextTier ? getLocalizedTierCode(nextTier, lang) : '';

  return (
    <section
      role="region"
      aria-label={`${t.deadlineCheckIn.badge} ${ticketId}`}
      className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
          {isFinalTier ? (
            <AlertTriangle className="w-5 h-5 text-red-700" />
          ) : (
            <Clock className="w-5 h-5 text-amber-800" />
          )}
        </div>
        <div className="space-y-1 min-w-0">
          <span className="inline-flex items-center rounded-md bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-950">
            {t.deadlineCheckIn.badge}
          </span>
          <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
            {isFinalTier ? t.deadlineCheckIn.tier3Title : t.deadlineCheckIn.title}
          </h4>
          <p className="text-xs text-slate-700 leading-relaxed">
            {isFinalTier
              ? t.deadlineCheckIn.tier3Description
              : `${t.deadlineCheckIn.descriptionPrefix} ${localizedCurrentTier} ${t.deadlineCheckIn.descriptionSuffix}`}
          </p>
        </div>
      </div>

      {/* Optional Quick Resolution Note Input */}
      <div>
        <label htmlFor={`checkin-note-${ticketId}`} className="sr-only">
          {t.earlyResolution.notePlaceholder}
        </label>
        <input
          id={`checkin-note-${ticketId}`}
          type="text"
          value={resolutionNote}
          disabled={isBusy}
          maxLength={240}
          onChange={(e) => setResolutionNote(e.target.value)}
          placeholder={t.earlyResolution.notePlaceholder}
          className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>

      {/* Two Clear Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => {
            logFunctionCall('DeadlineCheckInCard', 'yesMarkResolved', {
              ticketId,
              currentTier,
              hasNote: Boolean(resolutionNote.trim()),
            });
            onConfirmResolved(ticketId, resolutionNote.trim());
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.deadlineCheckIn.yesMarkResolved}</span>
        </button>

        {!isFinalTier && nextTier ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              logFunctionCall('DeadlineCheckInCard', 'noEscalateToNextTier', {
                ticketId,
                fromTier: currentTier,
                toTier: nextTier,
              });
              onEscalateToNextTier();
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            {isBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{t.deadlineCheckIn.draftingNoticeBtn}</span>
              </>
            ) : (
              <>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'mr'
                    ? `${t.deadlineCheckIn.noEscalatePrefix} (${localizedNextTier})`
                    : `${t.deadlineCheckIn.noEscalatePrefix} ${localizedNextTier}`}
                </span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              logFunctionCall('DeadlineCheckInCard', 'draftFinalMlaReminder', {
                ticketId,
              });
              onDraftFinalMlaReminder();
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            {isBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{t.deadlineCheckIn.draftingNoticeBtn}</span>
              </>
            ) : (
              <>
                <Megaphone className="w-4 h-4 shrink-0" />
                <span>{t.deadlineCheckIn.draftFinalReminderBtn}</span>
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
