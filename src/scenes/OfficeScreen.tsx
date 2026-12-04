import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { audioManager } from '../audio/audioManager';
import { StaticOverlay } from '../components/StaticOverlay';
import { useNightSystems } from '../hooks/useNightSystems';
import {
  GAME_STAGE_HEIGHT,
  GAME_STAGE_WIDTH,
  type HallwayThreatVisuals,
  type NightNumber,
  type OfficeDoorVariationKey,
  type OfficeHitboxConfig,
} from '../types/game';

/**
 * FLAG DE CALIBRAÇÃO RÁPIDA DE HITBOXES:
 * - Pressione a tecla `H` durante o jogo no escritório para ligar/desligar em tempo real,
 *   ou altere `DEBUG_HITBOXES` abaixo para `true` se quiser iniciar já com as bordas visíveis.
 */
const DEBUG_HITBOXES = false;

/**
 * Dimensões nativas das artes panorâmicas (~21:9) preenchendo 100% da altura `720px`.
 */
const PANORAMA_WIDTH = 1700;
const PANORAMA_HEIGHT = GAME_STAGE_HEIGHT; // 720px
const MAX_PAN_OFFSET = PANORAMA_WIDTH - GAME_STAGE_WIDTH; // 420px (-420px a 0px)
const INITIAL_PAN_X = -Math.round(MAX_PAN_OFFSET / 2); // -210px (centralizado na mesa)

/**
 * Parâmetros da câmera panorâmica estilo FNAF 1:
 * Zona morta central de 30% (0.35 a 0.65 da largura da tela).
 */
const DEAD_ZONE_MIN = 0.35;
const DEAD_ZONE_MAX = 0.65;
const MAX_PAN_SPEED_PX_SEC = 680;

const OFFICE_IMAGE_PATHS: Record<OfficeDoorVariationKey, string> = {
  'both-open': '/assets/images/office/office-both-open.jpg',
  'both-closed': '/assets/images/office/office-both-closed.jpg',
  'left-closed': '/assets/images/office/office-left-closed.jpg',
  'right-closed': '/assets/images/office/office-right-closed.jpg',
};

const VARIATION_KEYS: readonly OfficeDoorVariationKey[] = [
  'both-open',
  'both-closed',
  'left-closed',
  'right-closed',
];

/**
 * Hitboxes calibradas em porcentagem exata sobre o cenário panorâmico (`1700x720`).
 */
const OFFICE_HITBOXES: Record<
  'leftDoor' | 'leftLight' | 'rightDoor' | 'rightLight' | 'charmanderHonk',
  OfficeHitboxConfig
> = {
  leftDoor: {
    id: 'hitbox-left-door',
    label: 'LEFT DOOR',
    leftPct: 21.3,
    topPct: 40.5,
    widthPct: 3.3,
    heightPct: 6.8,
    debugColor: '#ff3b30',
  },
  leftLight: {
    id: 'hitbox-left-light',
    label: 'LEFT LIGHT',
    leftPct: 21.4,
    topPct: 47.6,
    widthPct: 3.3,
    heightPct: 6.8,
    debugColor: '#34c759',
  },
  rightDoor: {
    id: 'hitbox-right-door',
    label: 'RIGHT DOOR',
    leftPct: 73.6,
    topPct: 40.4,
    widthPct: 3.3,
    heightPct: 6.8,
    debugColor: '#ff3b30',
  },
  rightLight: {
    id: 'hitbox-right-light',
    label: 'RIGHT LIGHT',
    leftPct: 73.5,
    topPct: 47.5,
    widthPct: 3.3,
    heightPct: 6.8,
    debugColor: '#34c759',
  },
  charmanderHonk: {
    id: 'hitbox-charmander-honk',
    label: 'HONK (EASTER EGG)',
    leftPct: 71.3,
    topPct: 74.8,
    widthPct: 4.1,
    heightPct: 11.8,
    debugColor: '#ff9f0a',
  },
};

const NIGHT_LABELS_PT: Record<NightNumber, string> = {
  1: 'Primeira Noite',
  2: 'Segunda Noite',
  3: 'Terceira Noite',
  4: 'Quarta Noite',
  5: 'Quinta Noite',
  6: 'Sexta Noite',
  7: 'Noite Customizada',
};

const USAGE_BAR_COLORS = [
  '#32d74b', // 1: Verde
  '#32d74b', // 2: Verde
  '#ffd60a', // 3: Amarelo
  '#ff7a1a', // 4: Laranja/Vermelho
  '#ff2d20', // 5: Vermelho
] as const;

