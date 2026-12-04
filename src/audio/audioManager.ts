/**
 * Gerenciador central de áudio do Five Nights at Odirlei's 2.
 *
 * - Respeita estritamente a política de Autoplay dos navegadores modernos,
 *   desbloqueando o AudioContext na primeira interação do usuário (clique, toque ou teclado).
 * - Verifica automaticamente se os arquivos reais existem em `public/assets/audio/`:
 *   - `/assets/audio/menu-theme.mp3`
 *   - `/assets/audio/static.mp3`
 *   - `/assets/audio/hover-blip.mp3`
 * - Enquanto os arquivos `.mp3` não estiverem na pasta, sintetiza áudio procedural
 *   via Web Audio API (chiado sutil de estática VHS/CRT, drone sombrio de menu,
 *   bip retrô estilo Clickteam/FNAF 1 e pico de estática nas transições).
 */

const AUDIO_PATHS = {
  menuTheme: '/assets/audio/menu-theme.mp3',
  staticLoop: '/assets/audio/static.mp3',
  hoverBlip: '/assets/audio/hover-blip.mp3',
} as const;

type AudioAssetKey = keyof typeof AUDIO_PATHS;

type UnlockListener = (unlocked: boolean) => void;

class AudioManager {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private titleAmbienceDesired = false;
  private assetsProbed = false;

  private availableFiles: Record<AudioAssetKey, boolean> = {
    menuTheme: false,
    staticLoop: false,
    hoverBlip: false,
  };

  private themeAudioEl: HTMLAudioElement | null = null;
  private staticAudioEl: HTMLAudioElement | null = null;
  private hoverBlipBuffer: AudioBuffer | null = null;

  // Nós procedurais Web Audio API (fallback automático)
  private noiseBuffer: AudioBuffer | null = null;
  private proceduralStaticSource: AudioBufferSourceNode | null = null;
  private proceduralStaticGain: GainNode | null = null;
  private proceduralDroneNodes: {
    osc1: OscillatorNode;
    osc2: OscillatorNode;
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
        if (this.titleAmbienceDesired) {
          this.syncTitleAmbiencePlayback();
        }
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
            el.volume = 0.45;
            el.preload = 'auto';
            this.themeAudioEl = el;
          } else if (key === 'staticLoop') {
            const el = new Audio(url);
            el.loop = true;
            el.volume = 0.22;
            el.preload = 'auto';
            this.staticAudioEl = el;
          }
        } catch {
          this.availableFiles[key] = false;
        }
      })
    );

    if (this.unlocked && this.availableFiles.hoverBlip) {
      void this.loadHoverBlipBuffer();
    }

    if (this.unlocked && this.titleAmbienceDesired) {
      this.syncTitleAmbiencePlayback();
    }
  }

  private async loadHoverBlipBuffer(): Promise<void> {
    if (!this.ctx || this.hoverBlipBuffer || !this.availableFiles.hoverBlip) return;
    try {
      const res = await fetch(AUDIO_PATHS.hoverBlip);
      if (!res.ok) return;
      const arrayBuf = await res.arrayBuffer();
      this.hoverBlipBuffer = await this.ctx.decodeAudioData(arrayBuf);
    } catch {
      this.availableFiles.hoverBlip = false;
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
      if (ctx.state === 'running' && !this.unlocked) {
        this.unlocked = true;
        this.notifyListeners();
        if (this.availableFiles.hoverBlip && !this.hoverBlipBuffer) {
          void this.loadHoverBlipBuffer();
        }
        if (this.titleAmbienceDesired) {
          this.syncTitleAmbiencePlayback();
        }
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
      // Filtro leve pink/tape hiss para soar como TV analógica real (não ruído digital estridente)
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const crackle = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 0.65 : 0;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18 + crackle) * 0.9));
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Inicia a ambiência da Tela Inicial (tema + chiado contínuo de estática).
   */
  public startTitleAmbience(): void {
    this.titleAmbienceDesired = true;
    if (this.unlocked) {
      this.syncTitleAmbiencePlayback();
    }
  }

  /**
   * Encerra suavemente a ambiência da Tela Inicial ao avançar para outra cena.
   */
  public stopTitleAmbience(): void {
    this.titleAmbienceDesired = false;

    if (this.themeAudioEl) {
      this.themeAudioEl.pause();
      this.themeAudioEl.currentTime = 0;
    }
    if (this.staticAudioEl) {
      this.staticAudioEl.pause();
      this.staticAudioEl.currentTime = 0;
    }

    this.stopProceduralStatic();
    this.stopProceduralDrone();
  }

  private syncTitleAmbiencePlayback(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.unlocked || !this.titleAmbienceDesired) return;

    // 1. Estática contínua (arquivo real ou fallback procedural)
    if (this.availableFiles.staticLoop && this.staticAudioEl) {
      this.stopProceduralStatic();
      if (this.staticAudioEl.paused) {
        void this.staticAudioEl.play().catch(() => undefined);
      }
    } else if (!this.proceduralStaticSource) {
      this.startProceduralStatic(ctx);
    }

    // 2. Música tema do menu (arquivo real ou drone sombrio procedural discreto)
    if (this.availableFiles.menuTheme && this.themeAudioEl) {
      this.stopProceduralDrone();
      if (this.themeAudioEl.paused) {
        void this.themeAudioEl.play().catch(() => undefined);
      }
    } else if (!this.proceduralDroneNodes) {
      this.startProceduralDrone(ctx);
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
    gain.gain.linearRampToValueAtTime(0.036, ctx.currentTime + 0.35);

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

    // Tensão grave sombria sutil estilo FNAF 1 Title Screen
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55; // A1

    osc2.type = 'triangle';
    osc2.frequency.value = 82.1; // Quinta levemente desafinada

    filter.type = 'lowpass';
    filter.frequency.value = 175;
    filter.Q.value = 2.2;

    lfo.type = 'sine';
    lfo.frequency.value = 0.17;
    lfoGain.gain.value = 35;

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.026, ctx.currentTime + 1.2);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    lfo.start();

    this.proceduralDroneNodes = { osc1, osc2, lfo, masterGain };
  }

  private stopProceduralDrone(): void {
    if (!this.proceduralDroneNodes) return;
    const { osc1, osc2, lfo, masterGain } = this.proceduralDroneNodes;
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
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    if (this.proceduralStaticGain) {
      const peak = 0.036 + Math.min(0.08, intensity * 0.065);
      this.proceduralStaticGain.gain.cancelScheduledValues(now);
      this.proceduralStaticGain.gain.setValueAtTime(peak, now);
      this.proceduralStaticGain.gain.exponentialRampToValueAtTime(0.036, now + 0.09);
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

    // Fallback procedural: bip digital curto idêntico ao seletor de menu/câmera do FNAF 1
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
   * Dispara um pico intenso de estática analógica ao confirmar `New Game` ou `Continue`.
   */
  public playStaticBurst(durationMs = 450): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const fire = () => {
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const durationSec = Math.max(0.15, durationMs / 1000);

      // Explosão de ruído CRT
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

      // Pulso grave curto de corte de sinal VHS
      const thump = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(110, now);
      thump.frequency.exponentialRampToValueAtTime(42, now + 0.11);

      thumpGain.gain.setValueAtTime(0.14, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      thump.connect(thumpGain);
      thumpGain.connect(ctx.destination);

      thump.start(now);
      thump.stop(now + 0.13);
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
