import type {WeatherGridPoint} from '../types/rescue.ts';

export type WeatherLayerId =
  | 'wind'
  | 'gusts'
  | 'rain'
  | 'thunder'
  | 'clouds'
  | 'cyclone'
  | 'temp'
  | 'feels'
  | 'pressure'
  | 'humidity'
  | 'dewpoint'
  | 'visibility'
  | 'uv'
  | 'precip';

export interface WeatherLayerMeta {
  id: WeatherLayerId;
  label: string;
  shortLabel: string;
  unit: string;
  symbol: string;
  legendStops: Array<{label: string; color: string}>;
  gradientCss: string;
}

export const WEATHER_LAYERS: WeatherLayerMeta[] = [
  {
    id: 'wind',
    label: 'Wind Flow',
    shortLabel: 'Wind',
    unit: 'km/h',
    symbol: '💨',
    gradientCss: 'linear-gradient(90deg, #0284c7, #10b981, #f59e0b, #ef4444, #a855f7)',
    legendStops: [
      {label: '0', color: '#0284c7'},
      {label: '25', color: '#10b981'},
      {label: '45', color: '#f59e0b'},
      {label: '70', color: '#ef4444'},
      {label: '100+ km/h', color: '#a855f7'},
    ],
  },
  {
    id: 'temp',
    label: 'Temperature',
    shortLabel: 'Temp',
    unit: '°C',
    symbol: '🌡️',
    gradientCss: 'linear-gradient(90deg, #3b82f6, #06b6d4, #22c55e, #eab308, #f97316, #dc2626, #9333ea)',
    legendStops: [
      {label: '0°', color: '#3b82f6'},
      {label: '12°', color: '#06b6d4'},
      {label: '20°', color: '#22c55e'},
      {label: '28°', color: '#eab308'},
      {label: '34°', color: '#f97316'},
      {label: '42°C', color: '#dc2626'},
    ],
  },
  {
    id: 'rain',
    label: 'Rain & Storm',
    shortLabel: 'Rain',
    unit: 'mm',
    symbol: '🌧️',
    gradientCss: 'linear-gradient(90deg, #1e3a8a, #0284c7, #14b8a6, #facc15, #ef4444)',
    legendStops: [
      {label: '0', color: '#1e3a8a'},
      {label: '2', color: '#0284c7'},
      {label: '5', color: '#14b8a6'},
      {label: '10', color: '#facc15'},
      {label: '20+ mm', color: '#ef4444'},
    ],
  },
  {
    id: 'thunder',
    label: 'Thunderstorms',
    shortLabel: 'Thunder',
    unit: 'J/kg',
    symbol: '⛈️',
    gradientCss: 'linear-gradient(90deg, #0f172a, #4338ca, #7c3aed, #ec4899, #facc15)',
    legendStops: [
      {label: '0', color: '#0f172a'},
      {label: '400', color: '#4338ca'},
      {label: '1000', color: '#7c3aed'},
      {label: '1800', color: '#ec4899'},
      {label: '2500+ CAPE', color: '#facc15'},
    ],
  },
  {
    id: 'clouds',
    label: 'Clouds',
    shortLabel: 'Clouds',
    unit: '%',
    symbol: '☁️',
    gradientCss: 'linear-gradient(90deg, #0c4a6e, #475569, #94a3b8, #e2e8f0, #ffffff)',
    legendStops: [
      {label: '0%', color: '#0c4a6e'},
      {label: '30%', color: '#475569'},
      {label: '60%', color: '#94a3b8'},
      {label: '85%', color: '#e2e8f0'},
      {label: '100%', color: '#ffffff'},
    ],
  },
  {
    id: 'cyclone',
    label: 'Cyclone & Vortex',
    shortLabel: 'Cyclone',
    unit: 'kt/hPa',
    symbol: '🌀',
    gradientCss: 'linear-gradient(90deg, #0ea5e9, #10b981, #f59e0b, #dc2626, #be185d)',
    legendStops: [
      {label: 'Calm', color: '#0ea5e9'},
      {label: 'Squall', color: '#f59e0b'},
      {label: 'Gale 34kt', color: '#dc2626'},
      {label: 'Cyclone', color: '#be185d'},
    ],
  },
  {
    id: 'pressure',
    label: 'Pressure (MSL)',
    shortLabel: 'Pressure',
    unit: 'hPa',
    symbol: '🧭',
    gradientCss: 'linear-gradient(90deg, #b91c1c, #ea580c, #eab308, #22c55e, #2563eb)',
    legendStops: [
      {label: '980 Low', color: '#b91c1c'},
      {label: '998', color: '#ea580c'},
      {label: '1008', color: '#eab308'},
      {label: '1014', color: '#22c55e'},
      {label: '1026 High', color: '#2563eb'},
    ],
  },
  {
    id: 'gusts',
    label: 'Wind Gusts',
    shortLabel: 'Gusts',
    unit: 'km/h',
    symbol: '🌬️',
    gradientCss: 'linear-gradient(90deg, #0369a1, #14b8a6, #f59e0b, #e11d48, #9333ea)',
    legendStops: [
      {label: '10', color: '#0369a1'},
      {label: '35', color: '#14b8a6'},
      {label: '55', color: '#f59e0b'},
      {label: '80', color: '#e11d48'},
      {label: '110+ km/h', color: '#9333ea'},
    ],
  },
  {
    id: 'humidity',
    label: 'Humidity',
    shortLabel: 'Humidity',
    unit: '%',
    symbol: '💧',
    gradientCss: 'linear-gradient(90deg, #92400e, #eab308, #22c55e, #06b6d4, #1d4ed8)',
    legendStops: [
      {label: '20%', color: '#92400e'},
      {label: '45%', color: '#eab308'},
      {label: '70%', color: '#22c55e'},
      {label: '85%', color: '#06b6d4'},
      {label: '100%', color: '#1d4ed8'},
    ],
  },
  {
    id: 'feels',
    label: 'Feels Like',
    shortLabel: 'Feels Like',
    unit: '°C',
    symbol: '☀️',
    gradientCss: 'linear-gradient(90deg, #3b82f6, #06b6d4, #22c55e, #facc15, #f97316, #dc2626)',
    legendStops: [
      {label: '5°', color: '#3b82f6'},
      {label: '18°', color: '#22c55e'},
      {label: '28°', color: '#facc15'},
      {label: '36°', color: '#f97316'},
      {label: '45°C', color: '#dc2626'},
    ],
  },
  {
    id: 'dewpoint',
    label: 'Dew Point',
    shortLabel: 'Dew Point',
    unit: '°C',
    symbol: '🌫️',
    gradientCss: 'linear-gradient(90deg, #38bdf8, #34d399, #facc15, #f97316, #dc2626)',
    legendStops: [
      {label: '5° Dry', color: '#38bdf8'},
      {label: '15°', color: '#34d399'},
      {label: '20°', color: '#facc15'},
      {label: '24°', color: '#f97316'},
      {label: '28°+ Muggy', color: '#dc2626'},
    ],
  },
  {
    id: 'visibility',
    label: 'Visibility',
    shortLabel: 'Visibility',
    unit: 'km',
    symbol: '👁️',
    gradientCss: 'linear-gradient(90deg, #dc2626, #f59e0b, #a3e635, #38bdf8)',
    legendStops: [
      {label: '<1 km Fog', color: '#dc2626'},
      {label: '4 km', color: '#f59e0b'},
      {label: '10 km', color: '#a3e635'},
      {label: '24+ km Clear', color: '#38bdf8'},
    ],
  },
  {
    id: 'uv',
    label: 'UV Index',
    shortLabel: 'UV',
    unit: 'UV',
    symbol: '🔆',
    gradientCss: 'linear-gradient(90deg, #22c55e, #eab308, #f97316, #dc2626, #9333ea)',
    legendStops: [
      {label: '0 Low', color: '#22c55e'},
      {label: '3 Mod', color: '#eab308'},
      {label: '6 High', color: '#f97316'},
      {label: '8 Very', color: '#dc2626'},
      {label: '11+ Extreme', color: '#9333ea'},
    ],
  },
  {
    id: 'precip',
    label: 'Precip Accumulation',
    shortLabel: 'Precip',
    unit: 'mm',
    symbol: '🌊',
    gradientCss: 'linear-gradient(90deg, #1e293b, #0284c7, #22d3ee, #fde047, #ef4444)',
    legendStops: [
      {label: '0', color: '#1e293b'},
      {label: '3', color: '#0284c7'},
      {label: '8', color: '#22d3ee'},
      {label: '15', color: '#fde047'},
      {label: '25+ mm', color: '#ef4444'},
    ],
  },
];

