/**
 * Gerenciador central de áudio do Five Nights at Odirlei's 2.
 *
 * - Respeita estritamente a política de Autoplay dos navegadores modernos,
 *   desbloqueando o AudioContext na primeira interação do usuário (clique, toque ou teclado).
 * - Verifica automaticamente se os arquivos reais existem em `public/assets/audio/`:
 *   - `/assets/audio/menu-theme.mp3`
 *   - `/assets/audio/static.mp3`
 *   - `/assets/audio/hover-blip.mp3`
 *   - `/assets/audio/blip.mp3`
 * - Enquanto os arquivos `.mp3` não estiverem na pasta, sintetiza áudio procedural
 *   via Web Audio API (chiado sutil de estática VHS/CRT, tema sombrio do menu,
 *   bip retrô de seleção e o clássico blip/estática de troca de canal da tela 12 AM).
 */

const AUDIO_PATHS = {
  menuTheme: '/assets/audio/menu-theme.mp3',
  staticLoop: '/assets/audio/static.mp3',
  hoverBlip: '/assets/audio/hover-blip.mp3',
  blip: '/assets/audio/blip.mp3',
} as const;

type AudioAssetKey = keyof typeof AUDIO_PATHS;
type UnlockListener = (unlocked: boolean) => void;

const MENU_THEME_DEFAULT_VOL = 0.45;
const STATIC_LOOP_DEFAULT_VOL = 0.22;
const PROCEDURAL_STATIC_GAIN = 0.036;
const PROCEDURAL_DRONE_GAIN = 0.034;

class AudioManager {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private menuThemeDesired = false;
  private titleStaticDesired = false;
  private assetsProbed = false;

  private availableFiles: Record<AudioAssetKey, boolean> = {
    menuTheme: false,
    staticLoop: false,
    hoverBlip: false,
    blip: false,
  };

  private themeAudioEl: HTMLAudioElement | null = null;
  private staticAudioEl: HTMLAudioElement | null = null;
  private hoverBlipBuffer: AudioBuffer | null = null;
  private blipTransitionBuffer: AudioBuffer | null = null;

  // Controle de fades em andamento para cancelamento limpo
  private themeFadeRafId: number | null = null;
  private themeFadeStopTimer: number | null = null;
  private staticFadeRafId: number | null = null;
  private staticFadeStopTimer: number | null = null;

  // Nós procedurais Web Audio API (fallback automático)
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

