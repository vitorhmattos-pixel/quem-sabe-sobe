# Ajustes: revelação de imagem e mudança de posição

- Rodada de imagem passa a começar 100% coberta (0 peças abertas).
- A grade continua com 48 peças (8x6).
- Uma peça é aberta a cada 2 segundos, em ordem pseudoaleatória estável.
- O progresso usa um contador local por item, evitando travar por diferença de relógio entre navegador e Supabase.
- O componente compartilhado de posições agora detecta mudanças e destaca por 4 segundos:
  - verde + seta para cima ao subir;
  - vermelho + seta para baixo ao descer;
  - roxo ao receber posição pela primeira vez (aquecimento).
- O efeito aparece em host, jogador e tela principal porque todas usam o mesmo PositionBoard.
