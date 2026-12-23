import React, {useMemo, useState} from 'react';
import {Download, Locate, Navigation, RefreshCw, SatelliteDish, Trash2} from 'lucide-react';
import {
  buildGpxExport,
  computeBearingDeg,
  formatCoord,
  haversineKm,
  kmToNauticalMiles,
} from '../lib/geoSat.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {
  DistressBeacon,
  GpsBreadcrumb,
  OfflineQueuedAction,
  RescuerUnit,
  SafeHaven,
} from '../types/rescue.ts';

interface OfflineGpsPanelProps {
  currentFix: CurrentFix;
  breadcrumbs: GpsBreadcrumb[];
  watching: boolean;
  gpsError: string | null;
  onStartTracking: () => void;
  onStopTracking: () => void;
  onSetManualFix: (lat: number, lng: number, speedKnots?: number, headingDeg?: number) => GpsBreadcrumb;
  onClearTrack: () => void;
  activeBeacon: DistressBeacon | null;
  onAppendBreadcrumbToBeacon: (beaconId: string, crumb: GpsBreadcrumb) => Promise<void>;
  rescuers: RescuerUnit[];
  safeHavens: SafeHaven[];
  offlineQueue: OfflineQueuedAction[];
  isOnline: boolean;
  isSyncing: boolean;
  onSyncNow: () => Promise<void>;
}

