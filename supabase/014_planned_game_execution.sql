-- Execute após 013_planned_games.sql. Não apaga partidas nem conteúdo.
BEGIN;
ALTER TABLE public.games ADD COLUMN IF NOT EXISTS planned_game_id uuid REFERENCES public.planned_games(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS public.game_plan_items (
 game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
 round_number integer NOT NULL CHECK (round_number BETWEEN 0 AND 5),
 sequence integer NOT NULL CHECK (sequence > 0),
 content_type text NOT NULL,
 content_id uuid NOT NULL,
 PRIMARY KEY(game_id,round_number,sequence),
 UNIQUE(game_id,content_type,content_id)
);
CREATE OR REPLACE FUNCTION public.create_planned_game(p_plan_id uuid)
RETURNS public.games LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE p public.planned_games; g public.games; n integer; r integer; needed integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso administrativo necessário.'; END IF;
 SELECT * INTO p FROM public.planned_games WHERE id=p_plan_id AND owner_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Configuração não encontrada ou sem permissão.'; END IF;
 FOR r IN 0..5 LOOP
  SELECT count(*) INTO n FROM public.planned_game_items WHERE plan_id=p.id AND round_number=r;
  needed:=CASE WHEN r=0 THEN p.player_limit-1 ELSE 1 END;
  IF n<needed THEN RAISE EXCEPTION 'Rodada % precisa de pelo menos % item(ns); há %.',r,needed,n; END IF;
 END LOOP;
 IF EXISTS (
  SELECT 1 FROM public.planned_game_items i
  LEFT JOIN public.questions q ON i.content_type='question' AND i.content_id=q.id AND q.active
  LEFT JOIN public.images im ON i.content_type='image' AND i.content_id=im.id AND im.active
  LEFT JOIN public.anagrams a ON i.content_type='anagram' AND i.content_id=a.id AND a.active
  WHERE i.plan_id=p.id AND q.id IS NULL AND im.id IS NULL AND a.id IS NULL
 ) THEN RAISE EXCEPTION 'A configuração contém itens inativos ou excluídos.'; END IF;
 -- A rotina existente cria lobby, código, host e eventos.
 g:=public.create_game(p.player_limit,'{}'::text[],NULL,NULL);
 UPDATE public.games SET planned_game_id=p.id WHERE id=g.id RETURNING * INTO g;
 INSERT INTO public.game_plan_items(game_id,round_number,sequence,content_type,content_id)
 SELECT g.id,round_number,sequence,content_type,content_id FROM public.planned_game_items WHERE plan_id=p.id;
 RETURN g;
END $$;
REVOKE ALL ON FUNCTION public.create_planned_game(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_planned_game(uuid) TO authenticated;

-- Ajusta a quantidade de itens à configuração congelada, sem modificar o plano original.
CREATE OR REPLACE FUNCTION public.planned_round_count() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE n integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.games WHERE id=NEW.game_id AND planned_game_id IS NOT NULL) THEN
  SELECT count(*) INTO n FROM public.game_plan_items WHERE game_id=NEW.game_id AND round_number=NEW.number;
  IF n=0 THEN RAISE EXCEPTION 'Rodada % não configurada.',NEW.number; END IF;
  NEW.item_count:=n;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS planned_round_count_trigger ON public.rounds;
CREATE TRIGGER planned_round_count_trigger BEFORE INSERT ON public.rounds FOR EACH ROW EXECUTE FUNCTION public.planned_round_count();

-- Substitui a escolha aleatória pelo item exato e ordenado do planejamento.
CREATE OR REPLACE FUNCTION public.planned_item_selection() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE planned record; r record;
BEGIN
 SELECT game_id,number INTO r FROM public.rounds WHERE id=NEW.round_id;
 IF EXISTS(SELECT 1 FROM public.games WHERE id=r.game_id AND planned_game_id IS NOT NULL) THEN
  SELECT content_type,content_id INTO planned FROM public.game_plan_items
  WHERE game_id=r.game_id AND round_number=r.number AND sequence=NEW.sequence;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item % da rodada % não configurado.',NEW.sequence,r.number; END IF;
  NEW.content_type:=planned.content_type;
  NEW.content_id:=planned.content_id;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS planned_item_selection_trigger ON public.round_items;
CREATE TRIGGER planned_item_selection_trigger BEFORE INSERT ON public.round_items FOR EACH ROW EXECUTE FUNCTION public.planned_item_selection();
COMMIT;
