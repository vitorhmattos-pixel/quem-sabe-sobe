# Public Preview v0.1

## O que foi endurecido
- Remove leitura genérica de `questions`, `images`, `anagrams` e `answers` para usuários anônimos autenticados.
- Gabaritos são entregues por RPC apenas ao host ou depois do estado `result`.
- Na Rodada 5, o gabarito nunca é enviado junto da pergunta.
- Resultados da Rodada 5 respeitam os estágios: respondidas (1), acertos (2).
- Admin mantém leitura completa via policy `is_admin()`.
- `host_token` e `access_token`, que não eram usados pelo frontend atual, são removidos.
- `vercel.json` habilita deep links de `/host`, `/player`, `/screen` e `/admin` em uma SPA Vite.

## Antes do deploy
1. Faça backup do banco/projeto Supabase.
2. Execute `supabase/010_public_preview_security.sql` no SQL Editor.
3. Teste uma partida local completa depois da migration.
4. Use apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` no frontend. Nunca use Secret Key/service_role.
5. No Supabase Security Advisor, revise alertas antes de abrir o endereço ao público.

## Vercel
- Build command: `npm run build`
- Output directory: `dist`
- Environment variables:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`

Após obter a URL da Vercel, configure no Supabase Auth > URL Configuration:
- Site URL: URL de produção
- Redirect URLs: URL de produção e, se desejar previews, o padrão de preview recomendado pelo Supabase/Vercel.

## Teste mínimo online
- criar partida;
- abrir tela principal em outro dispositivo;
- entrar pelo QR Code;
- concluir aquecimento;
- testar Imagens, Múltipla Escolha, Anagramas e Rodada 5;
- validar Admin em sessão separada;
- atualizar diretamente `/screen/CODIGO` e `/player/CODIGO` para confirmar o rewrite da SPA.
