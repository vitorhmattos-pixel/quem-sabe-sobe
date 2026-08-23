# Admin v0.1 — Quem Sabe, Sobe

Primeira versão do painel administrativo de conteúdo.

## Rotas

- `/admin` e `/admin/dashboard`: indicadores de perguntas, anagramas e imagens.
- `/admin/questions`: administração das perguntas.

## Perguntas

O CRUD inclui:

- criar;
- editar;
- duplicar (a cópia nasce inativa);
- ativar/desativar;
- excluir quando a pergunta ainda não foi usada em uma partida;
- pesquisa textual;
- filtros por categoria, dificuldade e status;
- escolha explícita da alternativa correta A/B/C.

Perguntas já usadas em `round_items` não podem ser apagadas pelo painel, para não quebrar o histórico. Elas podem ser desativadas.

## Segurança

Jogadores continuam usando autenticação anônima. O Admin usa uma conta normal de e-mail/senha do Supabase Auth.

A autorização não depende do React: o banco possui `public.admin_users` e `public.is_admin()`, e as policies RLS permitem INSERT/UPDATE/DELETE em `questions` somente para administradores.

## Instalação em uma base já existente

1. Execute `supabase/006_admin_v01.sql` no SQL Editor.
2. Abra Supabase > Authentication > Users > Add user.
3. Crie um usuário com e-mail/senha e confirme o usuário.
4. Copie o UUID e execute:

```sql
INSERT INTO public.admin_users(user_id)
VALUES ('COLE-O-UUID-AQUI')
ON CONFLICT (user_id) DO NOTHING;
```

Alternativa usando o e-mail:

```sql
INSERT INTO public.admin_users(user_id)
SELECT id
FROM auth.users
WHERE email = 'seu-email@exemplo.com'
ON CONFLICT (user_id) DO NOTHING;
```

5. Abra `/admin` e faça login.

## Observação sobre sessões

A aplicação usa uma única sessão Supabase por perfil de navegador. Entrar no Admin substitui a sessão anônima daquele perfil. Durante testes, abra o painel administrativo em outro perfil/navegador se também estiver usando esse navegador como jogador de uma partida em andamento.

## Próximas versões

- Admin v0.2: CRUD de anagramas.
- Admin v0.3: CRUD de imagens e upload para Storage.
- Admin v0.4: configurações das rodadas.
- Admin v0.5: importação em massa CSV/Excel.
