import React, {useMemo, useState} from 'react';
import {
  Anchor,
  CheckSquare,
  Download,
  PhoneCall,
  ShieldAlert,
  Square,
  Waves,
  Wind,
} from 'lucide-react';
import type {LiveWeatherPayload} from '../types/rescue.ts';
import {loadSurvivalChecks, saveSurvivalChecks} from '../lib/offlineStorage.ts';

interface MarineSafetyPanelProps {
  weather: LiveWeatherPayload | null;
  isOnline: boolean;
  isShowingCached: boolean;
  onSaveOfflineNow: () => void;
}

const PRE_SAIL_CHECKLIST = [
  'Lifejackets checked for every crew member on board',
  'Phone fully charged + waterproof pouch & power bank',
  'Weather & wave forecast saved offline before leaving harbor',
  'Family or harbor master informed of fishing zone & return time',
  'VHF radio (Ch. 16), whistle, torch, and drinking water packed',
  'Fuel, engine oil, and spare rope / sea anchor checked',
];

export const MarineSafetyPanel: React.FC<MarineSafetyPanelProps> = ({
  weather,
  isOnline,
  isShowingCached,
  onSaveOfflineNow,
}) => {
  const [checks, setChecks] = useState<Record<string, boolean>>(() => loadSurvivalChecks());
  const [savedToast, setSavedToast] = useState(false);

  const toggleCheck = (idx: number) => {
    const key = `presail-${idx}`;
    setChecks((prev) => {
      const next = {...prev, [key]: !prev[key]};
      saveSurvivalChecks(next);
      return next;
    });
  };

  const seaVerdict = useMemo(() => {
    if (!weather) {
      return {
        level: 'unknown' as const,
        title: 'Waiting for Sea Forecast',
        summary: 'Connect to internet once at harbor to download wind, waves, and storm checks before sailing.',
        cardClass: 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200',
        badgeClass: 'text-slate-600 dark:text-slate-400',
      };
    }

    const windKt = Math.round(weather.current.windSpeedKmh / 1.852);
    const gustKt = Math.round(weather.current.windGustsKmh / 1.852);
    const waveM = weather.marine?.waveHeightM ?? 0;
    const swellM = weather.marine?.swellHeightM ?? 0;
    const visKm = weather.current.visibilityM / 1000;
    const cape = weather.current.capeJkg ?? 0;
    const pressure = weather.current.pressureHpa;

    const dangerous =
      weather.cycloneRisk.level === 'severe_cyclone' ||
      weather.cycloneRisk.level === 'tropical_storm' ||
      gustKt >= 28 ||
      waveM >= 2.5 ||
      pressure < 1000;

    const caution =
      !dangerous &&
      (gustKt >= 18 || windKt >= 14 || waveM >= 1.4 || swellM >= 1.2 || visKm < 4 || cape >= 900);

    if (dangerous) {
      return {
        level: 'danger' as const,
        title: 'Stay Ashore — Dangerous Sea Conditions',
        summary: `High winds (${gustKt} kt gusts), rough waves (${waveM.toFixed(1)} m), or storm pressure (${Math.round(pressure)} hPa). Do not launch small fishing boats.`,
        cardClass: 'border-red-300 bg-red-50 text-red-950 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-100',
        badgeClass: 'text-red-700 dark:text-red-300',
      };
    }

    if (caution) {
      return {
        level: 'caution' as const,
        title: 'Caution — Rough Chop / Weather Change',
        summary: `Moderate sea (${windKt} kt wind, ${waveM.toFixed(1)} m waves, ${visKm.toFixed(1)} km visibility). Stay closer to shore, wear lifejackets, and watch storm radar.`,
        cardClass: 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100',
        badgeClass: 'text-amber-800 dark:text-amber-300',
      };
    }

    return {
      level: 'safe' as const,
      title: 'Favorable Sea Conditions for Fishing',
      summary: `Calm-to-light winds (${windKt} kt), manageable waves (${waveM > 0 ? `${waveM.toFixed(1)} m` : 'inland / calm'}), and good visibility (${visKm.toFixed(1)} km). Save forecast offline before departing.`,
      cardClass: 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-100',
      badgeClass: 'text-emerald-800 dark:text-emerald-300',
    };
  }, [weather]);

  const windKt = weather ? Math.round(weather.current.windSpeedKmh / 1.852) : null;
  const gustKt = weather ? Math.round(weather.current.windGustsKmh / 1.852) : null;
  const visNm = weather ? (weather.current.visibilityM / 1852).toFixed(1) : null;

  return (
    <div className="space-y-4">
      {/* Main Sea Go/No-Go Verdict Card */}
      <div className={`rounded-xl border p-5 space-y-4 ${seaVerdict.cardClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className={`text-xs font-bold flex items-center gap-1.5 ${seaVerdict.badgeClass}`}>
              {seaVerdict.level === 'danger' ? (
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Anchor className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Fisherman Sea Departure Check</span>
              {isShowingCached && <span>· Saved Offline Copy</span>}
            </div>
            <h3 className="text-lg sm:text-xl font-bold tracking-tight">{seaVerdict.title}</h3>
            <p className="text-xs sm:text-sm opacity-90 max-w-2xl">{seaVerdict.summary}</p>
          </div>

          {weather && (
            <button
              type="button"
              onClick={() => {
                onSaveOfflineNow();
                setSavedToast(true);
                window.setTimeout(() => setSavedToast(false), 2600);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {savedToast ? 'Saved for Sea Trip ✓' : isOnline ? 'Save for Offline Sea Trip' : 'Offline Copy Ready'}
            </button>
          )}
        </div>

        {weather && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-black/10 dark:border-white/10">
            <div>
              <div className="text-[11px] opacity-80 flex items-center gap-1">
                <Wind className="h-3.5 w-3.5" aria-hidden="true" />
                Sea Wind (Knots)
              </div>
              <div className="font-mono text-base font-bold tabular-nums">
                {windKt} kt <span className="text-xs font-normal">(gust {gustKt} kt)</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] opacity-80 flex items-center gap-1">
                <Waves className="h-3.5 w-3.5" aria-hidden="true" />
                Wave Height
              </div>
              <div className="font-mono text-base font-bold tabular-nums">
                {weather.marine?.waveHeightM !== null && weather.marine?.waveHeightM !== undefined
                  ? `${weather.marine.waveHeightM.toFixed(1)} m`
                  : 'Coastal / Calm'}
              </div>
            </div>
            <div>
              <div className="text-[11px] opacity-80">Swell &amp; Period</div>
              <div className="font-mono text-base font-bold tabular-nums">
                {weather.marine?.swellHeightM !== null && weather.marine?.swellHeightM !== undefined
                  ? `${weather.marine.swellHeightM.toFixed(1)} m · ${Math.round(weather.marine.wavePeriodSec ?? 0)}s`
                  : 'Flat'}
              </div>
            </div>
            <div>
              <div className="text-[11px] opacity-80">Sea Visibility</div>
              <div className="font-mono text-base font-bold tabular-nums">
                {visNm} nm <span className="text-xs font-normal">({(weather.current.visibilityM / 1000).toFixed(1)} km)</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pre-Departure Checklist + Maritime Emergency Quick Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Before Leaving Harbor — Fisherman Safety Check
          </h4>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {PRE_SAIL_CHECKLIST.map((item, idx) => {
              const checked = Boolean(checks[`presail-${idx}`]);
              return (
                <li key={item}>
                  <button
                    type="button"
                    onClick={() => toggleCheck(idx)}
                    className="flex w-full items-start gap-2 rounded-lg p-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span className={checked ? 'text-slate-400 line-through' : 'text-slate-700 dark:text-slate-200'}>
                      {item}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <PhoneCall className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Marine &amp; Coast Guard Quick Reference
          </div>
          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span>International Distress Radio</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">VHF Ch. 16 (156.8 MHz)</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span>Coast Guard Helpline (India)</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">1554</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span>National Emergency</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">112</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Digital Selective Calling</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">VHF Ch. 70 (DSC)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
