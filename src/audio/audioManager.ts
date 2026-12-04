/**
 * Gerenciador central de áudio do Five Nights at Odirlei's 2 (Fases 1, 2 e 3).
 *
 * - Respeita a política de Autoplay dos navegadores modernos, desbloqueando
 *   na primeira interação do usuário.
 * - Detecta automaticamente arquivos reais em `public/assets/audio/`:
 *   - Fase 1: `menu-theme.mp3`, `static.mp3`, `hover-blip.mp3`
 *   - Fase 2: `blip.mp3`
 *   - Fase 3: `office-ambience.mp3`, `door-slam.mp3`, `light-buzz.mp3`,
 *             `cam-flip.mp3`, `power-down.mp3`, `honk.mp3`
 * - Enquanto qualquer arquivo `.mp3` ainda não existir na pasta, sintetiza
 *   efeitos procedurais imersivos via Web Audio API automaticamente.
 */

const AUDIO_PATHS = {
  menuTheme: '/assets/audio/menu-theme.mp3',
  staticLoop: '/assets/audio/static.mp3',
  hoverBlip: '/assets/audio/hover-blip.mp3',
  blip: '/assets/audio/blip.mp3',
  officeAmbience: '/assets/audio/office-ambience.mp3',
  doorSlam: '/assets/audio/door-slam.mp3',
  lightBuzz: '/assets/audio/light-buzz.mp3',
  camFlip: '/assets/audio/cam-flip.mp3',
  powerDown: '/assets/audio/power-down.mp3',
  honk: '/assets/audio/honk.mp3',
} as const;

type AudioAssetKey = keyof typeof AUDIO_PATHS;
type OneShotBufferKey = 'hoverBlip' | 'blip' | 'doorSlam' | 'camFlip' | 'powerDown' | 'honk';
type UnlockListener = (unlocked: boolean) => void;

const ONE_SHOT_KEYS: readonly OneShotBufferKey[] = [
  'hoverBlip',
  'blip',
  'doorSlam',
  'camFlip',
  'powerDown',
  'honk',
];

const MENU_THEME_DEFAULT_VOL = 0.45;
const STATIC_LOOP_DEFAULT_VOL = 0.22;
const OFFICE_AMBIENCE_DEFAULT_VOL = 0.34;
const LIGHT_BUZZ_DEFAULT_VOL = 0.28;

const PROCEDURAL_STATIC_GAIN = 0.036;
const PROCEDURAL_DRONE_GAIN = 0.034;
const PROCEDURAL_OFFICE_GAIN = 0.038;
const PROCEDURAL_LIGHT_BUZZ_GAIN = 0.042;

class AudioManager {
  private ctx: AudioContext | null = null;
  private unlocked = false;

  private menuThemeDesired = false;
  private titleStaticDesired = false;
  private officeAmbienceDesired = false;
  private lightBuzzDesired = false;
  private assetsProbed = false;

  private availableFiles: Record<AudioAssetKey, boolean> = {
    menuTheme: false,
    staticLoop: false,
    hoverBlip: false,
    blip: false,
    officeAmbience: false,
    doorSlam: false,
    lightBuzz: false,
    camFlip: false,
    powerDown: false,
    honk: false,
  };

  private themeAudioEl: HTMLAudioElement | null = null;
  private staticAudioEl: HTMLAudioElement | null = null;
  private officeAmbienceEl: HTMLAudioElement | null = null;
  private lightBuzzEl: HTMLAudioElement | null = null;

  private decodedBuffers: Partial<Record<OneShotBufferKey, AudioBuffer>> = {};

  // Controle de fades em andamento
  private themeFadeRafId: number | null = null;
  private themeFadeStopTimer: number | null = null;
  private staticFadeRafId: number | null = null;
  private staticFadeStopTimer: number | null = null;

  // Nós procedurais Web Audio API em loop
  private noiseBuffer: AudioBuffer | null = null;
  private proceduralStaticSource: AudioBufferSourceNode | null = null;
  private proceduralStaticGain: GainNode | null = null;

  private proceduralDroneNodes: {
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    chimeTimer: number | null;
    lfo: OscillatorNode;
    masterGain: GainNode;
  } | null = null;

  private proceduralOfficeNodes: {
    fanNoise: AudioBufferSourceNode;
    humOsc: OscillatorNode;
    fanLfo: OscillatorNode;
    masterGain: GainNode;
  } | null = null;

  private proceduralLightBuzzNodes: {
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    hiss: AudioBufferSourceNode;
    masterGain: GainNode;
  } | null = null;

