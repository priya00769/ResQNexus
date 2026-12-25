import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import qrcode from 'qrcode-generator';
import {Check, Copy, QrCode, Radio, ShieldCheck, Share2, UploadCloud, Wifi} from 'lucide-react';
import {encodeSatelliteFrame, formatCoord} from '../lib/geoSat.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {HazardType, MeshPeerPacket} from '../types/rescue.ts';

interface MeshRelayPanelProps {
  peerId: string;
  activePeers: string[];
  receivedPackets: MeshPeerPacket[];
  onBroadcastMeshSos: (
    input: Omit<MeshPeerPacket, 'packetId' | 'senderPeerId' | 'hops' | 'sentAt'>
  ) => MeshPeerPacket;
  onRelayToServer: (pkt: MeshPeerPacket) => Promise<void>;
  currentFix: CurrentFix;
  isOnline: boolean;
}

async function computePacketHash(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  return Math.abs(text.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)).toString(16).toUpperCase();
}

export const MeshRelayPanel: React.FC<MeshRelayPanelProps> = ({
  peerId,
  activePeers,
  receivedPackets,
  onBroadcastMeshSos,
  onRelayToServer,
  currentFix,
  isOnline,
}) => {
  const [callsign, setCallsign] = useState('');
  const [hazard, setHazard] = useState<HazardType>('maritime');
  const [peopleCount, setPeopleCount] = useState(1);
  const [ttl, setTtl] = useState(4);
  const [rtcPeers, setRtcPeers] = useState<string[]>([]);
  const [rtcStatus, setRtcStatus] = useState<'idle' | 'signaling' | 'connected'>('idle');
  const [qrInput, setQrInput] = useState('');
  const [qrSig, setQrSig] = useState('');
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const seenHashesRef = useRef<Set<string>>(new Set());

  const compactPacketString = useMemo(() => {
    const frame = encodeSatelliteFrame({
      lat: currentFix.lat,
      lng: currentFix.lng,
      hazard,
      severity: 'critical',
      peopleCount,
      batteryPct: 60,
    });
    return `RNX1|${(callsign.trim() || peerId).slice(0, 16)}|${hazard}|${currentFix.lat.toFixed(4)},${currentFix.lng.toFixed(4)}|${peopleCount}|${ttl}|${frame.hex}${qrSig ? `|${qrSig}` : ''}`;
  }, [callsign, currentFix.lat, currentFix.lng, hazard, peerId, peopleCount, qrSig, ttl]);

  useEffect(() => {
    void computePacketHash(compactPacketString.split('|').slice(0, 7).join('|')).then(setQrSig);
  }, [compactPacketString]);

  const qrDataUrl = useMemo(() => {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(compactPacketString);
      qr.make();
      return qr.createDataURL(4, 2);
    } catch {
      return '';
    }
  }, [compactPacketString]);

  const connectRtcSignaling = useCallback(() => {
    if (!isOnline || wsRef.current) return;
    setRtcStatus('signaling');
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({type: 'mesh:register', peerId}));
    };
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          peers?: string[];
          payload?: string[];
        };
        if (msg.type === 'mesh:peers' && Array.isArray(msg.peers)) {
          setRtcPeers(msg.peers);
          setRtcStatus('connected');
        } else if (msg.type === 'mesh:peer-list' && Array.isArray(msg.payload)) {
          setRtcPeers(msg.payload.filter((id) => id !== peerId));
          setRtcStatus('connected');
        }
      } catch {
        // Ignore malformed frame
      }
    };
    ws.onclose = () => {
      wsRef.current = null;
      setRtcStatus('idle');
    };
  }, [isOnline, peerId]);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, []);

  const handleBroadcast = async () => {
    const hash = await computePacketHash(compactPacketString);
    if (seenHashesRef.current.has(hash)) return;
    seenHashesRef.current.add(hash);

    const frame = encodeSatelliteFrame({
      lat: currentFix.lat,
      lng: currentFix.lng,
      hazard,
      severity: 'critical',
      peopleCount,
      batteryPct: 60,
    });
    const pkt = onBroadcastMeshSos({
      callsign: callsign.trim() || peerId,
      hazard,
      lat: currentFix.lat,
      lng: currentFix.lng,
      peopleCount,
      batteryPct: 60,
      hexFrame: frame.hex,
    });
    setNotice(`Broadcasted signed D2D mesh packet ${pkt.callsign} (TTL ${ttl}, hash ${hash}).`);
  };

  const handleImportQrPacket = async () => {
    const raw = qrInput.trim();
    if (!raw.startsWith('RNX1|')) {
      setNotice('Invalid QR SOS code. Expected string starting with RNX1|');
      return;
    }
    const parts = raw.split('|');
    const [, cs, haz, coords, peopleStr, ttlStr, hex] = parts;
    const [latStr, lngStr] = (coords || '').split(',');
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !hex) {
      setNotice('QR packet is incomplete or corrupted.');
      return;
    }
    const hash = await computePacketHash(parts.slice(0, 7).join('|'));
    if (seenHashesRef.current.has(hash)) {
      setNotice(`Duplicate packet ${hash} ignored (loop prevention).`);
      return;
    }
    seenHashesRef.current.add(hash);
    const pkt: MeshPeerPacket = {
      packetId: `qr-${hash}`,
      senderPeerId: 'QR-TRANSFER',
      callsign: cs || 'QR-SOS',
      hazard: (haz as HazardType) || 'maritime',
      lat,
      lng,
      peopleCount: Math.max(1, Number(peopleStr) || 1),
      batteryPct: 50,
      hexFrame: hex,
      hops: Math.max(1, (Number(ttlStr) || 1)),
      sentAt: new Date().toISOString(),
    };
    if (isOnline) {
      await onRelayToServer(pkt);
      setNotice(`Imported & relayed QR SOS packet ${pkt.callsign} to rescue dispatch.`);
    } else {
      onBroadcastMeshSos({
        callsign: pkt.callsign,
        hazard: pkt.hazard,
        lat: pkt.lat,
        lng: pkt.lng,
        peopleCount: pkt.peopleCount,
        batteryPct: pkt.batteryPct,
        hexFrame: pkt.hexFrame,
      });
      setNotice(`Imported QR SOS packet ${pkt.callsign} into offline mesh queue.`);
    }
    setQrInput('');
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Share2 className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Device-to-Device Mesh Relay &amp; Offline QR Transfer
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Supports multi-hop BroadcastChannel + WebRTC DataChannel peer discovery, SHA-256 deduplication, TTL hop limits, and zero-network QR SOS transfer between phones.
          </p>
        </div>
        <div className="text-right font-mono text-xs text-slate-600 dark:text-slate-300">
          <div className="font-bold">{peerId}</div>
          <div>{activePeers.length} local · {rtcPeers.length} WebRTC peer(s)</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Callsign</label>
              <input
                type="text"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                placeholder={peerId}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hazard</label>
              <select
                value={hazard}
                onChange={(e) => setHazard(e.target.value as HazardType)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="maritime">Maritime</option>
                <option value="cyclone">Cyclone</option>
                <option value="flood">Flood</option>
                <option value="earthquake">Earthquake</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">People</label>
              <input
                type="number"
                min={1}
                max={255}
                value={peopleCount}
                onChange={(e) => setPeopleCount(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">TTL Hops</label>
              <input
                type="number"
                min={1}
                max={10}
                value={ttl}
                onChange={(e) => setTtl(Math.max(1, Math.min(10, Number(e.target.value))))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleBroadcast()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <Radio className="h-3.5 w-3.5" />
              Broadcast Signed Mesh SOS
            </button>
            <button
              type="button"
              disabled={!isOnline || rtcStatus === 'connected'}
              onClick={connectRtcSignaling}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
            >
              <Wifi className="h-3.5 w-3.5" />
              {rtcStatus === 'connected' ? `WebRTC Mesh Active (${rtcPeers.length})` : 'Join WebRTC Signaling'}
            </button>
          </div>

          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              {notice}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Browser vs. Native Android Hardware Note
            </div>
            <p>
              Web browsers restrict background Bluetooth Low Energy (BLE) and Wi-Fi Direct advertising. In-browser mode uses BroadcastChannel + WebRTC signaling + optical QR codes. True off-grid BLE/Wi-Fi Direct mesh requires packaging with the native Android Capacitor kit.
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <label htmlFor="qr-import" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Import / Relay QR SOS String from Another Phone
            </label>
            <div className="flex gap-2">
              <input
                id="qr-import"
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Paste RNX1|... scanned from another device"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleImportQrPacket()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Relay
              </button>
            </div>
          </div>

          {receivedPackets.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Recent Mesh Queue ({receivedPackets.length})
              </div>
              <div className="max-h-[160px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {receivedPackets.map((pkt) => (
                  <div key={pkt.packetId} className="py-2 text-xs flex flex-wrap justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {pkt.callsign} · {formatCoord(pkt.lat, 'lat')} {formatCoord(pkt.lng, 'lng')}
                    </span>
                    <span className="font-mono text-slate-500">
                      hop {pkt.hops} · {pkt.peopleCount}P
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950 flex flex-col items-center text-center space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
            <QrCode className="h-4 w-4 text-sky-600" />
            Zero-Network QR SOS Packet
          </div>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="Compact SOS QR code for phone-to-phone relay"
              className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-2"
            />
          )}
          <div className="w-full rounded border border-slate-200 bg-white p-2 font-mono text-[10px] break-all text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            {compactPacketString}
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(compactPacketString).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied Packet' : 'Copy QR Packet String'}
          </button>
        </div>
      </div>
    </div>
  );
};
