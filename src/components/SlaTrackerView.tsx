/**
 * @fileoverview 'SLA Escalation Tracker' Accountability Dashboard for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Full citizen-driven civic accountability dashboard displaying the pre-seeded Dighi Ward
 * (PCMC, Tier 1) sample ticket alongside all user-submitted Pune/PCMC grievances persisted
 * in localStorage. Features:
 * - Clean lifecycle filter switcher at top: 'Active (count)' | 'Resolved (count)' | 'All (count)'
 *   (defaulting to 'Active' so resolved tickets visibly move out of the open queue).
 * - Automatic 'Detect Duplicate Cluster' alert banner whenever 2 or more ACTIVE (unresolved)
 *   tickets exist in the same locality.
 * - Authority filter pills (All Authorities, Pune PMC, PCMC, MSEDCL).
 * - Full ticket lifecycle controls: early 'Mark as Resolved' with inline note, 'Simulate SLA
 *   Deadline Reached', citizen 'Resolved vs. Escalate' check-in, and locked-until-active tiers.
 *
 * Use Cases:
 * 1. Managing open Pune/PCMC civic tickets with live persisted SLA countdowns.
 * 2. Inspecting closed/resolved tickets and their saved citizen resolution notes under 'Resolved'.
 * 3. Demonstrating active duplicate cluster detection and citizen-confirmed tier escalations.
 */

import { useMemo, useState } from 'react';
import { Camera, CheckCircle2, ClipboardList, Layers, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  formatNumberForLang,
  getLocalizedAuthorityLabel,
  getLocalizedLocalityName,
} from '../i18n/translations.ts';
import type {
  CivicComplaintRecord,
  EscalationLetterRecord,
  ResponsibleAuthority,
} from '../types/complaint.ts';
import { computeAccountabilitySummary } from '../utils/accountabilityMetrics.ts';
import {
  detectDuplicateClusters,
  isTicketResolved,
} from '../utils/clusterDetection.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { AccountabilitySummaryStrip } from './AccountabilitySummaryStrip.tsx';
import { ComplaintListItem } from './ComplaintListItem.tsx';

type LifecycleFilter = 'active' | 'resolved' | 'all';
type AuthorityFilter = 'ALL' | ResponsibleAuthority;

const AUTHORITY_FILTER_IDS: readonly AuthorityFilter[] = [
  'ALL',
  'Pune PMC',
  'PCMC',
  'MSEDCL',
];

/** Props for the SlaTrackerView component. */
export interface SlaTrackerViewProps {
  complaints: CivicComplaintRecord[];
  onDeadlineReached: (ticketId: string) => void;
  onUnlockNextTier: (
    ticketId: string,
    nextTier: 'Tier 1' | 'Tier 2' | 'Tier 3',
    elapsedHours: number
  ) => void;
  onResumeTier3AfterReminder: (ticketId: string, elapsedHours: number) => void;
  onAttachEscalationLetter: (
    ticketId: string,
    letter: EscalationLetterRecord
  ) => void;
  onConfirmResolved: (ticketId: string, resolutionNote: string) => void;
  onRemoveComplaint: (id: string) => void;
  onNavigateToReport: () => void;
}

/**
 * Renders the 'SLA Escalation Tracker' dashboard with Active/Resolved/All switcher,
 * active duplicate cluster detection, authority filters, and citizen check-in cards.
 *
 * @param props - Persisted complaints and lifecycle action callbacks.
 */
