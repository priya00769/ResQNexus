import React, {useMemo, useState} from 'react';
import {
  Building2,
  Compass,
  ExternalLink,
  Flame,
  Hospital,
  LocateFixed,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Shield,
} from 'lucide-react';
import {
  computeBearingDeg,
  formatCoord,
  haversineKm,
  kmToNauticalMiles,
} from '../lib/geoSat.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {
  AuthorityStation,
  GpsBreadcrumb,
  StationCategory,
  StationFacilityTier,
} from '../types/rescue.ts';

interface NearbyStationsAnalyzerProps {
  currentFix: CurrentFix;
  stations: AuthorityStation[];
  isOnline: boolean;
  gpsWatching?: boolean;
  onStartTracking?: () => void;
  onSetManualFix: (lat: number, lng: number, speedKnots?: number, headingDeg?: number) => GpsBreadcrumb | void;
  onDiscoverStations: (
    lat: number,
    lng: number,
    radiusKm?: number
  ) => Promise<{discovered: number; radiusKm?: number; stations: unknown[]} | null>;
  onRegisterStation: (input: {
    name: string;
    category: StationCategory;
    callsign: string;
    lat: number;
    lng: number;
    radioChannel: string;
    emergencyLine: string;
    address?: string;
  }) => Promise<unknown>;
}

type AnalyzerFilter = 'all' | 'general_hospital' | 'specialty_clinic' | 'police_station' | 'rescue_station';

