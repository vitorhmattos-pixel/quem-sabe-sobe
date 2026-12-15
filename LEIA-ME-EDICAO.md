# Quem Sabe, Sobe — edição de partidas planejadas

Esta entrega acrescenta à tela `/admin/plans`:
- Edição do nome e do número de jogadores de uma configuração salva;
- Substituição individual de itens sem recriar a partida;
- Alteração da ordem de apresentação (subir/descer);
- Mensagens de confirmação e erros;
- Proteção contra selecionar novamente um item já usado na mesma partida.

Não requer SQL adicional. Use o `.env` da sua instalação local.

## Teste local
1. Extraia o ZIP em nova pasta e copie seu `.env`.
2. Execute `npm.cmd install`, depois `npm.cmd run dev`.
3. Entre em `/admin/plans`, escolha uma configuração existente e teste a edição.
4. Execute `npm.cmd run build`.

## Escopo
Esta versão implementa a **edição de configurações**. A integração das partidas planejadas com a execução real e a investigação da falha dos anagramas ainda não estão concluídas. Não foi possível validar o build aqui porque a instalação das dependências não terminou neste ambiente. Não publique sem executar o build e testar localmente.
