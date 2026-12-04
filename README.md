# Five Nights at Odirlei's 2

Recriação web 2D retrô de alta performance inspirada na estética e mecânica de *Five Nights at Freddy's 1* (Clickteam Fusion), construída com **Vite + React + TypeScript + HTML5 Canvas** e pronta para deploy estático na **Vercel** ou **Netlify**.

## Arquitetura (Fases 1, 2 e 3)

- **`src/types/game.ts`**: Enums e interfaces estritas (`TITLE`, `NEWSPAPER`, `NIGHT_INTRO`, `OFFICE`, `GAME_OVER`, `WIN_6AM`), hitboxes, energia e ganchos futuros de IA.
- **`src/hooks/useSaveSystem.ts`**: Persistência em `localStorage` para progresso de noites (`1` a `5`, preparado para `Night 6`, `Custom Night` e estrelas).
- **`src/hooks/useNightSystems.ts`**: Sistemas centrais do FNAF 1 (relógio `12 AM -> 6 AM` com `SECONDS_PER_INGAME_HOUR`, bateria `100% -> 0%`, 1 a 5 barras de consumo + dreno passivo a partir da Noite 2 e sequência de queda de energia).
- **`src/audio/audioManager.ts`**: Gerenciador central de áudio com suporte automático a arquivos `.mp3` em `public/assets/audio/` e síntese procedural via **Web Audio API** para todos os efeitos do menu, jornal, blip e escritório.
- **`src/components/StaticOverlay.tsx` & `BlipTransition.tsx`**: Efeitos retrô TV/VHS e flash de troca de canal em HTML5 Canvas.
- **`src/scenes/TitleScreen.tsx`, `NewspaperScreen.tsx`, `NightIntroScreen.tsx`**: Fluxo completo de entrada fiel ao FNAF 1.
- **`src/scenes/OfficeScreen.tsx`**: Escritório panorâmico `21:9` jogável (`1700x720` sobre palco `1280x720`), pan suave por mouse/touch, portas e luzes fluorescentes funcionais, modo de calibração de hitboxes (`Tecla H`), Easter Egg na pelúcia do Charmander e gatilho do monitor de câmeras (preparação para Fase 4).
- **`src/scenes/StatePlaceholder.tsx`**: Telas placeholder para `WIN_6AM` e `GAME_OVER`.

## Executar Localmente

```bash
npm install
npm run dev
```

## Build Estático (Vercel / Netlify)

```bash
npm run build
```
