/**
 * @fileoverview Shared Resilient Server-Side Gemini Interactions Helper
 *
 * Feature Description:
 * Centralizes server-side calls to @google/genai ai.interactions.create for structured
 * JSON generation across all NagarSetu backend workflows (multimodal Spoof Guard +
 * complaint routing AND live SLA Escalation Notice drafting). Always tries the primary
 * configured model ('gemini-4-hydrogen' with thinking_level: 'low'), retries transient
 * errors with exponential backoff, and automatically falls back to 'gemini-3.1-flash-lite'
 * on HTTP 503 high-demand errors. Logs all GenAI requests, responses, and errors via
 * logGenAiCall while stripping inline binary/media payloads.
 *
 * Use Cases:
 * 1. Reused by complaintRouterService.ts for multimodal image + text Spoof Guard & routing.
 * 2. Reused by escalationNoticeService.ts for live SLA breach escalation notice generation.
 */

import { GEMINI_CONFIG } from '../config/appConfig.ts';
import { logFunctionCall, logGenAiCall } from '../utils/logger.ts';
import { getServerGeminiClient } from './geminiClient.ts';

/** Multimodal or text input block supported by ai.interactions.create. */
export type GeminiInputBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string };

/** Options for invoking the resilient JSON Gemini helper. */
export interface ResilientGeminiJsonRequest {
  operationName: string;
  systemInstruction: string;
  input: string | GeminiInputBlock[];
  responseSchema: Record<string, unknown>;
  /** Optional thinking level override for primary model (defaults to GEMINI_CONFIG.thinkingLevel). */
  thinkingLevel?: 'low' | 'medium' | 'high' | null;
}

/** Parsed JSON response alongside model provenance metadata. */
export interface ResilientGeminiJsonResult {
  parsed: Record<string, unknown>;
  modelUsed: string;
  usedFallbackModel: boolean;
}

/**
 * Sleeps for the specified duration during retry backoff.
 *
 * @param ms - Delay duration in milliseconds.
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Detects HTTP 503 high-demand / service-unavailable errors that should trigger fallback.
 *
 * @param err - Caught SDK error object.
 * @returns True if the error indicates HTTP 503 / UNAVAILABLE / high demand.
 */
export function isServiceUnavailable503(err: unknown): boolean {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 0;
  if (status === 503) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /\b503\b|UNAVAILABLE|high demand|overloaded|temporarily unavailable/i.test(msg);
}

/**
 * Determines whether an upstream Gemini error is transient and safe to retry.
 *
 * @param err - Caught SDK error object.
 * @returns True if transient (5xx / 503 / timeout / network reset).
 */
export function isRetryableGeminiError(err: unknown): boolean {
  if (isServiceUnavailable503(err)) {
    return true;
  }
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 0;
  if (status >= 500 || status === 408) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /ECONNRESET|ETIMEDOUT|fetch failed|502|504/i.test(msg);
}

/**
 * Invokes a specific Gemini model via ai.interactions.create and parses its JSON response.
 *
 * @param modelName - Target Gemini model ID.
 * @param includeThinkingLevel - Whether to attach generation_config.thinking_level.
 * @param request - Prompt, system instruction, and JSON schema config.
 * @returns Parsed JSON object returned by the model.
 */
async function callSingleGeminiModel(
  modelName: string,
  includeThinkingLevel: boolean,
  request: ResilientGeminiJsonRequest
): Promise<Record<string, unknown>> {
  const ai = getServerGeminiClient();
  const effectiveThinkingLevel = includeThinkingLevel
    ? request.thinkingLevel === undefined
      ? GEMINI_CONFIG.thinkingLevel
      : request.thinkingLevel
    : null;
  const generationConfig = effectiveThinkingLevel
    ? { thinking_level: effectiveThinkingLevel }
    : undefined;

  logGenAiCall('request', {
    operation: request.operationName,
    model: modelName,
    prompt: request.input,
    config: {
      system_instruction: request.systemInstruction,
      generation_config: generationConfig ?? null,
      response_format_mime: 'application/json',
      store: false,
    },
  });

  const interaction = await ai.interactions.create({
    model: modelName,
    system_instruction: request.systemInstruction,
    ...(generationConfig ? { generation_config: generationConfig } : {}),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: request.responseSchema,
    },
    store: false,
    input: request.input,
  });

  const rawOutputText = interaction.output_text?.trim();
  if (!rawOutputText) {
    throw new Error(`Model ${modelName} returned an empty response.`);
  }

  const jsonMatch =
    rawOutputText.match(/```json\s*([\s\S]*?)\s*```/) ||
    rawOutputText.match(/(\{[\s\S]*\})/);
  const jsonStr = jsonMatch ? jsonMatch[1] : rawOutputText;
  const parsed = JSON.parse(jsonStr) as Record<string, unknown>;

  logGenAiCall('response', {
    operation: request.operationName,
    model: modelName,
    output: parsed,
  });

  return parsed;
}

