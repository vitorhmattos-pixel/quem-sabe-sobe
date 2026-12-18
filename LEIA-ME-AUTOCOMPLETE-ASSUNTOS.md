# Quem Sabe, Sobe — preenchimento automático por assunto

## Atualização

Esta versão parte de QSS-aquecimento-separado. **Não há nova migração SQL.** Se a versão anterior já está funcionando, basta atualizar os arquivos do projeto, preservar o .env.local e executar npm.cmd run build / npm.cmd run dev.

## Como usar

1. Acesse Admin > Partidas planejadas e crie ou selecione uma partida.
2. Em Configuração das rodadas > Preenchimento automático, marque uma ou várias categorias cadastradas no catálogo ativo (por exemplo, Filmes, Séries e Jogos).
3. Confira a disponibilidade por tipo de conteúdo. As perguntas das rodadas 2, 4 e 5 são contadas em conjunto, pois compartilham o mesmo catálogo.
4. Clique em Completar automaticamente. Os novos itens são sorteados somente entre as categorias marcadas. Para o modo anterior, escolha Todos os assuntos.
5. Revise os conteúdos antes de iniciar a partida.

O filtro vale somente para os itens que ainda faltam. A seleção manual permanece independente; os itens previamente escolhidos, mesmo de outras categorias, não são removidos nem substituídos. Se não houver itens suficientes, o preenchimento automático avisa e não grava uma partida parcial. Amplie as categorias, cadastre conteúdo ou escolha manualmente. O filtro é uma preferência temporária do preenchimento, não um atributo salvo da partida.

As quantidades oficiais, a separação do catálogo de aquecimento e a prevenção de repetição do mesmo item permanecem iguais.

## Validação

Build aprovado. 101 testes unitários aprovados, incluindo 8 novos testes do filtro temático, disponibilidade compartilhada, preservação de escolhas, sequência e ausência de repetição de itens. A interação deve ser confirmada localmente com o catálogo real.
