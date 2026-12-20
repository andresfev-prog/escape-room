/**
 * 100% Offline Real Web Audio API (`AudioBuffer`) Engine.
 * Decodes local MP3 assets (`public/assets/cases/physics-blackout/audio/`) into
 * memory with a school-headphone-safe DynamicsCompressorNode master limiter.
 *
 * Pre-APK Polish:
 * - Subtle subterranean ventilation room tone + isolated random drips every 4-7s (gain <= 0.13)
 * - Strictly silenced upon Escape, Timeout, and Lobby return
 * - Distinct interaction audio: `03_switch_click` reserved strictly for heavy switches/levers,
 *   `04_paper` exclusively for Field Notes, light crisp switch for flashlight, soft discrete clicks for UI/fuses.
 */

export type SoundId =
  | 'click_metal'
  | 'flashlight_toggle'
  | 'switch_heavy'
  | 'spark_short'
  | 'spark_long'
  | 'footsteps_stalk'
  | 'breathing_binaural'
  | 'jumpscare_stinger'
  | 'door_transition'
  | 'paper_pickup'
  | 'step_walk'
  | 'fuse_insert'
  | 'fuse_blow'
  | 'latch_unlock'
  | 'bolt_ready'
  | 'bolt_clang'
  | 'weight_clink'
  | 'blastdoor_open'
  | 'intro_steps'
  | 'intro_breath'
  | 'power_drop'
  | 'blastdoor_slam'
  | 'threat_approach'
  | 'threat_pass'
  | 'lockdown_seal';

type ClipKey =
  | 'intro_music'
  | 'ambience'
  | 'door_move'
  | 'switch_click'
  | 'paper'
  | 'spark_long'
  | 'spark_short'
  | 'metal_lock'
  | 'gas_mask_breath'
  | 'heavy_steps'
  | 'steps_pair'
  | 'pass_by'
  | 'jumpscare';

const DEFAULT_AUDIO_BASE = './assets/cases/physics-blackout/audio/';

const CLIP_FILES: Record<ClipKey, string> = {
  intro_music: '00_intro.mp3',
  ambience: '01_ambience.mp3',
  door_move: '02_door_move.mp3',
  switch_click: '03_switch_click.mp3',
  paper: '04_paper.mp3',
  spark_long: '05_spark_long.mp3',
  spark_short: '05_spark_short.mp3',
  metal_lock: '06_metal_lock.mp3',
  gas_mask_breath: '07_gas_mask_breath.mp3',
  heavy_steps: '08_heavy_steps.mp3',
  steps_pair: '08_steps_pair.mp3',
  pass_by: '09_pass_by.mp3',
  jumpscare: '10_jumpscare.mp3',
};

interface PlayBufferOpts {
  gain?: number;
  rate?: number;
  pan?: number;
  panEnd?: number;
  panDuration?: number;
  lowpassHz?: number;
  highpassHz?: number;
  delay?: number;
  offset?: number;
  duration?: number;
  fadeIn?: number;
  fadeOut?: number;
  loop?: boolean;
  trackAsThreat?: boolean;
  /** Optional smooth gain ramp from initial gain to gainEnd (e.g. approaching crescendo) */
  gainEnd?: number;
  gainRampSec?: number;
}

class OfflineAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private muted = false;

  private audioBase = DEFAULT_AUDIO_BASE;
  private buffers = new Map<ClipKey, AudioBuffer>();
  private loadingPromises = new Map<ClipKey, Promise<AudioBuffer | null>>();

  // Exclusive Intro Music channel (NEVER played during room exploration)
  private introMusicSource: AudioBufferSourceNode | null = null;
  private introMusicGain: GainNode | null = null;
  private introMusicPending = false;

  // Room Exploration Ambience channel (subtle subterranean room tone + sparse 4-7s isolated drips)
  private ambientNodes: AudioNode[] = [];
  private ambientActive = false;
  private ambientPending = false;
  private dripTimerId: number | null = null;

  // Active threat/chase sources so we can silence cleanly on Jumpscare / Escape / Reset
  private activeThreatSources = new Set<AudioBufferSourceNode>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;

      // Safe output limiter protecting students' ears on headphones during jumpscare peaks
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -12;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 14;
      this.limiter.attack.value = 0.002;
      this.limiter.release.value = 0.14;

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
    void this.preloadAll();
  }

  public setAudioBase(basePath: string): void {
    const normalized = basePath.endsWith('/') ? basePath : `${basePath}/`;
    if (normalized === this.audioBase) return;
    this.audioBase = normalized;
    this.buffers.clear();
    this.loadingPromises.clear();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
  }

  private async loadClip(key: ClipKey): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(key);
    if (cached) return cached;

    const existing = this.loadingPromises.get(key);
    if (existing) return existing;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const url = `${this.audioBase}${CLIP_FILES[key]}`;
    const p = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(key, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingPromises.delete(key);
      }
    })();

    this.loadingPromises.set(key, p);
    return p;
  }

  /** Preload and decode all case audio buffers offline into RAM */
  public preloadAll(): Promise<void> {
    const keys = Object.keys(CLIP_FILES) as ClipKey[];
    return Promise.all(keys.map((k) => this.loadClip(k))).then(() => undefined);
  }

  /**
   * Starts `00_intro.mp3` exclusively for the Intro sequence (bed volume ~0.36 beneath SFX).
   * Guaranteed stopped before room exploration starts.
   */
  public startIntroMusic(): void {
    this.stopIntroMusic(0.05);
    this.stopAmbient();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.introMusicPending = true;
    const launch = (buf: AudioBuffer | null) => {
      if (!buf || !this.introMusicPending || !this.ctx || !this.masterGain) return;
      this.introMusicPending = false;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.36, now + 0.8);

      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);

      this.introMusicSource = src;
      this.introMusicGain = g;
      src.onended = () => {
        if (this.introMusicSource === src) {
          this.introMusicSource = null;
          this.introMusicGain = null;
        }
      };
    };

    const cached = this.buffers.get('intro_music');
    if (cached) {
      launch(cached);
    } else {
      void this.loadClip('intro_music').then(launch);
    }
  }

  /** Subtle tension swell (~0.41) during Intro Beat 2 corridor chase */
  public swellIntroMusic(): void {
    if (!this.ctx || !this.introMusicGain) return;
    const now = this.ctx.currentTime;
    this.introMusicGain.gain.cancelScheduledValues(now);
    this.introMusicGain.gain.setValueAtTime(Math.max(0.01, this.introMusicGain.gain.value), now);
    this.introMusicGain.gain.linearRampToValueAtTime(0.41, now + 1.4);
  }

  /** Hard cut / short fade for `00_intro.mp3` upon blast door slam or skip */
  public stopIntroMusic(fadeSec = 0.22): void {
    this.introMusicPending = false;
    const src = this.introMusicSource;
    const g = this.introMusicGain;
    this.introMusicSource = null;
    this.introMusicGain = null;

    if (!src || !g || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.02, fadeSec));
      src.stop(now + Math.max(0.03, fadeSec + 0.04));
    } catch {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
  }

  private scheduleIsolatedDrip(): void {
    if (!this.ambientActive) return;
    // Isolated soft drops randomly spaced every 4.0 to 7.0 seconds
    const delayMs = 4000 + Math.floor(Math.random() * 3000);
    this.dripTimerId = window.setTimeout(() => {
      if (!this.ambientActive) return;
      const buf = this.buffers.get('ambience');
      if (buf && buf.duration > 1.2) {
        const maxOffset = Math.max(0.2, buf.duration - 0.85);
        const offset = Math.random() * maxOffset;
        const dripGain = 0.09 + Math.random() * 0.04; // strictly <= 0.13
        const pan = (Math.random() * 2 - 1) * 0.55;
        this.playBuffer('ambience', {
          gain: dripGain,
          rate: 0.94 + Math.random() * 0.12,
          lowpassHz: 920,
          highpassHz: 140,
          offset,
          duration: 0.52,
          fadeIn: 0.07,
          fadeOut: 0.22,
          pan,
        });
      }
      this.scheduleIsolatedDrip();
    }, delayMs);
  }

  /**
   * Subtle subterranean bunker room tone:
   * Gentle filtered deep ventilation air + sparse isolated drops every 4-7s at <= 0.13 gain.
   * Zero hollow rapid knocking, zero monotone sine hum.
   */
  public startAmbient(): void {
    this.stopIntroMusic(0.1);
    if (this.ambientActive || this.ambientPending) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.ambientPending = true;
    // Kick off ambience clip decode silently for the sparse isolated drops
    void this.loadClip('ambience');

    const now = ctx.currentTime;
    const masterAmb = ctx.createGain();
    masterAmb.gain.setValueAtTime(0.0001, now);
    masterAmb.gain.linearRampToValueAtTime(1.0, now + 1.5);
    masterAmb.connect(this.masterGain);

    // Subtle subterranean filtered brownian air/ventilation room tone (zero tonal oscillators)
    const len = ctx.sampleRate * 4;
    const roomBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = roomBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.024 * white) / 1.024;
      ch[i] = lastOut * 2.5;
    }
    const fadeSamples = Math.floor(ctx.sampleRate * 0.18);
    for (let i = 0; i < fadeSamples; i++) {
      const w = i / fadeSamples;
      ch[i] = ch[i] * w + ch[len - fadeSamples + i] * (1 - w);
    }

    const roomSrc = ctx.createBufferSource();
    roomSrc.buffer = roomBuf;
    roomSrc.loop = true;

    const subHp = ctx.createBiquadFilter();
    subHp.type = 'highpass';
    subHp.frequency.value = 34;

    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.value = 135;

    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.12;

    roomSrc.connect(subHp);
    subHp.connect(subLp);
    subLp.connect(roomGain);
    roomGain.connect(masterAmb);

    // Whisper-soft distant duct air layer
    const ductBp = ctx.createBiquadFilter();
    ductBp.type = 'bandpass';
    ductBp.frequency.value = 230;
    ductBp.Q.value = 0.75;

    const ductGain = ctx.createGain();
    ductGain.gain.value = 0.028;

    roomSrc.connect(ductBp);
    ductBp.connect(ductGain);
    ductGain.connect(masterAmb);

    roomSrc.start(now);

    this.ambientNodes = [roomSrc, subHp, subLp, roomGain, ductBp, ductGain, masterAmb];
    this.ambientActive = true;
    this.ambientPending = false;
    this.scheduleIsolatedDrip();
  }

  public stopAmbient(): void {
    this.ambientPending = false;
    if (this.dripTimerId !== null) {
      window.clearTimeout(this.dripTimerId);
      this.dripTimerId = null;
    }
    if (!this.ambientActive) return;
    for (const node of this.ambientNodes) {
      if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
        try {
          (node as AudioBufferSourceNode).stop();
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

  /** Stops ongoing breath/footsteps/pass-by loops cleanly on Jumpscare, Escape, or Reset */
  public stopThreatCues(): void {
    for (const src of this.activeThreatSources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activeThreatSources.clear();
  }

  /** Tactile short micro-impulse click (lightweight flashlight tail-cap / subtle UI / fuse seat) */
  private playMicroClick(kind: 'flashlight' | 'ui_soft' | 'fuse_seat' | 'bolt_ready', pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    if (kind === 'flashlight') {
      // Crisp, light double-snap of a rubber-boot flashlight tail-switch (~24 ms total)
      [0, 0.016].forEach((offset, idx) => {
        const len = Math.floor(ctx.sampleRate * 0.012);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = idx === 0 ? 2500 : 1650;
        bp.Q.value = 2.2;
        const g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.2 : 0.14;
        src.connect(bp);
        bp.connect(g);
        g.connect(panner);
        src.start(now + offset);
      });
      return;
    }

    if (kind === 'fuse_seat') {
      // Soft ceramic-into-brass spring clip seat (~34 ms, warm & discrete)
      const len = Math.floor(ctx.sampleRate * 0.032);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.value = 0.16;
      src.connect(bp);
      bp.connect(g);
      g.connect(panner);
      src.start(now);
      return;
    }

    if (kind === 'bolt_ready') {
      // Subtle crisp steel detent unlock click signaling RELEASE BOLT is ready
      this.playBuffer('metal_lock', {
        gain: 0.42,
        rate: 1.42,
        duration: 0.34,
        fadeOut: 0.1,
        pan,
      });
      return;
    }

    // `ui_soft`: very quiet, restrained tactile tick for navigation buttons (never heavy switch clank)
    const len = Math.floor(ctx.sampleRate * 0.016);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 980;
    lp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.value = 0.095;
    src.connect(lp);
    lp.connect(g);
    g.connect(panner);
    src.start(now);
  }

  private playBuffer(key: ClipKey, opts: PlayBufferOpts = {}): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const trigger = (buf: AudioBuffer | null) => {
      if (!buf || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime + (opts.delay ?? 0);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = opts.rate ?? 1.0;
      src.loop = Boolean(opts.loop);

      let chain: AudioNode = src;

      if (opts.highpassHz) {
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = opts.highpassHz;
        chain.connect(hp);
        chain = hp;
      }

      if (opts.lowpassHz) {
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = opts.lowpassHz;
        chain.connect(lp);
        chain = lp;
      }

      const g = this.ctx.createGain();
      const targetGain = opts.gain ?? 0.72;
      const playOffset = opts.offset ?? 0;
      const rawRem = Math.max(0.05, buf.duration - playOffset);
      const realDur = opts.duration
        ? Math.min(opts.duration, rawRem / Math.max(0.25, src.playbackRate.value))
        : rawRem / Math.max(0.25, src.playbackRate.value);

      if (opts.fadeIn && opts.fadeIn > 0) {
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(targetGain, now + opts.fadeIn);
      } else {
        g.gain.setValueAtTime(targetGain, now);
      }

      if (opts.gainEnd !== undefined) {
        const rampStart = now + (opts.fadeIn ?? 0);
        const rampDur = opts.gainRampSec ?? Math.max(0.1, realDur - (opts.fadeIn ?? 0) - (opts.fadeOut ?? 0));
        g.gain.linearRampToValueAtTime(opts.gainEnd, rampStart + rampDur);
      }

      if (opts.fadeOut && opts.fadeOut > 0 && !opts.loop) {
        const fadeStart = Math.max(now + 0.02, now + realDur - opts.fadeOut);
        const endVal = opts.gainEnd ?? targetGain;
        g.gain.setValueAtTime(Math.max(0.0001, endVal), fadeStart);
        g.gain.exponentialRampToValueAtTime(0.0001, now + realDur);
      }

      chain.connect(g);
      chain = g;

      const panStart = Math.max(-1, Math.min(1, opts.pan ?? 0));
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(panStart, now);
      if (opts.panEnd !== undefined) {
        const panEnd = Math.max(-1, Math.min(1, opts.panEnd));
        panner.pan.linearRampToValueAtTime(panEnd, now + (opts.panDuration ?? realDur));
      }

      chain.connect(panner);
      panner.connect(this.masterGain);

      if (opts.trackAsThreat) {
        this.activeThreatSources.add(src);
        src.onended = () => {
          this.activeThreatSources.delete(src);
        };
      }

      if (opts.duration && !opts.loop) {
        src.start(now, playOffset, opts.duration * src.playbackRate.value);
      } else {
        src.start(now, playOffset);
      }
    };

    const cached = this.buffers.get(key);
    if (cached) {
      trigger(cached);
    } else {
      void this.loadClip(key).then(trigger);
    }
  }

  /**
   * Plays differentiated offline audio cues:
   * - `03_switch_click`: strictly heavy switches/levers (`switch_heavy`)
   * - `04_paper`: exclusively Field Notes open/close/tab
   * - `flashlight_toggle`: light crisp flashlight click
   * - `click_metal` / `fuse_insert`: soft discrete tactile clicks
   */
  public play(id: SoundId, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    switch (id) {
      case 'click_metal':
        this.playMicroClick('ui_soft', pan);
        break;

      case 'flashlight_toggle':
        this.playMicroClick('flashlight', pan);
        break;

      case 'fuse_insert':
        this.playMicroClick('fuse_seat', pan);
        break;

      case 'bolt_ready':
        this.playMicroClick('bolt_ready', pan);
        break;

      case 'switch_heavy':
        // 03_switch_click reserved EXCLUSIVELY for heavy Breaker / Fuse Console switches & levers
        this.playBuffer('switch_click', {
          gain: 0.76,
          rate: 0.92,
          pan,
        });
        break;

      case 'paper_pickup': {
        const jitter = 0.96 + Math.random() * 0.08;
        this.playBuffer('paper', {
          gain: 0.66,
          rate: jitter,
          pan,
        });
        break;
      }

      case 'spark_short':
        this.playBuffer('spark_short', {
          gain: 0.64,
          rate: 1.0,
          pan,
        });
        break;

      case 'spark_long':
      case 'fuse_blow':
        this.playBuffer('spark_long', {
          gain: 0.8,
          rate: id === 'fuse_blow' ? 0.94 : 1.0,
          pan,
        });
        break;

      case 'weight_clink':
        this.playBuffer('metal_lock', {
          gain: 0.56,
          rate: 1.22,
          pan,
          duration: 0.44,
          fadeOut: 0.12,
        });
        break;

      case 'latch_unlock':
        this.playBuffer('metal_lock', {
          gain: 0.78,
          rate: 0.98,
          pan,
        });
        break;

      case 'bolt_clang':
        this.playBuffer('metal_lock', {
          gain: 0.86,
          rate: 0.84,
          pan,
        });
        break;

      case 'blastdoor_open':
        this.stopAmbient();
        this.stopThreatCues();
        this.playBuffer('metal_lock', { gain: 0.72, rate: 0.96, pan });
        this.playBuffer('door_move', {
          gain: 0.84,
          rate: 0.9,
          delay: 0.24,
          pan,
        });
        break;

      case 'door_transition':
        this.playBuffer('door_move', {
          gain: 0.34,
          rate: 1.08,
          lowpassHz: 900,
          duration: 0.82,
          fadeOut: 0.24,
          pan,
        });
        this.playBuffer('steps_pair', {
          gain: 0.44,
          rate: 1.04,
          lowpassHz: 1600,
          delay: 0.14,
          pan,
        });
        break;

      case 'step_walk':
        this.playBuffer('steps_pair', {
          gain: 0.4,
          rate: 1.05,
          duration: 0.55,
          fadeOut: 0.14,
          pan,
        });
        break;

      case 'intro_steps':
        this.playBuffer('heavy_steps', {
          gain: 0.68,
          rate: 1.24,
          fadeIn: 0.08,
          fadeOut: 0.35,
          trackAsThreat: true,
        });
        break;

      case 'intro_breath':
        this.playBuffer('gas_mask_breath', {
          gain: pan === 0 ? 0.32 : 0.44,
          rate: pan === 0 ? 0.98 : 1.12,
          lowpassHz: pan === 0 ? 1550 : 2400,
          duration: 3.9,
          fadeIn: 0.25,
          fadeOut: 0.55,
          trackAsThreat: true,
        });
        break;

      case 'power_drop':
        this.playBuffer('spark_long', { gain: 0.74, rate: 0.92, pan });
        break;

      case 'blastdoor_slam':
        this.stopThreatCues();
        this.playBuffer('door_move', {
          gain: 0.92,
          rate: 0.96,
          pan,
        });
        break;

      case 'lockdown_seal':
        this.stopThreatCues();
        this.stopAmbient();
        this.playBuffer('door_move', { gain: 0.9, rate: 0.82, pan });
        this.playBuffer('metal_lock', { gain: 0.78, rate: 0.78, delay: 0.35, pan });
        break;

      case 'breathing_binaural':
        this.playBuffer('gas_mask_breath', {
          gain: 0.32,
          rate: 0.96,
          lowpassHz: 1800,
          duration: 3.5,
          fadeIn: 0.35,
          fadeOut: 0.75,
          pan,
          trackAsThreat: true,
        });
        break;

      case 'footsteps_stalk':
      case 'threat_approach':
        // Approaching 3.8s crescendo: slow heavy footsteps + gas-mask breathing swelling closer
        this.playBuffer('heavy_steps', {
          gain: 0.36,
          gainEnd: 0.84,
          gainRampSec: 3.4,
          rate: 0.82,
          lowpassHz: 780,
          pan: -0.68,
          panEnd: 0.08,
          panDuration: 3.6,
          duration: 3.95,
          fadeIn: 0.15,
          fadeOut: 0.25,
          trackAsThreat: true,
        });
        this.playBuffer('gas_mask_breath', {
          gain: 0.24,
          gainEnd: 0.62,
          gainRampSec: 3.2,
          rate: 0.94,
          lowpassHz: 2100,
          delay: 0.2,
          duration: 3.8,
          fadeIn: 0.2,
          fadeOut: 0.3,
          pan: -0.45,
          panEnd: 0.14,
          panDuration: 3.4,
          trackAsThreat: true,
        });
        break;

      case 'threat_pass': {
        this.stopThreatCues();
        const startPan = pan < 0 ? 0.92 : -0.92;
        const endPan = -startPan;

        this.playBuffer('pass_by', {
          gain: 0.84,
          rate: 0.94,
          pan: startPan,
          panEnd: endPan,
          panDuration: 2.75,
          fadeIn: 0.1,
          fadeOut: 0.35,
          trackAsThreat: true,
        });
        this.playBuffer('heavy_steps', {
          gain: 0.52,
          rate: 0.82,
          lowpassHz: 680,
          pan: startPan * 0.85,
          panEnd: endPan * 0.85,
          panDuration: 2.85,
          duration: 2.95,
          fadeIn: 0.12,
          fadeOut: 0.45,
          trackAsThreat: true,
        });
        break;
      }

      case 'jumpscare_stinger':
        this.stopThreatCues();
        this.playBuffer('jumpscare', {
          gain: 0.88,
          rate: 1.0,
          duration: 1.85,
          fadeOut: 0.42,
        });
        break;
    }
  }
}

export const audioEngine = new OfflineAudioEngine();
