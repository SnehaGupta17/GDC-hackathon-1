/**
 * @fileoverview Strict Active-Tier Action Card & Locked Future Roadmap (Shared Across Both Tabs)
 *
 * Feature Description:
 * Enforces strict tier locking on BOTH the post-verification Result Card ('Report Issue' tab)
 * and every ticket card in 'SLA Escalation Tracker':
 * 1. Passed Tiers: Rendered as collapsed/muted 'Missed SLA / Escalated' history steps so
 *    citizens can review what was already tried without active action clutter.
 * 2. Active Tier ONLY: Unlocked with exact working action buttons:
 *    - Tier 0 (MSEDCL Apartment / Home Power Outage ONLY): Local MSEDCL Sub-Station / Lineman
 *      placeholder contact + Missed Call (02250897100) + 24x7 Helpline (1912 + alternates) +
 *      Instant SMS (9930399303 NOPOWER).
 *    - Tier 1 (Municipal PCMC / PMC starting active directly, OR MSEDCL after Tier 0 escalation):
 *      Verified Portal deep link + copyable dropdown badge + PCMC WhatsApp (919922501450) /
 *      PMC WhatsApp (919689900002 + inline Download Watermarked Photo + 24x7 Toll-Free 18001030222)
 *      + Official Email + generated Tier 1 Escalation Notice (when escalated from Tier 0).
 *    - Tier 2 (Ward Officer & Local Nagarsevak — unlocked only after Tier 1 missed SLA):
 *      Ward Office contact details + live generated Tier 2 Escalation Notice.
 *    - Tier 3 (Local MLA — unlocked only after Tier 2 missed SLA):
 *      Constituency MLA office details + live generated Tier 3 Escalation Notice & any final reminder.
 * 3. Upcoming Future Tiers: Rendered as a crisp locked roadmap preview with a Lock icon,
 *    muted styling, NO active dial/portal/WhatsApp/email buttons, authority role, SLA window,
 *    and a 1-line explanation of what happens next if the current deadline is missed.
 *
 * Use Cases:
 * 1. Rendering the verified Result Card right after 'Verify & Route Complaint'.
 * 2. Rendering each ticket's live progression & unlocked actions in 'SLA Escalation Tracker'.
 */

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Landmark,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquareText,
  Phone,
  PhoneCall,
  PhoneMissed,
  RefreshCw,
  Users,
  Zap,
} from 'lucide-react';
import { findLocalityByName } from '../config/appConfig.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  formatSlaWindowTagForLang,
  getLocalizedAuthorityLabel,
  getLocalizedDepartmentName,
  getLocalizedEffortGroup,
  getLocalizedJurisdictionNote,
  getLocalizedLocalityOfficials,
  getLocalizedMsedclTier0Copy,
  getLocalizedPortalInstructions,
  getLocalizedPortalName,
  getLocalizedSlaScheduleSummary,
  getLocalizedTierCode,
  getLocalizedTierRole,
  getLocalizedWhatsappLabel,
  getLocalizedWhatsappReminder,
  getLocalizedWindowLabel,
  toDevanagariDigits,
} from '../i18n/translations.ts';
import type {
  AuthorityEscalationMap,
  BilingualFormalDrafts,
  EscalationLetterRecord,
  EscalationTierLevel,
  SlaSchedule,
} from '../types/complaint.ts';
import { copyTextToClipboard } from '../utils/clipboard.ts';
import type { EscalationCardInput } from '../utils/escalationCardCanvas.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { downloadWatermarkedDataUrl } from '../utils/watermarkCanvas.ts';
import { EscalationCardPreviewModal } from './EscalationCardPreviewModal.tsx';
import {
  EscalationNoticePanel,
  type EscalationCardTicketContext,
} from './EscalationNoticePanel.tsx';