export function SlaTrackerView({
  complaints,
  onDeadlineReached,
  onUnlockNextTier,
  onResumeTier3AfterReminder,
  onAttachEscalationLetter,
  onConfirmResolved,
  onRemoveComplaint,
  onNavigateToReport,
}: SlaTrackerViewProps) {
  const { lang, t } = useLanguage();
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>('active');
  const [authorityFilter, setAuthorityFilter] = useState<AuthorityFilter>('ALL');
  const [clusterLocalityFilter, setClusterLocalityFilter] = useState<string | null>(null);

  // Active-only duplicate cluster detection (>= 2 unresolved tickets in same area)
  const { clusterByLocalityKey, clusters } = useMemo(
    () => detectDuplicateClusters(complaints),
    [complaints]
  );

  const accountabilityMetrics = useMemo(
    () => computeAccountabilitySummary(complaints),
    [complaints]
  );

  const summaryStats = useMemo(() => {
    const resolvedCount = complaints.filter(isTicketResolved).length;
    const activeCount = complaints.length - resolvedCount;
    const checkInCount = complaints.filter(
      (item) => !isTicketResolved(item) && item.lifecycleStatus === 'awaiting_checkin'
    ).length;

    return {
      total: complaints.length,
      activeCount,
      checkInCount,
      resolvedCount,
    };
  }, [complaints]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((item) => {
      const resolved = isTicketResolved(item);
      if (lifecycleFilter === 'active' && resolved) {
        return false;
      }
      if (lifecycleFilter === 'resolved' && !resolved) {
        return false;
      }
      if (
        authorityFilter !== 'ALL' &&
        item.routing?.responsibleAuthority !== authorityFilter
      ) {
        return false;
      }
      if (
        clusterLocalityFilter &&
        item.localityName.trim().toLowerCase() !== clusterLocalityFilter
      ) {
        return false;
      }
      return true;
    });
  }, [complaints, lifecycleFilter, authorityFilter, clusterLocalityFilter]);

  /**
   * Switches between Active, Resolved, and All ticket views.
   *
   * @param nextFilter - Selected lifecycle filter.
   */
  function handleLifecycleFilterChange(nextFilter: LifecycleFilter): void {
    logFunctionCall('SlaTrackerView', 'handleLifecycleFilterChange', { nextFilter });
    setLifecycleFilter(nextFilter);
  }

  /**
   * Updates the active authority filter with info logging.
   *
   * @param nextFilter - Selected authority filter value.
   */
  function handleAuthorityFilterChange(nextFilter: AuthorityFilter): void {
    logFunctionCall('SlaTrackerView', 'handleAuthorityFilterChange', { nextFilter });
    setAuthorityFilter(nextFilter);
  }

  /**
   * Toggles filtering down to an active duplicate locality cluster.
   *
   * @param localityName - Locality name to filter or clear.
   */
  function handleToggleClusterFilter(localityName: string): void {
    const key = localityName.trim().toLowerCase();
    const nextValue = clusterLocalityFilter === key ? null : key;
    logFunctionCall('SlaTrackerView', 'handleToggleClusterFilter', {
      localityName,
      active: Boolean(nextValue),
    });
    setClusterLocalityFilter(nextValue);
    if (nextValue) {
      setLifecycleFilter('active');
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            {t.trackerView.pageTitle}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {t.trackerView.pageSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            logFunctionCall('SlaTrackerView', 'onNavigateToReport');
            onNavigateToReport();
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Camera className="w-4 h-4" />
          <span>{t.trackerView.reportNewIssueBtn}</span>
        </button>
      </div>

      {/* Civic Accountability Summary Strip (Top 3-Card Metrics Bar) */}
      <AccountabilitySummaryStrip
        metrics={accountabilityMetrics}
        activeClusterLocalityFilter={clusterLocalityFilter}
        onSelectHotspotLocality={handleToggleClusterFilter}
      />

      {/* Prominent Duplicate Cluster Detection Banner (Shown whenever 2+ ACTIVE tickets share a locality) */}
      {clusters.length > 0 && (
        <section
          role="region"
          aria-label={t.trackerView.duplicateClusterBannerTitle}
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5 text-amber-800" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-md bg-amber-700 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                    {t.trackerView.duplicateClusterBannerTitle}
                  </span>
                  <span className="text-xs font-mono font-semibold tabular-nums text-amber-900">
                    {lang === 'mr'
                      ? `${formatNumberForLang(clusters.length, lang)} सक्रिय परिसर चिन्हांकित`
                      : `${clusters.length} active ${clusters.length === 1 ? 'locality' : 'localities'} flagged`}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {t.trackerView.duplicateClusterBannerDesc}
                </p>
              </div>
            </div>

            {clusterLocalityFilter && (
              <button
                type="button"
                onClick={() => setClusterLocalityFilter(null)}
                className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-950 hover:bg-amber-100 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>{lang === 'mr' ? 'सर्व परिसर पहा' : 'Show All Areas'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {clusters.map((cluster) => {
              const key = cluster.localityName.trim().toLowerCase();
              const isSelected = clusterLocalityFilter === key;
              return (
                <button
                  key={cluster.localityName}
                  type="button"
                  onClick={() => handleToggleClusterFilter(cluster.localityName)}
                  className={`inline-flex items-center gap-2 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-amber-800 border-amber-800 text-white'
                      : 'bg-white border-amber-300 text-amber-950 hover:bg-amber-100'
                  }`}
                >
                  <span>{getLocalizedLocalityName(cluster.localityName, lang)}</span>
                  <span
                    className={`font-mono tabular-nums rounded-md px-1.5 py-0.5 text-[11px] ${
                      isSelected
                        ? 'bg-amber-950/40 text-white'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {formatNumberForLang(cluster.count, lang)} {t.trackerView.activeIssuesUnit}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Primary Lifecycle Filter Switcher: Active (count) | Resolved (count) | All (count) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t.trackerView.pageTitle}
          className="inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl self-start"
        >
          {(
            [
              {
                id: 'active',
                label: `${t.trackerView.filterActive} (${formatNumberForLang(summaryStats.activeCount, lang)})`,
              },
              {
                id: 'resolved',
                label: `${t.trackerView.filterResolved} (${formatNumberForLang(summaryStats.resolvedCount, lang)})`,
              },
              {
                id: 'all',
                label: `${t.trackerView.filterAll} (${formatNumberForLang(summaryStats.total, lang)})`,
              },
            ] as const
          ).map((tab) => {
            const isSelected = lifecycleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleLifecycleFilterChange(tab.id)}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg font-mono tabular-nums transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Secondary Authority Filter Bar */}
        {complaints.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label={t.trackerView.authorityAll}
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl"
            >
              {AUTHORITY_FILTER_IDS.map((filterId) => {
                const isActive = authorityFilter === filterId;
                const label =
                  filterId === 'ALL'
                    ? t.trackerView.authorityAll
                    : getLocalizedAuthorityLabel(filterId, lang);
                return (
                  <button
                    key={filterId}
                    type="button"
                    onClick={() => handleAuthorityFilterChange(filterId)}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Complaints List or Context-Aware Empty States */}
      {complaints.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center">
            <ClipboardList className="w-6 h-6 text-slate-500" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              {t.trackerView.emptyTitle}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {t.trackerView.emptyActiveDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToReport}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors"
          >
            <Camera className="w-4 h-4" />
            <span>{t.trackerView.emptyCta}</span>
          </button>
        </section>
      ) : filteredComplaints.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          {lifecycleFilter === 'active' &&
          summaryStats.resolvedCount > 0 &&
          authorityFilter === 'ALL' &&
          !clusterLocalityFilter ? (
            <>
              <div className="mx-auto w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                {lang === 'mr'
                  ? 'सर्व नोंदवलेल्या तक्रारी सुटल्या आहेत!'
                  : 'All tracked tickets are resolved!'}
              </p>
              <p className="text-xs text-slate-600">
                {t.trackerView.emptyActiveDesc}
              </p>
              <button
                type="button"
                onClick={() => handleLifecycleFilterChange('resolved')}
                className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl transition-colors"
              >
                {t.trackerView.filterResolved} ({formatNumberForLang(summaryStats.resolvedCount, lang)})
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-900">
                {t.trackerView.emptyTitle}
              </p>
              <p className="text-xs text-slate-500">
                {lifecycleFilter === 'resolved'
                  ? t.trackerView.emptyResolvedDesc
                  : t.trackerView.emptyFilteredDesc}
              </p>
            </>
          )}
        </section>
      ) : (
        <div className="space-y-4">
          {filteredComplaints.map((complaint) => {
            const localityKey = complaint.localityName.trim().toLowerCase();
            const clusterInfo = clusterByLocalityKey[localityKey] ?? null;

            return (
              <ComplaintListItem
                key={complaint.id}
                complaint={complaint}
                clusterInfo={clusterInfo}
                onDeadlineReached={onDeadlineReached}
                onUnlockNextTier={onUnlockNextTier}
                onResumeTier3AfterReminder={onResumeTier3AfterReminder}
                onAttachEscalationLetter={onAttachEscalationLetter}
                onConfirmResolved={onConfirmResolved}
                onRemoveComplaint={onRemoveComplaint}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
