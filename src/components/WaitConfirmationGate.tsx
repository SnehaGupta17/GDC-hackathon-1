/**
 * @fileoverview Mandatory 24-Hour Confirmation Gate Component for Report Issue Tab
 *
 * Feature Description:
 * Renders the mandatory citizen confirmation checkbox directly above the 'Verify & Route
 * Complaint' CTA ensuring routine municipal/utility issues are given 24 hours for standard
 * clearance before escalation, while explicitly permitting immediate confirmation for live
 * electrical hazards or burst water mains so citizens can reach Tier 0 emergency support.
 *
 * Use Cases:
 * 1. Gating complaint submission until the citizen checks the mandatory 24-hour confirmation box.
 * 2. Providing a calm, informative patience notice directly beneath the disabled submit button
 *    when the checkbox is unchecked.
 */

import { Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the WaitConfirmationGate component. */
export interface WaitConfirmationGateProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * Renders the mandatory 24-hour wait confirmation checkbox and emergency exception note.
 *
 * @param props - Controlled checkbox state, disabled flag, and change handler.
 */
export function WaitConfirmationGate({
  checked,
  disabled = false,
  onChange,
}: WaitConfirmationGateProps) {
  const { t } = useLanguage();

  return (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        checked
          ? 'border-emerald-200 bg-emerald-50/40'
          : 'border-slate-200 bg-white'
      }`}
    >
      <label
        htmlFor="wait-24h-confirmation"
        className="flex items-start gap-3 cursor-pointer select-none"
      >
        <input
          id="wait-24h-confirmation"
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => {
            const nextChecked = event.target.checked;
            logFunctionCall('WaitConfirmationGate', 'onToggleWait24h', {
              checked: nextChecked,
            });
            onChange(nextChecked);
          }}
          className="mt-0.5 h-5 w-5 rounded border-slate-300 text-blue-700 focus:ring-blue-700 shrink-0 cursor-pointer"
        />
        <span className="space-y-1">
          <span className="block text-sm font-semibold text-slate-900 leading-snug">
            {t.waitGate.checkboxLabel}
          </span>
          <span className="block text-xs text-slate-600 leading-relaxed">
            {t.waitGate.emergencyHelperNote}
          </span>
        </span>
      </label>
    </div>
  );
}

/**
 * Renders the calm, helpful notice card displayed directly beneath the disabled
 * 'Verify & Route Complaint' button whenever the 24-hour confirmation checkbox is unchecked.
 */
export function WaitConfirmationPatienceNotice() {
  const { t } = useLanguage();

  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/75 px-3.5 py-3 text-xs sm:text-sm text-blue-950 leading-relaxed"
    >
      <Clock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
      <p>{t.waitGate.patienceNoticeText}</p>
    </div>
  );
}
