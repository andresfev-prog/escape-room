/**
 * 100% Offline Real Web Audio API (`AudioBuffer`) Engine.
 * Decodes local MP3 assets (`public/assets/cases/physics-blackout/audio/`) into
 * memory with a school-headphone-safe DynamicsCompressorNode master limiter.
 * Zero harsh synthetic oscillators, zero monotone hums, zero external network calls.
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

  // Room Exploration Ambience channel (01_ambience low-passed + ultra-subtle sub room-tone)
  private ambientNodes: AudioNode[] = [];
  private ambientActive = false;
  private ambientPending = false;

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

  /**
   * Subtle bunker exploration ambience:
   * Loops low-passed `01_ambience.mp3` (tamed distant drips) blended with an ultra-soft
   * brownian sub-bass industrial room tone (NO monotone sine/sawtooth whine).
   */
  public startAmbient(): void {
    this.stopIntroMusic(0.12);
    if (this.ambientActive || this.ambientPending) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.ambientPending = true;
    const launch = (ambBuf: AudioBuffer | null) => {
      if (!this.ambientPending || !this.ctx || !this.masterGain) return;
      this.ambientPending = false;
      const now = this.ctx.currentTime;

      const masterAmb = this.ctx.createGain();
      masterAmb.gain.setValueAtTime(0.0001, now);
      masterAmb.gain.linearRampToValueAtTime(1.0, now + 1.6);
      masterAmb.connect(this.masterGain);

      const created: AudioNode[] = [masterAmb];

      if (ambBuf) {
        const ambSrc = this.ctx.createBufferSource();
        ambSrc.buffer = ambBuf;
        ambSrc.loop = true;

        // Warm low-pass softens bright droplet pings so they sit subtly behind gameplay
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1150;
        lp.Q.value = 0.6;

        const ambGain = this.ctx.createGain();
        ambGain.gain.value = 0.24;

        ambSrc.connect(lp);
        lp.connect(ambGain);
        ambGain.connect(masterAmb);
        ambSrc.start(now);

        created.push(ambSrc, lp, ambGain);
      }

      // Ultra-subtle filtered brownian sub-bass bunker room tone (zero tonal/sine whine)
      const len = this.ctx.sampleRate * 4;
      const roomBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = roomBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        ch[i] = lastOut * 2.8;
      }
      // Smooth 0.15s edge crossfade for clickless loop
      const fadeSamples = Math.floor(this.ctx.sampleRate * 0.15);
      for (let i = 0; i < fadeSamples; i++) {
        const w = i / fadeSamples;
        ch[i] = ch[i] * w + ch[len - fadeSamples + i] * (1 - w);
      }

      const roomSrc = this.ctx.createBufferSource();
      roomSrc.buffer = roomBuf;
      roomSrc.loop = true;

      const subLp = this.ctx.createBiquadFilter();
      subLp.type = 'lowpass';
      subLp.frequency.value = 105;

      const subHp = this.ctx.createBiquadFilter();
      subHp.type = 'highpass';
      subHp.frequency.value = 32;

      const roomGain = this.ctx.createGain();
      roomGain.gain.value = 0.14;

      roomSrc.connect(subHp);
      subHp.connect(subLp);
      subLp.connect(roomGain);
      roomGain.connect(masterAmb);
      roomSrc.start(now);

      created.push(roomSrc, subHp, subLp, roomGain);

      this.ambientNodes = created;
      this.ambientActive = true;
    };

    const cached = this.buffers.get('ambience');
    if (cached) {
      launch(cached);
    } else {
      void this.loadClip('ambience').then(launch);
    }
  }

  public stopAmbient(): void {
    this.ambientPending = false;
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

      if (opts.fadeOut && opts.fadeOut > 0 && !opts.loop) {
        const fadeStart = Math.max(now + 0.02, now + realDur - opts.fadeOut);
        g.gain.setValueAtTime(targetGain, fadeStart);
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
   * Plays any gameplay sound using real recorded/optimized MP3 buffers.
   * `pan` accepts -1 (left) to +1 (right); for `threat_pass`, sign sets sweep direction.
   */
  public play(id: SoundId, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    switch (id) {
      case 'click_metal':
        this.playBuffer('switch_click', {
          gain: 0.44,
          rate: 1.18,
          pan,
          duration: 0.24,
          fadeOut: 0.06,
        });
        break;

      case 'flashlight_toggle':
        this.playBuffer('switch_click', {
          gain: 0.56,
          rate: 1.34,
          pan,
          duration: 0.22,
          fadeOut: 0.05,
        });
        break;

      case 'switch_heavy':
        this.playBuffer('switch_click', {
          gain: 0.78,
          rate: 0.9,
          pan,
        });
        break;

      case 'fuse_insert':
        this.playBuffer('switch_click', {
          gain: 0.62,
          rate: 1.24,
          pan,
          duration: 0.28,
          fadeOut: 0.06,
        });
        break;

      case 'paper_pickup': {
        const jitter = 0.96 + Math.random() * 0.08;
        this.playBuffer('paper', {
          gain: 0.68,
          rate: jitter,
          pan,
        });
        break;
      }

      case 'spark_short':
        this.playBuffer('spark_short', {
          gain: 0.66,
          rate: 1.0,
          pan,
        });
        break;

      case 'spark_long':
      case 'fuse_blow':
        this.playBuffer('spark_long', {
          gain: 0.82,
          rate: id === 'fuse_blow' ? 0.94 : 1.0,
          pan,
        });
        break;

      case 'weight_clink':
        this.playBuffer('metal_lock', {
          gain: 0.54,
          rate: 1.24,
          pan,
          duration: 0.42,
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
        // Metal unbolting followed immediately by massive steel door moving open
        this.playBuffer('metal_lock', { gain: 0.72, rate: 0.96, pan });
        this.playBuffer('door_move', {
          gain: 0.84,
          rate: 0.9,
          delay: 0.24,
          pan,
        });
        break;

      case 'door_transition':
        // Softened steel door shift + 2 natural footsteps (NO synthetic bloops or white noise)
        this.playBuffer('door_move', {
          gain: 0.36,
          rate: 1.08,
          lowpassHz: 920,
          duration: 0.85,
          fadeOut: 0.24,
          pan,
        });
        this.playBuffer('steps_pair', {
          gain: 0.46,
          rate: 1.04,
          lowpassHz: 1650,
          delay: 0.14,
          pan,
        });
        break;

      case 'step_walk':
        this.playBuffer('steps_pair', {
          gain: 0.42,
          rate: 1.05,
          duration: 0.55,
          fadeOut: 0.14,
          pan,
        });
        break;

      case 'intro_steps':
        // Urgent sprinting footsteps for Intro Beat 2 corridor chase
        this.playBuffer('heavy_steps', {
          gain: 0.68,
          rate: 1.24,
          fadeIn: 0.08,
          fadeOut: 0.35,
          trackAsThreat: true,
        });
        break;

      case 'intro_breath':
        // Distant/agitated gas-mask breathing during Intro Beat 1 & Beat 2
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
        // Real crisp electrical short + distant mechanical shutoff (Soft Mode intro)
        this.playBuffer('spark_long', { gain: 0.74, rate: 0.92, pan });
        break;

      case 'blastdoor_slam':
        // Full heavy blast door slamming shut at Intro Beat 3 climax
        this.stopThreatCues();
        this.playBuffer('door_move', {
          gain: 0.92,
          rate: 0.96,
          pan,
        });
        break;

      case 'lockdown_seal':
        // Heavy definitive seal on 00:00 timeout
        this.stopThreatCues();
        this.stopAmbient();
        this.playBuffer('door_move', { gain: 0.9, rate: 0.82, pan });
        this.playBuffer('metal_lock', { gain: 0.78, rate: 0.78, delay: 0.35, pan });
        break;

      case 'breathing_binaural':
        // Subtle eerie gas-mask breath behind dirty windows (`room2_genbay`, `room4_office`)
        this.playBuffer('gas_mask_breath', {
          gain: 0.34,
          rate: 0.96,
          lowpassHz: 1850,
          duration: 3.6,
          fadeIn: 0.35,
          fadeOut: 0.75,
          pan,
          trackAsThreat: true,
        });
        break;

      case 'footsteps_stalk':
      case 'threat_approach':
        // Slow monstrous approaching footsteps (playbackRate 0.82 + lowpass) + gas-mask breathing
        this.playBuffer('heavy_steps', {
          gain: 0.78,
          rate: 0.82,
          lowpassHz: 760,
          pan: -0.58,
          panEnd: 0.12,
          panDuration: 3.6,
          duration: 3.9,
          fadeIn: 0.15,
          fadeOut: 0.35,
          trackAsThreat: true,
        });
        this.playBuffer('gas_mask_breath', {
          gain: 0.52,
          rate: 0.94,
          lowpassHz: 2100,
          delay: 0.25,
          duration: 3.7,
          fadeIn: 0.2,
          fadeOut: 0.4,
          pan: -0.35,
          panEnd: 0.2,
          panDuration: 3.4,
          trackAsThreat: true,
        });
        break;

      case 'threat_pass': {
        // Stereo passing shadow sweep left->right (or right->left when pan < 0) + synced slow heavy footsteps
        this.stopThreatCues();
        const startPan = pan < 0 ? 0.92 : -0.92;
        const endPan = -startPan;

        this.playBuffer('pass_by', {
          gain: 0.86,
          rate: 0.94,
          pan: startPan,
          panEnd: endPan,
          panDuration: 2.75,
          fadeIn: 0.1,
          fadeOut: 0.35,
          trackAsThreat: true,
        });
        this.playBuffer('heavy_steps', {
          gain: 0.54,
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
        // Deep low-end roar capped safely through master DynamicsCompressorNode limiter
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
