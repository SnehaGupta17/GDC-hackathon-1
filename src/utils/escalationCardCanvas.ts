/**
 * @fileoverview Pure HTML5 Canvas Shareable Escalation Notice Card PNG Generator
 *
 * Feature Description:
 * Uses pure browser HTML5 2D <canvas> (zero external PDF or html2canvas libraries) to
 * render a crisp, high-resolution 1080×1350 portrait civic accountability PNG card for
 * Tier 2 (Ward Officer & Nagarsevak) and Tier 3 (Local MLA) escalations, suitable for
 * WhatsApp and X (Twitter) sharing.
 *
 * Features:
 * - Awaits 'Noto Sans Devanagari' & document.fonts.ready before drawing so Marathi
 *   Devanagari text renders cleanly with zero tofu boxes.
 * - Clean multi-line word-wrap helper preventing text clipping past box edges.
 * - Safe evidence photo loader handling compressed JPEG, SVG placeholder thumbnails,
 *   and missing images gracefully without ever throwing canvas taint errors.
 * - Includes Top Banner, Embedded Evidence Photo, Accountability Timeline, Formal
 *   English + Marathi Escalation Summaries, and Jurisdiction Footer Tags (@PCMCIndia,
 *   @PMCPune, or @MSEDCL) with card generation timestamp.
 *
 * Use Cases:
 * 1. Previewing and downloading nagarsetu-escalation-<ticketId>.png for Tier 2 & Tier 3 tickets.
 * 2. Sharing structured visual SLA breach evidence on WhatsApp or X with official tags.
 */

import { ESCALATION_CARD_CONFIG } from '../config/appConfig.ts';
import type { ResponsibleAuthority } from '../types/complaint.ts';
import { logFunctionCall } from './logger.ts';

/** Input payload describing a Tier 2 or Tier 3 escalated civic ticket for PNG card rendering. */
export interface EscalationCardInput {
  ticketId: string;
  localityName: string;
  wardLabel: string;
  issueCategory: string;
  responsibleAuthority: ResponsibleAuthority;
  activeTier: 'Tier 2' | 'Tier 3';
  dateReportedIso: string;
  missedSlaWindowText: string;
  escalatedAuthorityRole: string;
  escalatedAuthorityName: string;
  englishSummary: string;
  marathiSummary: string;
  watermarkedImageUrl: string;
  verificationMode?: string;
  isFinalReminder?: boolean;
}

/**
 * Formats an ISO or Date timestamp into a crisp IST date/time readout for the card.
 *
 * @param value - ISO string or Date object.
 * @returns Formatted Indian locale timestamp string.
 */
function formatCardTimestamp(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return typeof value === 'string' ? value : '';
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Ensures 'Noto Sans Devanagari', 'Plus Jakarta Sans', and 'JetBrains Mono' web fonts
 * are loaded before painting text onto the HTML5 canvas so Marathi glyphs render crisply.
 */
async function ensureCanvasFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return;
  }

  try {
    await Promise.allSettled([
      document.fonts.load('400 22px "Noto Sans Devanagari"'),
      document.fonts.load('600 22px "Noto Sans Devanagari"'),
      document.fonts.load('700 26px "Plus Jakarta Sans"'),
      document.fonts.load('600 20px "Plus Jakarta Sans"'),
      document.fonts.load('600 18px "JetBrains Mono"'),
    ]);
    await document.fonts.ready;
  } catch {
    // Proceed gracefully with system fallbacks if font loader rejects
  }
}

