import { useCallback, useEffect, useRef, useState } from 'react';
import { audioManager } from '../audio/audioManager';
import type {
  ActiveHallLight,
  ClockHour,
  NightNumber,
  OfficeDoorVariationKey,
  OfficeSide,
  UsageLevel,
} from '../types/game';

/**
 * CONSTANTE CONFIGURÁVEL DA MADRUGADA (FNAF 1):
 * Duração real em segundos para cada hora do jogo (12 AM -> 1 AM -> ... -> 6 AM).
 * - Padrão oficial do FNAF 1: `89` segundos por hora (~8m54s a noite inteira).
 * - Para testar rapidamente a vitória (6 AM), altere temporariamente para `10`.
 */
export const SECONDS_PER_INGAME_HOUR = 89;

/**
 * Tempo de escuridão tensa após zerar a energia (`0%`) antes de entrar em `GAME_OVER`
 * (espaço já reservado para a cena da musiquinha no escuro na fase de IA).
 */
const POWER_OUTAGE_BLACKOUT_MS = 4800;

/**
 * Taxa base de consumo ativo por barra (`1 / 9.6` % por segundo por barra, fiel ao FNAF 1).
 */
const BASE_DRAIN_PCT_PER_SEC_PER_BAR = 1 / 9.6;

/**
 * Dreno passivo adicional a partir da Noite 2 (exatamente como no FNAF 1 original):
 * - Noite 1: 0
 * - Noite 2: +0.1% a cada 0.6s (~1% a cada 6s)
 * - Noite 3: ~1% a cada 5s
 * - Noite 4: ~1% a cada 4s
 * - Noite 5+: ~1% a cada 3s
 */
function getPassiveDrainPerSecond(night: NightNumber): number {
  if (night <= 1) return 0;
  if (night === 2) return 1 / 6;
  if (night === 3) return 1 / 5;
  if (night === 4) return 1 / 4;
  return 1 / 3;
}

const CLOCK_SEQUENCE: readonly ClockHour[] = [12, 1, 2, 3, 4, 5];

export interface UseNightSystemsOptions {
  night: NightNumber;
  onWin6AM: () => void;
  onPowerOutGameOver: () => void;
}

export interface UseNightSystemsReturn {
  currentHour: ClockHour;
  powerPercent: number;
  usageBars: UsageLevel;
  leftDoorClosed: boolean;
  rightDoorClosed: boolean;
  activeLight: ActiveHallLight;
  isCameraOpen: boolean;
  isPowerOut: boolean;
  doorVariation: OfficeDoorVariationKey;
  toggleDoor: (side: OfficeSide) => void;
  toggleLight: (side: OfficeSide) => void;
  toggleCamera: () => void;
  setCameraOpen: (open: boolean) => void;
}

