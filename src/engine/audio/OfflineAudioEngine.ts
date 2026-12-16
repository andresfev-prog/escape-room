/**
 * 100% Self-Sufficient Offline Web Audio API Engine (Adjustment #5).
 * Synthesizes all industrial horror audio procedurally with zero external files
 * required, while supporting optional local .mp3 overrides when added later.
 */

export type SoundId =
  | 'click_metal'
  | 'flashlight_toggle'
  | 'switch_heavy'
  | 'spark_short'
  | 'footsteps_stalk'
  | 'breathing_binaural'
  | 'jumpscare_stinger'
  | 'door_transition'
  | 'paper_pickup'
  | 'step_walk';

class OfflineAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private ambientActive = false;
  private muted = false;
  private overrideBuffers = new Map<SoundId, AudioBuffer>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  /** Optional hook to load local .mp3 overrides if added in future milestones */
  public async registerMp3Override(id: SoundId, url: string): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const buf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buf);
      this.overrideBuffers.set(id, decoded);
    } catch {
      // Silently fall back to procedural synth
    }
  }

  /** Dark sub-level industrial drone (55 Hz electrical hum + filtered ventilation air) */
  public startAmbient(): void {
    if (this.ambientActive) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const ambGain = ctx.createGain();
    ambGain.gain.setValueAtTime(0.0001, now);
    ambGain.gain.exponentialRampToValueAtTime(0.16, now + 1.8);
    ambGain.connect(this.masterGain);

    // Sub-bass transformer hum
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 54;
    const lp1 = ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 115;
    osc1.connect(lp1);
    lp1.connect(ambGain);

    // Detuned eerie harmonic beat
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 54.6;
    const g2 = ctx.createGain();
    g2.gain.value = 0.45;
    osc2.connect(g2);
    g2.connect(lp1);

    // Filtered pink-ish ventilation noise
    const noiseLen = ctx.sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + white * 0.05;
      b1 = 0.96 * b1 + white * 0.08;
      data[i] = (b0 + b1) * 0.65;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 240;
    bp.Q.value = 1.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.26;
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(ambGain);

    osc1.start(now);
    osc2.start(now);
    noise.start(now);

    this.ambientNodes = [osc1, osc2, noise, ambGain, lp1, g2, bp, noiseGain];
    this.ambientActive = true;
  }

  public stopAmbient(): void {
    if (!this.ambientActive) return;
    for (const node of this.ambientNodes) {
      if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
        try {
          (node as OscillatorNode).stop();
        } catch {
          // ignore already stopped
        }
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.ambientNodes = [];
    this.ambientActive = false;
  }

  public play(id: SoundId, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const override = this.overrideBuffers.get(id);
    if (override) {
      const src = ctx.createBufferSource();
      src.buffer = override;
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      src.connect(panner);
      panner.connect(this.masterGain);
      src.start();
      return;
    }

    const now = ctx.currentTime;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    switch (id) {
      case 'click_metal': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.connect(g);
        g.connect(panner);
        osc.start(now);
        osc.stop(now + 0.06);
        break;
      }

      case 'flashlight_toggle': {
        // Tactile mechanical double-click
        [0, 0.028].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(idx === 0 ? 1500 : 1100, now + offset);
          osc.frequency.exponentialRampToValueAtTime(240, now + offset + 0.022);
          g.gain.setValueAtTime(0.16, now + offset);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.028);
          osc.connect(g);
          g.connect(panner);
          osc.start(now + offset);
          osc.stop(now + offset + 0.032);
        });
        break;
      }

      case 'switch_heavy': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.11);
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(panner);
        osc.start(now);
        osc.stop(now + 0.14);
        break;
      }

      case 'spark_short': {
        const len = Math.floor(ctx.sampleRate * 0.28);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1800;
        const g = ctx.createGain();
        g.gain.value = 0.42;
        src.connect(hp);
        hp.connect(g);
        g.connect(panner);
        src.start(now);
        break;
      }

      case 'footsteps_stalk': {
        [0, 0.58, 1.18].forEach((t) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(88, now + t);
          osc.frequency.exponentialRampToValueAtTime(34, now + t + 0.18);
          g.gain.setValueAtTime(0.45, now + t);
          g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.24);
          osc.connect(g);
          g.connect(panner);
          osc.start(now + t);
          osc.stop(now + t + 0.25);
        });
        break;
      }

      case 'breathing_binaural': {
        const len = Math.floor(ctx.sampleRate * 1.4);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.sin((i / len) * Math.PI);
          d[i] = (Math.random() * 2 - 1) * env * 0.35;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 620;
        bp.Q.value = 3.2;
        const g = ctx.createGain();
        g.gain.value = 0.32;
        src.connect(bp);
        bp.connect(g);
        g.connect(panner);
        src.start(now);
        break;
      }

      case 'jumpscare_stinger': {
        // Multi-layer sub impact + dissonant metallic screech + noise burst
        const sub = ctx.createOscillator();
        const subG = ctx.createGain();
        sub.type = 'sawtooth';
        sub.frequency.setValueAtTime(110, now);
        sub.frequency.exponentialRampToValueAtTime(28, now + 0.9);
        subG.gain.setValueAtTime(0.65, now);
        subG.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
        sub.connect(subG);
        subG.connect(panner);
        sub.start(now);
        sub.stop(now + 1.15);

        [415, 442, 622].forEach((freq) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.linearRampToValueAtTime(freq * 0.84, now + 0.85);
          g.gain.setValueAtTime(0.18, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
          osc.connect(g);
          g.connect(panner);
          osc.start(now);
          osc.stop(now + 1.0);
        });
        break;
      }

      case 'door_transition': {
        // Heavy metal latch clunk + muted room air shift
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
        g.gain.setValueAtTime(0.30, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(g);
        g.connect(panner);
        osc.start(now);
        osc.stop(now + 0.29);

        // Two subtle footsteps crossing threshold
        [0.14, 0.30].forEach((offset, idx) => {
          const st = ctx.createOscillator();
          const sg = ctx.createGain();
          st.type = 'sine';
          st.frequency.setValueAtTime(idx === 0 ? 78 : 70, now + offset);
          st.frequency.exponentialRampToValueAtTime(36, now + offset + 0.09);
          sg.gain.setValueAtTime(0.18, now + offset);
          sg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
          st.connect(sg);
          sg.connect(panner);
          st.start(now + offset);
          st.stop(now + offset + 0.12);
        });
        break;
      }

      case 'paper_pickup': {
        // Crisp filtered noise burst evoking dry industrial paper rustle
        const len = Math.floor(ctx.sampleRate * 0.22);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.sin(t * 28));
          d[i] = (Math.random() * 2 - 1) * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2100;
        bp.Q.value = 1.1;
        const g = ctx.createGain();
        g.gain.value = 0.28;
        src.connect(bp);
        bp.connect(g);
        g.connect(panner);
        src.start(now);
        break;
      }

      case 'step_walk': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(76, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.1);
        g.gain.setValueAtTime(0.20, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(g);
        g.connect(panner);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      }
    }
  }
}

export const audioEngine = new OfflineAudioEngine();