interface OfficeScreenProps {
  night: NightNumber;
  onWin6AM: () => void;
  onGameOver: () => void;
  /** Gancho preparado para Fase 4/5: inimigos visíveis na luz do corredor ou imagens dedicadas */
  threatVisuals?: HallwayThreatVisuals;
}

export function OfficeScreen({
  night,
  onWin6AM,
  onGameOver,
  threatVisuals,
}: OfficeScreenProps) {
  const {
    currentHour,
    powerPercent,
    usageBars,
    leftDoorClosed,
    rightDoorClosed,
    activeLight,
    isCameraOpen,
    isPowerOut,
    doorVariation,
    toggleDoor,
    toggleLight,
    toggleCamera,
  } = useNightSystems({
    night,
    onWin6AM,
    onPowerOutGameOver: onGameOver,
  });

  const [debugHitboxes, setDebugHitboxes] = useState<boolean>(DEBUG_HITBOXES);
  const [failedImagesCount, setFailedImagesCount] = useState<number>(0);

  // Refs de alta performance (câmera panorâmica + flicker fluorescente sem re-render no React)
  const stageContainerRef = useRef<HTMLElement | null>(null);
  const panoramaRef = useRef<HTMLDivElement | null>(null);
  const leftHallGlowRef = useRef<HTMLDivElement | null>(null);
  const rightHallGlowRef = useRef<HTMLDivElement | null>(null);

  const panXRef = useRef<number>(INITIAL_PAN_X);
  const panVelocityRef = useRef<number>(0);
  const cursorNormXRef = useRef<number | null>(null);
  const isTouchDraggingRef = useRef<boolean>(false);
  const lastTouchClientXRef = useRef<number>(0);

  const isCameraOpenRef = useRef<boolean>(isCameraOpen);
  const activeLightRef = useRef(activeLight);
  const isPowerOutRef = useRef<boolean>(isPowerOut);

  // Evita oscilação dupla da barra do monitor entre hover e click
  const camHoverArmedRef = useRef<boolean>(true);
  const lastCamFlipTimeRef = useRef<number>(0);

  useEffect(() => {
    isCameraOpenRef.current = isCameraOpen;
    activeLightRef.current = activeLight;
    isPowerOutRef.current = isPowerOut;
  }, [activeLight, isCameraOpen, isPowerOut]);

  // 1. Pré-carregamento imediato das 4 variações panorâmicas em memória + início do áudio ambiente
  useEffect(() => {
    const preloaded: HTMLImageElement[] = [];
    for (const key of VARIATION_KEYS) {
      const img = new Image();
      img.decoding = 'sync';
      img.src = OFFICE_IMAGE_PATHS[key];
      preloaded.push(img);
    }

    audioManager.startOfficeAmbience();

    return () => {
      audioManager.stopAllOfficeAudio();
    };
  }, []);

  // 2. Atalho de teclado `H` para alternar o Modo de Calibração Rápida de Hitboxes
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'h' || event.key === 'H') {
        event.preventDefault();
        setDebugHitboxes((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 3. Loop contínuo 60 FPS: Movimentação Panorâmica Suave + Flicker Fluorescente Realista
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let flickerTimer = 0;
    let currentFlickerOpacity = 0.92;

    if (panoramaRef.current) {
      panoramaRef.current.style.transform = `translate3d(${panXRef.current}px, 0, 0)`;
    }

    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // --- A. Panorâmica Horizontal ---
      let targetSpeed = 0;
      const normX = cursorNormXRef.current;

      if (!isCameraOpenRef.current && !isTouchDraggingRef.current && normX !== null) {
        if (normX < DEAD_ZONE_MIN) {
          // Olhando para a esquerda -> cenário move para a direita (rumo a 0px)
          const t = (DEAD_ZONE_MIN - normX) / DEAD_ZONE_MIN;
          const curve = 0.28 * t + 0.72 * t * t;
          targetSpeed = curve * MAX_PAN_SPEED_PX_SEC;
        } else if (normX > DEAD_ZONE_MAX) {
          // Olhando para a direita -> cenário move para a esquerda (rumo a -MAX_PAN_OFFSET)
          const t = (normX - DEAD_ZONE_MAX) / (1 - DEAD_ZONE_MAX);
          const curve = 0.28 * t + 0.72 * t * t;
          targetSpeed = -curve * MAX_PAN_SPEED_PX_SEC;
        }
      }

      const smoothing = Math.min(1, dt * 14);
      panVelocityRef.current += (targetSpeed - panVelocityRef.current) * smoothing;

      if (Math.abs(panVelocityRef.current) > 0.08) {
        const nextPan = Math.max(
          -MAX_PAN_OFFSET,
          Math.min(0, panXRef.current + panVelocityRef.current * dt)
        );
        if (nextPan === 0 || nextPan === -MAX_PAN_OFFSET) {
          panVelocityRef.current = 0;
        }
        panXRef.current = nextPan;
        if (panoramaRef.current) {
          panoramaRef.current.style.transform = `translate3d(${panXRef.current.toFixed(2)}px, 0, 0)`;
        }
      }

      // --- B. Oscilação / Falha da Luz Fluorescente do Corredor ---
      const litSide = activeLightRef.current;
      if (litSide !== null && !isPowerOutRef.current) {
        flickerTimer -= dt;
        if (flickerTimer <= 0) {
          flickerTimer = 0.035 + Math.random() * 0.075;
          const roll = Math.random();
          // Simula falhas rápidas de reator fluorescente igual à luz de corredor do FNAF 1
          currentFlickerOpacity =
            roll < 0.09
              ? 0.08 + Math.random() * 0.14
              : roll < 0.24
                ? 0.52 + Math.random() * 0.22
                : 0.86 + Math.random() * 0.14;
          audioManager.setLightBuzzFlicker(currentFlickerOpacity);
        }

        if (leftHallGlowRef.current) {
          leftHallGlowRef.current.style.opacity =
            litSide === 'LEFT' ? currentFlickerOpacity.toFixed(3) : '0';
        }
        if (rightHallGlowRef.current) {
          rightHallGlowRef.current.style.opacity =
            litSide === 'RIGHT' ? currentFlickerOpacity.toFixed(3) : '0';
        }
      } else {
        if (leftHallGlowRef.current) leftHallGlowRef.current.style.opacity = '0';
        if (rightHallGlowRef.current) rightHallGlowRef.current.style.opacity = '0';
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Conversão precisa do mouse considerando a escala proporcional do palco 1280x720
  const updateCursorFromClientX = useCallback((clientX: number) => {
    const el = stageContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const norm = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    cursorNormXRef.current = norm;
  }, []);

  const handleMouseMove = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      updateCursorFromClientX(event.clientX);
    },
    [updateCursorFromClientX]
  );

  const handleMouseLeave = useCallback(() => {
    cursorNormXRef.current = null;
  }, []);

  // Suporte Mobile/Touch: arrastar horizontalmente ou segurar nas bordas
  const handleTouchStart = useCallback(
    (event: ReactTouchEvent<HTMLElement>) => {
      if (isCameraOpenRef.current || event.touches.length === 0) return;
      const touch = event.touches[0];
      lastTouchClientXRef.current = touch.clientX;
      updateCursorFromClientX(touch.clientX);

      const norm = cursorNormXRef.current ?? 0.5;
      // Se tocou nas extremidades (< 18% ou > 82%), permite pan contínuo por borda; caso contrário arrasta
      isTouchDraggingRef.current = norm >= 0.18 && norm <= 0.82;
    },
    [updateCursorFromClientX]
  );

  const handleTouchMove = useCallback((event: ReactTouchEvent<HTMLElement>) => {
    if (isCameraOpenRef.current || event.touches.length === 0) return;
    const touch = event.touches[0];
    const el = stageContainerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const scale = rect.width > 0 ? rect.width / GAME_STAGE_WIDTH : 1;
    const deltaStagePx = (touch.clientX - lastTouchClientXRef.current) / scale;
    lastTouchClientXRef.current = touch.clientX;

    if (Math.abs(deltaStagePx) > 0.5) {
      isTouchDraggingRef.current = true;
      panVelocityRef.current = 0;
      panXRef.current = Math.max(
        -MAX_PAN_OFFSET,
        Math.min(0, panXRef.current + deltaStagePx * 1.25)
      );
      if (panoramaRef.current) {
        panoramaRef.current.style.transform = `translate3d(${panXRef.current.toFixed(2)}px, 0, 0)`;
      }
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    isTouchDraggingRef.current = false;
    cursorNormXRef.current = null;
  }, []);

  // Controle da barra inferior do Monitor de Câmeras (hover no desktop + toque/clique no mobile)
  const triggerMonitorFlip = useCallback(() => {
    const now = performance.now();
    if (now - lastCamFlipTimeRef.current < 260) return;
    lastCamFlipTimeRef.current = now;
    toggleCamera();
  }, [toggleCamera]);

  const handleCameraBarMouseEnter = useCallback(() => {
    if (!camHoverArmedRef.current) return;
    camHoverArmedRef.current = false;
    triggerMonitorFlip();
  }, [triggerMonitorFlip]);

  const handleCameraBarMouseLeave = useCallback(() => {
    camHoverArmedRef.current = true;
  }, []);

  const handleCharmanderHonk = useCallback(() => {
    audioManager.playHonk();
  }, []);

  const handleImageError = useCallback(() => {
    setFailedImagesCount((prev) => prev + 1);
  }, []);

  const nightLabel = NIGHT_LABELS_PT[night] ?? `Night ${night}`;
  const allImagesFailed = failedImagesCount >= VARIATION_KEYS.length;

  return (
    <section
      id="office-screen"
      ref={stageContainerRef}
      className={`office-screen${isPowerOut ? ' is-power-out' : ''}`}
      aria-label="Escritório de Segurança"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* =====================================================================
          1. Wrapper Panorâmico 21:9 (1700x720) — Imagens + Luzes + Hitboxes
         ===================================================================== */}
      <div
        id="office-panorama-world"
        ref={panoramaRef}
        className="office-panorama-world"
        style={{
          width: `${PANORAMA_WIDTH}px`,
          height: `${PANORAMA_HEIGHT}px`,
        }}
      >
        {/* 4 Variações pré-carregadas e empilhadas para troca instantânea sem piscar */}
        {!allImagesFailed ? (
          VARIATION_KEYS.map((key) => (
            <img
              key={key}
              src={OFFICE_IMAGE_PATHS[key]}
              alt=""
              draggable={false}
              onError={handleImageError}
              className={`office-panorama-img${doorVariation === key ? ' is-visible' : ''}`}
            />
          ))
        ) : (
          <div className="office-panorama-fallback" />
        )}

        {/* Efeito de Luz Fluorescente Esquerda (Ilumina janela esquerda + vão da porta aberta) */}
        <div
          ref={leftHallGlowRef}
          className="office-hall-light-layer office-hall-light-left"
          style={{ opacity: 0 }}
          aria-hidden="true"
        >
          {threatVisuals?.leftLitOverrideSrc ? (
            <img
              src={threatVisuals.leftLitOverrideSrc}
              alt=""
              className="office-lit-override-img"
              draggable={false}
            />
          ) : (
            <>
              <div className="hall-window-beam hall-window-beam-left" />
              {!leftDoorClosed && <div className="hall-door-beam hall-door-beam-left" />}
              <div className="hall-ambient-spill hall-ambient-spill-left" />
            </>
          )}
        </div>

        {/* Efeito de Luz Fluorescente Direita (Ilumina janela direita + vão da porta aberta) */}
        <div
          ref={rightHallGlowRef}
          className="office-hall-light-layer office-hall-light-right"
          style={{ opacity: 0 }}
          aria-hidden="true"
        >
          {threatVisuals?.rightLitOverrideSrc ? (
            <img
              src={threatVisuals.rightLitOverrideSrc}
              alt=""
              className="office-lit-override-img"
              draggable={false}
            />
          ) : (
            <>
              <div className="hall-window-beam hall-window-beam-right" />
              {!rightDoorClosed && <div className="hall-door-beam hall-door-beam-right" />}
              <div className="hall-ambient-spill hall-ambient-spill-right" />
            </>
          )}
        </div>

        {/* Escurecimento drástico de queda de energia (0%) */}
        {isPowerOut && <div className="office-blackout-veil" aria-hidden="true" />}

        {/* Hitbox: Painel Esquerdo — DOOR */}
        <button
          id={OFFICE_HITBOXES.leftDoor.id}
          type="button"
          disabled={isPowerOut || isCameraOpen}
          aria-label=" Botão da Porta Esquerda"
          className={`office-hitbox office-btn-door${
            leftDoorClosed && !isPowerOut ? ' is-door-closed' : ''
          }${debugHitboxes ? ' is-debug' : ''}`}
          style={{
            left: `${OFFICE_HITBOXES.leftDoor.leftPct}%`,
            top: `${OFFICE_HITBOXES.leftDoor.topPct}%`,
            width: `${OFFICE_HITBOXES.leftDoor.widthPct}%`,
            height: `${OFFICE_HITBOXES.leftDoor.heightPct}%`,
            ['--debug-color' as string]: OFFICE_HITBOXES.leftDoor.debugColor,
          }}
          onClick={() => toggleDoor('LEFT')}
        >
          <span className="office-btn-glow" aria-hidden="true" />
          {debugHitboxes && (
            <span className="hitbox-debug-tag">
              {OFFICE_HITBOXES.leftDoor.label} ({OFFICE_HITBOXES.leftDoor.leftPct}%,{' '}
              {OFFICE_HITBOXES.leftDoor.topPct}%)
            </span>
          )}
        </button>

        {/* Hitbox: Painel Esquerdo — LIGHT */}
        <button
          id={OFFICE_HITBOXES.leftLight.id}
          type="button"
          disabled={isPowerOut || isCameraOpen}
          aria-label="Botão da Luz Esquerda"
          className={`office-hitbox office-btn-light${
            activeLight === 'LEFT' && !isPowerOut ? ' is-light-on' : ''
          }${debugHitboxes ? ' is-debug' : ''}`}
          style={{
            left: `${OFFICE_HITBOXES.leftLight.leftPct}%`,
            top: `${OFFICE_HITBOXES.leftLight.topPct}%`,
            width: `${OFFICE_HITBOXES.leftLight.widthPct}%`,
            height: `${OFFICE_HITBOXES.leftLight.heightPct}%`,
            ['--debug-color' as string]: OFFICE_HITBOXES.leftLight.debugColor,
          }}
          onClick={() => toggleLight('LEFT')}
        >
          <span className="office-btn-glow" aria-hidden="true" />
          {debugHitboxes && (
            <span className="hitbox-debug-tag">
              {OFFICE_HITBOXES.leftLight.label} ({OFFICE_HITBOXES.leftLight.leftPct}%,{' '}
              {OFFICE_HITBOXES.leftLight.topPct}%)
            </span>
          )}
        </button>

        {/* Hitbox: Painel Direito — DOOR */}
        <button
          id={OFFICE_HITBOXES.rightDoor.id}
          type="button"
          disabled={isPowerOut || isCameraOpen}
          aria-label="Botão da Porta Direita"
          className={`office-hitbox office-btn-door${
            rightDoorClosed && !isPowerOut ? ' is-door-closed' : ''
          }${debugHitboxes ? ' is-debug' : ''}`}
          style={{
            left: `${OFFICE_HITBOXES.rightDoor.leftPct}%`,
            top: `${OFFICE_HITBOXES.rightDoor.topPct}%`,
            width: `${OFFICE_HITBOXES.rightDoor.widthPct}%`,
            height: `${OFFICE_HITBOXES.rightDoor.heightPct}%`,
            ['--debug-color' as string]: OFFICE_HITBOXES.rightDoor.debugColor,
          }}
          onClick={() => toggleDoor('RIGHT')}
        >
          <span className="office-btn-glow" aria-hidden="true" />
          {debugHitboxes && (
            <span className="hitbox-debug-tag hitbox-debug-tag-right">
              {OFFICE_HITBOXES.rightDoor.label} ({OFFICE_HITBOXES.rightDoor.leftPct}%,{' '}
              {OFFICE_HITBOXES.rightDoor.topPct}%)
            </span>
          )}
        </button>

        {/* Hitbox: Painel Direito — LIGHT */}
        <button
          id={OFFICE_HITBOXES.rightLight.id}
          type="button"
          disabled={isPowerOut || isCameraOpen}
          aria-label="Botão da Luz Direita"
          className={`office-hitbox office-btn-light${
            activeLight === 'RIGHT' && !isPowerOut ? ' is-light-on' : ''
          }${debugHitboxes ? ' is-debug' : ''}`}
          style={{
            left: `${OFFICE_HITBOXES.rightLight.leftPct}%`,
            top: `${OFFICE_HITBOXES.rightLight.topPct}%`,
            width: `${OFFICE_HITBOXES.rightLight.widthPct}%`,
            height: `${OFFICE_HITBOXES.rightLight.heightPct}%`,
            ['--debug-color' as string]: OFFICE_HITBOXES.rightLight.debugColor,
          }}
          onClick={() => toggleLight('RIGHT')}
        >
          <span className="office-btn-glow" aria-hidden="true" />
          {debugHitboxes && (
            <span className="hitbox-debug-tag hitbox-debug-tag-right">
              {OFFICE_HITBOXES.rightLight.label} ({OFFICE_HITBOXES.rightLight.leftPct}%,{' '}
              {OFFICE_HITBOXES.rightLight.topPct}%)
            </span>
          )}
        </button>

        {/* Hitbox Easter Egg: Pelúcia do Charmander no canto direito da mesa */}
        <button
          id={OFFICE_HITBOXES.charmanderHonk.id}
          type="button"
          disabled={isCameraOpen}
          aria-label="Pelúcia na mesa"
          className={`office-hitbox office-btn-honk${debugHitboxes ? ' is-debug' : ''}`}
          style={{
            left: `${OFFICE_HITBOXES.charmanderHonk.leftPct}%`,
            top: `${OFFICE_HITBOXES.charmanderHonk.topPct}%`,
            width: `${OFFICE_HITBOXES.charmanderHonk.widthPct}%`,
            height: `${OFFICE_HITBOXES.charmanderHonk.heightPct}%`,
            ['--debug-color' as string]: OFFICE_HITBOXES.charmanderHonk.debugColor,
          }}
          onClick={handleCharmanderHonk}
        >
          {debugHitboxes && (
            <span className="hitbox-debug-tag hitbox-debug-tag-right">
              {OFFICE_HITBOXES.charmanderHonk.label} (
              {OFFICE_HITBOXES.charmanderHonk.leftPct}%,{' '}
              {OFFICE_HITBOXES.charmanderHonk.topPct}%)
            </span>
          )}
        </button>
      </div>

      {/* =====================================================================
          2. Overlay do Monitor de Câmeras (Preparação para Fase 4)
         ===================================================================== */}
      {isCameraOpen && !isPowerOut && (
        <div
          id="camera-system-overlay"
          className="camera-system-overlay"
          aria-label="Monitor de Câmeras de Segurança"
        >
          <div className="camera-frame-border">
            <div className="camera-rec-indicator">
              <span className="camera-rec-dot" />
              <span>REC</span>
            </div>

            <div className="camera-placeholder-message">
              SISTEMA DE CÂMERAS (FASE 4) — Passe o mouse na barra inferior para fechar
            </div>
          </div>

          <StaticOverlay baseOpacity={0.22} />
        </div>
      )}

      {/* =====================================================================
          3. HUD Fiel ao FNAF 1 (Escondido automaticamente em 0% de energia)
         ===================================================================== */}
      {!isPowerOut && (
        <div id="office-hud" className="office-hud">
          {/* Indicador opcional do Modo de Calibração (Tecla H) */}
          {debugHitboxes && (
            <div id="hitbox-debug-banner" className="office-debug-banner">
              [CALIBRAÇÃO DE HITBOXES ATIVA — Pressione H para ocultar]
            </div>
          )}

          {/* Canto Superior Direito: Relógio e Noite Atual */}
          <div id="hud-clock-panel" className="office-hud-clock">
            <div id="hud-hour-text" className="office-clock-hour">
              {currentHour} AM
            </div>
            <div id="hud-night-text" className="office-clock-night">
              {nightLabel}
            </div>
          </div>

          {/* Canto Inferior Esquerdo: Power left + Usage Bars */}
          <div id="hud-power-panel" className="office-hud-power">
            <div id="hud-power-percent" className="office-power-text">
              Power left: {powerPercent}%
            </div>
            <div id="hud-usage-row" className="office-usage-row">
              <span className="office-usage-label">Usage:</span>
              <div
                className="office-usage-bars"
                aria-label={`Consumo atual: ${usageBars} de 5 barras`}
              >
                {USAGE_BAR_COLORS.map((barColor, idx) => {
                  const barNumber = idx + 1;
                  const isActive = barNumber <= usageBars;
                  return (
                    <span
                      key={barNumber}
                      className={`office-usage-bar${isActive ? ' is-active' : ''}`}
                      style={isActive ? { backgroundColor: barColor } : undefined}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Canto Inferior Central: Barra Clássica do Monitor de Câmeras (^ ^) */}
          <button
            id="camera-monitor-trigger"
            type="button"
            className={`camera-trigger-bar${isCameraOpen ? ' is-open' : ''}`}
            aria-label={
              isCameraOpen ? 'Fechar monitor de câmeras' : 'Abrir monitor de câmeras'
            }
            onMouseEnter={handleCameraBarMouseEnter}
            onMouseLeave={handleCameraBarMouseLeave}
            onClick={triggerMonitorFlip}
          >
            <span className="camera-trigger-chevrons" aria-hidden="true">
              <span>^</span>
              <span>^</span>
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
