import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, RadioTower, Satellite, Send, ShieldAlert} from 'lucide-react';
import {
  computeSatellitePass,
  decodeSatelliteFrame,
  encodeSatelliteFrame,
  formatCoord,
} from '../lib/geoSat.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {DistressSeverity, HazardType, SatellitePacket} from '../types/rescue.ts';

interface SatelliteTerminalProps {
  currentFix: CurrentFix;
  isOnline: boolean;
  packets: SatellitePacket[];
  onTransmitBurst: (params: {
    hexFrame: string;
    callsign?: string;
    reporterName?: string;
    vesselOrLocation?: string;
    notes?: string;
    constellation?: 'LEO-Burst-A' | 'LEO-Burst-B' | 'COSPAS-406';
    elevationDeg?: number;
    snrDb?: number;
  }) => Promise<{queued: boolean}>;
}

export const SatelliteTerminal: React.FC<SatelliteTerminalProps> = ({
  currentFix,
  isOnline,
  packets,
  onTransmitBurst,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [callsign, setCallsign] = useState('');
  const [hazard, setHazard] = useState<HazardType>('maritime');
  const [severity, setSeverity] = useState<DistressSeverity>('critical');
  const [peopleCount, setPeopleCount] = useState(1);
  const [batteryPct, setBatteryPct] = useState(75);
  const [vesselLocation, setVesselLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [decodeInput, setDecodeInput] = useState('');
  const [ingestingRaw, setIngestingRaw] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pass = useMemo(
    () => computeSatellitePass(currentFix.lat, currentFix.lng, nowMs),
    [currentFix.lat, currentFix.lng, nowMs]
  );

  const encoded = useMemo(
    () =>
      encodeSatelliteFrame({
        lat: currentFix.lat,
        lng: currentFix.lng,
        hazard,
        severity,
        peopleCount,
        batteryPct,
      }),
    [currentFix.lat, currentFix.lng, hazard, severity, peopleCount, batteryPct]
  );

  useEffect(() => {
    if (!decodeInput) {
      setDecodeInput(encoded.hex);
    }
  }, [encoded.hex, decodeInput]);

  const decodedPreview = useMemo(() => decodeSatelliteFrame(decodeInput), [decodeInput]);

  const handleUplink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setStatusMsg(null);
    try {
      const res = await onTransmitBurst({
        hexFrame: encoded.hex,
        callsign: callsign.trim() || 'SAT-SOS',
        reporterName: 'Satellite Terminal Operator',
        vesselOrLocation: vesselLocation.trim(),
        notes: notes.trim(),
        constellation: pass.constellation,
        elevationDeg: pass.elevationDeg,
        snrDb: pass.snrDb,
      });
      setStatusMsg(
        res.queued
          ? `Burst frame ${encoded.hex.slice(0, 12)}... queued offline for immediate satellite gateway handoff.`
          : `16-byte SBD burst received via ${pass.constellation} (CRC-16 ${encoded.crc16} verified) and plotted on Rescue Map.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Satellite burst failed.');
    } finally {
      setSending(false);
    }
  };

  const handleDecodeIngest = async () => {
    if (!decodedPreview.valid) return;
    setIngestingRaw(true);
    setStatusMsg(null);
    try {
      const res = await onTransmitBurst({
        hexFrame: decodeInput.trim(),
        callsign: `DEC-${decodedPreview.seq.toString(16).toUpperCase()}`,
        constellation: 'COSPAS-406',
        elevationDeg: pass.elevationDeg,
        snrDb: pass.snrDb,
      });
      setStatusMsg(
        res.queued
          ? 'Decoded frame queued for server sync.'
          : 'Decoded SBD burst verified and injected into active Rescue Command queue.'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to ingest decoded burst.');
    } finally {
      setIngestingRaw(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Orbital Pass Telemetry Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Satellite Pass</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono">
            {pass.constellation}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {pass.inWindow ? 'Uplink window open' : `Next pass in ${pass.nextPassSeconds}s`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Orbital Geometry</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {pass.elevationDeg}° El · {pass.azimuthDeg}° Az
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Estimated clear-sky line of sight
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Link Margin (SNR)</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {pass.snrDb} dB
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            16-byte Short Burst Data frame
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">CRC-16/CCITT Integrity</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            0x{encoded.crc16}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {isOnline ? 'Gateway relay online' : 'Offline queue buffering active'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Encoder & Uplink Transmitter */}
        <form
          onSubmit={handleUplink}
          className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2.5">
            <Satellite className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              LEO Satellite Burst Encoder & Uplink
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Compresses GPS coordinates, hazard type, people count, and battery into a fixed 16-byte binary frame for extreme low-bandwidth emergency relays.
          </p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sat-callsign" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Terminal / Vessel Callsign
              </label>
              <input
                id="sat-callsign"
                type="text"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                placeholder="e.g. SAT-UNIT-01"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="sat-hazard" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hazard Code
              </label>
              <select
                id="sat-hazard"
                value={hazard}
                onChange={(e) => setHazard(e.target.value as HazardType)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="maritime">0x00 · Maritime / Fisherman</option>
                <option value="cyclone">0x01 · Cyclone</option>
                <option value="flood">0x02 · Flood</option>
                <option value="earthquake">0x03 · Earthquake</option>
              </select>
            </div>

            <div>
              <label htmlFor="sat-severity" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Severity Code
              </label>
              <select
                id="sat-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as DistressSeverity)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="critical">Critical SOS</option>
                <option value="urgent">Urgent Evacuation</option>
                <option value="medical">Medical Trauma</option>
                <option value="vessel_adrift">Vessel Adrift</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sat-people" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Souls
                </label>
                <input
                  id="sat-people"
                  type="number"
                  min={1}
                  max={255}
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(Math.max(1, Number(e.target.value)))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="sat-bat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bat %
                </label>
                <input
                  id="sat-bat"
                  type="number"
                  min={0}
                  max={100}
                  value={batteryPct}
                  onChange={(e) => setBatteryPct(Math.max(0, Math.min(100, Number(e.target.value))))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="sat-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Vessel / Location Label
            </label>
            <input
              id="sat-loc"
              type="text"
              value={vesselLocation}
              onChange={(e) => setVesselLocation(e.target.value)}
              placeholder="Vessel description or offshore sector"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="mt-4">
            <label htmlFor="sat-notes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Short Burst Annotation
            </label>
            <input
              id="sat-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Encoded 16-Byte SBD Hex Payload</span>
              <span className="font-mono">
                {formatCoord(currentFix.lat, 'lat')} · {formatCoord(currentFix.lng, 'lng')}
              </span>
            </div>
            <div className="mt-1.5 font-mono text-xs break-all text-slate-900 dark:text-amber-300">
              {encoded.hex}
            </div>
          </div>

          {statusMsg && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
              {statusMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={sending}
            className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer whitespace-nowrap"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {sending ? 'Transmitting Burst...' : 'Transmit 16-Byte Satellite Burst'}
          </button>
        </form>

        {/* Raw Hex Frame Decoder & Telemetry Log */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <RadioTower className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Ground Station SBD Hex Frame Decoder
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Paste any 32-character SBD hex frame to verify CRC-16 integrity, extract WGS-84 coordinates, and inject into rescue dispatch.
            </p>
            <textarea
              rows={2}
              value={decodeInput}
              onChange={(e) => setDecodeInput(e.target.value.toUpperCase())}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              placeholder="Paste 32-char hex frame (e.g. B110...)"
            />

            <div className="mt-3 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
              {decodedPreview.valid ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    CRC-16 Verified · Valid SBD Frame
                  </div>
                  <div className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                    {formatCoord(decodedPreview.lat, 'lat')} · {formatCoord(decodedPreview.lng, 'lng')} ·{' '}
                    {decodedPreview.hazard.toUpperCase()} · {decodedPreview.severity} · {decodedPreview.peopleCount}P ·{' '}
                    {decodedPreview.batteryPct}% bat
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{decodedPreview.error}</span>
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDecodeInput(encoded.hex)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Load Current Frame
              </button>
              <button
                type="button"
                disabled={!decodedPreview.valid || ingestingRaw}
                onClick={() => void handleDecodeIngest()}
                className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {ingestingRaw ? 'Ingesting...' : 'Decode & Plot on Rescue Map'}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Recent Satellite Downlink Packets ({packets.length})
            </h3>
            {packets.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                No satellite bursts received yet. Transmit a burst to inspect ground-station telemetry.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 max-h-[300px] overflow-y-auto">
                {packets.map((pkt) => (
                  <div key={pkt.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {pkt.callsign}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {pkt.constellation} · {pkt.elevationDeg}° · {pkt.snrDb} dB
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-600 dark:text-amber-300/90 break-all">
                      {pkt.hexFrame}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatCoord(pkt.lat, 'lat')} {formatCoord(pkt.lng, 'lng')} · {pkt.hazard} · {pkt.peopleCount} people · CRC{' '}
                      {pkt.crcValid ? 'OK' : 'FAIL'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