/** Props for the TierLadderCard component. */
export interface TierLadderCardProps {
  ticketId: string;
  localityName: string;
  capturedAtIso: string;
  watermarkedImageUrl: string;
  currentTier: EscalationTierLevel;
  startingTier: 'Tier 0' | 'Tier 1';
  passedTiers?: EscalationTierLevel[];
  isResolved?: boolean;
  showScheduleSummary?: boolean;
  authorityMap: AuthorityEscalationMap;
  slaSchedule: SlaSchedule;
  formalDrafts: BilingualFormalDrafts;
  escalationLetters?: EscalationLetterRecord[];
  escalationCardContext?: EscalationCardTicketContext;
  isGeneratingNotice?: boolean;
  noticeError?: string | null;
  onRetryNotice?: () => void;
}

/**
 * Builds a pre-filled WhatsApp deep link using the authority WhatsApp number and formal draft.
 *
 * @param whatsappNumber - Digits-only WhatsApp destination number.
 * @param localityName - Selected Pune/PCMC locality name.
 * @param ticketId - NagarSetu ticket reference.
 * @param formalDrafts - Gemini English and Marathi formal grievance drafts.
 * @returns Fully encoded https://wa.me/... URL.
 */
function buildWhatsAppUrl(
  whatsappNumber: string,
  localityName: string,
  ticketId: string,
  formalDrafts: BilingualFormalDrafts
): string {
  const digits = whatsappNumber.replace(/\D/g, '');
  const message = `${formalDrafts.english}\n\nArea / Locality: ${localityName}\nRef: ${ticketId} (via NagarSetu)`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Builds a pre-filled mailto: link addressed to the matched municipal/utility department.
 *
 * @param email - Matched department placeholder email address.
 * @param subject - Pre-formatted subject line.
 * @param ticketId - NagarSetu ticket reference.
 * @param formalDrafts - Gemini English and Marathi formal grievance drafts.
 * @returns Fully encoded mailto: URI.
 */
function buildMailtoUrl(
  email: string,
  subject: string,
  ticketId: string,
  formalDrafts: BilingualFormalDrafts
): string {
  const body = `${formalDrafts.english}\n\n---\n\n${formalDrafts.marathi}\n\nReference ID: ${ticketId}`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
    `${subject} [${ticketId}]`
  )}&body=${encodeURIComponent(body)}`;
}

/**
 * Renders Passed tier history, the single unlocked Active tier with working buttons,
 * and Locked future roadmap tiers with zero active buttons.
 *
 * @param props - Ticket tier state, authority directory, SLA schedule, drafts, and escalation notices.
 */
export function TierLadderCard({
  ticketId,
  localityName,
  capturedAtIso,
  watermarkedImageUrl,
  currentTier,
  startingTier,
  passedTiers = [],
  isResolved = false,
  showScheduleSummary = true,
  authorityMap,
  slaSchedule,
  formalDrafts,
  escalationLetters = [],
  escalationCardContext,
  isGeneratingNotice = false,
  noticeError = null,
  onRetryNotice,
}: TierLadderCardProps) {
  const { lang, t } = useLanguage();
  const [copiedCategory, setCopiedCategory] = useState(false);
  const [showFallbackCardModal, setShowFallbackCardModal] = useState(false);

  useEffect(() => {
    if (!copiedCategory) {
      return;
    }
    const timer = window.setTimeout(() => setCopiedCategory(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedCategory]);

  const { tier0, tier1, tier2, tier3 } = authorityMap;
  const isMsedcl = tier1.authority === 'MSEDCL';
  const isPmc = tier1.authority === 'Pune PMC';
  const isPcmc = tier1.authority === 'PCMC';

  const localizedMsedclTier0 = getLocalizedMsedclTier0Copy(tier0, lang);
  const localizedOfficials = getLocalizedLocalityOfficials(localityName, authorityMap, lang);
  const localizedDeptName = getLocalizedDepartmentName(tier1.departmentName, lang);
  const localizedPortalName = getLocalizedPortalName(tier1.portalName, lang);
  const localizedPortalInstructions = getLocalizedPortalInstructions(
    tier1.authority,
    tier1.portalName,
    tier1.portalCategoryToSelect,
    tier1.portalInstructions,
    lang
  );
  const localizedWhatsappLabel = getLocalizedWhatsappLabel(
    tier1.authority,
    tier1.whatsappLabel,
    lang
  );
  const localizedWhatsappReminder = getLocalizedWhatsappReminder(
    tier1.authority,
    tier1.whatsappReminderNote,
    lang
  );
  const localizedJurisdictionNote = getLocalizedJurisdictionNote(
    localityName,
    tier1.jurisdictionNote,
    lang
  );
  const localizedSlaSummaryLine = getLocalizedSlaScheduleSummary(slaSchedule, lang);

  const ladderOrder: EscalationTierLevel[] =
    startingTier === 'Tier 0'
      ? ['Tier 0', 'Tier 1', 'Tier 2', 'Tier 3']
      : ['Tier 1', 'Tier 2', 'Tier 3'];

  const activeIdx = Math.max(0, ladderOrder.indexOf(currentTier));
  const resolvedPassedTiers = ladderOrder.filter(
    (tier, idx) => idx < activeIdx || passedTiers.includes(tier)
  );
  const lockedFutureTiers = ladderOrder.filter((_, idx) => idx > activeIdx);

  const whatsappHref = buildWhatsAppUrl(
    tier1.whatsappNumber,
    localityName,
    ticketId,
    formalDrafts
  );
  const mailtoHref = buildMailtoUrl(
    tier1.officialEmail,
    tier1.emailSubjectPrefix,
    ticketId,
    formalDrafts
  );

  /**
   * Copies the exact portal dropdown category text to the clipboard.
   */
  async function handleCopyPortalCategory(): Promise<void> {
    logFunctionCall('TierLadderCard', 'handleCopyPortalCategory', {
      ticketId,
      portalCategory: tier1.portalCategoryToSelect,
    });
    const ok = await copyTextToClipboard(tier1.portalCategoryToSelect);
    if (ok) {
      setCopiedCategory(true);
    }
  }

  /**
   * Downloads the compressed watermarked JPEG directly from the PMC Tier 1 action card.
   */
  function handleDownloadPhotoForWhatsApp(): void {
    if (!watermarkedImageUrl) {
      return;
    }
    logFunctionCall('TierLadderCard', 'handleDownloadPhotoForWhatsApp', {
      ticketId,
      localityName,
    });
    downloadWatermarkedDataUrl(watermarkedImageUrl, localityName, capturedAtIso);
  }

  /**
   * Returns metadata describing a passed or locked tier step cleanly without exposing active links.
   *
   * @param tier - Tier identifier.
   * @returns Authority title, SLA window, and next-step description.
   */
  function describeTierStep(tier: EscalationTierLevel): {
    label: string;
    authorityTitle: string;
    slaWindow: string;
    passedSummary: string;
    lockedNextLine: string;
  } {
    const localizedTierCode = getLocalizedTierCode(tier, lang);
    const localizedRole = getLocalizedTierRole(tier, lang);

    if (tier === 'Tier 0') {
      return {
        label: `${localizedTierCode} · ${localizedRole}`,
        authorityTitle: `${localizedMsedclTier0.name} (${localizedMsedclTier0.role})`,
        slaWindow: `${getLocalizedWindowLabel(slaSchedule.tiers.tier0.windowLabel, lang)} ${formatSlaWindowTagForLang(slaSchedule.tiers.tier0.windowHours, lang)}`,
        passedSummary: t.tierLadder.passedTier0Summary,
        lockedNextLine: t.tierLadder.lockedUnlockHint,
      };
    }
    if (tier === 'Tier 1') {
      return {
        label: isMsedcl
          ? `${localizedTierCode} · ${t.tierLadder.lockedTier1MsedclDesc}`
          : `${localizedTierCode} · ${localizedPortalName}`,
        authorityTitle: `${getLocalizedAuthorityLabel(tier1.authority, lang)} — ${localizedDeptName}`,
        slaWindow: `${getLocalizedWindowLabel(slaSchedule.tiers.tier1.windowLabel, lang)} ${formatSlaWindowTagForLang(slaSchedule.tiers.tier1.windowHours, lang)}`,
        passedSummary: t.tierLadder.passedTier1Summary,
        lockedNextLine: isMsedcl
          ? t.tierLadder.lockedTier1MsedclDesc
          : t.tierLadder.lockedTier1MunicipalDesc,
      };
    }
    if (tier === 'Tier 2') {
      return {
        label: `${localizedTierCode} · ${localizedRole}`,
        authorityTitle: `${localizedOfficials.wardOfficerName} · ${localizedOfficials.nagarsevakName}`,
        slaWindow: `${getLocalizedWindowLabel(slaSchedule.tiers.tier2.windowLabel, lang)} ${formatSlaWindowTagForLang(slaSchedule.tiers.tier2.windowHours, lang)}`,
        passedSummary: t.tierLadder.passedTier2Summary,
        lockedNextLine: t.tierLadder.lockedTier2Desc,
      };
    }
    return {
      label: `${localizedTierCode} · ${localizedRole}`,
      authorityTitle: `${localizedOfficials.mlaName} (${localizedOfficials.constituency})`,
      slaWindow: getLocalizedWindowLabel(slaSchedule.tiers.tier3.windowLabel, lang),
      passedSummary: `${localizedTierCode} (${localizedOfficials.constituency})`,
      lockedNextLine: t.tierLadder.lockedTier3Desc,
    };
  }

  const hasTier2Or3Letter = escalationLetters.some(
    (letter) => letter.tier === 'Tier 2' || letter.tier === 'Tier 3'
  );

  // Fallback card payload when ticket is at Tier 2 or Tier 3 before a Gemini escalation notice arrives
  const fallbackCardInput: EscalationCardInput | null =
    (currentTier === 'Tier 2' || currentTier === 'Tier 3') &&
    !hasTier2Or3Letter &&
    escalationCardContext
      ? (() => {
          const isTier3 = currentTier === 'Tier 3';
          const localityInfo = findLocalityByName(localityName);
          const resolvedWard =
            escalationCardContext.wardLabel || localityInfo?.wardLabel || localityName;
          return {
            ticketId,
            localityName,
            wardLabel: resolvedWard,
            issueCategory: escalationCardContext.issueCategory,
            responsibleAuthority: escalationCardContext.responsibleAuthority,
            activeTier: isTier3 ? 'Tier 3' : 'Tier 2',
            dateReportedIso: escalationCardContext.dateReportedIso,
            missedSlaWindowText: isTier3
              ? `Tier 1 (${slaSchedule.tiers.tier1.windowLabel}) & Tier 2 (${slaSchedule.tiers.tier2.windowLabel}) SLA missed`
              : `Tier 1 (${slaSchedule.tiers.tier1.windowLabel}) SLA missed`,
            escalatedAuthorityRole: isTier3
              ? 'Constituency MLA'
              : 'Ward Officer & Nagarsevak',
            escalatedAuthorityName: isTier3
              ? `${authorityMap.tier3.mlaName} (${authorityMap.tier3.constituency})`
              : `${authorityMap.tier2.wardOfficerName} / ${authorityMap.tier2.nagarsevakName}`,
            englishSummary: formalDrafts.english,
            marathiSummary: formalDrafts.marathi,
            watermarkedImageUrl: escalationCardContext.watermarkedImageUrl,
            verificationMode: escalationCardContext.verificationMode,
          };
        })()
      : null;

  // Inline notice drafting / error retry UI shared inside unlocked Tier 1 (MSEDCL), Tier 2, and Tier 3
  const renderNoticeStateBlock = () => (
    <div className="space-y-2.5">
      {isGeneratingNotice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-3 flex items-center gap-2.5 text-xs font-medium text-blue-900">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
          <span>{t.deadlineCheckIn.draftingNoticeBtn}</span>
        </div>
      )}

      {noticeError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2 text-xs text-red-900">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{noticeError}</span>
          </div>
          {onRetryNotice && (
            <button
              type="button"
              disabled={isGeneratingNotice}
              onClick={onRetryNotice}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t.deadlineCheckIn.retryNoticeBtn}</span>
            </button>
          )}
        </div>
      )}

      {escalationLetters.length > 0 && (
        <EscalationNoticePanel
          ticketId={ticketId}
          localityName={localityName}
          letters={escalationLetters}
          cardContext={escalationCardContext}
        />
      )}

      {fallbackCardInput && !isGeneratingNotice && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <p className="text-xs text-slate-700">
            {t.escalationCardModal.modalSubtitle}
          </p>
          <button
            type="button"
            onClick={() => setShowFallbackCardModal(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{t.escalationNotice.previewDownloadCardBtn}</span>
          </button>
        </div>
      )}

      {showFallbackCardModal && fallbackCardInput && (
        <EscalationCardPreviewModal
          cardInput={fallbackCardInput}
          onClose={() => setShowFallbackCardModal(false)}
        />
      )}
    </div>
  );

  return (
    <div className="space-y-3.5">
      {/* Optional SLA Overview Line (shown on Result Card) */}
      {showScheduleSummary && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 space-y-1">
          <p className="text-xs font-semibold text-slate-900">
            {t.routingResult.slaRoadmapHeading} ·{' '}
            {getLocalizedEffortGroup(slaSchedule.effortGroup, lang)}
          </p>
          <p className="text-xs text-slate-600 leading-relaxed font-mono">
            {localizedSlaSummaryLine}
          </p>
        </div>
      )}

      {/* 1. PASSED TIERS — COLLAPSED / MUTED 'MISSED SLA / ESCALATED' HISTORY */}
      {resolvedPassedTiers.length > 0 && (
        <div className="space-y-2" aria-label={t.tierLadder.passedHistoryHeading}>
          {resolvedPassedTiers.map((tier) => {
            const info = describeTierStep(tier);
            return (
              <div
                key={tier}
                className="rounded-xl border border-amber-200/80 bg-amber-50/40 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                      <AlertTriangle className="w-3 h-3" />
                      <span>{t.tierLadder.passedTierBadge}</span>
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      {info.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {info.passedSummary}
                  </p>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                  {t.tierLadder.slaWindowPrefix} {info.slaWindow}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. CURRENTLY ACTIVE TIER ONLY — UNLOCKED WITH WORKING ACTION BUTTONS */}
      {!isResolved && currentTier === 'Tier 0' && tier0.applicableForIssue && isMsedcl && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/50 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-emerald-800 inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {t.tierLadder.activeTierBadge} · {getLocalizedTierCode('Tier 0', lang)}
                </span>
              </p>
              <h4 className="text-base font-bold text-slate-900">
                {localizedMsedclTier0.name}
              </h4>
              <p className="text-xs sm:text-sm text-slate-700">
                {localizedMsedclTier0.role}
              </p>
            </div>

            <span className="font-mono text-xs font-semibold tabular-nums text-emerald-900 bg-white border border-emerald-200 rounded-lg px-2.5 py-1 whitespace-nowrap">
              {t.tierLadder.slaWindowPrefix}{' '}
              {getLocalizedWindowLabel(tier0.slaWindowLabel, lang)}{' '}
              {formatSlaWindowTagForLang(slaSchedule.tiers.tier0.windowHours, lang)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-emerald-200 p-3.5">
            <div className="space-y-0.5 text-xs text-slate-700">
              <p>
                <strong className="font-semibold text-slate-900">
                  {t.tierLadder.msedclInstantHeading}:
                </strong>{' '}
                {localizedMsedclTier0.actionGoal}
              </p>
              <p className="font-mono tabular-nums text-slate-600">
                {t.tierLadder.msedclLinemanLabel}: {localizedMsedclTier0.phoneDisplay}
              </p>
            </div>

            <a
              href={tier0.phoneTelHref}
              onClick={() =>
                logFunctionCall('TierLadderCard', 'callTechnicianNow', {
                  ticketId,
                  role: tier0.role,
                })
              }
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-4 h-4" />
              <span>{t.tierLadder.msedclCallLinemanBtn}</span>
            </a>
          </div>

          {tier0.msedclInstantActions && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Missed Call Auto-Register */}
              <div className="rounded-xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">
                    {t.tierLadder.msedclMissedCallBtn}
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {localizedMsedclTier0.missedCallNote}
                  </p>
                </div>
                <a
                  href={tier0.msedclInstantActions.missedCallTelHref}
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'msedclMissedCall', { ticketId })
                  }
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors text-center"
                >
                  <PhoneMissed className="w-4 h-4 shrink-0" />
                  <span>
                    {t.tierLadder.msedclMissedCallBtn} (
                    {localizedMsedclTier0.missedCallDisplay})
                  </span>
                </a>
              </div>

              {/* 24x7 Toll-Free Helpline */}
              <div className="rounded-xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">
                    {t.tierLadder.msedclHelplineBtn}
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {t.tierLadder.msedclAlternateHelplines}{' '}
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {localizedMsedclTier0.tollFreeAlternates}
                    </span>
                  </p>
                </div>
                <a
                  href={tier0.msedclInstantActions.tollFreePrimaryTelHref}
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'msedclTollFree1912', { ticketId })
                  }
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors text-center"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>
                    {t.tierLadder.msedclHelplineBtn} (
                    {localizedMsedclTier0.tollFreePrimaryDisplay})
                  </span>
                </a>
              </div>

              {/* Instant SMS */}
              <div className="rounded-xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">
                    {t.tierLadder.msedclSmsBtn} ({localizedMsedclTier0.smsNumber})
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {localizedMsedclTier0.smsHelperNote}
                  </p>
                </div>
                <a
                  href={tier0.msedclInstantActions.smsHref}
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'msedclInstantSms', { ticketId })
                  }
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200/80 border border-slate-300 rounded-xl transition-colors text-center"
                >
                  <MessageSquareText className="w-4 h-4 shrink-0 text-blue-700" />
                  <span>{t.tierLadder.msedclSmsBtn} (NOPOWER)</span>
                </a>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {t.tierLadder.msedclSampleDisclaimer}
          </p>
        </div>
      )}

      {!isResolved && currentTier === 'Tier 1' && (
        <div className="rounded-2xl border border-blue-300 bg-blue-50/35 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>
                  {t.tierLadder.activeTierBadge} · {getLocalizedTierCode('Tier 1', lang)} (
                  {getLocalizedTierRole('Tier 1', lang)})
                </span>
              </p>
              <h4 className="text-base font-bold text-slate-900">
                {getLocalizedAuthorityLabel(tier1.authority, lang)} — {localizedDeptName}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {localizedPortalInstructions}
              </p>
              {localizedJurisdictionNote && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5">
                  {localizedJurisdictionNote}
                </p>
              )}
            </div>

            <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 bg-white border border-slate-200 rounded-lg px-2.5 py-1 whitespace-nowrap">
              {t.tierLadder.slaWindowPrefix}{' '}
              {getLocalizedWindowLabel(tier1.slaWindowLabel, lang)}{' '}
              {formatSlaWindowTagForLang(slaSchedule.tiers.tier1.windowHours, lang)}
            </span>
          </div>

          {/* Copyable Exact Portal Dropdown Category Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2.5">
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-500">
                {t.tierLadder.portalCategoryInstruction} ({localizedPortalName})
              </span>
              <span className="block text-xs sm:text-sm font-semibold text-slate-900">
                {tier1.portalCategoryToSelect}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyPortalCategory()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedCategory ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">{t.tierLadder.copiedCategoryToast}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>{t.tierLadder.copyCategoryLabel}</span>
                </>
              )}
            </button>
          </div>

          {/* Active Tier 1 Dispatch Controls (Strictly by MSEDCL vs. PCMC vs. PMC) */}
          {isMsedcl ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={tier1.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  logFunctionCall('TierLadderCard', 'openOfficialPortal', {
                    ticketId,
                    authority: 'MSEDCL',
                    portalUrl: tier1.portalUrl,
                  })
                }
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>{t.tierLadder.openOfficialPortal}</span>
              </a>

              <a
                href={mailtoHref}
                onClick={() =>
                  logFunctionCall('TierLadderCard', 'launchOfficialEmail', {
                    ticketId,
                    officialEmail: tier1.officialEmail,
                  })
                }
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
              >
                <Mail className="w-4 h-4 shrink-0 text-blue-700" />
                <span>{t.tierLadder.sendOfficialEmail}</span>
              </a>
            </div>
          ) : isPcmc ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <a
                  href={tier1.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'openOfficialPortal', {
                      ticketId,
                      authority: 'PCMC',
                      portalUrl: tier1.portalUrl,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>{t.tierLadder.openOfficialPortal}</span>
                </a>

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'launchWhatsApp', {
                      ticketId,
                      authority: 'PCMC',
                      whatsappNumber: tier1.whatsappNumber,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{t.tierLadder.sendWhatsApp}</span>
                </a>

                <a
                  href={mailtoHref}
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'launchOfficialEmail', {
                      ticketId,
                      officialEmail: tier1.officialEmail,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
                >
                  <Mail className="w-4 h-4 shrink-0 text-blue-700" />
                  <span>{t.tierLadder.sendOfficialEmail}</span>
                </a>
              </div>

              {localizedWhatsappReminder && (
                <p className="text-xs text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  <strong className="font-semibold">
                    {lang === 'mr'
                      ? 'पीसीएमसी सारथी WhatsApp सूचना:'
                      : 'PCMC Sarathi WhatsApp / SMS Note:'}
                  </strong>{' '}
                  {localizedWhatsappReminder}
                </p>
              )}
            </div>
          ) : isPmc ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={tier1.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'openOfficialPortal', {
                      ticketId,
                      authority: 'Pune PMC',
                      portalUrl: tier1.portalUrl,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>{t.tierLadder.openOfficialPortal}</span>
                </a>

                {tier1.tollFreeTelHref && (
                  <a
                    href={tier1.tollFreeTelHref}
                    onClick={() =>
                      logFunctionCall('TierLadderCard', 'pmcTollFreeCall', {
                        ticketId,
                        tollFree: tier1.tollFreeDisplay,
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <PhoneCall className="w-4 h-4 shrink-0 text-blue-700" />
                    <span>
                      {t.tierLadder.callTollFree} (
                      {lang === 'mr' && tier1.tollFreeDisplay
                        ? toDevanagariDigits(tier1.tollFreeDisplay)
                        : tier1.tollFreeDisplay}
                      )
                    </span>
                  </a>
                )}

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    logFunctionCall('TierLadderCard', 'launchWhatsApp', {
                      ticketId,
                      authority: 'Pune PMC',
                      whatsappNumber: tier1.whatsappNumber,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{t.tierLadder.sendWhatsApp}</span>
                </a>

                {tier1.includeDownloadPhotoAction && watermarkedImageUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadPhotoForWhatsApp}
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0 text-emerald-700" />
                    <span>{t.tierLadder.downloadWatermarkedPhoto}</span>
                  </button>
                )}
              </div>

              <a
                href={mailtoHref}
                onClick={() =>
                  logFunctionCall('TierLadderCard', 'launchOfficialEmail', {
                    ticketId,
                    officialEmail: tier1.officialEmail,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
              >
                <Mail className="w-4 h-4 shrink-0 text-blue-700" />
                <span>{t.tierLadder.sendOfficialEmail}</span>
              </a>

              {localizedWhatsappReminder && (
                <p className="text-xs text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  <strong className="font-semibold">
                    {lang === 'mr'
                      ? 'पुणे मनपा (PMC Care) WhatsApp सूचना:'
                      : 'PMC Care WhatsApp Attachment Note:'}
                  </strong>{' '}
                  {localizedWhatsappReminder}
                </p>
              )}
            </div>
          ) : null}

          <p className="text-[11px] text-slate-500">
            {!isMsedcl && <>WhatsApp: {localizedWhatsappLabel} · </>}
            {lang === 'mr' ? 'अधिकृत ईमेल:' : 'Department placeholder email:'}{' '}
            {tier1.officialEmail}
          </p>

          {/* If escalated from Tier 0 -> Tier 1 (MSEDCL), display the live Escalation Notice right here */}
          {(isGeneratingNotice || noticeError || escalationLetters.length > 0) &&
            renderNoticeStateBlock()}
        </div>
      )}

      {!isResolved && currentTier === 'Tier 2' && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/35 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-amber-900 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>
                  {t.tierLadder.activeTierBadge} · {getLocalizedTierCode('Tier 2', lang)} (
                  {getLocalizedTierRole('Tier 2', lang)})
                </span>
              </p>
              <h4 className="text-base font-bold text-slate-900">
                {localizedOfficials.wardOfficerName}
              </h4>
              <p className="text-xs sm:text-sm text-slate-700">
                {localizedOfficials.nagarsevakName} · {localizedOfficials.wardOfficeDetails}
              </p>
              <p className="text-xs font-mono tabular-nums text-slate-600">
                {t.tierLadder.wardOfficeLabel}: {localizedOfficials.wardPhoneDisplay}
                {tier2.officialEmail ? ` · ${tier2.officialEmail}` : ''}
              </p>
            </div>

            <span className="font-mono text-xs font-semibold tabular-nums text-amber-950 bg-white border border-amber-200 rounded-lg px-2.5 py-1 whitespace-nowrap">
              {t.tierLadder.slaWindowPrefix}{' '}
              {getLocalizedWindowLabel(tier2.slaWindowLabel, lang)}{' '}
              {formatSlaWindowTagForLang(slaSchedule.tiers.tier2.windowHours, lang)}
            </span>
          </div>

          {renderNoticeStateBlock()}
        </div>
      )}

      {!isResolved && currentTier === 'Tier 3' && (
        <div className="rounded-2xl border border-red-300 bg-red-50/35 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-red-800 inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" />
                <span>
                  {t.tierLadder.activeTierBadge} · {getLocalizedTierCode('Tier 3', lang)} (
                  {getLocalizedTierRole('Tier 3', lang)})
                </span>
              </p>
              <h4 className="text-base font-bold text-slate-900">
                {localizedOfficials.mlaName}
              </h4>
              <p className="text-xs sm:text-sm text-slate-700">
                {localizedOfficials.constituency} · {localizedOfficials.mlaOfficeDetails}
              </p>
              <p className="text-xs font-mono tabular-nums text-slate-600">
                {localizedOfficials.mlaPhoneDisplay
                  ? `${t.tierLadder.mlaOfficeLabel}: ${localizedOfficials.mlaPhoneDisplay}`
                  : ''}
                {tier3.officialEmail ? ` · ${tier3.officialEmail}` : ''}
              </p>
            </div>

            <span className="font-mono text-xs font-semibold tabular-nums text-red-900 bg-white border border-red-200 rounded-lg px-2.5 py-1 whitespace-nowrap">
              {getLocalizedWindowLabel(slaSchedule.tiers.tier3.windowLabel, lang)}
            </span>
          </div>

          {renderNoticeStateBlock()}
        </div>
      )}

      {/* When ticket is resolved, preserve any historical generated notices cleanly */}
      {isResolved && escalationLetters.length > 0 && (
        <EscalationNoticePanel
          ticketId={ticketId}
          localityName={localityName}
          letters={escalationLetters}
          cardContext={escalationCardContext}
        />
      )}

      {/* 3. LOCKED FUTURE ROADMAP PREVIEW (NO ACTIVE DIAL/PORTAL/WHATSAPP/EMAIL BUTTONS) */}
      {!isResolved && lockedFutureTiers.length > 0 && (
        <div className="space-y-2" aria-label={t.tierLadder.lockedRoadmapHeading}>
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5 px-0.5">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>{t.tierLadder.lockedRoadmapHeading}</span>
          </p>

          <div
            className={`grid grid-cols-1 gap-2.5 ${
              lockedFutureTiers.length === 2
                ? 'sm:grid-cols-2'
                : lockedFutureTiers.length === 3
                  ? 'sm:grid-cols-3'
                  : ''
            }`}
          >
            {lockedFutureTiers.map((tier) => {
              const info = describeTierStep(tier);
              return (
                <div
                  key={tier}
                  aria-disabled="true"
                  className="rounded-xl border border-slate-200 bg-slate-100/75 p-3.5 space-y-1.5 select-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{info.label}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 bg-white border border-slate-200 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
                      {info.slaWindow}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-slate-700">
                    {info.authorityTitle}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {info.lockedNextLine}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
