/**
 * @fileoverview Multilingual Complaint Description & Voice-to-Text Input Panel
 *
 * Feature Description:
 * Provides citizens with a clean grievance description textarea, a compact voice-language
 * segmented selector (Marathi mr-IN, Hindi hi-IN, English en-IN), and a browser microphone
 * dictation button powered by SpeechRecognition / webkitSpeechRecognition (with
 * continuous: false and graceful unsupported-browser fallback messaging).
 *
 * Use Cases:
 * 1. Typing a civic complaint in Marathi, Hindi, English, or mixed script.
 * 2. Dictating a complaint hands-free on mobile using Marathi, Hindi, or English speech recognition.
 * 3. Showing real-time interim dictation text and clean fallback guidance if SpeechRecognition is absent.
 */

import { useCallback } from 'react';
import { Mic, MicOff, Square } from 'lucide-react';
import { API_CONFIG, VOICE_LANGUAGES } from '../config/appConfig.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useVoiceInput } from '../hooks/useVoiceInput.ts';
import { formatNumberForLang } from '../i18n/translations.ts';
import type { VoiceLanguageCode } from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Props for the MultilingualInputPanel component. */
export interface MultilingualInputPanelProps {
  complaintText: string;
  onComplaintTextChange: (nextText: string) => void;
  languageCode: VoiceLanguageCode;
  onLanguageChange: (nextLang: VoiceLanguageCode) => void;
  disabled?: boolean;
}

/**
 * Renders the complaint description box, compact Marathi/Hindi/English selector, and voice mic trigger.
 *
 * @param props - Controlled complaint text, language state, and change handlers.
 */
export function MultilingualInputPanel({
  complaintText,
  onComplaintTextChange,
  languageCode,
  onLanguageChange,
  disabled = false,
}: MultilingualInputPanelProps) {
  const { lang, t } = useLanguage();
  const activeLanguage =
    VOICE_LANGUAGES.find((option) => option.code === languageCode) ?? VOICE_LANGUAGES[0];

  const handleAppendTranscript = useCallback(
    (transcript: string) => {
      logFunctionCall('MultilingualInputPanel', 'handleAppendTranscript', {
        languageCode,
        addedLength: transcript.length,
      });
      const trimmedCurrent = complaintText.trim();
      const combined = trimmedCurrent ? `${trimmedCurrent} ${transcript}` : transcript;
      onComplaintTextChange(combined.slice(0, API_CONFIG.maxComplaintChars));
    },
    [complaintText, languageCode, onComplaintTextChange]
  );

  const {
    isSupported,
    isListening,
    interimTranscript,
    errorMessage: voiceError,
    startListening,
    stopListening,
  } = useVoiceInput(languageCode, handleAppendTranscript);

  /**
   * Toggles browser voice-to-text listening on or off.
   */
  function handleMicToggle(): void {
    logFunctionCall('MultilingualInputPanel', 'handleMicToggle', {
      wasListening: isListening,
      languageCode,
    });
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }

  return (
    <section
      aria-labelledby="complaint-details-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="complaint-details-heading"
            className="text-base font-semibold text-slate-900"
          >
            {t.multilingualInput.sectionTitle}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.multilingualInput.voiceTip}
          </p>
        </div>

        {/* Compact Voice-Language Segmented Selector */}
        <div
          role="group"
          aria-label={t.multilingualInput.speakInLabel}
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl"
        >
          {VOICE_LANGUAGES.map((voiceOpt) => {
            const isActive = voiceOpt.code === languageCode;
            return (
              <button
                key={voiceOpt.code}
                type="button"
                disabled={disabled || isListening}
                onClick={() => {
                  logFunctionCall('MultilingualInputPanel', 'selectLanguage', {
                    code: voiceOpt.code,
                  });
                  onLanguageChange(voiceOpt.code);
                }}
                className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {voiceOpt.nativeLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Textarea */}
      <div className="space-y-2">
        <label htmlFor="complaint-description" className="sr-only">
          {t.multilingualInput.sectionTitle}
        </label>
        <textarea
          id="complaint-description"
          rows={4}
          disabled={disabled}
          maxLength={API_CONFIG.maxComplaintChars}
          value={complaintText}
          onChange={(e) => onComplaintTextChange(e.target.value)}
          placeholder={activeLanguage.placeholder}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 leading-relaxed focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
        />

        {/* Live interim voice preview */}
        {isListening && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-900">
            <span className="font-semibold">
              {t.multilingualInput.listeningIndicator}{' '}
              {t.multilingualInput.voiceLangNames[activeLanguage.code]} ({activeLanguage.code})…
            </span>
            {interimTranscript && (
              <span className="ml-1.5 italic text-blue-800">“{interimTranscript}”</span>
            )}
          </div>
        )}

        {/* Voice Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {isSupported ? (
            <button
              type="button"
              disabled={disabled}
              onClick={handleMicToggle}
              className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                isListening
                  ? 'bg-red-600 hover:bg-red-700 text-white border-red-600'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {isListening ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{t.multilingualInput.stopVoice}</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 text-blue-700" />
                  <span>
                    {t.multilingualInput.startVoice} ({activeLanguage.nativeLabel})
                  </span>
                </>
              )}
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs text-slate-500">
              <MicOff className="w-4 h-4 shrink-0 text-slate-400" />
              <span>{t.multilingualInput.voiceUnsupportedNote}</span>
            </div>
          )}

          <span className="text-xs font-mono tabular-nums text-slate-400 ml-auto">
            {formatNumberForLang(complaintText.length, lang)}/
            {formatNumberForLang(API_CONFIG.maxComplaintChars, lang)}
          </span>
        </div>

        {voiceError && (
          <p role="status" className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            {voiceError}
          </p>
        )}
      </div>
    </section>
  );
}
