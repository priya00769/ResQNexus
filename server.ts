import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import {WebSocket, WebSocketServer} from 'ws';
import {
  fetchLiveDisasterEvents,
  fetchNearbyRealStations,
  fetchWindyLikeWeather,
  geocodeLocality,
  searchNamedEmergencyPlaces,
} from './server/externalFeeds.ts';
import {
  askVoiceAssistant,
  getServerTranslationCache,
  transcribeAudioClip,
  translateBatchToLanguage,
  type AssistantHistoryTurn,
  type SupportedLang,
} from './server/gemini.ts';
import {
  beaconToCapXml,
  dispatchToAgencyWebhook,
  getGatewayConfigStatus,
  stateToGeoJson,
} from './server/agencyGateway.ts';
import {fetchOfficialGovernmentAlerts} from './server/officialAlerts.ts';
import {runEmergencyTriage} from './server/triage.ts';
import {rescueStore} from './server/store.ts';
import type {ComplaintCategory, ComplaintStatus, OfflineQueuedAction} from './src/types/rescue.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({limit: '10mb'}));

  const server = http.createServer(app);
  const wss = new WebSocketServer({noServer: true});

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } else if (isProduction) {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  function broadcastEvent(type: string, payload: unknown) {
    const serialized = JSON.stringify({type, payload, timestamp: new Date().toISOString()});
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  const meshPeers = new Map<string, WebSocket>();

  wss.on('connection', (ws) => {
    let registeredPeerId: string | null = null;
    ws.send(JSON.stringify({type: 'init', payload: rescueStore.getState()}));
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          peerId?: string;
          targetPeerId?: string;
          signal?: unknown;
        };
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({type: 'pong', timestamp: new Date().toISOString()}));
        } else if (msg.type === 'sync:request') {
          ws.send(JSON.stringify({type: 'init', payload: rescueStore.getState()}));
        } else if (msg.type === 'mesh:register' && typeof msg.peerId === 'string' && msg.peerId.length <= 40) {
          registeredPeerId = msg.peerId;
          meshPeers.set(registeredPeerId, ws);
          ws.send(
            JSON.stringify({
              type: 'mesh:peers',
              peers: Array.from(meshPeers.keys()).filter((id) => id !== registeredPeerId),
            })
          );
          broadcastEvent('mesh:peer-list', Array.from(meshPeers.keys()));
        } else if (msg.type === 'webrtc:signal' && registeredPeerId && typeof msg.targetPeerId === 'string') {
          const targetWs = meshPeers.get(msg.targetPeerId);
          if (targetWs && targetWs.readyState === WebSocket.OPEN) {
            targetWs.send(
              JSON.stringify({
                type: 'webrtc:signal',
                fromPeerId: registeredPeerId,
                signal: msg.signal,
              })
            );
          }
        }
      } catch {
        // Ignore malformed client frames
      }
    });
    ws.on('close', () => {
      if (registeredPeerId) {
        meshPeers.delete(registeredPeerId);
        broadcastEvent('mesh:peer-list', Array.from(meshPeers.keys()));
      }
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ok: true, clients: wss.clients.size, serverTime: new Date().toISOString()});
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const packageName = process.env.PLAY_ANDROID_PACKAGE?.trim() || 'app.resqnexus.twa';
    const rawFp = process.env.PLAY_SHA256_FINGERPRINT?.trim() || '';
    const fingerprints = rawFp
      ? rawFp.split(',').map((s) => s.trim()).filter(Boolean)
      : ['REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT'];
    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  app.get('/privacy', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ResQnexus Privacy &amp; Data Safety Policy</title></head>
<body style="font-family:system-ui,sans-serif;max-width:740px;margin:40px auto;padding:0 20px;line-height:1.6;color:#0f172a">
<h1>ResQnexus Privacy &amp; Google Play Data Safety Policy</h1>
<p><strong>Effective Date:</strong> December 16, 2026</p>
<h2>1. Location Data</h2>
<p>ResQnexus accesses precise device GPS location only when you enable offline GPS tracking, query local weather/nearby emergency stations, or transmit an emergency SOS distress signal or disaster complaint.</p>
<h2>2. Medical &amp; Vessel (ICE) Profile</h2>
<p>Optional In-Case-of-Emergency details (blood group, medical conditions, vessel MMSI, emergency contact) are stored locally on your device in IndexedDB and are transmitted to rescue partners only when you explicitly choose to attach them to an SOS broadcast.</p>
<h2>3. Data Sharing &amp; Third-Party Services</h2>
<p>Live weather forecasts use Open-Meteo and RainViewer; real hazard feeds use USGS and NASA EONET; nearby stations use OpenStreetMap Nominatim; interactive maps use Google Maps Platform. ResQnexus contains no third-party ad networks and does not sell personal data.</p>
<h2>4. Emergency Disclaimer</h2>
<p>ResQnexus is an emergency coordination and situational awareness tool and does not replace official national emergency numbers (112, 108, 911, Coast Guard VHF Ch 16) when voice channels are reachable.</p>
</body></html>`);
  });

  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({error: 'Valid lat and lng query parameters are required.'});
      return;
    }
    try {
      const payload = await fetchWindyLikeWeather(lat, lng);
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to fetch live weather prediction data.',
      });
    }
  });

  app.get('/api/live-hazards', async (_req, res) => {
    try {
      const events = await fetchLiveDisasterEvents();
      res.json({events, fetchedAt: new Date().toISOString()});
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to fetch live USGS / NASA disaster feeds.',
      });
    }
  });

  app.get('/api/nearby-stations', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const rawRadius = Number(req.query.radiusKm);
    const radiusKm = Number.isFinite(rawRadius) ? Math.max(3, Math.min(100, Math.round(rawRadius))) : 12;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({error: 'Valid lat and lng query parameters are required.'});
      return;
    }
    try {
      const found = await fetchNearbyRealStations(lat, lng, radiusKm);
      const merged = rescueStore.mergeNearbyStations(found, lat, lng, radiusKm);
      if (found.length > 0) {
        broadcastEvent('state:sync', rescueStore.getState());
      }
      res.json({discovered: found.length, radiusKm, stations: merged});
    } catch {
      res.status(502).json({error: 'Unable to reach OpenStreetMap station lookup service.'});
    }
  });

  app.get('/api/geocode', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length < 2) {
      res.status(400).json({error: 'Query parameter q (min 2 chars) is required.'});
      return;
    }
    try {
      const results = await geocodeLocality(q);
      res.json({results});
    } catch {
      res.status(502).json({error: 'Unable to geocode area query.'});
    }
  });

  app.get('/api/stations/search-name', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!q || q.length < 2 || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({error: 'Valid q, lat, and lng query parameters are required.'});
      return;
    }
    try {
      const results = await searchNamedEmergencyPlaces(q, lat, lng);
      res.json({results});
    } catch {
      res.status(502).json({error: 'Unable to search named facilities.'});
    }
  });

  app.get('/api/state', (_req, res) => {
    res.json(rescueStore.getState());
  });

  app.post('/api/beacons', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({error: 'Valid WGS-84 lat and lng coordinates are required.'});
      return;
    }

    const {beacon, created} = rescueStore.upsertBeacon({
      id: typeof body.id === 'string' ? body.id : undefined,
      callsign: typeof body.callsign === 'string' ? body.callsign : undefined,
      reporterName: typeof body.reporterName === 'string' ? body.reporterName : undefined,
      hazard: body.hazard as any,
      severity: body.severity as any,
      lat,
      lng,
      accuracyMeters: Number.isFinite(Number(body.accuracyMeters)) ? Number(body.accuracyMeters) : 12,
      peopleCount: Number.isFinite(Number(body.peopleCount)) ? Number(body.peopleCount) : 1,
      batteryPct: Number.isFinite(Number(body.batteryPct)) ? Number(body.batteryPct) : 50,
      vesselOrLocation: typeof body.vesselOrLocation === 'string' ? body.vesselOrLocation : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
      iceSummary: typeof body.iceSummary === 'string' ? body.iceSummary : undefined,
      channel: (body.channel as any) ?? 'cellular',
      breadcrumbs: Array.isArray(body.breadcrumbs) ? body.breadcrumbs : undefined,
      createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
    });

    broadcastEvent(created ? 'beacon:created' : 'beacon:updated', beacon);
    if (created) {
      broadcastEvent('state:sync', rescueStore.getState());
    }
    res.status(created ? 201 : 200).json({beacon, created});
  });

  app.patch('/api/beacons/:id', (req, res) => {
    const {id} = req.params;
    const body = req.body as {status?: any; assignedRescuerId?: string | null; notes?: string};
    const updated = rescueStore.updateBeacon(id, body);
    if (!updated) {
      res.status(404).json({error: 'Beacon not found.'});
      return;
    }
    broadcastEvent('state:sync', rescueStore.getState());
    res.json({beacon: updated});
  });

  app.post('/api/beacons/:id/breadcrumbs', (req, res) => {
    const {id} = req.params;
    const body = req.body as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({error: 'Valid lat/lng required.'});
      return;
    }

    const updated = rescueStore.appendBreadcrumb(id, {
      id: typeof body.id === 'string' ? body.id : `bc-${Date.now()}`,
      lat,
      lng,
      accuracyMeters: Number.isFinite(Number(body.accuracyMeters)) ? Number(body.accuracyMeters) : 15,
      speedKnots: Number.isFinite(Number(body.speedKnots)) ? Number(body.speedKnots) : undefined,
      headingDeg: Number.isFinite(Number(body.headingDeg)) ? Number(body.headingDeg) : undefined,
      timestamp: typeof body.timestamp === 'string' ? body.timestamp : new Date().toISOString(),
      source: (body.source as any) ?? 'gps_live',
    });

    if (!updated) {
      res.status(404).json({error: 'Beacon not found.'});
      return;
    }

    broadcastEvent('beacon:updated', updated);
    res.json({beacon: updated});
  });

  app.post('/api/satellite/uplink', (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (typeof body.hexFrame !== 'string') {
      res.status(400).json({error: 'hexFrame string is required.'});
      return;
    }

    const result = rescueStore.ingestSatelliteFrame({
      hexFrame: body.hexFrame,
      callsign: typeof body.callsign === 'string' ? body.callsign : undefined,
      reporterName: typeof body.reporterName === 'string' ? body.reporterName : undefined,
      vesselOrLocation: typeof body.vesselOrLocation === 'string' ? body.vesselOrLocation : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
      constellation: body.constellation as any,
      elevationDeg: Number.isFinite(Number(body.elevationDeg)) ? Number(body.elevationDeg) : undefined,
      snrDb: Number.isFinite(Number(body.snrDb)) ? Number(body.snrDb) : undefined,
      beaconId: typeof body.beaconId === 'string' ? body.beaconId : undefined,
    });

    if ('error' in result) {
      res.status(400).json({error: result.error});
      return;
    }

    broadcastEvent('satellite:packet', result.packet);
    broadcastEvent(result.created ? 'beacon:created' : 'beacon:updated', result.beacon);
    broadcastEvent('state:sync', rescueStore.getState());
    res.status(201).json(result);
  });

  app.post('/api/messages', (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (typeof body.beaconId !== 'string' || typeof body.body !== 'string' || !body.body.trim()) {
      res.status(400).json({error: 'beaconId and message body are required.'});
      return;
    }

    const msg = rescueStore.addMessage({
      id: typeof body.id === 'string' ? body.id : undefined,
      beaconId: body.beaconId,
      senderRole: (body.senderRole as any) ?? 'survivor',
      senderName: typeof body.senderName === 'string' ? body.senderName : 'Field Unit',
      body: body.body.trim(),
      channel: (body.channel as any) ?? 'cellular',
      timestamp: typeof body.timestamp === 'string' ? body.timestamp : undefined,
    });

    broadcastEvent('message:created', msg);
    res.status(201).json({message: msg});
  });

  app.post('/api/rescuers/:id/location', (req, res) => {
    const {id} = req.params;
    const body = req.body as {lat?: number; lng?: number; headingDeg?: number};
    if (!Number.isFinite(Number(body.lat)) || !Number.isFinite(Number(body.lng))) {
      res.status(400).json({error: 'Valid lat/lng required.'});
      return;
    }
    const unit = rescueStore.updateRescuerLocation(id, Number(body.lat), Number(body.lng), body.headingDeg);
    if (!unit) {
      res.status(404).json({error: 'Rescue unit not found.'});
      return;
    }
    broadcastEvent('rescuer:updated', unit);
    res.json({rescuer: unit});
  });

  app.post('/api/rescuers/:id/advance', (req, res) => {
    const {id} = req.params;
    const minutes = Number((req.body as {minutes?: number})?.minutes ?? 10);
    const result = rescueStore.advanceRescuerTowardTarget(id, Number.isFinite(minutes) ? minutes : 10);
    if (!result) {
      res.status(404).json({error: 'Rescue unit not found.'});
      return;
    }
    broadcastEvent('state:sync', rescueStore.getState());
    res.json(result);
  });

  app.post('/api/beacons/:id/accept', (req, res) => {
    const {id} = req.params;
    const body = req.body as {rescuerId?: unknown};
    if (typeof body.rescuerId !== 'string' || !body.rescuerId.trim()) {
      res.status(400).json({error: 'Valid rescuerId is required.'});
      return;
    }
    const result = rescueStore.acceptBeaconMission(id, body.rescuerId.trim());
    if ('error' in result) {
      res.status(result.statusCode).json({error: result.error});
      return;
    }
    broadcastEvent('state:sync', rescueStore.getState());
    res.json(result);
  });

  app.post('/api/rescuers/:id/toggle-duty', (req, res) => {
    const {id} = req.params;
    const body = req.body as {onDuty?: unknown};
    if (typeof body.onDuty !== 'boolean') {
      res.status(400).json({error: 'Boolean onDuty flag is required.'});
      return;
    }
    const unit = rescueStore.toggleRescuerDuty(id, body.onDuty);
    if (!unit) {
      res.status(404).json({error: 'Rescue unit not found.'});
      return;
    }
    broadcastEvent('state:sync', rescueStore.getState());
    res.json({rescuer: unit});
  });

  app.post('/api/deliveries/:id/ack', (req, res) => {
    const {id} = req.params;
    const body = req.body as {status?: unknown; acknowledgedBy?: unknown};
    const status = body.status;
    if (status !== 'acknowledged' && status !== 'en_route') {
      res.status(400).json({error: 'status must be acknowledged or en_route.'});
      return;
    }
    const ackBy = typeof body.acknowledgedBy === 'string' ? body.acknowledgedBy : 'Station Duty Desk';
    const delivery = rescueStore.acknowledgeDelivery(id, status, ackBy);
    if (!delivery) {
      res.status(404).json({error: 'Alert delivery record not found.'});
      return;
    }
    broadcastEvent('state:sync', rescueStore.getState());
    res.json({delivery});
  });

  app.post('/api/rescuers/register', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (typeof body.callsign !== 'string' || !body.callsign.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({error: 'callsign, lat, and lng are required to check in a rescue unit.'});
      return;
    }
    const allowedTypes = new Set(['coast_guard_vessel', 'sar_helicopter', 'amphibious_team', 'medical_urban_sar']);
    const unitType = allowedTypes.has(String(body.unitType))
      ? (body.unitType as any)
      : 'coast_guard_vessel';
    const unit = rescueStore.registerRescuerUnit({
      callsign: body.callsign,
      unitType,
      agency: typeof body.agency === 'string' ? body.agency : 'Field Rescue Unit',
      lat,
      lng,
      speedKnots: Number.isFinite(Number(body.speedKnots)) ? Number(body.speedKnots) : undefined,
    });
    broadcastEvent('state:sync', rescueStore.getState());
    res.status(201).json({rescuer: unit});
  });

  app.post('/api/stations/register', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (
      typeof body.name !== 'string' ||
      !body.name.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({error: 'Station name and valid WGS-84 lat/lng are required.'});
      return;
    }
    const allowedCats = new Set(['hospital', 'police_station', 'rescue_station', 'on_air_unit']);
    const category = allowedCats.has(String(body.category)) ? (body.category as any) : 'rescue_station';
    const station = rescueStore.registerStation({
      name: body.name.trim(),
      category,
      callsign: typeof body.callsign === 'string' && body.callsign.trim() ? body.callsign.trim() : 'STN-LOCAL',
      lat,
      lng,
      radioChannel: typeof body.radioChannel === 'string' ? body.radioChannel : 'VHF CH 16',
      emergencyLine: typeof body.emergencyLine === 'string' ? body.emergencyLine : '112',
      address: typeof body.address === 'string' ? body.address.trim() : undefined,
    });
    broadcastEvent('state:sync', rescueStore.getState());
    res.status(201).json({station});
  });

  app.post('/api/complaints', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (
      typeof body.title !== 'string' ||
      !body.title.trim() ||
      typeof body.description !== 'string' ||
      !body.description.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({error: 'Title, description, and valid WGS-84 coordinates are required.'});
      return;
    }
    const validCats = new Set<ComplaintCategory>([
      'flooded_road',
      'cyclone_damage',
      'medical_shortage',
      'power_outage',
      'water_supply',
      'maritime_hazard',
      'structural_crack',
    ]);
    const category: ComplaintCategory = validCats.has(body.category as ComplaintCategory)
      ? (body.category as ComplaintCategory)
      : 'cyclone_damage';
    const severity =
      body.severity === 'critical' || body.severity === 'high' || body.severity === 'medium'
        ? body.severity
        : 'high';

    const complaint = rescueStore.addComplaint({
      id: typeof body.id === 'string' ? body.id : undefined,
      title: body.title,
      category,
      severity,
      reporterName: typeof body.reporterName === 'string' ? body.reporterName : 'Citizen',
      contactInfo: typeof body.contactInfo === 'string' ? body.contactInfo : undefined,
      locationText: typeof body.locationText === 'string' ? body.locationText : `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      lat,
      lng,
      peopleCount: Number.isFinite(Number(body.peopleCount)) ? Number(body.peopleCount) : 1,
      iceSummary: typeof body.iceSummary === 'string' ? body.iceSummary : undefined,
      channel: (body.channel as any) ?? 'cellular',
      satelliteHexFrame: typeof body.satelliteHexFrame === 'string' ? body.satelliteHexFrame : undefined,
      description: body.description,
      createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
    });
    broadcastEvent('state:sync', rescueStore.getState());
    res.status(201).json({complaint});
  });

  app.post('/api/complaints/:id/accept', (req, res) => {
    const {id} = req.params;
    const body = req.body as {rescuerId?: unknown; note?: unknown};
    if (typeof body.rescuerId !== 'string' || !body.rescuerId.trim()) {
      res.status(400).json({error: 'Valid rescuerId is required to accept a rescue complaint.'});
      return;
    }
    const result = rescueStore.acceptComplaintRescue(
      id,
      body.rescuerId.trim(),
      typeof body.note === 'string' ? body.note : undefined
    );
    if ('error' in result) {
      res.status(result.statusCode).json({error: result.error});
      return;
    }
    broadcastEvent('state:sync', rescueStore.getState());
    res.json(result);
  });

  app.patch('/api/complaints/:id', (req, res) => {
    const {id} = req.params;
    const body = req.body as {status?: unknown; assignedAgency?: unknown; resolutionNote?: unknown};
    const validStatuses = new Set<ComplaintStatus>(['open', 'verified', 'dispatched', 'resolved']);
    const status = validStatuses.has(body.status as ComplaintStatus)
      ? (body.status as ComplaintStatus)
      : undefined;
    const updated = rescueStore.updateComplaint(id, {
      status,
      assignedAgency: typeof body.assignedAgency === 'string' ? body.assignedAgency : undefined,
      resolutionNote: typeof body.resolutionNote === 'string' ? body.resolutionNote : undefined,
    });
    if (!updated) {
      res.status(404).json({error: 'Complaint record not found.'});
      return;
    }
    broadcastEvent('state:sync', rescueStore.getState());
    res.json({complaint: updated});
  });

  app.post('/api/sync', (req, res) => {
    const body = req.body as {actions?: OfflineQueuedAction[]};
    const actions = Array.isArray(body.actions) ? body.actions : [];
    const processedIds: string[] = [];

    for (const action of actions) {
      if (!action || !action.queueId || !action.payload) continue;
      if (action.kind === 'beacon') {
        const p = action.payload;
        if (Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
          rescueStore.upsertBeacon({
            ...(p as any),
            lat: Number(p.lat),
            lng: Number(p.lng),
            channel: 'offline_sync',
          });
          processedIds.push(action.queueId);
        }
      } else if (action.kind === 'breadcrumb') {
        const p = action.payload;
        if (typeof p.beaconId === 'string' && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
          rescueStore.appendBreadcrumb(p.beaconId, {
            id: typeof p.id === 'string' ? p.id : `bc-${action.queueId}`,
            lat: Number(p.lat),
            lng: Number(p.lng),
            accuracyMeters: Number(p.accuracyMeters ?? 15),
            timestamp: typeof p.timestamp === 'string' ? p.timestamp : action.queuedAt,
            source: 'gps_cached',
          });
          processedIds.push(action.queueId);
        }
      } else if (action.kind === 'satellite_frame') {
        const p = action.payload;
        if (typeof p.hexFrame === 'string') {
          const out = rescueStore.ingestSatelliteFrame({
            hexFrame: p.hexFrame,
            callsign: typeof p.callsign === 'string' ? p.callsign : undefined,
            reporterName: typeof p.reporterName === 'string' ? p.reporterName : undefined,
            vesselOrLocation: typeof p.vesselOrLocation === 'string' ? p.vesselOrLocation : undefined,
            notes: typeof p.notes === 'string' ? p.notes : undefined,
            beaconId: typeof p.beaconId === 'string' ? p.beaconId : undefined,
          });
          if (!('error' in out)) {
            processedIds.push(action.queueId);
          }
        }
      } else if (action.kind === 'message') {
        const p = action.payload;
        if (typeof p.beaconId === 'string' && typeof p.body === 'string') {
          rescueStore.addMessage({
            id: typeof p.id === 'string' ? p.id : `msg-${action.queueId}`,
            beaconId: p.beaconId,
            senderRole: (p.senderRole as any) ?? 'survivor',
            senderName: typeof p.senderName === 'string' ? p.senderName : 'Offline Survivor',
            body: p.body,
            channel: 'offline_sync',
            timestamp: action.queuedAt,
          });
          processedIds.push(action.queueId);
        }
      } else if (action.kind === 'complaint') {
        const p = action.payload;
        if (
          typeof p.title === 'string' &&
          p.title.trim() &&
          typeof p.description === 'string' &&
          p.description.trim() &&
          Number.isFinite(Number(p.lat)) &&
          Number.isFinite(Number(p.lng))
        ) {
          rescueStore.addComplaint({
            id: typeof p.id === 'string' ? p.id : `cmp-${action.queueId}`,
            title: p.title,
            category: (p.category as ComplaintCategory) ?? 'cyclone_damage',
            severity: (p.severity as any) ?? 'high',
            reporterName: typeof p.reporterName === 'string' ? p.reporterName : 'Offline Citizen',
            contactInfo: typeof p.contactInfo === 'string' ? p.contactInfo : undefined,
            locationText:
              typeof p.locationText === 'string'
                ? p.locationText
                : `${Number(p.lat).toFixed(4)}, ${Number(p.lng).toFixed(4)}`,
            lat: Number(p.lat),
            lng: Number(p.lng),
            peopleCount: Number.isFinite(Number(p.peopleCount)) ? Number(p.peopleCount) : 1,
            iceSummary: typeof p.iceSummary === 'string' ? p.iceSummary : undefined,
            channel: 'offline_sync',
            satelliteHexFrame: typeof p.satelliteHexFrame === 'string' ? p.satelliteHexFrame : undefined,
            description: p.description,
            createdAt: action.queuedAt,
          });
          processedIds.push(action.queueId);
        }
      } else if (action.kind === 'rescuer_register') {
        const p = action.payload;
        if (typeof p.callsign === 'string' && p.callsign.trim() && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
          const allowedTypes = new Set(['coast_guard_vessel', 'sar_helicopter', 'amphibious_team', 'medical_urban_sar']);
          rescueStore.registerRescuerUnit({
            id: typeof p.id === 'string' ? p.id : undefined,
            callsign: p.callsign,
            unitType: allowedTypes.has(String(p.unitType)) ? (p.unitType as any) : 'coast_guard_vessel',
            agency: typeof p.agency === 'string' ? p.agency : 'Marine Rescue Unit',
            lat: Number(p.lat),
            lng: Number(p.lng),
            speedKnots: Number.isFinite(Number(p.speedKnots)) ? Number(p.speedKnots) : undefined,
          });
          processedIds.push(action.queueId);
        }
      } else if (action.kind === 'rescuer_duty') {
        const p = action.payload;
        if (typeof p.rescuerId === 'string' && typeof p.onDuty === 'boolean') {
          rescueStore.toggleRescuerDuty(p.rescuerId, p.onDuty);
          processedIds.push(action.queueId);
        }
      } else if (action.kind === 'accept_complaint') {
        const p = action.payload;
        if (typeof p.complaintId === 'string' && typeof p.rescuerId === 'string') {
          const resAccept = rescueStore.acceptComplaintRescue(
            p.complaintId,
            p.rescuerId,
            typeof p.note === 'string' ? p.note : undefined
          );
          if (!('error' in resAccept) || resAccept.statusCode === 404) {
            processedIds.push(action.queueId);
          }
        }
      } else if (action.kind === 'update_complaint') {
        const p = action.payload;
        if (typeof p.id === 'string') {
          const validStatuses = new Set<ComplaintStatus>(['open', 'verified', 'dispatched', 'resolved']);
          rescueStore.updateComplaint(p.id, {
            status: validStatuses.has(p.status as ComplaintStatus) ? (p.status as ComplaintStatus) : undefined,
            assignedAgency: typeof p.assignedAgency === 'string' ? p.assignedAgency : undefined,
            resolutionNote: typeof p.resolutionNote === 'string' ? p.resolutionNote : undefined,
          });
          processedIds.push(action.queueId);
        }
      } else if (action.kind === 'accept_mission') {
        const p = action.payload;
        if (typeof p.beaconId === 'string' && typeof p.rescuerId === 'string') {
          const resMission = rescueStore.acceptBeaconMission(p.beaconId, p.rescuerId);
          if (!('error' in resMission) || resMission.statusCode === 404) {
            processedIds.push(action.queueId);
          }
        }
      } else if (action.kind === 'update_beacon') {
        const p = action.payload;
        if (typeof p.id === 'string') {
          rescueStore.updateBeacon(p.id, {
            status: p.status as any,
            assignedRescuerId: p.assignedRescuerId as any,
            notes: typeof p.notes === 'string' ? p.notes : undefined,
          });
          processedIds.push(action.queueId);
        }
      }
    }

    const state = rescueStore.getState();
    broadcastEvent('state:sync', state);
    res.json({processedIds, state});
  });

  app.get('/api/translation-cache/:lang', (req, res) => {
    const lang = req.params.lang;
    if (lang !== 'te' && lang !== 'ta' && lang !== 'hi') {
      res.status(400).json({error: 'lang must be te, ta, or hi'});
      return;
    }
    res.json({translations: getServerTranslationCache(lang)});
  });

  app.post('/api/translate', async (req, res) => {
    try {
      const targetLang = req.body?.targetLang;
      const texts = req.body?.texts;
      if (targetLang !== 'te' && targetLang !== 'ta' && targetLang !== 'hi') {
        res.status(400).json({error: 'targetLang must be one of: te, ta, hi'});
        return;
      }
      if (!Array.isArray(texts) || texts.length === 0) {
        res.status(400).json({error: 'texts must be a non-empty array of strings'});
        return;
      }
      const cleaned = texts
        .slice(0, 60)
        .map((t) => (typeof t === 'string' ? t.slice(0, 1200) : String(t ?? '')));
      const translations = await translateBatchToLanguage(cleaned, targetLang);
      res.json({translations});
    } catch (err) {
      const e = err as {statusCode?: number; message?: string};
      res.status(e.statusCode ?? 502).json({
        error: e.message || 'Translation failed.',
      });
    }
  });

  app.post('/api/transcribe-audio', async (req, res) => {
    try {
      const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'audio/webm';
      const rawLang = req.body?.language;
      const preferredLang: SupportedLang =
        rawLang === 'te' || rawLang === 'ta' || rawLang === 'hi' || rawLang === 'en' ? rawLang : 'en';

      if (!audioBase64 || audioBase64.length < 100) {
        res.status(400).json({error: 'Recorded audio is empty. Please speak clearly and try again.'});
        return;
      }
      const result = await transcribeAudioClip(audioBase64, mimeType, preferredLang);
      res.json(result);
    } catch (err) {
      const e = err as {statusCode?: number; message?: string};
      res.status(e.statusCode ?? 502).json({
        error: e.message || 'Could not transcribe voice recording.',
      });
    }
  });

  app.post('/api/ai-assistant', async (req, res) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const rawLang = req.body?.language;
      const language: SupportedLang =
        rawLang === 'te' || rawLang === 'ta' || rawLang === 'hi' || rawLang === 'en' ? rawLang : 'en';
      const role = req.body?.role === 'rescuer' ? 'rescuer' : 'survivor';

      if (!question || question.length > 800) {
        res.status(400).json({error: 'Please ask a question (up to 800 characters).'});
        return;
      }

      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
      const history: AssistantHistoryTurn[] = rawHistory
        .slice(-6)
        .filter(
          (item: unknown): item is AssistantHistoryTurn =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as AssistantHistoryTurn).role === 'user' || (item as AssistantHistoryTurn).role === 'assistant') &&
            typeof (item as AssistantHistoryTurn).text === 'string'
        )
        .map((item: AssistantHistoryTurn) => ({role: item.role, text: item.text.slice(0, 600)}));

      const rawCtx = req.body?.context;
      const context =
        rawCtx && typeof rawCtx === 'object'
          ? {
              isOnline: typeof rawCtx.isOnline === 'boolean' ? rawCtx.isOnline : undefined,
              lat: Number.isFinite(Number(rawCtx.lat)) ? Number(rawCtx.lat) : undefined,
              lng: Number.isFinite(Number(rawCtx.lng)) ? Number(rawCtx.lng) : undefined,
              batterySaver: typeof rawCtx.batterySaver === 'boolean' ? rawCtx.batterySaver : undefined,
            }
          : undefined;

      const {answer, detectedLang} = await askVoiceAssistant({question, language, role, history, context});
      res.json({answer, detectedLang});
    } catch (err) {
      const e = err as {statusCode?: number; message?: string};
      res.status(e.statusCode ?? 502).json({
        error: e.message || 'Voice AI Helper could not answer right now.',
      });
    }
  });

  // Feature 6: Advanced AI-assisted emergency triage & prioritization
  app.post('/api/triage', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !notes) {
      res.status(400).json({error: 'Valid lat, lng, and incident notes are required for AI triage.'});
      return;
    }
    try {
      const langRaw = body.language;
      const language =
        langRaw === 'te' || langRaw === 'ta' || langRaw === 'hi' || langRaw === 'en' ? langRaw : 'en';
      const result = await runEmergencyTriage({
        title: typeof body.title === 'string' ? body.title.slice(0, 120) : undefined,
        hazard: typeof body.hazard === 'string' ? body.hazard.slice(0, 40) : 'maritime',
        severityHint: typeof body.severityHint === 'string' ? body.severityHint.slice(0, 40) : undefined,
        peopleCount: Number.isFinite(Number(body.peopleCount)) ? Math.max(1, Number(body.peopleCount)) : 1,
        batteryPct: Number.isFinite(Number(body.batteryPct)) ? Number(body.batteryPct) : undefined,
        lat,
        lng,
        notes: notes.slice(0, 1000),
        iceSummary: typeof body.iceSummary === 'string' ? body.iceSummary.slice(0, 300) : undefined,
        windKnots: Number.isFinite(Number(body.windKnots)) ? Number(body.windKnots) : undefined,
        waveMeters: Number.isFinite(Number(body.waveMeters)) ? Number(body.waveMeters) : undefined,
        language,
      });
      res.json(result);
    } catch (err) {
      const e = err as {statusCode?: number; message?: string};
      res.status(e.statusCode ?? 502).json({error: e.message || 'AI emergency triage failed.'});
    }
  });

  // Feature 7: Official government disaster alerts aggregator (GDACS, NDMA SACHET, USGS, NASA EONET)
  app.get('/api/official-alerts', async (req, res) => {
    try {
      const force = req.query.force === '1';
      const payload = await fetchOfficialGovernmentAlerts(force);
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to fetch official government alerts.',
      });
    }
  });

  // Feature 1: Coast Guard & Disaster Management CAP 1.2 XML / GeoJSON Gateway
  app.get('/api/gateway/status', (_req, res) => {
    res.json(getGatewayConfigStatus());
  });

  app.get('/api/gateway/geojson', (_req, res) => {
    const st = rescueStore.getState();
    const collection = stateToGeoJson(st.beacons, st.complaints);
    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    res.json(collection);
  });

  app.get('/api/gateway/cap/:beaconId', (req, res) => {
    const st = rescueStore.getState();
    const beacon = st.beacons.find((b) => b.id === req.params.beaconId);
    if (!beacon) {
      res.status(404).json({error: 'Beacon not found.'});
      return;
    }
    const xml = beaconToCapXml(beacon);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  app.post('/api/gateway/dispatch', async (req, res) => {
    const body = req.body as {
      target?: string;
      format?: string;
      beaconId?: string;
    };
    const target = body.target === 'disaster_mgmt' ? 'disaster_mgmt' : 'coast_guard';
    const format = body.format === 'geojson' ? 'geojson' : 'cap_xml';
    const st = rescueStore.getState();

    let payload = '';
    if (format === 'cap_xml') {
      const beacon = st.beacons.find((b) => b.id === body.beaconId);
      if (!beacon) {
        res.status(404).json({error: 'Select an existing distress beacon before dispatching CAP 1.2 XML.'});
        return;
      }
      payload = beaconToCapXml(beacon);
    } else {
      payload = JSON.stringify(stateToGeoJson(st.beacons, st.complaints), null, 2);
    }

    const result = await dispatchToAgencyWebhook({target, format, payload});
    res.status(result.ok ? 200 : result.configured ? 502 : 503).json(result);
  });

  // Return JSON 404 for unknown API endpoints instead of SPA index.html
  app.all('/api/*', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  // Clean JSON error handler (e.g. malformed request body)
  app.use(
    (
      err: {status?: number; statusCode?: number; message?: string},
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status = err?.status ?? err?.statusCode ?? 500;
      res.status(status).json({
        error: status === 400 ? 'Invalid request payload.' : err?.message || 'Internal server error.',
      });
    }
  );

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server,
          path: '/__vite_ws',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ResQnexus full-stack server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    for (const client of wss.clients) {
      client.close();
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
