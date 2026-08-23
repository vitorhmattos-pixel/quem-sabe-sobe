# Admin v0.5 — Importação em massa

Adiciona `/admin/import` para importação de perguntas e anagramas por CSV, XLSX ou XLS.

## Fluxo
1. Escolha Perguntas ou Anagramas.
2. Baixe o modelo CSV, se necessário.
3. Selecione um arquivo.
4. Clique em **Analisar arquivo**.
5. Revise linhas prontas, duplicadas e inválidas.
6. Clique em **Importar registros válidos**.

A análise não grava dados. Duplicados são ignorados automaticamente. Para perguntas, a chave de comparação é o texto da pergunta; para anagramas, é a resposta. A comparação ignora caixa e espaços repetidos.

## Colunas — perguntas
`question, answer_a, answer_b, answer_c, correct_answer, category, difficulty, active`

Também aceita cabeçalhos em português: `pergunta, alternativa_a, alternativa_b, alternativa_c, resposta_correta, categoria, dificuldade, ativo`.

## Colunas — anagramas
`answer, scrambled, category, difficulty, active`

Também aceita: `resposta/palavra, anagrama, categoria, dificuldade, ativo`.

## Banco
Não requer migration nova. As policies administrativas criadas nas versões anteriores já autorizam os INSERTs.
