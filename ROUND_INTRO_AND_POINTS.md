# Ajustes de fluxo de rodadas

- Adicionada explicação antes do aquecimento e antes das Rodadas 1 a 5 nas telas do host, jogador e tela principal.
- Ao terminar as Rodadas 1 a 4, a transição para a rodada seguinte mostra os pontos ganhos por cada jogador na rodada anterior.
- Após a Rodada 5, os pontos ganhos nela aparecem junto ao resultado final.
- Na Rodada 5, se um jogador responder todas as perguntas antes de acabar o relógio, o celular informa que todas as perguntas disponíveis foram respondidas e pede para aguardar o fim dos 60 segundos.
- Nenhuma alteração de banco é necessária: os pontos são lidos de `score_history`, que já é preenchida pelas funções de encerramento das rodadas.
