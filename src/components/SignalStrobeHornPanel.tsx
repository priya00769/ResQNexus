import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Flashlight, Square, Volume2, VolumeX} from 'lucide-react';
import {useLanguage} from '../lib/i18n.ts';

type StrobeMode = 'off' | 'sos_red' | 'sos_white' | 'steady_white' | 'amber_beacon';

// International Morse SOS timing (ms): ... --- ...
const SOS_PATTERN: Array<{on: boolean; ms: number}> = [
  {on: true, ms: 200}, {on: false, ms: 200},
  {on: true, ms: 200}, {on: false, ms: 200},
  {on: true, ms: 200}, {on: false, ms: 400},
  {on: true, ms: 600}, {on: false, ms: 200},
  {on: true, ms: 600}, {on: false, ms: 200},
  {on: true, ms: 600}, {on: false, ms: 400},
  {on: true, ms: 200}, {on: false, ms: 200},
  {on: true, ms: 200}, {on: false, ms: 200},
  {on: true, ms: 200}, {on: false, ms: 1200},
];

export const SignalStrobeHornPanel: React.FC = () => {
  const {t} = useLanguage();
  const [strobeMode, setStrobeMode] = useState<StrobeMode>('off');
  const [lampOn, setLampOn] = useState(false);
  const [torchStatus, setTorchStatus] = useState<string>('Screen strobe works on all devices.');
  const [hornPlaying, setHornPlaying] = useState<'off' | 'single' | 'fog' | 'danger'>('off');

  const torchTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const hornIntervalRef = useRef<number | null>(null);
  const strobeTimerRef = useRef<number | null>(null);

  const setHardwareTorch = useCallback(async (on: boolean) => {
    const track = torchTrackRef.current;
    if (!track) return;
    try {
      await track.applyConstraints({advanced: [{torch: on} as MediaTrackConstraintSet]});
    } catch {
      // Device does not support torch constraint
    }
  }, []);

  const stopTorchStream = useCallback(() => {
    if (torchTrackRef.current) {
      try {
        torchTrackRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      torchTrackRef.current = null;
    }
  }, []);

  const startMode = useCallback(async (nextMode: StrobeMode) => {
    if (strobeTimerRef.current) window.clearTimeout(strobeTimerRef.current);
    setStrobeMode(nextMode);
    if (nextMode === 'off') {
      setLampOn(false);
      await setHardwareTorch(false);
      stopTorchStream();
      return;
    }

    // Best-effort camera LED torch on supported mobile devices
    if (!torchTrackRef.current && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
        const track = stream.getVideoTracks()[0];
        if (track && 'getCapabilities' in track) {
          const caps = track.getCapabilities() as {torch?: boolean};
          if (caps.torch) {
            torchTrackRef.current = track;
            setTorchStatus('Camera flash LED + bright screen strobe active.');
          } else {
            track.stop();
            setTorchStatus('No camera flash control found — using bright screen strobe.');
          }
        } else {
          stream.getVideoTracks().forEach((tr) => tr.stop());
        }
      } catch {
        setTorchStatus('Using bright screen strobe (camera flash unavailable).');
      }
    }
  }, [setHardwareTorch, stopTorchStream]);

  useEffect(() => {
    if (strobeMode === 'off') {
      setLampOn(false);
      return;
    }
    if (strobeMode === 'steady_white') {
      setLampOn(true);
      void setHardwareTorch(true);
      return;
    }
    if (strobeMode === 'amber_beacon') {
      let on = true;
      const tick = () => {
        setLampOn(on);
        void setHardwareTorch(on);
        on = !on;
        strobeTimerRef.current = window.setTimeout(tick, on ? 700 : 450);
      };
      tick();
      return () => {
        if (strobeTimerRef.current) window.clearTimeout(strobeTimerRef.current);
      };
    }

    let stepIdx = 0;
    const step = () => {
      const entry = SOS_PATTERN[stepIdx % SOS_PATTERN.length];
      setLampOn(entry.on);
      void setHardwareTorch(entry.on);
      stepIdx += 1;
      strobeTimerRef.current = window.setTimeout(step, entry.ms);
    };
    step();
    return () => {
      if (strobeTimerRef.current) window.clearTimeout(strobeTimerRef.current);
    };
  }, [strobeMode, setHardwareTorch]);

  const getAudioCtx = () => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const playBlast = useCallback((durationSec: number) => {
    try {
      const ctx = getAudioCtx();
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(146, now);
      osc2.frequency.setValueAtTime(184, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.65, now + 0.08);
      gain.gain.setValueAtTime(0.65, now + Math.max(0.1, durationSec - 0.14));
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + durationSec + 0.05);
      osc2.stop(now + durationSec + 0.05);
    } catch {
      // Ignore audio errors
    }
  }, []);

  const stopHorn = useCallback(() => {
    if (hornIntervalRef.current) {
      window.clearInterval(hornIntervalRef.current);
      hornIntervalRef.current = null;
    }
    setHornPlaying('off');
  }, []);

  const triggerSingleBlast = () => {
    stopHorn();
    setHornPlaying('single');
    playBlast(1.8);
    window.setTimeout(() => setHornPlaying('off'), 1900);
  };

  const triggerFogLoop = () => {
    stopHorn();
    setHornPlaying('fog');
    playBlast(2.2);
    hornIntervalRef.current = window.setInterval(() => playBlast(2.2), 10000);
  };

  const triggerFiveShortDanger = () => {
    stopHorn();
    setHornPlaying('danger');
    for (let i = 0; i < 5; i += 1) {
      window.setTimeout(() => playBlast(0.45), i * 650);
    }
    window.setTimeout(() => setHornPlaying('off'), 3600);
  };

  useEffect(() => {
    return () => {
      if (strobeTimerRef.current) window.clearTimeout(strobeTimerRef.current);
      if (hornIntervalRef.current) window.clearInterval(hornIntervalRef.current);
      stopTorchStream();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
    };
  }, [stopTorchStream]);

  const overlayColor =
    !lampOn
      ? 'bg-black text-white'
      : strobeMode === 'sos_red'
      ? 'bg-red-600 text-white'
      : strobeMode === 'amber_beacon'
      ? 'bg-amber-400 text-slate-950'
      : 'bg-white text-slate-950';

  return (
    <div className="space-y-6">
      {/* Full-Screen Strobe Overlay when active */}
      {strobeMode !== 'off' && (
        <div
          role="dialog"
          aria-label="Active SOS light signal"
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-8 text-center transition-colors duration-75 ${overlayColor}`}
        >
          <div className="max-w-sm space-y-5">
            <div className="font-mono text-5xl font-extrabold tracking-widest">
              {strobeMode === 'steady_white' ? 'TORCH' : strobeMode === 'amber_beacon' ? 'BEACON' : '··· --- ···'}
            </div>
            <p className="text-sm font-bold opacity-85">
              Hold phone facing horizon or rescue boat.
            </p>
            <button
              type="button"
              onClick={() => void startMode('off')}
              className="min-h-[56px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-current px-8 py-4 text-base font-extrabold cursor-pointer"
            >
              <Square className="h-5 w-5 fill-current" aria-hidden="true" />
              Stop Light Signal
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Morse SOS Light Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Flashlight className="h-5 w-5 text-red-600 dark:text-red-400" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.lightAndHorn} — Night SOS Strobe
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {torchStatus} Flashes international Morse SOS (<span className="font-mono">··· --- ···</span>).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void startMode('sos_red')}
              className="min-h-[52px] rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white hover:bg-red-700 cursor-pointer"
            >
              Red SOS Strobe
            </button>
            <button
              type="button"
              onClick={() => void startMode('sos_white')}
              className="min-h-[52px] rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
            >
              White SOS Flash
            </button>
            <button
              type="button"
              onClick={() => void startMode('amber_beacon')}
              className="min-h-[52px] rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Amber Sea Beacon
            </button>
            <button
              type="button"
              onClick={() => void startMode('steady_white')}
              className="min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
            >
              Steady White Torch
            </button>
          </div>
        </div>

        {/* Loud Fog Horn Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Volume2 className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Loud Maritime Fog Horn
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Turn phone volume up max. Works completely offline to warn nearby boats in fog or darkness.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={triggerSingleBlast}
              className="w-full min-h-[48px] rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
            >
              {hornPlaying === 'single' ? 'Sounding Horn...' : 'Single Loud Blast (2s)'}
            </button>
            <button
              type="button"
              onClick={triggerFiveShortDanger}
              className="w-full min-h-[48px] rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 cursor-pointer"
            >
              {hornPlaying === 'danger' ? 'Sounding 5 Danger Blasts...' : '5 Short Blasts (Danger / Warning)'}
            </button>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={triggerFogLoop}
                className={`flex-1 min-h-[46px] rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer ${
                  hornPlaying === 'fog'
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                }`}
              >
                {hornPlaying === 'fog' ? 'Auto Fog Horn ON (Every 10s)' : 'Auto Fog Signal (1 Blast / 10s)'}
              </button>
              <button
                type="button"
                onClick={stopHorn}
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
              >
                <VolumeX className="h-4 w-4" aria-hidden="true" />
                Stop
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
