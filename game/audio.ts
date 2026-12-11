import type { RadiationKind } from '../types';

export class GeigerAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private muted = false;
  private clickAccumulator = 0;

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
      this.startReactorHum();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.humGain && this.ctx) {
      this.humGain.gain.setTargetAtTime(mute ? 0 : 0.025, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private buildNoiseBuffer() {
    if (!this.ctx) return;
    const length = Math.floor(this.ctx.sampleRate * 0.012);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const decay = Math.exp(-i / (length * 0.22));
      data[i] = (Math.random() * 2 - 1) * decay;
    }
    this.noiseBuffer = buffer;
  }

  private startReactorHum() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 54;

    filter.type = 'lowpass';
    filter.frequency.value = 140;

    gain.gain.value = this.muted ? 0 : 0.02;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();

    this.humOsc = osc;
    this.humGain = gain;
  }

  public update(dt: number, cpm: number, criticalityRatio: number, isPlaying: boolean) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;

    if (this.humOsc && this.humGain) {
      const targetFreq = 54 + criticalityRatio * 44;
      const targetGain = isPlaying ? 0.018 + criticalityRatio * 0.03 : 0.01;
      this.humOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.15);
      this.humGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.15);
    }

    if (!isPlaying) return;

    // Poisson-like stochastic Geiger clicks driven by live CPM
    const clicksPerSec = Math.min(34, Math.max(1.2, cpm / 28));
    this.clickAccumulator += dt * clicksPerSec;
    if (this.clickAccumulator >= 1) {
      const jitter = 0.65 + Math.random() * 0.7;
      if (this.clickAccumulator >= jitter) {
        this.clickAccumulator = 0;
        this.playClick(0.11 + Math.random() * 0.07);
      }
    }
  }

  public playClick(volume = 0.14) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400 + Math.random() * 1400;
    filter.Q.value = 2.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.011);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  public playPickup(kind: RadiationKind) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;

    // Rapid Geiger click burst
    this.playClick(0.22);

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (kind === 'alpha') {
      // Heavy rewarding dual-step chord feel
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    } else if (kind === 'fast_neutron') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.11);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    } else if (kind === 'thermal_neutron') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (kind === 'beta') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.07);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else {
      // Gamma high-frequency shimmer
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046, now);
      osc.frequency.exponentialRampToValueAtTime(1318, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    }

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playCriticalityReached() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25];

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.001, now + idx * 0.07);
      gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.07 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + 1.5);
    });
  }

  public dispose() {
    if (this.humOsc) {
      try {
        this.humOsc.stop();
      } catch {
        // ignore if already stopped
      }
      this.humOsc = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
