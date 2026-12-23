export type HazardType = 'maritime' | 'cyclone' | 'flood' | 'earthquake';

export type DistressSeverity = 'critical' | 'urgent' | 'medical' | 'vessel_adrift';

export type BeaconStatus = 'active' | 'dispatched' | 'en_route' | 'rescued';

export type TransportChannel = 'cellular' | 'mesh' | 'satellite_burst' | 'offline_sync';

export interface GpsBreadcrumb {
  id: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKnots?: number;
  headingDeg?: number;
  timestamp: string;
  source: 'gps_live' | 'gps_cached' | 'manual_fix';
}

export interface DistressBeacon {
  id: string;
  callsign: string;
  reporterName: string;
  hazard: HazardType;
  severity: DistressSeverity;
  status: BeaconStatus;
  lat: number;
  lng: number;
  accuracyMeters: number;
  peopleCount: number;
  batteryPct: number;
  vesselOrLocation: string;
  notes: string;
  iceSummary?: string;
  channel: TransportChannel;
  assignedRescuerId: string | null;
  satelliteHexFrame?: string;
  createdAt: string;
  updatedAt: string;
  breadcrumbs: GpsBreadcrumb[];
}

export interface RescuerUnit {
  id: string;
  callsign: string;
  unitType: 'coast_guard_vessel' | 'sar_helicopter' | 'amphibious_team' | 'medical_urban_sar';
  agency: string;
  lat: number;
  lng: number;
  speedKnots: number;
  headingDeg: number;
  availability: 'available' | 'dispatched' | 'on_scene' | 'off_duty';
  assignedBeaconId: string | null;
  updatedAt: string;
}

export type StationCategory = 'hospital' | 'police_station' | 'rescue_station' | 'on_air_unit';

export type StationFacilityTier =
  | 'emergency_general'
  | 'government'
  | 'specialty_clinic'
  | 'police'
  | 'fire_rescue';

export interface AuthorityStation {
  id: string;
  name: string;
  category: StationCategory;
  facilityTier?: StationFacilityTier;
  address?: string;
  source?: 'OpenStreetMap' | 'User Verified';
  callsign: string;
  lat: number;
  lng: number;
  radioChannel: string;
  emergencyLine: string;
  onDuty: boolean;
  radiusKm: number;
}

export type DeliveryAckStatus = 'delivered' | 'acknowledged' | 'en_route';

export interface AlertDelivery {
  id: string;
  beaconId: string;
  beaconCallsign: string;
  targetId: string;
  targetName: string;
  targetCategory: StationCategory;
  distanceKm: number;
  bearingDeg: number;
  channel: TransportChannel;
  messageSummary: string;
  status: DeliveryAckStatus;
  deliveredAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
}

export interface SafeHaven {
  id: string;
  name: string;
  kind: 'harbor' | 'cyclone_shelter' | 'trauma_center';
  lat: number;
  lng: number;
  capacity: number;
  vhfChannel?: string;
}

export interface SatellitePacket {
  id: string;
  beaconId: string;
  callsign: string;
  hexFrame: string;
  byteLength: number;
  crcValid: boolean;
  constellation: 'LEO-Burst-A' | 'LEO-Burst-B' | 'COSPAS-406';
  elevationDeg: number;
  snrDb: number;
  lat: number;
  lng: number;
  hazard: HazardType;
  severity: DistressSeverity;
  peopleCount: number;
  batteryPct: number;
  receivedAt: string;
}

export interface DispatchMessage {
  id: string;
  beaconId: string;
  senderRole: 'survivor' | 'rescuer' | 'dispatch';
  senderName: string;
  body: string;
  channel: TransportChannel;
  timestamp: string;
}

export interface HazardAdvisory {
  id: string;
  title: string;
  hazard: HazardType;
  region: string;
  summary: string;
  windKnots?: number;
  waveMeters?: number;
  issuedAt: string;
}

export type ComplaintCategory =
  | 'flooded_road'
  | 'cyclone_damage'
  | 'medical_shortage'
  | 'power_outage'
  | 'water_supply'
  | 'maritime_hazard'
  | 'structural_crack';

export type ComplaintStatus = 'open' | 'verified' | 'dispatched' | 'resolved';

