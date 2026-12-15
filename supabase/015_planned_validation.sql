-- Validação das quantidades configuradas nas regras oficiais, sem apagar dados.
BEGIN;
CREATE OR REPLACE FUNCTION public.create_planned_game(p_plan_id uuid)
RETURNS public.games LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE p public.planned_games; g public.games; n integer; r integer; needed integer; v_type text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso administrativo necessário.'; END IF;
 SELECT * INTO p FROM public.planned_games WHERE id=p_plan_id AND owner_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Configuração não encontrada ou sem permissão.'; END IF;
 FOR r IN 0..5 LOOP
  SELECT count(*) INTO n FROM public.planned_game_items WHERE plan_id=p.id AND round_number=r;
  IF r=0 THEN
    needed:=p.player_limit-1;
  ELSE
    v_type:=CASE WHEN r=1 THEN 'image' WHEN r=3 THEN 'anagram' WHEN r=5 THEN 'speed' ELSE 'multiple_choice' END;
    SELECT default_item_count INTO needed FROM public.round_type_settings WHERE type=v_type;
    IF needed IS NULL THEN RAISE EXCEPTION 'Configuração de rodada % não encontrada.',v_type; END IF;
  END IF;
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
COMMIT;
