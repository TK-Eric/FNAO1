import { useCallback, useEffect, useState } from 'react';
import { audioManager } from '../audio/audioManager';
import { INITIAL_TEST_NIGHT } from '../hooks/useSaveSystem';
import { StaticOverlay } from '../components/StaticOverlay';
import { GameState, type NightNumber } from '../types/game';

interface StatePlaceholderProps {
  gameState: GameState;
  currentNight: NightNumber;
  onReturnToTitle: () => void;
  onResetTestSave: () => void;
}

const ORDINAL_NIGHT_LABELS: Record<NightNumber, string> = {
  1: '1st Night',
  2: '2nd Night',
  3: '3rd Night',
  4: '4th Night',
  5: '5th Night',
  6: '6th Night',
  7: 'Custom Night',
};

/**
 * Cena placeholder simples para validar as transições da Fase 1 (`NEWSPAPER` e `NIGHT_INTRO`),
 * mantendo a estética retrô 16:9 do FNAF 1 e preparando o gancho para a Fase 2.
 */
export function StatePlaceholder({
  gameState,
  currentNight,
  onReturnToTitle,
  onResetTestSave,
}: StatePlaceholderProps) {
  const [returning, setReturning] = useState(false);

  const handleBack = useCallback(() => {
    if (returning) return;
    setReturning(true);
    audioManager.playStaticBurst(280);
    window.setTimeout(() => {
      onReturnToTitle();
    }, 280);
  }, [onReturnToTitle, returning]);

  const handleResetAndBack = useCallback(() => {
    if (returning) return;
    onResetTestSave();
    setReturning(true);
    audioManager.playStaticBurst(280);
    window.setTimeout(() => {
      onReturnToTitle();
    }, 280);
  }, [onResetTestSave, onReturnToTitle, returning]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Backspace') {
        event.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBack]);

  return (
    <section
      id="state-placeholder-screen"
      className="placeholder-screen"
      aria-label={`Cena placeholder do estado ${gameState}`}
    >
      <div className="placeholder-content">
        <div className="placeholder-badge">ESTADO ATIVO: {gameState}</div>

        {gameState === GameState.NEWSPAPER ? (
          <div className="placeholder-center-block">
            <h1 className="placeholder-title">HELP WANTED</h1>
            <p className="placeholder-subtitle">
              Odirlei&apos;s Pizza — Nighttime Security Guard (Night {currentNight})
            </p>
            <p className="placeholder-note">
              Placeholder da Fase 1 (`GameState.NEWSPAPER`). A cena completa do jornal e
              transição para a 1ª noite serão conectadas nas próximas fases.
            </p>
          </div>
        ) : gameState === GameState.NIGHT_INTRO ? (
          <div className="placeholder-center-block">
            <h1 className="placeholder-title">12:00 AM</h1>
            <p className="placeholder-night-ordinal">
              {ORDINAL_NIGHT_LABELS[currentNight]}
            </p>
            <p className="placeholder-note">
              Placeholder da Fase 1 (`GameState.NIGHT_INTRO` — Night {currentNight} carregada via
              localStorage).
            </p>
          </div>
        ) : (
          <div className="placeholder-center-block">
            <h1 className="placeholder-title">{gameState}</h1>
            <p className="placeholder-note">Estado reservado para as próximas fases.</p>
          </div>
        )}

        <div className="placeholder-actions">
          <button
            id="btn-return-title"
            type="button"
            className="placeholder-back-button"
            onClick={handleBack}
          >
            &lt;&lt; Voltar ao Menu (ESC)
          </button>

          {currentNight !== INITIAL_TEST_NIGHT && (
            <button
              id="btn-reset-test-night"
              type="button"
              className="placeholder-back-button placeholder-secondary-button"
              onClick={handleResetAndBack}
            >
              Restaurar Night {INITIAL_TEST_NIGHT} (Teste)
            </button>
          )}
        </div>
      </div>

      <StaticOverlay burstActive={returning} baseOpacity={0.09} />
    </section>
  );
}
