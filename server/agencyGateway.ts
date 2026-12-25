import crypto from 'node:crypto';
import type {ComplaintRecord, DistressBeacon} from '../src/types/rescue.ts';

function xmlEscape(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getGatewayConfigStatus() {
  const coastGuardUrl = process.env.COAST_GUARD_WEBHOOK_URL?.trim() || '';
  const disasterMgmtUrl = process.env.DISASTER_MGMT_WEBHOOK_URL?.trim() || '';
  const hasSecret = Boolean(process.env.GOV_WEBHOOK_SECRET?.trim());
  return {
    coastGuardConfigured: coastGuardUrl.startsWith('https://') || coastGuardUrl.startsWith('http://'),
    disasterMgmtConfigured: disasterMgmtUrl.startsWith('https://') || disasterMgmtUrl.startsWith('http://'),
    hmacSigningEnabled: hasSecret,
    standards: ['CAP 1.2 XML (OASIS)', 'GeoJSON RFC 7946', 'HMAC-SHA256 Signed Webhook'],
    note:
      coastGuardUrl || disasterMgmtUrl
        ? 'Live official agency webhook URLs configured via environment variables.'
        : 'Agency MOU webhook credentials are not configured yet. Export standards-compliant CAP 1.2 XML or GeoJSON below, or set COAST_GUARD_WEBHOOK_URL / DISASTER_MGMT_WEBHOOK_URL in server secrets.',
  };
}

export function beaconToCapXml(beacon: DistressBeacon): string {
  const sent = new Date(beacon.updatedAt || beacon.createdAt || Date.now()).toISOString();
  const severity =
    beacon.severity === 'critical'
      ? 'Extreme'
      : beacon.severity === 'urgent' || beacon.severity === 'medical'
      ? 'Severe'
      : 'Moderate';
  const urgency = beacon.severity === 'critical' ? 'Immediate' : 'Expected';
  const eventLabel = `${beacon.hazard.toUpperCase()} Distress Beacon (${beacon.callsign})`;
  const descLines = [
    `Reporter: ${beacon.reporterName}`,
    `Vessel/Location: ${beacon.vesselOrLocation}`,
    `Survivors onboard: ${beacon.peopleCount}`,
    `Device battery: ${beacon.batteryPct}%`,
    `Transport channel: ${beacon.channel}`,
    beacon.iceSummary ? `ICE/Medical: ${beacon.iceSummary}` : '',
    beacon.satelliteHexFrame ? `16-byte SBD Hex: ${beacon.satelliteHexFrame}` : '',
    `Notes: ${beacon.notes}`,
  ].filter(Boolean);

  return `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>${xmlEscape(`resqnexus-${beacon.id}`)}</identifier>
  <sender>dispatch@resqnexus.app</sender>
  <sent>${xmlEscape(sent)}</sent>
  <status>Actual</status>
  <msgType>${beacon.status === 'rescued' ? 'Cancel' : 'Alert'}</msgType>
  <scope>Restricted</scope>
  <restriction>For authorized Coast Guard and disaster management rescue authorities only</restriction>
  <info>
    <language>en-US</language>
    <category>Rescue</category>
    <event>${xmlEscape(eventLabel)}</event>
    <urgency>${urgency}</urgency>
    <severity>${severity}</severity>
    <certainty>Observed</certainty>
    <headline>${xmlEscape(`${severity} ${beacon.hazard.toUpperCase()} SOS — ${beacon.callsign} (${beacon.peopleCount}P)`)}</headline>
    <description>${xmlEscape(descLines.join(' | '))}</description>
    <instruction>Coordinate VHF Channel 16 / Coast Guard 1554 rescue dispatch to reported WGS-84 position.</instruction>
    <area>
      <areaDesc>${xmlEscape(beacon.vesselOrLocation)}</areaDesc>
      <circle>${beacon.lat.toFixed(5)},${beacon.lng.toFixed(5)} 1.0</circle>
    </area>
  </info>
</alert>`;
}

export function stateToGeoJson(beacons: DistressBeacon[], complaints: ComplaintRecord[]) {
  const features = [
    ...beacons.map((b) => ({
      type: 'Feature' as const,
      id: `beacon:${b.id}`,
      geometry: {type: 'Point' as const, coordinates: [b.lng, b.lat]},
      properties: {
        kind: 'distress_beacon',
        callsign: b.callsign,
        reporterName: b.reporterName,
        hazard: b.hazard,
        severity: b.severity,
        status: b.status,
        peopleCount: b.peopleCount,
        batteryPct: b.batteryPct,
        channel: b.channel,
        vesselOrLocation: b.vesselOrLocation,
        notes: b.notes,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      },
    })),
    ...complaints.map((c) => ({
      type: 'Feature' as const,
      id: `complaint:${c.id}`,
      geometry: {type: 'Point' as const, coordinates: [c.lng, c.lat]},
      properties: {
        kind: 'disaster_complaint',
        title: c.title,
        category: c.category,
        severity: c.severity,
        status: c.status,
        reporterName: c.reporterName,
        peopleCount: c.peopleCount ?? 1,
        locationText: c.locationText,
        description: c.description,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      },
    })),
  ];

  return {
    type: 'FeatureCollection' as const,
    name: 'ResQnexus Active Maritime & Disaster Incidents',
    generatedAt: new Date().toISOString(),
    features,
  };
}

export async function dispatchToAgencyWebhook(params: {
  target: 'coast_guard' | 'disaster_mgmt';
  format: 'cap_xml' | 'geojson';
  payload: string;
}): Promise<{
  ok: boolean;
  configured: boolean;
  statusCode?: number;
  signatureHeader?: string;
  message: string;
}> {
  const envKey =
    params.target === 'coast_guard' ? 'COAST_GUARD_WEBHOOK_URL' : 'DISASTER_MGMT_WEBHOOK_URL';
  const url = process.env[envKey]?.trim() || '';
  if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) {
    return {
      ok: false,
      configured: false,
      message: `${envKey} is not configured on this server. Download the standards-compliant ${
        params.format === 'cap_xml' ? 'CAP 1.2 XML' : 'GeoJSON'
      } file to hand off manually until official agency credentials are attached.`,
    };
  }

  const secret = process.env.GOV_WEBHOOK_SECRET?.trim() || '';
  const headers: Record<string, string> = {
    'Content-Type': params.format === 'cap_xml' ? 'application/xml; charset=utf-8' : 'application/geo+json; charset=utf-8',
    'User-Agent': 'ResQnexusAgencyGateway/1.0',
  };
  let signatureHeader: string | undefined;
  if (secret) {
    const hmac = crypto.createHmac('sha256', secret).update(params.payload).digest('hex');
    signatureHeader = `sha256=${hmac}`;
    headers['X-ResQnexus-Signature'] = signatureHeader;
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: params.payload,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        statusCode: res.status,
        signatureHeader,
        message: `Agency webhook rejected dispatch with HTTP ${res.status}.`,
      };
    }
    return {
      ok: true,
      configured: true,
      statusCode: res.status,
      signatureHeader,
      message: `Dispatched successfully to ${params.target === 'coast_guard' ? 'Coast Guard' : 'Disaster Management'} endpoint (HTTP ${res.status}).`,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      signatureHeader,
      message: err instanceof Error ? err.message : 'Failed to reach agency webhook endpoint.',
    };
  }
}
