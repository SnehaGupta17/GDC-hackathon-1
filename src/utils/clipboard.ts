/**
 * @fileoverview Cross-Browser Clipboard Copy Utility
 *
 * Feature Description:
 * Copies official bilingual complaint drafts and exact municipal portal dropdown
 * category labels to the user's clipboard using navigator.clipboard with an automatic
 * execCommand fallback for restricted iframe preview contexts.
 *
 * Use Cases:
 * 1. One-tap 'Copy Official Text' button on formal English/Marathi grievance drafts.
 * 2. One-tap copy of exact PCMC Smart Sarathi / PMC Care PGRS / MSEDCL dropdown categories.
 */

import { logFunctionCall } from './logger.ts';

/**
 * Copies plain text to the user's clipboard safely across standard browsers and iframes.
 *
 * @param text - Text content to write to the clipboard.
 * @returns Promise resolving to true if copy succeeded, false otherwise.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  logFunctionCall('clipboard', 'copyTextToClipboard', { length: text.length });

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea copy fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
