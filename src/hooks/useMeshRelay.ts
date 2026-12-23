import {useCallback, useEffect, useRef, useState} from 'react';
import type {MeshPeerPacket} from '../types/rescue.ts';

const CHANNEL_NAME = 'beaconlink-mesh-v1';

type MeshEnvelope =
  | {kind: 'mesh:heartbeat'; peerId: string; sentAt: string}
  | {kind: 'mesh:sos'; packet: MeshPeerPacket};

export function useMeshRelay(
  isOnline: boolean,
  onRelayToServer?: (packet: MeshPeerPacket) => Promise<void>
) {
  const [peerId] = useState(() => `NODE-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
  const [peersSeen, setPeersSeen] = useState<Record<string, string>>({});
  const [receivedPackets, setReceivedPackets] = useState<MeshPeerPacket[]>([]);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const onRelayRef = useRef(onRelayToServer);

  useEffect(() => {
    onRelayRef.current = onRelayToServer;
  }, [onRelayToServer]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;

    const sendHeartbeat = () => {
      ch.postMessage({
        kind: 'mesh:heartbeat',
        peerId,
        sentAt: new Date().toISOString(),
      } satisfies MeshEnvelope);
    };

    ch.onmessage = (event: MessageEvent<MeshEnvelope>) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.kind === 'mesh:heartbeat') {
        if (msg.peerId !== peerId) {
          setPeersSeen((prev) => ({...prev, [msg.peerId]: msg.sentAt}));
        }
      } else if (msg.kind === 'mesh:sos') {
        const pkt = msg.packet;
        setReceivedPackets((prev) => {
          if (prev.some((p) => p.packetId === pkt.packetId)) return prev;
          return [pkt, ...prev].slice(0, 30);
        });
        if (isOnline && onRelayRef.current && pkt.senderPeerId !== peerId) {
          void onRelayRef.current(pkt);
        }
      }
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 6000);

    return () => {
      window.clearInterval(timer);
      ch.close();
      channelRef.current = null;
    };
  }, [isOnline, peerId]);

  const broadcastMeshSos = useCallback(
    (input: Omit<MeshPeerPacket, 'packetId' | 'senderPeerId' | 'hops' | 'sentAt'>) => {
      const packet: MeshPeerPacket = {
        ...input,
        packetId: `mesh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderPeerId: peerId,
        hops: 1,
        sentAt: new Date().toISOString(),
      };
      setReceivedPackets((prev) => [packet, ...prev].slice(0, 30));
      channelRef.current?.postMessage({kind: 'mesh:sos', packet} satisfies MeshEnvelope);
      return packet;
    },
    [peerId]
  );

  const activePeers = Object.entries(peersSeen)
    .filter(([, ts]) => Date.now() - new Date(ts).getTime() < 25_000)
    .map(([id]) => id);

  return {
    peerId,
    activePeers,
    receivedPackets,
    broadcastMeshSos,
  };
}
