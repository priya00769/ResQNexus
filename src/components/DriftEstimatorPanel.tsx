import React, {useMemo, useState} from 'react';
import {Check, Copy, Navigation, Volume2, Wind} from 'lucide-react';
import {formatCoord} from '../lib/geoSat.ts';
import {useLanguage} from '../lib/i18n.ts';
import {loadCachedWeather} from '../lib/offlineStorage.ts';
import type {ComplaintRecord, DistressBeacon} from '../types/rescue.ts';

interface DriftTarget {
  id: string;
  label: string;
  lat: number;
  lng: number;
  createdAt: string;
}

interface DriftEstimatorPanelProps {
  beacons: DistressBeacon[];
  complaints: ComplaintRecord[];
  fallbackFix: {lat: number; lng: number};
}

export const DriftEstimatorPanel: React.FC<DriftEstimatorPanelProps> = ({
  beacons,
  complaints,
  fallbackFix,
}) => {
  const {t, speak} = useLanguage();
  const cachedWeather = useMemo(() => loadCachedWeather(), []);

  const targets = useMemo<DriftTarget[]>(() => {
    const items: DriftTarget[] = [];
    for (const b of beacons) {
      items.push({
        id: `b-${b.id}`,
        label: `SOS · ${b.callsign} (${b.reporterName})`,
        lat: b.lat,
        lng: b.lng,
        createdAt: b.createdAt,
      });
    }
    for (const c of complaints) {
      items.push({
        id: `c-${c.id}`,
        label: `Report · ${c.title}`,
        lat: c.lat,
        lng: c.lng,
        createdAt: c.createdAt,
      });
    }
    if (items.length === 0) {
      items.push({
        id: 'current-fix',
        label: 'Current GPS Reference Point',
        lat: fallbackFix.lat,
        lng: fallbackFix.lng,
        createdAt: new Date().toISOString(),
      });
    }
    return items;
  }, [beacons, complaints, fallbackFix.lat, fallbackFix.lng]);

  const [selectedTargetId, setSelectedTargetId] = useState(targets[0].id);
  const [windKnots, setWindKnots] = useState<number>(
    cachedWeather ? Math.round(cachedWeather.current.windSpeedKmh * 0.539957) : 14
  );
  // Wind FROM direction (meteorological)
  const [windFromDeg, setWindFromDeg] = useState<number>(
    cachedWeather ? Math.round(cachedWeather.current.windDirectionDeg) : 135
  );
  const [elapsedHours, setElapsedHours] = useState<number>(2);
  const [leewayPct, setLeewayPct] = useState<number>(3);
  const [copied, setCopied] = useState(false);

  const activeTarget = useMemo(
    () => targets.find((x) => x.id === selectedTargetId) ?? targets[0],
    [selectedTargetId, targets]
  );

  // Boat drifts downwind = (windFromDeg + 180) % 360
  const driftCalc = useMemo(() => {
    const driftDirDeg = (windFromDeg + 180) % 360;
    const driftSpeedKt = windKnots * (leewayPct / 100);
    const driftNm = driftSpeedKt * elapsedHours;
    const rad = (driftDirDeg * Math.PI) / 180;
    const dLat = (driftNm * Math.cos(rad)) / 60;
    const cosLat = Math.max(0.2, Math.cos((activeTarget.lat * Math.PI) / 180));
    const dLng = (driftNm * Math.sin(rad)) / (60 * cosLat);

    const predLat = activeTarget.lat + dLat;
    const predLng = activeTarget.lng + dLng;
    const searchRadiusNm = Math.max(0.5, driftNm * 0.35 + 0.4);

    return {driftDirDeg, driftSpeedKt, driftNm, predLat, predLng, searchRadiusNm};
  }, [activeTarget.lat, activeTarget.lng, elapsedHours, leewayPct, windFromDeg, windKnots]);

  const handleCopyCoords = async () => {
    const text = `ResQnexus Predicted Drift Search Center: ${driftCalc.predLat.toFixed(5)}, ${driftCalc.predLng.toFixed(5)} (drift ${driftCalc.driftNm.toFixed(1)} nm @ ${driftCalc.driftDirDeg}°, search box ±${driftCalc.searchRadiusNm.toFixed(1)} nm)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Vector visualization endpoint on 220x220 radar SVG
  const vecLen = Math.min(72, Math.max(18, driftCalc.driftNm * 18));
  const vecRad = ((driftCalc.driftDirDeg - 90) * Math.PI) / 180;
  const endX = 110 + Math.cos(vecRad) * vecLen;
  const endY = 110 + Math.sin(vecRad) * vecLen;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Wind className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t.driftEstimator} (Search Zone Prediction)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Estimates where an adrift boat has moved since its last GPS ping using wind leeway. Works offline with cached weather or manual wind.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            speak(
              `Predicted boat drift is ${driftCalc.driftNm.toFixed(1)} nautical miles toward ${
                driftCalc.driftDirDeg
              } degrees. Search radius ${driftCalc.searchRadiusNm.toFixed(1)} nautical miles.`
            )
          }
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          {t.speakAloud}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Controls */}
        <div className="lg:col-span-7 space-y-4">
          <div>
            <label htmlFor="drift-target" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Select Distress Boat / Point
            </label>
            <select
              id="drift-target"
              value={activeTarget.id}
              onChange={(e) => setSelectedTargetId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {targets.map((tgt) => (
                <option key={tgt.id} value={tgt.id}>
                  {tgt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Wind Speed</span>
                <span className="font-mono font-bold tabular-nums">{windKnots} kt</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                value={windKnots}
                onChange={(e) => setWindKnots(Number(e.target.value))}
                className="mt-1 w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Wind From</span>
                <span className="font-mono font-bold tabular-nums">{windFromDeg}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={windFromDeg}
                onChange={(e) => setWindFromDeg(Number(e.target.value))}
                className="mt-1 w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Hours Since Last Ping</span>
                <span className="font-mono font-bold tabular-nums">{elapsedHours} h</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={24}
                step={0.5}
                value={elapsedHours}
                onChange={(e) => setElapsedHours(Number(e.target.value))}
                className="mt-1 w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Boat Leeway Factor</span>
                <span className="font-mono font-bold tabular-nums">{leewayPct}%</span>
              </div>
              <input
                type="range"
                min={1.5}
                max={5}
                step={0.5}
                value={leewayPct}
                onChange={(e) => setLeewayPct(Number(e.target.value))}
                className="mt-1 w-full accent-sky-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 dark:bg-slate-950 dark:border-slate-800">
              <div className="text-slate-500">Drift Distance</div>
              <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {driftCalc.driftNm.toFixed(2)} nm
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 dark:bg-slate-950 dark:border-slate-800">
              <div className="text-slate-500">Drift Bearing</div>
              <div className="font-mono text-lg font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                {driftCalc.driftDirDeg}°
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 dark:bg-slate-950 dark:border-slate-800">
              <div className="text-slate-500">Search Radius</div>
              <div className="font-mono text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                ±{driftCalc.searchRadiusNm.toFixed(1)} nm
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs dark:border-sky-900/60 dark:bg-sky-950/40">
            <div className="font-mono font-bold text-sky-950 dark:text-sky-200 tabular-nums">
              Predicted: {formatCoord(driftCalc.predLat, 'lat')} · {formatCoord(driftCalc.predLng, 'lng')}
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCoords()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied!' : 'Copy Search Coords'}
            </button>
          </div>
        </div>

        {/* SVG Tactical Drift Vector Diagram */}
        <div className="lg:col-span-5 flex flex-col items-center gap-2 rounded-2xl bg-slate-950 p-5 border border-slate-800 text-white">
          <svg viewBox="0 0 220 220" className="w-52 h-52" role="img" aria-label="Drift vector diagram showing last known position and predicted search zone">
            <circle cx="110" cy="110" r="95" fill="#0B1221" stroke="#1E293B" strokeWidth="1.5" />
            <circle cx="110" cy="110" r="56" fill="none" stroke="#1E293B" strokeDasharray="3 5" />
            <text x="110" y="28" textAnchor="middle" fill="#94A3B8" fontSize="11">N</text>
            <text x="196" y="114" textAnchor="middle" fill="#94A3B8" fontSize="10">E</text>
            <text x="110" y="200" textAnchor="middle" fill="#94A3B8" fontSize="10">S</text>
            <text x="24" y="114" textAnchor="middle" fill="#94A3B8" fontSize="10">W</text>
            {/* Predicted uncertainty circle */}
            <circle cx={endX} cy={endY} r={Math.min(34, Math.max(16, driftCalc.searchRadiusNm * 11))} fill="#F59E0B" opacity="0.22" stroke="#F59E0B" strokeDasharray="4 3" strokeWidth="1.5" />
            {/* Drift line */}
            <line x1="110" y1="110" x2={endX} y2={endY} stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="5 3" />
            {/* Last known GPS dot */}
            <circle cx="110" cy="110" r="6" fill="#EF4444" />
            {/* Predicted dot */}
            <circle cx={endX} cy={endY} r="5" fill="#38BDF8" />
          </svg>
          <div className="flex items-center gap-4 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1"><Navigation className="h-3 w-3 text-red-400" /> Last Ping</span>
            <span className="inline-flex items-center gap-1"><Wind className="h-3 w-3 text-sky-400" /> Predicted Zone</span>
          </div>
        </div>
      </div>
    </div>
  );
};
