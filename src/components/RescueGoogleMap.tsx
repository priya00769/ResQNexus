import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import {Layers} from 'lucide-react';
import {
  computeBearingDeg,
  computeDriftProjection,
  formatCoord,
  haversineKm,
  kmToNauticalMiles,
} from '../lib/geoSat.ts';
import type {
  AuthorityStation,
  ComplaintRecord,
  DistressBeacon,
  GpsBreadcrumb,
  RescuerUnit,
  SafeHaven,
  StationCategory,
} from '../types/rescue.ts';

interface RescueGoogleMapProps {
  apiKey: string;
  beacons: DistressBeacon[];
  complaints?: ComplaintRecord[];
  rescuers: RescuerUnit[];
  safeHavens: SafeHaven[];
  stations?: AuthorityStation[];
  selectedBeaconId: string | null;
  onSelectBeacon: (id: string) => void;
  userFix: {lat: number; lng: number};
  localBreadcrumbs: GpsBreadcrumb[];
}

const STATION_PIN_COLOR: Record<StationCategory, string> = {
  hospital: '#e11d48',
  police_station: '#4f46e5',
  rescue_station: '#ea580c',
  on_air_unit: '#06b6d4',
};

type AdvancedMarkerInstance = google.maps.marker.AdvancedMarkerElement;

interface BeaconMarkerItemProps {
  beacon: DistressBeacon;
  isSelected: boolean;
  onSelect: (id: string, marker: AdvancedMarkerInstance) => void;
}

const BeaconMarkerItem: React.FC<BeaconMarkerItemProps> = ({beacon, isSelected, onSelect}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const background =
    beacon.status === 'rescued'
      ? '#059669'
      : beacon.severity === 'critical'
      ? '#dc2626'
      : '#d97706';

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{lat: beacon.lat, lng: beacon.lng}}
      zIndex={isSelected ? 1000 : beacon.severity === 'critical' ? 500 : 200}
      title={`${beacon.callsign} (${beacon.hazard})`}
      onClick={() => {
        if (marker) {
          onSelect(beacon.id, marker);
        }
      }}
    >
      <Pin
        background={background}
        borderColor={isSelected ? '#ffffff' : '#0f172a'}
        glyphColor="#ffffff"
        scale={isSelected ? 1.2 : 1.0}
      />
    </AdvancedMarker>
  );
};

const TrailAndInterceptOverlay: React.FC<{
  selectedBeacon: DistressBeacon | null;
  rescuers: RescuerUnit[];
  localBreadcrumbs: GpsBreadcrumb[];
}> = ({selectedBeacon, rescuers, localBreadcrumbs}) => {
  const map = useMap();
  const driftPolylineRef = useRef<google.maps.Polyline | null>(null);
  const interceptPolylineRef = useRef<google.maps.Polyline | null>(null);
  const driftConeRef = useRef<google.maps.Polygon | null>(null);

  useEffect(() => {
    if (!map) return;

    if (driftPolylineRef.current) {
      driftPolylineRef.current.setMap(null);
      driftPolylineRef.current = null;
    }
    if (interceptPolylineRef.current) {
      interceptPolylineRef.current.setMap(null);
      interceptPolylineRef.current = null;
    }
    if (driftConeRef.current) {
      driftConeRef.current.setMap(null);
      driftConeRef.current = null;
    }

    const trail =
      selectedBeacon?.breadcrumbs?.length
        ? selectedBeacon.breadcrumbs
        : localBreadcrumbs;

    if (trail.length > 1) {
      driftPolylineRef.current = new google.maps.Polyline({
        path: trail.map((pt) => ({lat: pt.lat, lng: pt.lng})),
        geodesic: true,
        strokeColor: '#f59e0b',
        strokeOpacity: 0.9,
        strokeWeight: 3,
        map,
      });

      const drift = computeDriftProjection(trail);
      if (drift) {
        driftConeRef.current = new google.maps.Polygon({
          paths: drift.conePolygon,
          strokeColor: '#f59e0b',
          strokeOpacity: 0.75,
          strokeWeight: 1.5,
          fillColor: '#f59e0b',
          fillOpacity: 0.16,
          map,
        });
      }
    }

    if (selectedBeacon?.assignedRescuerId) {
      const unit = rescuers.find((r) => r.id === selectedBeacon.assignedRescuerId);
      if (unit) {
        interceptPolylineRef.current = new google.maps.Polyline({
          path: [
            {lat: unit.lat, lng: unit.lng},
            {lat: selectedBeacon.lat, lng: selectedBeacon.lng},
          ],
          geodesic: true,
          strokeColor: '#0ea5e9',
          strokeOpacity: 0.9,
          strokeWeight: 2.5,
          map,
        });
      }
    }

    return () => {
      if (driftPolylineRef.current) {
        driftPolylineRef.current.setMap(null);
        driftPolylineRef.current = null;
      }
      if (interceptPolylineRef.current) {
        interceptPolylineRef.current.setMap(null);
        interceptPolylineRef.current = null;
      }
      if (driftConeRef.current) {
        driftConeRef.current.setMap(null);
        driftConeRef.current = null;
      }
    };
  }, [map, selectedBeacon, rescuers, localBreadcrumbs]);

  return null;
};

