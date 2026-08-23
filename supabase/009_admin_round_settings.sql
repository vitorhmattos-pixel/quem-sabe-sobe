-- ============================================================
-- Quem Sabe, Sobe — Admin v0.4: Configurações das rodadas
-- Execute após 006_admin_v01.sql.
-- ============================================================

ALTER TABLE public.round_type_settings ENABLE ROW LEVEL SECURITY;

-- O painel precisa ler as configurações; somente administradores podem fazê-lo
-- diretamente. As RPCs SECURITY DEFINER do jogo continuam funcionando normalmente.
DROP POLICY IF EXISTS admin_round_type_settings_select ON public.round_type_settings;
CREATE POLICY admin_round_type_settings_select
ON public.round_type_settings
FOR SELECT
TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS admin_round_type_settings_update ON public.round_type_settings;
CREATE POLICY admin_round_type_settings_update
ON public.round_type_settings
FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Proteções básicas do dado. O aquecimento usa zero porque sua quantidade é dinâmica.
DO $$
BEGIN
  ALTER TABLE public.round_type_settings
    ADD CONSTRAINT round_type_settings_item_count_check
    CHECK (
      (type = 'warmup' AND default_item_count = 0)
      OR
      (type <> 'warmup' AND default_item_count BETWEEN 1 AND 100)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Mantém coerência com os fluxos atualmente implementados no frontend:
-- somente múltipla escolha usa confirmação configurável.
UPDATE public.round_type_settings
SET confirm_answer = false
WHERE type <> 'multiple_choice';
