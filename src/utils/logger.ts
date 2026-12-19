/**
 * @fileoverview Structured Info Logger with Inline Binary/Media Stripping
 *
 * Feature Description:
 * Provides consistent info-level structured logging for both client and server
 * function calls as well as GenAI requests and responses. Automatically detects
 * and strips inline base64 data URLs and binary/media fields so console logs stay
 * concise, readable, and free of raw image payloads.
 *
 * Use Cases:
 * 1. Logging every business/UI/service function invocation with sanitized parameters.
 * 2. Logging Gemini Interactions API requests (model, prompt, config) with base64 images stripped.
 * 3. Logging Gemini structured outputs and error diagnostics cleanly on the server.
 */

const DATA_URL_REGEX = /^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/;
const BASE64_ONLY_REGEX = /^[A-Za-z0-9+/=\r\n]{256,}$/;
const MEDIA_FIELD_KEYS = new Set([
  'data',
  'imageDataUrl',
  'watermarkedImageUrl',
  'base64',
  'inlineData',
]);

/**
 * Recursively sanitizes values before logging by stripping inline binary/media data
 * (base64 data URLs, long base64 payloads, Blobs, and ArrayBuffers).
 *
 * @param value - Any value passed as a function parameter or GenAI payload.
 * @param depth - Current recursion depth to prevent circular traversal issues.
 * @returns A log-safe clone with binary/media strings replaced by size placeholders.
 */
export function stripBinaryMedia(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return '[MaxDepth]';
  }
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    const dataUrlMatch = value.match(DATA_URL_REGEX);
    if (dataUrlMatch) {
      const mimeType = dataUrlMatch[1];
      const payloadLength = dataUrlMatch[2].length;
      return `[STRIPPED_MEDIA:${mimeType}:${payloadLength}chars]`;
    }
    if (value.length >= 256 && BASE64_ONLY_REGEX.test(value)) {
      return `[STRIPPED_BASE64:${value.length}chars]`;
    }
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return `[STRIPPED_BLOB:${value.type || 'unknown'}:${value.size}B]`;
  }

  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    return `[STRIPPED_BINARY:${value.byteLength}B]`;
  }

  if (Array.isArray(value)) {
    return value.map((item) => stripBinaryMedia(item, depth + 1));
  }

  if (typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (MEDIA_FIELD_KEYS.has(key) && typeof entry === 'string' && entry.length > 64) {
        sanitized[key] = `[STRIPPED_MEDIA_FIELD:${entry.length}chars]`;
      } else {
        sanitized[key] = stripBinaryMedia(entry, depth + 1);
      }
    }
    return sanitized;
  }

  return String(value);
}

/**
 * Serializes a sanitized log payload into a single-line JSON string so multi-line
 * strings never split across unprefixed stdout lines in server logs.
 *
 * @param payload - Already media-stripped value ready for structured logging.
 * @returns Compact single-line JSON string representation.
 */
function serializeLogPayload(payload: unknown): string {
  try {
    return JSON.stringify(payload);
  } catch {
    return '{"note":"Unserializable log payload"}';
  }
}

/**
 * Logs a function invocation at info level with sanitized parameters.
 *
 * @param scope - Logical module or feature name (e.g., "useLiveCamera", "watermarkCanvas").
 * @param fnName - Name of the invoked function.
 * @param params - Optional parameter map to log after stripping media payloads.
 */
export function logFunctionCall(
  scope: string,
  fnName: string,
  params?: Record<string, unknown>
): void {
  const timestamp = new Date().toISOString();
  const safeParams = params ? stripBinaryMedia(params) : {};
  console.info(`[INFO][${timestamp}][${scope}.${fnName}] ${serializeLogPayload(safeParams)}`);
}

/**
 * Logs a GenAI API invocation with model name, prompt, config, and sanitized inputs/outputs.
 *
 * @param phase - Either "request" before calling Gemini or "response" / "error" afterward.
 * @param details - Structured payload containing model, prompt, config, or model output.
 */
export function logGenAiCall(
  phase: 'request' | 'response' | 'error',
  details: Record<string, unknown>
): void {
  const timestamp = new Date().toISOString();
  const safeDetails = stripBinaryMedia(details);
  console.info(`[INFO][${timestamp}][GenAI:${phase}] ${serializeLogPayload(safeDetails)}`);
}
