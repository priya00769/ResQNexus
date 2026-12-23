// Web Audio API SOS Morse (... --- ...) acoustic emitter for emergency signaling
const MORSE_UNIT_MS = 140;
const SOS_PATTERN: Array<{on: boolean; units: number}> = [
  // S (...)
  {on: true, units: 1},
  {on: false, units: 1},
  {on: true, units: 1},
  {on: false, units: 1},
  {on: true, units: 1},
  {on: false, units: 3},
  // O (---)
  {on: true, units: 3},
  {on: false, units: 1},
  {on: true, units: 3},
  {on: false, units: 1},
  {on: true, units: 3},
  {on: false, units: 3},
  // S (...)
  {on: true, units: 1},
  {on: false, units: 1},
  {on: true, units: 1},
  {on: false, units: 1},
  {on: true, units: 1},
  {on: false, units: 7},
];

export class MorseBeaconAudio {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private running = false;
  private stepIdx = 0;
  private onPulseCallback?: (lit: boolean) => void;

  start(onPulse?: (lit: boolean) => void) {
    if (this.running) return;
    this.running = true;
    this.stepIdx = 0;
    this.onPulseCallback = onPulse;

    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (AudioCtx && !this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
    this.tick();
  }

  private tick() {
    if (!this.running) return;
    const step = SOS_PATTERN[this.stepIdx % SOS_PATTERN.length];
    this.stepIdx += 1;

    this.onPulseCallback?.(step.on);

    if (step.on && this.ctx) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1046.5; // High-cut penetrative maritime tone
      gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, this.ctx.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + (step.units * MORSE_UNIT_MS) / 1000 - 0.01);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + (step.units * MORSE_UNIT_MS) / 1000);
    }

    this.timer = window.setTimeout(() => this.tick(), step.units * MORSE_UNIT_MS);
  }

  stop() {
    this.running = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.onPulseCallback?.(false);
  }
}
