import {fetchLiveDisasterEvents} from './externalFeeds.ts';

export interface OfficialAlertItem {
  id: string;
  source: 'GDACS' | 'NDMA SACHET' | 'USGS' | 'NASA EONET';
  hazard: 'cyclone' | 'flood' | 'earthquake' | 'tsunami' | 'maritime' | 'volcano' | 'wildfire' | 'storm' | 'advisory';
  severity: 'Red' | 'Orange' | 'Green' | 'Critical' | 'High' | 'Moderate' | 'Info';
  title: string;
  summary: string;
  region: string;
  lat: number | null;
  lng: number | null;
  issuedAt: string;
  officialUrl: string;
}

export interface OfficialAlertsPayload {
  alerts: OfficialAlertItem[];
  feedsStatus: Array<{
    name: string;
    ok: boolean;
    count: number;
    note?: string;
  }>;
  fetchedAt: string;
}

let cached: {expiresAt: number; payload: OfficialAlertsPayload} | null = null;

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTagValue(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function parseGdacsRss(xml: string): OfficialAlertItem[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const results: OfficialAlertItem[] = [];

  for (const [idx, block] of items.slice(0, 25).entries()) {
    const title = getTagValue(block, 'title');
    if (!title) continue;
    const description = getTagValue(block, 'description');
    const link = getTagValue(block, 'link');
    const pubDate = getTagValue(block, 'pubDate');
    const alertLevelRaw = getTagValue(block, 'gdacs:alertlevel').toLowerCase();
    const eventTypeRaw = getTagValue(block, 'gdacs:eventtype').toUpperCase();
    const country = getTagValue(block, 'gdacs:country') || 'Global Maritime / Coastal';
    const latStr = getTagValue(block, 'geo:lat');
    const lngStr = getTagValue(block, 'geo:long');
    const lat = Number.isFinite(Number(latStr)) && latStr !== '' ? Number(latStr) : null;
    const lng = Number.isFinite(Number(lngStr)) && lngStr !== '' ? Number(lngStr) : null;

    const severity: OfficialAlertItem['severity'] =
      alertLevelRaw === 'red' ? 'Red' : alertLevelRaw === 'orange' ? 'Orange' : 'Green';

    const hazard: OfficialAlertItem['hazard'] =
      eventTypeRaw === 'TC'
        ? 'cyclone'
        : eventTypeRaw === 'FL'
        ? 'flood'
        : eventTypeRaw === 'EQ'
        ? 'earthquake'
        : eventTypeRaw === 'TS'
        ? 'tsunami'
        : eventTypeRaw === 'VO'
        ? 'volcano'
        : eventTypeRaw === 'WF'
        ? 'wildfire'
        : 'advisory';

    const safeUrl = link.startsWith('https://') || link.startsWith('http://')
      ? link
      : 'https://www.gdacs.org/';

    results.push({
      id: `gdacs-${getTagValue(block, 'guid') || idx}`,
      source: 'GDACS',
      hazard,
      severity,
      title,
      summary: description.slice(0, 280) || title,
      region: country,
      lat,
      lng,
      issuedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
      officialUrl: safeUrl,
    });
  }
  return results;
}

function parseNdmaSachetRss(xml: string): OfficialAlertItem[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const results: OfficialAlertItem[] = [];

  for (const [idx, block] of items.slice(0, 20).entries()) {
    const title = getTagValue(block, 'title');
    if (!title) continue;
    const desc = getTagValue(block, 'description');
    const link = getTagValue(block, 'link');
    const pubDate = getTagValue(block, 'pubDate');
    const lower = `${title} ${desc}`.toLowerCase();

    const hazard: OfficialAlertItem['hazard'] =
      lower.includes('cyclone') || lower.includes('squall') || lower.includes('wind')
        ? 'cyclone'
        : lower.includes('tsunami') || lower.includes('surge') || lower.includes('swell')
        ? 'tsunami'
        : lower.includes('flood') || lower.includes('rain')
        ? 'flood'
        : lower.includes('fishermen') || lower.includes('sea') || lower.includes('coastal')
        ? 'maritime'
        : lower.includes('earthquake')
        ? 'earthquake'
        : 'advisory';

    const severity: OfficialAlertItem['severity'] =
      lower.includes('red') || lower.includes('extreme') || lower.includes('severe')
        ? 'Critical'
        : lower.includes('orange') || lower.includes('high') || lower.includes('warning')
        ? 'High'
        : lower.includes('yellow') || lower.includes('moderate') || lower.includes('watch')
        ? 'Moderate'
        : 'Info';

    const safeUrl = link.startsWith('https://') || link.startsWith('http://')
      ? link
      : 'https://sachet.ndma.gov.in/';

    results.push({
      id: `ndma-${idx}-${pubDate.slice(0, 16)}`,
      source: 'NDMA SACHET',
      hazard,
      severity,
      title,
      summary: desc.slice(0, 280) || title,
      region: 'India / Regional CAP Feed',
      lat: null,
      lng: null,
      issuedAt: pubDate && !Number.isNaN(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : new Date().toISOString(),
      officialUrl: safeUrl,
    });
  }
  return results;
}

export async function fetchOfficialGovernmentAlerts(force = false): Promise<OfficialAlertsPayload> {
  if (!force && cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const headers = {'User-Agent': 'ResQnexusEmergencyApp/1.0 (+https://resqnexus.app)', Accept: 'application/rss+xml, application/xml, text/xml, */*'};

  const [gdacsRes, ndmaRes, baseRes] = await Promise.allSettled([
    fetch('https://www.gdacs.org/xml/rss.xml', {headers, signal: AbortSignal.timeout(8000)}),
    fetch('https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml', {
      headers,
      signal: AbortSignal.timeout(8000),
    }),
    fetchLiveDisasterEvents(),
  ]);

  const alerts: OfficialAlertItem[] = [];
  const feedsStatus: OfficialAlertsPayload['feedsStatus'] = [];

  if (gdacsRes.status === 'fulfilled' && gdacsRes.value.ok) {
    const xml = await gdacsRes.value.text();
    const parsed = parseGdacsRss(xml);
    alerts.push(...parsed);
    feedsStatus.push({name: 'GDACS (UN / EU Global Disaster Alerts)', ok: true, count: parsed.length});
  } else {
    feedsStatus.push({
      name: 'GDACS (UN / EU Global Disaster Alerts)',
      ok: false,
      count: 0,
      note: 'Feed temporarily unreachable',
    });
  }

  if (ndmaRes.status === 'fulfilled' && ndmaRes.value.ok) {
    const xml = await ndmaRes.value.text();
    const parsed = parseNdmaSachetRss(xml);
    alerts.push(...parsed);
    feedsStatus.push({name: 'India NDMA SACHET (CAP RSS)', ok: true, count: parsed.length});
  } else {
    feedsStatus.push({
      name: 'India NDMA SACHET (CAP RSS)',
      ok: false,
      count: 0,
      note: 'Direct server fetch unavailable or blocked — check sachet.ndma.gov.in directly',
    });
  }

  if (baseRes.status === 'fulfilled') {
    let usgsCount = 0;
    let eonetCount = 0;
    for (const ev of baseRes.value) {
      if (ev.source === 'USGS') usgsCount += 1;
      else eonetCount += 1;
      alerts.push({
        id: ev.id,
        source: ev.source,
        hazard: ev.hazard,
        severity:
          ev.severity === 'Critical'
            ? 'Critical'
            : ev.severity === 'High'
            ? 'High'
            : ev.severity === 'Moderate'
            ? 'Moderate'
            : 'Info',
        title: ev.title,
        summary: ev.details,
        region: ev.source === 'USGS' ? 'Seismic Network' : 'Earth Observatory',
        lat: ev.lat,
        lng: ev.lng,
        issuedAt: ev.timestamp,
        officialUrl: ev.officialUrl,
      });
    }
    feedsStatus.push({name: 'USGS Earthquakes', ok: true, count: usgsCount});
    feedsStatus.push({name: 'NASA EONET Open Hazards', ok: true, count: eonetCount});
  } else {
    feedsStatus.push({name: 'USGS / NASA EONET', ok: false, count: 0, note: 'Temporarily unreachable'});
  }

  alerts.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());

  const payload: OfficialAlertsPayload = {
    alerts: alerts.slice(0, 80),
    feedsStatus,
    fetchedAt: new Date().toISOString(),
  };
  cached = {expiresAt: Date.now() + 5 * 60_000, payload};
  return payload;
}
