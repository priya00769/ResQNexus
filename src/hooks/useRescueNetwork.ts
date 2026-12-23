import {useCallback, useEffect, useRef, useState} from 'react';
import {encodeSatelliteFrame} from '../lib/geoSat.ts';
import {
  enqueueOfflineAction,
  loadCachedState,
  loadOfflineQueue,
  saveCachedState,
  saveOfflineQueue,
} from '../lib/offlineStorage.ts';
import type {
  BeaconStatus,
  ComplaintCategory,
  ComplaintRecord,
  ComplaintStatus,
  DeliveryAckStatus,
  DispatchMessage,
  DistressBeacon,
  GpsBreadcrumb,
  OfflineQueuedAction,
  RescueStatePayload,
  RescuerUnit,
  SatellitePacket,
  StationCategory,
} from '../types/rescue.ts';

export type WsConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

const EMPTY_STATE: RescueStatePayload = {
  beacons: [],
  rescuers: [],
  safeHavens: [],
  stations: [],
  deliveries: [],
  complaints: [],
  satellitePackets: [],
  messages: [],
  advisories: [],
  serverTime: new Date().toISOString(),
};

export function useRescueNetwork(isOnline: boolean) {
  const [state, setState] = useState<RescueStatePayload>(() => loadCachedState() ?? EMPTY_STATE);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>(isOnline ? 'connecting' : 'offline');
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedAction[]>(() => loadOfflineQueue());
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncInfo, setLastSyncInfo] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const applyAndCacheState = useCallback((updater: (prev: RescueStatePayload) => RescueStatePayload) => {
    setState((prev) => {
      const next = updater(prev);
      saveCachedState(next);
      return next;
    });
  }, []);

  const fetchInitialState = useCallback(async () => {
    if (!isOnline) return;
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = (await res.json()) as RescueStatePayload;
      applyAndCacheState(() => data);
    } catch {
      // Fallback to cached state
    }
  }, [applyAndCacheState, isOnline]);

  const syncOfflineQueue = useCallback(async () => {
    const queue = loadOfflineQueue();
    if (!isOnline || queue.length === 0) return;
    setIsSyncing(true);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({actions: queue}),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {processedIds: string[]; state: RescueStatePayload};
      const processedSet = new Set(data.processedIds);
      const remaining = queue.filter((item) => !processedSet.has(item.queueId));
      saveOfflineQueue(remaining);
      setOfflineQueue(remaining);
      if (data.state) {
        applyAndCacheState(() => data.state);
      }
      setLastSyncInfo(`Synced ${data.processedIds.length} queued emergency packet(s)`);
    } catch {
      // Keep queue intact for next retry
    } finally {
      setIsSyncing(false);
    }
  }, [applyAndCacheState, isOnline]);

  useEffect(() => {
    if (!isOnline) {
      setWsStatus('offline');
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    void fetchInitialState();
    void syncOfflineQueue();

    const connectWs = () => {
      if (cancelled || !isOnline) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      setWsStatus((prev) => (prev === 'live' ? 'live' : 'connecting'));

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setWsStatus('live');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {type: string; payload: unknown};
          if (msg.type === 'init' || msg.type === 'state:sync') {
            const full = msg.payload as RescueStatePayload;
            applyAndCacheState(() => full);
          } else if (msg.type === 'beacon:created' || msg.type === 'beacon:updated') {
            const incoming = msg.payload as DistressBeacon;
            applyAndCacheState((prev) => {
              const exists = prev.beacons.some((b) => b.id === incoming.id);
              const beacons = exists
                ? prev.beacons.map((b) => (b.id === incoming.id ? incoming : b))
                : [incoming, ...prev.beacons];
              return {...prev, beacons};
            });
          } else if (msg.type === 'satellite:packet') {
            const pkt = msg.payload as SatellitePacket;
            applyAndCacheState((prev) => {
              if (prev.satellitePackets.some((p) => p.id === pkt.id)) return prev;
              return {...prev, satellitePackets: [pkt, ...prev.satellitePackets].slice(0, 50)};
            });
          } else if (msg.type === 'message:created') {
            const chatMsg = msg.payload as DispatchMessage;
            applyAndCacheState((prev) => {
              if (prev.messages.some((m) => m.id === chatMsg.id)) return prev;
              return {...prev, messages: [...prev.messages, chatMsg].slice(-200)};
            });
          } else if (msg.type === 'rescuer:updated') {
            const unit = msg.payload as RescuerUnit;
            applyAndCacheState((prev) => ({
              ...prev,
              rescuers: prev.rescuers.map((r) => (r.id === unit.id ? unit : r)),
            }));
          }
        } catch {
          // Ignore invalid socket messages
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setWsStatus(isOnline ? 'reconnecting' : 'offline');
        if (isOnline) {
          reconnectTimerRef.current = window.setTimeout(connectWs, 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [applyAndCacheState, fetchInitialState, isOnline, syncOfflineQueue]);

  const broadcastBeacon = useCallback(
    async (payload: Partial<DistressBeacon> & {lat: number; lng: number}): Promise<{beacon: DistressBeacon; queued: boolean}> => {
      const id = payload.id || `bcn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      const fullPayload = {...payload, id, createdAt: now};

      if (!isOnline) {
        const queuedAction: OfflineQueuedAction = {
          queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'beacon',
          payload: fullPayload as Record<string, unknown>,
          queuedAt: now,
        };
        setOfflineQueue(enqueueOfflineAction(queuedAction));

        const localBeacon: DistressBeacon = {
          id,
          callsign: payload.callsign || `SOS-${id.slice(-4).toUpperCase()}`,
          reporterName: payload.reporterName || 'Offline Survivor',
          hazard: payload.hazard || 'maritime',
          severity: payload.severity || 'critical',
          status: 'active',
          lat: payload.lat,
          lng: payload.lng,
          accuracyMeters: payload.accuracyMeters ?? 15,
          peopleCount: payload.peopleCount ?? 1,
          batteryPct: payload.batteryPct ?? 50,
          vesselOrLocation: payload.vesselOrLocation || 'Offline Coordinates Locked',
          notes: payload.notes || 'Queued locally for satellite / reconnection uplink.',
          channel: 'offline_sync',
          assignedRescuerId: null,
          satelliteHexFrame: payload.satelliteHexFrame,
          createdAt: now,
          updatedAt: now,
          breadcrumbs: payload.breadcrumbs ?? [
            {
              id: `bc-${Date.now()}`,
              lat: payload.lat,
              lng: payload.lng,
              accuracyMeters: payload.accuracyMeters ?? 15,
              timestamp: now,
              source: 'gps_cached',
            },
          ],
        };

        applyAndCacheState((prev) => ({
          ...prev,
          beacons: [localBeacon, ...prev.beacons.filter((b) => b.id !== localBeacon.id)],
        }));
        return {beacon: localBeacon, queued: true};
      }

      const res = await fetch('/api/beacons', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(fullPayload),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Failed to broadcast distress beacon.');
      }
      const data = (await res.json()) as {beacon: DistressBeacon};
      return {beacon: data.beacon, queued: false};
    },
    [applyAndCacheState, isOnline]
  );

  const updateBeacon = useCallback(
    async (id: string, patch: {status?: BeaconStatus; assignedRescuerId?: string | null; notes?: string}) => {
      const now = new Date().toISOString();
      if (!isOnline) {
        const queuedAction: OfflineQueuedAction = {
          queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'update_beacon',
          payload: {id, ...patch},
          queuedAt: now,
        };
        setOfflineQueue(enqueueOfflineAction(queuedAction));
        let updated: DistressBeacon | null = null;
        applyAndCacheState((prev) => ({
          ...prev,
          beacons: prev.beacons.map((b) => {
            if (b.id !== id) return b;
            updated = {...b, ...patch, updatedAt: now};
            return updated;
          }),
          rescuers:
            patch.status === 'rescued'
              ? prev.rescuers.map((r) =>
                  r.assignedBeaconId === id ? {...r, availability: 'available', assignedBeaconId: null, updatedAt: now} : r
                )
              : prev.rescuers,
        }));
        return (updated ?? state.beacons.find((b) => b.id === id)!) as DistressBeacon;
      }

      const res = await fetch(`/api/beacons/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        throw new Error('Failed to update distress beacon.');
      }
      const data = (await res.json()) as {beacon: DistressBeacon};
      return data.beacon;
    },
    [applyAndCacheState, isOnline, state.beacons]
  );

  const appendBreadcrumbToServer = useCallback(
    async (beaconId: string, crumb: GpsBreadcrumb) => {
      if (!isOnline) {
        const queuedAction: OfflineQueuedAction = {
          queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'breadcrumb',
          payload: {beaconId, ...crumb},
          queuedAt: crumb.timestamp,
        };
        setOfflineQueue(enqueueOfflineAction(queuedAction));
        applyAndCacheState((prev) => ({
          ...prev,
          beacons: prev.beacons.map((b) =>
            b.id === beaconId
              ? {...b, lat: crumb.lat, lng: crumb.lng, breadcrumbs: [...b.breadcrumbs, crumb].slice(-60)}
              : b
          ),
        }));
        return;
      }

      await fetch(`/api/beacons/${encodeURIComponent(beaconId)}/breadcrumbs`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(crumb),
      });
    },
    [applyAndCacheState, isOnline]
  );

  const transmitSatelliteBurst = useCallback(
    async (params: {
      hexFrame: string;
      callsign?: string;
      reporterName?: string;
      vesselOrLocation?: string;
      notes?: string;
      constellation?: 'LEO-Burst-A' | 'LEO-Burst-B' | 'COSPAS-406';
      elevationDeg?: number;
      snrDb?: number;
      beaconId?: string;
    }) => {
      if (!isOnline) {
        const queuedAction: OfflineQueuedAction = {
          queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'satellite_frame',
          payload: params as Record<string, unknown>,
          queuedAt: new Date().toISOString(),
        };
        setOfflineQueue(enqueueOfflineAction(queuedAction));
        return {queued: true as const};
      }

      const res = await fetch('/api/satellite/uplink', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(params),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Satellite burst uplink rejected.');
      }
      const data = (await res.json()) as {packet: SatellitePacket; beacon: DistressBeacon};
      return {queued: false as const, ...data};
    },
    [isOnline]
  );

  const sendMessage = useCallback(
    async (input: {
      beaconId: string;
      senderRole: 'survivor' | 'rescuer' | 'dispatch';
      senderName: string;
      body: string;
      channel: DispatchMessage['channel'];
    }) => {
      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      if (!isOnline) {
        const queuedAction: OfflineQueuedAction = {
          queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'message',
          payload: {...input, id},
          queuedAt: now,
        };
        setOfflineQueue(enqueueOfflineAction(queuedAction));
        applyAndCacheState((prev) => ({
          ...prev,
          messages: [...prev.messages, {...input, id, timestamp: now}],
        }));
        return {queued: true};
      }

      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...input, id, timestamp: now}),
      });
      if (!res.ok) throw new Error('Failed to send radio message.');
      return {queued: false};
    },
    [applyAndCacheState, isOnline]
  );

  const discoverNearbyStations = useCallback(
    async (lat: number, lng: number, radiusKm = 12) => {
      if (!isOnline) return null;
      const res = await fetch(
        `/api/nearby-stations?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}&radiusKm=${Math.round(radiusKm)}`
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        discovered: number;
        radiusKm?: number;
        stations: RescueStatePayload['stations'];
      };
      applyAndCacheState((prev) => ({...prev, stations: data.stations}));
      return data;
    },
    [applyAndCacheState, isOnline]
  );

  const registerRescuer = useCallback(
    async (input: {
      callsign: string;
      unitType: RescuerUnit['unitType'];
      agency: string;
      lat: number;
      lng: number;
      speedKnots?: number;
    }) => {
      if (!isOnline) {
        const now = new Date().toISOString();
        const id = `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const cleanCallsign = input.callsign.trim().slice(0, 24).toUpperCase();
        const unit: RescuerUnit = {
          id,
          callsign: cleanCallsign,
          unitType: input.unitType,
          agency: input.agency.trim().slice(0, 60) || 'Marine Rescue Unit',
          lat: input.lat,
          lng: input.lng,
          speedKnots: Number.isFinite(Number(input.speedKnots)) ? Number(input.speedKnots) : 20,
          headingDeg: 0,
          availability: 'available',
          assignedBeaconId: null,
          updatedAt: now,
        };
        setOfflineQueue(
          enqueueOfflineAction({
            queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'rescuer_register',
            payload: {...input, id, callsign: cleanCallsign},
            queuedAt: now,
          })
        );
        applyAndCacheState((prev) => ({
          ...prev,
          rescuers: [unit, ...prev.rescuers.filter((r) => r.callsign !== cleanCallsign)],
        }));
        return {rescuer: unit};
      }
      const res = await fetch('/api/rescuers/register', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Failed to register rescue unit.');
      }
      return (await res.json()) as {rescuer: RescuerUnit};
    },
    [applyAndCacheState, isOnline]
  );

  const registerStation = useCallback(
    async (input: {
      name: string;
      category: StationCategory;
      callsign: string;
      lat: number;
      lng: number;
      radioChannel: string;
      emergencyLine: string;
      address?: string;
    }) => {
      if (!isOnline) throw new Error('Online connection required to register station.');
      const res = await fetch('/api/stations/register', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Failed to register emergency station.');
      return res.json();
    },
    [isOnline]
  );

  const submitComplaint = useCallback(
    async (input: {
      title: string;
      category: ComplaintCategory;
      severity: ComplaintRecord['severity'];
      reporterName: string;
      contactInfo?: string;
      locationText: string;
      lat: number;
      lng: number;
      peopleCount?: number;
      iceSummary?: string;
      description: string;
    }): Promise<{complaint: ComplaintRecord; queued: boolean}> => {
      const id = `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      const hazardMap: Record<ComplaintCategory, DistressBeacon['hazard']> = {
        flooded_road: 'flood',
        cyclone_damage: 'cyclone',
        medical_shortage: 'cyclone',
        power_outage: 'cyclone',
        water_supply: 'flood',
        maritime_hazard: 'maritime',
        structural_crack: 'earthquake',
      };
      const frame = encodeSatelliteFrame({
        lat: input.lat,
        lng: input.lng,
        hazard: hazardMap[input.category] ?? 'cyclone',
        severity: input.severity === 'critical' ? 'critical' : 'urgent',
        peopleCount: input.peopleCount ?? 1,
        batteryPct: 80,
      });

      if (!isOnline) {
        const payload = {
          ...input,
          id,
          channel: 'satellite_burst' as const,
          satelliteHexFrame: frame.hex,
          createdAt: now,
        };
        const queuedAction: OfflineQueuedAction = {
          queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'complaint',
          payload,
          queuedAt: now,
        };
        setOfflineQueue(enqueueOfflineAction(queuedAction));

        const localRecord: ComplaintRecord = {
          id,
          title: input.title.trim(),
          category: input.category,
          severity: input.severity,
          status: 'open',
          reporterName: input.reporterName.trim() || 'Offline Citizen',
          contactInfo: input.contactInfo?.trim() || undefined,
          locationText: input.locationText.trim() || `${input.lat.toFixed(4)}, ${input.lng.toFixed(4)}`,
          lat: input.lat,
          lng: input.lng,
          peopleCount: input.peopleCount ?? 1,
          iceSummary: input.iceSummary?.trim() || undefined,
          channel: 'offline_sync',
          satelliteHexFrame: frame.hex,
          description: input.description.trim(),
          acceptedByRescuerId: null,
          acceptedByCallsign: null,
          createdAt: now,
          updatedAt: now,
        };
        applyAndCacheState((prev) => ({
          ...prev,
          complaints: [localRecord, ...prev.complaints.filter((c) => c.id !== localRecord.id)],
        }));
        return {complaint: localRecord, queued: true};
      }

      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...input, id, channel: 'cellular', satelliteHexFrame: frame.hex, createdAt: now}),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Failed to submit complaint.');
      }
      const data = (await res.json()) as {complaint: ComplaintRecord};
      return {complaint: data.complaint, queued: false};
    },
    [applyAndCacheState, isOnline]
  );

  const acceptComplaint = useCallback(
    async (complaintId: string, rescuerId: string, note?: string) => {
      const now = new Date().toISOString();
      if (!isOnline) {
        setOfflineQueue(
          enqueueOfflineAction({
            queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'accept_complaint',
            payload: {complaintId, rescuerId, note},
            queuedAt: now,
          })
        );
        const unit = state.rescuers.find((r) => r.id === rescuerId) ?? state.rescuers[0];
        let updatedCmp: ComplaintRecord | undefined;
        applyAndCacheState((prev) => ({
          ...prev,
          complaints: prev.complaints.map((c) => {
            if (c.id !== complaintId) return c;
            updatedCmp = {
              ...c,
              status: 'dispatched',
              acceptedByRescuerId: unit?.id ?? rescuerId,
              acceptedByCallsign: unit?.callsign ?? 'OFFLINE-UNIT',
              assignedAgency: unit?.agency ?? c.assignedAgency,
              acceptedAt: now,
              updatedAt: now,
            };
            return updatedCmp;
          }),
        }));
        return {
          complaint: updatedCmp ?? state.complaints.find((c) => c.id === complaintId)!,
          rescuer: unit!,
        };
      }
      const res = await fetch(`/api/complaints/${encodeURIComponent(complaintId)}/accept`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({rescuerId, note}),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Could not accept rescue complaint.');
      }
      return (await res.json()) as {complaint: ComplaintRecord; rescuer: RescuerUnit};
    },
    [applyAndCacheState, isOnline, state.complaints, state.rescuers]
  );

  const updateComplaint = useCallback(
    async (
      id: string,
      patch: {status?: ComplaintStatus; assignedAgency?: string; resolutionNote?: string}
    ) => {
      const now = new Date().toISOString();
      if (!isOnline) {
        setOfflineQueue(
          enqueueOfflineAction({
            queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'update_complaint',
            payload: {id, ...patch},
            queuedAt: now,
          })
        );
        let updatedCmp: ComplaintRecord | undefined;
        applyAndCacheState((prev) => ({
          ...prev,
          complaints: prev.complaints.map((c) => {
            if (c.id !== id) return c;
            updatedCmp = {...c, ...patch, updatedAt: now};
            return updatedCmp;
          }),
        }));
        return updatedCmp ? {complaint: updatedCmp} : null;
      }
      const res = await fetch(`/api/complaints/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(patch),
      });
      if (!res.ok) return null;
      return (await res.json()) as {complaint: ComplaintRecord};
    },
    [applyAndCacheState, isOnline]
  );

  const advanceRescuer = useCallback(
    async (rescuerId: string, minutes = 10) => {
      if (!isOnline) {
        return null;
      }
      const res = await fetch(`/api/rescuers/${encodeURIComponent(rescuerId)}/advance`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({minutes}),
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        rescuer: RescuerUnit;
        beacon: DistressBeacon | null;
        remainingNm: number;
      };
    },
    [isOnline]
  );

  const acceptMission = useCallback(
    async (beaconId: string, rescuerId: string) => {
      const now = new Date().toISOString();
      if (!isOnline) {
        setOfflineQueue(
          enqueueOfflineAction({
            queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'accept_mission',
            payload: {beaconId, rescuerId},
            queuedAt: now,
          })
        );
        let nextBeacon: DistressBeacon | undefined;
        let nextRescuer: RescuerUnit | undefined;
        applyAndCacheState((prev) => ({
          ...prev,
          beacons: prev.beacons.map((b) => {
            if (b.id !== beaconId) return b;
            nextBeacon = {...b, status: 'dispatched', assignedRescuerId: rescuerId, updatedAt: now};
            return nextBeacon;
          }),
          rescuers: prev.rescuers.map((r) => {
            if (r.id !== rescuerId) return r;
            nextRescuer = {...r, availability: 'dispatched', assignedBeaconId: beaconId, updatedAt: now};
            return nextRescuer;
          }),
        }));
        return {
          beacon: nextBeacon ?? state.beacons.find((b) => b.id === beaconId)!,
          rescuer: nextRescuer ?? state.rescuers.find((r) => r.id === rescuerId)!,
        };
      }
      const res = await fetch(`/api/beacons/${encodeURIComponent(beaconId)}/accept`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({rescuerId}),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(err.error || 'Could not accept rescue mission.');
      }
      return (await res.json()) as {beacon: DistressBeacon; rescuer: RescuerUnit};
    },
    [applyAndCacheState, isOnline, state.beacons, state.rescuers]
  );

  const toggleRescuerDuty = useCallback(
    async (rescuerId: string, onDuty: boolean) => {
      const now = new Date().toISOString();
      if (!isOnline) {
        setOfflineQueue(
          enqueueOfflineAction({
            queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'rescuer_duty',
            payload: {rescuerId, onDuty},
            queuedAt: now,
          })
        );
        let updatedUnit: RescuerUnit | undefined;
        applyAndCacheState((prev) => ({
          ...prev,
          rescuers: prev.rescuers.map((r) => {
            if (r.id !== rescuerId) return r;
            updatedUnit = {
              ...r,
              availability: onDuty ? 'available' : 'off_duty',
              updatedAt: now,
            };
            return updatedUnit;
          }),
        }));
        return updatedUnit ? {rescuer: updatedUnit} : null;
      }
      const res = await fetch(`/api/rescuers/${encodeURIComponent(rescuerId)}/toggle-duty`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({onDuty}),
      });
      if (!res.ok) return null;
      return (await res.json()) as {rescuer: RescuerUnit};
    },
    [applyAndCacheState, isOnline]
  );

  const acknowledgeDelivery = useCallback(
    async (deliveryId: string, status: Exclude<DeliveryAckStatus, 'delivered'>, acknowledgedBy: string) => {
      if (!isOnline) return null;
      const res = await fetch(`/api/deliveries/${encodeURIComponent(deliveryId)}/ack`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({status, acknowledgedBy}),
      });
      if (!res.ok) return null;
      return res.json();
    },
    [isOnline]
  );

  return {
    state,
    wsStatus,
    offlineQueue,
    isSyncing,
    lastSyncInfo,
    broadcastBeacon,
    updateBeacon,
    appendBreadcrumbToServer,
    transmitSatelliteBurst,
    sendMessage,
    syncOfflineQueue,
    discoverNearbyStations,
    registerRescuer,
    registerStation,
    submitComplaint,
    acceptComplaint,
    updateComplaint,
    advanceRescuer,
    acceptMission,
    toggleRescuerDuty,
    acknowledgeDelivery,
  };
}
