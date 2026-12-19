/**
 * @fileoverview Inline Early Resolution Control ('Mark as Resolved')
 *
 * Feature Description:
 * Displays a prominent green 'Mark as Resolved' button on every active (unresolved)
 * ticket card so citizens can close the issue early if fixed ahead of deadline.
 * Clicking opens a lightweight inline confirmation box (strictly avoiding browser
 * window.prompt/window.alert) with an optional quick resolution note input and a
 * 'Confirm Resolved' button.
 *
 * Use Cases:
 * 1. Allowing citizens to close a fixed grievance early with a brief completion note.
 * 2. Canceling cleanly back to the open ticket view without side effects.
 */

import { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the EarlyResolutionBox component. */
export interface EarlyResolutionBoxProps {
  ticketId: string;
  disabled?: boolean;
  onConfirmResolved: (ticketId: string, resolutionNote: string) => void;
}

/**
 * Renders the green 'Mark as Resolved' trigger and inline confirmation panel.
 *
 * @param props - Ticket ID, disabled state, and confirmation callback.
 */
export function EarlyResolutionBox({
  ticketId,
  disabled = false,
  onConfirmResolved,
}: EarlyResolutionBoxProps) {
  const { t } = useLanguage();
  const [isConfirmOpen, setIsConfirmOpen] = useState<boolean>(false);
  const [note, setNote] = useState<string>('');

  if (!isConfirmOpen) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          logFunctionCall('EarlyResolutionBox', 'openConfirmBox', { ticketId });
          setIsConfirmOpen(true);
        }}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{t.earlyResolution.markAsResolvedBtn}</span>
      </button>
    );
  }

  return (
    <div className="w-full rounded-xl border border-emerald-300 bg-emerald-50/75 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-emerald-950">
          {t.earlyResolution.promptTitle} ({ticketId})
        </p>
        <button
          type="button"
          onClick={() => {
            setIsConfirmOpen(false);
            setNote('');
          }}
          aria-label={t.earlyResolution.cancelBtn}
          className="p-1 rounded-lg text-emerald-800 hover:bg-emerald-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <label htmlFor={`resolve-note-${ticketId}`} className="sr-only">
        {t.earlyResolution.notePlaceholder}
      </label>
      <input
        id={`resolve-note-${ticketId}`}
        type="text"
        value={note}
        maxLength={240}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t.earlyResolution.notePlaceholder}
        className="w-full min-h-[42px] rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            logFunctionCall('EarlyResolutionBox', 'confirmResolved', {
              ticketId,
              hasNote: Boolean(note.trim()),
            });
            onConfirmResolved(ticketId, note.trim());
            setIsConfirmOpen(false);
            setNote('');
          }}
          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold transition-colors"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{t.earlyResolution.confirmResolvedBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsConfirmOpen(false);
            setNote('');
          }}
          className="inline-flex items-center justify-center min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
        >
          {t.earlyResolution.cancelBtn}
        </button>
      </div>
    </div>
  );
}
