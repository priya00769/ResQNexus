import React, {useMemo, useState} from 'react';
import {AlertTriangle, ShieldAlert, ShieldCheck, Volume2, Waves} from 'lucide-react';
import {computeBearingDeg, haversineKm, kmToNauticalMiles} from '../lib/geoSat.ts';
import {useLanguage} from '../lib/i18n.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';

interface BoundaryLine {
  name: string;
  region: string;
  points: Array<[number, number]>; // [lat, lng]
}

// Approximate reference polylines for major South Asian fishing maritime boundaries
const IMBL_LINES: BoundaryLine[] = [
  {
    name: 'India – Sri Lanka IMBL (Palk Strait)',
    region: 'Southeast Coast / Tamil Nadu',
    points: [
      [10.09, 80.06],
      [9.68, 79.58],
      [9.36, 79.31],
      [9.10, 79.20],
      [8.88, 79.05],
      [8.50, 78.68],
      [7.80, 78.20],
    ],
  },
  {
    name: 'India – Bangladesh IMBL (Bay of Bengal)',
    region: 'Northeast Coast / West Bengal',
    points: [
      [21.65, 89.14],
      [21.20, 89.22],
      [20.60, 89.42],
      [19.90, 89.65],
    ],
  },
  {
    name: 'India – Pakistan IMBL (Arabian Sea)',
    region: 'Northwest Coast / Gujarat',
    points: [
      [23.62, 68.12],
      [23.38, 67.85],
      [22.90, 67.35],
      [22.25, 66.85],
    ],
  },
];

function nearestPointOnSegment(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): {lat: number; lng: number; distKm: number} {
  const dx = bLng - aLng;
  const dy = bLat - aLat;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((pLng - aLng) * dx + (pLat - aLat) * dy) / lenSq));
  const cLat = aLat + t * dy;
  const cLng = aLng + t * dx;
  return {lat: cLat, lng: cLng, distKm: haversineKm(pLat, pLng, cLat, cLng)};
}

interface TidePoint {
  hourOffset: number;
  timeLabel: string;
  heightM: number;
}

interface TideAndBoundaryPanelProps {
  currentFix: CurrentFix;
}

