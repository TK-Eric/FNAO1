import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  CAMERA_MAP_BY_ID,
  CAMERA_NODES,
  ENABLE_CAMERA_TEST_CONTROLS,
} from '../config/cameras';
import { GAME_STAGE_HEIGHT, GAME_STAGE_WIDTH, type CameraId } from '../types/game';
import { BlipTransition } from './BlipTransition';
import { StaticOverlay } from './StaticOverlay';

const AUTO_PAN_SPEED_PX_SEC = 42;
const AUTO_PAN_PAUSE_SEC = 1.55;

interface CameraMonitorProps {
  activeCameraId: CameraId;
  odirleiLocation: CameraId | null;
  signalGlitchActive: boolean;
  onSelectCamera: (camId: CameraId) => void;
  onCycleOdirleiTest: () => void;
}

/**
 * Sistema completo de Monitoramento de Câmeras (Fase 4 — fiel ao FNAF 1):
 * - Pan horizontal automático lento da lente de segurança (`useRef` + `requestAnimationFrame`).
 * - Flash clássico de `BlipTransition` ao abrir o monitor ou trocar de câmera no minimapa.
 * - Minimapa arquitetônico interativo da Escola SENAI com indicador `YOU` e botões `CAM 01`..`CAM 04`.
 * - Alternância instantânea entre sala vazia e sala com Odirlei + interferência de sinal.
 */
