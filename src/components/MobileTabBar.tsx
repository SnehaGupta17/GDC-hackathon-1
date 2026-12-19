/**
 * @fileoverview Mobile Bottom Tab Navigation Bar for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Provides thumb-zone mobile navigation between 'Report Issue' and 'SLA Escalation Tracker'
 * on narrow viewports (hidden on md+ desktops where top-bar navigation takes over).
 * Keeps height compact so top bar + bottom bar remain comfortably under the 15% mobile
 * sticky surface budget.
 *
 * Use Cases:
 * 1. One-handed switching between filing a grievance and checking SLA tracker status on phones.
 * 2. Showing live count of submitted grievances in tabular numerals.
 */

import { Camera, ClipboardList } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { formatNumberForLang } from '../i18n/translations.ts';
import type { ActiveTab } from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the MobileTabBar component. */
export interface MobileTabBarProps {
  activeTab: ActiveTab;
  complaintCount: number;
  onTabChange: (tab: ActiveTab) => void;
}

/**
 * Renders the fixed bottom navigation bar for mobile touch viewports.
 *
 * @param props - Active tab, complaint count, and tab switcher callback.
 */
export function MobileTabBar({
  activeTab,
  complaintCount,
  onTabChange,
}: MobileTabBarProps) {
  const { lang, t } = useLanguage();
  const formattedCount = formatNumberForLang(complaintCount, lang);

  /**
   * Switches active navigation tab from the mobile thumb bar.
   *
   * @param nextTab - Target tab identifier.
   */
  function handleSelectTab(nextTab: ActiveTab): void {
    logFunctionCall('MobileTabBar', 'handleSelectTab', { to: nextTab });
    onTabChange(nextTab);
  }

  return (
    <nav
      aria-label={t.header.mobileNavAria}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
    >
      <div className="grid grid-cols-2 h-14">
        <button
          type="button"
          onClick={() => handleSelectTab('report')}
          aria-current={activeTab === 'report' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
            activeTab === 'report'
              ? 'text-blue-700 font-semibold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Camera className="w-5 h-5" strokeWidth={activeTab === 'report' ? 2.25 : 1.75} />
          <span className="text-[11px] leading-none whitespace-nowrap">{t.header.tabReport}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('tracker')}
          aria-current={activeTab === 'tracker' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
            activeTab === 'tracker'
              ? 'text-blue-700 font-semibold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <ClipboardList className="w-5 h-5" strokeWidth={activeTab === 'tracker' ? 2.25 : 1.75} />
          <span className="text-[11px] leading-none whitespace-nowrap">
            {t.header.tabTracker}
            {complaintCount > 0 ? ` (${formattedCount})` : ''}
          </span>
        </button>
      </div>
    </nav>
  );
}