function lerpRgb(c1: [number, number, number], c2: [number, number, number], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k),
  ];
}

function rampRgb(stops: Array<[number, [number, number, number]]>, val: number): [number, number, number] {
  if (val <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (val <= v1) {
      return lerpRgb(c0, c1, (val - v0) / (v1 - v0 || 1));
    }
  }
  return stops[stops.length - 1][1];
}

export function extractGridMetric(pt: WeatherGridPoint, layer: WeatherLayerId): number {
  switch (layer) {
    case 'wind':
      return pt.windSpeedKmh;
    case 'gusts':
      return pt.windGustsKmh;
    case 'rain':
      return pt.rainMm;
    case 'thunder':
      return pt.capeJkg ?? 0;
    case 'clouds':
      return pt.cloudCoverPct;
    case 'cyclone':
      // Combine gale gusts & pressure drop into cyclonic intensity index (0..100)
      return Math.max(0, (1014 - pt.pressureHpa) * 2.5 + pt.windGustsKmh * 0.65);
    case 'temp':
      return pt.temperatureC;
    case 'feels':
      return pt.apparentTempC ?? pt.temperatureC;
    case 'pressure':
      return pt.pressureHpa;
    case 'humidity':
      return pt.humidityPct;
    case 'dewpoint':
      return pt.dewPointC ?? pt.temperatureC - 4;
    case 'visibility':
      return (pt.visibilityM ?? 10000) / 1000;
    case 'uv':
      return pt.uvIndex ?? 0;
    case 'precip':
      return pt.precipitationMm ?? pt.rainMm;
  }
}

