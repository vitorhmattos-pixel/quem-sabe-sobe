# Integração de partidas planejadas — versão de teste

1. Faça backup do Supabase antes de executar SQL.
2. Execute `supabase/014_planned_game_execution.sql` no SQL Editor (uma vez).
3. Copie seu `.env` para a raiz do projeto.
4. Execute `npm.cmd install`, `npm.cmd run build` e `npm.cmd run dev`.
5. Acesse `/admin/plans`, selecione uma configuração com pelo menos 1 item em cada rodada e pelo menos (jogadores - 1) no aquecimento.
6. Clique em **Iniciar partida planejada**. O sistema cria um lobby e copia os itens para a partida.

Atenção: esta versão ainda NÃO foi validada em uma sessão completa, e o build não foi concluído no ambiente de preparação. Não publique na Vercel sem testar localmente.

## Como funciona

As funções existentes do jogo continuam sendo usadas. Dois triggers do banco alteram a quantidade de itens da rodada e substituem a escolha aleatória pelo item de mesmo número na configuração congelada. Partidas livres não são afetadas.

## Limitação conhecida

As rotinas existentes ainda fazem uma consulta aleatória antes de inserir cada item, então um catálogo sem registros ativos suficientes pode impedir o avanço, mesmo com um plano. A lógica de anagramas no Edge não foi corrigida nesta entrega. A prova final depende do fluxo de rodada existente e precisa ser validada com múltiplos jogadores.
