import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import {Layers} from 'lucide-react';
import {
  extractGridMetric,
  formatGridBadgeValue,
  layerValueToRgb,
  wmoSummary,
  wmoWeatherSymbol,
  type WeatherLayerId,
} from '../lib/weatherLayers.ts';
import type {LiveWeatherPayload, WeatherGridPoint} from '../types/rescue.ts';

interface WindyGoogleWeatherMapProps {
  apiKey: string;
  weather: LiveWeatherPayload;
  layer: WeatherLayerId;
  onInspectLocation: (lat: number, lng: number) => void;
}

type WeatherBaseMapType = 'hybrid' | 'satellite' | 'terrain';

const WindAndHeatmapOverlay: React.FC<{
  weather: LiveWeatherPayload;
  layer: WeatherLayerId;
  showParticles: boolean;
}> = ({weather, layer, showParticles}) => {
  const map = useMap();
  const weatherRef = useRef(weather);
  const layerRef = useRef(layer);
  const showParticlesRef = useRef(showParticles);
  weatherRef.current = weather;
  layerRef.current = layer;
  showParticlesRef.current = showParticles;

  const triggerRedrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!map || typeof google === 'undefined') return;

    const canvas = document.createElement('canvas');
    canvas.style.position = 'absolute';
    canvas.style.pointerEvents = 'none';

    const bgCanvas = document.createElement('canvas');
    let rafId = 0;
    let lastDrawSig = '';

    const particles = Array.from({length: 150}, () => ({
      x: Math.random(),
      y: Math.random(),
      age: Math.floor(Math.random() * 65),
    }));

    const sampleFieldAt = (
      targetLat: number,
      targetLng: number,
      pts: WeatherGridPoint[],
      activeLayer: WeatherLayerId
    ) => {
      let sumW = 0;
      let u = 0;
      let v = 0;
      let scalar = 0;

      for (const pt of pts) {
        const dLat = targetLat - pt.lat;
        const dLng = targetLng - pt.lng;
        const distSq = dLat * dLat + dLng * dLng + 0.04;
        const w = 1 / distSq;
        sumW += w;

        const rad = ((pt.windDirectionDeg + 180) * Math.PI) / 180;
        u += w * Math.sin(rad) * pt.windSpeedKmh;
        v += w * -Math.cos(rad) * pt.windSpeedKmh;
        scalar += w * extractGridMetric(pt, activeLayer);
      }

      return {
        vx: sumW > 0 ? u / sumW : 0,
        vy: sumW > 0 ? v / sumW : 0,
        scalar: sumW > 0 ? scalar / sumW : 0,
      };
    };

    class AtmosphericOverlay extends google.maps.OverlayView {
      onAdd() {
        const panes = this.getPanes();
        panes?.overlayLayer.appendChild(canvas);
      }

      draw() {
        const projection = this.getProjection();
        const div = map?.getDiv();
        if (!projection || !div) return;

        const width = div.clientWidth || 760;
        const height = div.clientHeight || 480;
        const bounds = map?.getBounds();
        if (!bounds) return;

        const ne = bounds.getNorthEast();
        const sw = bounds.getSouthWest();
        const nwPx = projection.fromLatLngToDivPixel(new google.maps.LatLng(ne.lat(), sw.lng()));
        const sePx = projection.fromLatLngToDivPixel(new google.maps.LatLng(sw.lat(), ne.lng()));
        if (!nwPx || !sePx) return;

        const left = nwPx.x;
        const top = nwPx.y;
        const boxW = Math.max(100, sePx.x - nwPx.x);
        const boxH = Math.max(100, sePx.y - nwPx.y);

        canvas.style.left = `${left}px`;
        canvas.style.top = `${top}px`;
        canvas.style.width = `${boxW}px`;
        canvas.style.height = `${boxH}px`;
        if (canvas.width !== Math.round(boxW) || canvas.height !== Math.round(boxH)) {
          canvas.width = Math.round(boxW);
          canvas.height = Math.round(boxH);
          bgCanvas.width = canvas.width;
          bgCanvas.height = canvas.height;
          lastDrawSig = '';
        }

        const sig = `${layerRef.current}-${weatherRef.current.fetchedAt}-${ne.lat().toFixed(2)}-${sw.lng().toFixed(2)}-${width}x${height}`;
        if (sig === lastDrawSig) return;
        lastDrawSig = sig;

        const bgCtx = bgCanvas.getContext('2d');
        if (!bgCtx) return;
        bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);

        const pts = weatherRef.current.grid.length > 0 ? weatherRef.current.grid : [
          {
            lat: weatherRef.current.lat,
            lng: weatherRef.current.lng,
            temperatureC: weatherRef.current.current.temperatureC,
            apparentTempC: weatherRef.current.current.apparentTempC,
            humidityPct: weatherRef.current.current.humidityPct,
            dewPointC: weatherRef.current.current.dewPointC,
            pressureHpa: weatherRef.current.current.pressureHpa,
            windSpeedKmh: weatherRef.current.current.windSpeedKmh,
            windDirectionDeg: weatherRef.current.current.windDirectionDeg,
            windGustsKmh: weatherRef.current.current.windGustsKmh,
            rainMm: weatherRef.current.current.rainMm,
            precipitationMm: weatherRef.current.current.precipitationMm,
            cloudCoverPct: weatherRef.current.current.cloudCoverPct,
            weatherCode: weatherRef.current.current.weatherCode,
            capeJkg: weatherRef.current.current.capeJkg,
            visibilityM: weatherRef.current.current.visibilityM,
            uvIndex: weatherRef.current.current.uvIndex,
          },
        ];

        const step = 18;
        const latSpan = ne.lat() - sw.lat();
        const lngSpan = ne.lng() - sw.lng();

        for (let py = 0; py < bgCanvas.height; py += step) {
          for (let px = 0; px < bgCanvas.width; px += step) {
            const pLat = ne.lat() - ((py + step / 2) / bgCanvas.height) * latSpan;
            const pLng = sw.lng() + ((px + step / 2) / bgCanvas.width) * lngSpan;
            const {scalar} = sampleFieldAt(pLat, pLng, pts, layerRef.current);
            const [r, g, b] = layerValueToRgb(layerRef.current, scalar);
            const alpha = layerRef.current === 'clouds' ? Math.min(0.55, 0.14 + (scalar / 100) * 0.42) : 0.36;
            bgCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
            bgCtx.fillRect(px, py, step + 1, step + 1);
          }
        }
      }

      onRemove() {
        canvas.remove();
      }
    }

    const overlay = new AtmosphericOverlay();
    overlay.setMap(map);

    triggerRedrawRef.current = () => {
      lastDrawSig = '';
      overlay.draw();
    };

    const boundsListener = map.addListener('idle', () => {
      overlay.draw();
    });

    const animate = () => {
      const ctx = canvas.getContext('2d');
      const bounds = map.getBounds();
      if (ctx && bounds && canvas.width > 0 && canvas.height > 0) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bgCanvas, 0, 0);

        if (showParticlesRef.current) {
          const ne = bounds.getNorthEast();
          const sw = bounds.getSouthWest();
          const latSpan = ne.lat() - sw.lat();
          const lngSpan = ne.lng() - sw.lng();
          const pts = weatherRef.current.grid;

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.6;
          for (const p of particles) {
            const px = p.x * canvas.width;
            const py = p.y * canvas.height;
            const pLat = ne.lat() - p.y * latSpan;
            const pLng = sw.lng() + p.x * lngSpan;
            const {vx, vy} = pts.length
              ? sampleFieldAt(pLat, pLng, pts, layerRef.current)
              : {vx: 8, vy: -4};

            const dx = (vx || 5) * 0.00018;
            const dy = (vy || -2) * 0.00018;
            const nx = (p.x + dx) * canvas.width;
            const ny = (p.y + dy) * canvas.height;

            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(nx, ny);
            ctx.stroke();

            p.x += dx;
            p.y += dy;
            p.age += 1;
            if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 || p.age > 65) {
              p.x = Math.random();
              p.y = Math.random();
              p.age = 0;
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      google.maps.event.removeListener(boundsListener);
      overlay.setMap(null);
    };
  }, [map]);

  useEffect(() => {
    triggerRedrawRef.current?.();
  }, [layer, weather]);

  return null;
};

