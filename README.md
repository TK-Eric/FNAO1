# Five Nights at Odirlei's 2

Recriação web 2D retrô de alta performance inspirada na estética e mecânica de *Five Nights at Freddy's 1* (Clickteam Fusion), construída com **Vite + React + TypeScript + HTML5 Canvas** e pronta para deploy estático na **Vercel** ou **Netlify**.

## Arquitetura (Fases 1 a 4)

- **`src/types/game.ts`**: Enums e interfaces estritas (`TITLE`, `NEWSPAPER`, `NIGHT_INTRO`, `OFFICE`, `GAME_OVER`, `WIN_6AM`), `CameraId` e tipos do escritório.
- **`src/config/cameras.ts`**: Configuração modular das câmeras da Escola SENAI (`CAM 01` Coworking, `CAM 02` Cozinha, `CAM 03` Banheiros, `CAM 04` Corredor Esquerdo), pronta para fácil expansão.
- **`src/hooks/useSaveSystem.ts` & `useNightSystems.ts`**: Persistência em `localStorage`, relógio da madrugada, bateria, barras de consumo e queda de energia (`0%`).
- **`src/audio/audioManager.ts`**: Gerenciador central de áudio com suporte automático a `.mp3` e síntese procedural via **Web Audio API** (incluindo interferência eletrônica de câmera `playCameraGarble`).
- **`src/components/StaticOverlay.tsx`, `BlipTransition.tsx` & `CameraMonitor.tsx`**: Estática VHS em Canvas, flash de troca de canal e sistema completo de câmeras com minimapa interativo da Escola SENAI e pan horizontal automático lento.
- **`src/scenes/TitleScreen.tsx`, `NewspaperScreen.tsx`, `NightIntroScreen.tsx`, `OfficeScreen.tsx`, `StatePlaceholder.tsx`**: Fluxo completo jogável até o monitoramento das câmeras.

## Executar Localmente

```bash
npm install
npm run dev
```

## Build Estático (Vercel / Netlify)

```bash
npm run build
```
