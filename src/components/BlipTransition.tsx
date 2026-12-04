import { memo, useEffect, useRef } from 'react';
import { audioManager } from '../audio/audioManager';

interface BlipTransitionProps {
  /** Duração total do flash de troca de canal/estática em ms (padrão fiel ao FNAF 1: 300ms) */
  durationMs?: number;
  /** Callback disparado exatamente quando o flash termina */
  onComplete?: () => void;
}

interface HorizontalBar {
  y: number;
  h: number;
  alpha: number;
  lum: number;
  offsetX: number;
  width: number;
}

const CANVAS_W = 640;
const CANVAS_H = 360;
const GRAIN_W = 320;
const GRAIN_H = 180;

/**
 * Transição clássica de Blip/Estática do FNAF 1 (estilo objeto ativo "Blip" do Clickteam Fusion):
 * Flash rápido (~300ms) de barras horizontais brancas/cinzas distorcidas + estática pesada em Canvas,
 * sincronizado com `public/assets/audio/blip.mp3` (ou fallback procedural Web Audio API).
 */
export const BlipTransition = memo(function BlipTransition({
  durationMs = 300,
  onComplete,
}: BlipTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    // Dispara o áudio curto de blip/estática sincronizado com o início visual
    audioManager.playBlipTransition(durationMs);

    // Offscreen para granulação grossa de alta intensidade
    const grainCanvas = document.createElement('canvas');
    grainCanvas.width = GRAIN_W;
    grainCanvas.height = GRAIN_H;
    const gctx = grainCanvas.getContext('2d');
    const grainData = gctx ? gctx.createImageData(GRAIN_W, GRAIN_H) : null;
    const grainBuf32 = grainData ? new Uint32Array(grainData.data.buffer) : null;

    let seed = ((Date.now() & 0xffffffff) ^ 0x9e3779b9) >>> 0;
    if (seed === 0) seed = 0x12345678;

    const fastRand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return seed >>> 0;
    };

    const generateBars = (progress: number): HorizontalBar[] => {
      const count = progress > 0.8 ? 3 : 6 + (fastRand() % 5);
      const list: HorizontalBar[] = [];
      for (let i = 0; i < count; i++) {
        const fullWidth = (fastRand() & 3) !== 0;
        const h =
          progress > 0.82
            ? 2 + (fastRand() % 8)
            : 4 + (fastRand() % 36);
        const y = fastRand() % Math.max(1, CANVAS_H - h);
        const lum = 185 + (fastRand() % 71); // 185..255 (cinza claro a branco puro)
        const alpha = 0.55 + ((fastRand() & 0xff) / 255) * 0.42;
        const offsetX = fullWidth ? 0 : (fastRand() % 110) - 20;
        const width = fullWidth
          ? CANVAS_W
          : Math.floor(CANVAS_W * (0.55 + ((fastRand() & 0xff) / 255) * 0.45));
        list.push({ y, h, alpha, lum, offsetX, width });
      }
      return list;
    };

    const regenerateGrain = () => {
      if (!gctx || !grainData || !grainBuf32) return;
      for (let i = 0; i < grainBuf32.length; i++) {
        const r = fastRand();
        const raw = r & 0xff;
        const lum = raw > 165 ? 250 : raw < 80 ? 18 : raw;
        const alpha = 155 + ((r >>> 8) % 100);
        grainBuf32[i] = (alpha << 24) | (lum << 16) | (lum << 8) | lum;
      }
      gctx.putImageData(grainData, 0, 0);
    };

    const startTime = performance.now();
    const stepIntervalMs = 34; // ~30 FPS igual à animação por frames do Clickteam Fusion
    let lastStepIndex = -1;
    let currentBars = generateBars(0);
    regenerateGrain();

    let rafId = 0;
    let completed = false;

    const finish = () => {
      if (completed) return;
      completed = true;
      onCompleteRef.current?.();
    };

    const render = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed >= durationMs) {
        ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
        finish();
        return;
      }

      const progress = elapsed / durationMs;
      const stepIndex = Math.floor(elapsed / stepIntervalMs);

      if (stepIndex !== lastStepIndex) {
        lastStepIndex = stepIndex;
        currentBars = generateBars(progress);
        regenerateGrain();
      }

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // Fundo preto denso com ruído pesado de TV fora de sintonia
      ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      if (gctx) {
        ctx.save();
        ctx.globalAlpha = progress < 0.18 ? 0.95 : 0.72 * (1 - progress * 0.35);
        ctx.drawImage(grainCanvas, 0, 0, CANVAS_W, CANVAS_H);
        ctx.restore();
      }

      // Flash inicial agudo de tubo CRT nos primeiros ~45ms
      if (elapsed < 45) {
        ctx.fillStyle = 'rgba(245, 245, 245, 0.78)';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // Barras horizontais brancas/cinzas distorcidas estilo FNAF 1 Blip
      for (const bar of currentBars) {
        ctx.fillStyle = `rgba(${bar.lum}, ${bar.lum}, ${bar.lum}, ${bar.alpha.toFixed(3)})`;
        ctx.fillRect(bar.offsetX, bar.y, bar.width, bar.h);

        // Linha central hiper-brilhante dentro da barra
        if (bar.h >= 6) {
          const coreY = bar.y + Math.floor(bar.h * 0.45);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.fillRect(0, coreY, CANVAS_W, Math.max(1, Math.floor(bar.h * 0.22)));
        }
      }

      // Scanlines escuras finas para manter textura autêntica de monitor CRT
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      for (let y = 0; y < CANVAS_H; y += 2) {
        ctx.fillRect(0, y, CANVAS_W, 1);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    // Fallback de segurança caso a aba perca foco durante a animação curta
    const safetyTimer = window.setTimeout(finish, durationMs + 60);

    return () => {
      completed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
    };
  }, [durationMs]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      className="blip-transition-canvas"
      aria-hidden="true"
    />
  );
});