export function layerValueToRgb(layer: WeatherLayerId, val: number): [number, number, number] {
  switch (layer) {
    case 'temp':
    case 'feels':
      return rampRgb(
        [
          [-5, [59, 130, 246]],
          [8, [6, 182, 212]],
          [18, [34, 197, 94]],
          [26, [234, 179, 8]],
          [33, [249, 115, 22]],
          [40, [220, 38, 38]],
          [46, [147, 51, 234]],
        ],
        val
      );
    case 'wind':
    case 'gusts':
      return rampRgb(
        [
          [0, [14, 165, 233]],
          [22, [16, 185, 129]],
          [45, [245, 158, 11]],
          [70, [239, 68, 68]],
          [100, [168, 85, 247]],
        ],
        val
      );
    case 'rain':
    case 'precip':
      return rampRgb(
        [
          [0, [15, 23, 42]],
          [0.5, [2, 132, 199]],
          [3, [20, 184, 166]],
          [8, [250, 204, 21]],
          [18, [239, 68, 68]],
        ],
        val
      );
    case 'thunder':
      return rampRgb(
        [
          [0, [15, 23, 42]],
          [350, [67, 56, 202]],
          [900, [124, 58, 237]],
          [1600, [236, 72, 153]],
          [2400, [250, 204, 21]],
        ],
        val
      );
    case 'clouds':
      return rampRgb(
        [
          [0, [12, 74, 110]],
          [35, [71, 85, 105]],
          [65, [148, 163, 184]],
          [95, [241, 245, 249]],
        ],
        val
      );
    case 'cyclone':
      return rampRgb(
        [
          [10, [14, 165, 233]],
          [35, [16, 185, 129]],
          [55, [245, 158, 11]],
          [78, [220, 38, 38]],
          [100, [190, 24, 93]],
        ],
        val
      );
    case 'pressure':
      return rampRgb(
        [
          [980, [185, 28, 28]],
          [998, [234, 88, 12]],
          [1008, [234, 179, 8]],
          [1014, [34, 197, 94]],
          [1024, [37, 99, 235]],
        ],
        val
      );
    case 'humidity':
      return rampRgb(
        [
          [20, [146, 64, 14]],
          [45, [234, 179, 8]],
          [70, [34, 197, 94]],
          [85, [6, 182, 212]],
          [100, [29, 78, 216]],
        ],
        val
      );
    case 'dewpoint':
      return rampRgb(
        [
          [5, [56, 189, 248]],
          [15, [52, 211, 153]],
          [20, [250, 204, 21]],
          [24, [249, 115, 22]],
          [28, [220, 38, 38]],
        ],
        val
      );
    case 'visibility':
      return rampRgb(
        [
          [0.5, [220, 38, 38]],
          [4, [245, 158, 11]],
          [10, [163, 230, 53]],
          [22, [56, 189, 248]],
        ],
        val
      );
    case 'uv':
      return rampRgb(
        [
          [0, [34, 197, 94]],
          [3, [234, 179, 8]],
          [6, [249, 115, 22]],
          [8, [220, 38, 38]],
          [11, [147, 51, 234]],
        ],
        val
      );
  }
}

