import type {DistressSeverity, GpsBreadcrumb, HazardType} from '../types/rescue.ts';

const HAZARD_TO_CODE: Record<HazardType, number> = {
  maritime: 0,
  cyclone: 1,
  flood: 2,
  earthquake: 3,
};

const CODE_TO_HAZARD: HazardType[] = ['maritime', 'cyclone', 'flood', 'earthquake'];

const SEVERITY_TO_CODE: Record<DistressSeverity, number> = {
  critical: 0,
  urgent: 1,
  medical: 2,
  vessel_adrift: 3,
};

const CODE_TO_SEVERITY: DistressSeverity[] = ['critical', 'urgent', 'medical', 'vessel_adrift'];

export function computeCrc16Ccitt(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc & 0xffff;
}

export interface EncodedSatelliteFrame {
  hex: string;
  byteLength: number;
  crc16: string;
}

/**
 * Packs an emergency SOS payload into a compact 16-byte LEO Satellite Burst frame:
 * [0] Magic 0xB1
 * [1] Version (high nibble 1) + Flags (low nibble: hazard[2b] | severity[2b])
 * [2..5] Latitude * 1_000_000 (int32 BE)
 * [6..9] Longitude * 1_000_000 (int32 BE)
 * [10] People Count (uint8, 1-255)
 * [11] Battery % (uint8, 0-100)
 * [12..13] Sequence / Epoch minutes mod 65535 (uint16 BE)
 * [14..15] CRC-16/CCITT (uint16 BE)
 */
export function encodeSatelliteFrame(params: {
  lat: number;
  lng: number;
  hazard: HazardType;
  severity: DistressSeverity;
  peopleCount: number;
  batteryPct: number;
  seq?: number;
}): EncodedSatelliteFrame {
  const buf = new Uint8Array(16);
  const view = new DataView(buf.buffer);

  const clampedLat = Math.max(-90, Math.min(90, params.lat));
  const clampedLng = Math.max(-180, Math.min(180, params.lng));
  const hazardCode = HAZARD_TO_CODE[params.hazard] ?? 0;
  const severityCode = SEVERITY_TO_CODE[params.severity] ?? 0;
  const flags = ((hazardCode & 0x03) << 2) | (severityCode & 0x03);
  const seq = (params.seq ?? Math.floor(Date.now() / 60000)) & 0xffff;

  buf[0] = 0xb1;
  buf[1] = 0x10 | (flags & 0x0f);
  view.setInt32(2, Math.round(clampedLat * 1_000_000), false);
  view.setInt32(6, Math.round(clampedLng * 1_000_000), false);
  buf[10] = Math.max(1, Math.min(255, Math.round(params.peopleCount)));
  buf[11] = Math.max(0, Math.min(100, Math.round(params.batteryPct)));
  view.setUint16(12, seq, false);

  const crc = computeCrc16Ccitt(buf.subarray(0, 14));
  view.setUint16(14, crc, false);

  const hex = Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');

  return {
    hex,
    byteLength: 16,
    crc16: crc.toString(16).padStart(4, '0').toUpperCase(),
  };
}

export interface DecodedSatelliteFrame {
  valid: boolean;
  crcValid: boolean;
  error?: string;
  lat: number;
  lng: number;
  hazard: HazardType;
  severity: DistressSeverity;
  peopleCount: number;
  batteryPct: number;
  seq: number;
}

export function decodeSatelliteFrame(hexInput: string): DecodedSatelliteFrame {
  const cleaned = hexInput.replace(/[^0-9a-fA-F]/g, '');
  if (cleaned.length !== 32) {
    return {
      valid: false,
      crcValid: false,
      error: `Expected 32 hex characters (16 bytes), received ${cleaned.length}.`,
      lat: 0,
      lng: 0,
      hazard: 'maritime',
      severity: 'critical',
      peopleCount: 1,
      batteryPct: 0,
      seq: 0,
    };
  }

  const buf = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    buf[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }

  if (buf[0] !== 0xb1) {
    return {
      valid: false,
      crcValid: false,
      error: 'Invalid frame header magic byte (expected 0xB1).',
      lat: 0,
      lng: 0,
      hazard: 'maritime',
      severity: 'critical',
      peopleCount: 1,
      batteryPct: 0,
      seq: 0,
    };
  }

  const view = new DataView(buf.buffer);
  const expectedCrc = computeCrc16Ccitt(buf.subarray(0, 14));
  const actualCrc = view.getUint16(14, false);
  const crcValid = expectedCrc === actualCrc;

  const flags = buf[1] & 0x0f;
  const hazardCode = (flags >> 2) & 0x03;
  const severityCode = flags & 0x03;

  const lat = view.getInt32(2, false) / 1_000_000;
  const lng = view.getInt32(6, false) / 1_000_000;

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return {
      valid: false,
      crcValid,
      error: 'Decoded coordinates out of WGS-84 bounds.',
      lat: 0,
      lng: 0,
      hazard: 'maritime',
      severity: 'critical',
      peopleCount: 1,
      batteryPct: 0,
      seq: 0,
    };
  }

  return {
    valid: crcValid,
    crcValid,
    error: crcValid ? undefined : 'CRC-16 checksum mismatch.',
    lat,
    lng,
    hazard: CODE_TO_HAZARD[hazardCode] ?? 'maritime',
    severity: CODE_TO_SEVERITY[severityCode] ?? 'critical',
    peopleCount: buf[10],
    batteryPct: buf[11],
    seq: view.getUint16(12, false),
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function kmToNauticalMiles(km: number): number {
  return km * 0.539957;
}

export function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (Math.round(toDeg(Math.atan2(y, x))) + 360) % 360;
}

