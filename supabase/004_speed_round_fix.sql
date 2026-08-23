-- Correções da Rodada 5 (60 segundos)
-- 1) Corrige o tipo enum de answers.status
-- 2) Faz o cronômetro usar o relógio do PostgreSQL/Supabase, evitando diferença de relógio do dispositivo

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

  SELECT * INTO r FROM public.rounds WHERE id=i.round_id;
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

CREATE OR REPLACE FUNCTION public.get_speed_remaining_seconds(p_game_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE r public.rounds; remaining integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;

  SELECT * INTO r
  FROM public.rounds
  WHERE game_id=p_game_id AND number=5 AND type='speed'
  ORDER BY started_at DESC NULLS LAST
  LIMIT 1;

  IF NOT FOUND OR r.started_at IS NULL OR r.status<>'active' THEN
    RETURN 0;
  END IF;

  remaining := CEIL(EXTRACT(EPOCH FROM ((r.started_at + interval '60 seconds') - clock_timestamp())))::integer;
  RETURN GREATEST(0, LEAST(60, remaining));
END; $$;

GRANT EXECUTE ON FUNCTION public.submit_speed_answer(uuid,char) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_speed_remaining_seconds(uuid) TO authenticated;