const RainViewerMapLayer: React.FC<{
  tileUrlTemplate: string | null;
  enabled: boolean;
}> = ({tileUrlTemplate, enabled}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !enabled || !tileUrlTemplate || typeof google === 'undefined') return;

    const tileLayer = new google.maps.ImageMapType({
      getTileUrl: (coord, zoom) => {
        if (!coord || zoom < 1) return '';
        const maxTile = 1 << zoom;
        const x = ((coord.x % maxTile) + maxTile) % maxTile;
        const y = coord.y;
        if (y < 0 || y >= maxTile) return '';
        return tileUrlTemplate
          .replace('{z}', String(zoom))
          .replace('{x}', String(x))
          .replace('{y}', String(y));
      },
      tileSize: new google.maps.Size(256, 256),
      maxZoom: 12,
      opacity: 0.65,
      name: 'RainViewerRadar',
    });

    const idx = map.overlayMapTypes.push(tileLayer) - 1;
    return () => {
      if (map.overlayMapTypes.getLength() > idx && map.overlayMapTypes.getAt(idx) === tileLayer) {
        map.overlayMapTypes.removeAt(idx);
      } else {
        for (let i = map.overlayMapTypes.getLength() - 1; i >= 0; i--) {
          if (map.overlayMapTypes.getAt(i) === tileLayer) {
            map.overlayMapTypes.removeAt(i);
          }
        }
      }
    };
  }, [enabled, map, tileUrlTemplate]);

  return null;
};

