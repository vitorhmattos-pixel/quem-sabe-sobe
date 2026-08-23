# Ajustes — Aquecimento e QR Code

- Removido o título duplicado dentro do cartão "Como funciona"; o título da etapa continua no cabeçalho da tela.
- Na tela principal, após cada resposta do aquecimento, aparece ACERTOU/ERROU e a posição recebida.
- Ao fim do aquecimento, a tela principal mostra o resumo de todos os jogadores; quem não precisou responder aparece como "POSIÇÃO RESTANTE".
- No lobby da tela principal há QR Code que abre `/?join=CODIGO`, já preenchendo o código e indo direto ao formulário de nome.
- Para celulares na mesma rede, abra a tela principal usando o IP local do computador (`npm run dev:lan`), não `localhost`, para o QR Code apontar para um endereço acessível pelo celular.
