# Preenchimento automático de partidas planejadas

Na tela Admin > Partidas planejadas, selecione uma configuração e clique em **Completar todas as rodadas automaticamente**.

- Mantém os itens escolhidos manualmente.
- Preenche somente as vagas restantes, com itens ativos do catálogo.
- Não reutiliza o mesmo conteúdo em rodadas diferentes da mesma partida.
- Mantém a ordem dos itens existentes e adiciona os novos ao final de cada rodada.
- Se houver itens excedentes (por exemplo, aquecimento 3/1), solicita removê-los manualmente antes de preencher. Nada é apagado automaticamente.
- Se faltar conteúdo no catálogo, avisa e não faz nenhuma inserção.
- Após preencher, revise os itens e substitua/reordene como preferir.

Não há migração SQL nova nesta versão; mantenha a migração 016 já aplicada.

Nota de teste: não foi possível executar o build neste ambiente porque a dependência xlsx não estava no cache npm offline. Execute `npm.cmd install` e `npm.cmd run build` localmente antes de testar.
