/**
 * @fileoverview Interactive Accountability Ticket Card for SLA Escalation Tracker
 *
 * Feature Description:
 * Renders an individual citizen grievance ticket inside the SLA Escalation Tracker
 * with strict citizen-driven escalation controls:
 * 1. Compressed watermarked thumbnail (GPS/timestamp/locality banner baked in).
 * 2. Active Duplicate Cluster highlight ribbon when 2+ unresolved tickets share a locality.
 * 3. Visual tier progress bar (4-step for MSEDCL, 3-step for Municipal) distinguishing
 *    Passed, Active, Check-In Due, Locked future tiers, and Resolved states.
 * 4. Live ticking countdown timer calculated from persisted `tierStartedAt`/`tierDeadlineAt`
 *    timestamps, stopping cleanly on `awaiting_checkin` or `resolved` (never silent auto-jump).
 * 5. Early Resolution control ('Mark as Resolved' -> lightweight inline confirmation with
 *    optional resolution note & 'Confirm Resolved').
 * 6. Demo control ('Simulate SLA Deadline Reached') entering persisted `awaiting_checkin`
 *    state with the exact citizen check-in prompt ('Resolved vs. Escalate' + Tier 3 Final
 *    Public / MLA Reminder edge case).
 * 7. Active-tier-only unlocked action workspace + muted Passed history + Locked future
 *    roadmap preview, with non-reverting Gemini retry on escalation API errors.
 *
 * Use Cases:
 * 1. Tracking live SLA countdowns and taking action only on the currently unlocked tier.
 * 2. Resolving grievances early with an inline citizen note.
 * 3. Confirming SLA breaches via check-in to unlock the next tier and draft live Gemini notices.
 */

import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Layers,
  Timer,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useSlaCountdown } from '../hooks/useSlaCountdown.ts';
import {
  formatCountdownRemaining,
  formatDateTimeForLang,
  formatNumberForLang,
  formatSlaWindowTagForLang,
  getLocalizedAuthorityLabel,
  getLocalizedCategoryLabel,
  getLocalizedDepartmentName,
  getLocalizedLocalityName,
  getLocalizedTierCode,
  getLocalizedVerificationMode,
  getLocalizedWardLabel,
} from '../i18n/translations.ts';
import {
  EscalationApiError,
  requestEscalationNotice,
} from '../services/escalationApi.ts';
import type {
  CivicComplaintRecord,
  EscalationLetterRecord,
  GenerateEscalationRequest,
} from '../types/complaint.ts';
import {
  computeBreachEscalationContext,
  formatTicketCoordinatesText,
  getNextEscalationTier,
  getTicketSlaSchedule,
  type LocalityClusterInfo,
} from '../utils/clusterDetection.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { DeadlineCheckInCard } from './DeadlineCheckInCard.tsx';
import { EarlyResolutionBox } from './EarlyResolutionBox.tsx';
import { TierLadderCard } from './TierLadderCard.tsx';
import { TierProgressBar } from './TierProgressBar.tsx';

/** Props for the ComplaintListItem component. */
export interface ComplaintListItemProps {
  complaint: CivicComplaintRecord;
  clusterInfo: LocalityClusterInfo | null;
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
}

/**
 * Renders a full citizen-controlled accountability card for a tracked civic complaint ticket.
 *
 * @param props - Ticket record, active cluster info, and persisted lifecycle callbacks.
 */