export function formatGridBadgeValue(pt: WeatherGridPoint, layer: WeatherLayerId): string {
  switch (layer) {
    case 'temp':
      return `${Math.round(pt.temperatureC)}°C`;
    case 'feels':
      return `${Math.round(pt.apparentTempC ?? pt.temperatureC)}°C`;
    case 'wind':
      return `${Math.round(pt.windSpeedKmh)}k`;
    case 'gusts':
      return `${Math.round(pt.windGustsKmh)}k`;
    case 'rain':
      return `${pt.rainMm.toFixed(1)}mm`;
    case 'precip':
      return `${(pt.precipitationMm ?? pt.rainMm).toFixed(1)}mm`;
    case 'thunder':
      return `${Math.round(pt.capeJkg ?? 0)}J`;
    case 'clouds':
      return `${Math.round(pt.cloudCoverPct)}%`;
    case 'cyclone':
      return pt.pressureHpa <= 1002 ? `L ${Math.round(pt.pressureHpa)}` : `${Math.round(pt.windGustsKmh)}k`;
    case 'pressure':
      return `${Math.round(pt.pressureHpa)}`;
    case 'humidity':
      return `${Math.round(pt.humidityPct)}%`;
    case 'dewpoint':
      return `${Math.round(pt.dewPointC ?? pt.temperatureC - 4)}°`;
    case 'visibility':
      return `${((pt.visibilityM ?? 10000) / 1000).toFixed(0)}km`;
    case 'uv':
      return `UV ${Math.round(pt.uvIndex ?? 0)}`;
  }
}

export function wmoWeatherSymbol(code: number, windGustsKmh = 0, pressureHpa = 1013, capeJkg = 0): string {
  if (pressureHpa <= 996 || windGustsKmh >= 65) return '🌀';
  if (code >= 95 || capeJkg >= 1200) return '⛈️';
  if (code >= 80 || (code >= 61 && code <= 67)) return '🌧️';
  if (code >= 51 && code <= 57) return '🌦️';
  if (code === 45 || code === 48) return '🌫️';
  if (code === 3) return '☁️';
  if (code === 1 || code === 2) return '⛅';
  return '☀️';
}

export function wmoSummary(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Fog / Mist';
  if (code <= 67) return 'Rain Showers';
  if (code <= 77) return 'Snow / Hail';
  if (code <= 82) return 'Heavy Rain';
  if (code >= 95) return 'Thunderstorm / Squall';
  return 'Unsettled Weather';
}
