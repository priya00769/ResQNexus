export const OFFLINE_TILE_CACHE = 'resqnexus-offline-tiles-v1';
const PACK_REGISTRY_KEY = 'resqnexus.offlineTilePacks.v1';

export interface TileRegionPreset {
  id: string;
  name: string;
  description: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  defaultMinZoom: number;
  defaultMaxZoom: number;
}

export interface StoredTilePack {
  id: string;
  name: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  minZoom: number;
  maxZoom: number;
  includeSeamarks: boolean;
  tileCount: number;
  bytesEstimated: number;
  downloadedAt: string;
}

export const COASTAL_REGION_PRESETS: TileRegionPreset[] = [
  {
    id: 'chennai-coromandel',
    name: 'Chennai & Coromandel Coast',
    description: 'Kasimedu harbor, Pulicat to Mahabalipuram coastal waters',
    minLat: 12.6,
    maxLat: 13.5,
    minLng: 80.0,
    maxLng: 80.8,
    defaultMinZoom: 8,
    defaultMaxZoom: 11,
  },
  {
    id: 'visakhapatnam-andhra',
    name: 'Visakhapatnam & North Andhra',
    description: 'Vizag fishing harbor, Bheemili to Kakinada shelf',
    minLat: 16.9,
    maxLat: 18.0,
    minLng: 82.2,
    maxLng: 83.6,
    defaultMinZoom: 8,
    defaultMaxZoom: 11,
  },
  {
    id: 'kochi-kerala',
    name: 'Kochi & Central Kerala',
    description: 'Cochin port, Munambam & Alappuzha fishing corridors',
    minLat: 9.4,
    maxLat: 10.3,
    minLng: 75.8,
    maxLng: 76.5,
    defaultMinZoom: 8,
    defaultMaxZoom: 11,
  },
  {
    id: 'mumbai-konkan',
    name: 'Mumbai & Konkan Coast',
    description: 'Sassoon Dock, Alibaug & offshore approaches',
    minLat: 18.5,
    maxLat: 19.4,
    minLng: 72.4,
    maxLng: 73.1,
    defaultMinZoom: 8,
    defaultMaxZoom: 11,
  },
];

export function latLngToTile(lat: number, lng: number, zoom: number): {x: number; y: number} {
  const n = 2 ** zoom;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

export function enumeratePackUrls(
  bounds: {minLat: number; maxLat: number; minLng: number; maxLng: number},
  minZoom: number,
  maxZoom: number,
  includeSeamarks: boolean
): string[] {
  const urls: string[] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const nw = latLngToTile(bounds.maxLat, bounds.minLng, z);
    const se = latLngToTile(bounds.minLat, bounds.maxLng, z);
    for (let x = nw.x; x <= se.x; x++) {
      for (let y = nw.y; y <= se.y; y++) {
        urls.push(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`);
        if (includeSeamarks) {
          urls.push(`https://tiles.openseamap.org/seamark/${z}/${x}/${y}.png`);
        }
      }
    }
  }
  return urls;
}

export function loadStoredTilePacks(): StoredTilePack[] {
  try {
    const raw = localStorage.getItem(PACK_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredTilePacks(packs: StoredTilePack[]): void {
  try {
    localStorage.setItem(PACK_REGISTRY_KEY, JSON.stringify(packs));
  } catch {
    // Ignore storage quota issues
  }
}

export async function downloadTilePack(params: {
  id: string;
  name: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  minZoom: number;
  maxZoom: number;
  includeSeamarks: boolean;
  signal?: AbortSignal;
  onProgress?: (info: {done: number; total: number; bytes: number; failed: number}) => void;
}): Promise<StoredTilePack> {
  if (typeof caches === 'undefined') {
    throw new Error('Browser Cache Storage is unavailable in this environment.');
  }

  const urls = enumeratePackUrls(
    {minLat: params.minLat, maxLat: params.maxLat, minLng: params.minLng, maxLng: params.maxLng},
    params.minZoom,
    params.maxZoom,
    params.includeSeamarks
  );

  // Guard against accidental massive downloads exceeding polite tile policy
  const capped = urls.slice(0, 600);
  const cache = await caches.open(OFFLINE_TILE_CACHE);
  let done = 0;
  let failed = 0;
  let bytes = 0;

  for (const url of capped) {
    if (params.signal?.aborted) break;
    try {
      const existing = await cache.match(url);
      if (existing) {
        const buf = await existing.clone().arrayBuffer();
        bytes += buf.byteLength;
      } else {
        const res = await fetch(url, {mode: 'cors', signal: params.signal});
        if (res.ok) {
          const clone = res.clone();
          const buf = await clone.arrayBuffer();
          bytes += buf.byteLength;
          await cache.put(url, res);
        } else {
          failed += 1;
        }
      }
    } catch {
      failed += 1;
    }
    done += 1;
    params.onProgress?.({done, total: capped.length, bytes, failed});
  }

  const pack: StoredTilePack = {
    id: params.id,
    name: params.name,
    minLat: params.minLat,
    maxLat: params.maxLat,
    minLng: params.minLng,
    maxLng: params.maxLng,
    minZoom: params.minZoom,
    maxZoom: params.maxZoom,
    includeSeamarks: params.includeSeamarks,
    tileCount: Math.max(0, done - failed),
    bytesEstimated: bytes,
    downloadedAt: new Date().toISOString(),
  };

  const prev = loadStoredTilePacks().filter((p) => p.id !== pack.id);
  saveStoredTilePacks([pack, ...prev]);
  return pack;
}

export async function deleteTilePack(pack: StoredTilePack): Promise<void> {
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(OFFLINE_TILE_CACHE);
    const urls = enumeratePackUrls(
      {minLat: pack.minLat, maxLat: pack.maxLat, minLng: pack.minLng, maxLng: pack.maxLng},
      pack.minZoom,
      pack.maxZoom,
      pack.includeSeamarks
    );
    for (const url of urls.slice(0, 600)) {
      await cache.delete(url);
    }
  }
  const next = loadStoredTilePacks().filter((p) => p.id !== pack.id);
  saveStoredTilePacks(next);
}

export async function loadCachedTileDataUrl(z: number, x: number, y: number, seamark = false): Promise<string | null> {
  if (typeof caches === 'undefined') return null;
  const cache = await caches.open(OFFLINE_TILE_CACHE);
  const url = seamark
    ? `https://tiles.openseamap.org/seamark/${z}/${x}/${y}.png`
    : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  const match = await cache.match(url);
  if (!match) return null;
  const blob = await match.blob();
  return URL.createObjectURL(blob);
}