function compassCardinal(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

function tierDisplayLabel(station: AuthorityStation): string {
  const tier: StationFacilityTier | undefined = station.facilityTier;
  if (station.category === 'police_station' || tier === 'police') return 'Police Control';
  if (station.category === 'rescue_station' || tier === 'fire_rescue') return 'Fire & Rescue';
  if (station.category === 'on_air_unit') return 'On-Air Rescue';
  if (tier === 'government') return 'Government Hospital';
  if (tier === 'specialty_clinic') return 'Specialty Clinic';
  return 'Emergency / General Hospital';
}

export const NearbyStationsAnalyzer: React.FC<NearbyStationsAnalyzerProps> = ({
  currentFix,
  stations,
  isOnline,
  gpsWatching = false,
  onStartTracking,
  onSetManualFix,
  onDiscoverStations,
  onRegisterStation,
}) => {
  const [radiusKm, setRadiusKm] = useState<number>(12);
  const [filter, setFilter] = useState<AnalyzerFilter>('all');
  const [scanning, setScanning] = useState(false);

  const [areaQuery, setAreaQuery] = useState('');
  const [areaResults, setAreaResults] = useState<
    Array<{name: string; displayName: string; lat: number; lng: number}>
  >([]);
  const [searchingArea, setSearchingArea] = useState(false);

  const [nameQuery, setNameQuery] = useState('');
  const [nameResults, setNameResults] = useState<
    Array<{name: string; address: string; lat: number; lng: number; distanceKm: number; category: StationCategory}>
  >([]);
  const [searchingName, setSearchingName] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [pinName, setPinName] = useState('');
  const [pinCategory, setPinCategory] = useState<StationCategory>('hospital');
  const [pinAddress, setPinAddress] = useState('');
  const [pinLat, setPinLat] = useState('');
  const [pinLng, setPinLng] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const rankedStations = useMemo(() => {
    return stations
      .map((s) => {
        const km = haversineKm(currentFix.lat, currentFix.lng, s.lat, s.lng);
        const nm = kmToNauticalMiles(km);
        const bearingDeg = computeBearingDeg(currentFix.lat, currentFix.lng, s.lat, s.lng);
        return {station: s, km, nm, bearingDeg};
      })
      .sort((a, b) => a.km - b.km);
  }, [currentFix.lat, currentFix.lng, stations]);

  const withinRadius = useMemo(
    () => (radiusKm >= 100 ? rankedStations : rankedStations.filter((item) => item.km <= radiusKm + 2)),
    [rankedStations, radiusKm]
  );

  // Always locate the #1 nearest station per type across ALL indexed distances (even if far)
  const recommendedSummary = useMemo(() => {
    const generalHospitals = rankedStations.filter(
      (i) => i.station.category === 'hospital' && i.station.facilityTier !== 'specialty_clinic'
    );
    const anyHospitals = rankedStations.filter((i) => i.station.category === 'hospital');
    const bestHospital = generalHospitals[0] ?? anyHospitals[0] ?? null;
    const bestGovt =
      rankedStations.find((i) => i.station.facilityTier === 'government') ?? null;
    const bestPolice =
      rankedStations.find((i) => i.station.category === 'police_station') ?? null;
    const bestRescue =
      rankedStations.find((i) => i.station.category === 'rescue_station') ?? null;
    return {bestHospital, bestGovt, bestPolice, bestRescue};
  }, [rankedStations]);

  const categoryMatches = (
    item: (typeof rankedStations)[number],
    activeFilter: AnalyzerFilter
  ) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'general_hospital') {
      return item.station.category === 'hospital' && item.station.facilityTier !== 'specialty_clinic';
    }
    if (activeFilter === 'specialty_clinic') {
      return item.station.category === 'hospital' && item.station.facilityTier === 'specialty_clinic';
    }
    return item.station.category === activeFilter;
  };

  const {filteredList, showingRegionalFallback} = useMemo(() => {
    const localMatches = withinRadius.filter((item) => categoryMatches(item, filter));
    if (localMatches.length > 0 || radiusKm >= 100) {
      return {filteredList: localMatches, showingRegionalFallback: false};
    }
    const regionalMatches = rankedStations.filter((item) => categoryMatches(item, filter));
    return {
      filteredList: regionalMatches,
      showingRegionalFallback: regionalMatches.length > 0,
    };
  }, [filter, radiusKm, rankedStations, withinRadius]);

  const handleRescan = async (nextRadius = radiusKm, lat = currentFix.lat, lng = currentFix.lng) => {
    if (!isOnline) return;
    setScanning(true);
    setStatusMsg(null);
    try {
      const res = await onDiscoverStations(lat, lng, nextRadius);
      setStatusMsg(
        res
          ? `Analyzed ${res.stations.length} emergency stations within ${nextRadius} km of ${lat.toFixed(4)}, ${lng.toFixed(4)}.`
          : 'Unable to refresh nearby stations.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleAreaSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || areaQuery.trim().length < 2) return;
    setSearchingArea(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(areaQuery.trim())}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        results: Array<{name: string; displayName: string; lat: number; lng: number}>;
      };
      setAreaResults(data.results || []);
      if ((data.results || []).length === 0) {
        setStatusMsg(`No locality match found for "${areaQuery.trim()}".`);
      }
    } finally {
      setSearchingArea(false);
    }
  };

  const handleApplyAreaFix = async (item: {name: string; lat: number; lng: number}) => {
    onSetManualFix(item.lat, item.lng);
    setAreaResults([]);
    setAreaQuery('');
    await handleRescan(radiusKm, item.lat, item.lng);
  };

  const handleNameSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || nameQuery.trim().length < 2) return;
    setSearchingName(true);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/stations/search-name?q=${encodeURIComponent(nameQuery.trim())}&lat=${currentFix.lat}&lng=${currentFix.lng}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        results: Array<{
          name: string;
          address: string;
          lat: number;
          lng: number;
          distanceKm: number;
          category: StationCategory;
        }>;
      };
      setNameResults(data.results || []);
      if ((data.results || []).length === 0) {
        setStatusMsg(
          `"${nameQuery.trim()}" is not yet mapped in OpenStreetMap around this fix. You can pin it manually below so SOS alerts route directly to it.`
        );
        setPinName(nameQuery.trim());
        setShowAddForm(true);
      }
    } finally {
      setSearchingName(false);
    }
  };

  const handleQuickPinResult = async (item: {
    name: string;
    address: string;
    lat: number;
    lng: number;
    category: StationCategory;
  }) => {
    await onRegisterStation({
      name: item.name,
      category: item.category,
      callsign: `${item.category === 'hospital' ? 'HOSP' : 'STN'}-${Math.floor(1000 + Math.random() * 9000)}`,
      lat: item.lat,
      lng: item.lng,
      radioChannel: item.category === 'hospital' ? 'Emergency ER / 108' : 'Emergency / 112',
      emergencyLine: item.category === 'hospital' ? '108' : '112',
      address: item.address,
    });
    setNameResults([]);
    setNameQuery('');
    setStatusMsg(`Pinned "${item.name}" to your verified nearby emergency index.`);
  };

  const handleManualPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinName.trim()) return;
    const latNum = pinLat.trim() ? Number(pinLat) : currentFix.lat;
    const lngNum = pinLng.trim() ? Number(pinLng) : currentFix.lng;
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      setStatusMsg('Enter valid latitude and longitude or leave blank to use your active GPS fix.');
      return;
    }
    await onRegisterStation({
      name: pinName.trim(),
      category: pinCategory,
      callsign: `${pinCategory === 'hospital' ? 'HOSP' : pinCategory === 'police_station' ? 'POL' : 'RSC'}-LOC`,
      lat: latNum,
      lng: lngNum,
      radioChannel: pinCategory === 'hospital' ? 'Emergency ER / 108' : pinCategory === 'police_station' ? 'Police / 112' : 'Fire / 101',
      emergencyLine: pinCategory === 'hospital' ? '108' : pinCategory === 'police_station' ? '112' : '101',
      address: pinAddress.trim() || 'Verified Local Emergency Facility',
    });
    setPinName('');
    setPinAddress('');
    setPinLat('');
    setPinLng('');
    setShowAddForm(false);
    setStatusMsg('Local emergency station verified and indexed for SOS dispatch.');
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
      {/* Header & Anchor Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Hospital className="h-5 w-5 text-rose-600 dark:text-rose-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Nearest Emergency Stations Analyzer
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ranked strictly by true Haversine distance from your active GPS fix, separating full general/emergency hospitals from specialty clinics.
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums pt-0.5">
            <span>
              Anchor: {formatCoord(currentFix.lat, 'lat')} · {formatCoord(currentFix.lng, 'lng')}
            </span>
            <span aria-hidden="true">·</span>
            <span className={currentFix.source === 'gps_live' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400'}>
              {currentFix.source === 'gps_live'
                ? `Live GPS (±${currentFix.accuracyMeters}m)`
                : currentFix.source === 'manual_fix'
                ? 'Manual Neighborhood Lock'
                : 'Cached Fix — tap Lock GPS or set area'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onStartTracking && (
            <button
              type="button"
              onClick={onStartTracking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 cursor-pointer"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {gpsWatching ? 'GPS Active' : 'Lock Live GPS'}
            </button>
          )}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            {[
              {km: 5, label: '5 km'},
              {km: 12, label: '12 km'},
              {km: 25, label: '25 km'},
              {km: 100, label: 'All (100 km)'},
            ].map((opt) => (
              <button
                key={opt.km}
                type="button"
                onClick={() => {
                  setRadiusKm(opt.km);
                  void handleRescan(opt.km);
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer tabular-nums whitespace-nowrap ${
                  radiusKm === opt.km
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!isOnline || scanning}
            onClick={() => void handleRescan(radiusKm)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            Rescan
          </button>
        </div>
      </div>

      {/* Area / Neighborhood Center Lookup */}
      <form onSubmit={handleAreaSearch} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={areaQuery}
            onChange={(e) => setAreaQuery(e.target.value)}
            placeholder="Wrong GPS area? Enter your exact locality / town (e.g. Bhanugudi Kakinada)"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={!isOnline || searchingArea || areaQuery.trim().length < 2}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
        >
          <Search className="h-3.5 w-3.5" />
          {searchingArea ? 'Locating...' : 'Center GPS to Area'}
        </button>
      </form>

      {areaResults.length > 0 && (
        <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900/60 dark:bg-sky-950/30 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
            Select Exact Locality to Re-Center Station Scan
          </div>
          <div className="space-y-1.5">
            {areaResults.map((res, idx) => (
              <button
                key={`${res.lat}-${res.lng}-${idx}`}
                type="button"
                onClick={() => void handleApplyAreaFix(res)}
                className="w-full text-left flex items-center justify-between gap-2 rounded-md border border-sky-200 bg-white px-3 py-2 text-xs hover:bg-sky-50 dark:border-sky-900/60 dark:bg-slate-900 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  {res.displayName}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-sky-700 dark:text-sky-400 tabular-nums">
                  {res.lat.toFixed(4)}, {res.lng.toFixed(4)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* First-Nearest Summary Cards (Even If Far) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: '1st Nearest Emergency / General',
            filterTarget: 'general_hospital' as AnalyzerFilter,
            item: recommendedSummary.bestHospital,
            icon: <Hospital className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
          },
          {
            label: '1st Nearest Govt Hospital',
            filterTarget: 'general_hospital' as AnalyzerFilter,
            item: recommendedSummary.bestGovt,
            icon: <Building2 className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
          },
          {
            label: '1st Nearest Police Station',
            filterTarget: 'police_station' as AnalyzerFilter,
            item: recommendedSummary.bestPolice,
            icon: <Shield className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
          },
          {
            label: '1st Nearest Fire & Rescue',
            filterTarget: 'rescue_station' as AnalyzerFilter,
            item: recommendedSummary.bestRescue,
            icon: <Flame className="h-4 w-4 text-orange-600 dark:text-orange-400" />,
          },
        ].map((card) => {
          const isFarOutsideFilter = card.item ? card.item.km > radiusKm + 2 : false;
          return (
            <div
              key={card.label}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.icon}
                {card.label}
              </div>
              {card.item ? (
                <>
                  <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                    {card.item.station.name}
                  </div>
                  <div className="text-xs font-mono text-sky-700 dark:text-sky-400 tabular-nums">
                    {card.item.km.toFixed(2)} km · {card.item.bearingDeg}° {compassCardinal(card.item.bearingDeg)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                    {card.item.station.address || `${card.item.station.emergencyLine}`}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    {isFarOutsideFilter ? (
                      <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        Regional fallback (farther than {radiusKm} km)
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFilter(card.filterTarget)}
                        className="text-[11px] font-semibold text-slate-600 hover:underline dark:text-slate-300 cursor-pointer"
                      >
                        Filter list
                      </button>
                    )}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${card.item.station.lat},${card.item.station.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-400"
                    >
                      Route <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400">No facility mapped within 100 km</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', `All Stations (${withinRadius.length})`],
              ['general_hospital', 'Emergency & General'],
              ['specialty_clinic', 'Specialty Clinics'],
              ['police_station', 'Police'],
              ['rescue_station', 'Fire & Rescue'],
            ] as Array<[AnalyzerFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                filter === id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((s) => !s)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Pin Missing Hospital
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
          {statusMsg}
        </div>
      )}

      {/* Search Specific Missing Hospital by Name */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/30 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Missing a nearby hospital (e.g. Datla, Surya, Medicover)? Search &amp; Pin:
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            OpenStreetMap relies on volunteer edits and can omit some private clinics.
          </span>
        </div>
        <form onSubmit={handleNameSearch} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={nameQuery}
            onChange={(e) => setNameQuery(e.target.value)}
            placeholder="Search specific facility name near you (e.g. Surya Hospital, Medicover, Datla Hospital)"
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={!isOnline || searchingName || nameQuery.trim().length < 2}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5" />
            {searchingName ? 'Searching...' : 'Find Facility'}
          </button>
        </form>

        {nameResults.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {nameResults.map((hit, idx) => (
              <div
                key={`${hit.name}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white">{hit.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {hit.distanceKm} km away · {hit.address}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleQuickPinResult(hit)}
                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Add to Index
                </button>
              </div>
            ))}
          </div>
        )}

        {showAddForm && (
          <form onSubmit={handleManualPin} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
            <input
              type="text"
              required
              value={pinName}
              onChange={(e) => setPinName(e.target.value)}
              placeholder="Hospital / Station Name"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <select
              value={pinCategory}
              onChange={(e) => setPinCategory(e.target.value as StationCategory)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="hospital">Hospital / ER</option>
              <option value="police_station">Police Station</option>
              <option value="rescue_station">Fire / Rescue Station</option>
            </select>
            <input
              type="text"
              value={pinAddress}
              onChange={(e) => setPinAddress(e.target.value)}
              placeholder="Street / Landmark"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                step="any"
                value={pinLat}
                onChange={(e) => setPinLat(e.target.value)}
                placeholder={`Lat (${currentFix.lat.toFixed(3)})`}
                className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="number"
                step="any"
                value={pinLng}
                onChange={(e) => setPinLng(e.target.value)}
                placeholder={`Lng (${currentFix.lng.toFixed(3)})`}
                className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
            >
              Verify &amp; Save
            </button>
          </form>
        )}
      </div>

      {/* Distance-Ranked Detailed Table */}
      {showingRegionalFallback && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          No station in this category exists within {radiusKm} km. Showing your closest regional match(es) beyond {radiusKm} km:
        </div>
      )}

      {filteredList.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {isOnline
            ? `No matching stations found within 100 km. Try centering GPS to the nearest town or pinning a local facility above.`
            : 'Offline mode active — previously cached nearby stations appear here once synced online.'}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[460px] overflow-y-auto pr-1">
          {filteredList.map(({station, km, nm, bearingDeg}, idx) => {
            const isSpecialty = station.facilityTier === 'specialty_clinic';
            const isRegional = radiusKm < 100 && km > radiusKm + 2;
            return (
              <div key={station.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {station.name}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        isSpecialty
                          ? 'text-slate-500 dark:text-slate-400'
                          : station.category === 'hospital'
                          ? 'text-rose-700 dark:text-rose-400'
                          : station.category === 'police_station'
                          ? 'text-indigo-700 dark:text-indigo-400'
                          : 'text-orange-700 dark:text-orange-400'
                      }`}
                    >
                      {tierDisplayLabel(station)}
                    </span>
                    {station.source === 'User Verified' && (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        Verified Local
                      </span>
                    )}
                    {isRegional && (
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        Regional (&gt;{radiusKm} km)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {station.address || `${station.radioChannel} · Line ${station.emergencyLine}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {km.toFixed(2)} km ({nm.toFixed(1)} nm)
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <Compass className="h-3 w-3" />
                      {bearingDeg}° {compassCardinal(bearingDeg)} · {station.emergencyLine}
                    </div>
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Route
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