/**
 * Draws a rounded rectangle path on a 2D canvas rendering context.
 *
 * @param ctx - Canvas 2D context.
 * @param x - Top-left X coordinate.
 * @param y - Top-left Y coordinate.
 * @param width - Box width.
 * @param height - Box height.
 * @param radius - Corner radius.
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Splits text cleanly across multiple lines within a pixel width budget, preventing
 * long English or Marathi Devanagari words from ever clipping past the canvas box edge.
 *
 * @param ctx - Canvas 2D context with the target font already set.
 * @param rawText - Input paragraph or multi-line notice text.
 * @param maxWidth - Maximum pixel width per line.
 * @param maxLines - Maximum number of lines to emit before adding an ellipsis.
 * @returns Array of wrapped lines guaranteed to fit inside maxWidth.
 */
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleaned || maxLines <= 0) {
    return [];
  }

  const paragraphs = cleaned.split('\n');
  const lines: string[] = [];
  let truncated = false;

  outer: for (const paragraph of paragraphs) {
    const trimmedPara = paragraph.trim();
    if (!trimmedPara) {
      // Avoid leading or duplicate blank lines
      if (lines.length > 0 && lines[lines.length - 1] !== '') {
        if (lines.length >= maxLines) {
          truncated = true;
          break outer;
        }
        lines.push('');
      }
      continue;
    }

    const words = trimmedPara.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      // Push current accumulated line first if non-empty
      if (currentLine) {
        if (lines.length >= maxLines) {
          truncated = true;
          break outer;
        }
        lines.push(currentLine);
        currentLine = '';
      }

      // If single word still exceeds maxWidth, split safely by characters
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const char of Array.from(word)) {
          if (ctx.measureText(chunk + char).width <= maxWidth) {
            chunk += char;
          } else {
            if (lines.length >= maxLines) {
              truncated = true;
              break outer;
            }
            lines.push(chunk);
            chunk = char;
          }
        }
        currentLine = chunk;
      } else {
        currentLine = word;
      }
    }

    if (currentLine) {
      if (lines.length >= maxLines) {
        truncated = true;
        break outer;
      }
      lines.push(currentLine);
    }
  }

  // Remove any trailing blank line
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  if (truncated && lines.length > 0) {
    const lastIdx = lines.length - 1;
    let lastLine = lines[lastIdx];
    while (lastLine.length > 1 && ctx.measureText(`${lastLine}…`).width > maxWidth) {
      lastLine = lastLine.slice(0, -1).trimEnd();
    }
    lines[lastIdx] = `${lastLine}…`;
  }

  return lines;
}

/**
 * Loads an evidence photo safely and verifies it will not taint an HTML5 canvas export.
 * Handles JPEG/PNG data URLs, inline SVG data URLs, and missing/corrupt sources gracefully.
 *
 * @param imageUrl - Ticket watermarkedImageUrl (data URL or empty).
 * @returns Safe HTMLImageElement ready to draw, or null if unavailable/tainted.
 */
function loadSafeEvidenceImage(imageUrl: string): Promise<HTMLImageElement | null> {
  if (!imageUrl || typeof imageUrl !== 'string') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (result: HTMLImageElement | null) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(result);
      }
    };

    const timer = window.setTimeout(() => finish(null), 3500);

    if (!imageUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        finish(null);
        return;
      }

      // Probe draw onto a tiny isolated canvas so tainted SVGs/cross-origin images never taint the main canvas
      try {
        const probe = document.createElement('canvas');
        probe.width = 4;
        probe.height = 4;
        const probeCtx = probe.getContext('2d');
        if (!probeCtx) {
          finish(null);
          return;
        }
        probeCtx.drawImage(img, 0, 0, 4, 4);
        probe.toDataURL('image/png');
        finish(img);
      } catch {
        finish(null);
      }
    };

    img.onerror = () => finish(null);
    img.src = imageUrl;
  });
}

/**
 * Renders the crisp fallback evidence tile inside the photo slot if the evidence image
 * is missing or cannot be safely decoded onto canvas.
 *
 * @param ctx - Canvas 2D context.
 * @param x - Frame X.
 * @param y - Frame Y.
 * @param w - Frame width.
 * @param h - Frame height.
 * @param input - Escalation card metadata.
 */
function drawFallbackEvidenceTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  input: EscalationCardInput
): void {
  ctx.fillStyle = '#1E293B';
  traceRoundedRect(ctx, x, y, w, h, 14);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VERIFIED CIVIC EVIDENCE RECORD', x + w / 2, y + h / 2 - 28);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText(input.ticketId, x + w / 2, y + h / 2 + 6);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${input.localityName} · ${formatCardTimestamp(input.dateReportedIso)}`,
    x + w / 2,
    y + h / 2 + 40,
    w - 40
  );

  ctx.textAlign = 'left';
}

