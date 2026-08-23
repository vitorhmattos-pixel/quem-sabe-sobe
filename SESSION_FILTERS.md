# Filtros de conteúdo por sessão

A migration `012_session_content_filters.sql` adiciona filtros persistidos na própria partida.

Ao criar uma partida, o host pode escolher:

- **Sessão livre:** todo conteúdo ativo é elegível.
- **Sessão temática:** uma ou mais categorias e uma faixa de dificuldade.

As categorias selecionadas são aplicadas a perguntas, imagens e anagramas. A faixa de dificuldade é aplicada às Rodadas 1–5. O aquecimento é uma exceção deliberada: ele sempre sorteia somente conteúdo de dificuldade 1, mas ainda respeita as categorias da sessão.

As categorias continuam sendo os valores já cadastrados no conteúdo. O seletor mostra, para cada categoria, contagens de Perguntas (P), Imagens (I) e Anagramas (A). Isso ajuda a evitar selecionar uma categoria que ainda não possui material suficiente para determinada rodada.

Se o filtro não tiver conteúdo suficiente para completar uma rodada, o backend interrompe o avanço com uma mensagem explícita. O banco não desativa nem exclui conteúdo; o filtro vale somente para aquela partida.
