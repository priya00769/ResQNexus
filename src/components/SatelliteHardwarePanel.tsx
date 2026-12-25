import React, {useCallback, useRef, useState} from 'react';
import {Cable, Plug, PlugZap, Radio, Send, Trash2, TriangleAlert} from 'lucide-react';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';

interface SatelliteHardwarePanelProps {
  currentFix: CurrentFix;
  onNmeaFix?: (lat: number, lng: number, speedKnots?: number, headingDeg?: number) => void;
}

interface SerialPortLike {
  open(options: {baudRate: number}): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

function parseNmeaCoord(raw: string, hemi: string): number | null {
  if (!raw || !hemi) return null;
  const val = Number(raw);
  if (!Number.isFinite(val)) return null;
  const deg = Math.floor(val / 100);
  const min = val - deg * 100;
  let dec = deg + min / 60;
  if (hemi === 'S' || hemi === 'W') dec = -dec;
  return Number.isFinite(dec) ? Number(dec.toFixed(6)) : null;
}

function parseNmeaSentence(line: string): {lat: number; lng: number; speedKnots?: number; headingDeg?: number} | null {
  const clean = line.trim().split('*')[0];
  const parts = clean.split(',');
  if (parts[0].endsWith('GGA') && parts.length >= 7) {
    const lat = parseNmeaCoord(parts[2], parts[3]);
    const lng = parseNmeaCoord(parts[4], parts[5]);
    const quality = Number(parts[6]);
    if (lat !== null && lng !== null && quality > 0) return {lat, lng};
  }
  if (parts[0].endsWith('RMC') && parts.length >= 9 && parts[2] === 'A') {
    const lat = parseNmeaCoord(parts[3], parts[4]);
    const lng = parseNmeaCoord(parts[5], parts[6]);
    const speedKnots = Number.isFinite(Number(parts[7])) ? Number(parts[7]) : undefined;
    const headingDeg = Number.isFinite(Number(parts[8])) ? Number(parts[8]) : undefined;
    if (lat !== null && lng !== null) return {lat, lng, speedKnots, headingDeg};
  }
  return null;
}

export const SatelliteHardwarePanel: React.FC<SatelliteHardwarePanelProps> = ({
  currentFix,
  onNmeaFix,
}) => {
  const serialSupported =
    typeof navigator !== 'undefined' && 'serial' in navigator;

  const [baudRate, setBaudRate] = useState(19200);
  const [connected, setConnected] = useState(false);
  const [command, setCommand] = useState('AT+CSQ');
  const [sbdMessage, setSbdMessage] = useState(
    `SOS ${currentFix.lat.toFixed(4)},${currentFix.lng.toFixed(4)} NEED RESCUE`
  );
  const [logs, setLogs] = useState<Array<{ts: string; dir: 'TX' | 'RX' | 'SYS'; text: string}>>([]);
  const [lastNmeaFix, setLastNmeaFix] = useState<{lat: number; lng: number} | null>(null);

  const portRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);

  const pushLog = useCallback((dir: 'TX' | 'RX' | 'SYS', text: string) => {
    setLogs((prev) =>
      [{ts: new Date().toISOString().slice(11, 19), dir, text}, ...prev].slice(0, 80)
    );
  }, []);

