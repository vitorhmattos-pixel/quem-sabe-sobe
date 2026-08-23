# Admin v0.4 — Configurações + otimização de bundle

## Configurações

Nova rota: `/admin/settings`.

Permite alterar:
- quantidade de imagens da Rodada 1;
- quantidade de perguntas das Rodadas 2 e 4 (configuração compartilhada);
- quantidade de anagramas da Rodada 3;
- máximo de perguntas disponíveis na Rodada 5;
- confirmação de resposta nas rodadas de múltipla escolha;
- descrição administrativa de cada tipo de rodada.

Regras fixas nesta versão:
- aquecimento = número de jogadores menos 1;
- Rodada 5 = 60 segundos;
- confirmação configurável somente para múltipla escolha.

As alterações afetam apenas rodadas criadas depois da mudança.

## Code splitting

O carregamento inicial foi dividido por rota usando `React.lazy` + `Suspense`:
- Admin;
- Host;
- Jogador;
- Tela principal.

Dentro do Admin, Dashboard, Perguntas, Anagramas, Imagens e Configurações também são carregados sob demanda.

O objetivo é evitar que um jogador baixe o código do painel administrativo e reduzir os chunks grandes reportados pelo Vite.

## Banco

Execute `supabase/009_admin_round_settings.sql` uma vez antes de usar `/admin/settings`.
