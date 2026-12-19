/**
 * @fileoverview Live Camera MediaStream React Hook (Anti-Fake Live Capture)
 *
 * Feature Description:
 * Manages the in-app camera viewfinder using navigator.mediaDevices.getUserMedia,
 * preferring the rear environment camera (`facingMode: 'environment'`) on smartphones
 * with automatic webcam fallback on desktops. Ensures strict hardware cleanup by stopping
 * every MediaStreamTrack after photo capture, on component unmount, or when switching tabs.
 *
 * Use Cases:
 * 1. Opening a live rear-camera viewfinder for authentic on-site civic photo evidence.
 * 2. Falling back cleanly to a desktop/laptop webcam when no rear lens is present.
 * 3. Releasing camera LEDs and tracks immediately upon capture or tab switch.
 * 4. Surfacing clear permission/hardware error states pointing users to Judge Demo Mode.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { logFunctionCall } from '../utils/logger.ts';

/** Camera stream lifecycle status. */
export type CameraStatus = 'idle' | 'starting' | 'active' | 'error';

/** Return signature of the useLiveCamera hook. */
export interface UseLiveCameraReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  errorMessage: string | null;
  cameraLabel: string | null;
  startCamera: () => Promise<void>;
  stopCamera: () => void;
}

/**
 * React hook encapsulating live getUserMedia camera acquisition and track teardown.
 *
 * @param enabled - When false (e.g., tab switched or photo captured), camera tracks stop immediately.
 * @returns Video element ref, camera status, error details, and start/stop controls.
 */
export function useLiveCamera(enabled: boolean): UseLiveCameraReturn {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestSeqRef = useRef<number>(0);

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cameraLabel, setCameraLabel] = useState<string | null>(null);

  /** Stops all active MediaStream tracks and detaches the video element cleanly. */
  const stopCamera = useCallback(() => {
    logFunctionCall('useLiveCamera', 'stopCamera', {
      hadActiveStream: Boolean(streamRef.current),
    });

    requestSeqRef.current += 1;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors during teardown
        }
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }

    setCameraLabel(null);
    setStatus('idle');
  }, []);

  /** Requests rear camera first, then falls back to generic webcam if environment lens fails. */
  const startCamera = useCallback(async () => {
    logFunctionCall('useLiveCamera', 'startCamera');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setStatus('error');
      setErrorMessage(
        'Live camera access is unavailable in this browser. Turn on the "Judge Demo Mode (Sample Upload)" toggle below to test with a sample photo.'
      );
      return;
    }

    // Tear down any existing stream before opening a fresh one
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    const mySeq = ++requestSeqRef.current;
    setStatus('starting');
    setErrorMessage(null);

    let stream: MediaStream | null = null;
    try {
      // Try rear camera first on mobile devices
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch (primaryErr) {
      const primaryName = primaryErr instanceof DOMException ? primaryErr.name : '';
      logFunctionCall('useLiveCamera', 'rearCameraFallbackAttempt', {
        primaryErrorName: primaryName,
      });

      // Automatically fall back to generic webcam on desktops/laptops when environment constraint fails
      if (primaryName === 'NotAllowedError' || primaryName === 'PermissionDeniedError') {
        if (mySeq === requestSeqRef.current) {
          setStatus('error');
          setErrorMessage(
            'Camera permission was denied. Allow camera access in your browser, or switch on the "Judge Demo Mode (Sample Upload)" toggle in the footer below.'
          );
        }
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      } catch (fallbackErr) {
        if (mySeq === requestSeqRef.current) {
          const fallbackName = fallbackErr instanceof DOMException ? fallbackErr.name : '';
          setStatus('error');
          if (fallbackName === 'NotAllowedError' || fallbackName === 'PermissionDeniedError') {
            setErrorMessage(
              'Camera permission was denied. Allow camera access or switch on the "Judge Demo Mode (Sample Upload)" toggle in the footer below.'
            );
          } else {
            setErrorMessage(
              'No live camera was found or camera access is unavailable. Turn on the "Judge Demo Mode (Sample Upload)" toggle in the footer below to upload a sample civic photo.'
            );
          }
        }
        return;
      }
    }

    // Abort cleanly if stopCamera or unmount happened while getUserMedia was resolving
    if (mySeq !== requestSeqRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;
    const primaryTrack = stream.getVideoTracks()[0];
    setCameraLabel(primaryTrack?.label || 'Live Camera');

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.srcObject = stream;
      try {
        await videoEl.play();
      } catch {
        // Autoplay is muted+playsInline; browsers occasionally resolve play on metadata load
      }
    }

    setStatus('active');
  }, []);

  // Automatically stop camera tracks whenever `enabled` becomes false or component unmounts
  useEffect(() => {
    if (!enabled) {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [enabled, stopCamera]);

  return {
    videoRef,
    status,
    errorMessage,
    cameraLabel,
    startCamera,
    stopCamera,
  };
}
