/**
 * @fileoverview AI Verification, Spoof Guard Rejection & 4-Tier Routing Result Card
 *
 * Feature Description:
 * Renders the outcome of the server-side Gemini multimodal verification call:
 * 1. Spoof Guard Rejection: Blocks fake/AI-generated/screen-photo/unrelated images with a
 *    clear warning explaining exactly why and confirms no ticket was created.
 * 2. Gemini Authenticity Verified: Shows a prominent green 'Gemini Authenticity Verified'
 *    badge, an auto-save confirmation banner linking directly to the 'SLA Escalation Tracker'
 *    tab, the 4-tier authority ladder (Tier 0 ground technician FIRST at top, Tier 1 one-tap
 *    WhatsApp/Email/Portal launchers, Tier 2 Ward Officer & Nagarsevak, Tier 3 MLA), and
 *    formal bilingual English & Marathi complaint drafts.
 * 3. API Error Fallback: Offers Retry AI Routing or Save Locally to Tracker.
 *
 * Use Cases:
 * 1. Stopping spoofed submissions immediately with actionable feedback.
 * 2. Empowering verified citizens to call Tier 0 technicians or submit to PMC/PCMC/MSEDCL in seconds.
 */

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  formatSlaWindowTagForLang,
  getLocalizedAuthorityLabel,
  getLocalizedCategoryLabel,
  getLocalizedEffortGroup,
  getLocalizedLocalityName,
  getLocalizedSeverityLabel,
  getLocalizedTierCode,
  getLocalizedVerificationMode,
} from '../i18n/translations.ts';
import type {
  AuthenticityRejectionResult,
  CivicComplaintRecord,
} from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { BilingualDraftCard } from './BilingualDraftCard.tsx';
import { TierLadderCard } from './TierLadderCard.tsx';

/** Props for the RoutingResultCard component. */
export interface RoutingResultCardProps {
  submittedRecord: CivicComplaintRecord | null;
  authenticityRejection: AuthenticityRejectionResult | null;
  apiError: { message: string; code: string } | null;
  onRetryVerification: () => void;
  onSaveFallbackLocally: () => void;
  onRetakeAfterRejection: () => void;
  onOpenTracker: () => void;
  onStartNewComplaint: () => void;
}

/**
 * Returns accessible styling classes for severity tags.
 *
 * @param severity - Severity string from Gemini routing result.
 * @returns Tailwind class string.
 */
