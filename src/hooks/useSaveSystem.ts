import { useCallback, useState } from 'react';
import {
  EnemyId,
  type CampaignNight,
  type NightNumber,
  type SaveData,
  type StarProgress,
} from '../types/game';

/**
 * CONSTANTE DE TESTE INICIAL (FASE 1):
 * Define a noite exibida abaixo de "Continue" quando ainda não há dados salvos no navegador.
 * - `5`: Simula "Night 5" (fiel à imagem de referência da Fase 1).
 * - `1`: Inicia o jogo zerado em "Night 1" (padrão de produção final).
 */
export const INITIAL_TEST_NIGHT: CampaignNight = 5;

const SAVE_STORAGE_KEY = 'fnao2_save_data_v1';
const SAVE_SCHEMA_VERSION = '1.0.3';

function createDefaultSaveData(initialNight: NightNumber = INITIAL_TEST_NIGHT): SaveData {
  return {
    version: SAVE_SCHEMA_VERSION,
    currentNight: initialNight,
    unlockedNight6: false,
    unlockedCustomNight: false,
    stars: {
      night5Cleared: false,
      night6Cleared: false,
      customNight20Cleared: false,
    },
    customNightAI: {
      [EnemyId.ODIRLEI_PRIME]: 0,
      [EnemyId.ODIRLEI_CONE]: 0,
      [EnemyId.ODIRLEI_WIDE]: 0,
      [EnemyId.ODIRLEI_GOLDEN]: 0,
    },
    updatedAt: new Date().toISOString(),
  };
}

function isValidNightNumber(value: unknown): value is NightNumber {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 7
  );
}

function loadSaveFromStorage(): SaveData {
  if (typeof window === 'undefined') {
    return createDefaultSaveData();
  }

  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultSaveData();
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }

    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSaveData();

    return {
      version: SAVE_SCHEMA_VERSION,
      currentNight: isValidNightNumber(parsed.currentNight)
        ? parsed.currentNight
        : defaults.currentNight,
      unlockedNight6: Boolean(parsed.unlockedNight6),
      unlockedCustomNight: Boolean(parsed.unlockedCustomNight),
      stars: {
        night5Cleared: Boolean(parsed.stars?.night5Cleared),
        night6Cleared: Boolean(parsed.stars?.night6Cleared),
        customNight20Cleared: Boolean(parsed.stars?.customNight20Cleared),
      },
      customNightAI: {
        ...defaults.customNightAI,
        ...(parsed.customNightAI ?? {}),
      },
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : defaults.updatedAt,
    };
  } catch {
    return createDefaultSaveData();
  }
}

function persistSaveToStorage(data: SaveData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignora falhas de quota/modo anônimo restrito sem quebrar a execução do jogo.
  }
}

export interface UseSaveSystemReturn {
  saveData: SaveData;
  currentNight: NightNumber;
  /** Exibido no subtexto de Continue (sempre limitado de 1 a 5 igual ao FNAF 1) */
  continueDisplayNight: CampaignNight;
  /** Reseta a campanha para Night 1 preservando estrelas conquistadas */
  startNewGame: () => SaveData;
  /** Atualiza manualmente a noite salva */
  setSavedNight: (night: NightNumber) => void;
  /** Avança para a próxima noite ao vencer 6 AM (preparado para Fases 2+) */
  completeCurrentNight: () => void;
  /** Desbloqueia estrelas específicas (preparado para Fases futuras) */
  unlockStar: (star: keyof StarProgress) => void;
  /** Restaura o save para o estado inicial configurado em INITIAL_TEST_NIGHT */
  resetToInitialTestState: () => void;
}

export function useSaveSystem(): UseSaveSystemReturn {
  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveFromStorage());

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData): SaveData => {
    let nextSnapshot!: SaveData;
    setSaveData((prev) => {
      nextSnapshot = {
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      };
      persistSaveToStorage(nextSnapshot);
      return nextSnapshot;
    });
    return nextSnapshot;
  }, []);

  const startNewGame = useCallback((): SaveData => {
    return updateSave((prev) => ({
      ...prev,
      currentNight: 1,
    }));
  }, [updateSave]);

  const setSavedNight = useCallback(
    (night: NightNumber) => {
      updateSave((prev) => ({
        ...prev,
        currentNight: night,
      }));
    },
    [updateSave]
  );

  const completeCurrentNight = useCallback(() => {
    updateSave((prev) => {
      if (prev.currentNight < 5) {
        return {
          ...prev,
          currentNight: (prev.currentNight + 1) as CampaignNight,
        };
      }
      if (prev.currentNight === 5) {
        return {
          ...prev,
          unlockedNight6: true,
          stars: {
            ...prev.stars,
            night5Cleared: true,
          },
        };
      }
      if (prev.currentNight === 6) {
        return {
          ...prev,
          unlockedCustomNight: true,
          stars: {
            ...prev.stars,
            night6Cleared: true,
          },
        };
      }
      return prev;
    });
  }, [updateSave]);

  const unlockStar = useCallback(
    (star: keyof StarProgress) => {
      updateSave((prev) => ({
        ...prev,
        stars: {
          ...prev.stars,
          [star]: true,
        },
      }));
    },
    [updateSave]
  );

  const resetToInitialTestState = useCallback(() => {
    const fresh = createDefaultSaveData(INITIAL_TEST_NIGHT);
    persistSaveToStorage(fresh);
    setSaveData(fresh);
  }, []);

  // No FNAF 1 original, o subtexto abaixo de "Continue" mostra de Night 1 até Night 5.
  const continueDisplayNight: CampaignNight =
    saveData.currentNight > 5 ? 5 : (saveData.currentNight as CampaignNight);

  return {
    saveData,
    currentNight: saveData.currentNight,
    continueDisplayNight,
    startNewGame,
    setSavedNight,
    completeCurrentNight,
    unlockStar,
    resetToInitialTestState,
  };
}
