import React, {useCallback, useEffect, useState} from 'react';
import {Building2, Check, Copy, Download, Send, ShieldAlert, ShieldCheck} from 'lucide-react';
import type {DistressBeacon} from '../types/rescue.ts';

interface GatewayStatus {
  coastGuardConfigured: boolean;
  disasterMgmtConfigured: boolean;
  hmacSigningEnabled: boolean;
  standards: string[];
  note: string;
}

interface AgencyGatewayPanelProps {
  beacons: DistressBeacon[];
  isOnline: boolean;
}

export const AgencyGatewayPanel: React.FC<AgencyGatewayPanelProps> = ({
  beacons,
  isOnline,
}) => {
  const [status, setStatus] = useState<GatewayStatus | null>(null);
  const [selectedBeaconId, setSelectedBeaconId] = useState<string>(beacons[0]?.id || '');
  const [target, setTarget] = useState<'coast_guard' | 'disaster_mgmt'>('coast_guard');
  const [previewXml, setPreviewXml] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [dispatchMsg, setDispatchMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selectedBeaconId && beacons.length > 0) setSelectedBeaconId(beacons[0].id);
  }, [beacons, selectedBeaconId]);

  const loadStatus = useCallback(async () => {
    if (!isOnline) return;
    try {
      const res = await fetch('/api/gateway/status');
      if (res.ok) setStatus((await res.json()) as GatewayStatus);
    } catch {
      // Ignore offline
    }
  }, [isOnline]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleLoadCapPreview = async () => {
    if (!selectedBeaconId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/gateway/cap/${encodeURIComponent(selectedBeaconId)}`);
      if (res.ok) setPreviewXml(await res.text());
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadGeoJson = async () => {
    const res = await fetch('/api/gateway/geojson');
    if (!res.ok) return;
    const text = await res.text();
    const blob = new Blob([text], {type: 'application/geo+json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resqnexus-incidents-${new Date().toISOString().slice(0, 10)}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCap = async () => {
    if (!selectedBeaconId) return;
    const res = await fetch(`/api/gateway/cap/${encodeURIComponent(selectedBeaconId)}`);
    if (!res.ok) return;
    const xml = await res.text();
    setPreviewXml(xml);
    const blob = new Blob([xml], {type: 'application/xml'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cap-alert-${selectedBeaconId}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDispatch = async (format: 'cap_xml' | 'geojson') => {
    setBusy(true);
    setDispatchMsg(null);
    try {
      const res = await fetch('/api/gateway/dispatch', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({target, format, beaconId: selectedBeaconId}),
      });
      const data = (await res.json()) as {ok?: boolean; message?: string; error?: string};
      setDispatchMsg({
        ok: Boolean(data.ok),
        text: data.message || data.error || 'Dispatch completed.',
      });
    } catch (err) {
      setDispatchMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to contact gateway.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Coast Guard &amp; Disaster Management Gateway (CAP 1.2 / GeoJSON)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Standardized OASIS CAP 1.2 XML and RFC 7946 GeoJSON adapters with HMAC-SHA256 webhook signing for official MRCC / NDMA / SDMA integration.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase ${
            status?.coastGuardConfigured || status?.disasterMgmtConfigured
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {status?.coastGuardConfigured || status?.disasterMgmtConfigured ? (
            <ShieldCheck className="h-4 w-4" />
          ) : (
            <ShieldAlert className="h-4 w-4" />
          )}
          {status?.coastGuardConfigured || status?.disasterMgmtConfigured
            ? 'Webhook Active'
            : 'Awaiting Agency Credentials'}
        </span>
      </div>

      {status && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 space-y-1.5">
          <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px]">
            <span>Coast Guard Webhook: <strong>{status.coastGuardConfigured ? 'CONFIGURED' : 'NOT SET'}</strong></span>
            <span>Disaster Mgmt Webhook: <strong>{status.disasterMgmtConfigured ? 'CONFIGURED' : 'NOT SET'}</strong></span>
            <span>HMAC-SHA256 Signing: <strong>{status.hmacSigningEnabled ? 'ENABLED' : 'OFF'}</strong></span>
          </div>
          <p>{status.note}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Target Agency Endpoint
          </label>
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value as 'coast_guard' | 'disaster_mgmt')}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="coast_guard">Coast Guard MRCC (COAST_GUARD_WEBHOOK_URL)</option>
            <option value="disaster_mgmt">State/National Disaster Mgmt (DISASTER_MGMT_WEBHOOK_URL)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Select Real Distress Beacon for CAP 1.2 XML
          </label>
          <select
            value={selectedBeaconId}
            onChange={(e) => setSelectedBeaconId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {beacons.length === 0 ? (
              <option value="">No active beacons recorded yet</option>
            ) : (
              beacons.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.callsign} · {b.hazard.toUpperCase()} · {b.peopleCount}P ({b.status})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!selectedBeaconId || !isOnline || busy}
          onClick={() => void handleLoadCapPreview()}
          className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
        >
          Preview CAP 1.2 XML
        </button>
        <button
          type="button"
          disabled={!selectedBeaconId || !isOnline}
          onClick={() => void handleDownloadCap()}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Download CAP XML
        </button>
        <button
          type="button"
          disabled={!isOnline}
          onClick={() => void handleDownloadGeoJson()}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export All GeoJSON
        </button>
        <button
          type="button"
          disabled={!isOnline || busy}
          onClick={() => void handleDispatch('geojson')}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          Dispatch Signed Webhook
        </button>
      </div>

      {dispatchMsg && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
            dispatchMsg.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
          }`}
        >
          {dispatchMsg.text}
        </div>
      )}

      {previewXml && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">CAP 1.2 XML Payload</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(previewXml).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy XML'}
            </button>
          </div>
          <pre className="max-h-[240px] overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
            {previewXml}
          </pre>
        </div>
      )}
    </div>
  );
};
