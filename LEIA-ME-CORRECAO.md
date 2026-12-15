# Correção de progressão e validação de partidas planejadas

1. Faça backup do Supabase.
2. Execute **somente** `supabase/015_planned_validation.sql` no SQL Editor. As migrações 013 e 014 já foram aplicadas.
3. Copie o `.env` para a raiz do projeto extraído.
4. Execute `npm.cmd install`, `npm.cmd run build`, `npm.cmd run dev`.
5. No `/admin/plans`, complete os itens exigidos por cada rodada e inicie uma partida.

## Mudanças
- Rodadas de imagem/anagrama: o Host usa `rounds.item_count` da partida real, não o total fixo de 5/10.
- Erros de RPC aparecem no Host e não são apagados pelo polling automático.
- A configuração planejada só inicia quando cada rodada tem a quantidade definida em `round_type_settings`; aquecimento exige `jogadores - 1`.
- A validação existe no frontend e no banco.

## Limitações
- Não testado com seu Supabase real. A rodada final (speed) exige o número de itens configurado em `round_type_settings` (normalmente 30); sua lógica atual pode exigir ajustes adicionais para uso de perguntas pré-selecionadas por jogador.
- Não corrige ainda o problema de anagramas no Edge.
- O projeto ainda não teve uma partida completa validada ponta a ponta. Teste localmente antes de publicar.
