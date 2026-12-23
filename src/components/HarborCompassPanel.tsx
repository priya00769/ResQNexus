import React, {useEffect, useMemo, useState} from 'react';
import {Compass, MapPin, Navigation, Save, Volume2} from 'lucide-react';
import {computeBearingDeg, formatCoord, haversineKm, kmToNauticalMiles} from '../lib/geoSat.ts';
import {useLanguage} from '../lib/i18n.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {SafeHaven} from '../types/rescue.ts';

const HOME_HARBOR_KEY = 'resqnexus.homeHarbor.v1';

interface SavedHarbor {
  name: string;
  lat: number;
  lng: number;
}

const COASTAL_HARBORS: SavedHarbor[] = [
  {name: 'Kakinada Fishing Harbor', lat: 16.9565, lng: 82.2564},
  {name: 'Visakhapatnam Fishing Harbor', lat: 17.6948, lng: 83.2974},
  {name: 'Machilipatnam Harbor', lat: 16.1436, lng: 81.1897},
  {name: 'Chennai Kasimedu Harbor', lat: 13.1286, lng: 80.2998},
  {name: 'Nagapattinam Port', lat: 10.7611, lng: 79.8495},
  {name: 'Kochi Fishing Harbor', lat: 9.9388, lng: 76.2654},
];

