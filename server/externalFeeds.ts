import {haversineKm} from '../src/lib/geoSat.ts';
import type {
  AuthorityStation,
  CycloneRiskAssessment,
  DailyWeatherPoint,
  HourlyWeatherPoint,
  LiveDisasterEvent,
  LiveWeatherPayload,
  MarineSnapshot,
  StationCategory,
  StationFacilityTier,
  WeatherGridPoint,
} from '../src/types/rescue.ts';

const USER_AGENT = 'ResQnexusEmergencyApp/1.0 (https://resqnexus.app)';

const weatherCache = new Map<string, {expiresAt: number; data: LiveWeatherPayload}>();
const hazardCache: {expiresAt: number; data: LiveDisasterEvent[]} = {expiresAt: 0, data: []};
const stationCache = new Map<string, {expiresAt: number; data: AuthorityStation[]}>();

function assessCycloneRisk(params: {
  windSpeedKmh: number;
  windGustsKmh: number;
  pressureHpa: number;
  rainMm: number;
}): CycloneRiskAssessment {
  const windKnots = Number((params.windSpeedKmh * 0.539957).toFixed(1));
  const gustKnots = Number((params.windGustsKmh * 0.539957).toFixed(1));
  const p = Number(params.pressureHpa.toFixed(1));

  if (p <= 988 || windKnots >= 48 || gustKnots >= 64) {
    return {
      level: 'severe_cyclone',
      label: 'Severe Cyclonic Storm Risk',
      reason: `MSL pressure ${p} hPa with ${windKnots} kt sustained wind (${gustKnots} kt gusts). Seek reinforced shelter or safe harbor immediately.`,
      windKnots,
      gustKnots,
      pressureHpa: p,
    };
  }
  if (p <= 998 || windKnots >= 34 || gustKnots >= 45) {
    return {
      level: 'tropical_storm',
      label: 'Gale / Cyclonic Storm Watch',
      reason: `Pressure drop to ${p} hPa with gale-force winds (${windKnots} kt, gusts ${gustKnots} kt). Small vessels must stay in port.`,
      windKnots,
      gustKnots,
      pressureHpa: p,
    };
  }
  if (p <= 1005 || windKnots >= 22 || params.rainMm >= 8) {
    return {
      level: 'depression',
      label: 'Low-Pressure / Squall Advisory',
      reason: `Barometer at ${p} hPa with ${windKnots} kt wind and ${params.rainMm.toFixed(1)} mm/h rain. Monitor marine swells closely.`,
      windKnots,
      gustKnots,
      pressureHpa: p,
    };
  }
  return {
    level: 'low',
    label: 'Stable Synoptic Conditions',
    reason: `Normal pressure (${p} hPa) and moderate surface winds (${windKnots} kt).`,
    windKnots,
    gustKnots,
    pressureHpa: p,
  };
}

