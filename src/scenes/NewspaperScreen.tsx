import { useCallback, useEffect, useRef, useState } from 'react';
import { audioManager } from '../audio/audioManager';

/**
 * Caminhos candidatos para a imagem do jornal em `public/assets/images/`.
 */
const NEWSPAPER_CANDIDATES = [
  '/assets/images/newspaper.jpg',
  '/assets/images/newspaper.png',
] as const;

const FADE_IN_MS = 2000;
const HOLD_VISIBLE_MS = 6000;
const FADE_OUT_MS = 2000;
const TOTAL_TIMELINE_MS = FADE_IN_MS + HOLD_VISIBLE_MS + FADE_OUT_MS;
const SKIP_UNLOCK_MS = 1500;
const SKIP_FADE_OUT_MS = 450;

function easeInOutSine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * clamped) - 1) / 2;
}

interface NewspaperScreenProps {
  onComplete: () => void;
}

/**
 * Cena completa do Jornal (`GameState.NEWSPAPER` — Fase 2):
 * - Fade-in lento do preto absoluto em ~2.0s.
 * - Exibição plena por ~6.0s (com skip liberado após 1.5s via clique, Enter ou Espaço).
 * - Fade-out lento de volta ao preto em ~2.0s sincronizado com o fade-out da música do menu.
 */
export function NewspaperScreen({ onComplete }: NewspaperScreenProps) {
  const [candidateIndex, setCandidateIndex] = useState<number>(0);

  const layerRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const activeImageSrc =
    candidateIndex < NEWSPAPER_CANDIDATES.length
      ? NEWSPAPER_CANDIDATES[candidateIndex]
      : null;

  const handleImageError = useCallback(() => {
    setCandidateIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    // Garante que a música do menu continue tocando durante o jornal (sem o chiado da Title Screen)
    audioManager.stopTitleStatic();
    audioManager.startMenuTheme();

    const startTime = performance.now();
    let rafId = 0;
    let finished = false;
    let audioFadeStarted = false;
    let currentOpacity = 0;

    // Estado de skip antecipado (após 1.5s)
    let skipTriggeredAt: number | null = null;
    let skipInitialOpacity = 0;

    const completeOnce = () => {
      if (finished) return;
      finished = true;
      audioManager.stopMenuTheme();
      onCompleteRef.current();
    };

    const requestEarlySkip = () => {
      if (finished || skipTriggeredAt !== null) return;
      const now = performance.now();
      const elapsed = now - startTime;

      // Permite pular somente após os primeiros 1.5s
      if (elapsed < SKIP_UNLOCK_MS) return;

      // Se já estiver nos últimos 450ms do fade-out natural, deixa concluir suavemente
      if (elapsed >= TOTAL_TIMELINE_MS - SKIP_FADE_OUT_MS) return;

      skipTriggeredAt = now;
      skipInitialOpacity = currentOpacity;
      audioFadeStarted = true;
      audioManager.fadeOutMenuTheme(SKIP_FADE_OUT_MS);
    };

    const tick = (now: number) => {
      if (finished) return;

      if (skipTriggeredAt !== null) {
        const skipElapsed = now - skipTriggeredAt;
        const progress = Math.min(1, skipElapsed / SKIP_FADE_OUT_MS);
        currentOpacity = skipInitialOpacity * (1 - easeInOutSine(progress));

        if (layerRef.current) {
          layerRef.current.style.opacity = currentOpacity.toFixed(4);
        }

        if (progress >= 1) {
          completeOnce();
          return;
        }

        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const elapsed = now - startTime;

      if (elapsed < FADE_IN_MS) {
        // Fase 1: Fade-in lento (0.0s -> 2.0s)
        currentOpacity = easeInOutSine(elapsed / FADE_IN_MS);
      } else if (elapsed < FADE_IN_MS + HOLD_VISIBLE_MS) {
        // Fase 2: Leitura totalmente visível (2.0s -> 8.0s)
        currentOpacity = 1;
      } else if (elapsed < TOTAL_TIMELINE_MS) {
        // Fase 3: Fade-out lento sincronizado com a música (8.0s -> 10.0s)
        if (!audioFadeStarted) {
          audioFadeStarted = true;
          audioManager.fadeOutMenuTheme(FADE_OUT_MS);
        }
        const fadeOutElapsed = elapsed - (FADE_IN_MS + HOLD_VISIBLE_MS);
        currentOpacity = 1 - easeInOutSine(fadeOutElapsed / FADE_OUT_MS);
      } else {
        currentOpacity = 0;
        if (layerRef.current) {
          layerRef.current.style.opacity = '0';
        }
        completeOnce();
        return;
      }

      if (layerRef.current) {
        layerRef.current.style.opacity = currentOpacity.toFixed(4);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        requestEarlySkip();
      }
    };

    const handlePointerDown = () => {
      requestEarlySkip();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      finished = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
      audioManager.stopMenuTheme();
    };
  }, []);

  return (
    <section
      id="newspaper-screen"
      className="newspaper-screen"
      aria-label="Anúncio do jornal Contrata-se"
    >
      <div ref={layerRef} className="newspaper-fade-layer" style={{ opacity: 0 }}>
        {activeImageSrc ? (
          <img
            src={activeImageSrc}
            alt="Recorte de jornal: Contrata-se vigia noturno"
            className="newspaper-image"
            draggable={false}
            onError={handleImageError}
          />
        ) : (
          <div className="newspaper-fallback">
            <div className="newspaper-fallback-card">
              <h1 className="newspaper-fallback-heading">CONTRATA-SE</h1>
              <p className="newspaper-fallback-sub">Vigia Noturno — 12 AM às 6 AM</p>
              <p className="newspaper-fallback-body">
                Monitorar câmeras de segurança e zelar pela integridade do local durante o
                período noturno.
              </p>
            </div>
          </div>
        )}
        <div className="newspaper-vignette" aria-hidden="true" />
      </div>
    </section>
  );
}
