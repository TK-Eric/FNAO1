# Five Nights at Odirlei's 2

Recriação web 2D retrô de alta performance inspirada na estética e mecânica de *Five Nights at Freddy's 1* (Clickteam Fusion), construída com **Vite + React + TypeScript + HTML5 Canvas** e pronta para deploy estático na **Vercel** ou **Netlify**.

## Arquitetura (Fases 1 e 2)

- **`src/types/game.ts`**: Enums e interfaces estritas para estados do jogo (`TITLE`, `NEWSPAPER`, `NIGHT_INTRO`, `OFFICE`, `GAME_OVER`, `WIN_6AM`) e dados salvos.
- **`src/hooks/useSaveSystem.ts`**: Persistência em `localStorage` para progresso de noites (`1` a `5`, preparado para `Night 6`, `Custom Night` e estrelas).
- **`src/audio/audioManager.ts`**: Gerenciador central de áudio compatível com a política de Autoplay. Controla de forma independente `menu-theme.mp3`, `static.mp3`, `hover-blip.mp3` e `blip.mp3` em `public/assets/audio/` com síntese procedural via **Web Audio API** enquanto os arquivos não existirem.
- **`src/components/StaticOverlay.tsx`**: Overlay independente em HTML5 Canvas com granulação retrô, scanlines CRT e barras VHS deslizantes.
- **`src/components/BlipTransition.tsx`**: Transição clássica rápida (~300ms) de barras horizontais distorcidas + estática pesada em Canvas sincronizada com o som de blip/estática.
- **`src/scenes/TitleScreen.tsx`**: Cena completa da Tela Inicial (`1280x720`) com *twitch/glitch* imprevisível, fade-out suave mantendo a música em `New Game` e corte direto para o Blip em `Continue`.
- **`src/scenes/NewspaperScreen.tsx`**: Cena do jornal (`newspaper.jpg`) com fade-in de `2.0s`, leitura de `6.0s` (skip opcional após `1.5s`) e fade-out de `2.0s` sincronizado com o fade-out da música do menu.
- **`src/scenes/NightIntroScreen.tsx`**: Cena `12 AM` + `Primeira Noite`..`Quinta Noite`, com entrada via `BlipTransition`, `3.0s` em silêncio tenso, fade-out curto (`0.8s`) e relógio retrô de loading (`1.0s`) rumo ao estado `OFFICE`.
- **`src/scenes/StatePlaceholder.tsx`**: Placeholder da Fase 3 (`OFFICE` — "Fase 3: Escritório").

## Pasta de Assets (`public/assets/`)

- `public/assets/images/title-bg.jpg` *(ou `.png`)* — Fundo limpo da Tela Inicial (`1280x720`).
- `public/assets/images/newspaper.jpg` *(ou `.png`)* — Imagem do jornal (`1280x720`).
- `public/assets/audio/` — `menu-theme.mp3`, `static.mp3`, `hover-blip.mp3`, `blip.mp3` (opcionais enquanto o fallback Web Audio API estiver ativo).

## Executar Localmente

```bash
npm install
npm run dev
```

## Build Estático (Vercel / Netlify)

```bash
npm run build
```
