import { useCallback, useEffect, useRef, useState } from 'react';
import { audioManager } from '../audio/audioManager';
import { StaticOverlay } from '../components/StaticOverlay';
import {
  GAME_COPYRIGHT_LABEL,
  GAME_VERSION_LABEL,
  TitleMenuOption,
  type CampaignNight,
} from '../types/game';

/**
 * Caminho primário e fallback automático para a imagem limpa de fundo da Tela Inicial.
 * Cole sua imagem em `public/assets/images/title-bg.jpg` (ou `title-bg.png`).
 */
const TITLE_BG_CANDIDATES = [
  '/assets/images/title-bg.jpg',
  '/assets/images/title-bg.png',
] as const;

/**
 * Suporte preparado para quadros extras opcionais de glitch do fundo
 * (equivalente aos frames alternativos de espasmo do Freddy no FNAF 1).
 * Caso adicione imagens extras em `public/assets/images/` no futuro, basta listá-las aqui:
 * Ex.: ['/assets/images/title-glitch-1.jpg', '/assets/images/title-glitch-2.jpg']
 */
const EXTRA_GLITCH_FRAMES: readonly string[] = [];

const NEW_GAME_FADE_OUT_MS = 1200;

interface TitleScreenProps {
  savedNight: CampaignNight;
  onSelectNewGame: () => void;
  onSelectContinue: () => void;
}

