/**
 * @fileoverview Bilingual Formal Complaint Drafts Card (English & Marathi)
 *
 * Feature Description:
 * Displays Gemini's ready-to-submit formal grievance drafts in BOTH English and
 * Devanagari Marathi (embedding issue category, verified GPS/locality, timestamp, and
 * urgency). Supports BOTH an English/Marathi toggle switch AND a Side-by-Side comparison
 * view, along with a one-tap 'Copy Official Text' button that triggers a visible
 * 'Copied!' toast confirmation.
 *
 * Use Cases:
 * 1. Reviewing formal English or Marathi complaint drafts before sending via WhatsApp/Email/Portal.
 * 2. Comparing both languages side-by-side for citizen verification.
 * 3. Copying the official complaint text cleanly in one tap with clear toast confirmation.
 */

import { useEffect, useState } from 'react';
import { Check, Columns2, Copy, FileText } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { BilingualFormalDrafts } from '../types/complaint.ts';
import { copyTextToClipboard } from '../utils/clipboard.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the BilingualDraftCard component. */
export interface BilingualDraftCardProps {
  drafts: BilingualFormalDrafts;
  ticketId: string;
}

/**
 * Renders the formal English & Marathi grievance drafts with toggle, side-by-side mode,
 * and one-tap copy + 'Copied!' toast confirmation.
 *
 * @param props - Bilingual draft strings and associated ticket reference ID.
 */
export function BilingualDraftCard({ drafts, ticketId }: BilingualDraftCardProps) {
  const { lang, t } = useLanguage();
  const [selectedLang, setSelectedLang] = useState<'en' | 'mr'>(lang);
  const [isSideBySide, setIsSideBySide] = useState<boolean>(false);
  const [showCopiedToast, setShowCopiedToast] = useState<boolean>(false);

  // Sync active draft tab when user switches the global UI language
  useEffect(() => {
    setSelectedLang(lang);
  }, [lang]);

  useEffect(() => {
    if (!showCopiedToast) {
      return;
    }
    const timer = window.setTimeout(() => setShowCopiedToast(false), 2400);
    return () => window.clearTimeout(timer);
  }, [showCopiedToast]);

  /**
   * Copies the active draft (or both English + Marathi drafts when in Side-by-Side mode)
   * and shows a 'Copied!' toast confirmation.
   */
  async function handleCopyOfficialText(): Promise<void> {
    const textToCopy = isSideBySide
      ? `${drafts.english}\n\n---\n\n${drafts.marathi}`
      : selectedLang === 'en'
        ? drafts.english
        : drafts.marathi;

    logFunctionCall('BilingualDraftCard', 'handleCopyOfficialText', {
      ticketId,
      mode: isSideBySide ? 'side-by-side' : selectedLang,
      chars: textToCopy.length,
    });

    const ok = await copyTextToClipboard(textToCopy);
    if (ok) {
      setShowCopiedToast(true);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              {t.bilingualDraft.sectionTitle}
            </h4>
            <p className="text-xs text-slate-500">
              {t.bilingualDraft.sectionSubtitle}
            </p>
          </div>
        </div>

        {/* Controls: English/Marathi Toggle + Side-by-Side View Button */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t.bilingualDraft.sectionTitle}
            className="inline-flex items-center p-1 bg-slate-100 rounded-xl"
          >
            <button
              type="button"
              onClick={() => {
                logFunctionCall('BilingualDraftCard', 'selectLanguage', { lang: 'en' });
                setIsSideBySide(false);
                setSelectedLang('en');
              }}
              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                !isSideBySide && selectedLang === 'en'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.bilingualDraft.tabEnglish}
            </button>
            <button
              type="button"
              onClick={() => {
                logFunctionCall('BilingualDraftCard', 'selectLanguage', { lang: 'mr' });
                setIsSideBySide(false);
                setSelectedLang('mr');
              }}
              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                !isSideBySide && selectedLang === 'mr'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.bilingualDraft.tabMarathi}
            </button>
          </div>

          <button
            type="button"
            aria-pressed={isSideBySide}
            onClick={() => {
              const next = !isSideBySide;
              logFunctionCall('BilingualDraftCard', 'toggleSideBySide', { isSideBySide: next });
              setIsSideBySide(next);
            }}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
              isSideBySide
                ? 'bg-blue-50 text-blue-800 border-blue-200'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>{t.bilingualDraft.tabSideBySide}</span>
          </button>
        </div>
      </div>

      {/* Draft Body */}
      {isSideBySide ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">
              {t.bilingualDraft.englishColumnTitle}
            </p>
            <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
              {drafts.english}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">
              {t.bilingualDraft.marathiColumnTitle}
            </p>
            <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
              {drafts.marathi}
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
          <p className="text-xs font-semibold text-slate-500">
            {selectedLang === 'en'
              ? t.bilingualDraft.englishColumnTitle
              : t.bilingualDraft.marathiColumnTitle}
          </p>
          <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
            {selectedLang === 'en' ? drafts.english : drafts.marathi}
          </p>
        </div>
      )}

      {/* Copy Button Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => void handleCopyOfficialText()}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-xl transition-colors whitespace-nowrap"
        >
          {showCopiedToast ? (
            <>
              <Check className="w-4 h-4 text-emerald-600" />
              <span className="text-emerald-800">{t.bilingualDraft.copiedToast}</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-slate-600" />
              <span>{t.bilingualDraft.copyOfficialText}</span>
            </>
          )}
        </button>

        <span className="text-xs text-slate-500">
          {isSideBySide
            ? t.bilingualDraft.tabSideBySide
            : selectedLang === 'en'
              ? t.bilingualDraft.englishColumnTitle
              : t.bilingualDraft.marathiColumnTitle}
        </span>
      </div>

      {/* Crisp Fixed Toast Confirmation */}
      {showCopiedToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg"
        >
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{t.bilingualDraft.copiedToast}</span>
        </div>
      )}
    </div>
  );
}