export async function fetchWindyLikeWeather(lat: number, lng: number): Promise<LiveWeatherPayload> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = weatherCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data;
  }

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,dew_point_2m,precipitation,rain,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cape,visibility,uv_index` +
    `&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,rain,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cape,visibility,uv_index` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max` +
    `&forecast_days=7&timezone=auto`;

  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
    `&current=wave_height,wave_direction,wave_period,swell_wave_height,wind_wave_height&timezone=auto`;

  // 5x5 regional atmospheric grid spanning +-2.0 deg (~440 km) around target coordinate
  const offsets = [-2.0, -1.0, 0, 1.0, 2.0];
  const gridLats: number[] = [];
  const gridLngs: number[] = [];
  for (const dy of offsets) {
    for (const dx of offsets) {
      gridLats.push(Math.max(-85, Math.min(85, Number((lat + dy).toFixed(3)))));
      let gLng = lng + dx;
      if (gLng > 180) gLng -= 360;
      if (gLng < -180) gLng += 360;
      gridLngs.push(Number(gLng.toFixed(3)));
    }
  }
  const gridUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${gridLats.join(',')}&longitude=${gridLngs.join(',')}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,rain,precipitation,cloud_cover,weather_code,cape,visibility,uv_index`;

  const rainViewerUrl = 'https://api.rainviewer.com/public/weather-maps.json';

  const [forecastRes, marineRes, gridRes, radarRes] = await Promise.allSettled([
    fetch(forecastUrl, {signal: AbortSignal.timeout(7000)}),
    fetch(marineUrl, {signal: AbortSignal.timeout(6000)}),
    fetch(gridUrl, {signal: AbortSignal.timeout(7000)}),
    fetch(rainViewerUrl, {signal: AbortSignal.timeout(5000)}),
  ]);

  if (forecastRes.status !== 'fulfilled' || !forecastRes.value.ok) {
    throw new Error('Unable to reach live meteorological forecast feed (Open-Meteo).');
  }

  const forecastJson = (await forecastRes.value.json()) as {
    timezone?: string;
    current?: Record<string, number>;
    hourly?: Record<string, Array<number | string>>;
    daily?: Record<string, Array<number | string>>;
  };

  const cur = forecastJson.current ?? {};
  const current = {
    temperatureC: Number(cur.temperature_2m ?? 0),
    apparentTempC: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
    humidityPct: Number(cur.relative_humidity_2m ?? 0),
    dewPointC: Number(cur.dew_point_2m ?? Number(cur.temperature_2m ?? 0) - 4),
    pressureHpa: Number(cur.pressure_msl ?? 1013),
    windSpeedKmh: Number(cur.wind_speed_10m ?? 0),
    windDirectionDeg: Number(cur.wind_direction_10m ?? 0),
    windGustsKmh: Number(cur.wind_gusts_10m ?? cur.wind_speed_10m ?? 0),
    rainMm: Number(cur.rain ?? 0),
    precipitationMm: Number(cur.precipitation ?? 0),
    cloudCoverPct: Number(cur.cloud_cover ?? 0),
    weatherCode: Number(cur.weather_code ?? 0),
    capeJkg: Number(cur.cape ?? 0),
    visibilityM: Number(cur.visibility ?? 10000),
    uvIndex: Number(cur.uv_index ?? 0),
  };

  const h = forecastJson.hourly ?? {};
  const hTimes = (h.time as string[]) ?? [];
  const hourly: HourlyWeatherPoint[] = hTimes.slice(0, 48).map((time, idx) => ({
    time,
    temperatureC: Number(h.temperature_2m?.[idx] ?? current.temperatureC),
    apparentTempC: Number(h.apparent_temperature?.[idx] ?? current.apparentTempC),
    humidityPct: Number(h.relative_humidity_2m?.[idx] ?? current.humidityPct),
    dewPointC: Number(h.dew_point_2m?.[idx] ?? current.dewPointC),
    precipProbPct: Number(h.precipitation_probability?.[idx] ?? 0),
    rainMm: Number(h.rain?.[idx] ?? 0),
    pressureHpa: Number(h.pressure_msl?.[idx] ?? current.pressureHpa),
    windSpeedKmh: Number(h.wind_speed_10m?.[idx] ?? 0),
    windDirectionDeg: Number(h.wind_direction_10m?.[idx] ?? 0),
    windGustsKmh: Number(h.wind_gusts_10m?.[idx] ?? 0),
    cloudCoverPct: h.cloud_cover?.[idx] !== undefined ? Number(h.cloud_cover[idx]) : current.cloudCoverPct,
    capeJkg: h.cape?.[idx] !== undefined ? Number(h.cape[idx]) : 0,
    visibilityMeters: h.visibility?.[idx] !== undefined ? Number(h.visibility[idx]) : undefined,
    uvIndex: h.uv_index?.[idx] !== undefined ? Number(h.uv_index[idx]) : 0,
  }));

  const d = forecastJson.daily ?? {};
  const dTimes = (d.time as string[]) ?? [];
  const daily: DailyWeatherPoint[] = dTimes.map((date, idx) => ({
    date,
    weatherCode: Number(d.weather_code?.[idx] ?? 0),
    tempMaxC: Number(d.temperature_2m_max?.[idx] ?? 0),
    tempMinC: Number(d.temperature_2m_min?.[idx] ?? 0),
    precipitationSumMm: Number(d.precipitation_sum?.[idx] ?? 0),
    windMaxKmh: Number(d.wind_speed_10m_max?.[idx] ?? 0),
    gustsMaxKmh: Number(d.wind_gusts_10m_max?.[idx] ?? 0),
  }));

  let marine: MarineSnapshot | null = null;
  if (marineRes.status === 'fulfilled' && marineRes.value.ok) {
    const mj = (await marineRes.value.json()) as {current?: Record<string, number | null>};
    if (mj.current && (mj.current.wave_height !== null || mj.current.swell_wave_height !== null)) {
      marine = {
        waveHeightM: mj.current.wave_height ?? null,
        waveDirectionDeg: mj.current.wave_direction ?? null,
        wavePeriodSec: mj.current.wave_period ?? null,
        swellHeightM: mj.current.swell_wave_height ?? null,
        windWaveHeightM: mj.current.wind_wave_height ?? null,
      };
    }
  }

  let grid: WeatherGridPoint[] = [];
  if (gridRes.status === 'fulfilled' && gridRes.value.ok) {
    const gj = (await gridRes.value.json()) as Array<{
      latitude: number;
      longitude: number;
      current?: Record<string, number>;
    }>;
    if (Array.isArray(gj)) {
      grid = gj.map((pt) => {
        const c = pt.current ?? {};
        return {
          lat: Number(pt.latitude),
          lng: Number(pt.longitude),
          temperatureC: Number(c.temperature_2m ?? current.temperatureC),
          apparentTempC: Number(c.apparent_temperature ?? current.apparentTempC),
          humidityPct: Number(c.relative_humidity_2m ?? current.humidityPct),
          dewPointC: Number(c.dew_point_2m ?? current.dewPointC),
          pressureHpa: Number(c.pressure_msl ?? current.pressureHpa),
          windSpeedKmh: Number(c.wind_speed_10m ?? current.windSpeedKmh),
          windDirectionDeg: Number(c.wind_direction_10m ?? current.windDirectionDeg),
          windGustsKmh: Number(c.wind_gusts_10m ?? current.windGustsKmh),
          rainMm: Number(c.rain ?? 0),
          precipitationMm: Number(c.precipitation ?? c.rain ?? 0),
          cloudCoverPct: Number(c.cloud_cover ?? 0),
          weatherCode: Number(c.weather_code ?? 0),
          capeJkg: Number(c.cape ?? 0),
          visibilityM: Number(c.visibility ?? 10000),
          uvIndex: Number(c.uv_index ?? 0),
        };
      });
    }
  }

  let radarOverlay: LiveWeatherPayload['radarOverlay'] = {
    tileUrlTemplate: null,
    generatedAt: null,
    radarTime: null,
  };
  if (radarRes.status === 'fulfilled' && radarRes.value.ok) {
    const rj = (await radarRes.value.json()) as {
      host?: string;
      generated?: number;
      radar?: {past?: Array<{time: number; path: string}>};
    };
    const latest = rj.radar?.past?.[rj.radar.past.length - 1];
    if (rj.host && latest?.path) {
      radarOverlay = {
        tileUrlTemplate: `${rj.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`,
        generatedAt: rj.generated ?? null,
        radarTime: latest.time,
      };
    }
  }

  const payload: LiveWeatherPayload = {
    source: 'Open-Meteo ECMWF/GFS + Open-Meteo Marine + RainViewer Radar',
    fetchedAt: new Date().toISOString(),
    lat,
    lng,
    timezone: forecastJson.timezone || 'UTC',
    current,
    cycloneRisk: assessCycloneRisk(current),
    marine,
    hourly,
    daily,
    grid,
    radarOverlay,
  };

  weatherCache.set(key, {expiresAt: Date.now() + 4 * 60_000, data: payload});
  return payload;
}

export async function fetchLiveDisasterEvents(): Promise<LiveDisasterEvent[]> {
  if (hazardCache.expiresAt > Date.now() && hazardCache.data.length > 0) {
    return hazardCache.data;
  }

  const usgsUrl = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';
  const eonetUrl = 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=20';

  const [usgsRes, eonetRes] = await Promise.allSettled([
    fetch(usgsUrl, {signal: AbortSignal.timeout(7000)}),
    fetch(eonetUrl, {signal: AbortSignal.timeout(7000)}),
  ]);

  const events: LiveDisasterEvent[] = [];

  if (usgsRes.status === 'fulfilled' && usgsRes.value.ok) {
    const uj = (await usgsRes.value.json()) as {
      features?: Array<{
        id: string;
        properties?: {mag?: number; place?: string; time?: number; url?: string; alert?: string};
        geometry?: {coordinates?: [number, number, number]};
      }>;
    };
    for (const f of (uj.features ?? []).slice(0, 20)) {
      const coords = f.geometry?.coordinates;
      const props = f.properties;
      if (!coords || coords.length < 2 || !props) continue;
      const mag = Number(props.mag ?? 0);
      const url = typeof props.url === 'string' && props.url.startsWith('https://') ? props.url : 'https://earthquake.usgs.gov/';
      events.push({
        id: `usgs-${f.id}`,
        source: 'USGS',
        hazard: 'earthquake',
        title: `M${mag.toFixed(1)} Earthquake — ${props.place || 'Seismic Event'}`,
        severity: mag >= 5.5 ? 'Critical' : mag >= 4.5 ? 'High' : 'Moderate',
        lat: Number(coords[1]),
        lng: Number(coords[0]),
        timestamp: new Date(props.time ?? Date.now()).toISOString(),
        details: `Depth ${(coords[2] ?? 0).toFixed(1)} km · Official USGS seismic feed`,
        officialUrl: url,
      });
    }
  }

  if (eonetRes.status === 'fulfilled' && eonetRes.value.ok) {
    const ej = (await eonetRes.value.json()) as {
      events?: Array<{
        id: string;
        title: string;
        link?: string;
        categories?: Array<{id: string; title: string}>;
        geometry?: Array<{date: string; coordinates: number[] | number[][]}>;
      }>;
    };
    for (const ev of ej.events ?? []) {
      const latestGeom = ev.geometry?.[ev.geometry.length - 1];
      const rawCoords = latestGeom?.coordinates;
      let lng = 0;
      let lat = 0;
      if (Array.isArray(rawCoords) && typeof rawCoords[0] === 'number' && typeof rawCoords[1] === 'number') {
        lng = Number(rawCoords[0]);
        lat = Number(rawCoords[1]);
      } else {
        continue;
      }
      const catTitle = (ev.categories?.[0]?.title || '').toLowerCase();
      const hazard: LiveDisasterEvent['hazard'] = catTitle.includes('storm')
        ? 'cyclone'
        : catTitle.includes('flood')
        ? 'flood'
        : catTitle.includes('volcano')
        ? 'volcano'
        : 'wildfire';

      const officialUrl =
        typeof ev.link === 'string' && ev.link.startsWith('https://')
          ? ev.link
          : 'https://eonet.gsfc.nasa.gov/';

      events.push({
        id: `eonet-${ev.id}`,
        source: 'NASA EONET',
        hazard,
        title: ev.title,
        severity: hazard === 'cyclone' || hazard === 'flood' ? 'Active Alert' : 'Active Event',
        lat,
        lng,
        timestamp: latestGeom?.date || new Date().toISOString(),
        details: `${ev.categories?.[0]?.title || 'Natural Event'} tracked by NASA Earth Observatory`,
        officialUrl,
      });
    }
  }

  events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  hazardCache.data = events;
  hazardCache.expiresAt = Date.now() + 4 * 60_000;
  return events;
}

const ALLOWED_OSM_TYPES = new Set([
  'hospital',
  'clinic',
  'doctors',
  'nursing_home',
  'police',
  'fire_station',
  'healthcare',
  'rescue_station',
  'coast_guard',
]);

const REJECTED_OSM_CLASSES = new Set([
  'highway',
  'boundary',
  'bridge',
  'route',
  'place',
  'waterway',
  'railway',
  'landuse',
]);

const SPECIALTY_CLINIC_REGEX =
  /\b(eye|ophthalm|netralaya|skin|dermat|dental|dentist|tooth|orthodont|ent\b|fertility|ivf|homeo|ayurved|maternity|gynec|gynaec|pediatric|paediatric|physio|diagnostic|scan|lab|dialysis|veterinary|pet)\b/i;

const GOVERNMENT_HOSPITAL_REGEX =
  /\b(government|govt|general hospital|district hospital|area hospital|medical college|ggh|esi\b|phc\b|chc\b|primary health)\b/i;

function classifyHospitalTier(name: string, osmType?: string): StationFacilityTier {
  const lower = name.toLowerCase();
  if (GOVERNMENT_HOSPITAL_REGEX.test(lower)) {
    return 'government';
  }
  if (SPECIALTY_CLINIC_REGEX.test(lower) || osmType === 'dentist') {
    return 'specialty_clinic';
  }
  return 'emergency_general';
}

function formatOsmAddress(displayName: string, shortName: string): string {
  const parts = displayName
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return displayName;
  const rest = parts[0].toLowerCase() === shortName.toLowerCase() ? parts.slice(1) : parts;
  return rest.slice(0, 4).join(', ');
}

interface NominatimRow {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  class?: string;
  type?: string;
}

export async function fetchNearbyRealStations(
  lat: number,
  lng: number,
  radiusKm = 12
): Promise<AuthorityStation[]> {
  const clampedRadiusKm = Math.max(3, Math.min(100, Math.round(radiusKm)));
  const key = `${lat.toFixed(3)},${lng.toFixed(3)},${clampedRadiusKm}`;
  const hit = stationCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data;
  }

  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const innerKm = Math.min(clampedRadiusKm, 6);
  const buildViewbox = (km: number) => {
    const latD = km / 111.0;
    const lngD = km / (111.0 * cosLat);
    return `${(lng - lngD).toFixed(4)},${(lat + latD).toFixed(4)},${(lng + lngD).toFixed(4)},${(lat - latD).toFixed(4)}`;
  };

  interface StationQuery {
    q: string;
    viewbox: string;
    limit: number;
    maxDistKm: number;
    category: StationCategory;
    radio: string;
    phone: string;
  }

  const candidates: Array<{station: AuthorityStation; distanceKm: number}> = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  const runBatch = async (batch: StationQuery[], maxPerBatch?: number) => {
    const settled = await Promise.allSettled(
      batch.map(async (item) => {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(item.q)}&viewbox=${item.viewbox}&bounded=1&limit=${item.limit}&addressdetails=1`;
        const res = await fetch(url, {
          headers: {'User-Agent': USER_AGENT, Accept: 'application/json'},
          signal: AbortSignal.timeout(6500),
        });
        if (!res.ok) return {item, rows: [] as NominatimRow[]};
        const rows = (await res.json()) as NominatimRow[];
        return {item, rows};
      })
    );

    const added: Array<{station: AuthorityStation; distanceKm: number}> = [];
    for (const outcome of settled) {
      if (outcome.status !== 'fulfilled') continue;
      const {item, rows} = outcome.value;
      for (const row of rows) {
        const osmClass = (row.class || '').toLowerCase();
        const osmType = (row.type || '').toLowerCase();
        if (REJECTED_OSM_CLASSES.has(osmClass)) continue;
        if (!ALLOWED_OSM_TYPES.has(osmType) && osmClass !== 'amenity' && osmClass !== 'healthcare') {
          continue;
        }

        const sLat = Number(row.lat);
        const sLng = Number(row.lon);
        if (!Number.isFinite(sLat) || !Number.isFinite(sLng)) continue;

        const distKm = haversineKm(lat, lng, sLat, sLng);
        if (distKm > item.maxDistKm) continue;

        const id = `osm-${row.place_id}`;
        const shortName = row.display_name.split(',')[0].trim() || `${item.q} facility`;
        const normName = shortName.toLowerCase().replace(/[^a-z0-9]+/g, '');
        if (seenIds.has(id) || (normName && seenNames.has(normName))) continue;

        const tooClose = candidates.some(
          (c) => haversineKm(c.station.lat, c.station.lng, sLat, sLng) < 0.07 && c.station.category === item.category
        ) || added.some(
          (c) => haversineKm(c.station.lat, c.station.lng, sLat, sLng) < 0.07 && c.station.category === item.category
        );
        if (tooClose) continue;

        seenIds.add(id);
        if (normName) seenNames.add(normName);

        const codePrefix =
          item.category === 'hospital' ? 'HOSP' : item.category === 'police_station' ? 'POL' : 'RSC';
        const facilityTier: StationFacilityTier =
          item.category === 'police_station'
            ? 'police'
            : item.category === 'rescue_station'
            ? 'fire_rescue'
            : classifyHospitalTier(shortName, osmType);

        added.push({
          distanceKm: distKm,
          station: {
            id,
            name: shortName,
            category: item.category,
            facilityTier,
            address: formatOsmAddress(row.display_name, shortName),
            source: 'OpenStreetMap',
            callsign: `${codePrefix}-${String(row.place_id).slice(-4)}`,
            lat: sLat,
            lng: sLng,
            radioChannel: item.radio,
            emergencyLine: item.phone,
            onDuty: true,
            radiusKm: Math.max(clampedRadiusKm, Math.ceil(distKm)),
          },
        });
      }
    }

    added.sort((a, b) => a.distanceKm - b.distanceKm);
    const toKeep = typeof maxPerBatch === 'number' ? added.slice(0, maxPerBatch) : added;
    candidates.push(...toKeep);
  };

  const innerBox = buildViewbox(innerKm);
  const outerBox = buildViewbox(clampedRadiusKm);
  const primaryMax = clampedRadiusKm + 1.5;

  await runBatch([
    {q: 'hospital', viewbox: innerBox, limit: 30, maxDistKm: primaryMax, category: 'hospital', radio: 'Emergency ER / 108', phone: '108 / Local ER'},
    {q: 'multispeciality', viewbox: outerBox, limit: 15, maxDistKm: primaryMax, category: 'hospital', radio: 'Emergency ER / 108', phone: '108 / Local ER'},
    {q: 'emergency', viewbox: outerBox, limit: 15, maxDistKm: primaryMax, category: 'hospital', radio: 'Emergency ER / 108', phone: '108 / Trauma'},
    {q: 'hospital', viewbox: outerBox, limit: 35, maxDistKm: primaryMax, category: 'hospital', radio: 'Emergency ER / 108', phone: '108 / Local ER'},
    {q: 'police station', viewbox: outerBox, limit: 15, maxDistKm: primaryMax, category: 'police_station', radio: 'Police Control / 112', phone: '112 / Local Police'},
    {q: 'fire station', viewbox: outerBox, limit: 15, maxDistKm: primaryMax, category: 'rescue_station', radio: 'Fire & Rescue / 101', phone: '101 / SAR Control'},
  ]);

  // Progressive regional expansion (up to 45 km, then 100 km) for any critical category missing nearby
  for (const wideKm of [45, 100]) {
    const missingHosp = !candidates.some((c) => c.station.category === 'hospital');
    const missingPolice = !candidates.some((c) => c.station.category === 'police_station');
    const missingFire = !candidates.some((c) => c.station.category === 'rescue_station');
    if (!missingHosp && !missingPolice && !missingFire) break;
    if (wideKm <= clampedRadiusKm) continue;

    const wideBox = buildViewbox(wideKm);
    const expansionQueries: StationQuery[] = [];
    if (missingHosp) {
      expansionQueries.push({
        q: 'hospital',
        viewbox: wideBox,
        limit: 12,
        maxDistKm: wideKm,
        category: 'hospital',
        radio: 'Emergency ER / 108',
        phone: '108 / Local ER',
      });
    }
    if (missingPolice) {
      expansionQueries.push({
        q: 'police station',
        viewbox: wideBox,
        limit: 10,
        maxDistKm: wideKm,
        category: 'police_station',
        radio: 'Police Control / 112',
        phone: '112 / Local Police',
      });
    }
    if (missingFire) {
      expansionQueries.push(
        {
          q: 'fire station',
          viewbox: wideBox,
          limit: 10,
          maxDistKm: wideKm,
          category: 'rescue_station',
          radio: 'Fire & Rescue / 101',
          phone: '101 / SAR Control',
        },
        {
          q: 'fire brigade',
          viewbox: wideBox,
          limit: 6,
          maxDistKm: wideKm,
          category: 'rescue_station',
          radio: 'Fire & Rescue / 101',
          phone: '101 / SAR Control',
        }
      );
    }
    await runBatch(expansionQueries, 6);
  }

  candidates.sort((a, b) => a.distanceKm - b.distanceKm);

  // Guarantee the closest station of each category is always preserved even if >55 hospitals exist
  const ensured: Array<{station: AuthorityStation; distanceKm: number}> = [];
  const ensuredIds = new Set<string>();
  for (const cat of ['hospital', 'police_station', 'rescue_station'] as const) {
    const first = candidates.find((c) => c.station.category === cat);
    if (first && !ensuredIds.has(first.station.id)) {
      ensured.push(first);
      ensuredIds.add(first.station.id);
    }
  }
  for (const c of candidates) {
    if (ensured.length >= 55) break;
    if (!ensuredIds.has(c.station.id)) {
      ensured.push(c);
      ensuredIds.add(c.station.id);
    }
  }
  ensured.sort((a, b) => a.distanceKm - b.distanceKm);

  const found = ensured.map((c) => c.station);
  stationCache.set(key, {expiresAt: Date.now() + 10 * 60_000, data: found});
  return found;
}

