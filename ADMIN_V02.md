# Admin v0.2 — Anagramas

Esta versão adiciona administração completa do conteúdo da Rodada 3.

## Funcionalidades

- Nova rota `/admin/anagrams`.
- Listagem com pesquisa e filtros por categoria, dificuldade e status.
- Criação e edição.
- Botão **Embaralhar** para gerar automaticamente o anagrama a partir da resposta.
- Prévia antes de salvar.
- Validação: o anagrama precisa usar exatamente as mesmas letras da resposta (espaços são ignorados na comparação).
- Duplicação cria uma cópia inativa.
- Ativar/desativar sem apagar histórico.
- Exclusão definitiva somente se o conteúdo nunca tiver sido usado em `round_items`.
- RLS de INSERT/UPDATE/DELETE restrito a usuários de `admin_users`.

## Instalação

Execute `supabase/007_admin_anagrams.sql` depois da migration `006_admin_v01.sql`.

Nenhuma alteração nas regras do jogo foi feita.
