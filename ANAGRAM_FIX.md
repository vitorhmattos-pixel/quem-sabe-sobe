# Ajustes da Rodada 3 — Anagramas

Esta versão corrige os pontos observados no teste da Rodada 3:

- a palavra correta é revelada **uma letra por vez**, a cada 2 segundos;
- a revelação não tenta recuperar tempo perdido mostrando várias letras de uma vez;
- os caracteres da palavra embaralhada e da palavra correta usam células do mesmo tamanho;
- quando alguém aperta para responder, **anagrama e palavra correta somem da tela principal**;
- a resposta correta só volta a aparecer depois da validação do host;
- depois de ACERTOU/ERROU, a tela principal mostra o nome do jogador e o resultado;
- a sessão anônima do Supabase é renovada antes de o JWT vencer, reduzindo erros `token is expired`.

## Banco existente

Se o banco já foi criado com `001_complete_local_game.sql`, execute uma vez no SQL Editor do Supabase:

`supabase/003_anagram_result_and_session_fix.sql`

Esse script é incremental e não apaga partidas, jogadores ou conteúdo.

## Projeto novo

O arquivo `supabase/001_complete_local_game.sql` desta versão já contém a nova coluna e a função atualizada.


## Ajuste adicional — revelação e sincronização

- As letras da resposta agora são reveladas em posições pseudoaleatórias, com uma ordem embaralhada estável para cada anagrama.
- O intervalo de revelação foi aumentado para 4 segundos por letra.
- Quando qualquer jogador ganha o direito de responder, o anagrama e as pistas somem também das telas dos outros jogadores, além da tela principal.
- O conteúdo só volta a ser mostrado após o host validar ACERTOU/ERROU.
