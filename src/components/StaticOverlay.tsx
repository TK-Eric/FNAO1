import { memo, useEffect, useRef, type RefObject } from 'react';

interface StaticOverlayProps {
  /** Dispara um pico intenso de estática em tela cheia (ex: transição New Game / Continue) */
  burstActive?: boolean;
  /** Opacidade base da granulação em estado normal (0 a 1) */
  baseOpacity?: number;
  /** Referência mutável opcional para impulsionar interferência durante twitches sem re-render */
  glitchBoostRef?: RefObject<number>;
}

interface TrackingBar {
  y: number;
  height: number;
  speedY: number;
  alpha: number;
  tearLines: number;
}

const CANVAS_W = 640;
const CANVAS_H = 360;
const NOISE_W = 320;
const NOISE_H = 180;
const PREBAKED_NOISE_FRAMES = 10;

/**
 * Gera frames de ruído monocromático retrô (estilo FNAF 1 / Clickteam Fusion)
 * uma única vez em memória para manter 60 FPS cravados em desktop e mobile.
 */
function createNoiseFrames(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  let seed = 0x6d2b79f5;

  const fastRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed >>> 0;
  };

  for (let f = 0; f < PREBAKED_NOISE_FRAMES; f++) {
    const offscreen = document.createElement('canvas');
    offscreen.width = NOISE_W;
    offscreen.height = NOISE_H;
    const octx = offscreen.getContext('2d');
    if (!octx) continue;

    const imgData = octx.createImageData(NOISE_W, NOISE_H);
    const buf32 = new Uint32Array(imgData.data.buffer);

    for (let i = 0; i < buf32.length; i++) {
      const r = fastRand();
      // Contraste alto estilo estática de câmera analógica do FNAF 1
      const raw = r & 0xff;
      const lum = raw > 195 ? 245 : raw < 65 ? 12 : raw;
      const alpha = (r >>> 8) & 0xff;
      const clampedAlpha = alpha < 45 ? 70 : alpha;
      buf32[i] = (clampedAlpha << 24) | (lum << 16) | (lum << 8) | lum;
    }

    octx.putImageData(imgData, 0, 0);
    frames.push(offscreen);
  }

  return frames;
}

function createScanlineOverlay(): HTMLCanvasElement {
  const offscreen = document.createElement('canvas');
  offscreen.width = 4;
  offscreen.height = CANVAS_H;
  const octx = offscreen.getContext('2d');
  if (!octx) return offscreen;

  for (let y = 0; y < CANVAS_H; y += 2) {
    octx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    octx.fillRect(0, y, 4, 1);
    octx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    octx.fillRect(0, y + 1, 4, 1);
  }

  return offscreen;
}

/**
 * Componente Canvas independente para renderização contínua de estática TV/VHS,
 * scanlines horizontais e barras irregulares de interferência vertical sem re-renderizar o React.
 */