const CameraFocusHelper: React.FC<{target: {lat: number; lng: number} | null}> = ({target}) => {
  const map = useMap();
  const lastTargetKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map || !target) return;
    const key = `${target.lat.toFixed(4)},${target.lng.toFixed(4)}`;
    if (lastTargetKeyRef.current === key) return;
    lastTargetKeyRef.current = key;
    map.panTo(target);
  }, [map, target]);

  return null;
};

export const RescueGoogleMap: React.FC<RescueGoogleMapProps> = ({
  apiKey,
  beacons,
  complaints = [],
  rescuers,
  safeHavens,
  stations = [],
  selectedBeaconId,
  onSelectBeacon,
  userFix,
  localBreadcrumbs,
}) => {
  const [mapTypeId, setMapTypeId] = useState<'hybrid' | 'satellite' | 'terrain'>('hybrid');
  const [infoAnchor, setInfoAnchor] = useState<AdvancedMarkerInstance | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  const selectedBeacon = useMemo(
    () => beacons.find((b) => b.id === selectedBeaconId) ?? beacons[0] ?? null,
    [beacons, selectedBeaconId]
  );

  const handleMarkerSelect = useCallback(
    (id: string, marker: AdvancedMarkerInstance) => {
      onSelectBeacon(id);
      setInfoAnchor(marker);
      setInfoOpen(true);
    },
    [onSelectBeacon]
  );

  const initialCenter = useMemo(
    () => (selectedBeacon ? {lat: selectedBeacon.lat, lng: selectedBeacon.lng} : userFix),
    [selectedBeacon, userFix]
  );

  const nearestRescuerDistance = useMemo(() => {
    if (!selectedBeacon || rescuers.length === 0) return null;
    let best: {callsign: string; nm: number; bearing: number} | null = null;
    for (const r of rescuers) {
      const km = haversineKm(r.lat, r.lng, selectedBeacon.lat, selectedBeacon.lng);
      const nm = kmToNauticalMiles(km);
      if (!best || nm < best.nm) {
        best = {
          callsign: r.callsign,
          nm,
          bearing: computeBearingDeg(r.lat, r.lng, selectedBeacon.lat, selectedBeacon.lng),
        };
      }
    }
    return best;
  }, [rescuers, selectedBeacon]);

  return (
    <div className="relative w-full h-[460px] lg:h-[540px] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-900">
      <div className="absolute top-3 left-3 z-10 flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1 shadow-sm backdrop-blur-sm">
        <Layers className="ml-2 mr-1 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
        {(['hybrid', 'satellite', 'terrain'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setMapTypeId(mode)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              mapTypeId === mode
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="IN">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={initialCenter}
          defaultZoom={9}
          mapTypeId={mapTypeId}
          gestureHandling="greedy"
          disableDefaultUI={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{width: '100%', height: '100%'}}
        >
          <CameraFocusHelper
            target={selectedBeacon ? {lat: selectedBeacon.lat, lng: selectedBeacon.lng} : null}
          />
          <TrailAndInterceptOverlay
            selectedBeacon={selectedBeacon}
            rescuers={rescuers}
            localBreadcrumbs={localBreadcrumbs}
          />

          {/* Current Device Position */}
          <AdvancedMarker position={userFix} title="Your GPS Position" zIndex={100}>
            <Pin background="#0284c7" borderColor="#ffffff" glyphColor="#ffffff" scale={0.85} />
          </AdvancedMarker>

          {/* Safe Harbors & Shelters */}
          {safeHavens.map((haven) => (
            <AdvancedMarker
              key={haven.id}
              position={{lat: haven.lat, lng: haven.lng}}
              title={`${haven.name} (Cap ${haven.capacity})`}
              zIndex={150}
            >
              <Pin background="#0d9488" borderColor="#ffffff" glyphColor="#ffffff" scale={0.85} />
            </AdvancedMarker>
          ))}

          {/* Hospitals, Police Stations, Rescue Stations & On-Air Units */}
          {stations.map((st) => (
            <AdvancedMarker
              key={st.id}
              position={{lat: st.lat, lng: st.lng}}
              title={`${st.name} (${st.category.replace('_', ' ')} · ${st.radioChannel})`}
              zIndex={220}
            >
              <Pin
                background={STATION_PIN_COLOR[st.category]}
                borderColor="#ffffff"
                glyphColor="#ffffff"
                scale={0.8}
              />
            </AdvancedMarker>
          ))}

          {/* Rescuer Units */}
          {rescuers.map((unit) => (
            <AdvancedMarker
              key={unit.id}
              position={{lat: unit.lat, lng: unit.lng}}
              title={`${unit.callsign} (${unit.agency})`}
              zIndex={350}
            >
              <Pin
                background={unit.availability === 'available' ? '#059669' : '#0284c7'}
                borderColor="#0f172a"
                glyphColor="#ffffff"
                scale={0.95}
              />
            </AdvancedMarker>
          ))}

          {/* Distress Beacons */}
          {beacons.map((b) => (
            <BeaconMarkerItem
              key={b.id}
              beacon={b}
              isSelected={selectedBeacon?.id === b.id}
              onSelect={handleMarkerSelect}
            />
          ))}

          {/* Genuine Citizen Complaints */}
          {complaints.map((cmp) => (
            <AdvancedMarker
              key={cmp.id}
              position={{lat: cmp.lat, lng: cmp.lng}}
              title={`${cmp.title} (${cmp.status} · ${cmp.reporterName})`}
              zIndex={420}
            >
              <Pin
                background={cmp.status === 'resolved' ? '#059669' : cmp.status === 'dispatched' ? '#0284c7' : '#ea580c'}
                borderColor="#ffffff"
                glyphColor="#ffffff"
                scale={0.95}
              />
            </AdvancedMarker>
          ))}

          {infoOpen && infoAnchor && selectedBeacon && (
            <InfoWindow anchor={infoAnchor} onCloseClick={() => setInfoOpen(false)}>
              <div className="min-w-[210px] p-1 text-slate-900">
                <p className="text-sm font-bold">{selectedBeacon.callsign}</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {selectedBeacon.hazard.toUpperCase()} · {selectedBeacon.peopleCount} people · {selectedBeacon.batteryPct}% bat
                </p>
                <p className="text-xs font-mono text-slate-700 mt-1 tabular-nums">
                  {formatCoord(selectedBeacon.lat, 'lat')} {formatCoord(selectedBeacon.lng, 'lng')}
                </p>
                <p className="text-xs text-slate-700 mt-1">{selectedBeacon.vesselOrLocation}</p>
                {nearestRescuerDistance && (
                  <p className="text-xs font-medium text-sky-700 mt-1.5 tabular-nums">
                    Nearest: {nearestRescuerDistance.callsign} ({nearestRescuerDistance.nm.toFixed(1)} nm at {nearestRescuerDistance.bearing}°)
                  </p>
                )}
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
};
