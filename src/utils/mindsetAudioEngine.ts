import { SoundscapePreset } from '../types';

/**
 * Zero-cost browser Web Audio API synthesizer for peaceful continuous soundscapes
 * plus optional local audio file playback. No external MP3 links or paid APIs required.
 */
export class MindsetAmbienceEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopFns: (() => void)[] = [];
  private localAudioEl: HTMLAudioElement | null = null;
  private currentPreset: SoundscapePreset = 'silent';
  private volume = 0.35;
  private isPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public start(preset: SoundscapePreset, volume: number, localFileUrl?: string | null): void {
    this.stop();
    this.currentPreset = preset;
    this.volume = Math.max(0, Math.min(1, volume));

    if (preset === 'silent') {
      this.isPlaying = false;
      return;
    }

    if (preset === 'local-file') {
      if (!localFileUrl) {
        this.isPlaying = false;
        return;
      }
      const audio = new Audio(localFileUrl);
      audio.loop = true;
      audio.volume = this.volume;
      void audio.play().catch(() => {});
      this.localAudioEl = audio;
      this.isPlaying = true;
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      this.isPlaying = false;
      return;
    }
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(this.effectiveGain(preset, this.volume), ctx.currentTime + 0.8);
    master.connect(ctx.destination);
    this.masterGain = master;

    if (preset === 'rain') {
      this.buildPinkNoiseRain(ctx, master);
    } else if (preset === 'ambient-pad') {
      this.buildWarmAmbientPad(ctx, master);
    } else if (preset === 'binaural') {
      this.buildCalmBinauralFocus(ctx, master);
    }

    this.isPlaying = true;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.localAudioEl) {
      this.localAudioEl.volume = this.volume;
    }
    if (this.ctx && this.masterGain && this.isPlaying) {
      const target = Math.max(0.0001, this.effectiveGain(this.currentPreset, this.volume));
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
  }

  public pause(): void {
    if (this.localAudioEl) {
      this.localAudioEl.pause();
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
    this.isPlaying = false;
  }

  public resume(): void {
    if (this.localAudioEl) {
      void this.localAudioEl.play().catch(() => {});
      this.isPlaying = true;
      return;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
      this.isPlaying = true;
    }
  }

  public stop(): void {
    if (this.localAudioEl) {
      this.localAudioEl.pause();
      this.localAudioEl.currentTime = 0;
      this.localAudioEl = null;
    }

    if (this.ctx && this.masterGain) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
      } catch {
        // Ignore ramp error if context closed
      }
    }

    const toStop = [...this.stopFns];
    this.stopFns = [];
    window.setTimeout(() => {
      for (const fn of toStop) {
        try {
          fn();
        } catch {
          // Already stopped
        }
      }
    }, 180);

    this.masterGain = null;
    this.isPlaying = false;
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private effectiveGain(preset: SoundscapePreset, userVol: number): number {
    // Keep synthesized beds comfortably below spoken voice narration
    switch (preset) {
      case 'rain':
        return userVol * 0.42;
      case 'ambient-pad':
        return userVol * 0.28;
      case 'binaural':
        return userVol * 0.24;
      default:
        return userVol * 0.3;
    }
  }

  private buildPinkNoiseRain(ctx: AudioContext, destination: AudioNode): void {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const output = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(920, ctx.currentTime);
    lowpass.Q.setValueAtTime(0.6, ctx.currentTime);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(140, ctx.currentTime);

    // Subtle rain-wave breathing modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.08, ctx.currentTime);
    lfoGain.gain.setValueAtTime(220, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);

    noise.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(destination);

    noise.start();
    lfo.start();

    this.stopFns.push(() => {
      noise.stop();
      lfo.stop();
      noise.disconnect();
      lowpass.disconnect();
      highpass.disconnect();
    });
  }

  private buildWarmAmbientPad(ctx: AudioContext, destination: AudioNode): void {
    // Lush Cmaj9 calming chord (C3, G3, B3, D4, E4)
    const freqs = [130.81, 196.0, 246.94, 293.66, 329.63];

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(640, ctx.currentTime);
    lowpass.Q.setValueAtTime(0.7, ctx.currentTime);
    lowpass.connect(destination);

    // Slow filter swell
    const filterLfo = ctx.createOscillator();
    const filterLfoGain = ctx.createGain();
    filterLfo.frequency.setValueAtTime(0.055, ctx.currentTime);
    filterLfoGain.gain.setValueAtTime(180, ctx.currentTime);
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(lowpass.frequency);
    filterLfo.start();

    const oscs: OscillatorNode[] = [filterLfo];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      osc.detune.setValueAtTime((idx - 2) * 3.5, ctx.currentTime);

      const baseLevel = idx === 0 ? 0.24 : 0.14;
      oscGain.gain.setValueAtTime(baseLevel, ctx.currentTime);

      // Gentle individual shimmer LFO
      const ampLfo = ctx.createOscillator();
      const ampLfoGain = ctx.createGain();
      ampLfo.frequency.setValueAtTime(0.04 + idx * 0.017, ctx.currentTime);
      ampLfoGain.gain.setValueAtTime(baseLevel * 0.35, ctx.currentTime);
      ampLfo.connect(ampLfoGain);
      ampLfoGain.connect(oscGain.gain);

      osc.connect(oscGain);
      oscGain.connect(lowpass);

      osc.start();
      ampLfo.start();
      oscs.push(osc, ampLfo);
    });

    this.stopFns.push(() => {
      oscs.forEach((o) => o.stop());
      lowpass.disconnect();
    });
  }

  private buildCalmBinauralFocus(ctx: AudioContext, destination: AudioNode): void {
    // 10 Hz Alpha relaxation binaural beat (200 Hz Left, 210 Hz Right) + warm 100 Hz anchor
    const leftOsc = ctx.createOscillator();
    const rightOsc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();

    leftOsc.type = 'sine';
    rightOsc.type = 'sine';
    subOsc.type = 'sine';

    leftOsc.frequency.setValueAtTime(200, ctx.currentTime);
    rightOsc.frequency.setValueAtTime(210, ctx.currentTime);
    subOsc.frequency.setValueAtTime(100, ctx.currentTime);

    const leftGain = ctx.createGain();
    const rightGain = ctx.createGain();
    const subGain = ctx.createGain();
    leftGain.gain.setValueAtTime(0.32, ctx.currentTime);
    rightGain.gain.setValueAtTime(0.32, ctx.currentTime);
    subGain.gain.setValueAtTime(0.18, ctx.currentTime);

    let leftPan: StereoPannerNode | null = null;
    let rightPan: StereoPannerNode | null = null;
    if (typeof ctx.createStereoPanner === 'function') {
      leftPan = ctx.createStereoPanner();
      rightPan = ctx.createStereoPanner();
      leftPan.pan.setValueAtTime(-0.85, ctx.currentTime);
      rightPan.pan.setValueAtTime(0.85, ctx.currentTime);

      leftOsc.connect(leftGain);
      leftGain.connect(leftPan);
      leftPan.connect(destination);

      rightOsc.connect(rightGain);
      rightGain.connect(rightPan);
      rightPan.connect(destination);
    } else {
      leftOsc.connect(leftGain);
      leftGain.connect(destination);
      rightOsc.connect(rightGain);
      rightGain.connect(destination);
    }

    subOsc.connect(subGain);
    subGain.connect(destination);

    leftOsc.start();
    rightOsc.start();
    subOsc.start();

    this.stopFns.push(() => {
      leftOsc.stop();
      rightOsc.stop();
      subOsc.stop();
      leftPan?.disconnect();
      rightPan?.disconnect();
      leftGain.disconnect();
      rightGain.disconnect();
      subGain.disconnect();
    });
  }
}

/**
 * Splits a long meditation/visualization script into calm natural chunks so
 * browser speechSynthesis never truncates or stalls on long paragraphs.
 */
export function splitScriptForSpeech(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const rawSentences = cleaned.match(/[^.!?।。！？؟]+[.!?।。！？؟]+|[^.!?।。！？؟]+$/g) ?? [cleaned];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of rawSentences) {
    const s = sentence.trim();
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= 180) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
