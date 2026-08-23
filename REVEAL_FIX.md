# Correção da revelação da Rodada 1

Ajustes desta versão:

- a revelação da imagem usa somente `presented_at` como relógio absoluto;
- `selected_at` não congela mais a animação da grade;
- a tela principal busca sempre o item de maior `sequence`, evitando exibir item anterior durante a troca;
- polling da tela principal reduzido para 400 ms para a próxima imagem aparecer mais rápido;
- 48 quadrados (8x6), 4 abertos inicialmente e 1 novo quadrado a cada 2 segundos;
- quando um jogador assume a resposta (`player_answering`), a imagem continua sendo escondida integralmente pela `ScreenView`.