export const TideAndBoundaryPanel: React.FC<TideAndBoundaryPanelProps> = ({currentFix}) => {
  const {t, speak} = useLanguage();
  const [safeRadiusNm, setSafeRadiusNm] = useState(25);

  // Harmonic M2 lunar semi-diurnal tide estimate (period 12.42h, modulated by lunar synodic phase)
  const tideInfo = useMemo(() => {
    const nowMs = Date.now();
    const M2_PERIOD_MS = 12.4206 * 3600000;
    const NEW_MOON_REF = Date.UTC(2026, 0, 18, 19, 52, 0);
    const SYNODIC_MS = 29.53059 * 24 * 3600000;
    const lunarPhase = ((nowMs - NEW_MOON_REF) % SYNODIC_MS + SYNODIC_MS) % SYNODIC_MS / SYNODIC_MS;
    const springFactor = 0.72 + 0.28 * Math.cos(lunarPhase * Math.PI * 2 * 2); // higher at new/full moon
    const lngPhaseRad = (currentFix.lng / 180) * Math.PI;
    const baseHeight = 0.95;
    const amplitude = 0.68 * springFactor;

    const points: TidePoint[] = [];
    for (let h = 0; h <= 24; h += 1) {
      const ts = nowMs + h * 3600000;
      const angle = ((ts % M2_PERIOD_MS) / M2_PERIOD_MS) * Math.PI * 2 + lngPhaseRad;
      const heightM = Number((baseHeight + amplitude * Math.cos(angle)).toFixed(2));
      const d = new Date(ts);
      points.push({
        hourOffset: h,
        timeLabel: `${String(d.getHours()).padStart(2, '0')}:00`,
        heightM,
      });
    }

    const currentHeight = points[0].heightM;
    const isRising = points[1].heightM >= currentHeight;

    const events: Array<{kind: 'High' | 'Low'; time: string; heightM: number}> = [];
    for (let i = 1; i < points.length - 1; i += 1) {
      const prev = points[i - 1].heightM;
      const cur = points[i].heightM;
      const next = points[i + 1].heightM;
      if (cur >= prev && cur >= next && events.length < 4) {
        events.push({kind: 'High', time: points[i].timeLabel, heightM: cur});
      } else if (cur <= prev && cur <= next && events.length < 4) {
        events.push({kind: 'Low', time: points[i].timeLabel, heightM: cur});
      }
    }

    const tideType = springFactor > 0.88 ? 'Spring Tide (Stronger swings)' : 'Neap / Moderate Tide';
    return {points, currentHeight, isRising, events, tideType};
  }, [currentFix.lng]);

  // Nearest International Maritime Boundary Line check
  const boundaryCheck = useMemo(() => {
    let best = {
      lineName: IMBL_LINES[0].name,
      region: IMBL_LINES[0].region,
      distKm: Infinity,
      lat: IMBL_LINES[0].points[0][0],
      lng: IMBL_LINES[0].points[0][1],
    };

    for (const line of IMBL_LINES) {
      for (let i = 0; i < line.points.length - 1; i += 1) {
        const [aLat, aLng] = line.points[i];
        const [bLat, bLng] = line.points[i + 1];
        const hit = nearestPointOnSegment(currentFix.lat, currentFix.lng, aLat, aLng, bLat, bLng);
        if (hit.distKm < best.distKm) {
          best = {lineName: line.name, region: line.region, ...hit};
        }
      }
    }

    const distNm = kmToNauticalMiles(best.distKm);
    const bearingDeg = computeBearingDeg(currentFix.lat, currentFix.lng, best.lat, best.lng);
    const level: 'danger' | 'caution' | 'safe' =
      distNm < 3 ? 'danger' : distNm < 10 ? 'caution' : 'safe';
    return {...best, distNm, bearingDeg, level};
  }, [currentFix.lat, currentFix.lng]);

  const maxH = Math.max(...tideInfo.points.map((p) => p.heightM), 1.8);
  const svgPoints = tideInfo.points
    .map((p, i) => {
      const x = 16 + (i / 24) * 328;
      const y = 112 - (p.heightM / (maxH + 0.2)) * 90;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPoints = `16,112 ${svgPoints} 344,112`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Tide Times & 24h Curve */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Waves className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.tidesAndBorders} — Tides
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {tideInfo.tideType} · Currently{' '}
              <strong className="text-slate-900 dark:text-white">
                {tideInfo.currentHeight.toFixed(2)} m ({tideInfo.isRising ? 'Rising' : 'Falling'})
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              speak(
                `Tide is currently ${tideInfo.currentHeight.toFixed(1)} meters and ${
                  tideInfo.isRising ? 'rising' : 'falling'
                }. ${
                  tideInfo.events[0]
                    ? `Next ${tideInfo.events[0].kind} tide at ${tideInfo.events[0].time}.`
                    : ''
                }`
              )
            }
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            {t.speakAloud}
          </button>
        </div>

        <div className="rounded-xl bg-slate-950 p-4 border border-slate-800">
          <svg viewBox="0 0 360 132" className="w-full h-36" role="img" aria-label="24-hour estimated tide curve">
            <line x1="16" y1="112" x2="344" y2="112" stroke="#334155" strokeWidth="1" />
            <polygon points={areaPoints} fill="#0EA5E9" opacity="0.22" />
            <polyline points={svgPoints} fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="16" cy={112 - (tideInfo.currentHeight / (maxH + 0.2)) * 90} r="4.5" fill="#F59E0B" />
            <text x="16" y="126" fill="#94A3B8" fontSize="10">Now</text>
            <text x="100" y="126" fill="#94A3B8" fontSize="10">+6h</text>
            <text x="180" y="126" fill="#94A3B8" fontSize="10">+12h</text>
            <text x="260" y="126" fill="#94A3B8" fontSize="10">+18h</text>
            <text x="328" y="126" fill="#94A3B8" fontSize="10">+24h</text>
          </svg>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {tideInfo.events.map((ev, idx) => (
            <div
              key={`${ev.kind}-${idx}`}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 text-center"
            >
              <div className={`text-[11px] font-bold ${ev.kind === 'High' ? 'text-sky-600 dark:text-sky-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {ev.kind} Tide
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {ev.time}
              </div>
              <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                {ev.heightM.toFixed(2)} m
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">
          Astronomical offline estimate (works without internet). Always double-check shallow harbor bars with local port rules.
        </p>
      </div>

      {/* Maritime Boundary / IMBL Warning Guard */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            {boundaryCheck.level === 'danger' ? (
              <ShieldAlert className="h-5 w-5 text-red-600" aria-hidden="true" />
            ) : boundaryCheck.level === 'caution' ? (
              <AlertTriangle className="h-5 w-5 text-amber-500" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            )}
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Fishing Boundary Guard (IMBL)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Warns your boat before drifting near international maritime borders using offline GPS coordinates.
          </p>
        </div>

        <div
          className={`rounded-2xl border p-5 space-y-2 ${
            boundaryCheck.level === 'danger'
              ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100'
              : boundaryCheck.level === 'caution'
              ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100'
          }`}
        >
          <div className="text-xs font-bold uppercase">
            {boundaryCheck.level === 'danger'
              ? 'Danger — Very Close to Maritime Border'
              : boundaryCheck.level === 'caution'
              ? 'Caution — Approaching Border Zone'
              : 'Clear — Safe Distance From Maritime Border'}
          </div>
          <div className="font-display text-3xl font-extrabold tabular-nums">
            {boundaryCheck.distNm.toFixed(1)} nm away
          </div>
          <div className="text-xs opacity-90">
            Nearest line: <strong>{boundaryCheck.lineName}</strong> ({boundaryCheck.bearingDeg}°)
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              My Personal Warning Radius
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {safeRadiusNm} nm
            </span>
          </div>
          <input
            type="range"
            min={3}
            max={60}
            value={safeRadiusNm}
            onChange={(e) => setSafeRadiusNm(Number(e.target.value))}
            className="w-full accent-sky-600"
          />
          <p className="text-[11px] text-slate-500">
            Reference IMBL lines included for Palk Strait (India–Sri Lanka), Bay of Bengal (India–Bangladesh), and Arabian Sea (India–Pakistan). Always confirm official Coast Guard charts.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            speak(
              `Nearest maritime boundary is ${boundaryCheck.distNm.toFixed(
                1
              )} nautical miles away towards ${boundaryCheck.bearingDeg} degrees. Status is ${
                boundaryCheck.level
              }.`
            )
          }
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
        >
          <Volume2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          Hear Border Distance
        </button>
      </div>
    </div>
  );
};