export const OfflineGpsPanel: React.FC<OfflineGpsPanelProps> = ({
  currentFix,
  breadcrumbs,
  watching,
  gpsError,
  onStartTracking,
  onStopTracking,
  onSetManualFix,
  onClearTrack,
  activeBeacon,
  onAppendBreadcrumbToBeacon,
  rescuers,
  safeHavens,
  offlineQueue,
  isOnline,
  isSyncing,
  onSyncNow,
}) => {
  const [manualLat, setManualLat] = useState(currentFix.lat.toFixed(6));
  const [manualLng, setManualLng] = useState(currentFix.lng.toFixed(6));

  const nearestRescuer = useMemo(() => {
    if (rescuers.length === 0) return null;
    let best: {unit: RescuerUnit; km: number; nm: number; bearing: number} | null = null;
    for (const unit of rescuers) {
      const km = haversineKm(currentFix.lat, currentFix.lng, unit.lat, unit.lng);
      if (!best || km < best.km) {
        best = {
          unit,
          km,
          nm: kmToNauticalMiles(km),
          bearing: computeBearingDeg(currentFix.lat, currentFix.lng, unit.lat, unit.lng),
        };
      }
    }
    return best;
  }, [currentFix.lat, currentFix.lng, rescuers]);

  const nearestHaven = useMemo(() => {
    if (safeHavens.length === 0) return null;
    let best: {haven: SafeHaven; km: number; nm: number; bearing: number} | null = null;
    for (const haven of safeHavens) {
      const km = haversineKm(currentFix.lat, currentFix.lng, haven.lat, haven.lng);
      if (!best || km < best.km) {
        best = {
          haven,
          km,
          nm: kmToNauticalMiles(km),
          bearing: computeBearingDeg(currentFix.lat, currentFix.lng, haven.lat, haven.lng),
        };
      }
    }
    return best;
  }, [currentFix.lat, currentFix.lng, safeHavens]);

  const handleManualLock = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return;
    }
    const crumb = onSetManualFix(lat, lng, 2.1, 325);
    if (activeBeacon) {
      await onAppendBreadcrumbToBeacon(activeBeacon.id, crumb);
    }
  };

  const handleSimulateDrift = async () => {
    const nextLat = Number((currentFix.lat + 0.0085).toFixed(6));
    const nextLng = Number((currentFix.lng - 0.0052).toFixed(6));
    setManualLat(String(nextLat));
    setManualLng(String(nextLng));
    const crumb = onSetManualFix(nextLat, nextLng, 2.4, 328);
    if (activeBeacon) {
      await onAppendBreadcrumbToBeacon(activeBeacon.id, crumb);
    }
  };

  const handleDownloadGpx = () => {
    const data = breadcrumbs.length > 0 ? breadcrumbs : [
      {
        id: 'current',
        lat: currentFix.lat,
        lng: currentFix.lng,
        accuracyMeters: currentFix.accuracyMeters,
        timestamp: currentFix.updatedAt,
        source: currentFix.source,
      },
    ];
    const gpx = buildGpxExport(activeBeacon?.callsign || 'ResQnexus-Track', data);
    const blob = new Blob([gpx], {type: 'application/gpx+xml'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resqnexus-gps-${new Date().toISOString().slice(0, 10)}.gpx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Live Fix Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">WGS-84 Latitude</div>
          <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCoord(currentFix.lat, 'lat')}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Accuracy ±{currentFix.accuracyMeters} m
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">WGS-84 Longitude</div>
          <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCoord(currentFix.lng, 'lng')}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Source: {currentFix.source.replace('_', ' ')}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Nearest Rescue Unit</div>
          <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {nearestRescuer ? `${nearestRescuer.nm.toFixed(1)} nm` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {nearestRescuer
              ? `${nearestRescuer.unit.callsign} · Bearing ${nearestRescuer.bearing}°`
              : 'No units loaded'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Offline Sync Queue</div>
          <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {offlineQueue.length} queued
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {breadcrumbs.length} local GPS track points
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* GPS Watch & Coordinate Lock */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Offline GPS & Drift Tracker
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Device GPS chip receives L1/L5 satellite signals directly without cellular data or Wi-Fi. Breadcrumbs persist in local storage and auto-sync when connectivity returns.
            </p>
          </div>

          {gpsError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              {gpsError}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            {watching ? (
              <button
                type="button"
                onClick={onStopTracking}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer whitespace-nowrap"
              >
                <Locate className="h-4 w-4" />
                Stop GPS Watch
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartTracking}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Locate className="h-4 w-4" />
                Start Device GPS Watch
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleSimulateDrift()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Navigation className="h-4 w-4" />
              Log Vessel Drift Step
            </button>
          </div>

          <form onSubmit={handleManualLock} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Manual Coordinate Entry (External GPS / Chartplotter)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="gps-lat" className="block text-xs text-slate-500 dark:text-slate-400">
                  Latitude
                </label>
                <input
                  id="gps-lat"
                  type="text"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="gps-lng" className="block text-xs text-slate-500 dark:text-slate-400">
                  Longitude
                </label>
                <input
                  id="gps-lng"
                  type="text"
                  value={manualLng}
                  onChange={(e) => setManualLng(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              Lock & Append Coordinate Fix
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadGpx}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export GPX Track
            </button>

            <button
              type="button"
              disabled={!isOnline || offlineQueue.length === 0 || isSyncing}
              onClick={() => void onSyncNow()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Syncing...' : `Flush Queue (${offlineQueue.length})`}
            </button>

            <button
              type="button"
              onClick={onClearTrack}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Log
            </button>
          </div>

          {nearestHaven && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Nearest Safe Haven / Shelter
                </span>
                <span className="font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                  {nearestHaven.nm.toFixed(1)} nm ({nearestHaven.km.toFixed(1)} km) · {nearestHaven.bearing}°
                </span>
              </div>
              <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {nearestHaven.haven.name}
              </p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                <span className="capitalize">{nearestHaven.haven.kind.replace('_', ' ')}</span> · Cap{' '}
                {nearestHaven.haven.capacity}
                {nearestHaven.haven.vhfChannel ? ` · ${nearestHaven.haven.vhfChannel}` : ''}
              </p>
            </div>
          )}
        </div>

        {/* Breadcrumb Log & Offline Queue Inspector */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Offline GPS Breadcrumb Trail
              </h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {breadcrumbs.length} recorded
              </span>
            </div>

            {breadcrumbs.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                No local GPS fixes logged yet. Start Device GPS Watch or click Log Vessel Drift Step to record offline coordinates.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto max-h-[280px]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Time (UTC)</th>
                      <th className="py-2 pr-3 font-medium">Latitude</th>
                      <th className="py-2 pr-3 font-medium">Longitude</th>
                      <th className="py-2 pr-3 font-medium text-right">Acc</th>
                      <th className="py-2 font-medium text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {[...breadcrumbs].reverse().slice(0, 20).map((pt) => (
                      <tr key={pt.id} className="text-slate-700 dark:text-slate-300">
                        <td className="py-2 pr-3">{pt.timestamp.slice(11, 19)}</td>
                        <td className="py-2 pr-3">{pt.lat.toFixed(5)}°</td>
                        <td className="py-2 pr-3">{pt.lng.toFixed(5)}°</td>
                        <td className="py-2 pr-3 text-right">±{pt.accuracyMeters}m</td>
                        <td className="py-2 text-right">{pt.source.replace('_', ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <SatelliteDish className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Pending Store-and-Forward Packets ({offlineQueue.length})
              </h3>
            </div>
            {offlineQueue.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                All distress signals, GPS breadcrumbs, and messages are synchronized with the rescue server. Toggle "Simulate Network Blackout" in the toolbar to test offline queuing.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {offlineQueue.map((item) => (
                  <li key={item.queueId} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {item.kind.toUpperCase()} · {item.queueId}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      Queued {item.queuedAt.slice(11, 19)} UTC
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
