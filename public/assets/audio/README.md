# Assets de Áudio (`public/assets/audio/`)

Esta pasta está pronta para receber os arquivos de áudio reais do jogo.
Enquanto os arquivos abaixo não forem adicionados, o **`audioManager.ts`** sintetiza automaticamente efeitos procedurais via **Web Audio API**.

## Fase 1 — Tela Inicial (Title Screen)
- **`menu-theme.mp3`**: Música tema sombria em loop da Tela Inicial e Jornal.
- **`static.mp3`**: Loop contínuo de chiado/estática de TV analógica da Tela Inicial.
- **`hover-blip.mp3`**: Bip curto retrô disparado ao alternar entre opções do menu.

## Fase 2 — Transição de Blip / Estática (`12 AM`)
- **`blip.mp3`**: Efeito sonoro curto clássico de corte de canal/estática (`~300ms`) ao entrar na tela `12 AM`.

## Fase 3 — Escritório de Segurança (`OFFICE`)
- **`office-ambience.mp3`**: Zumbido constante de ventilador/ambiente do escritório em loop.
- **`door-slam.mp3`**: Impacto metálico pesado ao abrir ou fechar as portas de segurança.
- **`light-buzz.mp3`**: Zumbido elétrico de lâmpada fluorescente em loop enquanto uma luz do corredor estiver acesa.
- **`cam-flip.mp3`**: Som mecânico/estático curto ao erguer ou baixar o monitor de câmeras.
- **`power-down.mp3`**: Som dramático de queda geral de energia ao atingir `0%`.
- **`honk.mp3`**: Som de buzina/apito do Easter Egg ao clicar na pelúcia do Charmander sobre a mesa.
