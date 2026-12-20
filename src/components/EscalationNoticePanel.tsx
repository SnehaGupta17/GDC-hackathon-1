/**
 * @fileoverview Formal SLA Escalation Notice & Final MLA Reminder Panel
 *
 * Feature Description:
 * Displays Gemini-generated formal Escalation Notices (and Tier 3 Final Public / MLA
 * Reminders) inside the currently unlocked tier card, showing recipient authority details,
 * exact elapsed SLA hours/days cited, urgency directive, English/Marathi switcher, and
 * three working one-tap dispatch controls:
 * 1. 'Send Escalation via Email' (mailto: pre-addressed with subject and escalation body)
 * 2. 'Share Accountability Alert' (https://wa.me/... pre-filled with formatted notice)
 * 3. 'Copy Notice' (clipboard copy with brief 'Copied!' confirmation)
 *
 * Use Cases:
 * 1. Dispatching newly unlocked Tier 1, Tier 2, or Tier 3 escalation notices.
 * 2. Dispatching final Tier 3 Public / MLA Reminder notices after final SLA expiry.
 * 3. Reviewing prior escalation notices via compact notice tabs when multiple exist.
 */

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileWarning,
  ImageDown,
  Mail,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { findLocalityByName } from '../config/appConfig.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  formatElapsedHoursForLang,
  getLocalizedDepartmentName,
  getLocalizedLocalityOfficials,
  getLocalizedRecipientRole,
  getLocalizedTierCode,
  localizeTierReferencesInText,
} from '../i18n/translations.ts';
import type {
  AuthorityEscalationMap,
  EscalationLetterRecord,
  ResponsibleAuthority,
} from '../types/complaint.ts';
import { copyTextToClipboard } from '../utils/clipboard.ts';
import type { EscalationCardInput } from '../utils/escalationCardCanvas.ts';
import { logFunctionCall } from '../utils/logger.ts';
import { EscalationCardPreviewModal } from './EscalationCardPreviewModal.tsx';

/** Ticket context used to build the shareable HTML5 canvas PNG escalation card for Tier 2 / Tier 3. */
export interface EscalationCardTicketContext {
  issueCategory: string;
  responsibleAuthority: ResponsibleAuthority;
  wardLabel?: string;
  dateReportedIso: string;
  watermarkedImageUrl: string;
  verificationMode?: string;
  authorityMap: AuthorityEscalationMap;
}

/** Props for the EscalationNoticePanel component. */
export interface EscalationNoticePanelProps {
  ticketId: string;
  localityName: string;
  letters: EscalationLetterRecord[];
  cardContext?: EscalationCardTicketContext;
}

/**
 * Strips non-digit characters from a phone string for safe https://wa.me/ URL construction.
 *
 * @param phone - Raw phone string or digits.
 * @returns Sanitized numeric WhatsApp phone string.
 */
function sanitizeWhatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits : '919922501450';
}

/**
 * Truncates long mailto/WhatsApp bodies cleanly so mobile URL handlers never clip or fail.
 *
 * @param text - Full notice text.
 * @param maxLength - Maximum character count.
 * @returns Safe truncated string.
 */
