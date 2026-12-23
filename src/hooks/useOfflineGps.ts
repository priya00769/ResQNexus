import {useCallback, useEffect, useRef, useState} from 'react';
import {loadBreadcrumbsIdb, saveBreadcrumbsIdb} from '../lib/indexedDb.ts';
import {loadLocalGpsLog, saveLocalGpsLog} from '../lib/offlineStorage.ts';
import type {GpsBreadcrumb} from '../types/rescue.ts';

export interface CurrentFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKnots?: number;
  headingDeg?: number;
  source: 'gps_live' | 'gps_cached' | 'manual_fix';
  updatedAt: string;
}

const DEFAULT_COASTAL_FIX: CurrentFix = {
  lat: 16.9604,
  lng: 82.2381,
  accuracyMeters: 24,
  speedKnots: 0,
  headingDeg: 0,
  source: 'gps_cached',
  updatedAt: new Date().toISOString(),
};

export function useOfflineGps(batterySaver = false) {
  const [breadcrumbs, setBreadcrumbs] = useState<GpsBreadcrumb[]>(() => loadLocalGpsLog());
  const [currentFix, setCurrentFix] = useState<CurrentFix>(() => {
    const existing = loadLocalGpsLog();
    if (existing.length > 0) {
      const last = existing[existing.length - 1];
      return {
        lat: last.lat,
        lng: last.lng,
        accuracyMeters: last.accuracyMeters,
        speedKnots: last.speedKnots,
        headingDeg: last.headingDeg,
        source: 'gps_cached',
        updatedAt: last.timestamp,
      };
    }
    return DEFAULT_COASTAL_FIX;
  });
  const [watching, setWatching] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastRecordedMsRef = useRef<number>(0);
  const batterySaverRef = useRef<boolean>(batterySaver);
  batterySaverRef.current = batterySaver;

  useEffect(() => {
    void loadBreadcrumbsIdb().then((stored) => {
      if (stored && stored.length > breadcrumbs.length) {
        setBreadcrumbs(stored);
        saveLocalGpsLog(stored);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled) return;
        const speedKnots =
          typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed)
            ? Number((pos.coords.speed * 1.94384).toFixed(1))
            : undefined;
        const headingDeg =
          typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)
            ? Math.round(pos.coords.heading)
            : undefined;
        setCurrentFix({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 12),
          speedKnots,
          headingDeg,
          source: 'gps_live',
          updatedAt: new Date(pos.timestamp).toISOString(),
        });
      },
      () => {
        // Silent fallback when auto-probe is unavailable or awaiting explicit permission
      },
      {enableHighAccuracy: true, maximumAge: 15000, timeout: 9000}
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const recordFix = useCallback((fix: CurrentFix) => {
    setCurrentFix(fix);
    const entry: GpsBreadcrumb = {
      id: `gps-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      lat: fix.lat,
      lng: fix.lng,
      accuracyMeters: fix.accuracyMeters,
      speedKnots: fix.speedKnots,
      headingDeg: fix.headingDeg,
      timestamp: fix.updatedAt,
      source: fix.source,
    };
    setBreadcrumbs((prev) => {
      const next = [...prev, entry].slice(-500);
      saveLocalGpsLog(next);
      void saveBreadcrumbsIdb(next);
      return next;
    });
    return entry;
  }, []);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setWatching(false);
  }, []);

  const startTracking = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Browser Geolocation unavailable; use Manual Coordinate Lock below.');
      return;
    }
    setGpsError(null);
    setWatching(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nowMs = Date.now();
        if (batterySaverRef.current && nowMs - lastRecordedMsRef.current < 30000) {
          return;
        }
        lastRecordedMsRef.current = nowMs;

        const speedKnots =
          typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed)
            ? Number((pos.coords.speed * 1.94384).toFixed(1))
            : undefined;
        const headingDeg =
          typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)
            ? Math.round(pos.coords.heading)
            : undefined;

        recordFix({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 10),
          speedKnots,
          headingDeg,
          source: 'gps_live',
          updatedAt: new Date(pos.timestamp).toISOString(),
        });
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Location permission denied. Enable GPS permission or enter coordinates manually.'
            : 'Weak satellite fix. Cached coordinates remain active offline.'
        );
        setWatching(false);
      },
      {
        enableHighAccuracy: !batterySaverRef.current,
        maximumAge: batterySaverRef.current ? 30000 : 5000,
        timeout: 12000,
      }
    );
  }, [recordFix]);

  const setManualFix = useCallback(
    (lat: number, lng: number, speedKnots?: number, headingDeg?: number) => {
      setGpsError(null);
      return recordFix({
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        accuracyMeters: 8,
        speedKnots,
        headingDeg,
        source: 'manual_fix',
        updatedAt: new Date().toISOString(),
      });
    },
    [recordFix]
  );

  const clearTrack = useCallback(() => {
    setBreadcrumbs([]);
    saveLocalGpsLog([]);
    void saveBreadcrumbsIdb([]);
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  return {
    currentFix,
    breadcrumbs,
    watching,
    gpsError,
    startTracking,
    stopTracking,
    setManualFix,
    clearTrack,
  };
}
