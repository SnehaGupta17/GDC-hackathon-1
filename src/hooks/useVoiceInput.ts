/**
 * @fileoverview Multilingual Browser Voice-to-Text Hook (SpeechRecognition API)
 *
 * Feature Description:
 * Wraps the standard SpeechRecognition / webkitSpeechRecognition browser API in a clean
 * React hook supporting Marathi (mr-IN), Hindi (hi-IN), and English (en-IN) with
 * `continuous: false` for reliable single-utterance dictation on mobile and desktop.
 * Provides graceful unsupported-browser fallback status and clean abort on unmount.
 *
 * Use Cases:
 * 1. Allowing Pune and PCMC citizens to dictate grievances in Marathi, Hindi, or English.
 * 2. Appending recognized speech transcripts cleanly into the complaint description field.
 * 3. Displaying an informative inline fallback message if the browser lacks SpeechRecognition.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceLanguageCode } from '../types/complaint.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Minimal browser SpeechRecognition interface for strict TypeScript compilation. */
interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
      };
    };
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

/** Return signature of the useVoiceInput hook. */
export interface UseVoiceInputReturn {
  isSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  errorMessage: string | null;
  startListening: () => void;
  stopListening: () => void;
}

/**
 * Resolves the browser's SpeechRecognition or webkitSpeechRecognition constructor.
 *
 * @returns Constructor if supported, or null when unavailable.
 */
function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * React hook managing single-utterance multilingual voice dictation (`continuous: false`).
 *
 * @param languageCode - Active BCP-47 language code ('mr-IN' | 'hi-IN' | 'en-IN').
 * @param onFinalTranscript - Callback invoked with recognized final transcript text.
 * @returns Support flag, listening status, live interim transcript, error message, and start/stop controls.
 */
export function useVoiceInput(
  languageCode: VoiceLanguageCode,
  onFinalTranscript: (transcript: string) => void
): UseVoiceInputReturn {
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const onTranscriptRef = useRef(onFinalTranscript);
  onTranscriptRef.current = onFinalTranscript;

  const isSupported = Boolean(getSpeechRecognitionConstructor());
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const stopListening = useCallback(() => {
    logFunctionCall('useVoiceInput', 'stopListening');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const startListening = useCallback(() => {
    logFunctionCall('useVoiceInput', 'startListening', { languageCode });

    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setErrorMessage(
        'Voice typing is not supported in this browser. Please type your complaint directly below.'
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore prior instance cleanup
      }
      recognitionRef.current = null;
    }

    setErrorMessage(null);
    setInterimTranscript('');

    const recognition = new RecognitionCtor();
    recognition.lang = languageCode;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      logFunctionCall('useVoiceInput', 'onstart', { languageCode });
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalChunk += text;
        } else {
          interimChunk += text;
        }
      }

      setInterimTranscript(interimChunk.trim());

      if (finalChunk.trim()) {
        logFunctionCall('useVoiceInput', 'onFinalTranscript', {
          languageCode,
          transcriptLength: finalChunk.trim().length,
        });
        onTranscriptRef.current(finalChunk.trim());
        setInterimTranscript('');
      }
    };

    recognition.onerror = (event) => {
      logFunctionCall('useVoiceInput', 'onerror', { error: event.error });
      setIsListening(false);
      setInterimTranscript('');

      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setErrorMessage('Microphone permission was denied. Allow mic access or type your complaint below.');
      } else if (event.error === 'no-speech') {
        setErrorMessage('No speech detected. Tap the microphone again and speak clearly.');
      } else if (event.error === 'network') {
        setErrorMessage('Voice recognition requires an active connection. Please type your complaint below.');
      } else if (event.error !== 'aborted') {
        setErrorMessage('Could not capture voice input. Please try again or type directly.');
      }
    };

    recognition.onend = () => {
      logFunctionCall('useVoiceInput', 'onend');
      setIsListening(false);
      setInterimTranscript('');
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setErrorMessage('Unable to start microphone right now. Please try again.');
    }
  }, [languageCode]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore teardown errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    errorMessage,
    startListening,
    stopListening,
  };
}