  private listeners = new Set<UnlockListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      this.setupGlobalAutoplayUnlock();
      void this.probeRealAudioFiles();
    }
  }

  private setupGlobalAutoplayUnlock(): void {
    const unlockEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'click',
    ];

    const handleInteraction = () => {
      void this.unlock();
      if (this.unlocked) {
        for (const evt of unlockEvents) {
          window.removeEventListener(evt, handleInteraction, true);
        }
      }
    };

    for (const evt of unlockEvents) {
      window.addEventListener(evt, handleInteraction, {
        capture: true,
        passive: true,
      });
    }

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') {
        void this.ctx.suspend().catch(() => undefined);
        this.themeAudioEl?.pause();
        this.staticAudioEl?.pause();
        this.officeAmbienceEl?.pause();
        this.lightBuzzEl?.pause();
      } else if (this.unlocked) {
        void this.ctx.resume().catch(() => undefined);
        this.syncDesiredLoops();
      }
    });
  }

  private async probeRealAudioFiles(): Promise<void> {
    if (this.assetsProbed) return;
    this.assetsProbed = true;

    const entries = Object.entries(AUDIO_PATHS) as Array<[AudioAssetKey, string]>;

    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const response = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
          if (!response.ok) return;

          const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
          const isRealAudio =
            contentType.startsWith('audio/') ||
            contentType.includes('octet-stream') ||
            contentType.includes('mpeg');

          if (!isRealAudio) return;

          this.availableFiles[key] = true;

          if (key === 'menuTheme') {
            const el = new Audio(url);
            el.loop = true;
            el.volume = MENU_THEME_DEFAULT_VOL;
            el.preload = 'auto';
            this.themeAudioEl = el;
          } else if (key === 'staticLoop') {
            const el = new Audio(url);
            el.loop = true;
            el.volume = STATIC_LOOP_DEFAULT_VOL;
            el.preload = 'auto';
            this.staticAudioEl = el;
          } else if (key === 'officeAmbience') {
            const el = new Audio(url);
            el.loop = true;
            el.volume = OFFICE_AMBIENCE_DEFAULT_VOL;
            el.preload = 'auto';
            this.officeAmbienceEl = el;
          } else if (key === 'lightBuzz') {
            const el = new Audio(url);
            el.loop = true;
            el.volume = LIGHT_BUZZ_DEFAULT_VOL;
            el.preload = 'auto';
            this.lightBuzzEl = el;
          }
        } catch {
          this.availableFiles[key] = false;
        }
      })
    );

    if (this.unlocked) {
      void this.preloadDecodedBuffers();
      this.syncDesiredLoops();
    }
  }

  private async preloadDecodedBuffers(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;

    await Promise.all(
      ONE_SHOT_KEYS.map(async (key) => {
        if (!this.availableFiles[key] || this.decodedBuffers[key]) return;
        try {
          const res = await fetch(AUDIO_PATHS[key]);
          if (res.ok) {
            const buf = await res.arrayBuffer();
            this.decodedBuffers[key] = await ctx.decodeAudioData(buf);
          }
        } catch {
          this.availableFiles[key] = false;
        }
      })
    );
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  public async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        if (!this.unlocked) {
          this.unlocked = true;
          this.notifyListeners();
          void this.preloadDecodedBuffers();
        }
        this.syncDesiredLoops();
      }
      return this.unlocked;
    } catch {
      return false;
    }
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public subscribe(listener: UnlockListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener(this.unlocked);
    }
  }

  private getOrCreateNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;

    const durationSeconds = 3.0;
    const length = Math.floor(ctx.sampleRate * durationSeconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const crackle = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 0.65 : 0;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18 + crackle) * 0.9));
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  private playDecodedBufferIfReady(
    ctx: AudioContext,
    key: OneShotBufferKey,
    volume: number
  ): boolean {
    const buffer = this.decodedBuffers[key];
    if (!buffer) return false;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
    return true;
  }

  private runWhenReady(fn: (ctx: AudioContext) => void): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void this.unlock().then((ok) => {
        if (ok && ctx.state === 'running') fn(ctx);
      });
    } else if (ctx.state === 'running') {
      fn(ctx);
    }
  }

  // =========================================================================
  // Fases 1 e 2 — Música do Menu & Estática da Tela Inicial
  // =========================================================================

  public startTitleAmbience(): void {
    this.startMenuTheme();
    this.startTitleStatic();
  }

  public stopTitleAmbience(): void {
    this.stopMenuTheme();
    this.stopTitleStatic();
  }

  public startMenuTheme(): void {
    this.cancelThemeFadeTimers();
    this.menuThemeDesired = true;
    if (this.unlocked) {
      this.syncMenuThemePlayback();
    }
  }

  public stopMenuTheme(): void {
    this.cancelThemeFadeTimers();
    this.menuThemeDesired = false;

    if (this.themeAudioEl) {
      this.themeAudioEl.pause();
      this.themeAudioEl.currentTime = 0;
      this.themeAudioEl.volume = MENU_THEME_DEFAULT_VOL;
    }

    this.stopProceduralDrone();
  }

  public fadeOutMenuTheme(durationMs = 2000): void {
    this.cancelThemeFadeTimers();
    this.menuThemeDesired = false;

    const safeDurationMs = Math.max(80, durationMs);

    if (this.themeAudioEl && !this.themeAudioEl.paused) {
      const el = this.themeAudioEl;
      const startVol = el.volume;
      const startTime = performance.now();

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / safeDurationMs);
        el.volume = Math.max(0, startVol * (1 - progress));
        if (progress < 1) {
          this.themeFadeRafId = window.requestAnimationFrame(step);
        } else {
          this.themeFadeRafId = null;
          el.pause();
          el.currentTime = 0;
          el.volume = MENU_THEME_DEFAULT_VOL;
        }
      };

      this.themeFadeRafId = window.requestAnimationFrame(step);
    }

    if (this.proceduralDroneNodes && this.ctx && this.ctx.state === 'running') {
      const { masterGain, chimeTimer } = this.proceduralDroneNodes;
      if (chimeTimer !== null) {
        window.clearInterval(chimeTimer);
        this.proceduralDroneNodes.chimeTimer = null;
      }

      const now = this.ctx.currentTime;
      const currentVal = Math.max(0.0001, masterGain.gain.value);
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(currentVal, now);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + safeDurationMs / 1000);

      this.themeFadeStopTimer = window.setTimeout(() => {
        this.themeFadeStopTimer = null;
        this.stopProceduralDrone();
      }, safeDurationMs + 30);
    } else {
      this.stopProceduralDrone();
    }
  }

  public startTitleStatic(): void {
    this.cancelStaticFadeTimers();
    this.titleStaticDesired = true;
    if (this.unlocked) {
      this.syncTitleStaticPlayback();
    }
  }

  public stopTitleStatic(): void {
    this.cancelStaticFadeTimers();
    this.titleStaticDesired = false;

    if (this.staticAudioEl) {
      this.staticAudioEl.pause();
      this.staticAudioEl.currentTime = 0;
      this.staticAudioEl.volume = STATIC_LOOP_DEFAULT_VOL;
    }

    this.stopProceduralStatic();
  }

  public fadeOutTitleStatic(durationMs = 1200): void {
    this.cancelStaticFadeTimers();
    this.titleStaticDesired = false;

    const safeDurationMs = Math.max(80, durationMs);

    if (this.staticAudioEl && !this.staticAudioEl.paused) {
      const el = this.staticAudioEl;
      const startVol = el.volume;
      const startTime = performance.now();

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / safeDurationMs);
        el.volume = Math.max(0, startVol * (1 - progress));
        if (progress < 1) {
          this.staticFadeRafId = window.requestAnimationFrame(step);
        } else {
          this.staticFadeRafId = null;
          el.pause();
          el.currentTime = 0;
          el.volume = STATIC_LOOP_DEFAULT_VOL;
        }
      };

      this.staticFadeRafId = window.requestAnimationFrame(step);
    }

    if (this.proceduralStaticGain && this.ctx && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      const currentVal = Math.max(0.0001, this.proceduralStaticGain.gain.value);
      this.proceduralStaticGain.gain.cancelScheduledValues(now);
      this.proceduralStaticGain.gain.setValueAtTime(currentVal, now);
      this.proceduralStaticGain.gain.linearRampToValueAtTime(
        0.0001,
        now + safeDurationMs / 1000
      );

      this.staticFadeStopTimer = window.setTimeout(() => {
        this.staticFadeStopTimer = null;
        this.stopProceduralStatic();
      }, safeDurationMs + 30);
    } else {
      this.stopProceduralStatic();
    }
  }

  private cancelThemeFadeTimers(): void {
    if (this.themeFadeRafId !== null) {
      window.cancelAnimationFrame(this.themeFadeRafId);
      this.themeFadeRafId = null;
    }
    if (this.themeFadeStopTimer !== null) {
      window.clearTimeout(this.themeFadeStopTimer);
      this.themeFadeStopTimer = null;
    }
  }

  private cancelStaticFadeTimers(): void {
    if (this.staticFadeRafId !== null) {
      window.cancelAnimationFrame(this.staticFadeRafId);
      this.staticFadeRafId = null;
    }
    if (this.staticFadeStopTimer !== null) {
      window.clearTimeout(this.staticFadeStopTimer);
      this.staticFadeStopTimer = null;
    }
  }

  // =========================================================================
  // Fase 3 — Áudio do Escritório de Segurança (Loops & Efeitos Interativos)
  // =========================================================================

  /**
   * Inicia o zumbido constante de ar/ventilador do escritório (`office-ambience.mp3` ou procedural).
   */
  public startOfficeAmbience(): void {
    this.officeAmbienceDesired = true;
    if (this.unlocked) {
      this.syncOfficeAmbiencePlayback();
    }
  }

  public stopOfficeAmbience(): void {
    this.officeAmbienceDesired = false;
    if (this.officeAmbienceEl) {
      this.officeAmbienceEl.pause();
      this.officeAmbienceEl.currentTime = 0;
    }
    this.stopProceduralOfficeAmbience();
  }

  /**
   * Inicia o zumbido elétrico em loop enquanto uma luz do corredor estiver acesa (`light-buzz.mp3` ou procedural).
   */
  public startLightBuzz(): void {
    this.lightBuzzDesired = true;
    if (this.unlocked) {
      this.syncLightBuzzPlayback();
    }
  }

  public stopLightBuzz(): void {
    this.lightBuzzDesired = false;
    if (this.lightBuzzEl) {
      this.lightBuzzEl.pause();
      this.lightBuzzEl.currentTime = 0;
    }
    this.stopProceduralLightBuzz();
  }

  /**
   * Modula sutilmente o ganho do zumbido da lâmpada em sincronia com a falha fluorescente visual.
   */
  public setLightBuzzFlicker(multiplier: number): void {
    const clamped = Math.max(0.05, Math.min(1.25, multiplier));
    if (this.availableFiles.lightBuzz && this.lightBuzzEl && !this.lightBuzzEl.paused) {
      this.lightBuzzEl.volume = Math.min(1, LIGHT_BUZZ_DEFAULT_VOL * clamped);
      return;
    }
    if (this.proceduralLightBuzzNodes && this.ctx && this.ctx.state === 'running') {
      this.proceduralLightBuzzNodes.masterGain.gain.setValueAtTime(
        PROCEDURAL_LIGHT_BUZZ_GAIN * clamped,
        this.ctx.currentTime
      );
    }
  }

  /**
   * Interrompe rigorosamente todos os sons contínuos do escritório (usado em 6 AM, 0% energia ou desmontagem).
   */
  public stopAllOfficeAudio(): void {
    this.stopOfficeAmbience();
    this.stopLightBuzz();
  }

  /**
   * Som pesado de porta metálica batendo (`door-slam.mp3` ou síntese procedural de impacto industrial).
   */
  public playDoorSlam(closing = true): void {
    this.runWhenReady((ctx) => {
      if (this.playDecodedBufferIfReady(ctx, 'doorSlam', 0.8)) return;

      const now = ctx.currentTime;

      // 1. Impacto grave metálico pesado
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'triangle';
      thudOsc.frequency.setValueAtTime(closing ? 132 : 108, now);
      thudOsc.frequency.exponentialRampToValueAtTime(closing ? 31 : 44, now + 0.24);

      thudGain.gain.setValueAtTime(0.01, now);
      thudGain.gain.linearRampToValueAtTime(0.38, now + 0.012);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      thudOsc.connect(thudGain);
      thudGain.connect(ctx.destination);
      thudOsc.start(now);
      thudOsc.stop(now + 0.35);

      // 2. Atrito/ressonância de chapa de aço correndo no trilho
      const clangSrc = ctx.createBufferSource();
      clangSrc.buffer = this.getOrCreateNoiseBuffer(ctx);

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(closing ? 540 : 680, now);
      bandpass.frequency.exponentialRampToValueAtTime(260, now + 0.26);
      bandpass.Q.setValueAtTime(2.6, now);

      const clangGain = ctx.createGain();
      clangGain.gain.setValueAtTime(0.01, now);
      clangGain.gain.linearRampToValueAtTime(0.24, now + 0.018);
      clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      clangSrc.connect(bandpass);
      bandpass.connect(clangGain);
      clangGain.connect(ctx.destination);
      clangSrc.start(now);
      clangSrc.stop(now + 0.3);
    });
  }

  /**
   * Som curto de levantar/abaixar o monitor de câmeras (`cam-flip.mp3` ou procedural).
   */
  public playCamFlip(opening: boolean): void {
    this.runWhenReady((ctx) => {
      if (this.playDecodedBufferIfReady(ctx, 'camFlip', 0.65)) return;

      const now = ctx.currentTime;

      const servoOsc = ctx.createOscillator();
      const servoGain = ctx.createGain();
      servoOsc.type = 'sawtooth';
      servoOsc.frequency.setValueAtTime(opening ? 290 : 760, now);
      servoOsc.frequency.exponentialRampToValueAtTime(opening ? 820 : 270, now + 0.13);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1750, now);

      servoGain.gain.setValueAtTime(0.001, now);
      servoGain.gain.linearRampToValueAtTime(0.065, now + 0.015);
      servoGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      servoOsc.connect(lp);
      lp.connect(servoGain);
      servoGain.connect(ctx.destination);
      servoOsc.start(now);
      servoOsc.stop(now + 0.15);

      const burst = ctx.createBufferSource();
      burst.buffer = this.getOrCreateNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100, now);
      bp.Q.setValueAtTime(0.9, now);

      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.005, now);
      bGain.gain.linearRampToValueAtTime(0.11, now + 0.01);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      burst.connect(bp);
      bp.connect(bGain);
      bGain.connect(ctx.destination);
      burst.start(now);
      burst.stop(now + 0.16);
    });
  }

  /**
   * Som de queda geral de energia (`power-down.mp3` ou queda de gerador procedural).
   */
  public playPowerDown(): void {
    this.runWhenReady((ctx) => {
      if (this.playDecodedBufferIfReady(ctx, 'powerDown', 0.85)) return;

      const now = ctx.currentTime;

      // Queda descendente longa de transformador/turbina (~2.4s)
      const genOsc1 = ctx.createOscillator();
      const genOsc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      genOsc1.type = 'sawtooth';
      genOsc1.frequency.setValueAtTime(235, now);
      genOsc1.frequency.exponentialRampToValueAtTime(26, now + 2.35);

      genOsc2.type = 'triangle';
      genOsc2.frequency.setValueAtTime(117.5, now);
      genOsc2.frequency.exponentialRampToValueAtTime(18, now + 2.35);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, now);
      filter.frequency.exponentialRampToValueAtTime(95, now + 2.3);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.04);
      gain.gain.setValueAtTime(0.18, now + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.45);

      genOsc1.connect(filter);
      genOsc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      genOsc1.start(now);
      genOsc2.start(now);
      genOsc1.stop(now + 2.5);
      genOsc2.stop(now + 2.5);
    });
  }

  /**
   * Easter Egg da pelúcia do Charmander (`honk.mp3` ou buzina/apito estilo pôster do Freddy no FNAF 1).
   */
  public playHonk(): void {
    this.runWhenReady((ctx) => {
      if (this.playDecodedBufferIfReady(ctx, 'honk', 0.75)) return;

      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const formant = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(575, now);
      osc1.frequency.linearRampToValueAtTime(635, now + 0.045);
      osc1.frequency.linearRampToValueAtTime(545, now + 0.15);

      osc2.type = 'square';
      osc2.frequency.setValueAtTime(725, now);
      osc2.frequency.linearRampToValueAtTime(795, now + 0.045);
      osc2.frequency.linearRampToValueAtTime(690, now + 0.15);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(1380, now);
      formant.Q.setValueAtTime(2.4, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.012);
      gain.gain.setValueAtTime(0.19, now + 0.095);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.165);

      osc1.connect(formant);
      osc2.connect(formant);
      formant.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.175);
      osc2.stop(now + 0.175);
    });
  }

  // =========================================================================
  // Sincronização Interna de Loops e Síntese Procedural Contínua
  // =========================================================================

  private syncDesiredLoops(): void {
    if (this.menuThemeDesired) this.syncMenuThemePlayback();
    if (this.titleStaticDesired) this.syncTitleStaticPlayback();
    if (this.officeAmbienceDesired) this.syncOfficeAmbiencePlayback();
    if (this.lightBuzzDesired) this.syncLightBuzzPlayback();
  }

  private syncMenuThemePlayback(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.unlocked || !this.menuThemeDesired) return;

    if (this.availableFiles.menuTheme && this.themeAudioEl) {
      this.stopProceduralDrone();
      this.themeAudioEl.volume = MENU_THEME_DEFAULT_VOL;
      if (this.themeAudioEl.paused) {
        void this.themeAudioEl.play().catch(() => undefined);
      }
    } else if (!this.proceduralDroneNodes) {
      this.startProceduralDrone(ctx);
    } else {
      const now = ctx.currentTime;
      this.proceduralDroneNodes.masterGain.gain.cancelScheduledValues(now);
      this.proceduralDroneNodes.masterGain.gain.setTargetAtTime(
        PROCEDURAL_DRONE_GAIN,
        now,
        0.15
      );
    }
  }

  private syncTitleStaticPlayback(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.unlocked || !this.titleStaticDesired) return;

    if (this.availableFiles.staticLoop && this.staticAudioEl) {
      this.stopProceduralStatic();
      this.staticAudioEl.volume = STATIC_LOOP_DEFAULT_VOL;
      if (this.staticAudioEl.paused) {
        void this.staticAudioEl.play().catch(() => undefined);
      }
    } else if (!this.proceduralStaticSource) {
      this.startProceduralStatic(ctx);
    } else if (this.proceduralStaticGain) {
      const now = ctx.currentTime;
      this.proceduralStaticGain.gain.cancelScheduledValues(now);
      this.proceduralStaticGain.gain.setTargetAtTime(PROCEDURAL_STATIC_GAIN, now, 0.1);
    }
  }

  private syncOfficeAmbiencePlayback(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.unlocked || !this.officeAmbienceDesired) return;

    if (this.availableFiles.officeAmbience && this.officeAmbienceEl) {
      this.stopProceduralOfficeAmbience();
      this.officeAmbienceEl.volume = OFFICE_AMBIENCE_DEFAULT_VOL;
      if (this.officeAmbienceEl.paused) {
        void this.officeAmbienceEl.play().catch(() => undefined);
      }
    } else if (!this.proceduralOfficeNodes) {
      this.startProceduralOfficeAmbience(ctx);
    }
  }

  private syncLightBuzzPlayback(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.unlocked || !this.lightBuzzDesired) return;

    if (this.availableFiles.lightBuzz && this.lightBuzzEl) {
      this.stopProceduralLightBuzz();
      this.lightBuzzEl.volume = LIGHT_BUZZ_DEFAULT_VOL;
      if (this.lightBuzzEl.paused) {
        void this.lightBuzzEl.play().catch(() => undefined);
      }
    } else if (!this.proceduralLightBuzzNodes) {
      this.startProceduralLightBuzz(ctx);
    }
  }

  private startProceduralOfficeAmbience(ctx: AudioContext): void {
    this.stopProceduralOfficeAmbience();

    // Ventilador + zumbido sutil de tubulação elétrica do escritório (estilo FNAF 1)
    const fanNoise = ctx.createBufferSource();
    fanNoise.buffer = this.getOrCreateNoiseBuffer(ctx);
    fanNoise.loop = true;

    const fanFilter = ctx.createBiquadFilter();
    fanFilter.type = 'bandpass';
    fanFilter.frequency.value = 330;
    fanFilter.Q.value = 1.1;

    const fanLfo = ctx.createOscillator();
    const fanLfoGain = ctx.createGain();
    fanLfo.type = 'sine';
    fanLfo.frequency.value = 11.5; // Rotação sutil das pás do ventilador
    fanLfoGain.gain.value = 42;
    fanLfo.connect(fanLfoGain);
    fanLfoGain.connect(fanFilter.frequency);

    const humOsc = ctx.createOscillator();
    const humGain = ctx.createGain();
    humOsc.type = 'sine';
    humOsc.frequency.value = 60;
    humGain.gain.value = 0.25;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0005, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(PROCEDURAL_OFFICE_GAIN, ctx.currentTime + 0.5);

    fanNoise.connect(fanFilter);
    fanFilter.connect(masterGain);
    humOsc.connect(humGain);
    humGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    fanNoise.start();
    humOsc.start();
    fanLfo.start();

    this.proceduralOfficeNodes = { fanNoise, humOsc, fanLfo, masterGain };
  }

  private stopProceduralOfficeAmbience(): void {
    if (!this.proceduralOfficeNodes) return;
    const { fanNoise, humOsc, fanLfo, masterGain } = this.proceduralOfficeNodes;
    for (const node of [fanNoise, humOsc, fanLfo]) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignora
      }
    }
    try {
      masterGain.disconnect();
    } catch {
      // Ignora
    }
    this.proceduralOfficeNodes = null;
  }

  private startProceduralLightBuzz(ctx: AudioContext): void {
    this.stopProceduralLightBuzz();

    // Zumbido elétrico 120Hz/240Hz típico de reator de lâmpada fluorescente falhando
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.getOrCreateNoiseBuffer(ctx);
    hiss.loop = true;

    osc1.type = 'sawtooth';
    osc1.frequency.value = 120;

    osc2.type = 'square';
    osc2.frequency.value = 240;

    const oscFilter = ctx.createBiquadFilter();
    oscFilter.type = 'bandpass';
    oscFilter.frequency.value = 780;
    oscFilter.Q.value = 1.8;

    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 2800;
    hissFilter.Q.value = 1.4;

    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.25;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(PROCEDURAL_LIGHT_BUZZ_GAIN, ctx.currentTime);

    osc1.connect(oscFilter);
    osc2.connect(oscFilter);
    oscFilter.connect(masterGain);

    hiss.connect(hissFilter);
    hissFilter.connect(hissGain);
    hissGain.connect(masterGain);

    masterGain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    hiss.start();

    this.proceduralLightBuzzNodes = { osc1, osc2, hiss, masterGain };
  }

  private stopProceduralLightBuzz(): void {
    if (!this.proceduralLightBuzzNodes) return;
    const { osc1, osc2, hiss, masterGain } = this.proceduralLightBuzzNodes;
    for (const node of [osc1, osc2, hiss]) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignora
      }
    }
    try {
      masterGain.disconnect();
    } catch {
      // Ignora
    }
    this.proceduralLightBuzzNodes = null;
  }

  private startProceduralStatic(ctx: AudioContext): void {
    this.stopProceduralStatic();

    const source = ctx.createBufferSource();
    source.buffer = this.getOrCreateNoiseBuffer(ctx);
    source.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1650;
    bandpass.Q.value = 0.7;

    const highshelf = ctx.createBiquadFilter();
    highshelf.type = 'highshelf';
    highshelf.frequency.value = 3600;
    highshelf.gain.value = -6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(PROCEDURAL_STATIC_GAIN, ctx.currentTime + 0.35);

    source.connect(bandpass);
    bandpass.connect(highshelf);
    highshelf.connect(gain);
    gain.connect(ctx.destination);

    source.start();
    this.proceduralStaticSource = source;
    this.proceduralStaticGain = gain;
  }

  private stopProceduralStatic(): void {
    if (this.proceduralStaticSource) {
      try {
        this.proceduralStaticSource.stop();
        this.proceduralStaticSource.disconnect();
      } catch {
        // Ignora
      }
      this.proceduralStaticSource = null;
    }
    if (this.proceduralStaticGain) {
      try {
        this.proceduralStaticGain.disconnect();
      } catch {
        // Ignora
      }
      this.proceduralStaticGain = null;
    }
  }

  private startProceduralDrone(ctx: AudioContext): void {
    this.stopProceduralDrone();

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const masterGain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.value = 55;

    osc2.type = 'triangle';
    osc2.frequency.value = 82.1;

    filter.type = 'lowpass';
    filter.frequency.value = 185;
    filter.Q.value = 2.1;

    lfo.type = 'sine';
    lfo.frequency.value = 0.17;
    lfoGain.gain.value = 35;

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(PROCEDURAL_DRONE_GAIN, ctx.currentTime + 0.9);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    lfo.start();

    const notesHz = [220, 261.63, 246.94, 196.0, 220, 293.66, 261.63, 207.65];
    let noteIndex = 0;

    const playMusicBoxNote = () => {
      if (!this.proceduralDroneNodes || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const freq = notesHz[noteIndex % notesHz.length];
      noteIndex += 1;

      const chimeOsc = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chimeOsc.type = 'sine';
      chimeOsc.frequency.setValueAtTime(freq * 2, now);

      chimeGain.gain.setValueAtTime(0.0001, now);
      chimeGain.gain.linearRampToValueAtTime(0.32, now + 0.02);
      chimeGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.55);

      chimeOsc.connect(chimeGain);
      chimeGain.connect(masterGain);

      chimeOsc.start(now);
      chimeOsc.stop(now + 1.6);
    };

    const chimeTimer = window.setInterval(playMusicBoxNote, 1850);
    window.setTimeout(playMusicBoxNote, 250);

    this.proceduralDroneNodes = { osc1, osc2, chimeTimer, lfo, masterGain };
  }

  private stopProceduralDrone(): void {
    if (!this.proceduralDroneNodes) return;
    const { osc1, osc2, chimeTimer, lfo, masterGain } = this.proceduralDroneNodes;
    if (chimeTimer !== null) {
      window.clearInterval(chimeTimer);
    }
    for (const node of [osc1, osc2, lfo]) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignora
      }
    }
    try {
      masterGain.disconnect();
    } catch {
      // Ignora
    }
    this.proceduralDroneNodes = null;
  }

  public triggerGlitchCrackle(intensity = 0.5): void {
    if (
      !this.unlocked ||
      !this.titleStaticDesired ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (this.proceduralStaticGain) {
      const peak = PROCEDURAL_STATIC_GAIN + Math.min(0.08, intensity * 0.065);
      this.proceduralStaticGain.gain.cancelScheduledValues(now);
      this.proceduralStaticGain.gain.setValueAtTime(peak, now);
      this.proceduralStaticGain.gain.exponentialRampToValueAtTime(
        PROCEDURAL_STATIC_GAIN,
        now + 0.09
      );
    }
  }

  public playHoverBlip(): void {
    this.runWhenReady((ctx) => {
      if (this.playDecodedBufferIfReady(ctx, 'hoverBlip', 0.55)) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(1240, now);
      osc.frequency.setValueAtTime(1620, now + 0.018);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.048);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.052);
    });
  }

  public playBlipTransition(durationMs = 300): void {
    this.runWhenReady((ctx) => {
      if (this.playDecodedBufferIfReady(ctx, 'blip', 0.72)) return;

      const now = ctx.currentTime;
      const durationSec = Math.max(0.2, Math.min(0.45, durationMs / 1000));

      const blipOsc = ctx.createOscillator();
      const blipFilter = ctx.createBiquadFilter();
      const blipGain = ctx.createGain();

      blipOsc.type = 'square';
      blipOsc.frequency.setValueAtTime(1480, now);
      blipOsc.frequency.setValueAtTime(990, now + 0.026);
      blipOsc.frequency.setValueAtTime(1360, now + 0.052);

      blipFilter.type = 'bandpass';
      blipFilter.frequency.setValueAtTime(1850, now);
      blipFilter.Q.setValueAtTime(1.4, now);

      blipGain.gain.setValueAtTime(0.001, now);
      blipGain.gain.linearRampToValueAtTime(0.16, now + 0.004);
      blipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      blipOsc.connect(blipFilter);
      blipFilter.connect(blipGain);
      blipGain.connect(ctx.destination);

      blipOsc.start(now);
      blipOsc.stop(now + 0.09);

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.getOrCreateNoiseBuffer(ctx);
      noiseSrc.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(2250, now);
      bandpass.Q.setValueAtTime(0.8, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.01, now);
      noiseGain.gain.linearRampToValueAtTime(0.22, now + 0.012);
      noiseGain.gain.setValueAtTime(0.18, now + durationSec * 0.78);
      noiseGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);

      noiseSrc.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(ctx.destination);

      noiseSrc.start(now);
      noiseSrc.stop(now + durationSec + 0.015);
    });
  }

  public playStaticBurst(durationMs = 450): void {
    this.runWhenReady((ctx) => {
      const now = ctx.currentTime;
      const durationSec = Math.max(0.15, durationMs / 1000);

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.getOrCreateNoiseBuffer(ctx);
      noiseSrc.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1950, now);
      bandpass.Q.setValueAtTime(0.55, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
      gain.gain.setValueAtTime(0.21, now + durationSec * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      noiseSrc.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);

      noiseSrc.start(now);
      noiseSrc.stop(now + durationSec + 0.02);
    });
  }

  /**
   * Interferência eletrônica de sinal de câmera (estilo FNAF 1 quando o inimigo se move na câmera).
   */
  public playCameraGarble(durationMs = 340): void {
    this.runWhenReady((ctx) => {
      const now = ctx.currentTime;
      const durationSec = Math.max(0.18, durationMs / 1000);

      // Modulação áspera de rádio/sinal analógico corrompido + estática
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const cGain = ctx.createGain();

      carrier.type = 'sawtooth';
      carrier.frequency.setValueAtTime(165, now);
      carrier.frequency.setValueAtTime(92, now + durationSec * 0.45);

      mod.type = 'square';
      mod.frequency.setValueAtTime(29, now);
      modGain.gain.setValueAtTime(120, now);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      cGain.gain.setValueAtTime(0.08, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      carrier.connect(cGain);
      cGain.connect(ctx.destination);

      carrier.start(now);
      mod.start(now);
      carrier.stop(now + durationSec + 0.01);
      mod.stop(now + durationSec + 0.01);

      this.playStaticBurst(durationMs);
    });
  }
}

export const audioManager = new AudioManager();
