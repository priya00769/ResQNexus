import fs from 'node:fs';
import path from 'node:path';
import {
  computeBearingDeg,
  decodeSatelliteFrame,
  encodeSatelliteFrame,
  haversineKm,
  kmToNauticalMiles,
  projectDestination,
} from '../src/lib/geoSat.ts';
import type {
  AlertDelivery,
  AuthorityStation,
  BeaconStatus,
  ComplaintCategory,
  ComplaintRecord,
  ComplaintStatus,
  DeliveryAckStatus,
  DispatchMessage,
  DistressBeacon,
  GpsBreadcrumb,
  HazardAdvisory,
  HazardType,
  RescueStatePayload,
  RescuerUnit,
  SafeHaven,
  SatellitePacket,
  StationCategory,
} from '../src/types/rescue.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'rescue-store.json');
const SCHEMA_VERSION = 2;

interface StoreData {
  schemaVersion: number;
  beacons: DistressBeacon[];
  rescuers: RescuerUnit[];
  safeHavens: SafeHaven[];
  stations: AuthorityStation[];
  deliveries: AlertDelivery[];
  complaints: ComplaintRecord[];
  satellitePackets: SatellitePacket[];
  messages: DispatchMessage[];
  advisories: HazardAdvisory[];
}

function buildCleanStore(): StoreData {
  return {
    schemaVersion: SCHEMA_VERSION,
    beacons: [],
    rescuers: [],
    safeHavens: [],
    stations: [],
    deliveries: [],
    complaints: [],
    satellitePackets: [],
    messages: [],
    advisories: [],
  };
}

class RescueStore {
  private data: StoreData;

