/**
 * @fileoverview Civic Accountability Summary Strip (Top 3-Card Metrics Bar)
 *
 * Feature Description:
 * Renders a compact, mobile-responsive 3-card metrics bar at the very top of the
 * 'SLA Escalation Tracker' tab:
 * 1. Resolution Score: Total Resolved vs. Active Open Tickets plus formatted average
 *    resolution time once at least 1 ticket has been resolved.
 * 2. Tier Breakdown: Live active (unresolved) ticket count across Tier 0, Tier 1,
 *    Tier 2, and Tier 3.
 * 3. Ward Hotspot Alert: Prominent warning badge reading
 *    'Clustered Ward Issue — Ready for Tier 3 MLA Dossier' whenever 2 or more unresolved
 *    tickets share the same ward/locality (with ward name & count), or a calm
 *    "No clustered ward hotspots right now" status otherwise.
 *
 * Use Cases:
 * 1. Giving citizens and judges an instant at-a-glance view of resolution velocity and SLA load.
 * 2. Highlighting multi-ticket ward hotspots ready for constituency-level Tier 3 MLA escalation.
 */

import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  formatDurationForLang,
  formatNumberForLang,
  getLocalizedLocalityName,
  getLocalizedTierCode,
} from '../i18n/translations.ts';
import type { AccountabilitySummaryMetrics } from '../utils/accountabilityMetrics.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the AccountabilitySummaryStrip component. */
export interface AccountabilitySummaryStripProps {
  metrics: AccountabilitySummaryMetrics;
  activeClusterLocalityFilter: string | null;
  onSelectHotspotLocality: (localityName: string) => void;
}

/**
 * Renders the 3-card Civic Accountability Summary Strip at the top of the SLA Escalation Tracker.
 *
 * @param props - Precomputed summary metrics and optional hotspot click handler.
 */
export function AccountabilitySummaryStrip({
  metrics,
  activeClusterLocalityFilter,
  onSelectHotspotLocality,
}: AccountabilitySummaryStripProps) {
  const { lang, t } = useLanguage();
  const {
    resolvedCount,
    activeCount,
    averageResolutionMs,
    activeTierCounts,
    wardHotspots,
  } = metrics;

  const hasHotspots = wardHotspots.length > 0;
  const formattedAvgResolution =
    averageResolutionMs !== null ? formatDurationForLang(averageResolutionMs, lang) : null;

  return (
    <section
      aria-label={t.summaryStrip.resolutionScoreTitle}
      className="grid grid-cols-1 md:grid-cols-3 gap-3.5"
    >
      {/* Card 1: Resolution Score */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t.summaryStrip.resolutionScoreTitle}
          </span>
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        </div>

        <div className="flex items-baseline gap-4">
          <div>
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {formatNumberForLang(resolvedCount, lang)}
            </span>
            <span className="ml-1.5 text-xs font-semibold text-slate-600">
              {t.summaryStrip.resolvedCountLabel}
            </span>
          </div>

          <span aria-hidden="true" className="text-slate-300 text-lg font-light">
            /
          </span>

          <div>
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatNumberForLang(activeCount, lang)}
            </span>
            <span className="ml-1.5 text-xs font-semibold text-slate-600">
              {t.summaryStrip.activeOpenLabel}
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 text-xs text-slate-600">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {formattedAvgResolution ? (
            <span>
              {t.summaryStrip.avgResolutionLabel}{' '}
              <strong className="font-mono font-semibold tabular-nums text-slate-900">
                {formattedAvgResolution}
              </strong>
            </span>
          ) : (
            <span className="text-slate-500">
              {t.summaryStrip.noResolutionsYet}
            </span>
          )}
        </div>
      </div>

      {/* Card 2: Active Tier Breakdown (Tier 0 - Tier 3) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t.summaryStrip.tierBreakdownTitle}
          </span>
          <BarChart3 className="w-4 h-4 text-blue-700 shrink-0" />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {(
            [
              {
                tier: 'Tier 0' as const,
                activeClasses: 'border-emerald-200 bg-emerald-50 text-emerald-900',
              },
              {
                tier: 'Tier 1' as const,
                activeClasses: 'border-blue-200 bg-blue-50 text-blue-900',
              },
              {
                tier: 'Tier 2' as const,
                activeClasses: 'border-amber-300 bg-amber-50 text-amber-950',
              },
              {
                tier: 'Tier 3' as const,
                activeClasses: 'border-red-300 bg-red-50 text-red-900',
              },
            ] as const
          ).map((entry) => {
            const count = activeTierCounts[entry.tier];
            return (
              <div
                key={entry.tier}
                className={`rounded-xl border px-2 py-2 text-center transition-colors ${
                  count > 0
                    ? entry.activeClasses
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <span className="block text-[10px] font-semibold uppercase tracking-wide">
                  {getLocalizedTierCode(entry.tier, lang)}
                </span>
                <span className="block text-lg font-bold font-mono tabular-nums leading-tight mt-0.5">
                  {formatNumberForLang(count, lang)}
                </span>
              </div>
            );
          })}
        </div>

        <p className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
          {lang === 'mr'
            ? 'फील्ड, पोर्टल, प्रभाग अधिकारी आणि आमदार पातळीवरील प्रलंबित तक्रारी'
            : 'Live unresolved queue across Field, Portal, Ward Officer & MLA tiers'}
        </p>
      </div>

      {/* Card 3: Ward Hotspot Alert */}
      <div
        className={`rounded-2xl border p-4 flex flex-col justify-between gap-2.5 transition-colors ${
          hasHotspots
            ? 'border-red-300 bg-red-50/70'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs font-bold uppercase tracking-wide ${
              hasHotspots ? 'text-red-800' : 'text-slate-500'
            }`}
          >
            {t.summaryStrip.wardHotspotTitle}
          </span>
          {hasHotspots ? (
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
        </div>

        {hasHotspots ? (
          <div className="space-y-2">
            <div className="inline-flex items-start gap-1.5 rounded-lg bg-red-700 px-2.5 py-1.5 text-[11px] font-bold text-white leading-snug">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{t.summaryStrip.hotspotExactBadge}</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {wardHotspots.map((hotspot) => {
                const isFocused =
                  activeClusterLocalityFilter === hotspot.localityName.trim().toLowerCase();
                return (
                  <button
                    key={hotspot.localityName}
                    type="button"
                    onClick={() => {
                      logFunctionCall('AccountabilitySummaryStrip', 'clickWardHotspot', {
                        localityName: hotspot.localityName,
                        activeCount: hotspot.activeCount,
                      });
                      onSelectHotspotLocality(hotspot.localityName);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                      isFocused
                        ? 'bg-red-800 border-red-800 text-white'
                        : 'bg-white border-red-200 text-red-950 hover:bg-red-100'
                    }`}
                  >
                    <span>{getLocalizedLocalityName(hotspot.localityName, lang)}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] rounded px-1 ${
                        isFocused ? 'bg-red-950/40 text-white' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {formatNumberForLang(hotspot.activeCount, lang)}{' '}
                      {t.summaryStrip.hotspotActiveIssuesSuffix}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800">
              {t.summaryStrip.noHotspotHeadline}
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.summaryStrip.noHotspotBody}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
