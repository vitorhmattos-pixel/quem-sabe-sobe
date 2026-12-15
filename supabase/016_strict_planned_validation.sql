-- Execute APENAS depois de 015. Não remove dados nem modifica partidas existentes.
BEGIN;
CREATE OR REPLACE FUNCTION public.create_planned_game(p_plan_id uuid)
RETURNS public.games LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE p public.planned_games; g public.games; n integer; r integer; needed integer; v_type public.round_type;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso administrativo necessário.'; END IF;
 SELECT * INTO p FROM public.planned_games WHERE id=p_plan_id AND owner_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Configuração não encontrada ou sem permissão.'; END IF;
 IF p.player_limit NOT BETWEEN 2 AND 6 THEN RAISE EXCEPTION 'A quantidade de jogadores deve ser entre 2 e 6.'; END IF;
 FOR r IN 0..5 LOOP
  SELECT count(*) INTO n FROM public.planned_game_items WHERE plan_id=p.id AND round_number=r;
  IF r=0 THEN needed:=p.player_limit-1;
  ELSE
   v_type := (
        CASE
            WHEN r = 1 THEN 'image'
            WHEN r = 3 THEN 'anagram'
            WHEN r = 5 THEN 'speed'
            ELSE 'multiple_choice'
        END
    )::public.round_type;
   SELECT default_item_count INTO needed FROM public.round_type_settings WHERE type=v_type;
   IF needed IS NULL OR needed<1 THEN RAISE EXCEPTION 'Regra da rodada % (%) não encontrada ou inválida.',r,v_type; END IF;
  END IF;
  IF n<needed THEN RAISE EXCEPTION 'Rodada % incompleta: % de % itens configurados.',r,n,needed; END IF;
  IF n>needed THEN RAISE EXCEPTION 'Rodada % possui % itens, mas a regra exige exatamente %.',r,n,needed; END IF;
  IF EXISTS (
   SELECT 1 FROM public.planned_game_items i WHERE i.plan_id=p.id AND i.round_number=r
   AND (i.sequence<1 OR i.sequence>needed)
  ) THEN RAISE EXCEPTION 'Rodada %: numeração dos itens deve ir de 1 a % sem lacunas.',r,needed; END IF;
  IF EXISTS (
   SELECT 1 FROM public.planned_game_items i WHERE i.plan_id=p.id AND i.round_number=r
   AND i.content_type <> CASE WHEN r=1 THEN 'image' WHEN r=3 THEN 'anagram' ELSE 'question' END
  ) THEN RAISE EXCEPTION 'Rodada % contém conteúdo do tipo incorreto.',r; END IF;
 END LOOP;
 IF EXISTS (
  SELECT 1 FROM public.planned_game_items i
  LEFT JOIN public.questions q ON i.content_type='question' AND i.content_id=q.id AND q.active=true
  LEFT JOIN public.images im ON i.content_type='image' AND i.content_id=im.id AND im.active=true
  LEFT JOIN public.anagrams a ON i.content_type='anagram' AND i.content_id=a.id AND a.active=true
  WHERE i.plan_id=p.id AND q.id IS NULL AND im.id IS NULL AND a.id IS NULL
 ) THEN RAISE EXCEPTION 'A configuração contém itens inativos ou excluídos.'; END IF;
 -- A transação garante que nenhum lobby parcial seja persistido se a cópia falhar.
 g:=public.create_game(p.player_limit,'{}'::text[],NULL,NULL);
 UPDATE public.games SET planned_game_id=p.id WHERE id=g.id RETURNING * INTO g;
 INSERT INTO public.game_plan_items(game_id,round_number,sequence,content_type,content_id)
 SELECT g.id,round_number,sequence,content_type,content_id FROM public.planned_game_items WHERE plan_id=p.id;
 RETURN g;
END $$;
REVOKE ALL ON FUNCTION public.create_planned_game(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_planned_game(uuid) TO authenticated;
COMMIT;
