-- ============================================================
-- Quem Sabe, Sobe — Admin v0.2: Anagramas
-- Execute após 006_admin_v01.sql.
-- ============================================================

-- Somente administradores podem alterar o banco de anagramas.
DROP POLICY IF EXISTS admin_anagrams_insert ON public.anagrams;
CREATE POLICY admin_anagrams_insert
ON public.anagrams
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS admin_anagrams_update ON public.anagrams;
CREATE POLICY admin_anagrams_update
ON public.anagrams
FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS admin_anagrams_delete ON public.anagrams;
CREATE POLICY admin_anagrams_delete
ON public.anagrams
FOR DELETE
TO authenticated
USING (public.is_admin());

CREATE INDEX IF NOT EXISTS anagrams_admin_active_idx ON public.anagrams(active);
CREATE INDEX IF NOT EXISTS anagrams_admin_category_idx ON public.anagrams(category);
CREATE INDEX IF NOT EXISTS anagrams_admin_difficulty_idx ON public.anagrams(difficulty);
CREATE INDEX IF NOT EXISTS anagrams_admin_answer_idx ON public.anagrams(answer);
