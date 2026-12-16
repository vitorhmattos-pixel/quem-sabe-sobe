BEGIN;
ALTER TABLE public.rounds ADD COLUMN IF NOT EXISTS review_index integer NOT NULL DEFAULT 0;
ALTER TABLE public.rounds ADD COLUMN IF NOT EXISTS review_revealed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.get_speed_review(p_game_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.rounds; item public.round_items; q public.questions; total integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.'; END IF;
 SELECT * INTO r FROM public.rounds WHERE game_id=p_game_id AND number=5 AND type='speed';
 IF NOT FOUND OR r.result_stage=0 THEN RETURN NULL; END IF;
 SELECT count(*) INTO total FROM public.round_items ri WHERE ri.round_id=r.id AND EXISTS(SELECT 1 FROM public.answers a WHERE a.round_item_id=ri.id AND a.selected_answer IS NOT NULL);
 IF r.review_index>0 AND r.result_stage=1 THEN
  SELECT ri.* INTO item FROM public.round_items ri WHERE ri.round_id=r.id AND EXISTS(SELECT 1 FROM public.answers a WHERE a.round_item_id=ri.id AND a.selected_answer IS NOT NULL) ORDER BY ri.sequence OFFSET (r.review_index-1) LIMIT 1;
  SELECT * INTO q FROM public.questions WHERE id=item.content_id;
 END IF;
 RETURN jsonb_build_object('stage',r.result_stage,'index',r.review_index,'total',total,'revealed',r.review_revealed,'question',q.question,'sequence',item.sequence,
 'options',jsonb_build_object('A',q.answer_a,'B',q.answer_b,'C',q.answer_c),
 'correct',CASE WHEN r.review_revealed THEN q.correct_answer ELSE NULL END,
 'answers',CASE WHEN r.review_revealed AND item.id IS NOT NULL THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('playerId',p.id,'name',p.name,'selected',a.selected_answer,'correct',a.correct) ORDER BY p.position NULLS LAST,p.joined_at),'[]'::jsonb) FROM public.players p LEFT JOIN public.answers a ON a.player_id=p.id AND a.round_item_id=item.id WHERE p.game_id=p_game_id) ELSE '[]'::jsonb END);
END $$;

CREATE OR REPLACE FUNCTION public.advance_speed_review(p_game_id uuid,p_stage integer,p_index integer,p_revealed boolean)
RETURNS public.rounds LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE g public.games; r public.rounds; total integer;
BEGIN
 SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL OR g.host_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Somente o host pode avançar.'; END IF;
 SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=5 AND type='speed' AND status='active' FOR UPDATE;
 IF NOT FOUND OR r.started_at IS NULL OR clock_timestamp()<r.started_at+interval '60 seconds' THEN RAISE EXCEPTION 'A prova final ainda não terminou.'; END IF;
 IF r.result_stage IS DISTINCT FROM p_stage OR r.review_index IS DISTINCT FROM p_index OR r.review_revealed IS DISTINCT FROM p_revealed THEN RETURN r; END IF;
 SELECT count(*) INTO total FROM public.round_items ri WHERE ri.round_id=r.id AND EXISTS(SELECT 1 FROM public.answers a WHERE a.round_item_id=ri.id AND a.selected_answer IS NOT NULL);
 IF r.result_stage=0 THEN r.result_stage:=1;
 ELSIF r.result_stage=1 THEN
  IF r.review_index=0 THEN IF total=0 THEN r.result_stage:=2; ELSE r.review_index:=1; END IF;
  ELSIF NOT r.review_revealed THEN r.review_revealed:=true;
  ELSIF r.review_index<total THEN r.review_index:=r.review_index+1; r.review_revealed:=false;
  ELSE r.result_stage:=2; END IF;
 END IF;
 UPDATE public.rounds SET result_stage=r.result_stage,review_index=r.review_index,review_revealed=r.review_revealed WHERE id=r.id RETURNING * INTO r;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.get_speed_review(uuid), public.advance_speed_review(uuid,integer,integer,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_speed_review(uuid), public.advance_speed_review(uuid,integer,integer,boolean) TO authenticated;
-- Impede que o fluxo legado pule a revisão.
REVOKE EXECUTE ON FUNCTION public.set_speed_result_stage(uuid,integer) FROM PUBLIC, authenticated, anon;
CREATE OR REPLACE FUNCTION public.submit_speed_answer(p_round_item_id uuid,p_selected_answer char)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE i public.round_items; r public.rounds; g public.games; p public.players; q public.questions; ok boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;
  IF upper(p_selected_answer) NOT IN ('A','B','C') THEN RAISE EXCEPTION 'Alternativa inválida.'; END IF;

  SELECT * INTO i FROM public.round_items WHERE id=p_round_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pergunta não encontrada.'; END IF;

  SELECT * INTO r FROM public.rounds WHERE id=i.round_id FOR UPDATE;
  SELECT * INTO g FROM public.games WHERE id=r.game_id;

  IF r.type<>'speed' OR r.status<>'active' THEN RAISE EXCEPTION 'Rodada não está ativa.'; END IF;
  IF r.started_at IS NULL OR clock_timestamp()>=r.started_at+interval '60 seconds' THEN
    RAISE EXCEPTION 'O tempo terminou.';
  END IF;

  SELECT * INTO p FROM public.players WHERE game_id=g.id AND user_id=auth.uid() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jogador não encontrado nesta partida.'; END IF;

  IF EXISTS(SELECT 1 FROM public.answers WHERE round_item_id=i.id AND player_id=p.id) THEN
    RAISE EXCEPTION 'Pergunta já respondida.';
  END IF;

  SELECT * INTO q FROM public.questions WHERE id=i.content_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conteúdo da pergunta não encontrado.'; END IF;

  ok := upper(p_selected_answer)=q.correct_answer;

  INSERT INTO public.answers(
    round_item_id,player_id,selected_answer,status,correct,answered_at,confirmed_at
  ) VALUES (
    i.id,
    p.id,
    upper(p_selected_answer),
    CASE
      WHEN ok THEN 'correct'::public.answer_status
      ELSE 'incorrect'::public.answer_status
    END,
    ok,
    clock_timestamp(),
    clock_timestamp()
  );

  RETURN ok;
END; $$;


COMMIT;
