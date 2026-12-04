import { CameraId, type CameraNodeConfig } from '../types/game';

/**
 * Habilita o botão/atalho de teste (`Tecla O`) no monitor para inspecionar o Odirlei
 * em cada sala na Fase 4 (basta mudar para `false` quando a IA assumir na Fase 5).
 */
export const ENABLE_CAMERA_TEST_CONTROLS = true;

/**
 * Configuração modular das câmeras da Escola SENAI (Fase 4).
 * Para adicionar novas salas no futuro, basta incluir um novo item em `CAMERA_NODES`
 * e no enum `CameraId`.
 */
export const CAMERA_NODES: readonly CameraNodeConfig[] = [
  {
    id: CameraId.CAM_01,
    code: 'CAM 01',
    label: 'Coworking',
    emptySrc: '/assets/images/cameras/cam01-coworking.jpg',
    odirleiSrc: '/assets/images/cameras/cam01-coworking-odirlei.jpg',
    feedWidth: 1700,
    feedHeight: 720,
    verticalAlign: 'center',
    mapLeftPct: 36,
    mapTopPct: 16,
  },
  {
    id: CameraId.CAM_02,
    code: 'CAM 02',
    label: 'Cozinha',
    emptySrc: '/assets/images/cameras/cam02-cozinha.jpg',
    odirleiSrc: '/assets/images/cameras/cam02-cozinha-odirlei.jpg',
    feedWidth: 1440,
    feedHeight: 810,
    verticalAlign: 'center',
    mapLeftPct: 77,
    mapTopPct: 24,
  },
  {
    id: CameraId.CAM_03,
    code: 'CAM 03',
    label: 'Banheiros',
    emptySrc: '/assets/images/cameras/cam03-banheiro.jpg',
    odirleiSrc: '/assets/images/cameras/cam03-banheiro-odirlei.jpg',
    feedWidth: 1440,
    feedHeight: 810,
    verticalAlign: 'bottom',
    mapLeftPct: 79,
    mapTopPct: 55,
  },
  {
    id: CameraId.CAM_04,
    code: 'CAM 04',
    label: 'Corredor Esquerdo',
    emptySrc: '/assets/images/cameras/cam04-corredor-esq.jpg',
    odirleiSrc: '/assets/images/cameras/cam04-corredor-esq-odirlei.jpg',
    feedWidth: 1440,
    feedHeight: 810,
    verticalAlign: 'center',
    mapLeftPct: 17,
    mapTopPct: 60,
  },
];

export const CAMERA_MAP_BY_ID: Record<CameraId, CameraNodeConfig> = {
  [CameraId.CAM_01]: CAMERA_NODES[0],
  [CameraId.CAM_02]: CAMERA_NODES[1],
  [CameraId.CAM_03]: CAMERA_NODES[2],
  [CameraId.CAM_04]: CAMERA_NODES[3],
};

/**
 * Ordem de rotação do modo de teste para inspecionar cada cenário com e sem o Odirlei.
 */
export const ODIRLEI_TEST_CYCLE: readonly (CameraId | null)[] = [
  CameraId.CAM_01,
  CameraId.CAM_02,
  CameraId.CAM_03,
  CameraId.CAM_04,
  null,
];