export function TitleScreen({
  savedNight,
  onSelectNewGame,
  onSelectContinue,
}: TitleScreenProps) {
  const [selectedOption, setSelectedOption] = useState<TitleMenuOption>(() =>
    savedNight > 1 ? TitleMenuOption.CONTINUE : TitleMenuOption.NEW_GAME
  );
  const [isFadingToNewspaper, setIsFadingToNewspaper] = useState(false);

  // Controle de carregamento e fallback da imagem de fundo (.jpg -> .png -> fallback escuro)
  const [bgCandidateIndex, setBgCandidateIndex] = useState<number>(0);

  // Refs para animar o efeito de "twitch/glitch" e controlar transições sem vazamento de timers
  const bgWrapperRef = useRef<HTMLDivElement | null>(null);
  const bgMainImgRef = useRef<HTMLImageElement | null>(null);
  const bgSliceImgRef = useRef<HTMLImageElement | null>(null);
  const glitchBoostRef = useRef<number>(0);
  const transitionLockedRef = useRef<boolean>(false);
  const transitionTimerRef = useRef<number | null>(null);

  const activeBgSrc =
    bgCandidateIndex < TITLE_BG_CANDIDATES.length
      ? TITLE_BG_CANDIDATES[bgCandidateIndex]
      : null;

  const handleBgImageError = useCallback(() => {
    setBgCandidateIndex((prev) => prev + 1);
  }, []);

  // Pré-carrega eventuais frames extras de glitch configurados
  useEffect(() => {
    for (const src of EXTRA_GLITCH_FRAMES) {
      const preload = new Image();
      preload.src = src;
    }
  }, []);

  // Inicia a ambiência da Title Screen; ao desmontar, encerra apenas a estática da TV
  // (permitindo que a música tema continue sem cortes quando transicionar para NEWSPAPER).
  useEffect(() => {
    audioManager.startTitleAmbience();
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      audioManager.stopTitleStatic();
    };
  }, []);

  // Motor clássico de "Twitch / Glitch" e oscilação de luz fluorescente fiel ao FNAF 1
  useEffect(() => {
    let cancelled = false;
    const timers = new Set<number>();

    const schedule = (fn: () => void, delayMs: number): number => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!cancelled) fn();
      }, delayMs);
      timers.add(id);
      return id;
    };

    let isSpasming = false;

    // 1. Oscilação sutil de exposição/brilho (~11 Hz)
    const runSubtleFlicker = () => {
      if (!isSpasming && bgWrapperRef.current) {
        const roll = Math.random();
        const opacity = roll < 0.14 ? 0.78 + Math.random() * 0.1 : 0.91 + Math.random() * 0.09;
        const brightness = roll < 0.1 ? 0.84 + Math.random() * 0.08 : 0.96 + Math.random() * 0.07;
        bgWrapperRef.current.style.opacity = opacity.toFixed(3);
        bgWrapperRef.current.style.filter = `brightness(${brightness.toFixed(3)}) contrast(1.03)`;
        bgWrapperRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      schedule(runSubtleFlicker, 75 + Math.random() * 45);
    };

    // 2. Espasmos imprevisíveis ("Twitch / Glitch") do fundo com cortes horizontais de distorção
    const triggerTwitchSequence = () => {
      const steps = 2 + Math.floor(Math.random() * 4);
      isSpasming = true;

      let step = 0;
      const runStep = () => {
        if (cancelled) return;

        if (step >= steps) {
          isSpasming = false;
          glitchBoostRef.current = 0;

          if (bgWrapperRef.current) {
            bgWrapperRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
            bgWrapperRef.current.style.filter = 'brightness(1) contrast(1.03)';
            bgWrapperRef.current.style.opacity = '0.96';
          }
          if (bgMainImgRef.current && activeBgSrc) {
            bgMainImgRef.current.src = activeBgSrc;
          }
          if (bgSliceImgRef.current) {
            bgSliceImgRef.current.style.opacity = '0';
          }

          const nextDelay =
            Math.random() < 0.22
              ? 420 + Math.random() * 680
              : 1850 + Math.random() * 4550;
          schedule(triggerTwitchSequence, nextDelay);
          return;
        }

        step += 1;
        const intensity = 0.45 + Math.random() * 0.55;
        glitchBoostRef.current = intensity;
        audioManager.triggerGlitchCrackle(intensity);

        const dx = Math.round((Math.random() * 2 - 1) * 11);
        const dy = Math.round((Math.random() * 2 - 1) * 4);
        const scale = 1 + (Math.random() > 0.65 ? 0.014 : 0);
        const skewX = (Math.random() * 2 - 1) * 0.9;

        const modeRoll = Math.random();
        const brightness =
          modeRoll < 0.35
            ? 0.28 + Math.random() * 0.25
            : modeRoll > 0.72
              ? 1.32 + Math.random() * 0.32
              : 0.9 + Math.random() * 0.2;
        const contrast = modeRoll > 0.65 ? 1.28 : 1.08;
        const opacity = modeRoll < 0.2 ? 0.45 : 0.98;

        if (bgWrapperRef.current) {
          bgWrapperRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale}) skewX(${skewX.toFixed(2)}deg)`;
          bgWrapperRef.current.style.filter = `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)})`;
          bgWrapperRef.current.style.opacity = opacity.toFixed(2);
        }

        if (EXTRA_GLITCH_FRAMES.length > 0 && bgMainImgRef.current) {
          const variant =
            EXTRA_GLITCH_FRAMES[Math.floor(Math.random() * EXTRA_GLITCH_FRAMES.length)];
          bgMainImgRef.current.src = variant;
        }

        if (bgSliceImgRef.current && Math.random() > 0.22) {
          const topPct = Math.floor(8 + Math.random() * 68);
          const sliceHeightPct = Math.floor(6 + Math.random() * 22);
          const bottomPct = Math.max(0, 100 - topPct - sliceHeightPct);
          const sliceShift = (Math.random() > 0.5 ? 1 : -1) * Math.floor(14 + Math.random() * 26);

          bgSliceImgRef.current.style.opacity = '0.88';
          bgSliceImgRef.current.style.clipPath = `inset(${topPct}% 0 ${bottomPct}% 0)`;
          bgSliceImgRef.current.style.transform = `translate3d(${sliceShift}px, 0, 0)`;
        } else if (bgSliceImgRef.current) {
          bgSliceImgRef.current.style.opacity = '0';
        }

        schedule(runStep, 36 + Math.random() * 52);
      };

      runStep();
    };

    runSubtleFlicker();
    schedule(triggerTwitchSequence, 1400 + Math.random() * 2600);

    return () => {
      cancelled = true;
      glitchBoostRef.current = 0;
      for (const id of timers) {
        window.clearTimeout(id);
      }
      timers.clear();
    };
  }, [activeBgSrc]);

  const focusOption = useCallback((option: TitleMenuOption) => {
    if (transitionLockedRef.current) return;
    setSelectedOption((prev) => {
      if (prev !== option) {
        audioManager.playHoverBlip();
      }
      return option;
    });
  }, []);

  const confirmSelection = useCallback(
    (optionToConfirm: TitleMenuOption) => {
      if (transitionLockedRef.current) return;
      transitionLockedRef.current = true;

      void audioManager.unlock();

      if (optionToConfirm === TitleMenuOption.NEW_GAME) {
        // Fluxo fiel ao FNAF 1 para New Game:
        // Fade-out suave da Tela Inicial para #000000 enquanto a música do menu continua sem corte brusco.
        audioManager.startMenuTheme();
        audioManager.fadeOutTitleStatic(NEW_GAME_FADE_OUT_MS);
        setIsFadingToNewspaper(true);

        transitionTimerRef.current = window.setTimeout(() => {
          transitionTimerRef.current = null;
          onSelectNewGame();
        }, NEW_GAME_FADE_OUT_MS);
      } else {
        // Fluxo fiel ao FNAF 1 para Continue:
        // Pula o jornal, interrompe a música do menu e entra direto no Blip -> NIGHT_INTRO.
        audioManager.stopTitleAmbience();
        onSelectContinue();
      }
    },
    [onSelectContinue, onSelectNewGame]
  );

  // Navegação completa via teclado (Setas ↑ / ↓, W / S e Enter / Espaço)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (transitionLockedRef.current) return;

      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'w' ||
        event.key === 'W' ||
        event.key === 's' ||
        event.key === 'S'
      ) {
        event.preventDefault();
        setSelectedOption((prev) => {
          const next =
            prev === TitleMenuOption.NEW_GAME
              ? TitleMenuOption.CONTINUE
              : TitleMenuOption.NEW_GAME;
          audioManager.playHoverBlip();
          return next;
        });
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        confirmSelection(selectedOption);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirmSelection, selectedOption]);

  return (
    <section
      id="title-screen"
      className="title-screen"
      aria-label="Tela Inicial de Five Nights at Odirlei's 2"
    >
      {/* Camada 1: Imagem limpa de fundo com efeito de Twitch/Glitch e fallback escuro discreto */}
      <div ref={bgWrapperRef} className="title-bg-wrapper" aria-hidden="true">
        {activeBgSrc ? (
          <>
            <img
              ref={bgMainImgRef}
              src={activeBgSrc}
              alt=""
              className="title-bg-image"
              draggable={false}
              onError={handleBgImageError}
            />
            <img
              ref={bgSliceImgRef}
              src={activeBgSrc}
              alt=""
              className="title-bg-slice"
              draggable={false}
            />
          </>
        ) : (
          <div className="title-bg-fallback" />
        )}
        <div className="title-vignette" />
      </div>

      {/* Camada 2: Interface tipográfica fiel à referência e ao FNAF 1 */}
      <div className="title-ui-layer">
        <h1 id="game-main-title" className="title-heading">
          <span className="title-heading-line">Five Nights</span>
          <span className="title-heading-line">at Odirlei&apos;s 2</span>
        </h1>

        <nav id="title-main-menu" className="title-menu" aria-label="Menu Principal">
          <button
            id="menu-option-new-game"
            type="button"
            className={`title-menu-item${
              selectedOption === TitleMenuOption.NEW_GAME ? ' is-selected' : ''
            }`}
            onMouseEnter={() => focusOption(TitleMenuOption.NEW_GAME)}
            onFocus={() => focusOption(TitleMenuOption.NEW_GAME)}
            onClick={() => {
              setSelectedOption(TitleMenuOption.NEW_GAME);
              confirmSelection(TitleMenuOption.NEW_GAME);
            }}
          >
            <span className="title-menu-selector" aria-hidden="true">
              {selectedOption === TitleMenuOption.NEW_GAME ? '>>' : ''}
            </span>
            <span className="title-menu-label">New Game</span>
          </button>

          <button
            id="menu-option-continue"
            type="button"
            className={`title-menu-item title-menu-item-continue${
              selectedOption === TitleMenuOption.CONTINUE ? ' is-selected' : ''
            }`}
            onMouseEnter={() => focusOption(TitleMenuOption.CONTINUE)}
            onFocus={() => focusOption(TitleMenuOption.CONTINUE)}
            onClick={() => {
              setSelectedOption(TitleMenuOption.CONTINUE);
              confirmSelection(TitleMenuOption.CONTINUE);
            }}
          >
            <span className="title-menu-selector" aria-hidden="true">
              {selectedOption === TitleMenuOption.CONTINUE ? '>>' : ''}
            </span>
            <span className="title-menu-continue-stack">
              <span className="title-menu-label">Continue</span>
              <span id="continue-night-label" className="title-menu-subtext">
                Night {savedNight}
              </span>
            </span>
          </button>
        </nav>

        <footer id="title-footer-meta" className="title-footer">
          <div className="title-version">{GAME_VERSION_LABEL}</div>
          <div className="title-copyright">{GAME_COPYRIGHT_LABEL}</div>
        </footer>
      </div>

      {/* Camada 3: Estática contínua TV/VHS em HTML5 Canvas sobre toda a tela */}
      <StaticOverlay baseOpacity={0.13} glitchBoostRef={glitchBoostRef} />

      {/* Cortina preta para o fade-out suave de New Game rumo ao Jornal */}
      <div
        className={`title-fade-curtain${isFadingToNewspaper ? ' is-active' : ''}`}
        aria-hidden="true"
      />
    </section>
  );
}