function readSavedHarbor(): SavedHarbor | null {
  try {
    const raw = localStorage.getItem(HOME_HARBOR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedHarbor>;
    if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number' && parsed.name) {
      return {name: parsed.name, lat: parsed.lat, lng: parsed.lng};
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

interface HarborCompassPanelProps {
  currentFix: CurrentFix;
  safeHavens: SafeHaven[];
}

export const HarborCompassPanel: React.FC<HarborCompassPanelProps> = ({
  currentFix,
  safeHavens,
}) => {
  const {t, speak} = useLanguage();
  const [savedHome, setSavedHome] = useState<SavedHarbor | null>(() => readSavedHarbor());
  const [targetName, setTargetName] = useState<string>(savedHome?.name || COASTAL_HARBORS[0].name);
  const [targetLat, setTargetLat] = useState<number>(savedHome?.lat ?? COASTAL_HARBORS[0].lat);
  const [targetLng, setTargetLng] = useState<number>(savedHome?.lng ?? COASTAL_HARBORS[0].lng);

  const [boatHeading, setBoatHeading] = useState<number>(currentFix.headingDeg ?? 0);
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorError, setSensorError] = useState<string | null>(null);
  const [boatSpeedKt, setBoatSpeedKt] = useState<number>(Math.max(4, currentFix.speedKnots ?? 7));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const harborOptions = useMemo<SavedHarbor[]>(() => {
    const list: SavedHarbor[] = [];
    if (savedHome) list.push(savedHome);
    for (const h of safeHavens) {
      list.push({name: h.name, lat: h.lat, lng: h.lng});
    }
    for (const preset of COASTAL_HARBORS) {
      if (!list.some((x) => x.name === preset.name)) list.push(preset);
    }
    return list;
  }, [safeHavens, savedHome]);

  const distanceNm = useMemo(
    () => kmToNauticalMiles(haversineKm(currentFix.lat, currentFix.lng, targetLat, targetLng)),
    [currentFix.lat, currentFix.lng, targetLat, targetLng]
  );

  const bearingDeg = useMemo(
    () => computeBearingDeg(currentFix.lat, currentFix.lng, targetLat, targetLng),
    [currentFix.lat, currentFix.lng, targetLat, targetLng]
  );

  const relativeArrowDeg = useMemo(
    () => (bearingDeg - boatHeading + 360) % 360,
    [bearingDeg, boatHeading]
  );

  const etaHours = boatSpeedKt > 0.2 ? distanceNm / boatSpeedKt : 0;
  const etaLabel = useMemo(() => {
    if (distanceNm < 0.08) return 'At Harbor';
    if (etaHours < 1) return `${Math.max(1, Math.round(etaHours * 60))} min`;
    const hrs = Math.floor(etaHours);
    const mins = Math.round((etaHours - hrs) * 60);
    return `${hrs}h ${mins}m`;
  }, [distanceNm, etaHours]);

  useEffect(() => {
    if (!sensorActive) return;
    const handler = (event: DeviceOrientationEvent) => {
      const webkitEvent = event as DeviceOrientationEvent & {webkitCompassHeading?: number};
      if (typeof webkitEvent.webkitCompassHeading === 'number') {
        setBoatHeading(Math.round(webkitEvent.webkitCompassHeading));
      } else if (typeof event.alpha === 'number') {
        setBoatHeading(Math.round((360 - event.alpha) % 360));
      }
    };
    window.addEventListener('deviceorientation', handler, true);
    return () => window.removeEventListener('deviceorientation', handler, true);
  }, [sensorActive]);

  const handleEnableCompass = async () => {
    setSensorError(null);
    const doe = DeviceOrientationEvent as unknown as {requestPermission?: () => Promise<string>};
    if (typeof doe !== 'undefined' && typeof doe.requestPermission === 'function') {
      try {
        const res = await doe.requestPermission();
        if (res === 'granted') {
          setSensorActive(true);
        } else {
          setSensorError('Compass permission denied. Use the Boat Heading slider below.');
        }
      } catch {
        setSensorError('Device compass unavailable. Use the Boat Heading slider below.');
      }
    } else if ('DeviceOrientationEvent' in window) {
      setSensorActive(true);
    } else {
      setSensorError('Compass sensor not found on this device. Adjust Boat Heading manually.');
    }
  };

  const handleSaveCurrentAsHome = () => {
    const custom: SavedHarbor = {
      name: targetName.trim() || 'My Home Harbor',
      lat: currentFix.lat,
      lng: currentFix.lng,
    };
    try {
      localStorage.setItem(HOME_HARBOR_KEY, JSON.stringify(custom));
    } catch {
      // Ignore storage errors
    }
    setSavedHome(custom);
    setTargetLat(custom.lat);
    setTargetLng(custom.lng);
    setSavedMsg(`Saved current GPS fix as "${custom.name}" offline.`);
    window.setTimeout(() => setSavedMsg(null), 4000);
  };

  const handleSpeakDirections = () => {
    const turn =
      relativeArrowDeg <= 20 || relativeArrowDeg >= 340
        ? 'straight ahead'
        : relativeArrowDeg <= 180
        ? `${Math.round(relativeArrowDeg)} degrees to your right`
        : `${Math.round(360 - relativeArrowDeg)} degrees to your left`;
    speak(
      `Nearest harbor ${targetName} is ${distanceNm.toFixed(1)} nautical miles away. Heading ${bearingDeg} degrees, ${turn}. Estimated time ${etaLabel}.`
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Big High-Contrast Offline Compass Dial */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white dark:border-slate-800 flex flex-col items-center gap-5">
        <div className="w-full flex items-center justify-between gap-2 text-xs">
          <span className="font-mono text-sky-400">
            {t.harborCompass} · Offline GPS
          </span>
          <button
            type="button"
            onClick={handleSpeakDirections}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            {t.speakAloud}
          </button>
        </div>

        <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
          <svg viewBox="0 0 260 260" className="w-full h-full" role="img" aria-label={`Compass arrow pointing ${Math.round(relativeArrowDeg)} degrees relative to boat`}>
            <circle cx="130" cy="130" r="118" fill="#0B1221" stroke="#334155" strokeWidth="3" />
            <circle cx="130" cy="130" r="92" fill="none" stroke="#1E293B" strokeWidth="1.5" strokeDasharray="4 6" />
            <circle cx="130" cy="130" r="56" fill="none" stroke="#1E293B" strokeWidth="1" />

            {/* Cardinal marks rotated opposite to boat heading */}
            <g transform={`rotate(${-boatHeading} 130 130)`}>
              <text x="130" y="34" textAnchor="middle" fill="#EF4444" fontSize="14" fontWeight="700">N</text>
              <text x="226" y="135" textAnchor="middle" fill="#94A3B8" fontSize="13" fontWeight="600">E</text>
              <text x="130" y="236" textAnchor="middle" fill="#94A3B8" fontSize="13" fontWeight="600">S</text>
              <text x="34" y="135" textAnchor="middle" fill="#94A3B8" fontSize="13" fontWeight="600">W</text>
            </g>

            {/* Giant Harbor Return Arrow */}
            <g transform={`rotate(${relativeArrowDeg} 130 130)`}>
              <polygon points="130,28 152,138 130,118 108,138" fill="#38BDF8" />
              <polygon points="130,232 142,146 130,158 118,146" fill="#475569" />
            </g>

            <circle cx="130" cy="130" r="12" fill="#0B1221" stroke="#38BDF8" strokeWidth="3" />
          </svg>
        </div>

        <div className="w-full grid grid-cols-3 gap-3 text-center border-t border-slate-800 pt-4">
          <div>
            <div className="text-[11px] text-slate-400">Distance</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-white tabular-nums">
              {distanceNm.toFixed(1)} nm
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">True Bearing</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-sky-400 tabular-nums">
              {bearingDeg}°
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Est. Time</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums">
              {etaLabel}
            </div>
          </div>
        </div>
      </div>

      {/* Harbor Picker & Heading Calibration */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Return to Harbor Guidance
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Works with zero internet or map tiles. Follow the blue arrow straight back to harbor.
          </p>
        </div>

        <div className="space-y-3">
          <label htmlFor="harbor-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Choose Target Harbor
          </label>
          <select
            id="harbor-select"
            value={targetName}
            onChange={(e) => {
              const found = harborOptions.find((h) => h.name === e.target.value);
              if (found) {
                setTargetName(found.name);
                setTargetLat(found.lat);
                setTargetLng(found.lng);
              }
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {harborOptions.map((h) => (
              <option key={h.name} value={h.name}>
                {h.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-sans text-slate-500">Your Boat GPS</div>
              <div>{formatCoord(currentFix.lat, 'lat')}</div>
              <div>{formatCoord(currentFix.lng, 'lng')}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-sans text-slate-500">Target Harbor</div>
              <div>{formatCoord(targetLat, 'lat')}</div>
              <div>{formatCoord(targetLng, 'lng')}</div>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Boat Heading ({boatHeading}°)
            </span>
            <span className="text-slate-500">
              {sensorActive ? 'Live phone compass on' : 'Adjust manually if needed'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={359}
            value={boatHeading}
            onChange={(e) => setBoatHeading(Number(e.target.value))}
            className="w-full accent-sky-600"
          />
          <button
            type="button"
            onClick={() => void handleEnableCompass()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Navigation className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            {sensorActive ? 'Compass Sensor Active' : 'Use Phone Live Compass'}
          </button>
          {sensorError && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{sensorError}</p>
          )}
        </div>

        <div>
          <label htmlFor="boat-speed-kt" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Estimated Return Speed (knots)
          </label>
          <input
            id="boat-speed-kt"
            type="number"
            min={1}
            max={45}
            value={boatSpeedKt}
            onChange={(e) => setBoatSpeedKt(Math.max(1, Number(e.target.value)))}
            className="mt-1.5 w-28 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        {savedMsg && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            {savedMsg}
          </div>
        )}

        <button
          type="button"
          onClick={handleSaveCurrentAsHome}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          Save Current Spot as My Home Harbor
        </button>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tip: Press this once while docked at your harbor before leaving to sea.</span>
        </div>
      </div>
    </div>
  );
};