function getSeverityStyles(severity: string): string {
  switch (severity) {
    case 'Critical':
      return 'bg-red-50 text-red-800 border-red-200';
    case 'High':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    case 'Medium':
      return 'bg-blue-50 text-blue-900 border-blue-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

/**
 * Renders the Spoof Guard rejection card, API fallback card, or complete verified 4-tier routing card.
 *
 * @param props - Verification outcome state and citizen action callbacks.
 */
export function RoutingResultCard({
  submittedRecord,
  authenticityRejection,
  apiError,
  onRetryVerification,
  onSaveFallbackLocally,
  onRetakeAfterRejection,
  onOpenTracker,
  onStartNewComplaint,
}: RoutingResultCardProps) {
  const { lang, t } = useLanguage();

  // 1. STRICT AI AUTHENTICITY & SPOOF GUARD BLOCKED SUBMISSION CARD (No Ticket Created)
  if (authenticityRejection) {
    const headline =
      authenticityRejection.rejectionHeadline?.trim() || t.reportView.spoofRejectedTitle;
    const reasonBody =
      authenticityRejection.rejectionReason?.trim() || authenticityRejection.reason;
    const inspectionNote = authenticityRejection.visualInspectionNote?.trim();

    return (
      <section
        role="alert"
        aria-labelledby="spoof-rejection-heading"
        className="bg-white border-2 border-red-300 rounded-2xl overflow-hidden shadow-sm"
      >
        {/* Red Header Band */}
        <div className="bg-red-50 border-b border-red-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-3 py-1 text-xs font-bold text-white shadow-sm">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{t.reportView.spoofBlockedBadge}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-red-900/80 bg-white/80 border border-red-200 rounded-lg px-2.5 py-0.5">
            <span>{t.reportView.auditedByModelPrefix}</span>
            <strong className="font-semibold text-red-950">
              {authenticityRejection.modelUsed}
            </strong>
            {authenticityRejection.usedFallbackModel && (
              <span className="text-amber-800 font-semibold">
                {t.reportView.fallbackBadgeSuffix}
              </span>
            )}
          </span>
        </div>

        {/* Main Blocked Details */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="space-y-2">
            <h3
              id="spoof-rejection-heading"
              className="text-lg sm:text-xl font-bold text-red-950 leading-snug"
            >
              {headline}
            </h3>
            <p className="text-sm text-slate-800 leading-relaxed">{reasonBody}</p>
          </div>

          {/* Visual Inspection Note Callout */}
          {inspectionNote && (
            <div className="rounded-xl border border-red-200 bg-red-50/50 px-4 py-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-red-900">
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>{t.reportView.visualInspectionNoteLabel}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                {inspectionNote}
              </p>
            </div>
          )}

          {/* Civic Queue Protection Reminder */}
          <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
            {t.reportView.spoofQueueReminder}
          </p>

          {/* Retake Action Button */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                logFunctionCall('RoutingResultCard', 'onRetakeAfterRejection');
                onRetakeAfterRejection();
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.reportView.retakeLiveCivicPhoto}</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // 2. API / NETWORK ERROR FALLBACK
  if (apiError) {
    return (
      <section
        role="alert"
        aria-labelledby="routing-fallback-heading"
        className="bg-white border border-amber-300 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-700" />
          </div>
          <div className="space-y-1">
            <h3
              id="routing-fallback-heading"
              className="text-sm font-semibold text-slate-900"
            >
              {t.reportView.fallbackTitle}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {apiError.message}
            </p>
            <p className="text-xs text-slate-500">
              {t.reportView.errorFallbackPrefix}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              logFunctionCall('RoutingResultCard', 'onRetryVerification');
              onRetryVerification();
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{t.reportView.retryVerification}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              logFunctionCall('RoutingResultCard', 'onSaveFallbackLocally');
              onSaveFallbackLocally();
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{t.reportView.viewSavedInTracker}</span>
          </button>
        </div>
      </section>
    );
  }

  if (!submittedRecord) {
    return null;
  }

  const { routing } = submittedRecord;

  // 3. LOCALLY SAVED FALLBACK RECORD (NO AI ROUTING)
  if (!routing) {
    return (
      <section
        aria-labelledby="saved-offline-heading"
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3
              id="saved-offline-heading"
              className="text-base font-semibold text-slate-900"
            >
              {t.routingResult.savedToTrackerBadge}
            </h3>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {submittedRecord.id} · {getLocalizedLocalityName(submittedRecord.localityName, lang)}{' '}
              · {getLocalizedVerificationMode(submittedRecord.verificationMode, lang)}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 whitespace-nowrap">
            {t.reportView.fallbackTitle}
          </span>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          {t.reportView.errorFallbackPrefix}
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenTracker}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
          >
            <span>{t.routingResult.openInTracker}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onStartNewComplaint}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap"
          >
            {t.routingResult.reportAnotherIssue}
          </button>
        </div>
      </section>
    );
  }

  // Prefer ticket-level Marathi title/summary or dynamic Gemini localized labels when generated in active language
  const displayCategory =
    lang === 'mr' && submittedRecord.titleMr
      ? submittedRecord.titleMr
      : routing.responseLang === lang && routing.localizedCategoryLabel
        ? routing.localizedCategoryLabel
        : getLocalizedCategoryLabel(routing.issueCategory, lang);
  const displayUrgency =
    routing.responseLang === lang && routing.localizedUrgencyLabel
      ? routing.localizedUrgencyLabel
      : getLocalizedSeverityLabel(routing.severity, lang);
  const displaySummary =
    lang === 'mr'
      ? submittedRecord.summaryMr || routing.summaryMarathi || routing.summaryEnglish
      : routing.summaryEnglish;

  // 4. VERIFIED & ROUTED — FULL 4-TIER LADDER + BILINGUAL FORMAL DRAFTS + AUTO-SAVE BANNER
  return (
    <section
      aria-labelledby="routing-result-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6"
    >
      {/* Auto-Saved Confirmation Banner with Direct Link to SLA Escalation Tracker */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
          <div className="text-xs sm:text-sm text-emerald-950">
            <strong className="font-semibold">
              {t.routingResult.savedToTrackerBadge} ({submittedRecord.id})
            </strong>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>
              {t.routingResult.currentActiveTierLabel}:{' '}
              <strong>{getLocalizedTierCode(submittedRecord.currentTier, lang)}</strong>{' '}
              <span className="font-mono text-xs tabular-nums text-emerald-800">
                {formatSlaWindowTagForLang(routing.slaWindowHours, lang)}
              </span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            logFunctionCall('RoutingResultCard', 'onOpenTrackerBanner', {
              ticketId: submittedRecord.id,
            });
            onOpenTracker();
          }}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <span>{t.routingResult.openInTracker}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Prominent Green 'Gemini Authenticity Verified' (or Amber 'Needs Review') Badge + Classification Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {routing.authenticityVerdict === 'NEEDS_REVIEW' ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white shadow-sm whitespace-nowrap">
                <AlertTriangle className="w-4 h-4" />
                <span>{t.reportView.needsReviewBadge}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow-sm whitespace-nowrap">
                <ShieldCheck className="w-4 h-4" />
                <span>{t.routingResult.authenticityVerifiedBadge}</span>
              </span>
            )}

            <span className="text-xs font-medium text-slate-600">
              {getLocalizedEffortGroup(routing.slaSchedule.effortGroup, lang)}
            </span>
          </div>

          <h3
            id="routing-result-heading"
            className="text-xl sm:text-2xl font-bold text-slate-900"
          >
            {displayCategory}
          </h3>

          <p className="text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {submittedRecord.id}
            </span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{getLocalizedLocalityName(submittedRecord.localityName, lang)}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{getLocalizedAuthorityLabel(routing.responsibleAuthority, lang)}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{getLocalizedVerificationMode(submittedRecord.verificationMode, lang)}</span>
          </p>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
            {routing.responseLang === lang
              ? routing.visualInspectionNote || routing.authenticityReason
              : displaySummary}
          </p>
        </div>

        <span
          className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-semibold whitespace-nowrap ${getSeverityStyles(
            routing.severity
          )}`}
        >
          {t.routingResult.severityLabel}: {displayUrgency}
        </span>
      </div>

      {/* Verified Authority & Portal Action Cards (ONLY Active Tier Unlocked; Future Tiers Locked) */}
      <TierLadderCard
        ticketId={submittedRecord.id}
        localityName={submittedRecord.localityName}
        capturedAtIso={submittedRecord.createdAtIso}
        watermarkedImageUrl={submittedRecord.watermarkedImageUrl}
        currentTier={submittedRecord.currentTier}
        startingTier={routing.startingTier}
        passedTiers={submittedRecord.passedTiers}
        isResolved={submittedRecord.lifecycleStatus === 'resolved'}
        showScheduleSummary={true}
        authorityMap={routing.authorityMap}
        slaSchedule={routing.slaSchedule}
        formalDrafts={routing.formalDrafts}
        escalationLetters={submittedRecord.escalationLetters}
      />

      {/* Bilingual Formal Complaint Drafts (Toggle + Side-by-Side + Copy Toast) */}
      <BilingualDraftCard
        drafts={routing.formalDrafts}
        ticketId={submittedRecord.id}
      />

      {/* Bottom Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              logFunctionCall('RoutingResultCard', 'onOpenTrackerFooter', {
                ticketId: submittedRecord.id,
              });
              onOpenTracker();
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
          >
            <span>{t.routingResult.openInTracker}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              logFunctionCall('RoutingResultCard', 'onStartNewComplaint');
              onStartNewComplaint();
            }}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap"
          >
            {t.routingResult.reportAnotherIssue}
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
          <span>{t.reportView.auditedByModelPrefix}</span>
          <strong className="font-semibold text-slate-700">{routing.modelUsed}</strong>
          {routing.usedFallbackModel && (
            <span className="text-amber-700 font-semibold">
              {t.reportView.fallbackBadgeSuffix}
            </span>
          )}
        </span>
      </div>
    </section>
  );
}
