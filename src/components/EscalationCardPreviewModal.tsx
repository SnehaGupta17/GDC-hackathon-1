/**
 * @fileoverview Escalation Notice Card PNG Preview & Download Modal
 *
 * Feature Description:
 * Clean, accessible modal displaying the pure HTML5 <canvas>-rendered high-resolution
 * 1080×1350 shareable civic accountability PNG card for Tier 2 and Tier 3 escalations.
 * Provides a prominent 'Download PNG' button saving exact filename
 * `nagarsetu-escalation-<ticketId>.png` and a 'Close' button (plus Escape / backdrop close).
 *
 * Use Cases:
 * 1. Letting citizens inspect the rendered bilingual WhatsApp/X escalation card before sharing.
 * 2. Downloading the PNG cleanly with zero external PDF/html2canvas dependencies.
 */

import { useEffect, useState } from 'react';
import { AlertCircle, Download, Loader2, Share2, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { getLocalizedTierCode } from '../i18n/translations.ts';
import {
  downloadEscalationCardPng,
  generateEscalationCardPng,
  type EscalationCardInput,
} from '../utils/escalationCardCanvas.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the EscalationCardPreviewModal component. */
export interface EscalationCardPreviewModalProps {
  cardInput: EscalationCardInput;
  onClose: () => void;
}

/**
 * Renders the preview modal for a generated HTML5 canvas Escalation Notice Card PNG.
 *
 * @param props - Escalation card input payload and close callback.
 */
export function EscalationCardPreviewModal({
  cardInput,
  onClose,
}: EscalationCardPreviewModalProps) {
  const { lang, t } = useLanguage();
  const [pngDataUrl, setPngDataUrl] = useState<string | null>(null);
  const [generatedAtLabel, setGeneratedAtLabel] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsGenerating(true);
    setErrorMessage(null);

    void generateEscalationCardPng(cardInput)
      .then((result) => {
        if (cancelled) {
          return;
        }
        setPngDataUrl(result.dataUrl);
        setGeneratedAtLabel(result.generatedAtLabel);
        setIsGenerating(false);
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }
        setErrorMessage(
          err instanceof Error ? err.message : t.escalationCardModal.renderFailed
        );
        setIsGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cardInput, t.escalationCardModal.renderFailed]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const fileName = `nagarsetu-escalation-${cardInput.ticketId}.png`;

  /**
   * Triggers PNG download for the rendered escalation notice card.
   */
  function handleDownloadClick(): void {
    if (!pngDataUrl) {
      return;
    }
    logFunctionCall('EscalationCardPreviewModal', 'handleDownloadClick', {
      ticketId: cardInput.ticketId,
      activeTier: cardInput.activeTier,
      fileName,
    });
    downloadEscalationCardPng(pngDataUrl, cardInput.ticketId);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="escalation-card-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <h3
              id="escalation-card-modal-title"
              className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2"
            >
              <Share2 className="w-4 h-4 text-blue-700 shrink-0" />
              <span>
                {t.escalationCardModal.modalTitle} (
                {getLocalizedTierCode(cardInput.activeTier, lang)})
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {t.escalationCardModal.modalSubtitle} ·{' '}
              <span className="font-mono text-slate-700">{fileName}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.escalationCardModal.closeBtn}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Rendered PNG Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-100 flex items-center justify-center">
          {isGenerating ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-blue-700 animate-spin mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  {t.escalationCardModal.generatingPreview}
                </p>
                <p className="text-xs text-slate-500">
                  {t.escalationCardModal.shareTip}
                </p>
              </div>
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="max-w-md rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-900"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          ) : pngDataUrl ? (
            <div className="w-full max-w-[460px] space-y-2">
              <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-md">
                <img
                  src={pngDataUrl}
                  alt={`${t.escalationCardModal.modalTitle} (${cardInput.ticketId})`}
                  className="w-full h-auto block"
                />
              </div>
              {generatedAtLabel && (
                <p className="text-[11px] text-center text-slate-500">
                  {t.escalationCardModal.shareTip}
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* Modal Footer Controls */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 transition-colors"
          >
            {t.escalationCardModal.closeBtn}
          </button>

          <button
            type="button"
            disabled={!pngDataUrl || isGenerating}
            onClick={handleDownloadClick}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t.escalationCardModal.downloadPngBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