export function useNightSystems({
  night,
  onWin6AM,
  onPowerOutGameOver,
}: UseNightSystemsOptions): UseNightSystemsReturn {
  const [currentHour, setCurrentHour] = useState<ClockHour>(12);
  const [powerPercent, setPowerPercent] = useState<number>(100);

  const [leftDoorClosed, setLeftDoorClosed] = useState<boolean>(false);
  const [rightDoorClosed, setRightDoorClosed] = useState<boolean>(false);
  const [activeLight, setActiveLight] = useState<ActiveHallLight>(null);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [isPowerOut, setIsPowerOut] = useState<boolean>(false);

  // Consumo total (1 barra base + 1 por cada sistema ativo, máx. 5)
  const rawUsage =
    1 +
    Number(leftDoorClosed) +
    Number(rightDoorClosed) +
    Number(activeLight !== null) +
    Number(isCameraOpen);
  const usageBars: UsageLevel = isPowerOut
    ? 0
    : (Math.min(5, Math.max(1, rawUsage)) as UsageLevel);

  // Refs sincronizadas para o loop de tempo real sem recriar timers a cada clique
  const usageRef = useRef<UsageLevel>(usageBars);
  const powerExactRef = useRef<number>(100);
  const isPowerOutRef = useRef<boolean>(false);
  const nightEndedRef = useRef<boolean>(false);
  const blackoutTimerRef = useRef<number | null>(null);

  const onWin6AMRef = useRef(onWin6AM);
  const onPowerOutGameOverRef = useRef(onPowerOutGameOver);

  useEffect(() => {
    usageRef.current = usageBars;
  }, [usageBars]);

  useEffect(() => {
    onWin6AMRef.current = onWin6AM;
    onPowerOutGameOverRef.current = onPowerOutGameOver;
  }, [onPowerOutGameOver, onWin6AM]);

  // Sincroniza o zumbido da luz fluorescente com o estado `activeLight`
  useEffect(() => {
    if (activeLight !== null && !isPowerOut) {
      audioManager.startLightBuzz();
    } else {
      audioManager.stopLightBuzz();
    }
  }, [activeLight, isPowerOut]);

  // Loop principal da noite (Relógio + Dreno de Bateria + Queda de Energia)
  useEffect(() => {
    powerExactRef.current = 100;
    isPowerOutRef.current = false;
    nightEndedRef.current = false;

    const passiveDrain = getPassiveDrainPerSecond(night);
    const totalNightSeconds = 6 * SECONDS_PER_INGAME_HOUR;

    let elapsedSeconds = 0;
    let lastTimestamp = performance.now();
    let rafId = 0;

    const triggerPowerOutage = () => {
      if (isPowerOutRef.current || nightEndedRef.current) return;
      isPowerOutRef.current = true;

      // 0% Energia: abre portas forçadamente, apaga luzes, fecha monitor e corta o ambiente
      setIsPowerOut(true);
      setPowerPercent(0);
      setLeftDoorClosed(false);
      setRightDoorClosed(false);
      setActiveLight(null);
      setIsCameraOpen(false);

      audioManager.stopAllOfficeAudio();
      audioManager.playPowerDown();

      blackoutTimerRef.current = window.setTimeout(() => {
        blackoutTimerRef.current = null;
        if (!nightEndedRef.current) {
          nightEndedRef.current = true;
          onPowerOutGameOverRef.current();
        }
      }, POWER_OUTAGE_BLACKOUT_MS);
    };

    const tick = (now: number) => {
      if (nightEndedRef.current) return;

      const dt = Math.min(0.1, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      elapsedSeconds += dt;

      // 1. Verificação de vitória às 6 AM
      if (elapsedSeconds >= totalNightSeconds) {
        nightEndedRef.current = true;
        if (blackoutTimerRef.current !== null) {
          window.clearTimeout(blackoutTimerRef.current);
          blackoutTimerRef.current = null;
        }
        setCurrentHour(6);
        audioManager.stopAllOfficeAudio();
        onWin6AMRef.current();
        return;
      }

      // 2. Atualização da hora exibida (12 AM .. 5 AM)
      const hourIndex = Math.min(
        CLOCK_SEQUENCE.length - 1,
        Math.floor(elapsedSeconds / SECONDS_PER_INGAME_HOUR)
      );
      const nextHour = CLOCK_SEQUENCE[hourIndex];
      setCurrentHour((prev) => (prev === nextHour ? prev : nextHour));

      // 3. Consumo proporcional de bateria enquanto ainda há energia
      if (!isPowerOutRef.current) {
        const activeDrain = usageRef.current * BASE_DRAIN_PCT_PER_SEC_PER_BAR;
        const totalDrainPerSec = activeDrain + passiveDrain;
        powerExactRef.current = Math.max(0, powerExactRef.current - totalDrainPerSec * dt);

        if (powerExactRef.current <= 0) {
          triggerPowerOutage();
        } else {
          const rounded = Math.max(1, Math.round(powerExactRef.current));
          setPowerPercent((prev) => (prev === rounded ? prev : rounded));
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      nightEndedRef.current = true;
      window.cancelAnimationFrame(rafId);
      if (blackoutTimerRef.current !== null) {
        window.clearTimeout(blackoutTimerRef.current);
        blackoutTimerRef.current = null;
      }
    };
  }, [night]);

  const toggleDoor = useCallback((side: OfficeSide) => {
    if (isPowerOutRef.current || nightEndedRef.current) return;
    if (side === 'LEFT') {
      setLeftDoorClosed((prev) => {
        const next = !prev;
        audioManager.playDoorSlam(next);
        return next;
      });
    } else {
      setRightDoorClosed((prev) => {
        const next = !prev;
        audioManager.playDoorSlam(next);
        return next;
      });
    }
  }, []);

  const toggleLight = useCallback((side: OfficeSide) => {
    if (isPowerOutRef.current || nightEndedRef.current) return;
    // Apenas UMA luz pode ficar acesa por vez (ligar uma apaga a outra automaticamente)
    setActiveLight((prev) => (prev === side ? null : side));
  }, []);

  const setCameraOpen = useCallback((open: boolean) => {
    if (isPowerOutRef.current || nightEndedRef.current) return;
    setIsCameraOpen((prev) => {
      if (prev === open) return prev;
      audioManager.playCamFlip(open);
      if (open) {
        // Igual ao FNAF 1 original: abrir o monitor desliga automaticamente as luzes dos corredores
        setActiveLight(null);
      }
      return open;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    if (isPowerOutRef.current || nightEndedRef.current) return;
    setIsCameraOpen((prev) => {
      const next = !prev;
      audioManager.playCamFlip(next);
      if (next) {
        setActiveLight(null);
      }
      return next;
    });
  }, []);

  const doorVariation: OfficeDoorVariationKey =
    leftDoorClosed && rightDoorClosed
      ? 'both-closed'
      : leftDoorClosed
        ? 'left-closed'
        : rightDoorClosed
          ? 'right-closed'
          : 'both-open';

  return {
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
    setCameraOpen,
  };
}
