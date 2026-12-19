/**
 * @fileoverview Server-Side Reverse Geocode Route (GET /api/reverse-geocode)
 *
 * Feature Description:
 * Express GET endpoint that queries OpenStreetMap Nominatim with validated numeric
 * latitude and longitude parameters, a custom User-Agent header, and a strict ~4s
 * AbortController timeout to extract a readable street / sub-area line (e.g.,
 * "Sunita Nagar, Wadgaon Sheri"). Enrichment-only: returns { ok: true, streetLabel: null }
 * gracefully on timeout or upstream error so Haversine ward routing always works
 * instantaneously without blocking citizens.
 *
 * Use Cases:
 * 1. Enriching the 'GPS LOCKED' card with a recognizable nearby street or sub-area name.
 * 2. Keeping outbound Nominatim requests server-side with compliant User-Agent headers
 *    and strict coordinate validation against fixed allowlisted endpoints.
 */

import type { Request, Response } from 'express';
import { REVERSE_GEOCODE_CONFIG } from '../config/appConfig.ts';
import { logFunctionCall } from '../utils/logger.ts';

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  residential?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  town?: string;
  village?: string;
}

interface NominatimResponsePayload {
  address?: NominatimAddress;
  display_name?: string;
}

/**
 * Validates and parses a numeric query parameter strictly within allowed coordinate bounds.
 *
 * @param raw - Raw Express query string value.
 * @param min - Minimum valid decimal degree.
 * @param max - Maximum valid decimal degree.
 * @returns Validated finite number or null if invalid.
 */
function parseBoundedCoordinate(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!/^-?\d{1,3}(\.\d{1,10})?$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null;
  }
  return parsed;
}

/**
 * Extracts a concise, sanitized street and sub-area label from a Nominatim JSON payload.
 *
 * @param payload - Parsed Nominatim reverse-geocode JSON response.
 * @returns Short plain-text street/sub-area string or null if none available.
 */
function extractStreetSubAreaLabel(payload: NominatimResponsePayload | null): string | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const addr = payload.address;
  if (addr && typeof addr === 'object') {
    const primaryParts = [
      addr.road || addr.pedestrian || addr.residential,
      addr.neighbourhood || addr.quarter || addr.suburb || addr.city_district || addr.town || addr.village,
    ]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .map((part) => part.trim().replace(/\s+/g, ' '));

    // Deduplicate case-insensitively
    const uniqueParts: string[] = [];
    for (const part of primaryParts) {
      if (!uniqueParts.some((existing) => existing.toLowerCase() === part.toLowerCase())) {
        uniqueParts.push(part);
      }
    }

    if (uniqueParts.length > 0) {
      return uniqueParts.join(', ').slice(0, 120);
    }
  }

  if (typeof payload.display_name === 'string' && payload.display_name.trim()) {
    const firstTwo = payload.display_name
      .split(',')
      .map((segment) => segment.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(', ');
    return firstTwo ? firstTwo.slice(0, 120) : null;
  }

  return null;
}

/**
 * Express GET handler for /api/reverse-geocode?lat=...&lng=...
 * Strictly validates coordinate bounds, calls OpenStreetMap Nominatim with custom
 * User-Agent and ~4s timeout, and degrades gracefully if Nominatim is slow or unavailable.
 *
 * @param req - Express request with numeric lat and lng query params.
 * @param res - Express response returning { ok: true, streetLabel: string | null }.
 */
export async function handleReverseGeocode(req: Request, res: Response): Promise<void> {
  const lat = parseBoundedCoordinate(req.query.lat, -90, 90);
  const lng = parseBoundedCoordinate(req.query.lng, -180, 180);

  logFunctionCall('reverseGeocodeRoute', 'handleReverseGeocode', {
    hasValidLat: lat !== null,
    hasValidLng: lng !== null,
  });

  if (lat === null || lng === null) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_COORDINATES',
      error: 'Valid numeric lat (-90..90) and lng (-180..180) query parameters are required.',
    });
    return;
  }

  // Construct strictly against the fixed allowlisted Nominatim endpoint from appConfig
  const targetUrl = new URL(REVERSE_GEOCODE_CONFIG.nominatimBaseUrl);
  targetUrl.searchParams.set('format', 'jsonv2');
  targetUrl.searchParams.set('lat', lat.toFixed(6));
  targetUrl.searchParams.set('lon', lng.toFixed(6));
  targetUrl.searchParams.set('zoom', String(REVERSE_GEOCODE_CONFIG.zoomLevel));
  targetUrl.searchParams.set('addressdetails', '1');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REVERSE_GEOCODE_CONFIG.timeoutMs);

  try {
    const upstreamRes = await fetch(targetUrl.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': REVERSE_GEOCODE_CONFIG.userAgent,
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
      signal: controller.signal,
    });

    if (!upstreamRes.ok) {
      logFunctionCall('reverseGeocodeRoute', 'nominatimNonOk', {
        status: upstreamRes.status,
      });
      res.status(200).json({ ok: true, streetLabel: null });
      return;
    }

    const payload = (await upstreamRes.json()) as NominatimResponsePayload;
    const streetLabel = extractStreetSubAreaLabel(payload);

    logFunctionCall('reverseGeocodeRoute', 'nominatimSuccess', {
      hasStreetLabel: Boolean(streetLabel),
    });

    res.status(200).json({
      ok: true,
      streetLabel,
    });
  } catch (err) {
    logFunctionCall('reverseGeocodeRoute', 'nominatimGracefulFallback', {
      reason: err instanceof Error ? err.name : 'unknown',
    });
    // Non-blocking enrichment: never fail the client GPS flow if Nominatim times out
    res.status(200).json({
      ok: true,
      streetLabel: null,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