  constructor() {
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): StoreData {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreData>;
        // Purge legacy Turn-1 demo seed records cleanly if schemaVersion !== SCHEMA_VERSION
        if (parsed && parsed.schemaVersion === SCHEMA_VERSION && Array.isArray(parsed.beacons)) {
          return {
            schemaVersion: SCHEMA_VERSION,
            beacons: parsed.beacons,
            rescuers: Array.isArray(parsed.rescuers) ? parsed.rescuers : [],
            safeHavens: Array.isArray(parsed.safeHavens) ? parsed.safeHavens : [],
            stations: Array.isArray(parsed.stations) ? parsed.stations : [],
            deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
            complaints: Array.isArray(parsed.complaints) ? parsed.complaints : [],
            satellitePackets: Array.isArray(parsed.satellitePackets) ? parsed.satellitePackets : [],
            messages: Array.isArray(parsed.messages) ? parsed.messages : [],
            advisories: Array.isArray(parsed.advisories) ? parsed.advisories : [],
          };
        }
      }
    } catch (err) {
      console.error('Failed to load rescue store, initializing clean store:', err);
    }
    const clean = buildCleanStore();
    this.persist(clean);
    return clean;
  }

  private persist(target: StoreData = this.data): void {
    fs.mkdirSync(DATA_DIR, {recursive: true});
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  }

  getState(): RescueStatePayload {
    return {
      beacons: this.data.beacons,
      rescuers: this.data.rescuers,
      safeHavens: this.data.safeHavens,
      stations: this.data.stations,
      deliveries: this.data.deliveries,
      complaints: this.data.complaints,
      satellitePackets: this.data.satellitePackets,
      messages: this.data.messages,
      advisories: this.data.advisories,
      serverTime: new Date().toISOString(),
    };
  }

  mergeNearbyStations(
    incoming: AuthorityStation[],
    centerLat?: number,
    centerLng?: number,
    radiusKm = 15
  ): AuthorityStation[] {
    const hasCenter =
      typeof centerLat === 'number' &&
      typeof centerLng === 'number' &&
      Number.isFinite(centerLat) &&
      Number.isFinite(centerLng);

    const manualStations = this.data.stations.filter((st) => !st.id.startsWith('osm-'));
    const nextOsm =
      incoming.length > 0
        ? incoming
        : this.data.stations.filter((st) => {
            if (!st.id.startsWith('osm-')) return false;
            if (!hasCenter) return true;
            return haversineKm(centerLat!, centerLng!, st.lat, st.lng) <= Math.max(radiusKm + 5, 25);
          });

    const combined: AuthorityStation[] = [];
    const seen = new Set<string>();
    for (const st of [...manualStations, ...nextOsm]) {
      if (seen.has(st.id)) continue;
      seen.add(st.id);
      combined.push(st);
    }

    if (hasCenter) {
      combined.sort(
        (a, b) =>
          haversineKm(centerLat!, centerLng!, a.lat, a.lng) -
          haversineKm(centerLat!, centerLng!, b.lat, b.lng)
      );
    }

    this.data.stations = combined.slice(0, 60);
    this.persist();
    return this.data.stations;
  }

  registerStation(input: {
    name: string;
    category: StationCategory;
    callsign: string;
    lat: number;
    lng: number;
    radioChannel: string;
    emergencyLine: string;
    address?: string;
  }): AuthorityStation {
    const facilityTier =
      input.category === 'hospital'
        ? 'emergency_general'
        : input.category === 'police_station'
        ? 'police'
        : 'fire_rescue';

    const station: AuthorityStation = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.slice(0, 80),
      category: input.category,
      facilityTier,
      address: input.address ? input.address.slice(0, 140) : undefined,
      source: 'User Verified',
      callsign: input.callsign.slice(0, 24).toUpperCase(),
      lat: input.lat,
      lng: input.lng,
      radioChannel: input.radioChannel.slice(0, 40) || 'VHF CH 16',
      emergencyLine: input.emergencyLine.slice(0, 40) || '112',
      onDuty: true,
      radiusKm: 120,
    };
    this.data.stations.unshift(station);
    this.persist();
    return station;
  }

  registerRescuerUnit(input: {
    id?: string;
    callsign: string;
    unitType: RescuerUnit['unitType'];
    agency: string;
    lat: number;
    lng: number;
    speedKnots?: number;
  }): RescuerUnit {
    const cleanCallsign = input.callsign.trim().slice(0, 24).toUpperCase();
    const existing = this.data.rescuers.find(
      (r) => (input.id && r.id === input.id) || r.callsign === cleanCallsign
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.unitType = input.unitType;
      existing.agency = input.agency.trim().slice(0, 60);
      existing.lat = input.lat;
      existing.lng = input.lng;
      if (existing.availability === 'off_duty') existing.availability = 'available';
      existing.updatedAt = now;
      this.persist();
      return existing;
    }

    const defaultSpeed =
      input.unitType === 'sar_helicopter'
        ? 110
        : input.unitType === 'coast_guard_vessel'
        ? 22
        : input.unitType === 'medical_urban_sar'
        ? 30
        : 15;

    const unit: RescuerUnit = {
      id: input.id?.trim() || `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      callsign: cleanCallsign,
      unitType: input.unitType,
      agency: input.agency.trim().slice(0, 60) || 'Field Rescue Team',
      lat: input.lat,
      lng: input.lng,
      speedKnots: Number.isFinite(Number(input.speedKnots)) ? Number(input.speedKnots) : defaultSpeed,
      headingDeg: 0,
      availability: 'available',
      assignedBeaconId: null,
      updatedAt: now,
    };
    this.data.rescuers.unshift(unit);

    // If airborne helicopter, also expose it as an active on_air_unit station so SOS alerts auto-route
    if (input.unitType === 'sar_helicopter') {
      this.mergeNearbyStations([
        {
          id: `st-air-${unit.id}`,
          name: `${unit.callsign} (${unit.agency})`,
          category: 'on_air_unit',
          callsign: unit.callsign,
          lat: unit.lat,
          lng: unit.lng,
          radioChannel: 'AIR-GUARD 121.5 MHz',
          emergencyLine: '406 MHz SAR Relay',
          onDuty: true,
          radiusKm: 200,
        },
      ]);
    }

    this.persist();
    return unit;
  }

  upsertBeacon(input: Partial<DistressBeacon> & {lat: number; lng: number}): {
    beacon: DistressBeacon;
    created: boolean;
  } {
    const now = new Date().toISOString();
    const id =
      input.id && typeof input.id === 'string'
        ? input.id.slice(0, 64)
        : `bcn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const existingIdx = this.data.beacons.findIndex((b) => b.id === id);

    if (existingIdx >= 0) {
      const existing = this.data.beacons[existingIdx];
      const updated: DistressBeacon = {
        ...existing,
        lat: input.lat,
        lng: input.lng,
        batteryPct: input.batteryPct ?? existing.batteryPct,
        notes: input.notes ?? existing.notes,
        channel: input.channel ?? existing.channel,
        updatedAt: now,
      };
      this.data.beacons[existingIdx] = updated;
      this.persist();
      return {beacon: updated, created: false};
    }

    const hazard: HazardType = input.hazard ?? 'maritime';
    const severity = input.severity ?? 'critical';
    const peopleCount = Math.max(1, Math.min(255, Number(input.peopleCount ?? 1)));
    const batteryPct = Math.max(0, Math.min(100, Number(input.batteryPct ?? 50)));
    const callsign = (
      input.callsign || `SOS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    ).slice(0, 24);
    const frame = encodeSatelliteFrame({
      lat: input.lat,
      lng: input.lng,
      hazard,
      severity,
      peopleCount,
      batteryPct,
    });

    const initialBreadcrumb: GpsBreadcrumb = {
      id: `bc-${Date.now()}`,
      lat: input.lat,
      lng: input.lng,
      accuracyMeters: Number(input.accuracyMeters ?? 12),
      timestamp: input.createdAt || now,
      source: input.channel === 'offline_sync' ? 'gps_cached' : 'gps_live',
    };

    const beacon: DistressBeacon = {
      id,
      callsign,
      reporterName: (input.reporterName || 'Field Survivor').slice(0, 60),
      hazard,
      severity,
      status: 'active',
      lat: input.lat,
      lng: input.lng,
      accuracyMeters: Number(input.accuracyMeters ?? 12),
      peopleCount,
      batteryPct,
      vesselOrLocation: (input.vesselOrLocation || 'Unregistered Position').slice(0, 120),
      notes: (input.notes || 'Emergency distress signal transmitted.').slice(0, 400),
      iceSummary: typeof input.iceSummary === 'string' ? input.iceSummary.slice(0, 200) : undefined,
      channel: input.channel ?? 'cellular',
      assignedRescuerId: null,
      satelliteHexFrame: input.satelliteHexFrame || frame.hex,
      createdAt: input.createdAt || now,
      updatedAt: now,
      breadcrumbs:
        Array.isArray(input.breadcrumbs) && input.breadcrumbs.length > 0
          ? input.breadcrumbs.slice(-40)
          : [initialBreadcrumb],
    };

    this.data.beacons.unshift(beacon);
    this.fanoutHelpAlert(beacon);
    this.persist();
    return {beacon, created: true};
  }

  private fanoutHelpAlert(beacon: DistressBeacon): AlertDelivery[] {
    const categories: StationCategory[] = ['hospital', 'police_station', 'rescue_station', 'on_air_unit'];
    const now = new Date().toISOString();
    const summaryParts = [
      `${beacon.severity.toUpperCase()} ${beacon.hazard.toUpperCase()} SOS`,
      `${beacon.peopleCount} survivor(s)`,
      beacon.vesselOrLocation,
      beacon.iceSummary ? `ICE: ${beacon.iceSummary}` : '',
    ].filter(Boolean);
    const messageSummary = summaryParts.join(' · ').slice(0, 260);

    const createdDeliveries: AlertDelivery[] = [];
    for (const cat of categories) {
      const rawCandidates = this.data.stations
        .filter((st) => st.onDuty && st.category === cat)
        .map((st) => ({
          station: st,
          km: Number(haversineKm(beacon.lat, beacon.lng, st.lat, st.lng).toFixed(1)),
          bearing: computeBearingDeg(beacon.lat, beacon.lng, st.lat, st.lng),
        }))
        .sort((a, b) => a.km - b.km);

      let closest = rawCandidates[0];
      if (cat === 'hospital' && rawCandidates.length > 1) {
        const preferredGeneral = rawCandidates.find(
          (c) => c.station.facilityTier !== 'specialty_clinic' && c.km <= rawCandidates[0].km + 4
        );
        if (preferredGeneral) {
          closest = preferredGeneral;
        }
      }
      if (!closest) continue;

      const delivery: AlertDelivery = {
        id: `dlv-${Date.now()}-${cat}-${Math.random().toString(36).slice(2, 6)}`,
        beaconId: beacon.id,
        beaconCallsign: beacon.callsign,
        targetId: closest.station.id,
        targetName: closest.station.name,
        targetCategory: cat,
        distanceKm: closest.km,
        bearingDeg: closest.bearing,
        channel: beacon.channel,
        messageSummary,
        status: 'delivered',
        deliveredAt: now,
      };
      this.data.deliveries.unshift(delivery);
      createdDeliveries.push(delivery);
    }

    if (this.data.deliveries.length > 160) {
      this.data.deliveries = this.data.deliveries.slice(0, 160);
    }
    return createdDeliveries;
  }

  addComplaint(input: {
    id?: string;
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
    channel?: ComplaintRecord['channel'];
    satelliteHexFrame?: string;
    description: string;
    createdAt?: string;
  }): ComplaintRecord {
    const id = input.id || `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const existing = this.data.complaints.find((c) => c.id === id);
    if (existing) return existing;

    const now = new Date().toISOString();
    const hazardMap: Record<ComplaintCategory, HazardType> = {
      flooded_road: 'flood',
      cyclone_damage: 'cyclone',
      medical_shortage: 'cyclone',
      power_outage: 'cyclone',
      water_supply: 'flood',
      maritime_hazard: 'maritime',
      structural_crack: 'earthquake',
    };
    const peopleCount = Math.max(1, Math.min(255, Number(input.peopleCount ?? 1)));
    const frame = encodeSatelliteFrame({
      lat: input.lat,
      lng: input.lng,
      hazard: hazardMap[input.category] ?? 'cyclone',
      severity: input.severity === 'critical' ? 'critical' : 'urgent',
      peopleCount,
      batteryPct: 80,
    });

    const record: ComplaintRecord = {
      id,
      title: input.title.trim().slice(0, 100),
      category: input.category,
      severity: input.severity,
      status: 'open',
      reporterName: input.reporterName.trim().slice(0, 60) || 'Citizen Reporter',
      contactInfo: input.contactInfo?.trim().slice(0, 60) || undefined,
      locationText: input.locationText.trim().slice(0, 120),
      lat: input.lat,
      lng: input.lng,
      peopleCount,
      iceSummary: typeof input.iceSummary === 'string' && input.iceSummary.trim() ? input.iceSummary.trim().slice(0, 200) : undefined,
      channel: input.channel ?? 'cellular',
      satelliteHexFrame: input.satelliteHexFrame || frame.hex,
      description: input.description.trim().slice(0, 500),
      acceptedByRescuerId: null,
      acceptedByCallsign: null,
      createdAt: input.createdAt || now,
      updatedAt: now,
    };
    this.data.complaints.unshift(record);
    if (this.data.complaints.length > 200) {
      this.data.complaints = this.data.complaints.slice(0, 200);
    }
    this.persist();
    return record;
  }

  updateComplaint(
    id: string,
    patch: {status?: ComplaintStatus; assignedAgency?: string; resolutionNote?: string}
  ): ComplaintRecord | null {
    const item = this.data.complaints.find((c) => c.id === id);
    if (!item) return null;
    if (patch.status) item.status = patch.status;
    if (patch.assignedAgency !== undefined) item.assignedAgency = patch.assignedAgency.slice(0, 80);
    if (patch.resolutionNote !== undefined) item.resolutionNote = patch.resolutionNote.slice(0, 300);
    item.updatedAt = new Date().toISOString();
    this.persist();
    return item;
  }

  acceptComplaintRescue(
    complaintId: string,
    rescuerId: string,
    note?: string
  ): {complaint: ComplaintRecord; rescuer: RescuerUnit} | {error: string; statusCode: number} {
    const complaint = this.data.complaints.find((c) => c.id === complaintId);
    if (!complaint) return {error: 'Complaint record not found.', statusCode: 404};
    const rescuer = this.data.rescuers.find((r) => r.id === rescuerId);
    if (!rescuer) return {error: 'Rescue unit not found. Please check in your rescue unit first.', statusCode: 404};
    if (complaint.status === 'resolved') {
      return {error: 'Complaint is already marked resolved.', statusCode: 409};
    }

    const now = new Date().toISOString();
    complaint.status = 'dispatched';
    complaint.acceptedByRescuerId = rescuer.id;
    complaint.acceptedByCallsign = rescuer.callsign;
    complaint.acceptedAt = now;
    complaint.assignedAgency = `${rescuer.callsign} (${rescuer.agency})`.slice(0, 80);
    if (note?.trim()) {
      complaint.resolutionNote = note.trim().slice(0, 300);
    }
    complaint.updatedAt = now;

    rescuer.headingDeg = computeBearingDeg(rescuer.lat, rescuer.lng, complaint.lat, complaint.lng);
    rescuer.updatedAt = now;

    this.persist();
    return {complaint, rescuer};
  }

  acceptBeaconMission(
    beaconId: string,
    rescuerId: string
  ): {beacon: DistressBeacon; rescuer: RescuerUnit} | {error: string; statusCode: number} {
    const beacon = this.data.beacons.find((b) => b.id === beaconId);
    if (!beacon) return {error: 'Distress beacon not found.', statusCode: 404};
    const rescuer = this.data.rescuers.find((r) => r.id === rescuerId);
    if (!rescuer) return {error: 'Rescue unit not found.', statusCode: 404};

    if (beacon.status === 'rescued') {
      return {error: 'Mission already marked rescued.', statusCode: 409};
    }
    if (beacon.assignedRescuerId && beacon.assignedRescuerId !== rescuerId) {
      return {error: 'Another rescue partner has already accepted this SOS.', statusCode: 409};
    }

    const now = new Date().toISOString();
    if (rescuer.assignedBeaconId && rescuer.assignedBeaconId !== beaconId) {
      const oldBeacon = this.data.beacons.find((b) => b.id === rescuer.assignedBeaconId);
      if (oldBeacon && oldBeacon.status !== 'rescued') {
        oldBeacon.assignedRescuerId = null;
        oldBeacon.status = 'active';
        oldBeacon.updatedAt = now;
      }
    }

    beacon.assignedRescuerId = rescuer.id;
    beacon.status = 'dispatched';
    beacon.updatedAt = now;

    rescuer.availability = 'dispatched';
    rescuer.assignedBeaconId = beacon.id;
    rescuer.headingDeg = computeBearingDeg(rescuer.lat, rescuer.lng, beacon.lat, beacon.lng);
    rescuer.updatedAt = now;

    for (const d of this.data.deliveries) {
      if (d.beaconId === beacon.id && (d.targetCategory === 'rescue_station' || d.targetCategory === 'on_air_unit')) {
        d.status = 'en_route';
        d.acknowledgedAt = d.acknowledgedAt || now;
        d.acknowledgedBy = rescuer.callsign;
      }
    }

    const distNm = kmToNauticalMiles(haversineKm(rescuer.lat, rescuer.lng, beacon.lat, beacon.lng)).toFixed(1);
    this.addMessage({
      beaconId: beacon.id,
      senderRole: 'rescuer',
      senderName: rescuer.callsign,
      body: `Mission accepted by ${rescuer.callsign} (${rescuer.agency}). Heading ${rescuer.headingDeg}°, ${distNm} nm from SOS fix.`,
      channel: 'cellular',
      timestamp: now,
    });

    this.persist();
    return {beacon, rescuer};
  }

  toggleRescuerDuty(rescuerId: string, onDuty: boolean): RescuerUnit | null {
    const unit = this.data.rescuers.find((r) => r.id === rescuerId);
    if (!unit) return null;
    if (unit.assignedBeaconId && !onDuty) {
      return unit;
    }
    unit.availability = onDuty ? 'available' : 'off_duty';
    unit.updatedAt = new Date().toISOString();
    this.persist();
    return unit;
  }

  acknowledgeDelivery(
    deliveryId: string,
    status: DeliveryAckStatus,
    acknowledgedBy: string
  ): AlertDelivery | null {
    const delivery = this.data.deliveries.find((d) => d.id === deliveryId);
    if (!delivery) return null;
    delivery.status = status;
    delivery.acknowledgedAt = new Date().toISOString();
    delivery.acknowledgedBy = acknowledgedBy.slice(0, 60) || 'Station Duty Officer';
    this.persist();
    return delivery;
  }

  updateBeacon(
    id: string,
    patch: {status?: BeaconStatus; assignedRescuerId?: string | null; notes?: string}
  ): DistressBeacon | null {
    const beacon = this.data.beacons.find((b) => b.id === id);
    if (!beacon) return null;

    const now = new Date().toISOString();
    if (patch.status) beacon.status = patch.status;
    if (patch.notes !== undefined) beacon.notes = patch.notes.slice(0, 400);

    if (patch.assignedRescuerId !== undefined) {
      if (beacon.assignedRescuerId && beacon.assignedRescuerId !== patch.assignedRescuerId) {
        const prev = this.data.rescuers.find((r) => r.id === beacon.assignedRescuerId);
        if (prev) {
          prev.availability = 'available';
          prev.assignedBeaconId = null;
          prev.updatedAt = now;
        }
      }
      beacon.assignedRescuerId = patch.assignedRescuerId;
      if (patch.assignedRescuerId) {
        const nextRescuer = this.data.rescuers.find((r) => r.id === patch.assignedRescuerId);
        if (nextRescuer) {
          nextRescuer.availability = beacon.status === 'rescued' ? 'available' : 'dispatched';
          nextRescuer.assignedBeaconId = beacon.status === 'rescued' ? null : beacon.id;
          nextRescuer.updatedAt = now;
        }
        if (beacon.status === 'active') {
          beacon.status = 'dispatched';
        }
      }
    }

    if (beacon.status === 'rescued' && beacon.assignedRescuerId) {
      const unit = this.data.rescuers.find((r) => r.id === beacon.assignedRescuerId);
      if (unit) {
        unit.availability = 'available';
        unit.assignedBeaconId = null;
        unit.updatedAt = now;
      }
    }

    beacon.updatedAt = now;
    this.persist();
    return beacon;
  }

  appendBreadcrumb(beaconId: string, crumb: GpsBreadcrumb): DistressBeacon | null {
    const beacon = this.data.beacons.find((b) => b.id === beaconId);
    if (!beacon) return null;
    if (!beacon.breadcrumbs.some((c) => c.id === crumb.id)) {
      beacon.breadcrumbs.push(crumb);
      if (beacon.breadcrumbs.length > 60) {
        beacon.breadcrumbs = beacon.breadcrumbs.slice(-60);
      }
      beacon.lat = crumb.lat;
      beacon.lng = crumb.lng;
      beacon.accuracyMeters = crumb.accuracyMeters;
      beacon.updatedAt = new Date().toISOString();
      this.persist();
    }
    return beacon;
  }

  ingestSatelliteFrame(params: {
    hexFrame: string;
    callsign?: string;
    reporterName?: string;
    vesselOrLocation?: string;
    notes?: string;
    constellation?: 'LEO-Burst-A' | 'LEO-Burst-B' | 'COSPAS-406';
    elevationDeg?: number;
    snrDb?: number;
    beaconId?: string;
  }): {packet: SatellitePacket; beacon: DistressBeacon; created: boolean} | {error: string} {
    const decoded = decodeSatelliteFrame(params.hexFrame);
    if (!decoded.valid) {
      return {error: decoded.error || 'Invalid satellite burst frame.'};
    }

    const callsign = (params.callsign || `SAT-${decoded.seq.toString(16).toUpperCase()}`).slice(0, 24);
    const {beacon, created} = this.upsertBeacon({
      id: params.beaconId,
      callsign,
      reporterName: params.reporterName || 'Satellite Beacon Terminal',
      hazard: decoded.hazard,
      severity: decoded.severity,
      lat: decoded.lat,
      lng: decoded.lng,
      peopleCount: decoded.peopleCount,
      batteryPct: decoded.batteryPct,
      vesselOrLocation: params.vesselOrLocation || 'Offshore / Out-of-Coverage Zone',
      notes: params.notes || 'Decoded from 16-byte LEO Satellite Short Burst Data uplink.',
      channel: 'satellite_burst',
      satelliteHexFrame: params.hexFrame.toUpperCase(),
    });

    const packet: SatellitePacket = {
      id: `sat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      beaconId: beacon.id,
      callsign: beacon.callsign,
      hexFrame: params.hexFrame.toUpperCase(),
      byteLength: 16,
      crcValid: decoded.crcValid,
      constellation: params.constellation ?? 'LEO-Burst-A',
      elevationDeg: params.elevationDeg ?? 46,
      snrDb: params.snrDb ?? 16.2,
      lat: decoded.lat,
      lng: decoded.lng,
      hazard: decoded.hazard,
      severity: decoded.severity,
      peopleCount: decoded.peopleCount,
      batteryPct: decoded.batteryPct,
      receivedAt: new Date().toISOString(),
    };

    this.data.satellitePackets.unshift(packet);
    if (this.data.satellitePackets.length > 50) {
      this.data.satellitePackets = this.data.satellitePackets.slice(0, 50);
    }
    this.persist();
    return {packet, beacon, created};
  }

  addMessage(input: {
    id?: string;
    beaconId: string;
    senderRole: 'survivor' | 'rescuer' | 'dispatch';
    senderName: string;
    body: string;
    channel: DispatchMessage['channel'];
    timestamp?: string;
  }): DispatchMessage {
    const id = input.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const existing = this.data.messages.find((m) => m.id === id);
    if (existing) return existing;

    const msg: DispatchMessage = {
      id,
      beaconId: input.beaconId,
      senderRole: input.senderRole,
      senderName: input.senderName.slice(0, 60),
      body: input.body.slice(0, 500),
      channel: input.channel,
      timestamp: input.timestamp || new Date().toISOString(),
    };

    this.data.messages.push(msg);
    if (this.data.messages.length > 200) {
      this.data.messages = this.data.messages.slice(-200);
    }
    this.persist();
    return msg;
  }

  updateRescuerLocation(id: string, lat: number, lng: number, headingDeg?: number): RescuerUnit | null {
    const unit = this.data.rescuers.find((r) => r.id === id);
    if (!unit) return null;
    unit.lat = lat;
    unit.lng = lng;
    if (typeof headingDeg === 'number') unit.headingDeg = headingDeg;
    unit.updatedAt = new Date().toISOString();
    this.persist();
    return unit;
  }

  advanceRescuerTowardTarget(
    id: string,
    minutesStep = 10
  ): {
    rescuer: RescuerUnit;
    beacon: DistressBeacon | null;
    remainingNm: number;
  } | null {
    const unit = this.data.rescuers.find((r) => r.id === id);
    if (!unit) return null;
    const targetBeacon = unit.assignedBeaconId
      ? this.data.beacons.find((b) => b.id === unit.assignedBeaconId) ?? null
      : null;
    if (!targetBeacon) {
      return {rescuer: unit, beacon: null, remainingNm: 0};
    }

    const totalKm = haversineKm(unit.lat, unit.lng, targetBeacon.lat, targetBeacon.lng);
    const stepKm = Math.max(0.5, (unit.speedKnots * 1.852 * minutesStep) / 60);
    const bearing = computeBearingDeg(unit.lat, unit.lng, targetBeacon.lat, targetBeacon.lng);
    const now = new Date().toISOString();

    if (totalKm <= stepKm + 0.5) {
      unit.lat = targetBeacon.lat;
      unit.lng = targetBeacon.lng;
      unit.headingDeg = bearing;
      unit.availability = 'on_scene';
      targetBeacon.status = 'en_route';
      unit.updatedAt = now;
      targetBeacon.updatedAt = now;
      this.persist();
      return {rescuer: unit, beacon: targetBeacon, remainingNm: 0};
    }

    const nextPos = projectDestination(unit.lat, unit.lng, bearing, stepKm);
    unit.lat = nextPos.lat;
    unit.lng = nextPos.lng;
    unit.headingDeg = bearing;
    unit.availability = 'dispatched';
    unit.updatedAt = now;
    if (targetBeacon.status === 'dispatched') {
      targetBeacon.status = 'en_route';
      targetBeacon.updatedAt = now;
    }
    this.persist();
    const remainingNm = Number(
      kmToNauticalMiles(haversineKm(unit.lat, unit.lng, targetBeacon.lat, targetBeacon.lng)).toFixed(1)
    );
    return {rescuer: unit, beacon: targetBeacon, remainingNm};
  }
}

export const rescueStore = new RescueStore();