export function formatCoord(value: number, axis: 'lat' | 'lng'): string {
  const hemi = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  return `${Math.abs(value).toFixed(4)}° ${hemi}`;
}

export interface SatellitePassStatus {
  constellation: 'LEO-Burst-A' | 'LEO-Burst-B' | 'COSPAS-406';
  inWindow: boolean;
  elevationDeg: number;
  azimuthDeg: number;
  snrDb: number;
  nextPassSeconds: number;
}

export function computeSatellitePass(lat: number, lng: number, nowMs: number = Date.now()): SatellitePassStatus {
  // Deterministic orbital phase model based on observer coordinates and UTC time
  const phaseSec = (nowMs / 1000 + Math.abs(lat * 13 + lng * 7)) % 420; // 7-min pass cadence
  const inWindow = phaseSec < 290;
  const normalized = inWindow ? Math.sin((phaseSec / 290) * Math.PI) : 0;
  const elevationDeg = inWindow ? Math.round(14 + normalized * 68) : Math.round(4 + (phaseSec % 8));
  const azimuthDeg = Math.round(((phaseSec * 0.85 + Math.abs(lng)) % 360));
  const snrDb = inWindow ? Number((9.5 + normalized * 11.2).toFixed(1)) : 2.1;
  const nextPassSeconds = inWindow ? 0 : Math.max(1, Math.round(420 - phaseSec));
  const constellations: Array<'LEO-Burst-A' | 'LEO-Burst-B' | 'COSPAS-406'> = [
    'LEO-Burst-A',
    'LEO-Burst-B',
    'COSPAS-406',
  ];
  const constellation = constellations[Math.floor(nowMs / 420000) % constellations.length];

  return {
    constellation,
    inWindow,
    elevationDeg,
    azimuthDeg,
    snrDb,
    nextPassSeconds,
  };
}

export function buildGpxExport(callsign: string, breadcrumbs: GpsBreadcrumb[]): string {
  const trkpts = breadcrumbs
    .map(
      (pt) =>
        `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}">\n        <time>${pt.timestamp}</time>\n        <hdop>${(pt.accuracyMeters / 5).toFixed(1)}</hdop>\n      </trkpt>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="ResQnexus Offline GPS" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${callsign.replace(/[<>&]/g, '')} Distress Track</name>
    <time>${new Date().toISOString()}</time>
  </metadata>
  <trk>
    <name>${callsign.replace(/[<>&]/g, '')}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
}

export function projectDestination(
  lat: number,
  lng: number,
  bearingDeg: number,
  distanceKm: number
): {lat: number; lng: number} {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const brng = toRad(bearingDeg);
  const lat1 = toRad(lat);
  const lng1 = toRad(lng);
  const dR = distanceKm / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(dR) + Math.cos(lat1) * Math.sin(dR) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(dR) * Math.cos(lat1),
      Math.cos(dR) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: Number(toDeg(lat2).toFixed(6)),
    lng: Number(toDeg(lng2).toFixed(6)),
  };
}

export interface DriftProjection {
  bearingDeg: number;
  speedKnots: number;
  projected1h: {lat: number; lng: number};
  projected3h: {lat: number; lng: number};
  conePolygon: Array<{lat: number; lng: number}>;
}

export function computeDriftProjection(breadcrumbs: GpsBreadcrumb[]): DriftProjection | null {
  if (!breadcrumbs || breadcrumbs.length < 2) return null;
  const prev = breadcrumbs[breadcrumbs.length - 2];
  const curr = breadcrumbs[breadcrumbs.length - 1];
  const distKm = haversineKm(prev.lat, prev.lng, curr.lat, curr.lng);
  if (distKm < 0.05) return null;

  const dtHours = Math.max(
    0.05,
    (new Date(curr.timestamp).getTime() - new Date(prev.timestamp).getTime()) / 3_600_000
  );
  const speedKmH = Math.min(25, distKm / dtHours);
  const speedKnots = Number((speedKmH * 0.539957).toFixed(1));
  const bearingDeg = computeBearingDeg(prev.lat, prev.lng, curr.lat, curr.lng);

  const projected1h = projectDestination(curr.lat, curr.lng, bearingDeg, speedKmH);
  const projected3h = projectDestination(curr.lat, curr.lng, bearingDeg, speedKmH * 3);
  const leftEdge = projectDestination(curr.lat, curr.lng, (bearingDeg - 20 + 360) % 360, speedKmH * 3.15);
  const rightEdge = projectDestination(curr.lat, curr.lng, (bearingDeg + 20) % 360, speedKmH * 3.15);

  return {
    bearingDeg,
    speedKnots,
    projected1h,
    projected3h,
    conePolygon: [
      {lat: curr.lat, lng: curr.lng},
      leftEdge,
      projected3h,
      rightEdge,
    ],
  };
}

