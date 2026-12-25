import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Download, HardDrive, Map as MapIcon, StopCircle, Trash2} from 'lucide-react';
import {
  COASTAL_REGION_PRESETS,
  deleteTilePack,
  downloadTilePack,
  enumeratePackUrls,
  latLngToTile,
  loadCachedTileDataUrl,
  loadStoredTilePacks,
  type StoredTilePack,
} from '../lib/offlineTilePack.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';

interface OfflineMapDownloaderProps {
  currentFix: CurrentFix;
  isOnline: boolean;
}

export const OfflineMapDownloader: React.FC<OfflineMapDownloaderProps> = ({
  currentFix,
  isOnline,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('custom-gps');
  const [minZoom, setMinZoom] = useState(8);
  const [maxZoom, setMaxZoom] = useState(10);
  const [includeSeamarks, setIncludeSeamarks] = useState(true);
  const [packs, setPacks] = useState<StoredTilePack[]>(() => loadStoredTilePacks());
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{done: number; total: number; bytes: number; failed: number} | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewPack, setPreviewPack] = useState<StoredTilePack | null>(null);
  const [previewTiles, setPreviewTiles] = useState<Array<{key: string; url: string; seamarkUrl?: string}>>([]);
  const abortRef = useRef<AbortController | null>(null);

  const activeBounds = useMemo(() => {
    if (selectedPresetId === 'custom-gps') {
      return {
        id: `gps-${currentFix.lat.toFixed(1)}-${currentFix.lng.toFixed(1)}`,
        name: `Around My GPS (${currentFix.lat.toFixed(2)}, ${currentFix.lng.toFixed(2)})`,
        minLat: Math.max(-80, currentFix.lat - 0.35),
        maxLat: Math.min(80, currentFix.lat + 0.35),
        minLng: Math.max(-180, currentFix.lng - 0.35),
        maxLng: Math.min(180, currentFix.lng + 0.35),
      };
    }
    const preset = COASTAL_REGION_PRESETS.find((p) => p.id === selectedPresetId) ?? COASTAL_REGION_PRESETS[0];
    return {
      id: preset.id,
      name: preset.name,
      minLat: preset.minLat,
      maxLat: preset.maxLat,
      minLng: preset.minLng,
      maxLng: preset.maxLng,
    };
  }, [currentFix.lat, currentFix.lng, selectedPresetId]);

  const estimatedTiles = useMemo(
    () => Math.min(600, enumeratePackUrls(activeBounds, minZoom, maxZoom, includeSeamarks).length),
    [activeBounds, includeSeamarks, maxZoom, minZoom]
  );

  const totalCachedMb = useMemo(
    () => (packs.reduce((sum, p) => sum + p.bytesEstimated, 0) / (1024 * 1024)).toFixed(2),
    [packs]
  );

  useEffect(() => {
    if (!previewPack) return;
    let active = true;
    const urlsToRevoke: string[] = [];
    const midLat = (previewPack.minLat + previewPack.maxLat) / 2;
    const midLng = (previewPack.minLng + previewPack.maxLng) / 2;
    const z = Math.min(previewPack.maxZoom, Math.max(previewPack.minZoom, 9));
    const center = latLngToTile(midLat, midLng, z);

    void (async () => {
      const tiles: Array<{key: string; url: string; seamarkUrl?: string}> = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const base = await loadCachedTileDataUrl(z, center.x + dx, center.y + dy, false);
          const sea = previewPack.includeSeamarks
            ? await loadCachedTileDataUrl(z, center.x + dx, center.y + dy, true)
            : null;
          if (base) {
            urlsToRevoke.push(base);
            if (sea) urlsToRevoke.push(sea);
            tiles.push({key: `${z}-${center.x + dx}-${center.y + dy}`, url: base, seamarkUrl: sea || undefined});
          }
        }
      }
      if (active) setPreviewTiles(tiles);
    })();

    return () => {
      active = false;
      for (const u of urlsToRevoke) URL.revokeObjectURL(u);
    };
  }, [previewPack]);

  const handleDownload = async () => {
    setDownloading(true);
    setNotice(null);
    setProgress({done: 0, total: estimatedTiles, bytes: 0, failed: 0});
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const pack = await downloadTilePack({
        ...activeBounds,
        minZoom,
        maxZoom,
        includeSeamarks,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setPacks(loadStoredTilePacks());
      setPreviewPack(pack);
      setNotice(
        `Saved ${pack.tileCount} real map tiles (${(pack.bytesEstimated / (1024 * 1024)).toFixed(2)} MB) for "${pack.name}" into browser Cache Storage.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Tile download failed.');
    } finally {
      setDownloading(false);
      abortRef.current = null;
    }
  };

  const handleDelete = async (pack: StoredTilePack) => {
    await deleteTilePack(pack);
    setPacks(loadStoredTilePacks());
    if (previewPack?.id === pack.id) {
      setPreviewPack(null);
      setPreviewTiles([]);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Enhanced Offline Coastal Map Packs
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Downloads real OpenStreetMap base tiles and optional OpenSeaMap nautical seamarks straight into browser Cache Storage for zero-signal viewing offshore.
          </p>
        </div>
        <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
          {packs.length} pack(s) · {totalCachedMb} MB cached
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 space-y-4">
          <div>
            <label htmlFor="tile-region" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Coastal Region to Cache
            </label>
            <select
              id="tile-region"
              value={selectedPresetId}
              onChange={(e) => setSelectedPresetId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="custom-gps">
                Around My Live GPS ({currentFix.lat.toFixed(2)}, {currentFix.lng.toFixed(2)})
              </option>
              {COASTAL_REGION_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.description}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tile-zmin" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Min Zoom
              </label>
              <select
                id="tile-zmin"
                value={minZoom}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMinZoom(v);
                  if (v > maxZoom) setMaxZoom(v);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {[7, 8, 9, 10].map((z) => (
                  <option key={z} value={z}>z{z}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tile-zmax" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Max Zoom
              </label>
              <select
                id="tile-zmax"
                value={maxZoom}
                onChange={(e) => setMaxZoom(Math.max(minZoom, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {[8, 9, 10, 11, 12].map((z) => (
                  <option key={z} value={z}>z{z}</option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSeamarks}
              onChange={(e) => setIncludeSeamarks(e.target.checked)}
              className="accent-emerald-600"
            />
            Include OpenSeaMap buoys, lighthouses &amp; seamarks overlay
          </label>

          <div className="text-xs font-mono text-slate-500">
            Estimated pack: {estimatedTiles} tile requests (~{((estimatedTiles * 14) / 1024).toFixed(1)} MB max)
          </div>

          {progress && (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`}}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                {progress.done}/{progress.total} tiles · {(progress.bytes / (1024 * 1024)).toFixed(2)} MB
                {progress.failed > 0 ? ` · ${progress.failed} skipped` : ''}
              </div>
            </div>
          )}

          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              {notice}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {!downloading ? (
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => void handleDownload()}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {isOnline ? 'Download Offline Map Pack' : 'Connect to Download Maps'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
              >
                <StopCircle className="h-4 w-4" />
                Stop Download
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Saved Offline Map Packs ({packs.length})
          </h3>
          {packs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No coastal map packs saved yet. Download a region before leaving harbor so charts remain readable without signal.
            </p>
          ) : (
            <div className="space-y-2.5">
              {packs.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-slate-900 dark:text-white">{p.name}</div>
                    <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                      z{p.minZoom}–z{p.maxZoom} · {p.tileCount} tiles · {(p.bytesEstimated / (1024 * 1024)).toFixed(2)} MB
                      {p.includeSeamarks ? ' · +Seamarks' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewPack(p)}
                      className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
                    >
                      <MapIcon className="h-3 w-3" />
                      View Offline
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(p)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600 hover:text-red-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {previewPack && previewTiles.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Offline Cache Preview: {previewPack.name} (3×3 Cached Tiles)
              </div>
              <div className="grid grid-cols-3 gap-0 w-full max-w-[300px] overflow-hidden rounded-lg border border-slate-300 dark:border-slate-700">
                {previewTiles.map((tile) => (
                  <div key={tile.key} className="relative aspect-square bg-slate-200 dark:bg-slate-800">
                    <img src={tile.url} alt="" className="h-full w-full object-cover" />
                    {tile.seamarkUrl && (
                      <img src={tile.seamarkUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
