/**
 * @fileoverview Visual Tier Progress Bar (Passed / Active / Locked Future Tiers)
 *
 * Feature Description:
 * Renders a crisp, responsive tier progression bar tailored to the issue authority:
 * - MSEDCL ('Apartment / Home Power Outage'): 4 steps (Tier 0 → Tier 1 → Tier 2 → Tier 3)
 * - Municipal (PCMC / PMC): 3 steps (Tier 1 → Tier 2 → Tier 3)
 * Clearly distinguishes Passed ('Missed SLA / Escalated'), Active ('Active Now' or
 * 'Check-In Due'), Locked future tiers (with a Lock icon), and Resolved states.
 *
 * Use Cases:
 * 1. Showing exact tier ownership and locked future roadmap on every tracker ticket.
 * 2. Visually reflecting check-in deadlines and citizen-confirmed escalations cleanly.
 */

import { AlertTriangle, Check, CheckCircle2, Clock, Lock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  formatNumberForLang,
  getLocalizedEffortGroup,
  getLocalizedTierCode,
  getLocalizedTierRole,
  getLocalizedWindowLabel,
} from '../i18n/translations.ts';
import type {
  EscalationTierLevel,
  SlaSchedule,
  TicketLifecycleStatus,
} from '../types/complaint.ts';

/** Props for the TierProgressBar component. */
export interface TierProgressBarProps {
  currentTier: EscalationTierLevel;
  startingTier: 'Tier 0' | 'Tier 1';
  passedTiers: EscalationTierLevel[];
  lifecycleStatus: TicketLifecycleStatus;
  slaSchedule: SlaSchedule;
}

interface TierStepItem {
  tier: EscalationTierLevel;
  stepBadge: string;
  shortTitle: string;
  windowLabel: string;
}

/**
 * Renders the visual progress bar highlighting Passed, Active, and Locked future tiers.
 *
 * @param props - Current tier, starting tier (Tier 0 MSEDCL vs Tier 1 Municipal), passed tiers, lifecycle status, and schedule.
 */
