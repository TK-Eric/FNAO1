# Five Nights at Odirlei's 2

Recriação web 2D retrô de alta performance inspirada na estética e mecânica de *Five Nights at Freddy's 1* (Clickteam Fusion), construída com **Vite + React + TypeScript + HTML5 Canvas** e pronta para deploy estático na **Vercel** ou **Netlify**.

## Arquitetura (Fase 1 — Base + Tela Inicial)

- **`src/types/game.ts`**: Enums e interfaces estritas para estados do jogo (`TITLE`, `NEWSPAPER`, `NIGHT_INTRO`, `OFFICE`, `GAME_OVER`, `WIN_6AM`) e estrutura de dados salvos.
- **`src/hooks/useSaveSystem.ts`**: Persistência em `localStorage` para progresso de noites (`1` a `5`, preparado para `Night 6`, `Custom Night` e estrelas). Inclui a constante `INITIAL_TEST_NIGHT` para alternar testes iniciais entre `Night 1` e `Night 5`.
- **`src/audio/audioManager.ts`**: Gerenciador central de áudio compatível com a política de Autoplay dos navegadores. Carrega arquivos `.mp3` reais em `public/assets/audio/` quando presentes ou sintetiza áudio procedural via **Web Audio API** automaticamente.
- **`src/components/StaticOverlay.tsx`**: Overlay independente em HTML5 Canvas (`requestAnimationFrame` + `useRef`) com granulação retrô, scanlines CRT e barras de interferência VHS deslizantes sem causar re-renders no React.
- **`src/scenes/TitleScreen.tsx`**: Cena completa da Tela Inicial travada na proporção `16:9` (`1280x720`) com efeito de *twitch/glitch* imprevisível no fundo, navegação por mouse/toque/teclado (`↑`/`↓` e `Enter`) e transição com pico de estática.
- **`src/scenes/StatePlaceholder.tsx`**: Tela placeholder para validar a entrada nos estados `NEWSPAPER` e `NIGHT_INTRO`.

## Pasta de Assets (`public/assets/`)

- `public/assets/images/title-bg.jpg` *(ou `.png`)* — Imagem limpa de fundo da Tela Inicial (`1280x720`).
- `public/assets/audio/` — `menu-theme.mp3`, `static.mp3`, `hover-blip.mp3` (opcionais enquanto o fallback Web Audio API estiver ativo).
- `public/assets/fonts/` — Reservada para eventuais fontes locais extras.

## Executar Localmente

```bash
npm install
npm run dev
```

## Build Estático (Vercel / Netlify)

```bash
npm run build
```

Gera a pasta estática `dist/` pronta para deploy imediato sem backend.
