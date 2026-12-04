import { useCallback, useEffect, useState } from 'react';
import { useSaveSystem } from './hooks/useSaveSystem';
import { NewspaperScreen } from './scenes/NewspaperScreen';
import { NightIntroScreen } from './scenes/NightIntroScreen';
import { OfficeScreen } from './scenes/OfficeScreen';
import { StatePlaceholder } from './scenes/StatePlaceholder';
import { TitleScreen } from './scenes/TitleScreen';
import {
  GAME_STAGE_HEIGHT,
  GAME_STAGE_WIDTH,
  GameState,
} from './types/game';

function computeStageScale(): number {
  if (typeof window === 'undefined') return 1;
  const vw = window.visualViewport?.width ?? window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  return Math.max(0.1, Math.min(vw / GAME_STAGE_WIDTH, vh / GAME_STAGE_HEIGHT));
}

export function App() {
  const [gameState, setGameState] = useState<GameState>(GameState.TITLE);
  const [stageScale, setStageScale] = useState<number>(() => computeStageScale());

  const {
    currentNight,
    continueDisplayNight,
    startNewGame,
    completeCurrentNight,
    resetToInitialTestState,
  } = useSaveSystem();

  // Mantém o palco 1280x720 perfeitamente proporcional e centralizado em qualquer janela/mobile
  useEffect(() => {
    const updateScale = () => {
      setStageScale(computeStageScale());
    };

    window.addEventListener('resize', updateScale);
    window.addEventListener('orientationchange', updateScale);
    window.visualViewport?.addEventListener('resize', updateScale);

    return () => {
      window.removeEventListener('resize', updateScale);
      window.removeEventListener('orientationchange', updateScale);
      window.visualViewport?.removeEventListener('resize', updateScale);
    };
  }, []);

  const handleSelectNewGame = useCallback(() => {
    startNewGame();
    setGameState(GameState.NEWSPAPER);
  }, [startNewGame]);

  const handleSelectContinue = useCallback(() => {
    setGameState(GameState.NIGHT_INTRO);
  }, []);

  const handleNewspaperComplete = useCallback(() => {
    setGameState(GameState.NIGHT_INTRO);
  }, []);

  const handleNightIntroComplete = useCallback(() => {
    setGameState(GameState.OFFICE);
  }, []);

  const handleWin6AM = useCallback(() => {
    completeCurrentNight();
    setGameState(GameState.WIN_6AM);
  }, [completeCurrentNight]);

  const handleGameOver = useCallback(() => {
    setGameState(GameState.GAME_OVER);
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setGameState(GameState.TITLE);
  }, []);

  return (
    <main id="game-viewport" className="game-viewport">
      <div
        id="game-stage"
        className="game-stage"
        style={{
          width: `${GAME_STAGE_WIDTH}px`,
          height: `${GAME_STAGE_HEIGHT}px`,
          transform: `scale(${stageScale})`,
        }}
      >
        {gameState === GameState.TITLE && (
          <TitleScreen
            savedNight={continueDisplayNight}
            onSelectNewGame={handleSelectNewGame}
            onSelectContinue={handleSelectContinue}
          />
        )}

        {gameState === GameState.NEWSPAPER && (
          <NewspaperScreen onComplete={handleNewspaperComplete} />
        )}

        {gameState === GameState.NIGHT_INTRO && (
          <NightIntroScreen
            night={currentNight}
            onComplete={handleNightIntroComplete}
          />
        )}

        {gameState === GameState.OFFICE && (
          <OfficeScreen
            night={currentNight}
            onWin6AM={handleWin6AM}
            onGameOver={handleGameOver}
          />
        )}

        {(gameState === GameState.WIN_6AM || gameState === GameState.GAME_OVER) && (
          <StatePlaceholder
            gameState={gameState}
            currentNight={currentNight}
            onReturnToTitle={handleReturnToTitle}
            onResetTestSave={resetToInitialTestState}
          />
        )}
      </div>
    </main>
  );
}

export default App;