export async function geocodeLocality(
  query: string
): Promise<Array<{name: string; displayName: string; lat: number; lng: number}>> {
  const clean = query.trim();
  if (!clean) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(clean)}&limit=5&addressdetails=1`;
  const res = await fetch(url, {
    headers: {'User-Agent': USER_AGENT, Accept: 'application/json'},
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return [];
  const rows = (await res.json()) as NominatimRow[];
  return rows
    .map((r) => ({
      name: r.display_name.split(',')[0].trim() || clean,
      displayName: r.display_name,
      lat: Number(r.lat),
      lng: Number(r.lon),
    }))
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
}

export async function searchNamedEmergencyPlaces(
  query: string,
  nearLat: number,
  nearLng: number
): Promise<Array<{name: string; address: string; lat: number; lng: number; distanceKm: number; category: StationCategory}>> {
  const clean = query.trim();
  if (!clean) return [];
  const delta = 0.25;
  const viewbox = `${(nearLng - delta).toFixed(4)},${(nearLat + delta).toFixed(4)},${(nearLng + delta).toFixed(4)},${(nearLat - delta).toFixed(4)}`;

  const [nomRes, photonRes] = await Promise.allSettled([
    fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(clean)}&viewbox=${viewbox}&bounded=1&limit=8`,
      {headers: {'User-Agent': USER_AGENT, Accept: 'application/json'}, signal: AbortSignal.timeout(5500)}
    ),
    fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&lat=${nearLat}&lon=${nearLng}&limit=8`,
      {headers: {'User-Agent': USER_AGENT, Accept: 'application/json'}, signal: AbortSignal.timeout(5500)}
    ),
  ]);

  const out: Array<{name: string; address: string; lat: number; lng: number; distanceKm: number; category: StationCategory}> = [];
  const seen = new Set<string>();

  if (nomRes.status === 'fulfilled' && nomRes.value.ok) {
    const rows = (await nomRes.value.json()) as NominatimRow[];
    for (const r of rows) {
      const lat = Number(r.lat);
      const lng = Number(r.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const distKm = Number(haversineKm(nearLat, nearLng, lat, lng).toFixed(2));
      if (distKm > 40) continue;
      const name = r.display_name.split(',')[0].trim();
      const key = `${name.toLowerCase()}-${lat.toFixed(3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const lower = `${name} ${r.type || ''}`.toLowerCase();
      const category: StationCategory = lower.includes('police')
        ? 'police_station'
        : lower.includes('fire') || lower.includes('rescue')
        ? 'rescue_station'
        : 'hospital';
      out.push({
        name,
        address: formatOsmAddress(r.display_name, name),
        lat,
        lng,
        distanceKm: distKm,
        category,
      });
    }
  }

  if (photonRes.status === 'fulfilled' && photonRes.value.ok) {
    const pj = (await photonRes.value.json()) as {
      features?: Array<{
        geometry?: {coordinates?: [number, number]};
        properties?: {name?: string; street?: string; city?: string; state?: string; osm_value?: string};
      }>;
    };
    for (const f of pj.features ?? []) {
      const coords = f.geometry?.coordinates;
      const name = f.properties?.name?.trim();
      if (!coords || coords.length < 2 || !name) continue;
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      const distKm = Number(haversineKm(nearLat, nearLng, lat, lng).toFixed(2));
      if (distKm > 40) continue;
      const key = `${name.toLowerCase()}-${lat.toFixed(3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const addressParts = [f.properties?.street, f.properties?.city, f.properties?.state].filter(Boolean);
      const lower = `${name} ${f.properties?.osm_value || ''}`.toLowerCase();
      const category: StationCategory = lower.includes('police')
        ? 'police_station'
        : lower.includes('fire') || lower.includes('rescue')
        ? 'rescue_station'
        : 'hospital';
      out.push({
        name,
        address: addressParts.join(', ') || 'Near your coordinates',
        lat,
        lng,
        distanceKm: distKm,
        category,
      });
    }
  }

  out.sort((a, b) => a.distanceKm - b.distanceKm);
  return out.slice(0, 10);
}
