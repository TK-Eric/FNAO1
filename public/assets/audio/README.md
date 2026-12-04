# Assets de Áudio (`public/assets/audio/`)

Esta pasta está pronta para receber os arquivos de áudio reais do jogo.
Enquanto os arquivos abaixo não forem adicionados, o **`audioManager.ts`** sintetiza automaticamente efeitos procedurais via **Web Audio API**.

## Fase 1 — Tela Inicial (Title Screen)
- **`menu-theme.mp3`**: Música tema sombria em loop da Tela Inicial (continua tocando durante o jornal em `New Game` e faz fade-out suave ao final).
- **`static.mp3`**: Loop contínuo de chiado/estática de TV analógica da Tela Inicial.
- **`hover-blip.mp3`**: Bip curto retrô disparado ao alternar entre opções do menu (`New Game` / `Continue`).

## Fase 2 — Transição de Blip / Estática (`12 AM`)
- **`blip.mp3`**: Efeito sonoro curto clássico de corte de canal/estática (`~250ms–350ms`) sincronizado com `BlipTransition.tsx` ao entrar na tela `12 AM` (`NIGHT_INTRO`).

> Assim que qualquer um desses arquivos `.mp3` for colado nesta pasta, o `audioManager` detecta automaticamente sua presença e passa a reproduzir o arquivo real no lugar do som procedural correspondente.