/**
 * Executes a structured-JSON Gemini Interactions call using primary model
 * 'gemini-4-hydrogen' (defaulting to thinking_level: 'low', or caller override such as
 * 'high' for forensic spoof inspection), with automatic retry and fallback to
 * 'gemini-3.1-flash-lite' if a 503 high-demand error occurs.
 *
 * @param request - System instruction, input blocks/string, and JSON schema.
 * @returns Parsed JSON output along with modelUsed and usedFallbackModel metadata.
 */
export async function invokeResilientGeminiJson(
  request: ResilientGeminiJsonRequest
): Promise<ResilientGeminiJsonResult> {
  const effectiveThinkingLevel =
    request.thinkingLevel === undefined ? GEMINI_CONFIG.thinkingLevel : request.thinkingLevel;

  logFunctionCall('geminiInvoker', 'invokeResilientGeminiJson', {
    operationName: request.operationName,
    primaryModel: GEMINI_CONFIG.modelName,
    fallbackModel: GEMINI_CONFIG.fallbackModelName,
    thinkingLevel: effectiveThinkingLevel,
  });

  let lastError: unknown = null;
  let shouldFallbackFor503 = false;

  // Primary model attempts: 'gemini-4-hydrogen' with configured thinking_level
  for (let attempt = 0; attempt <= GEMINI_CONFIG.maxRetriesPerModel; attempt++) {
    try {
      const parsed = await callSingleGeminiModel(GEMINI_CONFIG.modelName, true, request);
      return {
        parsed,
        modelUsed: GEMINI_CONFIG.modelName,
        usedFallbackModel: false,
      };
    } catch (error) {
      lastError = error;
      const errMsg = error instanceof Error ? error.message : String(error);
      logGenAiCall('error', {
        operation: request.operationName,
        model: GEMINI_CONFIG.modelName,
        attempt: attempt + 1,
        is503: isServiceUnavailable503(error),
        error: errMsg,
      });

      if (isServiceUnavailable503(error)) {
        shouldFallbackFor503 = true;
      }

      if (attempt < GEMINI_CONFIG.maxRetriesPerModel && isRetryableGeminiError(error)) {
        await delay(GEMINI_CONFIG.retryBaseDelayMs * Math.pow(2, attempt));
        continue;
      }
      break;
    }
  }

  // Automatic fallback to 'gemini-3.1-flash-lite' on 503 high-demand errors
  if (shouldFallbackFor503) {
    logFunctionCall('geminiInvoker', 'fallbackToSecondaryModel', {
      operationName: request.operationName,
      primaryModel: GEMINI_CONFIG.modelName,
      fallbackModel: GEMINI_CONFIG.fallbackModelName,
    });

    for (let attempt = 0; attempt <= GEMINI_CONFIG.maxRetriesPerModel; attempt++) {
      try {
        const parsed = await callSingleGeminiModel(
          GEMINI_CONFIG.fallbackModelName,
          false,
          request
        );
        return {
          parsed,
          modelUsed: GEMINI_CONFIG.fallbackModelName,
          usedFallbackModel: true,
        };
      } catch (fallbackErr) {
        lastError = fallbackErr;
        const errMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        logGenAiCall('error', {
          operation: request.operationName,
          model: GEMINI_CONFIG.fallbackModelName,
          attempt: attempt + 1,
          error: errMsg,
        });

        if (attempt < GEMINI_CONFIG.maxRetriesPerModel && isRetryableGeminiError(fallbackErr)) {
          await delay(GEMINI_CONFIG.retryBaseDelayMs * Math.pow(2, attempt));
          continue;
        }
        break;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Gemini call failed for ${request.operationName}.`);
}