  private listeners = new Set<UnlockListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      this.setupGlobalAutoplayUnlock();
      void this.probeRealAudioFiles();
    }
  }

  /**
   * Registra ouvintes globais passivos para liberar o áudio na primeira interação.
   */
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
      } else if (this.unlocked) {
        void this.ctx.resume().catch(() => undefined);
        this.syncDesiredLoops();
      }
    });
  }

  /**
   * Verifica se cada arquivo real em `public/assets/audio/` existe de fato
   * (ignorando respostas HTML de fallback SPA quando o arquivo ainda não foi colado).
   */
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
    if (!this.ctx) return;

    if (this.availableFiles.hoverBlip && !this.hoverBlipBuffer) {
      try {
        const res = await fetch(AUDIO_PATHS.hoverBlip);
        if (res.ok) {
          const buf = await res.arrayBuffer();
          this.hoverBlipBuffer = await this.ctx.decodeAudioData(buf);
        }
      } catch {
        this.availableFiles.hoverBlip = false;
      }
    }

    if (this.availableFiles.blip && !this.blipTransitionBuffer) {
      try {
        const res = await fetch(AUDIO_PATHS.blip);
        if (res.ok) {
          const buf = await res.arrayBuffer();
          this.blipTransitionBuffer = await this.ctx.decodeAudioData(buf);
        }
      } catch {
        this.availableFiles.blip = false;
      }
    }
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

  /**
   * Desbloqueia o contexto de áudio dentro de um gesto do usuário.
   */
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

  /**
   * Gera um buffer reutilizável de ruído analógico VHS/CRT com sutis crepitações.
   */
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

  // =========================================================================
  // Controle Independente: Música do Menu & Estática da Tela Inicial
  // =========================================================================

  /**
   * Inicia ambos os loops da Tela Inicial (música tema + estática de fundo).
   */
  public startTitleAmbience(): void {
    this.startMenuTheme();
    this.startTitleStatic();
  }

  /**
   * Interrompe imediatamente música tema e estática (ex.: ao clicar em Continue).
   */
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

  /**
   * Faz fade-out suave e sincronizado da música do menu até silêncio absoluto
   * (usado ao final da cena do Jornal antes do Blip da tela 12 AM).
   */
  public fadeOutMenuTheme(durationMs = 2000): void {
    this.cancelThemeFadeTimers();
    this.menuThemeDesired = false;

    const safeDurationMs = Math.max(80, durationMs);

    // 1. Fade-out de arquivo MP3 real caso ativo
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

    // 2. Fade-out do tema procedural Web Audio API caso ativo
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

  /**
   * Faz fade-out suave apenas do chiado de TV da Title Screen ao iniciar New Game,
   * mantendo a música tema (`menu-theme`) intacta rumo ao Jornal.
   */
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

  private syncDesiredLoops(): void {
    if (this.menuThemeDesired) {
      this.syncMenuThemePlayback();
    }
    if (this.titleStaticDesired) {
      this.syncTitleStaticPlayback();
    }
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
        // Ignora se já parado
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

    // Tensão grave sombria estilo FNAF 1 Title Screen + notas esparsas de caixa de música sombria
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55; // A1

    osc2.type = 'triangle';
    osc2.frequency.value = 82.1; // Quinta levemente desafinada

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

    // Notas melancólicas esparsas (Lá menor / FNAF dark music box) roteadas pelo mesmo masterGain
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

  /**
   * Modula brevemente o chiado de estática durante os espasmos ("twitch") do fundo.
   */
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

  /**
   * Reproduz o bip curto retrô ao mudar a opção selecionada no menu (`New Game` / `Continue`).
   */
  public playHoverBlip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void this.unlock().then((ok) => {
        if (ok) this.emitHoverBlip(ctx);
      });
      return;
    }

    this.emitHoverBlip(ctx);
  }

  private emitHoverBlip(ctx: AudioContext): void {
    const now = ctx.currentTime;

    if (this.hoverBlipBuffer) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = this.hoverBlipBuffer;
      gain.gain.value = 0.55;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      return;
    }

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
  }

  /**
   * Efeito sonoro clássico de Blip/Estática do FNAF 1 (`public/assets/audio/blip.mp3`
   * ou síntese procedural Web Audio API estilo `blip3.wav` ao revelar a tela `12 AM`).
   */
  public playBlipTransition(durationMs = 300): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const fire = () => {
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;

      if (this.blipTransitionBuffer) {
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = this.blipTransitionBuffer;
        gain.gain.value = 0.72;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        return;
      }

      const durationSec = Math.max(0.2, Math.min(0.45, durationMs / 1000));

      // 1. Snap eletrônico agudo estilo troca de canal/câmera do FNAF 1 (`blip3`)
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

      // 2. Rasgo curto e seco de estática de TV de tubo cortando abruptamente para o silêncio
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
    };

    if (ctx.state === 'suspended') {
      void this.unlock().then((ok) => {
        if (ok) fire();
      });
    } else {
      fire();
    }
  }

  /**
   * Dispara um pico intenso de estática analógica (mantido para cortes gerais/retorno).
   */
  public playStaticBurst(durationMs = 450): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const fire = () => {
      if (ctx.state !== 'running') return;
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
    };

    if (ctx.state === 'suspended') {
      void this.unlock().then((ok) => {
        if (ok) fire();
      });
    } else {
      fire();
    }
  }
}

export const audioManager = new AudioManager();
