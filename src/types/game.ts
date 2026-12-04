/**
 * Estados globais do ciclo de vida do jogo (inspirado nas Frames do Clickteam Fusion no FNAF 1).
 */
export enum GameState {
  TITLE = 'TITLE',
  NEWSPAPER = 'NEWSPAPER',
  NIGHT_INTRO = 'NIGHT_INTRO',
  OFFICE = 'OFFICE',
  GAME_OVER = 'GAME_OVER',
  WIN_6AM = 'WIN_6AM',
}

/**
 * Noites principais da campanha (1 a 5) e noites bônus reservadas para fases futuras (6 = 6th Night, 7 = Custom Night).
 */
export type CampaignNight = 1 | 2 | 3 | 4 | 5;
export type NightNumber = CampaignNight | 6 | 7;

/**
 * Identificadores tipados dos antagonistas (preparado para IA 0–20 nas próximas fases).
 */
export enum EnemyId {
  ODIRLEI_PRIME = 'ODIRLEI_PRIME',
  ODIRLEI_CONE = 'ODIRLEI_CONE',
  ODIRLEI_WIDE = 'ODIRLEI_WIDE',
  ODIRLEI_GOLDEN = 'ODIRLEI_GOLDEN',
}

/**
 * Identificadores estritos das câmeras de segurança da Escola SENAI (Fase 4 — expansível).
 */
export enum CameraId {
  CAM_01 = 'CAM_01',
  CAM_02 = 'CAM_02',
  CAM_03 = 'CAM_03',
  CAM_04 = 'CAM_04',
}

/**
 * Configuração modular de cada câmera no sistema de monitoramento.
 */
export interface CameraNodeConfig {
  id: CameraId;
  code: string;
  label: string;
  emptySrc: string;
  odirleiSrc: string;
  feedWidth: number;
  feedHeight: number;
  verticalAlign: 'center' | 'bottom';
  /** Coordenadas percentuais do botão sobre o minimapa (0 a 100) */
  mapLeftPct: number;
  mapTopPct: number;
}

/**
 * Estrelas clássicas desbloqueáveis na Tela Inicial em fases futuras.
 */
export interface StarProgress {
  /** Estrela 1: Concluir a Night 5 */
  night5Cleared: boolean;
  /** Estrela 2: Concluir a Night 6 */
  night6Cleared: boolean;
  /** Estrela 3: Concluir a Custom Night no modo 4/20 */
  customNight20Cleared: boolean;
}

/**
 * Níveis de IA (0 a 20) preparados para a Custom Night futura.
 */
export type CustomNightAILevels = Record<EnemyId, number>;

/**
 * Estrutura estrita dos dados persistidos em localStorage.
 */
export interface SaveData {
  version: string;
  currentNight: NightNumber;
  unlockedNight6: boolean;
  unlockedCustomNight: boolean;
  stars: StarProgress;
  customNightAI: CustomNightAILevels;
  updatedAt: string;
}

/**
 * Opções interativas da Tela Inicial (Fase 1).
 */
export enum TitleMenuOption {
  NEW_GAME = 'NEW_GAME',
  CONTINUE = 'CONTINUE',
}

/**
 * Estado instantâneo de distorção ("twitch/glitch" estilo FNAF 1) aplicado ao fundo da Title Screen.
 */
export interface BackgroundTwitchState {
  active: boolean;
  offsetX: number;
  offsetY: number;
  brightness: number;
  contrast: number;
  opacity: number;
  sliceActive: boolean;
  sliceTopPct: number;
  sliceBottomPct: number;
  sliceShiftX: number;
  variantSrc: string | null;
}

/**
 * Tipos estritos do Escritório de Segurança (Fase 3) e ganchos para Câmeras/IA (Fase 4+).
 */
export type OfficeSide = 'LEFT' | 'RIGHT';
export type ActiveHallLight = OfficeSide | null;
export type UsageLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type ClockHour = 12 | 1 | 2 | 3 | 4 | 5 | 6;

export type OfficeDoorVariationKey =
  | 'both-open'
  | 'both-closed'
  | 'left-closed'
  | 'right-closed';

export interface OfficeHitboxConfig {
  id: string;
  label: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  debugColor: string;
}

/**
 * Estrutura preparada para sobrepor imagens dedicadas de corredor iluminado
 * ou inimigo visível na porta/janela nas próximas fases.
 */
export interface HallwayThreatVisuals {
  leftThreatEnemy: EnemyId | null;
  rightThreatEnemy: EnemyId | null;
  leftLitOverrideSrc?: string | null;
  rightLitOverrideSrc?: string | null;
}

/**
 * Dimensões lógicas nativas do palco 16:9 (idênticas ao FNAF 1).
 */
export const GAME_STAGE_WIDTH = 1280;
export const GAME_STAGE_HEIGHT = 720;
export const GAME_VERSION_LABEL = 'v 1.03';
export const GAME_COPYRIGHT_LABEL = '©2026 Eric Corrêa';
