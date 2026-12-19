/**
 * @fileoverview GPS-First Browser Geolocation & Ward Matching React Hook
 *
 * Feature Description:
 * Automatically fetches fresh live coordinates using navigator.geolocation with
 * { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 } on initial load and
 * whenever the user taps 'Refresh GPS'. Uses Haversine distance matching against the
 * 6 Pune PMC / PCMC localities in appConfig.ts as the instantaneous routing source of
 * truth, and asynchronously enriches the ward card with a street/sub-area label via
 * GET /api/reverse-geocode?lat=...&lng=... without ever blocking routing.
 *
 * Use Cases:
 * 1. Starting in "Detecting location from GPS..." state without a static locality default.
 * 2. Locking onto the nearest Pune PMC or PCMC locality, ward, and distance when GPS resolves.
 * 3. Exposing clean denied / timeout / unavailable states to immediately reveal Manual Fallback Mode.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GEOLOCATION_CONFIG } from '../config/appConfig.ts';
import { fetchReverseGeocodeStreet } from '../services/reverseGeocodeApi.ts';
import type { GpsCoordinates, MatchedLocalityResult } from '../types/complaint.ts';
import { matchNearestLocality } from '../utils/localityMatcher.ts';
import { logFunctionCall } from '../utils/logger.ts';

/** Geolocation acquisition lifecycle state. */
export type GeolocationStatus =
  | 'locating'
  | 'acquired'
  | 'denied'
  | 'timeout'
  | 'unavailable';

/** Return signature of the useGeolocation hook. */
export interface UseGeolocationReturn {
  coordinates: GpsCoordinates | null;
  matchedLocality: MatchedLocalityResult | null;
  streetLabel: string | null;
  isResolvingStreet: boolean;
  status: GeolocationStatus;
  errorMessage: string | null;
  fixRevision: number;
  refreshLocation: () => void;
}

/**
 * React hook that acquires fresh GPS coordinates, matches them to the nearest configured
 * Pune/PCMC locality via Haversine distance, and fetches optional street/sub-area context.
 *
 * @returns GPS coordinates, Haversine locality match, optional street label, status, and refresh callback.
 */
export function useGeolocation(): UseGeolocationReturn {
  const [coordinates, setCoordinates] = useState<GpsCoordinates | null>(null);
  const [matchedLocality, setMatchedLocality] = useState<MatchedLocalityResult | null>(null);
  const [streetLabel, setStreetLabel] = useState<string | null>(null);
  const [isResolvingStreet, setIsResolvingStreet] = useState<boolean>(false);
  const [status, setStatus] = useState<GeolocationStatus>('locating');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fixRevision, setFixRevision] = useState<number>(0);

  const requestSeqRef = useRef<number>(0);
  const geocodeAbortRef = useRef<AbortController | null>(null);

  const refreshLocation = useCallback(() => {
    const requestSeq = ++requestSeqRef.current;
    geocodeAbortRef.current?.abort();
    geocodeAbortRef.current = null;

    logFunctionCall('useGeolocation', 'refreshLocation', {
      requestSeq,
      enableHighAccuracy: GEOLOCATION_CONFIG.enableHighAccuracy,
      timeoutMs: GEOLOCATION_CONFIG.timeoutMs,
      maximumAgeMs: GEOLOCATION_CONFIG.maximumAgeMs,
    });

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setCoordinates(null);
      setMatchedLocality(null);
      setStreetLabel(null);
      setIsResolvingStreet(false);
      setStatus('unavailable');
      setErrorMessage(
        "This browser doesn't support GPS location. Please select your area manually below."
      );
      return;
    }

    setStatus('locating');
    setErrorMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (requestSeq !== requestSeqRef.current) {
          return;
        }

        const nextCoords: GpsCoordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null,
          capturedAtIso: new Date(position.timestamp || Date.now()).toISOString(),
        };

        const match = matchNearestLocality(nextCoords.latitude, nextCoords.longitude);

        logFunctionCall('useGeolocation', 'onPositionSuccess', {
          latitude: nextCoords.latitude,
          longitude: nextCoords.longitude,
          accuracyMeters: nextCoords.accuracyMeters,
          matchedLocality: match.locality.name,
          distanceLabel: match.distanceLabel,
        });

        setCoordinates(nextCoords);
        setMatchedLocality(match);
        setStreetLabel(null);
        setStatus('acquired');
        setErrorMessage(null);
        setFixRevision((prev) => prev + 1);

        // Non-blocking street/sub-area enrichment via server-side Nominatim endpoint
        const controller = new AbortController();
        geocodeAbortRef.current = controller;
        setIsResolvingStreet(true);

        void fetchReverseGeocodeStreet(
          nextCoords.latitude,
          nextCoords.longitude,
          controller.signal
        ).then((resolvedStreet) => {
          if (requestSeq !== requestSeqRef.current || controller.signal.aborted) {
            return;
          }
          setStreetLabel(resolvedStreet);
          setIsResolvingStreet(false);
        });
      },
      (err) => {
        if (requestSeq !== requestSeqRef.current) {
          return;
        }

        logFunctionCall('useGeolocation', 'onPositionError', {
          code: err.code,
          message: err.message,
        });

        setIsResolvingStreet(false);
        if (err.code === err.PERMISSION_DENIED) {
          setStatus('denied');
          setErrorMessage(
            'Location permission was declined. Please select your area manually or allow location access and tap Refresh GPS.'
          );
        } else if (err.code === err.TIMEOUT) {
          setStatus('timeout');
          setErrorMessage(
            "Couldn't get a GPS signal in time. Please select your area manually or tap Refresh GPS to retry."
          );
        } else {
          setStatus('unavailable');
          setErrorMessage(
            "Couldn't get a GPS signal. Please select your area manually or tap Refresh GPS to retry."
          );
        }
      },
      {
        enableHighAccuracy: GEOLOCATION_CONFIG.enableHighAccuracy,
        timeout: GEOLOCATION_CONFIG.timeoutMs,
        maximumAge: GEOLOCATION_CONFIG.maximumAgeMs,
      }
    );
  }, []);

  useEffect(() => {
    refreshLocation();
    return () => {
      requestSeqRef.current += 1;
      geocodeAbortRef.current?.abort();
    };
  }, [refreshLocation]);

  return {
    coordinates,
    matchedLocality,
    streetLabel,
    isResolvingStreet,
    status,
    errorMessage,
    fixRevision,
    refreshLocation,
  };
}
