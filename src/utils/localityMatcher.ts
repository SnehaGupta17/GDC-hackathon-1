/**
 * @fileoverview Haversine Coordinate-to-Locality & Ward Matcher for Pune & PCMC
 *
 * Feature Description:
 * Pure geographic distance utility that computes great-circle Haversine distance
 * between live browser GPS coordinates and the 6 configured Pune PMC / PCMC reference
 * localities in /src/config/appConfig.ts. Deterministically locks onto the nearest
 * locality, Marathi name, authority (Pune PMC or PCMC), and ward office label as the
 * instantaneous routing source of truth—even when external reverse-geocoding times out.
 *
 * Use Cases:
 * 1. Automatically resolving live GPS coordinates to the nearest Pune/PCMC ward on load.
 * 2. Re-matching coordinates whenever the citizen taps 'Refresh GPS'.
 * 3. Formatting human-readable proximity context (e.g., "~1.3 km from ward center").
 */

import { SUPPORTED_LOCALITIES } from '../config/appConfig.ts';
import type { MatchedLocalityResult } from '../types/complaint.ts';
import { logFunctionCall } from './logger.ts';

const EARTH_RADIUS_KM = 6371;

/**
 * Converts degrees to radians for spherical trigonometry.
 *
 * @param degrees - Angle in decimal degrees.
 * @returns Angle in radians.
 */
function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle distance in kilometers between two WGS84 coordinate pairs
 * using the Haversine formula.
 *
 * @param lat1 - Origin latitude in decimal degrees.
 * @param lng1 - Origin longitude in decimal degrees.
 * @param lat2 - Destination latitude in decimal degrees.
 * @param lng2 - Destination longitude in decimal degrees.
 * @returns Distance in kilometers.
 */
export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * sinHalfLng * sinHalfLng;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_KM * c;
}

/**
 * Formats a Haversine distance in km into a crisp proximity label for the GPS Locked card.
 *
 * @param distanceKm - Computed great-circle distance in kilometers.
 * @returns Friendly distance label such as "~1.3 km from ward center" or "<0.1 km from ward center".
 */
export function formatWardDistanceLabel(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0.1) {
    return '<0.1 km from ward center';
  }
  const rounded = distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm).toString();
  return `~${rounded} km from ward center`;
}

/**
 * Matches live GPS coordinates to the nearest configured Pune PMC or PCMC locality and ward.
 *
 * @param latitude - Live GPS latitude in decimal degrees.
 * @param longitude - Live GPS longitude in decimal degrees.
 * @returns MatchedLocalityResult containing the nearest LocalityConfig, distanceKm, and label.
 */
export function matchNearestLocality(
  latitude: number,
  longitude: number
): MatchedLocalityResult {
  logFunctionCall('localityMatcher', 'matchNearestLocality', {
    latitude: Number(latitude.toFixed(5)),
    longitude: Number(longitude.toFixed(5)),
  });

  let nearestLocality = SUPPORTED_LOCALITIES[0];
  let shortestDistanceKm = Number.POSITIVE_INFINITY;

  for (const locality of SUPPORTED_LOCALITIES) {
    const distanceKm = calculateHaversineKm(latitude, longitude, locality.lat, locality.lng);
    if (distanceKm < shortestDistanceKm) {
      shortestDistanceKm = distanceKm;
      nearestLocality = locality;
    }
  }

  return {
    locality: nearestLocality,
    distanceKm: shortestDistanceKm,
    distanceLabel: formatWardDistanceLabel(shortestDistanceKm),
  };
}
