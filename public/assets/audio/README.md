# Assets de Áudio (`public/assets/audio/`)

Esta pasta está pronta para receber os arquivos de áudio reais do jogo.
Enquanto os arquivos abaixo não forem adicionados, o **`audioManager.ts`** sintetiza automaticamente efeitos procedurais via **Web Audio API** (chiado de estática VHS/CRT, ambiência sombria e bip retrô de seleção).

## Fase 1 — Tela Inicial (Title Screen)
- **`menu-theme.mp3`**: Música tema sombria em loop contínuo da Tela Inicial.
- **`static.mp3`**: Loop contínuo de chiado/estática de TV analógica.
- **`hover-blip.mp3`**: Bip curto retrô disparado ao alternar entre opções do menu (`New Game` / `Continue`).

> Assim que qualquer um desses arquivos `.mp3` for colado nesta pasta, o `audioManager` detecta automaticamente sua presença e passa a reproduzir o arquivo real no lugar do som procedural correspondente.
