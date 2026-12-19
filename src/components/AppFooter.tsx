/**
 * @fileoverview Application Footer & Discrete Judge Demo Mode Toggle
 *
 * Feature Description:
 * Renders a quiet, clean civic footer summarizing Pune PMC, PCMC, and MSEDCL coverage
 * alongside the discrete 'Judge Demo Mode (Sample Upload)' toggle switch. Turning Judge
 * Demo Mode ON unlocks standard gallery file uploads inside the Report Issue flow while
 * preserving the mandatory HTML5 canvas watermark step (tagged 'DEMO SAMPLE').
 *
 * Use Cases:
 * 1. Keeping live anti-fake camera capture enforced by default for real citizen submissions.
 * 2. Allowing hackathon judges or desktop reviewers indoors to toggle sample uploads cleanly.
 */

import { useLanguage } from '../context/LanguageContext.tsx';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the AppFooter component. */
export interface AppFooterProps {
  isJudgeDemoMode: boolean;
  onToggleJudgeDemoMode: (enabled: boolean) => void;
}

/**
 * Renders the application footer with Pune/PCMC civic coverage note and Judge Demo Mode switch.
 *
 * @param props - Current Judge Demo Mode flag and toggle callback.
 */
export function AppFooter({ isJudgeDemoMode, onToggleJudgeDemoMode }: AppFooterProps) {
  const { t } = useLanguage();

  /**
   * Handles toggling Judge Demo Mode on or off.
   */
  function handleToggle(): void {
    const nextValue = !isJudgeDemoMode;
    logFunctionCall('AppFooter', 'handleToggle', { isJudgeDemoMode: nextValue });
    onToggleJudgeDemoMode(nextValue);
  }

  return (
    <footer
      id="judge-demo-footer"
      className="mt-10 border-t border-slate-200 bg-white pb-20 md:pb-6"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="text-xs text-slate-500 leading-relaxed">
          <span>{t.footer.civicTagline}</span>
        </div>

        <label
          htmlFor="judge-demo-mode-toggle"
          title={t.footer.judgeDemoToggleTitle}
          className="inline-flex items-center gap-3 min-h-[44px] cursor-pointer select-none"
        >
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
            {t.footer.judgeDemoToggleLabel}
          </span>
          <button
            id="judge-demo-mode-toggle"
            type="button"
            role="switch"
            aria-checked={isJudgeDemoMode}
            onClick={handleToggle}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 ${
              isJudgeDemoMode ? 'bg-amber-600' : 'bg-slate-300'
            }`}
          >
            <span className="sr-only">{t.footer.judgeDemoToggleLabel}</span>
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                isJudgeDemoMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </label>
      </div>
    </footer>
  );
}
