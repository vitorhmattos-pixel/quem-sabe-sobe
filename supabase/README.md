# Scripts do Supabase

## `001_complete_local_game.sql`

Execute uma vez (ou novamente quando receber uma versão atualizada). O script é majoritariamente idempotente e usa `CREATE OR REPLACE`, `IF NOT EXISTS` e `ON CONFLICT` para preservar a base existente.

Ele inclui:

- tipos/enums;
- tabelas e índices necessários;
- correção de `round_items.content_type`;
- remoção das constraints antigas que impediam histórico de várias posições na mesma rodada;
- configurações das rodadas;
- RLS de leitura para desenvolvimento;
- RPCs de lobby, aquecimento, imagens, múltipla escolha, anagramas e rodada de 60 segundos;
- cálculo de pontuação;
- conteúdo de teste;
- bucket `game-images`.

## `002_dev_reset.sql`

Apaga partidas e históricos para testar novamente desde o lobby, sem apagar o conteúdo cadastrado.

## Admin v0.3 — Imagens
Após `007_admin_anagrams.sql`, execute `008_admin_images.sql` para habilitar CRUD de imagens e upload administrativo no bucket `game-images`.

## Admin v0.4

Execute `009_admin_round_settings.sql` para liberar a edição administrativa de `round_type_settings`.

- `012_session_content_filters.sql`: filtros de categoria/dificuldade por partida.

## 019 — Catálogo separado de aquecimento

Na instalação existente, execute apenas `019_warmup_questions.sql` após a 018, conforme `LEIA-ME-AQUECIMENTO.md`. A nova tabela começa vazia; planos legados precisam substituir os itens do aquecimento antes de iniciar uma nova partida.