export const StaticOverlay = memo(function StaticOverlay({
  burstActive = false,
  baseOpacity = 0.13,
  glitchBoostRef,
}: StaticOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const burstRef = useRef<boolean>(burstActive);
  const baseOpacityRef = useRef<number>(baseOpacity);

  burstRef.current = burstActive;
  baseOpacityRef.current = baseOpacity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;

    const noiseFrames = createNoiseFrames();
    const scanlineCanvas = createScanlineOverlay();

    let rafId = 0;
    let lastTime = performance.now();
    let grainAccumulator = 0;
    let currentNoiseIdx = 0;
    let flipX = false;
    let flipY = false;
    let dynamicGrainAlpha = baseOpacityRef.current;

    // Barras de interferência VHS que deslizam verticalmente em intervalos irregulares
    const bars: TrackingBar[] = [
      {
        y: Math.random() * CANVAS_H,
        height: 16 + Math.random() * 22,
        speedY: 38 + Math.random() * 35,
        alpha: 0.11,
        tearLines: 2,
      },
    ];

    let nextIrregularBarTimer = 0.9 + Math.random() * 2.4;

    const spawnIrregularBar = (intense = false) => {
      if (bars.length >= 4) return;
      const goingDown = Math.random() > 0.22;
      const height = intense
        ? 22 + Math.random() * 44
        : 6 + Math.random() * 28;
      bars.push({
        y: goingDown ? -height : CANVAS_H + height,
        height,
        speedY: (goingDown ? 1 : -1) * (intense ? 150 + Math.random() * 190 : 52 + Math.random() * 115),
        alpha: intense ? 0.26 + Math.random() * 0.18 : 0.09 + Math.random() * 0.14,
        tearLines: intense ? 4 : 1 + Math.floor(Math.random() * 3),
      });
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const isBurst = burstRef.current;
      const externalBoost = glitchBoostRef?.current ?? 0;

      // Cadência clássica ~28 FPS para o grão (estética autêntica Clickteam Fusion)
      const grainStep = isBurst ? 1 / 55 : 1 / 28;
      grainAccumulator += dt;
      if (grainAccumulator >= grainStep && noiseFrames.length > 0) {
        grainAccumulator = 0;
        let nextIdx = Math.floor(Math.random() * noiseFrames.length);
        if (nextIdx === currentNoiseIdx) {
          nextIdx = (nextIdx + 1) % noiseFrames.length;
        }
        currentNoiseIdx = nextIdx;
        flipX = Math.random() > 0.5;
        flipY = Math.random() > 0.5;

        // Oscilação sutil da opacidade da estática igual ao Random() do FNAF 1
        const jitter = (Math.random() - 0.45) * 0.05;
        dynamicGrainAlpha = Math.max(
          0.06,
          Math.min(0.96, baseOpacityRef.current + jitter + externalBoost * 0.24)
        );
      }

      // Controle de spawn irregular de barras de interferência VHS
      nextIrregularBarTimer -= dt;
      if (nextIrregularBarTimer <= 0) {
        spawnIrregularBar(Math.random() > 0.78);
        nextIrregularBarTimer = 0.85 + Math.random() * 3.4;
      }

      if (externalBoost > 0.5 && bars.length < 3 && Math.random() > 0.65) {
        spawnIrregularBar(true);
      }

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // 1. Camada de Granulação de TV Analógica
      const activeNoise = noiseFrames[currentNoiseIdx];
      if (activeNoise) {
        ctx.save();
        ctx.globalAlpha = isBurst ? 0.9 + Math.random() * 0.09 : dynamicGrainAlpha;
        ctx.translate(flipX ? CANVAS_W : 0, flipY ? CANVAS_H : 0);
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        ctx.drawImage(activeNoise, 0, 0, CANVAS_W, CANVAS_H);
        ctx.restore();
      }

      // 2. Barras Horizontais de Interferência VHS Deslizantes
      for (let i = bars.length - 1; i >= 0; i--) {
        const bar = bars[i];
        bar.y += bar.speedY * dt * (isBurst ? 2.4 : 1);

        // Mantém a primeira barra sutil em ciclo contínuo lento; remove as extras quando saem da tela
        if (i === 0) {
          if (bar.y > CANVAS_H + 30) {
            bar.y = -bar.height - 20;
            bar.height = 14 + Math.random() * 24;
            bar.speedY = 34 + Math.random() * 38;
          }
        } else if (bar.y > CANVAS_H + 70 || bar.y < -70) {
          bars.splice(i, 1);
          continue;
        }

        const barAlpha = isBurst ? Math.min(0.65, bar.alpha * 2.5) : bar.alpha + externalBoost * 0.12;
        const grad = ctx.createLinearGradient(0, bar.y, 0, bar.y + bar.height);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.35, `rgba(235, 235, 235, ${barAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(255, 255, 255, ${(barAlpha * 1.25).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.fillStyle = grad;
        ctx.fillRect(0, bar.y, CANVAS_W, bar.height);

        // Micro-riscos horizontais brancos ("tracking snow tears") dentro da barra
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, barAlpha * 2.1).toFixed(3)})`;
        for (let t = 0; t < bar.tearLines; t++) {
          const lineY = Math.floor(bar.y + Math.random() * bar.height);
          const lineX = Math.floor(Math.random() * (CANVAS_W * 0.45));
          const lineW = Math.floor(CANVAS_W * (0.35 + Math.random() * 0.65));
          ctx.fillRect(lineX, lineY, lineW, 1);
        }
      }

      // 3. No modo Burst (transição de cena), adiciona rasgos densos extras estilo corte de câmera FNAF
      if (isBurst) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
        for (let k = 0; k < 7; k++) {
          const ry = Math.floor(Math.random() * CANVAS_H);
          const rh = 1 + Math.floor(Math.random() * 5);
          ctx.fillRect(0, ry, CANVAS_W, rh);
        }
      }

      // 4. Scanlines Horizontais Sutis em toda a tela
      ctx.save();
      ctx.globalAlpha = isBurst ? 0.65 : 0.52;
      ctx.drawImage(scanlineCanvas, 0, 0, CANVAS_W, CANVAS_H);
      ctx.restore();

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [glitchBoostRef]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      className={`static-overlay-canvas${burstActive ? ' is-burst' : ''}`}
      aria-hidden="true"
    />
  );
});
