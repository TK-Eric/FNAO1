import { useCallback, useEffect, useRef, useState } from 'react';
import { audioManager } from '../audio/audioManager';
import { BlipTransition } from '../components/BlipTransition';
import type { NightNumber } from '../types/game';

const NIGHT_NAMES_PT: Record<NightNumber, string> = {
  1: 'Primeira Noite',
  2: 'Segunda Noite',
  3: 'Terceira Noite',
  4: 'Quarta Noite',
  5: 'Quinta Noite',
  6: 'Sexta Noite',
  7: 'Noite Customizada',
};

const BLIP_DURATION_MS = 300;
const SILENT_HOLD_MS = 3000;
const TEXT_FADE_OUT_MS = 800;
const LOADING_CLOCK_MS = 1000;

type IntroPhase = 'BLIP' | 'HOLD' | 'FADE_TEXT' | 'CLOCK';

interface NightIntroScreenProps {
  night: NightNumber;
  onComplete: () => void;
}

/**
 * Tela clássica de Início da Noite (`GameState.NIGHT_INTRO` — Fase 2):
 * 1. Dispara `BlipTransition` (~300ms) com som de blip/estática sobre fundo preto.
 * 2. Revela imediatamente `12 AM` + `Primeira Noite`..`Quinta Noite` fixos em silêncio por 3.0s.
 * 3. Faz fade-out curto do texto (~0.8s) para preto absoluto.
 * 4. Exibe o ícone minimalista retrô de relógio piscando no canto inferior direito (~1.0s).
 * 5. Avança automaticamente para `GameState.OFFICE`.
 */
export function NightIntroScreen({ night, onComplete }: NightIntroScreenProps) {
  const [phase, setPhase] = useState<IntroPhase>('BLIP');
  const timersRef = useRef<Set<number>>(new Set());
  const mountedRef = useRef<boolean>(true);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const scheduleTimer = useCallback((callback: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      if (mountedRef.current) {
        callback();
      }
    }, delayMs);
    timersRef.current.add(id);
    return id;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const activeTimers = timersRef.current;

    // Garante silêncio absoluto da música de menu/estática ao iniciar a noite
    audioManager.stopTitleAmbience();

    return () => {
      mountedRef.current = false;
      for (const id of activeTimers) {
        window.clearTimeout(id);
      }
      activeTimers.clear();
    };
  }, []);

  const handleBlipComplete = useCallback(() => {
    if (!mountedRef.current) return;
    setPhase('HOLD');

    // Permanece fixo em silêncio tenso por 3.0s
    scheduleTimer(() => {
      setPhase('FADE_TEXT');

      // Após o fade-out do texto (~0.8s), exibe o ícone de relógio de loading no canto inferior direito (~1.0s)
      scheduleTimer(() => {
        setPhase('CLOCK');

        scheduleTimer(() => {
          onCompleteRef.current();
        }, LOADING_CLOCK_MS);
      }, TEXT_FADE_OUT_MS);
    }, SILENT_HOLD_MS);
  }, [scheduleTimer]);

  const nightLabel = NIGHT_NAMES_PT[night] ?? `Night ${night}`;
  const showCenterText = phase === 'BLIP' || phase === 'HOLD' || phase === 'FADE_TEXT';

  return (
    <section
      id="night-intro-screen"
      className="night-intro-screen"
      aria-label={`Início da noite: 12 AM — ${nightLabel}`}
    >
      {/* Texto central já posicionado por trás do flash do BlipTransition */}
      {showCenterText && (
        <div
          id="night-intro-text"
          className={`night-intro-center${phase === 'FADE_TEXT' ? ' is-fading-out' : ''}`}
        >
          <h1 className="night-intro-time">12 AM</h1>
          <p id="night-intro-label" className="night-intro-ordinal">
            {nightLabel}
          </p>
        </div>
      )}

      {/* Ícone minimalista branco de relógio retrô (loading clássico do FNAF 1) */}
      {phase === 'CLOCK' && (
        <div
          id="night-intro-loading-clock"
          className="night-intro-clock"
          aria-label="Carregando escritório"
        >
          <svg
            width="42"
            height="42"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            shapeRendering="crispEdges"
          >
            {/* Moldura pixel/retrô minimalista branca */}
            <rect x="7" y="2" width="10" height="2" fill="#ffffff" />
            <rect x="7" y="20" width="10" height="2" fill="#ffffff" />
            <rect x="2" y="7" width="2" height="10" fill="#ffffff" />
            <rect x="20" y="7" width="2" height="10" fill="#ffffff" />
            <rect x="4" y="4" width="3" height="3" fill="#ffffff" />
            <rect x="17" y="4" width="3" height="3" fill="#ffffff" />
            <rect x="4" y="17" width="3" height="3" fill="#ffffff" />
            <rect x="17" y="17" width="3" height="3" fill="#ffffff" />
            {/* Ponteiros marcando 12:15 estilo ícone clássico */}
            <rect x="11" y="6" width="2" height="7" fill="#ffffff" />
            <rect x="12" y="11" width="5" height="2" fill="#ffffff" />
          </svg>
        </div>
      )}

      {/* Flash inicial rápido de troca de canal/estática (~300ms) */}
      {phase === 'BLIP' && (
        <BlipTransition durationMs={BLIP_DURATION_MS} onComplete={handleBlipComplete} />
      )}
    </section>
  );
}
