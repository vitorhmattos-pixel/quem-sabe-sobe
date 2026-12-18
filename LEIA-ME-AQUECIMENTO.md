# Quem Sabe, Sobe — catálogo separado de aquecimento

## Atualização de uma instalação existente (após a versão celebração final)

1. Faça o backup habitual do Supabase e encerre eventuais partidas em andamento.
2. Abra SQL Editor > New query no Supabase, cole e execute **somente** o conteúdo completo de `supabase/019_warmup_questions.sql`. O script confirma o novo valor do enum em uma transação separada antes de alterar as funções.
3. Substitua os arquivos de código pelos desta versão, mantendo seu `.env.local` e suas configurações da Vercel.
4. Rode `npm.cmd install`, `npm.cmd run build` e `npm.cmd run dev`.
5. Depois de testar localmente, publique os arquivos atualizados no GitHub, como nas versões anteriores. Não envie o arquivo .env.local.

Não execute o script de reset nem rode novamente as migrações anteriores sobre sua base existente.

## O que mudou

- **Admin > Aquecimento** (`/admin/warmup`): cadastrar, editar, pesquisar, filtrar, duplicar, ativar/desativar e excluir perguntas independentes, com pergunta, resposta textual única e categoria. O nível é sempre 1 (fácil).
- **Admin > Múltipla escolha**: mantém a estrutura com três alternativas, utilizada nas rodadas 2, 4 e 5.
- **Admin > Importar**: escolha Aquecimento (resposta única) e baixe o modelo CSV. Cabeçalhos: `question,answer,category,active`. Dificuldade opcional; se informada, apenas 1 é aceita.
- **Admin > Partidas planejadas**: o aquecimento usa exclusivamente o novo catálogo no preenchimento manual e automático; a quantidade continua sendo jogadores menos 1. As demais quantidades permanecem iguais. O banco também valida o tipo de cada item.
- **Partidas livres/temáticas**: o sorteio do aquecimento também usa apenas a nova tabela, sem repetição na rodada e respeitando as categorias.
- **Host**: visualiza o gabarito textual; o jogador responde oralmente, e o host marca Acertou/Errou. O telão e o jogador exibem apenas a pergunta.
- O dashboard mostra a contagem de aquecimento separadamente.

## Dados anteriores

A tabela nova `public.warmup_questions` começa vazia. Nenhuma pergunta antiga é apagada ou convertida automaticamente. Partidas já criadas com itens planejados antigos preservam seus itens. Planos antigos que continham perguntas de múltipla escolha no aquecimento ficam sinalizados: use **Substituir** para escolher a pergunta no novo catálogo, ou remova os itens antigos e complete o plano. Não é preciso reconfigurar as outras rodadas.

As perguntas inativas não entram em novos planos. Um item de aquecimento vinculado a uma partida ou plano não pode ser excluído; desative-o para preservar o histórico.

## Teste sugerido

- Cadastre ao menos 2 perguntas de aquecimento para uma partida com 3 jogadores.
- Confira se aparecem no catálogo do aquecimento e não nas rodadas 2, 4 e 5.
- Abra um plano antigo e substitua as perguntas de aquecimento sinalizadas; as demais rodadas devem permanecer intactas.
- Configure a partida e inicie. Confira a ordem das perguntas planejadas, o gabarito no host e a ausência de gabarito nas demais telas.
- Teste também uma partida temática com perguntas do novo catálogo na categoria selecionada.
- Verifique que o sistema preserva as quantidades das rodadas e impede a reutilização do mesmo item no plano.

## Validação

Build TypeScript/Vite e 93 testes unitários aprovados. A migração 019 foi executada duas vezes sobre a estrutura das migrações anteriores em PostgreSQL local (PGlite), com autenticação Supabase simulada. Foram testados criação do plano, execução de aquecimento planejado, resposta do host, ocultação do gabarito do jogador, sorteio temático sem duplicidade e compatibilidade com partida antiga já criada. Não foi executada no Supabase de produção.
