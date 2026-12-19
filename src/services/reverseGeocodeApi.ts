/**
 * @fileoverview Client Service for Optional Street/Sub-Area Reverse Geocoding
 *
 * Feature Description:
 * Calls the server-side Express endpoint GET /api/reverse-geocode?lat=...&lng=...
 * to enrich a 'GPS LOCKED' ward card with the detected nearby street or sub-area name.
 * Never throws or blocks routing—returns null gracefully if the lookup times out or fails.
 *
 * Use Cases:
 * 1. Displaying a recognizable street/sub-area line under the matched ward after GPS lock.
 * 2. Canceling stale in-flight lookups via AbortSignal when the user taps 'Refresh GPS'.
 */

import { API_CONFIG } from '../config/appConfig.ts';
import { logFunctionCall } from '../utils/logger.ts';

/**
 * Fetches an optional street/sub-area label for live GPS coordinates via our server endpoint.
 *
 * @param latitude - Live GPS latitude in decimal degrees.
 * @param longitude - Live GPS longitude in decimal degrees.
 * @param signal - Optional AbortSignal to cancel superseded requests.
 * @returns Detected street/sub-area string or null if unavailable/timed out.
 */
export async function fetchReverseGeocodeStreet(
  latitude: number,
  longitude: number,
  signal?: AbortSignal
): Promise<string | null> {
  logFunctionCall('reverseGeocodeApi', 'fetchReverseGeocodeStreet', {
    endpoint: API_CONFIG.reverseGeocodeEndpoint,
    latitude: Number(latitude.toFixed(5)),
    longitude: Number(longitude.toFixed(5)),
  });

  try {
    const params = new URLSearchParams({
      lat: latitude.toFixed(6),
      lng: longitude.toFixed(6),
    });

    const response = await fetch(`${API_CONFIG.reverseGeocodeEndpoint}?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { ok?: boolean; streetLabel?: unknown };
    if (data?.ok === true && typeof data.streetLabel === 'string' && data.streetLabel.trim()) {
      return data.streetLabel.trim();
    }
    return null;
  } catch {
    return null;
  }
}
