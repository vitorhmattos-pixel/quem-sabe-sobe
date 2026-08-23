# Quem Sabe, Sobe

Versão local completa do jogo **Quem Sabe, Sobe**, com React + TypeScript no frontend e Supabase/PostgreSQL no backend.

## Fluxo implementado

1. Lobby — 2 a 6 jogadores.
2. Aquecimento — `N - 1` perguntas, buzzer e definição das posições iniciais.
3. Rodada 1 — 5 imagens, revelação progressiva, buzzer e validação oral pelo host.
4. Rodada 2 — 10 perguntas de múltipla escolha, 3 alternativas e confirmação obrigatória.
5. Rodada 3 — 10 anagramas, revelação progressiva, buzzer e validação oral pelo host.
6. Rodada 4 — 10 perguntas de múltipla escolha, igual à Rodada 2.
7. Rodada 5 — 60 segundos, até 30 perguntas por jogador, ritmo independente.
8. Resultado final — ranking por pontuação e suporte a empate.

## Três telas

- `/host/CODIGO` — controles do host.
- `/player/CODIGO` — tela individual do jogador.
- `/screen/CODIGO` — tela principal para TV/monitor/projetor.

A tela principal pode ser aberta pelo botão **Abrir tela principal** na tela do host.

## 1. Banco de dados

No SQL Editor do Supabase, execute primeiro:

```text
supabase/001_complete_local_game.sql
```

O script atualiza a estrutura existente, recria as RPCs, ajusta constraints, configura RLS de leitura para desenvolvimento e adiciona conteúdo de teste.

Para apagar somente partidas/históricos e começar testes do zero:

```text
supabase/002_dev_reset.sql
```

> O reset não apaga perguntas, imagens ou anagramas.

## 2. Imagens

O jogo espera um bucket público do Supabase Storage chamado:

```text
game-images
```

O script do banco cria/configura o bucket. Faça upload destes arquivos para a pasta `images` do bucket:

```text
images/teste-1.jpg
images/teste-2.jpg
images/teste-3.jpg
images/teste-4.jpg
images/teste-5.jpg
```

As respostas de teste esperadas no banco são Torre Eiffel, Cristo Redentor, Mona Lisa, Tubarão e Saturno.

## 3. Variáveis locais

Mantenha `.env.local` com:

```text
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
```

O sign-in anônimo precisa estar habilitado no Supabase Auth.

## 4. Instalação

No Windows:

```cmd
npm.cmd install
```

## 5. Verificação

```cmd
npm.cmd run typecheck
```

```cmd
npm.cmd test -- --run
```

```cmd
npm.cmd run build
```

## 6. Rodar localmente

Somente no computador:

```cmd
npm.cmd run dev
```

Para abrir também em celulares na mesma rede Wi-Fi:

```cmd
npm.cmd run dev:lan
```

Use no celular o endereço IP local exibido pelo Vite, por exemplo `http://192.168.0.10:5173`.

## Observação sobre publicação

Esta versão está preparada para testes locais. As decisões que mudam resultado são executadas por RPCs `SECURITY DEFINER`, mas as policies de leitura estão propositalmente simples para desenvolvimento. Antes de publicar na internet, revise RLS, exposição de respostas corretas, rate limiting e políticas do Storage.


## Ajuste Rodada 5 — revelação em etapas
Em bancos já existentes, execute `supabase/005_speed_result_reveal.sql`. Durante os 60 segundos, contadores ficam ocultos. Após o tempo, o host revela primeiro a quantidade respondida e depois os acertos.

## Painel administrativo v0.1

A versão inclui um primeiro painel de administração de conteúdo:

- `/admin` ou `/admin/dashboard`: dashboard de conteúdo;
- `/admin/questions`: CRUD completo de perguntas;
- autenticação por e-mail/senha do Supabase;
- autorização via `public.admin_users` + RLS;
- filtros, duplicação, ativação/desativação e exclusão segura.

### Instalação do Admin v0.1 em uma base existente

1. Execute `supabase/006_admin_v01.sql` no SQL Editor.
2. Em **Supabase > Authentication > Users**, crie um usuário com e-mail/senha (não anônimo).
3. Copie o UUID do usuário e execute:

```sql
INSERT INTO public.admin_users(user_id)
VALUES ('COLE-O-UUID-AQUI')
ON CONFLICT (user_id) DO NOTHING;
```

4. Acesse `http://localhost:5173/admin` e entre com o e-mail/senha criados.

O login administrativo usa a mesma sessão Supabase do navegador. Para testar uma partida simultaneamente, prefira abrir o Admin em outro perfil/janela de navegador, evitando substituir a sessão anônima de um jogador em andamento.