  const handleConnect = async () => {
    if (!serialSupported) return;
    try {
      const serialApi = (navigator as unknown as {
        serial: {requestPort: () => Promise<SerialPortLike>};
      }).serial;
      const port = await serialApi.requestPort();
      await port.open({baudRate});
      portRef.current = port;
      setConnected(true);
      pushLog('SYS', `Serial port opened at ${baudRate} baud (NMEA-0183 / Iridium SBD AT ready).`);

      if (port.readable) {
        const reader = port.readable.getReader();
        readerRef.current = reader;
        const decoder = new TextDecoder();
        let buffer = '';
        void (async () => {
          try {
            while (true) {
              const {value, done} = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, {stream: true});
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                pushLog('RX', trimmed);
                if (trimmed.startsWith('$')) {
                  const fix = parseNmeaSentence(trimmed);
                  if (fix) {
                    setLastNmeaFix({lat: fix.lat, lng: fix.lng});
                    onNmeaFix?.(fix.lat, fix.lng, fix.speedKnots, fix.headingDeg);
                  }
                }
              }
            }
          } catch (err) {
            pushLog('SYS', `Read loop ended: ${err instanceof Error ? err.message : 'Disconnected'}`);
          } finally {
            reader.releaseLock();
          }
        })();
      }
    } catch (err) {
      pushLog('SYS', `Connection failed: ${err instanceof Error ? err.message : 'Port cancelled'}`);
    }
  };

  const handleDisconnect = async () => {
    try {
      if (readerRef.current) {
        await readerRef.current.cancel();
        readerRef.current = null;
      }
      if (portRef.current) {
        await portRef.current.close();
        portRef.current = null;
      }
    } catch {
      // Ignore close error
    } finally {
      setConnected(false);
      pushLog('SYS', 'Serial port closed.');
    }
  };

  const sendRawAt = async (cmd: string) => {
    const port = portRef.current;
    if (!port?.writable) {
      pushLog('SYS', 'No hardware transceiver attached. Connect a USB/RS-232 modem first.');
      return;
    }
    const writer = port.writable.getWriter();
    try {
      const encoded = new TextEncoder().encode(`${cmd.trim()}\r`);
      await writer.write(encoded);
      pushLog('TX', cmd.trim());
    } finally {
      writer.releaseLock();
    }
  };

  const handleSendSbdSos = async () => {
    const payload = sbdMessage.trim().slice(0, 340);
    if (!payload) return;
    await sendRawAt(`AT+SBDWT=${payload}`);
    window.setTimeout(() => {
      void sendRawAt('AT+SBDIX');
    }, 600);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Cable className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Satellite Hardware Bridge (Web Serial · NMEA-0183 / Iridium SBD)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Direct USB/RS-232 serial protocol bridge for real satellite modems (Iridium 9602/9603 SBD AT commands) and marine GPS receivers (NMEA-0183 <code className="font-mono">$GPGGA/$GPRMC</code>).
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase ${
            connected ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'
          }`}
        >
          {connected ? <PlugZap className="h-4 w-4" /> : <Plug className="h-4 w-4" />}
          {connected ? 'Modem Connected' : 'No Hardware Connected'}
        </span>
      </div>

      {!serialSupported && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <strong>Web Serial not supported in this browser.</strong> Use desktop Chrome/Edge over HTTPS to connect a physical USB/serial Iridium SBD transceiver or marine NMEA GPS puck. On Android phones, pair via the native Capacitor USB Serial plugin.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="sat-baud" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Baud Rate
              </label>
              <select
                id="sat-baud"
                value={baudRate}
                disabled={connected}
                onChange={(e) => setBaudRate(Number(e.target.value))}
                className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {[4800, 9600, 19200, 38400, 115200].map((b) => (
                  <option key={b} value={b}>
                    {b} baud
                  </option>
                ))}
              </select>
            </div>
            {!connected ? (
              <button
                type="button"
                disabled={!serialSupported}
                onClick={() => void handleConnect()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
              >
                <Plug className="h-3.5 w-3.5" />
                Connect USB Satellite Modem
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-bold text-red-800 hover:bg-red-100 cursor-pointer"
              >
                Disconnect Port
              </button>
            )}
          </div>

          {lastNmeaFix && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-mono text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              Live NMEA GPS Fix: {lastNmeaFix.lat.toFixed(5)}, {lastNmeaFix.lng.toFixed(5)}
            </div>
          )}

          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <label htmlFor="sat-at" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Send Raw AT Command (Iridium 9602 / 9603)
            </label>
            <div className="flex gap-2">
              <input
                id="sat-at"
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="AT+CSQ"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                disabled={!connected}
                onClick={() => void sendRawAt(command)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['AT', 'AT+CSQ', 'AT+CGMR', 'AT+SBDSX', 'AT+SBDD0'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCommand(preset)}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-mono hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <label htmlFor="sat-sbd" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Transmit Short Burst SOS via Hardware (AT+SBDWT + AT+SBDIX)
            </label>
            <textarea
              id="sat-sbd"
              rows={2}
              maxLength={340}
              value={sbdMessage}
              onChange={(e) => setSbdMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              disabled={!connected}
              onClick={() => void handleSendSbdSos()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              <Radio className="h-3.5 w-3.5" />
              Initiate SBD Satellite Burst
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Requires a real satellite transceiver with active airtime plan and clear sky view. No simulated satellite delivery is claimed when disconnected.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Live Serial Console ({logs.length})
            </span>
            <button
              type="button"
              onClick={() => setLogs([])}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          </div>
          <div className="h-[260px] overflow-y-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] space-y-1">
            {logs.length === 0 ? (
              <div className="text-slate-500">
                Waiting for serial connection. Connect an Iridium SBD modem (19200 baud) or NMEA GPS receiver (4800 / 9600 baud).
              </div>
            ) : (
              logs.map((entry, idx) => (
                <div
                  key={`${entry.ts}-${idx}`}
                  className={
                    entry.dir === 'TX'
                      ? 'text-sky-400'
                      : entry.dir === 'RX'
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }
                >
                  [{entry.ts}] {entry.dir}: {entry.text}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
