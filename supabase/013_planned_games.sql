-- Execute no SQL Editor após as migrações anteriores.
BEGIN;
CREATE TABLE IF NOT EXISTS public.planned_games (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL DEFAULT auth.uid(),
 name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
 player_limit integer NOT NULL DEFAULT 2 CHECK (player_limit BETWEEN 2 AND 6),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.planned_game_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), plan_id uuid NOT NULL REFERENCES public.planned_games(id) ON DELETE CASCADE,
 round_number integer NOT NULL CHECK (round_number BETWEEN 0 AND 5),
 content_type text NOT NULL CHECK (content_type IN ('question','anagram','image')),
 content_id uuid NOT NULL, sequence integer NOT NULL CHECK (sequence > 0),
 UNIQUE(plan_id,content_type,content_id), UNIQUE(plan_id,round_number,sequence),
 CHECK ((round_number IN (0,2,5) AND content_type='question') OR (round_number=1 AND content_type='image') OR (round_number=3 AND content_type='anagram') OR (round_number=4 AND content_type='question'))
);
CREATE INDEX IF NOT EXISTS planned_items_plan_idx ON public.planned_game_items(plan_id);
ALTER TABLE public.planned_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planned_game_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS planned_games_admin ON public.planned_games;
CREATE POLICY planned_games_admin ON public.planned_games FOR ALL TO authenticated USING (public.is_admin() AND owner_id=auth.uid()) WITH CHECK (public.is_admin() AND owner_id=auth.uid());
DROP POLICY IF EXISTS planned_items_admin ON public.planned_game_items;
CREATE POLICY planned_items_admin ON public.planned_game_items FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.planned_games p WHERE p.id=plan_id AND p.owner_id=auth.uid() AND public.is_admin())) WITH CHECK (EXISTS (SELECT 1 FROM public.planned_games p WHERE p.id=plan_id AND p.owner_id=auth.uid() AND public.is_admin()));
-- Validar conteúdo real e evitar seleção de registros inativos.
CREATE OR REPLACE FUNCTION public.validate_planned_item() RETURNS trigger LANGUAGE plpgsql SET search_path='public' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.planned_games p WHERE p.id=NEW.plan_id AND p.owner_id=auth.uid() AND public.is_admin()) THEN RAISE EXCEPTION 'Plano não autorizado'; END IF;
 IF NEW.content_type='question' AND NOT EXISTS (SELECT 1 FROM public.questions WHERE id=NEW.content_id AND active) THEN RAISE EXCEPTION 'Pergunta inexistente ou inativa'; END IF;
 IF NEW.content_type='image' AND NOT EXISTS (SELECT 1 FROM public.images WHERE id=NEW.content_id AND active) THEN RAISE EXCEPTION 'Imagem inexistente ou inativa'; END IF;
 IF NEW.content_type='anagram' AND NOT EXISTS (SELECT 1 FROM public.anagrams WHERE id=NEW.content_id AND active) THEN RAISE EXCEPTION 'Anagrama inexistente ou inativo'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_planned_item_trigger ON public.planned_game_items;
CREATE TRIGGER validate_planned_item_trigger BEFORE INSERT OR UPDATE ON public.planned_game_items FOR EACH ROW EXECUTE FUNCTION public.validate_planned_item();
COMMIT;