type AdvancedMarkerInstance = google.maps.marker.AdvancedMarkerElement;

const WeatherNodeMarker: React.FC<{
  point: WeatherGridPoint;
  isCenter: boolean;
  layer: WeatherLayerId;
  onSelect: (pt: WeatherGridPoint, marker: AdvancedMarkerInstance) => void;
}> = ({point, isCenter, layer, onSelect}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const metricVal = extractGridMetric(point, layer);
  const [r, g, b] = layerValueToRgb(layer, metricVal);
  const symbol = wmoWeatherSymbol(point.weatherCode, point.windGustsKmh, point.pressureHpa, point.capeJkg);
  const badgeText = formatGridBadgeValue(point, layer);

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{lat: point.lat, lng: point.lng}}
      zIndex={isCenter ? 900 : 300}
      onClick={() => {
        if (marker) onSelect(point, marker);
      }}
    >
      <div
        className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold font-mono shadow-md cursor-pointer select-none ${
          isCenter ? 'border-white ring-2 ring-sky-400 scale-110' : 'border-white/70'
        }`}
        style={{
          backgroundColor: `rgba(${r}, ${g}, ${b}, 0.9)`,
          color: '#ffffff',
          textShadow: '0 1px 2px rgba(0,0,0,0.85)',
        }}
      >
        <span aria-hidden="true">{symbol}</span>
        <span className="tabular-nums">{badgeText}</span>
      </div>
    </AdvancedMarker>
  );
};

const MapViewportSync: React.FC<{lat: number; lng: number}> = ({lat, lng}) => {
  const map = useMap();
  const prevRef = useRef<{lat: number; lng: number} | null>(null);

  useEffect(() => {
    if (!map) return;
    if (
      prevRef.current &&
      Math.abs(prevRef.current.lat - lat) < 0.0001 &&
      Math.abs(prevRef.current.lng - lng) < 0.0001
    ) {
      return;
    }
    if (prevRef.current) {
      map.panTo({lat, lng});
    }
    prevRef.current = {lat, lng};
  }, [lat, lng, map]);

  return null;
};

export const WindyGoogleWeatherMap: React.FC<WindyGoogleWeatherMapProps> = ({
  apiKey,
  weather,
  layer,
  onInspectLocation,
}) => {
  const [baseMapType, setBaseMapType] = useState<WeatherBaseMapType>('hybrid');
  const [showWindParticles, setShowWindParticles] = useState(true);
  const [showRadarTiles, setShowRadarTiles] = useState(true);
  const [activeInfo, setActiveInfo] = useState<{
    point: WeatherGridPoint;
    anchor: AdvancedMarkerInstance;
  } | null>(null);

  // Pick crisp non-overlapping grid markers (center + 12 perimeter/quadrant nodes)
  const displayNodes = useMemo(() => {
    if (weather.grid.length === 0) return [];
    return weather.grid.filter((_, idx) => idx % 2 === 0 || idx === 12);
  }, [weather.grid]);

  const radarActive =
    showRadarTiles &&
    Boolean(weather.radarOverlay.tileUrlTemplate) &&
    (layer === 'rain' || layer === 'thunder' || layer === 'cyclone' || layer === 'precip');

  return (
    <div className="relative rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-sm">
      {/* Top Map Style & Overlay Controls */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 p-1 text-xs shadow-lg backdrop-blur-xs">
          <Layers className="h-3.5 w-3.5 text-sky-400 ml-1.5 mr-0.5" />
          {(
            [
              {id: 'hybrid', label: 'Satellite + Labels'},
              {id: 'satellite', label: 'Satellite'},
              {id: 'terrain', label: 'Terrain'},
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setBaseMapType(mode.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                baseMapType === mode.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowWindParticles((v) => !v)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-xs cursor-pointer ${
              showWindParticles
                ? 'border-sky-500/70 bg-sky-950/85 text-sky-200'
                : 'border-slate-700 bg-slate-900/85 text-slate-300'
            }`}
          >
            {showWindParticles ? '💨 Wind Particles ON' : '💨 Wind Particles OFF'}
          </button>
          {weather.radarOverlay.tileUrlTemplate && (
            <button
              type="button"
              onClick={() => setShowRadarTiles((v) => !v)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-xs cursor-pointer ${
                showRadarTiles
                  ? 'border-emerald-500/70 bg-emerald-950/85 text-emerald-200'
                  : 'border-slate-700 bg-slate-900/85 text-slate-300'
              }`}
            >
              {showRadarTiles ? '🌧️ Radar Tiles ON' : '🌧️ Radar Tiles OFF'}
            </button>
          )}
        </div>
      </div>

      <div className="h-[430px] sm:h-[520px] w-full">
        <APIProvider apiKey={apiKey} libraries={['marker']}>
          <GoogleMap
            defaultCenter={{lat: weather.lat, lng: weather.lng}}
            defaultZoom={7}
            mapId="DEMO_MAP_ID"
            mapTypeId={baseMapType}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            fullscreenControl
            mapTypeControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(ev) => {
              setActiveInfo(null);
              const latLng = ev.detail?.latLng;
              if (latLng) {
                onInspectLocation(latLng.lat, latLng.lng);
              }
            }}
            style={{width: '100%', height: '100%'}}
          >
            <MapViewportSync lat={weather.lat} lng={weather.lng} />
            <WindAndHeatmapOverlay
              weather={weather}
              layer={layer}
              showParticles={showWindParticles}
            />

            <RainViewerMapLayer
              tileUrlTemplate={weather.radarOverlay.tileUrlTemplate}
              enabled={radarActive}
            />

            {displayNodes.map((pt, idx) => (
              <WeatherNodeMarker
                key={`${pt.lat}-${pt.lng}-${idx}`}
                point={pt}
                isCenter={Math.abs(pt.lat - weather.lat) < 0.05 && Math.abs(pt.lng - weather.lng) < 0.05}
                layer={layer}
                onSelect={(selectedPt, anchor) => setActiveInfo({point: selectedPt, anchor})}
              />
            ))}

            {activeInfo && (
              <InfoWindow
                anchor={activeInfo.anchor}
                onCloseClick={() => setActiveInfo(null)}
              >
                <div className="min-w-[210px] space-y-1 text-slate-900 text-xs">
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span>
                      {wmoWeatherSymbol(
                        activeInfo.point.weatherCode,
                        activeInfo.point.windGustsKmh,
                        activeInfo.point.pressureHpa,
                        activeInfo.point.capeJkg
                      )}{' '}
                      {wmoSummary(activeInfo.point.weatherCode)}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {activeInfo.point.lat.toFixed(2)}, {activeInfo.point.lng.toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[11px] pt-1 border-t border-slate-200">
                    <span>Temp: {activeInfo.point.temperatureC.toFixed(1)}°C</span>
                    <span>Feels: {activeInfo.point.apparentTempC.toFixed(1)}°C</span>
                    <span>Wind: {activeInfo.point.windSpeedKmh.toFixed(0)} km/h</span>
                    <span>Gust: {activeInfo.point.windGustsKmh.toFixed(0)} km/h</span>
                    <span>Rain: {activeInfo.point.rainMm.toFixed(1)} mm</span>
                    <span>Cloud: {activeInfo.point.cloudCoverPct}%</span>
                    <span>Pres: {activeInfo.point.pressureHpa.toFixed(0)} hPa</span>
                    <span>Humid: {activeInfo.point.humidityPct}%</span>
                    <span>Dew: {activeInfo.point.dewPointC.toFixed(1)}°C</span>
                    <span>CAPE: {Math.round(activeInfo.point.capeJkg)} J</span>
                    <span>Vis: {(activeInfo.point.visibilityM / 1000).toFixed(1)} km</span>
                    <span>UV: {activeInfo.point.uvIndex.toFixed(1)}</span>
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      </div>
    </div>
  );
};