export function ComplaintListItem({
  complaint,
  clusterInfo,
  onDeadlineReached,
  onUnlockNextTier,
  onResumeTier3AfterReminder,
  onAttachEscalationLetter,
  onConfirmResolved,
  onRemoveComplaint,
}: ComplaintListItemProps) {
  const { lang, t } = useLanguage();
  const [isGeneratingNotice, setIsGeneratingNotice] = useState<boolean>(false);
  const [noticeError, setNoticeError] = useState<string | null>(null);
  const [pendingRetryPayload, setPendingRetryPayload] =
    useState<GenerateEscalationRequest | null>(null);

  const { routing } = complaint;
  const activeTier = complaint.currentTier ?? 'Tier 1';
  const startingTier: 'Tier 0' | 'Tier 1' =
    routing?.startingTier ?? (activeTier === 'Tier 0' ? 'Tier 0' : 'Tier 1');
  const nextTier = getNextEscalationTier(activeTier);
  const slaSchedule = getTicketSlaSchedule(complaint);

  const isResolved =
    complaint.lifecycleStatus === 'resolved' || complaint.status === 'Resolved';
  const isAwaitingCheckIn =
    !isResolved && complaint.lifecycleStatus === 'awaiting_checkin';
  const isClustered = !isResolved && Boolean(clusterInfo && clusterInfo.count >= 2);

  const countdown = useSlaCountdown(complaint, onDeadlineReached);

  /**
   * Dispatches a live Gemini escalation notice request and attaches it to the ticket.
   * On failure, preserves the unlocked tier progression and surfaces an inline Retry control.
   *
   * @param payload - Validated GenerateEscalationRequest payload.
   */
  async function invokeEscalationDraft(payload: GenerateEscalationRequest): Promise<void> {
    setNoticeError(null);
    setPendingRetryPayload(payload);
    setIsGeneratingNotice(true);

    try {
      const letter = await requestEscalationNotice(payload);
      onAttachEscalationLetter(complaint.id, letter);
      setPendingRetryPayload(null);
    } catch (err) {
      const targetTierLabel = getLocalizedTierCode(payload.targetTier, lang);
      const message =
        err instanceof EscalationApiError
          ? lang === 'mr'
            ? `${err.message} तुमची ${targetTierLabel} प्रगती जतन झाली आहे — औपचारिक नोटीस तयार करण्यासाठी पुन्हा प्रयत्न करा.`
            : `${err.message} Your unlocked ${payload.targetTier} progression has been saved — click Retry Notice to draft the formal letter.`
          : lang === 'mr'
            ? `${targetTierLabel} साठी औपचारिक नोटीस सध्या तयार होऊ शकली नाही. तुमची प्रगती जतन झाली आहे — कृपया पुन्हा प्रयत्न करा.`
            : `Could not draft the ${payload.targetTier} escalation notice right now. Your unlocked tier progression is saved — click Retry Notice.`;
      setNoticeError(message);
    } finally {
      setIsGeneratingNotice(false);
    }
  }

  /**
   * Handles citizen clicking 'No, Escalate to Tier [Next]' in the Deadline Check-In card:
   * 1. Immediately unlocks the next tier, marks the previous tier as Missed SLA, and resets
   *    persisted `tierStartedAt` / `tierDeadlineAt` timestamps.
   * 2. Calls the server-side Gemini API live to draft the formal Escalation Notice without
   *    reverting tier progression if the API temporarily fails.
   */
  async function handleConfirmEscalateNextTier(): Promise<void> {
    if (!nextTier || isResolved || isGeneratingNotice) {
      return;
    }

    const breachContext = computeBreachEscalationContext(complaint, nextTier, false);
    const issueCategory = routing?.issueCategory ?? 'Solid Waste / Garbage';
    const complaintSummary =
      routing?.summaryEnglish || complaint.complaintText || 'Unresolved civic grievance.';

    logFunctionCall('ComplaintListItem', 'handleConfirmEscalateNextTier', {
      ticketId: complaint.id,
      fromTier: activeTier,
      toTier: nextTier,
      elapsedHours: breachContext.elapsedHours,
      duplicateClusterCount: clusterInfo?.count ?? 1,
      lang,
    });

    // Step 1: Unlock next tier immediately (persisted in localStorage; never reverted on API error)
    onUnlockNextTier(complaint.id, nextTier, breachContext.elapsedHours);

    // Step 2: Generate formal Escalation Notice via shared server-side Gemini endpoint
    await invokeEscalationDraft({
      ticketId: complaint.id,
      issueCategory,
      localityName: complaint.localityName,
      coordinatesText: formatTicketCoordinatesText(complaint),
      targetTier: nextTier,
      isFinalReminder: false,
      elapsedHours: breachContext.elapsedHours,
      elapsedLabel: breachContext.elapsedLabel,
      priorUnresolvedSteps: breachContext.priorUnresolvedSteps,
      complaintSummary,
      duplicateClusterCount: clusterInfo?.count ?? 1,
      capturedAtIso: complaint.createdAtIso,
      lang,
    });
  }

  /**
   * Handles Tier 3 (Final Tier) edge case when citizen clicks
   * 'Still Unresolved — Draft Public / MLA Reminder' (never shows Tier 4).
   */
  async function handleDraftFinalMlaReminder(): Promise<void> {
    if (isResolved || isGeneratingNotice) {
      return;
    }

    const breachContext = computeBreachEscalationContext(complaint, 'Tier 3', true);
    const issueCategory = routing?.issueCategory ?? 'Solid Waste / Garbage';
    const complaintSummary =
      routing?.summaryEnglish || complaint.complaintText || 'Unresolved civic grievance.';

    logFunctionCall('ComplaintListItem', 'handleDraftFinalMlaReminder', {
      ticketId: complaint.id,
      elapsedHours: breachContext.elapsedHours,
      duplicateClusterCount: clusterInfo?.count ?? 1,
      lang,
    });

    // Resume Tier 3 active tracking window cleanly before drafting the final public reminder
    onResumeTier3AfterReminder(complaint.id, breachContext.elapsedHours);

    await invokeEscalationDraft({
      ticketId: complaint.id,
      issueCategory,
      localityName: complaint.localityName,
      coordinatesText: formatTicketCoordinatesText(complaint),
      targetTier: 'Tier 3',
      isFinalReminder: true,
      elapsedHours: breachContext.elapsedHours,
      elapsedLabel: breachContext.elapsedLabel,
      priorUnresolvedSteps: breachContext.priorUnresolvedSteps,
      complaintSummary,
      duplicateClusterCount: clusterInfo?.count ?? 1,
      capturedAtIso: complaint.createdAtIso,
      lang,
    });
  }

  /**
   * Retries a failed escalation notice generation without changing the unlocked tier.
   */
  async function handleRetryFailedNotice(): Promise<void> {
    if (!pendingRetryPayload || isGeneratingNotice) {
      return;
    }
    logFunctionCall('ComplaintListItem', 'handleRetryFailedNotice', {
      ticketId: complaint.id,
      targetTier: pendingRetryPayload.targetTier,
      lang,
    });
    await invokeEscalationDraft({ ...pendingRetryPayload, lang });
  }

  const localizedActiveTier = getLocalizedTierCode(activeTier, lang);
  const localizedLocality = getLocalizedLocalityName(complaint.localityName, lang);
  const localizedCategory = routing
    ? routing.responseLang === lang && routing.localizedCategoryLabel
      ? routing.localizedCategoryLabel
      : getLocalizedCategoryLabel(routing.issueCategory, lang)
    : lang === 'mr'
      ? 'नागरी तक्रार (तपासणी प्रलंबित)'
      : 'Civic Grievance (Pending AI Triage)';

  const localizedCardTitle =
    lang === 'mr' && complaint.titleMr ? complaint.titleMr : localizedCategory;

  const localizedAuthority = routing
    ? lang === 'mr' && complaint.authorityLabelMr
      ? complaint.authorityLabelMr
      : getLocalizedAuthorityLabel(routing.responsibleAuthority, lang)
    : lang === 'mr'
      ? 'पुणे / पिंपरी-चिंचवड'
      : 'Pune / PCMC';

  const localizedDepartment = routing
    ? lang === 'mr' && complaint.departmentNameMr
      ? complaint.departmentNameMr
      : getLocalizedDepartmentName(routing.authorityDepartment, lang)
    : lang === 'mr'
      ? 'नागरी विभाग'
      : 'Civic Department';

  const localizedAddressLine =
    lang === 'mr'
      ? complaint.addressMr ||
        complaint.wardLabelMr ||
        getLocalizedWardLabel(complaint.localityName, complaint.wardLabel, 'mr')
      : complaint.streetLabel ||
        getLocalizedWardLabel(complaint.localityName, complaint.wardLabel, 'en');

  const localizedCountdownText = isResolved
    ? lang === 'mr'
      ? 'थांबला · सुटली'
      : 'Stopped · Resolved'
    : formatCountdownRemaining(
        countdown.remainingMs,
        isAwaitingCheckIn || countdown.remainingMs <= 0,
        lang
      );

  const localizedWindowTag = formatSlaWindowTagForLang(countdown.totalWindowHours, lang);

  // Semantic status badge styling
  let statusBadgeClasses = 'border-blue-200 bg-blue-50 text-blue-800';
  let statusLabel = `${t.ticketCard.statusActive} · ${localizedActiveTier}`;
  let statusIcon = <Clock className="w-3.5 h-3.5" />;

  if (isResolved) {
    statusBadgeClasses = 'border-emerald-300 bg-emerald-100 text-emerald-900';
    statusLabel = t.ticketCard.statusResolved;
    statusIcon = <CheckCircle2 className="w-3.5 h-3.5" />;
  } else if (isAwaitingCheckIn) {
    statusBadgeClasses = 'border-amber-400 bg-amber-100 text-amber-950';
    statusLabel = `${t.ticketCard.statusCheckInDue} · ${localizedActiveTier}`;
    statusIcon = <AlertTriangle className="w-3.5 h-3.5" />;
  } else if (complaint.status === 'Pending Verification') {
    statusBadgeClasses = 'border-amber-200 bg-amber-50 text-amber-900';
    statusLabel = lang === 'mr' ? 'तपासणी प्रलंबित' : 'Pending Verification';
    statusIcon = <AlertTriangle className="w-3.5 h-3.5" />;
  }

  return (
    <article
      className={`bg-white rounded-2xl p-4 sm:p-5 space-y-4 transition-colors border ${
        isResolved
          ? 'border-emerald-200 bg-emerald-50/15'
          : isAwaitingCheckIn
            ? 'border-amber-400 ring-1 ring-amber-200'
            : isClustered
              ? 'border-amber-300 ring-1 ring-amber-200/80'
              : 'border-slate-200'
      }`}
    >
      {/* Active Duplicate Cluster Highlight Ribbon */}
      {isClustered && clusterInfo && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Layers className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {t.ticketCard.duplicateClusterBadge} ·{' '}
              {formatNumberForLang(clusterInfo.count, lang)} {t.trackerView.activeIssuesUnit}{' '}
              ({getLocalizedLocalityName(clusterInfo.localityName, lang)})
            </span>
          </span>
          <span className="font-mono text-[11px] tabular-nums text-amber-800">
            {lang === 'mr' ? 'प्रभाग प्राधान्य' : 'Clustered Area Priority'}
          </span>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-4">
        {/* Watermarked Evidence Thumbnail */}
        <div className="w-full md:w-56 shrink-0 space-y-1.5">
          {complaint.watermarkedImageUrl ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 aspect-[4/3]">
              <img
                src={complaint.watermarkedImageUrl}
                alt={`${t.camera.watermarkAlt} (${complaint.id})`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-100 aspect-[4/3] flex flex-col items-center justify-center text-slate-400 gap-1.5">
              <ImageIcon className="w-6 h-6" />
              <span className="text-xs">{lang === 'mr' ? 'फोटो नाही' : 'No Photo'}</span>
            </div>
          )}

          {complaint.isSeedSample && (
            <p className="text-[11px] text-slate-500 text-center">
              {t.ticketCard.seedSampleBadge} ({localizedLocality})
            </p>
          )}
        </div>

        {/* Complaint Header, Metadata, and Live Countdown */}
        <div className="flex-1 min-w-0 space-y-3">
          {/* Title + Status Badge + Delete */}
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="space-y-1 min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {localizedCardTitle}
              </h3>
              <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {complaint.id}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-700">{localizedLocality}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatDateTimeForLang(complaint.createdAtIso, lang)}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    complaint.verificationMode === 'LIVE VERIFIED'
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-amber-700'
                  }
                >
                  {getLocalizedVerificationMode(complaint.verificationMode, lang)}
                </span>
              </p>
              {localizedAddressLine && (
                <p className="text-xs text-slate-500 leading-snug">
                  {localizedAddressLine}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${statusBadgeClasses}`}
              >
                {statusIcon}
                <span>{statusLabel}</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  logFunctionCall('ComplaintListItem', 'onRemoveComplaint', {
                    id: complaint.id,
                  });
                  onRemoveComplaint(complaint.id);
                }}
                aria-label={
                  lang === 'mr'
                    ? `तक्रार ${complaint.id} काढून टाका`
                    : `Remove ticket ${complaint.id}`
                }
                title={
                  lang === 'mr'
                    ? 'स्थानिक ट्रॅकरमधून काढून टाका'
                    : 'Remove from local tracker'
                }
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Authority & Live Countdown Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold text-slate-900">
                  {localizedAuthority}
                </span>{' '}
                <span className="text-slate-500 text-xs">
                  ({localizedDepartment})
                </span>
              </div>
            </div>

            {/* Live Ticking Countdown (Stops on awaiting_checkin & resolved) */}
            <div
              className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs shrink-0 ${
                isResolved
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : isAwaitingCheckIn
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-blue-200 bg-white text-slate-900'
              }`}
            >
              {isResolved ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              ) : (
                <Timer className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              )}
              <span className="font-medium text-slate-600">
                {isResolved
                  ? `${t.ticketCard.slaDeadlineLabel}:`
                  : lang === 'mr'
                    ? `${localizedActiveTier} मुदत:`
                    : `${localizedActiveTier} Deadline:`}
              </span>
              <span className="font-mono font-bold tabular-nums">
                {localizedCountdownText}
              </span>
              {!isResolved && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  {localizedWindowTag}
                </span>
              )}
            </div>
          </div>

          {/* Bilingual Summary / Description */}
          <div className="space-y-1.5 text-sm text-slate-700 leading-relaxed">
            {routing ? (
              lang === 'mr' ? (
                <>
                  <p>{complaint.summaryMr || routing.summaryMarathi || complaint.complaintText}</p>
                  {!isResolved && complaint.escalationNoteMr && (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {complaint.escalationNoteMr}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p>{routing.summaryEnglish}</p>
                  <p className="text-slate-600 text-xs sm:text-sm">
                    {routing.summaryMarathi}
                  </p>
                </>
              )
            ) : (
              <p>
                {lang === 'mr'
                  ? complaint.summaryMr || complaint.complaintText
                  : complaint.complaintText}
              </p>
            )}
          </div>

          {/* Resolved Completion Badge with Saved Resolution Note & Exact Timestamp */}
          {isResolved && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 space-y-1 text-xs text-emerald-950">
              <p className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {t.ticketCard.resolvedBannerTitle}
                  {complaint.resolvedAtIso
                    ? ` · ${t.ticketCard.resolvedOnPrefix} ${formatDateTimeForLang(complaint.resolvedAtIso, lang)}`
                    : ''}
                </span>
              </p>
              {(complaint.resolutionNote || complaint.resolutionNoteMr) && (
                <p className="text-emerald-900">
                  <strong className="font-semibold">
                    {t.ticketCard.resolutionNotePrefix}
                  </strong>{' '}
                  {lang === 'mr' && complaint.resolutionNoteMr
                    ? complaint.resolutionNoteMr
                    : complaint.resolutionNote}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Visual Progress Bar (4-step MSEDCL / 3-step Municipal: Passed / Active / Locked) */}
      <TierProgressBar
        currentTier={activeTier}
        startingTier={startingTier}
        passedTiers={complaint.passedTiers}
        lifecycleStatus={complaint.lifecycleStatus}
        slaSchedule={slaSchedule}
      />

      {/* INTERACTIVE DEADLINE CHECK-IN CARD (Shown when lifecycleStatus === 'awaiting_checkin') */}
      {isAwaitingCheckIn && (
        <DeadlineCheckInCard
          ticketId={complaint.id}
          currentTier={activeTier}
          nextTier={nextTier}
          isBusy={isGeneratingNotice}
          onConfirmResolved={onConfirmResolved}
          onEscalateToNextTier={() => void handleConfirmEscalateNextTier()}
          onDraftFinalMlaReminder={() => void handleDraftFinalMlaReminder()}
        />
      )}

      {/* OPEN TICKET CONTROLS: Early 'Mark as Resolved' + 'Simulate SLA Deadline Reached' */}
      {!isResolved && !isAwaitingCheckIn && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 pt-0.5">
          <EarlyResolutionBox
            ticketId={complaint.id}
            disabled={isGeneratingNotice}
            onConfirmResolved={onConfirmResolved}
          />

          <button
            type="button"
            disabled={isGeneratingNotice}
            onClick={() => {
              logFunctionCall('ComplaintListItem', 'clickSimulateSlaDeadlineReached', {
                ticketId: complaint.id,
                currentTier: activeTier,
              });
              onDeadlineReached(complaint.id);
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Clock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{t.ticketCard.simulateDeadlineBtn}</span>
          </button>
        </div>
      )}

      {/* ACTIVE TIER ONLY (UNLOCKED) + PASSED HISTORY + LOCKED FUTURE ROADMAP */}
      {routing && (
        <TierLadderCard
          ticketId={complaint.id}
          localityName={complaint.localityName}
          capturedAtIso={complaint.createdAtIso}
          watermarkedImageUrl={complaint.watermarkedImageUrl}
          currentTier={activeTier}
          startingTier={startingTier}
          passedTiers={complaint.passedTiers}
          isResolved={isResolved}
          showScheduleSummary={false}
          authorityMap={routing.authorityMap}
          slaSchedule={slaSchedule}
          formalDrafts={routing.formalDrafts}
          escalationLetters={complaint.escalationLetters}
          escalationCardContext={{
            issueCategory: routing.issueCategory,
            responsibleAuthority: routing.responsibleAuthority,
            wardLabel: complaint.wardLabel,
            dateReportedIso: complaint.createdAtIso,
            watermarkedImageUrl: complaint.watermarkedImageUrl,
            verificationMode: complaint.verificationMode,
            authorityMap: routing.authorityMap,
          }}
          isGeneratingNotice={isGeneratingNotice}
          noticeError={noticeError}
          onRetryNotice={pendingRetryPayload ? () => void handleRetryFailedNotice() : undefined}
        />
      )}
    </article>
  );
}