export const CameraMonitor = memo(function CameraMonitor({
  activeCameraId,
  odirleiLocation,
  signalGlitchActive,
  onSelectCamera,
  onCycleOdirleiTest,
}: CameraMonitorProps) {
  // Chave incremental para disparar BlipTransition ao abrir e a cada clique em câmera
  const [blipTriggerKey, setBlipTriggerKey] = useState<number>(1);
  const [blipPlaying, setBlipPlaying] = useState<boolean>(true);
  const [feedImageFailed, setFeedImageFailed] = useState<boolean>(false);

  const feedPanRef = useRef<HTMLDivElement | null>(null);
  const panOffsetRef = useRef<number>(0);
  const panDirectionRef = useRef<1 | -1>(-1);
  const pauseTimerRef = useRef<number>(0);

  const activeNode = CAMERA_MAP_BY_ID[activeCameraId];
  const isOdirleiHere = odirleiLocation === activeCameraId;
  const activeFeedSrc = isOdirleiHere ? activeNode.odirleiSrc : activeNode.emptySrc;

  const maxHorizontalTravel = Math.max(0, activeNode.feedWidth - GAME_STAGE_WIDTH);
  const verticalTopPx =
    activeNode.verticalAlign === 'bottom'
      ? GAME_STAGE_HEIGHT - activeNode.feedHeight
      : Math.round((GAME_STAGE_HEIGHT - activeNode.feedHeight) / 2);

  // Reseta erro de imagem ao trocar de câmera
  useEffect(() => {
    setFeedImageFailed(false);
  }, [activeFeedSrc]);

  // Movimento panorâmico automático lento da câmera de segurança (esquerda <-> pausa <-> direita)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    // Inicia centralizado/levemente deslocado e varre suavemente os cantos da sala
    panOffsetRef.current = Math.min(0, Math.max(-maxHorizontalTravel, panOffsetRef.current));
    if (feedPanRef.current) {
      feedPanRef.current.style.transform = `translate3d(${panOffsetRef.current.toFixed(2)}px, 0, 0)`;
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (maxHorizontalTravel > 0) {
        if (pauseTimerRef.current > 0) {
          pauseTimerRef.current -= dt;
        } else {
          const next =
            panOffsetRef.current + panDirectionRef.current * AUTO_PAN_SPEED_PX_SEC * dt;

          if (next <= -maxHorizontalTravel) {
            panOffsetRef.current = -maxHorizontalTravel;
            panDirectionRef.current = 1;
            pauseTimerRef.current = AUTO_PAN_PAUSE_SEC;
          } else if (next >= 0) {
            panOffsetRef.current = 0;
            panDirectionRef.current = -1;
            pauseTimerRef.current = AUTO_PAN_PAUSE_SEC;
          } else {
            panOffsetRef.current = next;
          }

          if (feedPanRef.current) {
            feedPanRef.current.style.transform = `translate3d(${panOffsetRef.current.toFixed(2)}px, 0, 0)`;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [maxHorizontalTravel]);

  const handleCameraButtonClick = useCallback(
    (camId: CameraId) => {
      onSelectCamera(camId);
      setBlipTriggerKey((prev) => prev + 1);
      setBlipPlaying(true);
    },
    [onSelectCamera]
  );

  const handleBlipFinished = useCallback(() => {
    setBlipPlaying(false);
  }, []);

  const odirleiStatusLabel = odirleiLocation
    ? `${CAMERA_MAP_BY_ID[odirleiLocation].code} (${CAMERA_MAP_BY_ID[odirleiLocation].label})`
    : 'Oculto';

  return (
    <div
      id="camera-system-overlay"
      className="camera-system-overlay"
      aria-label={`Monitor de Câmeras — ${activeNode.code}: ${activeNode.label}`}
    >
      {/* 1. Feed da Câmera Ativa com Pan Automático Lento */}
      <div className="camera-feed-viewport">
        <div
          ref={feedPanRef}
          className={`camera-feed-pan-layer${signalGlitchActive ? ' is-garbled' : ''}`}
          style={{
            width: `${activeNode.feedWidth}px`,
            height: `${activeNode.feedHeight}px`,
            top: `${verticalTopPx}px`,
          }}
        >
          {!feedImageFailed ? (
            <img
              id="camera-active-feed-img"
              src={activeFeedSrc}
              alt={`${activeNode.label}${isOdirleiHere ? ' (Presença detectada)' : ''}`}
              className="camera-feed-img"
              draggable={false}
              onError={() => setFeedImageFailed(true)}
            />
          ) : (
            <div className="camera-feed-disabled">SINAL DE VÍDEO INDISPONÍVEL</div>
          )}
        </div>

        {/* Vinheta noturna de lente CCTV */}
        <div className="camera-cctv-vignette" aria-hidden="true" />
      </div>

      {/* 2. Moldura Branca Clássica, Indicador REC e Minimapa Interativo SENAI */}
      <div className="camera-frame-border">
        <div className="camera-top-left-cluster">
          <div className="camera-rec-indicator" aria-hidden="true">
            <span className="camera-rec-dot" />
          </div>

          {ENABLE_CAMERA_TEST_CONTROLS && (
            <button
              id="btn-cycle-odirlei-cam"
              type="button"
              className="camera-test-odirlei-btn"
              onClick={onCycleOdirleiTest}
              title="Alternar sala do Odirlei para testar todos os cenários (Atalho: Tecla O)"
            >
              Odirlei: {odirleiStatusLabel} [O]
            </button>
          )}
        </div>

        {/* Bloco Inferior Direito: Nome da Sala + Planta Baixa Interativa da Escola SENAI */}
        <div id="camera-minimap-panel" className="camera-minimap-panel">
          <div id="camera-room-title" className="camera-room-title">
            {activeNode.label}
          </div>

          <div className="camera-minimap-stage">
            <svg
              className="camera-minimap-svg"
              viewBox="0 0 340 260"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              {/* CAM 01: Coworking / Pátio Central */}
              <rect
                x="56"
                y="14"
                width="164"
                height="74"
                stroke="#ffffff"
                strokeWidth="2.5"
                fill="rgba(0, 0, 0, 0.42)"
              />

              {/* Conexão Coworking -> Cozinha */}
              <rect x="220" y="42" width="14" height="16" fill="rgba(0,0,0,0.42)" />
              <line x1="220" y1="42" x2="234" y2="42" stroke="#ffffff" strokeWidth="2.5" />
              <line x1="220" y1="58" x2="234" y2="58" stroke="#ffffff" strokeWidth="2.5" />

              {/* CAM 02: Cozinha */}
              <rect
                x="234"
                y="24"
                width="94"
                height="62"
                stroke="#ffffff"
                strokeWidth="2.5"
                fill="rgba(0, 0, 0, 0.42)"
              />

              {/* Passagem para Banheiros */}
              <line x1="268" y1="86" x2="268" y2="112" stroke="#ffffff" strokeWidth="2.5" />
              <line x1="286" y1="86" x2="286" y2="112" stroke="#ffffff" strokeWidth="2.5" />

              {/* CAM 03: Banheiros */}
              <rect
                x="238"
                y="112"
                width="90"
                height="72"
                stroke="#ffffff"
                strokeWidth="2.5"
                fill="rgba(0, 0, 0, 0.42)"
              />

              {/* CAM 04: Corredor Esquerdo (liga Coworking à Porta Esquerda do Escritório) */}
              <rect
                x="44"
                y="88"
                width="48"
                height="148"
                stroke="#ffffff"
                strokeWidth="2.5"
                fill="rgba(0, 0, 0, 0.42)"
              />
              {/* Abertura Corredor Esq -> Escritório */}
              <line x1="92" y1="208" x2="112" y2="208" stroke="#ffffff" strokeWidth="2.5" />
              <line x1="92" y1="224" x2="112" y2="224" stroke="#ffffff" strokeWidth="2.5" />

              {/* Ala Direita tracejada (reservada para expansão futura de salas) */}
              <rect
                x="192"
                y="88"
                width="34"
                height="148"
                stroke="rgba(255, 255, 255, 0.32)"
                strokeWidth="2"
                strokeDasharray="5 4"
                fill="rgba(0, 0, 0, 0.2)"
              />
              <line
                x1="176"
                y1="208"
                x2="192"
                y2="208"
                stroke="rgba(255, 255, 255, 0.35)"
                strokeWidth="2"
              />
              <line
                x1="176"
                y1="224"
                x2="192"
                y2="224"
                stroke="rgba(255, 255, 255, 0.35)"
                strokeWidth="2"
              />

              {/* Escritório de Segurança Central Inferior (YOU) */}
              <rect
                x="112"
                y="186"
                width="64"
                height="58"
                stroke="#ffffff"
                strokeWidth="2.5"
                fill="rgba(0, 0, 0, 0.55)"
              />
              <circle cx="144" cy="208" r="5" fill="#ffffff" />
              <text
                x="144"
                y="232"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="14"
                fontFamily="monospace"
              >
                YOU
              </text>
            </svg>

            {/* Botões clicáveis de câmera (CAM 01 .. CAM 04) */}
            {CAMERA_NODES.map((node) => {
              const isSelected = node.id === activeCameraId;
              const [camPrefix, camNum] = node.code.split(' ');
              return (
                <button
                  key={node.id}
                  id={`cam-btn-${node.id}`}
                  type="button"
                  onClick={() => handleCameraButtonClick(node.id)}
                  className={`camera-map-node-btn${isSelected ? ' is-selected' : ''}`}
                  style={{
                    left: `${node.mapLeftPct}%`,
                    top: `${node.mapTopPct}%`,
                  }}
                  aria-label={`Selecionar ${node.code} — ${node.label}`}
                  aria-pressed={isSelected}
                >
                  <span className="cam-btn-prefix">{camPrefix}</span>
                  <span className="cam-btn-num">{camNum}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Estática contínua CCTV (intensificada caso Odirlei se mova na câmera) */}
      <StaticOverlay
        burstActive={signalGlitchActive}
        baseOpacity={0.18}
      />

      {/* 4. Flash rápido de troca de canal ao abrir o monitor ou trocar de câmera */}
      {blipPlaying && (
        <BlipTransition
          key={blipTriggerKey}
          durationMs={220}
          onComplete={handleBlipFinished}
        />
      )}
    </div>
  );
});
