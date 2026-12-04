import { useCallback, useEffect, useRef, useState } from 'react';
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

const NIGHT_NAMES_PT: Record<NightNumber, string> = {
  1: 'Primeira Noite',
  2: 'Segunda Noite',
  3: 'Terceira Noite',
  4: 'Quarta Noite',
  5: 'Quinta Noite',
  6: 'Sexta Noite',
  7: 'Noite Customizada',
};

/**
 * Cena placeholder para estados finais da partida (`WIN_6AM` e `GAME_OVER`),
 * preparando os ganchos para as telas definitivas de vitória e fim de jogo nas próximas fases.
 */
export function StatePlaceholder({
  gameState,
  currentNight,
  onReturnToTitle,
  onResetTestSave,
}: StatePlaceholderProps) {
  const [returning, setReturning] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const handleBack = useCallback(() => {
    if (returning) return;
    setReturning(true);
    audioManager.playStaticBurst(260);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onReturnToTitle();
    }, 260);
  }, [onReturnToTitle, returning]);

  const handleResetAndBack = useCallback(() => {
    if (returning) return;
    onResetTestSave();
    setReturning(true);
    audioManager.playStaticBurst(260);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onReturnToTitle();
    }, 260);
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

  const nightLabel = NIGHT_NAMES_PT[currentNight] ?? `Night ${currentNight}`;

  return (
    <section
      id="state-placeholder-screen"
      className="placeholder-screen"
      aria-label={`Cena placeholder do estado ${gameState}`}
    >
      <div className="placeholder-content">
        <div className="placeholder-badge">ESTADO ATIVO: {gameState}</div>

        {gameState === GameState.WIN_6AM ? (
          <div className="placeholder-center-block">
            <h1 id="win-placeholder-title" className="placeholder-title">
              6 AM
            </h1>
            <p className="placeholder-subtitle">
              Noite Concluída — Próxima noite salva: {nightLabel} (Night {currentNight})
            </p>
            <p className="placeholder-note">
              Placeholder de Vitória (`GameState.WIN_6AM`). A animação clássica de transição de 5 AM
              para 6 AM com sinos será conectada nas próximas fases.
            </p>
          </div>
        ) : gameState === GameState.GAME_OVER ? (
          <div className="placeholder-center-block">
            <h1 id="gameover-placeholder-title" className="placeholder-title">
              GAME OVER
            </h1>
            <p className="placeholder-subtitle">Energia Esgotada (0%)</p>
            <p className="placeholder-note">
              Placeholder de Fim de Jogo (`GameState.GAME_OVER`). A sequência completa de apagão e
              jumpscare será conectada na fase de IA.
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

      <StaticOverlay
        burstActive={returning}
        baseOpacity={gameState === GameState.GAME_OVER ? 0.28 : 0.07}
      />
    </section>
  );
}
