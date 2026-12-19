/**
 * @fileoverview Server-Side Gemini Client Singleton for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Initializes and caches a single server-side instance of the @google/genai SDK client
 * authenticated via process.env.GEMINI_API_KEY with the required telemetry User-Agent header.
 * This module must never be imported by browser/client bundles.
 *
 * Use Cases:
 * 1. Providing a shared GoogleGenAI instance to server-side grievance routing services.
 * 2. Failing gracefully with a clear diagnostic error when GEMINI_API_KEY is absent.
 */

import { GoogleGenAI } from '@google/genai';
import { GEMINI_CONFIG } from '../config/appConfig.ts';
import { logFunctionCall } from '../utils/logger.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

/**
 * Returns an initialized server-side GoogleGenAI client using GEMINI_API_KEY from the environment.
 *
 * @returns Configured GoogleGenAI SDK instance.
 * @throws Error when GEMINI_API_KEY is missing or empty.
 */
export function getServerGeminiClient(): GoogleGenAI {
  logFunctionCall('geminiClient', 'getServerGeminiClient', {
    hasCachedClient: Boolean(cachedClient),
    userAgent: GEMINI_CONFIG.userAgent,
  });

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please verify it in Settings > Secrets.'
    );
  }

  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }

  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': GEMINI_CONFIG.userAgent,
      },
    },
  });
  cachedApiKey = apiKey;

  return cachedClient;
}
