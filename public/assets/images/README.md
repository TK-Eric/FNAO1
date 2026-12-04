# Assets de Imagem (`public/assets/images/`)

Coloque aqui os arquivos de imagem do **Five Nights at Odirlei's 2**:

## Fase 1 — Tela Inicial (Title Screen)
- **`title-bg.jpg`** *(ou `title-bg.png`)*: Fundo limpo da Tela Inicial (`1280x720` em proporção `16:9`, sem textos).
- **Quadros extras opcionais de Glitch/Twitch**:
  - `title-glitch-1.jpg` *(ou `.png`)*, `title-glitch-2.jpg`, `title-glitch-3.jpg`.

## Fase 2 — Cena do Jornal (Newspaper)
- **`newspaper.jpg`** *(ou `newspaper.png`)*: Imagem do recorte de jornal exibida ao iniciar `New Game` (`1280x720`, preenchimento `object-fit: cover`).
  - O jogo tenta carregar `/assets/images/newspaper.jpg` primeiro, faz fallback automático para `/assets/images/newspaper.png` e possui um fallback visual caso nenhum dos dois exista.

## Próximas Fases (Reservado)
- `office/`: Sprites do escritório, portas e iluminação (Fase 3).
- `cameras/`: Feeds das câmeras de segurança.