export function TierProgressBar({
  currentTier,
  startingTier,
  passedTiers,
  lifecycleStatus,
  slaSchedule,
}: TierProgressBarProps) {
  const { lang, t } = useLanguage();
  const isResolved = lifecycleStatus === 'resolved';
  const isAwaitingCheckIn = lifecycleStatus === 'awaiting_checkin';

  const allNodes: TierStepItem[] = [
    {
      tier: 'Tier 0',
      stepBadge: formatNumberForLang(0, lang),
      shortTitle: `${getLocalizedTierCode('Tier 0', lang)} · ${getLocalizedTierRole('Tier 0', lang)}`,
      windowLabel: getLocalizedWindowLabel(slaSchedule.tiers.tier0.windowLabel, lang),
    },
    {
      tier: 'Tier 1',
      stepBadge: formatNumberForLang(1, lang),
      shortTitle: `${getLocalizedTierCode('Tier 1', lang)} · ${getLocalizedTierRole('Tier 1', lang)}`,
      windowLabel: getLocalizedWindowLabel(slaSchedule.tiers.tier1.windowLabel, lang),
    },
    {
      tier: 'Tier 2',
      stepBadge: formatNumberForLang(2, lang),
      shortTitle: `${getLocalizedTierCode('Tier 2', lang)} · ${getLocalizedTierRole('Tier 2', lang)}`,
      windowLabel: getLocalizedWindowLabel(slaSchedule.tiers.tier2.windowLabel, lang),
    },
    {
      tier: 'Tier 3',
      stepBadge: formatNumberForLang(3, lang),
      shortTitle: `${getLocalizedTierCode('Tier 3', lang)} · ${getLocalizedTierRole('Tier 3', lang)}`,
      windowLabel: getLocalizedWindowLabel(slaSchedule.tiers.tier3.windowLabel, lang),
    },
  ];

  const visibleNodes =
    startingTier === 'Tier 0'
      ? allNodes
      : allNodes.filter((node) => node.tier !== 'Tier 0');

  const activeIndex = Math.max(
    0,
    visibleNodes.findIndex((node) => node.tier === currentTier)
  );
  const progressPercent =
    visibleNodes.length <= 1
      ? 100
      : isResolved
        ? 100
        : (activeIndex / (visibleNodes.length - 1)) * 100;

  return (
    <div
      className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4 space-y-3"
      aria-label={`${getLocalizedTierCode(currentTier, lang)}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800">
          {startingTier === 'Tier 0'
            ? lang === 'mr'
              ? '४-टप्प्यांची महावितरण जबाबदारी साखळी'
              : '4-Tier Accountability Ladder (MSEDCL)'
            : lang === 'mr'
              ? '३-टप्प्यांची महापालिका जबाबदारी साखळी (थेट टप्पा १ पोर्टल)'
              : '3-Tier Municipal Accountability Ladder (Direct to Tier 1 Portal)'}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-slate-500">
          {getLocalizedEffortGroup(slaSchedule.effortGroup, lang)}
        </span>
      </div>

      {/* Connecting Track + Stepper Grid */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="hidden sm:block absolute top-4 left-8 right-8 h-1 rounded-full bg-slate-200"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isResolved
                ? 'bg-emerald-500'
                : isAwaitingCheckIn
                  ? 'bg-amber-500'
                  : 'bg-blue-600'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <ol
          className={`grid gap-2.5 sm:gap-2 relative ${
            visibleNodes.length === 4
              ? 'grid-cols-2 sm:grid-cols-4'
              : 'grid-cols-1 sm:grid-cols-3'
          }`}
        >
          {visibleNodes.map((node, index) => {
            const isPassed =
              passedTiers.includes(node.tier) || index < activeIndex;
            const isCurrent = index === activeIndex;
            const isLocked = index > activeIndex;

            let circleClasses = 'bg-slate-100 border-slate-300 text-slate-400';
            let cardClasses = 'border-slate-200/80 bg-slate-100/60 text-slate-500';
            let titleClasses = 'text-slate-500';

            if (isResolved) {
              if (isCurrent) {
                circleClasses = 'bg-emerald-600 border-emerald-600 text-white';
                cardClasses = 'border-emerald-300 bg-emerald-50/80 text-emerald-950';
                titleClasses = 'text-emerald-900';
              } else if (isPassed) {
                circleClasses = 'bg-slate-400 border-slate-400 text-white';
                cardClasses = 'border-slate-200 bg-white text-slate-600';
                titleClasses = 'text-slate-700';
              }
            } else if (isPassed) {
              circleClasses = 'bg-amber-500 border-amber-500 text-white';
              cardClasses = 'border-amber-200 bg-amber-50/50 text-amber-900';
              titleClasses = 'text-amber-950';
            } else if (isCurrent) {
              if (isAwaitingCheckIn) {
                circleClasses = 'bg-amber-600 border-amber-600 text-white shadow-sm';
                cardClasses = 'border-amber-400 bg-amber-50 text-amber-950 shadow-xs';
                titleClasses = 'text-amber-950';
              } else {
                circleClasses = 'bg-blue-700 border-blue-700 text-white shadow-sm';
                cardClasses = 'border-blue-300 bg-blue-50/80 text-blue-950 shadow-xs';
                titleClasses = 'text-blue-950';
              }
            }

            return (
              <li
                key={node.tier}
                aria-current={isCurrent ? 'step' : undefined}
                className={`rounded-xl border p-2.5 sm:pt-1.5 sm:pb-2.5 sm:px-2 flex flex-col sm:items-center sm:text-center gap-1.5 transition-colors ${cardClasses}`}
              >
                <div className="flex items-center sm:flex-col gap-2 sm:gap-1">
                  <span
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-mono font-bold tabular-nums shrink-0 ${circleClasses}`}
                  >
                    {isResolved && isCurrent ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : isPassed ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : isLocked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : isCurrent && isAwaitingCheckIn ? (
                      <Clock className="w-3.5 h-3.5" />
                    ) : (
                      <span>{node.stepBadge}</span>
                    )}
                  </span>

                  <p className={`text-xs font-bold leading-tight ${titleClasses}`}>
                    {node.shortTitle}
                  </p>
                </div>

                <p className="text-[11px] font-mono tabular-nums text-slate-600 leading-tight">
                  {node.windowLabel}
                </p>

                {isCurrent && (
                  <span
                    className={`inline-flex items-center justify-center gap-1 self-start sm:self-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      isResolved
                        ? 'bg-emerald-100 text-emerald-800'
                        : isAwaitingCheckIn
                          ? 'bg-amber-200 text-amber-950'
                          : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {isResolved ? (
                      <>
                        <Check className="w-2.5 h-2.5" />
                        <span>{t.tierProgress.statusResolved}</span>
                      </>
                    ) : isAwaitingCheckIn ? (
                      <span>{t.tierProgress.statusCheckInDue}</span>
                    ) : (
                      <span>{t.tierProgress.statusActive}</span>
                    )}
                  </span>
                )}

                {!isCurrent && isPassed && (
                  <span className="inline-flex items-center self-start sm:self-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                    {t.tierProgress.statusPassed}
                  </span>
                )}

                {isLocked && (
                  <span className="inline-flex items-center gap-1 self-start sm:self-center rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    <Lock className="w-2.5 h-2.5" />
                    <span>{t.tierProgress.statusLocked}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
