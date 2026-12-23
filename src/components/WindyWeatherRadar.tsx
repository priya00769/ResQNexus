import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Compass,
  LocateFixed,
  RefreshCw,
  Search,
} from 'lucide-react';
import {formatCoord} from '../lib/geoSat.ts';
import {loadCachedWeather, saveCachedWeather} from '../lib/offlineStorage.ts';
import {
  extractGridMetric,
  formatGridBadgeValue,
  layerValueToRgb,
  WEATHER_LAYERS,
  wmoSummary,
  wmoWeatherSymbol,
  type WeatherLayerId,
} from '../lib/weatherLayers.ts';
import type {LiveWeatherPayload, WeatherGridPoint} from '../types/rescue.ts';
import {MarineSafetyPanel} from './MarineSafetyPanel.tsx';
import {WindyGoogleWeatherMap} from './WindyGoogleWeatherMap.tsx';

interface WindyWeatherRadarProps {
  lat: number;
  lng: number;
  isOnline: boolean;
  mapsApiKey?: string;
  mapsQuotaExceeded?: boolean;
}

export const WindyWeatherRadar: React.FC<WindyWeatherRadarProps> = ({
  lat,
  lng,
  isOnline,
  mapsApiKey,
  mapsQuotaExceeded = false,
}) => {
  const [inspectCoord, setInspectCoord] = useState<{lat: number; lng: number}>({lat, lng});
  const [weather, setWeather] = useState<LiveWeatherPayload | null>(() => loadCachedWeather());
  const [isShowingCached, setIsShowingCached] = useState<boolean>(
    () => !isOnline && Boolean(loadCachedWeather())
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [layer, setLayer] = useState<WeatherLayerId>('wind');
  const [forecastIdx, setForecastIdx] = useState(0);
  const [preferOfflineCanvas, setPreferOfflineCanvas] = useState(false);

  const [cityQuery, setCityQuery] = useState('');
  const [searchingCity, setSearchingCity] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setInspectCoord({lat, lng});
  }, [lat, lng]);

  const loadWeather = useCallback(async () => {
    const cached = loadCachedWeather();
    if (!isOnline) {
      if (cached) {
        setWeather(cached);
        setIsShowingCached(true);
        const savedAt = new Date(cached.fetchedAt).toLocaleString();
        setError(
          `Offline mode — displaying your last saved forecast from ${savedAt} (${formatCoord(cached.lat, 'lat')} · ${formatCoord(cached.lng, 'lng')}). All 14 layers, wind particles, and the 48h/7d forecast remain interactive offline; live updates resume when online.`
        );
      } else {
        setIsShowingCached(false);
        setError(
          'Offline mode — no saved weather snapshot on this device yet. Open Weather once while online to cache the regional 25-node grid and 48h/7d forecast for offline use.'
        );
      }
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/weather?lat=${inspectCoord.lat.toFixed(4)}&lng=${inspectCoord.lng.toFixed(4)}`
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Failed to load live Open-Meteo data.');
      }
      const data = (await res.json()) as LiveWeatherPayload;
      setWeather(data);
      saveCachedWeather(data);
      setIsShowingCached(false);
    } catch (err) {
      if (cached) {
        setWeather((prev) => prev ?? cached);
        setIsShowingCached(true);
      }
      setError(
        err instanceof Error
          ? `${err.message}${cached ? ' Showing last saved offline snapshot.' : ''}`
          : 'Unable to reach weather feed.'
      );
    } finally {
      setLoading(false);
    }
  }, [inspectCoord.lat, inspectCoord.lng, isOnline]);

  useEffect(() => {
    void loadWeather();
  }, [loadWeather]);

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || cityQuery.trim().length < 2) return;
    setSearchingCity(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(cityQuery.trim())}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        results: Array<{name: string; displayName: string; lat: number; lng: number}>;
      };
      if (data.results?.[0]) {
        setInspectCoord({lat: data.results[0].lat, lng: data.results[0].lng});
      }
    } finally {
      setSearchingCity(false);
    }
  };

  const useGoogleWeatherMap =
    Boolean(mapsApiKey) && isOnline && !mapsQuotaExceeded && !preferOfflineCanvas;

  // Offline / fallback Windy-style canvas when Google Map is disabled or offline
  useEffect(() => {
    if (useGoogleWeatherMap) return;
    const canvas = canvasRef.current;
    if (!canvas || !weather) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const spanDeg = 4.0;
    const grid = weather.grid.length > 0 ? weather.grid : [
      {
        lat: weather.lat,
        lng: weather.lng,
        temperatureC: weather.current.temperatureC,
        apparentTempC: weather.current.apparentTempC,
        humidityPct: weather.current.humidityPct,
        dewPointC: weather.current.dewPointC,
        pressureHpa: weather.current.pressureHpa,
        windSpeedKmh: weather.current.windSpeedKmh,
        windDirectionDeg: weather.current.windDirectionDeg,
        windGustsKmh: weather.current.windGustsKmh,
        rainMm: weather.current.rainMm,
        precipitationMm: weather.current.precipitationMm,
        cloudCoverPct: weather.current.cloudCoverPct,
        weatherCode: weather.current.weatherCode,
        capeJkg: weather.current.capeJkg,
        visibilityM: weather.current.visibilityM,
        uvIndex: weather.current.uvIndex,
      },
    ];

    const sampleAt = (px: number, py: number) => {
      const targetLat = weather.lat + (0.5 - py / h) * spanDeg;
      const targetLng = weather.lng + (px / w - 0.5) * spanDeg;
      let sumW = 0;
      let u = 0;
      let v = 0;
      let scalar = 0;

      for (const pt of grid) {
        const dLat = targetLat - pt.lat;
        const dLng = targetLng - pt.lng;
        const distSq = dLat * dLat + dLng * dLng + 0.04;
        const weight = 1 / distSq;
        sumW += weight;

        const rad = ((pt.windDirectionDeg + 180) * Math.PI) / 180;
        u += weight * Math.sin(rad) * pt.windSpeedKmh;
        v += weight * -Math.cos(rad) * pt.windSpeedKmh;
        scalar += weight * extractGridMetric(pt, layer);
      }

      return {
        vx: u / sumW,
        vy: v / sumW,
        scalar: scalar / sumW,
      };
    };

    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      const step = 12;
      for (let py = 0; py < h; py += step) {
        for (let px = 0; px < w; px += step) {
          const {scalar} = sampleAt(px + step / 2, py + step / 2);
          const [r, g, b] = layerValueToRgb(layer, scalar);
          bgCtx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.44)`;
          bgCtx.fillRect(px, py, step + 1, step + 1);
        }
      }

      bgCtx.font = '600 10px JetBrains Mono, monospace';
      bgCtx.textAlign = 'center';
      grid.forEach((pt: WeatherGridPoint, idx: number) => {
        if (idx % 2 !== 0 && idx !== 12) return;
        const x = ((pt.lng - weather.lng) / spanDeg + 0.5) * w;
        const y = (0.5 - (pt.lat - weather.lat) / spanDeg) * h;
        const sym = wmoWeatherSymbol(pt.weatherCode, pt.windGustsKmh, pt.pressureHpa, pt.capeJkg);
        const val = formatGridBadgeValue(pt, layer);
        bgCtx.fillStyle = 'rgba(248, 250, 252, 0.92)';
        bgCtx.fillText(`${sym} ${val}`, x, y);
      });
    }

    const particles = Array.from({length: 140}, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.floor(Math.random() * 60),
    }));

    let rafId = 0;
    const render = () => {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bgCanvas, 0, 0);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo((w / 4) * i, 0);
        ctx.lineTo((w / 4) * i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, (h / 4) * i);
        ctx.lineTo(w, (h / 4) * i);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = 1.6;
      for (const p of particles) {
        const {vx, vy} = sampleAt(p.x, p.y);
        const speedScale = 0.085;
        const nx = p.x + (vx || 6) * speedScale;
        const ny = p.y + (vy || -2) * speedScale;

        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        p.x = nx;
        p.y = ny;
        p.age += 1;
        if (p.x < 0 || p.x > w || p.y < 0 || p.y > h || p.age > 65) {
          p.x = Math.random() * w;
          p.y = Math.random() * h;
          p.age = 0;
        }
      }

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 7, 0, Math.PI * 2);
      ctx.stroke();

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [layer, useGoogleWeatherMap, weather]);

  const activeLayerMeta = useMemo(
    () => WEATHER_LAYERS.find((l) => l.id === layer) ?? WEATHER_LAYERS[0],
    [layer]
  );

  const activeHour = useMemo(() => {
    if (!weather || weather.hourly.length === 0) return null;
    return weather.hourly[Math.min(forecastIdx, weather.hourly.length - 1)];
  }, [forecastIdx, weather]);

  const riskTone =
    weather?.cycloneRisk.level === 'severe_cyclone'
      ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
      : weather?.cycloneRisk.level === 'tropical_storm'
      ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
      : 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200';

  const currentMetricPill = (layerId: WeatherLayerId): string => {
    if (!weather) return '';
    const c = weather.current;
    switch (layerId) {
      case 'wind':
        return `${Math.round(c.windSpeedKmh)} km/h`;
      case 'gusts':
        return `${Math.round(c.windGustsKmh)} km/h`;
      case 'rain':
        return `${c.rainMm.toFixed(1)} mm`;
      case 'thunder':
        return `${Math.round(c.capeJkg)} J`;
      case 'clouds':
        return `${Math.round(c.cloudCoverPct)}%`;
      case 'cyclone':
        return `${weather.cycloneRisk.windKnots} kt`;
      case 'temp':
        return `${c.temperatureC.toFixed(1)}°C`;
      case 'feels':
        return `${c.apparentTempC.toFixed(1)}°C`;
      case 'pressure':
        return `${Math.round(c.pressureHpa)} hPa`;
      case 'humidity':
        return `${Math.round(c.humidityPct)}%`;
      case 'dewpoint':
        return `${c.dewPointC.toFixed(1)}°C`;
      case 'visibility':
        return `${(c.visibilityM / 1000).toFixed(0)} km`;
      case 'uv':
        return `${c.uvIndex.toFixed(1)}`;
      case 'precip':
        return `${c.precipitationMm.toFixed(1)} mm`;
    }
  };

  const tempBadgeStyle = (tempC: number) => {
    const [r, g, b] = layerValueToRgb('temp', tempC);
    return {
      backgroundColor: `rgba(${r}, ${g}, ${b}, 0.16)`,
      borderColor: `rgba(${r}, ${g}, ${b}, 0.55)`,
    };
  };

  const movedFromGps =
    Math.abs(inspectCoord.lat - lat) > 0.01 || Math.abs(inspectCoord.lng - lng) > 0.01;

  return (
    <div className="space-y-6">
      <MarineSafetyPanel
        weather={weather}
        isOnline={isOnline}
        isShowingCached={isShowingCached}
        onSaveOfflineNow={() => {
          if (weather) saveCachedWeather(weather);
        }}
      />

      {/* Main Windy Google Satellite/Terrain Weather Map Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Weather &amp; Storm Map
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tap any weather button below (Wind, Rain, Thunder, Cyclone, Heat) to change map colors, or tap the map to check another area. Opens online data and saves it automatically for offline viewing.{' '}
              <span className="font-mono tabular-nums">
                ({formatCoord(inspectCoord.lat, 'lat')} · {formatCoord(inspectCoord.lng, 'lng')})
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {movedFromGps && (
              <button
                type="button"
                onClick={() => setInspectCoord({lat, lng})}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300 cursor-pointer"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                Back to GPS
              </button>
            )}
            {mapsApiKey && !mapsQuotaExceeded && (
              <button
                type="button"
                onClick={() => setPreferOfflineCanvas((v) => !v)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {preferOfflineCanvas ? 'Use Google Satellite/Terrain' : 'Offline Atmospheric Canvas'}
              </button>
            )}
            <button
              type="button"
              disabled={loading || !isOnline}
              onClick={() => void loadWeather()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Updating...' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Quick Place / Coastline Search */}
        <form onSubmit={handleCitySearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Jump weather map to any city, port, sea, or storm zone (e.g. Kakinada, Bay of Bengal, Chennai)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={!isOnline || searchingCity || cityQuery.trim().length < 2}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            {searchingCity ? 'Locating...' : 'Inspect Weather Here'}
          </button>
        </form>

        {/* 14 Selectable Weather Layers with Symbols & Live Values */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
          {WEATHER_LAYERS.map((cfg) => {
            const active = layer === cfg.id;
            const curVal = currentMetricPill(cfg.id);
            return (
              <button
                key={cfg.id}
                type="button"
                onClick={() => setLayer(cfg.id)}
                className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-500 bg-slate-900 text-white shadow-xs dark:border-sky-400 dark:bg-sky-600'
                    : 'border-slate-200 bg-slate-50/80 text-slate-800 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                  <span aria-hidden="true">{cfg.symbol}</span>
                  <span className="truncate">{cfg.shortLabel}</span>
                </span>
                {curVal && (
                  <span
                    className={`font-mono text-[10px] tabular-nums shrink-0 ${
                      active ? 'text-sky-200' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {curVal}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </div>
        )}

        {/* Map Surface: Google Satellite/Terrain Map OR Offline Canvas Fallback */}
        {useGoogleWeatherMap && mapsApiKey && weather ? (
          <WindyGoogleWeatherMap
            apiKey={mapsApiKey}
            weather={weather}
            layer={layer}
            onInspectLocation={(nLat, nLng) => setInspectCoord({lat: nLat, lng: nLng})}
          />
        ) : (
          <div className="relative rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
            <canvas
              ref={canvasRef}
              width={760}
              height={400}
              className="w-full h-[340px] sm:h-[420px] block"
            />
            {weather ? (
              <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs text-slate-100 font-mono backdrop-blur-xs">
                  {wmoWeatherSymbol(
                    weather.current.weatherCode,
                    weather.current.windGustsKmh,
                    weather.current.pressureHpa,
                    weather.current.capeJkg
                  )}{' '}
                  {wmoSummary(weather.current.weatherCode)} · {weather.current.temperatureC.toFixed(1)}°C ·{' '}
                  {weather.current.pressureHpa.toFixed(0)} hPa
                  {isShowingCached ? ' · CACHED' : ''}
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs text-sky-300 font-mono backdrop-blur-xs">
                  Wind {weather.current.windSpeedKmh.toFixed(0)} km/h (Gust {weather.current.windGustsKmh.toFixed(0)})
                </div>
              </div>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
                <div className="max-w-md space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/90 p-5 text-xs text-slate-300">
                  <div className="font-bold text-slate-100">No Offline Weather Snapshot Saved Yet</div>
                  <p>
                    Connect to the internet once to save the 25-node regional weather field, 14 Windy color layers, and 48-hour/7-day forecast on this device for offline viewing.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Windy Rainbow Color Scale & Legend Bar */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {activeLayerMeta.symbol} {activeLayerMeta.label} Color Scale ({activeLayerMeta.unit})
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              ±2.0° Regional Field · 25 Open-Meteo Nodes{weather?.radarOverlay.radarTime ? ' + RainViewer Live Radar' : ''}
            </span>
          </div>
          <div
            className="h-2.5 w-full rounded-full"
            style={{background: activeLayerMeta.gradientCss}}
          />
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
            {activeLayerMeta.legendStops.map((stop) => (
              <span key={stop.label}>{stop.label}</span>
            ))}
          </div>
        </div>
      </div>

      {weather && (
        <>
          {/* Cyclone & Synoptic Assessment Banner */}
          <div className={`rounded-xl border p-4 text-xs sm:text-sm ${riskTone}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>
                🌀 Cyclone &amp; Severe Storm Index: {weather.cycloneRisk.label}
              </span>
              <span className="font-mono tabular-nums">
                {weather.cycloneRisk.windKnots} kt ({weather.cycloneRisk.gustKnots} kt gusts) ·{' '}
                {weather.cycloneRisk.pressureHpa} hPa
              </span>
            </div>
            <p className="mt-1 opacity-90">{weather.cycloneRisk.reason}</p>
          </div>

          {/* Complete 15-Component Meteorological Telemetry Grid with Symbols & Thermal Color Coding */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div
              className="rounded-xl border p-3.5"
              style={tempBadgeStyle(weather.current.temperatureC)}
            >
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                🌡️ Temperature
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.temperatureC.toFixed(1)}°C
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                {wmoSummary(weather.current.weatherCode)}
              </div>
            </div>

            <div
              className="rounded-xl border p-3.5"
              style={tempBadgeStyle(weather.current.apparentTempC)}
            >
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                ☀️ Feels Like
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.apparentTempC.toFixed(1)}°C
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Apparent heat index</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">💨 Wind Flow</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.windSpeedKmh.toFixed(0)} km/h
              </div>
              <div className="text-[11px] text-slate-500">
                Bearing {weather.current.windDirectionDeg}°
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">🌬️ Peak Gusts</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.windGustsKmh.toFixed(0)} km/h
              </div>
              <div className="text-[11px] text-slate-500">
                {weather.cycloneRisk.gustKnots} kt squall
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">🌧️ Rain Rate</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.rainMm.toFixed(1)} mm
              </div>
              <div className="text-[11px] text-slate-500">
                Total Precip {weather.current.precipitationMm.toFixed(1)} mm
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">⛈️ Thunder / CAPE</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {Math.round(weather.current.capeJkg)} J/kg
              </div>
              <div className="text-[11px] text-slate-500">
                {weather.current.capeJkg >= 1200
                  ? 'High storm instability'
                  : weather.current.capeJkg >= 400
                  ? 'Moderate convection'
                  : 'Stable airmass'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">☁️ Cloud Cover</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.cloudCoverPct}%
              </div>
              <div className="text-[11px] text-slate-500">Sky ceiling density</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">🧭 MSL Pressure</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.pressureHpa.toFixed(0)} hPa
              </div>
              <div className="text-[11px] text-slate-500">Cyclone barometer</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">💧 Humidity</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.humidityPct}%
              </div>
              <div className="text-[11px] text-slate-500">Relative moisture</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">🌫️ Dew Point</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.dewPointC.toFixed(1)}°C
              </div>
              <div className="text-[11px] text-slate-500">Fog / condensation</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">👁️ Visibility</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {(weather.current.visibilityM / 1000).toFixed(1)} km
              </div>
              <div className="text-[11px] text-slate-500">Surface sightline</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">🔆 UV Index</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.current.uvIndex.toFixed(1)}
              </div>
              <div className="text-[11px] text-slate-500">
                {weather.current.uvIndex >= 8 ? 'Very High / Extreme' : weather.current.uvIndex >= 3 ? 'Moderate-High' : 'Low radiation'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">🌊 Marine Waves</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.marine?.waveHeightM !== null && weather.marine?.waveHeightM !== undefined
                  ? `${weather.marine.waveHeightM.toFixed(1)} m`
                  : 'Inland'}
              </div>
              <div className="text-[11px] text-slate-500">
                {weather.marine?.wavePeriodSec ? `Period ${weather.marine.wavePeriodSec.toFixed(0)}s` : 'Offshore data'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">🌀 Swell Height</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weather.marine?.swellHeightM !== null && weather.marine?.swellHeightM !== undefined
                  ? `${weather.marine.swellHeightM.toFixed(1)} m`
                  : 'Calm'}
              </div>
              <div className="text-[11px] text-slate-500">
                {weather.marine?.waveDirectionDeg ? `Dir ${weather.marine.waveDirectionDeg}°` : 'Open sea'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">⚡ Sky Condition</div>
              <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {wmoWeatherSymbol(
                  weather.current.weatherCode,
                  weather.current.windGustsKmh,
                  weather.current.pressureHpa,
                  weather.current.capeJkg
                )}{' '}
                WMO {weather.current.weatherCode}
              </div>
              <div className="text-[11px] text-slate-500">{wmoSummary(weather.current.weatherCode)}</div>
            </div>
          </div>

          {/* Interactive 48h Scrubber & 7-Day Thermal Forecast */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  48-Hour Hourly Weather Prediction Scrubber
                </h3>
              </div>
              {activeHour && (
                <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                  {activeHour.time.replace('T', ' ')} · 🌡️ {activeHour.temperatureC.toFixed(1)}°C · 💧{' '}
                  {activeHour.humidityPct}% · 🌧️ {activeHour.precipProbPct}% ({activeHour.rainMm.toFixed(1)}mm) · 💨{' '}
                  {activeHour.windSpeedKmh.toFixed(0)} km/h · ⛈️ {Math.round(activeHour.capeJkg ?? 0)} J
                </span>
              )}
            </div>

            <input
              type="range"
              aria-label="Scrub hourly weather forecast"
              min={0}
              max={Math.max(0, weather.hourly.length - 1)}
              value={forecastIdx}
              onChange={(e) => setForecastIdx(Number(e.target.value))}
              className="w-full accent-sky-600"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2">
              {weather.daily.map((d) => {
                const sym = wmoWeatherSymbol(d.weatherCode, d.gustsMaxKmh);
                return (
                  <div
                    key={d.date}
                    className="rounded-lg border p-2.5 text-xs"
                    style={tempBadgeStyle(d.tempMaxC)}
                  >
                    <div className="flex items-center justify-between font-mono font-semibold text-slate-800 dark:text-slate-200">
                      <span>{d.date.slice(5)}</span>
                      <span aria-hidden="true">{sym}</span>
                    </div>
                    <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {Math.round(d.tempMaxC)}° / {Math.round(d.tempMinC)}°C
                    </div>
                    <div className="mt-0.5 text-[11px] text-sky-800 dark:text-sky-300 font-mono tabular-nums">
                      Rain {d.precipitationSumMm.toFixed(1)} mm
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                      Gust {Math.round(d.gustsMaxKmh)} km/h
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
