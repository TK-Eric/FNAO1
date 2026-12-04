# Assets de Imagem (`public/assets/images/`)

Coloque aqui os arquivos de imagem do **Five Nights at Odirlei's 2**:

## Fase 1 — Tela Inicial (Title Screen)
- **`title-bg.jpg`** *(ou `title-bg.png`)*: Fundo limpo da Tela Inicial (recomendado `1280x720` em proporção `16:9`, sem textos).
  - O jogo tenta carregar `/assets/images/title-bg.jpg` primeiro, faz fallback automático para `/assets/images/title-bg.png` caso o `.jpg` não exista, e exibe um fundo escuro atmosférico discreto se nenhum dos dois arquivos estiver na pasta.
- **Quadros extras opcionais de Glitch/Twitch** *(suporte já preparado)*:
  - `title-glitch-1.jpg` *(ou `.png`)*
  - `title-glitch-2.jpg` *(ou `.png`)*
  - `title-glitch-3.jpg` *(ou `.png`)*
  - Se adicionados futuramente, a `TitleScreen` alterna automaticamente para esses frames durante os espasmos aleatórios do fundo (igual aos frames de twitch do Freddy no FNAF 1).

## Próximas Fases (Reservado)
- `newspaper.jpg`: Recorte de jornal ("Precisa-se de Vigia Noturno") exibido no estado `NEWSPAPER`.
- `office/`: Sprites do escritório, portas e iluminação.
- `cameras/`: Feeds das câmeras de segurança.