function clampShareBody(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength - 3).trim()}...`;
}

/**
 * Renders the formal Escalation Notice card with Email, WhatsApp Accountability Alert,
 * and Copy Notice (with 'Copied!' confirmation) buttons.
 *
 * @param props - Ticket metadata and persisted escalation notice records.
 */
export function EscalationNoticePanel({
  ticketId,
  localityName,
  letters,
  cardContext,
}: EscalationNoticePanelProps) {
  const { lang, t } = useLanguage();
  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, letters.length - 1));
  const [language, setLanguage] = useState<'en' | 'mr'>(lang);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [showCardModal, setShowCardModal] = useState<boolean>(false);

  // Sync notice preview language whenever global UI language switches
  useEffect(() => {
    setLanguage(lang);
  }, [lang]);

  // Automatically focus the newest generated escalation notice
  useEffect(() => {
    setSelectedIndex(Math.max(0, letters.length - 1));
  }, [letters.length]);

  if (letters.length === 0) {
    return null;
  }

  const activeLetter = letters[Math.min(selectedIndex, letters.length - 1)];
  const activeBody =
    language === 'mr' && activeLetter.noticeMarathi
      ? activeLetter.noticeMarathi
      : activeLetter.noticeEnglish;

  const localizedElapsed =
    typeof activeLetter.elapsedHours === 'number' && activeLetter.elapsedHours > 0
      ? formatElapsedHoursForLang(activeLetter.elapsedHours, lang)
      : activeLetter.elapsedLabel;

  const localizedRecipientRole = getLocalizedRecipientRole(activeLetter.recipientRole, lang);
  const localizedRecipientName = (() => {
    if (lang !== 'mr') {
      return activeLetter.recipientName;
    }
    if (cardContext?.authorityMap) {
      const officials = getLocalizedLocalityOfficials(
        localityName,
        cardContext.authorityMap,
        'mr'
      );
      if (activeLetter.tier === 'Tier 3') {
        return officials.mlaName;
      }
      if (activeLetter.tier === 'Tier 2') {
        return `${officials.wardOfficerName} / ${officials.nagarsevakName}`;
      }
      if (activeLetter.tier === 'Tier 1') {
        return getLocalizedDepartmentName(cardContext.authorityMap.tier1.departmentName, 'mr');
      }
    }
    return localizeTierReferencesInText(activeLetter.recipientName, 'mr').replace(
      /\(Sample\)/gi,
      '(नमुना)'
    );
  })();

  const emailBody = clampShareBody(
    `${activeLetter.noticeEnglish}\n\n---\nTicket ID: ${ticketId} | Locality: ${localityName} | Elapsed SLA: ${activeLetter.elapsedLabel}\nGenerated via NagarSetu (नगरसेतू) Civic Accountability Tracker`,
    1700
  );
  const mailtoHref = `mailto:${encodeURIComponent(activeLetter.recipientEmail)}?subject=${encodeURIComponent(activeLetter.subject)}&body=${encodeURIComponent(emailBody)}`;

  const alertHeader = activeLetter.isFinalReminder
    ? '[NagarSetu FINAL Public / MLA Accountability Reminder]'
    : `[NagarSetu SLA Escalation Alert - ${activeLetter.tier}]`;

  const whatsappAlertText = clampShareBody(
    `${alertHeader}\nTicket: ${ticketId} (${localityName})\nElapsed Unresolved Time: ${activeLetter.elapsedLabel}\nTo: ${activeLetter.recipientName} (${activeLetter.recipientRole})\n\n${activeLetter.urgencyDirective}\n\n${activeBody}`,
    1400
  );
  const whatsappHref = `https://wa.me/${sanitizeWhatsappDigits(activeLetter.whatsappNumber)}?text=${encodeURIComponent(whatsappAlertText)}`;

  const isShareableTier =
    activeLetter.tier === 'Tier 2' || activeLetter.tier === 'Tier 3';

  const cardInput: EscalationCardInput | null =
    isShareableTier && cardContext
      ? (() => {
          const isTier3 = activeLetter.tier === 'Tier 3';
          const localityInfo = findLocalityByName(localityName);
          const resolvedWard =
            cardContext.wardLabel || localityInfo?.wardLabel || localityName;
          const missedSummary =
            activeLetter.priorUnresolvedSteps.length > 0
              ? `${activeLetter.elapsedLabel} elapsed · ${activeLetter.priorUnresolvedSteps.join(' → ')}`
              : `${activeLetter.elapsedLabel} elapsed past SLA deadline`;

          return {
            ticketId,
            localityName,
            wardLabel: resolvedWard,
            issueCategory: cardContext.issueCategory,
            responsibleAuthority: cardContext.responsibleAuthority,
            activeTier: isTier3 ? 'Tier 3' : 'Tier 2',
            dateReportedIso: cardContext.dateReportedIso,
            missedSlaWindowText: missedSummary,
            escalatedAuthorityRole: isTier3
              ? 'Constituency MLA'
              : 'Ward Officer & Nagarsevak',
            escalatedAuthorityName: isTier3
              ? `${cardContext.authorityMap.tier3.mlaName} (${cardContext.authorityMap.tier3.constituency})`
              : `${cardContext.authorityMap.tier2.wardOfficerName} / ${cardContext.authorityMap.tier2.nagarsevakName}`,
            englishSummary: activeLetter.noticeEnglish,
            marathiSummary:
              activeLetter.noticeMarathi || activeLetter.noticeEnglish,
            watermarkedImageUrl: cardContext.watermarkedImageUrl,
            verificationMode: cardContext.verificationMode,
            isFinalReminder: activeLetter.isFinalReminder,
          };
        })()
      : null;

  /**
   * Copies the active escalation notice text to the clipboard with 'Copied!' feedback.
   */
  async function handleCopyNotice(): Promise<void> {
    logFunctionCall('EscalationNoticePanel', 'handleCopyNotice', {
      ticketId,
      tier: activeLetter.tier,
      isFinalReminder: Boolean(activeLetter.isFinalReminder),
      language,
    });
    const ok = await copyTextToClipboard(`${activeLetter.subject}\n\n${activeBody}`);
    if (ok) {
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2200);
    }
  }

  return (
    <section
      aria-label={`${t.escalationNotice.headingPrefix} ${ticketId}`}
      className="rounded-xl border border-amber-300 bg-amber-50/50 p-3.5 sm:p-4 space-y-3"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
            <FileWarning className="w-4 h-4 text-amber-800" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h5 className="text-xs sm:text-sm font-bold text-slate-900">
                {activeLetter.isFinalReminder
                  ? t.escalationNotice.finalReminderTitle
                  : `${t.escalationNotice.headingPrefix} · ${getLocalizedTierCode(activeLetter.tier, lang)}`}
              </h5>
              <span className="inline-flex items-center rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums text-red-800">
                {t.escalationNotice.elapsedAtEscalationLabel} {localizedElapsed}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              {t.escalationNotice.recipientLabel}:{' '}
              <strong className="font-semibold text-slate-900">
                {localizedRecipientName}
              </strong>{' '}
              ({localizedRecipientRole})
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 shrink-0">
          <Sparkles className="w-3 h-3 text-blue-700" />
          <span>{activeLetter.modelUsed}</span>
        </span>
      </div>

      {/* Notice History Switcher (if multiple notices generated) */}
      {letters.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 mr-1">
            {t.ticketCard.escalationHistoryHeading}:
          </span>
          {letters.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            const tabLabel = item.isFinalReminder
              ? t.ticketCard.finalReminderBadge
              : getLocalizedTierCode(item.tier, lang);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  logFunctionCall('EscalationNoticePanel', 'selectNoticeHistory', {
                    ticketId,
                    tier: item.tier,
                    isFinalReminder: Boolean(item.isFinalReminder),
                  });
                  setSelectedIndex(idx);
                }}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* Urgency Directive */}
      <div className="rounded-lg border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-900">
        <strong className="font-semibold">
          {t.escalationNotice.urgencyDirectiveLabel}:
        </strong>{' '}
        {localizeTierReferencesInText(activeLetter.urgencyDirective, lang)}
      </div>

      {/* Notice Body with Language Toggle */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <p className="text-xs font-semibold text-slate-900 leading-snug">
            {t.escalationNotice.subjectLabel}:{' '}
            {localizeTierReferencesInText(activeLetter.subject, lang)}
          </p>

          <div
            role="group"
            aria-label={t.header.languageSelectAria}
            className="inline-flex rounded-lg bg-slate-100 p-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                language === 'en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.escalationNotice.tabEnglish}
            </button>
            <button
              type="button"
              onClick={() => setLanguage('mr')}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                language === 'mr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.escalationNotice.tabMarathi}
            </button>
          </div>
        </div>

        <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 leading-relaxed max-h-60 overflow-y-auto pr-1">
          {activeBody}
        </pre>
      </div>

      {/* Shareable Escalation Notice Card CTA (Shown directly beside Tier 2 & Tier 3 notices) */}
      {cardInput && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900">
              {t.escalationCardModal.modalTitle} ({getLocalizedTierCode(activeLetter.tier, lang)})
            </p>
            <p className="text-[11px] text-slate-500">
              {t.escalationCardModal.modalSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logFunctionCall('EscalationNoticePanel', 'clickPreviewDownloadEscalationCard', {
                ticketId,
                tier: activeLetter.tier,
              });
              setShowCardModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ImageDown className="w-4 h-4 shrink-0" />
            <span>{t.escalationNotice.previewDownloadCardBtn}</span>
          </button>
        </div>
      )}

      {/* Three Required One-Tap Dispatch Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <a
          href={mailtoHref}
          onClick={() => {
            logFunctionCall('EscalationNoticePanel', 'clickSendEscalationViaEmail', {
              ticketId,
              tier: activeLetter.tier,
              recipientEmail: activeLetter.recipientEmail,
            });
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors text-center"
        >
          <Mail className="w-4 h-4 shrink-0" />
          <span>{t.escalationNotice.sendEmailBtn}</span>
        </a>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            logFunctionCall('EscalationNoticePanel', 'clickShareAccountabilityAlert', {
              ticketId,
              tier: activeLetter.tier,
            });
          }}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold transition-colors text-center"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>{t.escalationNotice.sendWhatsAppBtn}</span>
        </a>

        <button
          type="button"
          onClick={() => void handleCopyNotice()}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-800 transition-colors"
        >
          {copiedNotice ? (
            <>
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-emerald-700">{t.escalationNotice.copiedNoticeToast}</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-slate-600 shrink-0" />
              <span>{t.escalationNotice.copyNoticeBtn}</span>
            </>
          )}
        </button>
      </div>

      {/* Pure HTML5 Canvas PNG Preview Modal */}
      {showCardModal && cardInput && (
        <EscalationCardPreviewModal
          cardInput={cardInput}
          onClose={() => setShowCardModal(false)}
        />
      )}
    </section>
  );
}
