/**
 * @fileoverview Top Application Header for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Renders a compact, accessible sticky navigation header following a clean three-zone
 * horizontal layout on desktop (wordmark, single-line text navigation tabs for 'Report Issue'
 * and 'SLA Escalation Tracker', and a primary contextual navigation action) and a compact
 * 56px top app bar on mobile viewports to preserve vertical thumb-zone breathing room.
 *
 * Use Cases:
 * 1. Switching between 'Report Issue' and 'SLA Escalation Tracker' on desktop screens.
 * 2. Displaying submitted complaint count quietly alongside the tracker link.
 * 3. Providing one-tap access back to filing a new issue from the tracker view.
 */

import { Globe } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { formatNumberForLang } from '../i18n/translations.ts';
import type { ActiveTab, UiLanguage } from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the AppHeader component. */
export interface AppHeaderProps {
  activeTab: ActiveTab;
  complaintCount: number;
  onTabChange: (tab: ActiveTab) => void;
}

/**
 * Renders the top navigation header bar with the global English / मराठी switcher.
 *
 * @param props - Active tab state, complaint count, and tab change handler.
 */
export function AppHeader({ activeTab, complaintCount, onTabChange }: AppHeaderProps) {
  const { lang, setLang, t } = useLanguage();
  const formattedCount = formatNumberForLang(complaintCount, lang);

  /**
   * Handles top-bar navigation tab clicks with info logging.
   *
   * @param nextTab - Target navigation tab.
   */
  function handleNavClick(nextTab: ActiveTab): void {
    logFunctionCall('AppHeader', 'handleNavClick', { from: activeTab, to: nextTab });
    onTabChange(nextTab);
  }

  /**
   * Handles global UI language selection between English ('en') and Marathi ('mr').
   *
   * @param event - Select change event.
   */
  function handleLanguageChange(event: ChangeEvent<HTMLSelectElement>): void {
    const nextLang: UiLanguage = event.target.value === 'mr' ? 'mr' : 'en';
    logFunctionCall('AppHeader', 'handleLanguageChange', { from: lang, to: nextLang });
    setLang(nextLang);
  }

  return (
    <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 sm:gap-6 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('report')}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-md"
        >
          {t.header.brandEnglish}{' '}
          <span className="font-semibold text-blue-700">{t.header.brandMarathi}</span>
        </button>

        {/* Zone 2: Clean single-line text navigation (visible on md+) */}
        <nav
          aria-label={t.header.primaryNavAria}
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => handleNavClick('report')}
            aria-current={activeTab === 'report' ? 'page' : undefined}
            className={`min-h-[44px] px-1 inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'report'
                ? 'border-blue-700 text-slate-900 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.header.tabReport}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('tracker')}
            aria-current={activeTab === 'tracker' ? 'page' : undefined}
            className={`min-h-[44px] px-1 inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'tracker'
                ? 'border-blue-700 text-slate-900 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{t.header.tabTracker}</span>
            {complaintCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-slate-500">
                ({formattedCount})
              </span>
            )}
          </button>
        </nav>

        {/* Zone 3: Language Switcher directly to the left of 'View Tracker' / contextual action */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative inline-flex items-center">
            <Globe
              className="pointer-events-none absolute left-2.5 w-3.5 h-3.5 text-slate-500"
              aria-hidden="true"
            />
            <select
              id="global-language-switcher"
              aria-label={t.header.languageSelectAria}
              value={lang}
              onChange={handleLanguageChange}
              className="min-h-[40px] pl-7 pr-6 py-1.5 text-xs sm:text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:border-slate-400 rounded-xl cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1"
            >
              <option value="en">English</option>
              <option value="mr">मराठी</option>
            </select>
          </div>

          {activeTab === 'tracker' ? (
            <button
              type="button"
              onClick={() => handleNavClick('report')}
              className="min-h-[40px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              {t.header.reportNewIssue}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('tracker')}
              className="min-h-[40px] px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              {t.header.viewTracker}
              {complaintCount > 0 ? ` (${formattedCount})` : ''}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