export interface ComplaintRecord {
  id: string;
  title: string;
  category: ComplaintCategory;
  severity: 'critical' | 'high' | 'medium';
  status: ComplaintStatus;
  reporterName: string;
  contactInfo?: string;
  locationText: string;
  lat: number;
  lng: number;
  peopleCount?: number;
  iceSummary?: string;
  channel?: TransportChannel;
  satelliteHexFrame?: string;
  description: string;
  assignedAgency?: string;
  acceptedByRescuerId?: string | null;
  acceptedByCallsign?: string | null;
  acceptedAt?: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeatherGridPoint {
  lat: number;
  lng: number;
  temperatureC: number;
  apparentTempC: number;
  humidityPct: number;
  dewPointC: number;
  pressureHpa: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windGustsKmh: number;
  rainMm: number;
  precipitationMm: number;
  cloudCoverPct: number;
  weatherCode: number;
  capeJkg: number;
  visibilityM: number;
  uvIndex: number;
}

export interface HourlyWeatherPoint {
  time: string;
  temperatureC: number;
  apparentTempC?: number;
  humidityPct: number;
  dewPointC?: number;
  precipProbPct: number;
  rainMm: number;
  pressureHpa: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windGustsKmh: number;
  cloudCoverPct?: number;
  capeJkg?: number;
  visibilityMeters?: number;
  uvIndex?: number;
}

export interface DailyWeatherPoint {
  date: string;
  weatherCode: number;
  tempMaxC: number;
  tempMinC: number;
  precipitationSumMm: number;
  windMaxKmh: number;
  gustsMaxKmh: number;
}

export interface MarineSnapshot {
  waveHeightM: number | null;
  waveDirectionDeg: number | null;
  wavePeriodSec: number | null;
  swellHeightM: number | null;
  windWaveHeightM: number | null;
}

export interface CycloneRiskAssessment {
  level: 'low' | 'depression' | 'tropical_storm' | 'severe_cyclone';
  label: string;
  reason: string;
  windKnots: number;
  gustKnots: number;
  pressureHpa: number;
}

export interface LiveWeatherPayload {
  source: string;
  fetchedAt: string;
  lat: number;
  lng: number;
  timezone: string;
  current: {
    temperatureC: number;
    apparentTempC: number;
    humidityPct: number;
    dewPointC: number;
    pressureHpa: number;
    windSpeedKmh: number;
    windDirectionDeg: number;
    windGustsKmh: number;
    rainMm: number;
    precipitationMm: number;
    cloudCoverPct: number;
    weatherCode: number;
    capeJkg: number;
    visibilityM: number;
    uvIndex: number;
  };
  cycloneRisk: CycloneRiskAssessment;
  marine: MarineSnapshot | null;
  hourly: HourlyWeatherPoint[];
  daily: DailyWeatherPoint[];
  grid: WeatherGridPoint[];
  radarOverlay: {
    tileUrlTemplate: string | null;
    generatedAt: number | null;
    radarTime: number | null;
  };
}

export interface LiveDisasterEvent {
  id: string;
  source: 'USGS' | 'NASA EONET';
  hazard: HazardType | 'wildfire' | 'volcano';
  title: string;
  severity: string;
  lat: number;
  lng: number;
  timestamp: string;
  details: string;
  officialUrl: string;
}

export interface RescueStatePayload {
  beacons: DistressBeacon[];
  rescuers: RescuerUnit[];
  safeHavens: SafeHaven[];
  stations: AuthorityStation[];
  deliveries: AlertDelivery[];
  complaints: ComplaintRecord[];
  satellitePackets: SatellitePacket[];
  messages: DispatchMessage[];
  advisories: HazardAdvisory[];
  serverTime: string;
}

export interface OfflineQueuedAction {
  queueId: string;
  kind:
    | 'beacon'
    | 'breadcrumb'
    | 'satellite_frame'
    | 'message'
    | 'complaint'
    | 'rescuer_register'
    | 'rescuer_duty'
    | 'accept_complaint'
    | 'update_complaint'
    | 'accept_mission'
    | 'update_beacon';
  payload: Record<string, unknown>;
  queuedAt: string;
}

export interface EmergencyProfile {
  fullName: string;
  bloodGroup: string;
  medicalConditions: string;
  emergencyContact: string;
  phone?: string;
  homeHarbor?: string;
  boatName?: string;
  crewSize?: number;
  vesselMmsi: string;
  hullColor: string;
  lifeRaftCapacity: number;
  photoDataUrl?: string;
}

export interface RescuerProfile {
  fullName: string;
  roleTitle: string;
  badgeOrId: string;
  agency: string;
  unitCallsign: string;
  vesselType: RescuerUnit['unitType'];
  homePort: string;
  phoneOrVhf: string;
  emergencyRadio: string;
  certifications: string;
  crewCapacity: number;
  photoDataUrl?: string;
}

export interface MeshPeerPacket {
  packetId: string;
  senderPeerId: string;
  callsign: string;
  hazard: HazardType;
  lat: number;
  lng: number;
  peopleCount: number;
  batteryPct: number;
  hexFrame: string;
  iceSummary?: string;
  hops: number;
  sentAt: string;
}
