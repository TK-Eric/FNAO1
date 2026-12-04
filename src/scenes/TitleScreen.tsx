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

const TRANSITION_BURST_MS = 460;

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
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Controle de carregamento e fallback da imagem de fundo (.jpg -> .png -> fallback escuro)
  const [bgCandidateIndex, setBgCandidateIndex] = useState<number>(0);
  const [bgFailedAll, setBgFailedAll] = useState<boolean>(false);

  // Refs para animar o efeito de "twitch/glitch" e iluminação instável a 60fps sem re-renders do React
  const bgWrapperRef = useRef<HTMLDivElement | null>(null);
  const bgMainImgRef = useRef<HTMLImageElement | null>(null);
  const bgSliceImgRef = useRef<HTMLImageElement | null>(null);
  const glitchBoostRef = useRef<number>(0);

  const activeBgSrc = bgFailedAll ? null : TITLE_BG_CANDIDATES[bgCandidateIndex];

  const handleBgImageError = useCallback(() => {
    setBgCandidateIndex((prev) => {
      if (prev + 1 < TITLE_BG_CANDIDATES.length) {
        return prev + 1;
      }
      setBgFailedAll(true);
      return prev;
    });
  }, []);

  // Pré-carrega eventuais frames extras de glitch configurados
  useEffect(() => {
    for (const src of EXTRA_GLITCH_FRAMES) {
      const preload = new Image();
      preload.src = src;
    }
  }, []);

  // Inicia/encerra a ambiência sonora da Title Screen
  useEffect(() => {
    audioManager.startTitleAmbience();
    return () => {
      audioManager.stopTitleAmbience();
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

    // 1. Oscilação sutil de exposição/brilho (~11 Hz, imitando o Random() de opacidade da luz no Clickteam Fusion)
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
      const steps = 2 + Math.floor(Math.random() * 4); // 2 a 5 micro-espasmos rápidos
      isSpasming = true;

      let step = 0;
      const runStep = () => {
        if (cancelled) return;

        if (step >= steps) {
          // Restaura o estado limpo ao final do espasmo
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

          // Agenda o próximo espasmo em intervalo imprevisível (1.8s a 6.4s)
          const nextDelay =
            Math.random() < 0.22
              ? 420 + Math.random() * 680 // ocasional espasmo duplo próximo
              : 1850 + Math.random() * 4550;
          schedule(triggerTwitchSequence, nextDelay);
          return;
        }

        step += 1;
        const intensity = 0.45 + Math.random() * 0.55;
        glitchBoostRef.current = intensity;
        audioManager.triggerGlitchCrackle(intensity);

        // Micro-deslocamentos bruscos estilo animatrônico do FNAF 1
        const dx = Math.round((Math.random() * 2 - 1) * 11);
        const dy = Math.round((Math.random() * 2 - 1) * 4);
        const scale = 1 + (Math.random() > 0.65 ? 0.014 : 0);
        const skewX = (Math.random() * 2 - 1) * 0.9;

        // Oscilação aguda de brilho (apagão breve ou estourada de luz CRT)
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

        // Suporte a imagens extras de glitch caso existam em EXTRA_GLITCH_FRAMES
        if (EXTRA_GLITCH_FRAMES.length > 0 && bgMainImgRef.current) {
          const variant =
            EXTRA_GLITCH_FRAMES[Math.floor(Math.random() * EXTRA_GLITCH_FRAMES.length)];
          bgMainImgRef.current.src = variant;
        }

        // Corte rápido de fatia horizontal deslocada (distorção clássica de sinal/câmera)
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

  const focusOption = useCallback(
    (option: TitleMenuOption) => {
      if (isTransitioning) return;
      setSelectedOption((prev) => {
        if (prev !== option) {
          audioManager.playHoverBlip();
        }
        return option;
      });
    },
    [isTransitioning]
  );

  const confirmSelection = useCallback(
    (optionToConfirm: TitleMenuOption) => {
      if (isTransitioning) return;
      setIsTransitioning(true);

      void audioManager.unlock();
      audioManager.stopTitleAmbience();
      audioManager.playStaticBurst(TRANSITION_BURST_MS);

      window.setTimeout(() => {
        if (optionToConfirm === TitleMenuOption.NEW_GAME) {
          onSelectNewGame();
        } else {
          onSelectContinue();
        }
      }, TRANSITION_BURST_MS);
    },
    [isTransitioning, onSelectContinue, onSelectNewGame]
  );

  // Navegação completa via teclado (Setas ↑ / ↓, W / S e Enter / Espaço)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTransitioning) return;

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
  }, [confirmSelection, isTransitioning, selectedOption]);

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
      <div className={`title-ui-layer${isTransitioning ? ' is-hidden-under-burst' : ''}`}>
        {/* Canto superior esquerdo: Título exato em duas linhas */}
        <h1 id="game-main-title" className="title-heading">
          <span className="title-heading-line">Five Nights</span>
          <span className="title-heading-line">at Odirlei&apos;s 2</span>
        </h1>

        {/* Esquerda central: Menu interativo com marcador dinâmico ">>" */}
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
            <span
              className="title-menu-selector"
              aria-hidden="true"
            >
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
            <span
              className="title-menu-selector"
              aria-hidden="true"
            >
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

        {/* Canto inferior direito: Versão e crédito autoral */}
        <footer id="title-footer-meta" className="title-footer">
          <div className="title-version">{GAME_VERSION_LABEL}</div>
          <div className="title-copyright">{GAME_COPYRIGHT_LABEL}</div>
        </footer>
      </div>

      {/* Camada 3: Estática contínua TV/VHS em HTML5 Canvas sobre toda a tela */}
      <StaticOverlay
        burstActive={isTransitioning}
        baseOpacity={0.13}
        glitchBoostRef={glitchBoostRef}
      />
    </section>
  );
}
