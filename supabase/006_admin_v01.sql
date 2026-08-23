-- ============================================================
-- Quem Sabe, Sobe — Admin v0.1
-- Autenticação administrativa + RLS de escrita para conteúdo.
-- Execute uma vez no SQL Editor após criar o usuário de e-mail/senha
-- em Authentication > Users.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users au
    WHERE au.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

DROP POLICY IF EXISTS admin_users_read_self ON public.admin_users;
CREATE POLICY admin_users_read_self
ON public.admin_users
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Perguntas: leitura continua compatível com o jogo local.
-- Somente administradores recebem escrita direta pelo painel.
DROP POLICY IF EXISTS admin_questions_insert ON public.questions;
CREATE POLICY admin_questions_insert
ON public.questions
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS admin_questions_update ON public.questions;
CREATE POLICY admin_questions_update
ON public.questions
FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS admin_questions_delete ON public.questions;
CREATE POLICY admin_questions_delete
ON public.questions
FOR DELETE
TO authenticated
USING (public.is_admin());

-- Permite ao painel verificar se uma pergunta já está em round_items
-- antes de excluí-la. O SELECT geral de round_items já existe no ambiente local.

-- Índices úteis para filtros do painel.
CREATE INDEX IF NOT EXISTS questions_admin_active_idx ON public.questions(active);
CREATE INDEX IF NOT EXISTS questions_admin_category_idx ON public.questions(category);
CREATE INDEX IF NOT EXISTS questions_admin_difficulty_idx ON public.questions(difficulty);

-- ============================================================
-- PASSO MANUAL APÓS EXECUTAR ESTE SCRIPT
-- 1) Supabase > Authentication > Users > Add user
--    Crie um usuário com e-mail/senha e confirme o e-mail.
-- 2) Copie o UUID desse usuário e rode:
--
-- INSERT INTO public.admin_users(user_id)
-- VALUES ('COLE-O-UUID-AQUI')
-- ON CONFLICT (user_id) DO NOTHING;
--
-- Para conferir:
-- SELECT au.user_id, u.email, au.created_at
-- FROM public.admin_users au
-- JOIN auth.users u ON u.id = au.user_id;
-- ============================================================