/**
 * Generates a high-resolution 1080×1350 portrait PNG data URL of a shareable
 * NagarSetu Escalation Notice Card using pure HTML5 <canvas>.
 *
 * @param input - Complete Tier 2 or Tier 3 ticket details and bilingual Gemini summaries.
 * @returns Promise resolving to a PNG data URL (image/png) and generated timestamp string.
 */
export async function generateEscalationCardPng(
  input: EscalationCardInput
): Promise<{ dataUrl: string; generatedAtLabel: string }> {
  logFunctionCall('escalationCardCanvas', 'generateEscalationCardPng', {
    ticketId: input.ticketId,
    localityName: input.localityName,
    activeTier: input.activeTier,
    responsibleAuthority: input.responsibleAuthority,
    hasEvidenceUrl: Boolean(input.watermarkedImageUrl),
  });

  await ensureCanvasFontsLoaded();
  const evidenceImg = await loadSafeEvidenceImage(input.watermarkedImageUrl);

  const W = ESCALATION_CARD_CONFIG.width;
  const H = ESCALATION_CARD_CONFIG.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('HTML5 Canvas 2D context is unavailable in this browser.');
  }

  const isTier3 = input.activeTier === 'Tier 3';
  const tierAccentHex = isTier3 ? '#DC2626' : '#D97706';
  const tierBadgeBg = isTier3 ? '#B91C1C' : '#B45309';
  const tierBadgeText = isTier3
    ? input.isFinalReminder
      ? 'TIER 3 · FINAL MLA REMINDER'
      : 'TIER 3 · LOCAL MLA ESCALATION'
    : 'TIER 2 · WARD OFFICER & NAGARSEVAK';
  const generatedAtLabel = formatCardTimestamp(new Date());

  // 1. Canvas Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // 2. TOP BANNER (0..186)
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, W, 186);

  // Top semantic stripe
  ctx.fillStyle = tierAccentHex;
  ctx.fillRect(0, 0, W, 10);

  const marginX = 44;

  // Exact Banner Headline
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(ESCALATION_CARD_CONFIG.bannerTitle, marginX, 34, W - marginX * 2);

  // Marathi Brand Subtitle + Authority
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `नगरसेतू · Pune & Pimpri-Chinchwad Citizen Accountability Dossier`,
    marginX,
    72,
    W - marginX * 2
  );

  // Metadata Chips Row: Ticket ID + Ward/Area + Active Tier Badge
  const chipY = 118;
  const chipH = 42;

  // Ticket ID Chip
  ctx.font = '700 18px "JetBrains Mono", monospace';
  const idText = `ID: ${input.ticketId}`;
  const idW = Math.ceil(ctx.measureText(idText).width) + 28;
  ctx.fillStyle = '#1E293B';
  traceRoundedRect(ctx, marginX, chipY, idW, chipH, 10);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.textBaseline = 'middle';
  ctx.fillText(idText, marginX + 14, chipY + chipH / 2);

  // Active Tier Badge (right-aligned)
  ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
  const badgeW = Math.ceil(ctx.measureText(tierBadgeText).width) + 32;
  const badgeX = W - marginX - badgeW;
  ctx.fillStyle = tierBadgeBg;
  traceRoundedRect(ctx, badgeX, chipY, badgeW, chipH, 10);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(tierBadgeText, badgeX + 16, chipY + chipH / 2);

  // Ward / Area Chip (fits cleanly between Ticket ID and Tier Badge)
  const wardChipX = marginX + idW + 14;
  const maxWardChipW = Math.max(160, badgeX - wardChipX - 14);
  const wardDisplayText = `${input.localityName} · ${input.wardLabel}`;
  ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
  const naturalWardW = Math.ceil(ctx.measureText(wardDisplayText).width) + 28;
  const wardChipW = Math.min(maxWardChipW, naturalWardW);
  ctx.fillStyle = '#1E293B';
  traceRoundedRect(ctx, wardChipX, chipY, wardChipW, chipH, 10);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.stroke();
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(wardDisplayText, wardChipX + 14, chipY + chipH / 2, wardChipW - 28);

  // 3. MIDDLE HERO SECTION: Embedded Evidence Photo (Left) + Accountability Timeline (Right)
  const heroY = 212;
  const heroH = 356;
  const photoBoxW = 468;
  const timelineX = marginX + photoBoxW + 24;
  const timelineW = W - marginX - timelineX;

  // Left: Embedded Evidence Photo Container
  ctx.fillStyle = '#0F172A';
  traceRoundedRect(ctx, marginX, heroY, photoBoxW, heroH, 16);
  ctx.fill();

  const photoPad = 12;
  const photoInnerX = marginX + photoPad;
  const photoInnerY = heroY + 42;
  const photoInnerW = photoBoxW - photoPad * 2;
  const photoInnerH = heroH - 54;

  // Header strip inside evidence frame
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('GPS & TIMESTAMP WATERMARKED EVIDENCE', marginX + 16, heroY + 22);

  if (input.verificationMode) {
    const modeColor = input.verificationMode === 'LIVE VERIFIED' ? '#10B981' : '#F59E0B';
    ctx.fillStyle = modeColor;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(input.verificationMode, marginX + photoBoxW - 16, heroY + 22);
    ctx.textAlign = 'left';
  }

  if (evidenceImg) {
    // Draw with crisp 'contain' fit so the watermark banner burned at the bottom is 100% preserved
    ctx.save();
    traceRoundedRect(ctx, photoInnerX, photoInnerY, photoInnerW, photoInnerH, 10);
    ctx.clip();

    ctx.fillStyle = '#020617';
    ctx.fillRect(photoInnerX, photoInnerY, photoInnerW, photoInnerH);

    const imgRatio = evidenceImg.naturalWidth / evidenceImg.naturalHeight;
    const boxRatio = photoInnerW / photoInnerH;
    let drawW = photoInnerW;
    let drawH = photoInnerH;
    let drawX = photoInnerX;
    let drawY = photoInnerY;

    if (imgRatio > boxRatio) {
      drawH = photoInnerW / imgRatio;
      drawY = photoInnerY + (photoInnerH - drawH) / 2;
    } else {
      drawW = photoInnerH * imgRatio;
      drawX = photoInnerX + (photoInnerW - drawW) / 2;
    }

    ctx.drawImage(evidenceImg, drawX, drawY, drawW, drawH);
    ctx.restore();
  } else {
    drawFallbackEvidenceTile(ctx, photoInnerX, photoInnerY, photoInnerW, photoInnerH, input);
  }

  // Right: Accountability Timeline Card
  ctx.fillStyle = '#FFFFFF';
  traceRoundedRect(ctx, timelineX, heroY, timelineW, heroH, 16);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Timeline card header
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('ACCOUNTABILITY TIMELINE', timelineX + 24, heroY + 22);

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(timelineX + 24, heroY + 52, timelineW - 48, 1.5);

  const timelineRows: Array<{ label: string; value: string; accent?: string }> = [
    {
      label: 'ISSUE CATEGORY',
      value: `${input.issueCategory} (${input.responsibleAuthority})`,
    },
    {
      label: 'DATE REPORTED',
      value: formatCardTimestamp(input.dateReportedIso),
    },
    {
      label: 'MISSED SLA WINDOW',
      value: input.missedSlaWindowText,
      accent: '#B91C1C',
    },
    {
      label: `ESCALATED AUTHORITY (${input.activeTier.toUpperCase()})`,
      value: `${input.escalatedAuthorityRole} — ${input.escalatedAuthorityName}`,
      accent: isTier3 ? '#991B1B' : '#92400E',
    },
  ];

  let rowY = heroY + 66;
  const rowTextWidth = timelineW - 48;

  for (const row of timelineRows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(row.label, timelineX + 24, rowY);

    ctx.fillStyle = row.accent || '#0F172A';
    ctx.font = '600 17px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
    const wrappedVal = wrapCanvasText(ctx, row.value, rowTextWidth, 2);
    let valY = rowY + 20;
    for (const line of wrappedVal) {
      ctx.fillText(line, timelineX + 24, valY);
      valY += 22;
    }

    rowY = valY + 12;
  }

  // 4. FORMAL ESCALATION SUMMARY — ENGLISH BOX (y: 592..896)
  const boxWidth = W - marginX * 2;
  const engBoxY = 592;
  const engBoxH = 304;

  ctx.fillStyle = '#FFFFFF';
  traceRoundedRect(ctx, marginX, engBoxY, boxWidth, engBoxH, 16);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left accent bar
  ctx.fillStyle = '#1D4ED8';
  traceRoundedRect(ctx, marginX, engBoxY, 8, engBoxH, 4);
  ctx.fill();

  ctx.fillStyle = '#1E3A8A';
  ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('FORMAL ESCALATION SUMMARY (ENGLISH)', marginX + 28, engBoxY + 20);

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(marginX + 28, engBoxY + 48, boxWidth - 52, 1.5);

  ctx.fillStyle = '#1E293B';
  ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
  const engLines = wrapCanvasText(ctx, input.englishSummary, boxWidth - 56, 8);
  let engTextY = engBoxY + 62;
  for (const line of engLines) {
    ctx.fillText(line, marginX + 28, engTextY);
    engTextY += 28;
  }

  // 5. FORMAL ESCALATION SUMMARY — MARATHI BOX (y: 916..1224)
  const mrBoxY = 916;
  const mrBoxH = 308;

  ctx.fillStyle = '#FFFFFF';
  traceRoundedRect(ctx, marginX, mrBoxY, boxWidth, mrBoxH, 16);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left accent bar
  ctx.fillStyle = tierAccentHex;
  traceRoundedRect(ctx, marginX, mrBoxY, 8, mrBoxH, 4);
  ctx.fill();

  ctx.fillStyle = isTier3 ? '#991B1B' : '#92400E';
  ctx.font = '700 17px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('FORMAL ESCALATION SUMMARY (मराठी — MARATHI)', marginX + 28, mrBoxY + 20);

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(marginX + 28, mrBoxY + 48, boxWidth - 52, 1.5);

  ctx.fillStyle = '#0F172A';
  ctx.font = '500 20px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  const mrLines = wrapCanvasText(ctx, input.marathiSummary, boxWidth - 56, 7);
  let mrTextY = mrBoxY + 62;
  for (const line of mrLines) {
    ctx.fillText(line, marginX + 28, mrTextY);
    mrTextY += 32;
  }

  // 6. FOOTER TAGS BAR (y: 1246..1350)
  const footerY = 1246;
  const footerH = H - footerY;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, footerY, W, footerH);

  const officialHandle =
    ESCALATION_CARD_CONFIG.officialHandles[input.responsibleAuthority] || '@PMCPune';

  // Official Handle Pill
  ctx.font = '700 22px "JetBrains Mono", monospace';
  const handleW = Math.ceil(ctx.measureText(officialHandle).width) + 34;
  ctx.fillStyle = '#1D4ED8';
  traceRoundedRect(ctx, marginX, footerY + 28, handleW, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(officialHandle, marginX + 17, footerY + 51);

  // Secondary hashtags
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    '#NagarSetu · #CivicAccountability',
    marginX + handleW + 18,
    footerY + 51
  );

  // Right-aligned Card Generation Timestamp
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CARD GENERATED', W - marginX, footerY + 37);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText(generatedAtLabel, W - marginX, footerY + 62);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  return { dataUrl, generatedAtLabel };
}

/**
 * Triggers a clean browser PNG download using the exact required filename format:
 * nagarsetu-escalation-<ticketId>.png
 *
 * @param pngDataUrl - Rendered image/png data URL from generateEscalationCardPng.
 * @param ticketId - Ticket ID (e.g. NS-2026-1042).
 */
export function downloadEscalationCardPng(pngDataUrl: string, ticketId: string): void {
  const safeId = ticketId.trim().replace(/[^A-Za-z0-9_-]/g, '') || 'ticket';
  const fileName = `${ESCALATION_CARD_CONFIG.fileNamePrefix}${safeId}.png`;

  logFunctionCall('escalationCardCanvas', 'downloadEscalationCardPng', {
    ticketId,
    fileName,
  });

  const anchor = document.createElement('a');
  anchor.href = pngDataUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
