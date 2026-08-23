-- Rodada 5: revelação dos resultados em duas etapas.
-- 0 = oculto, 1 = quantidade respondida, 2 = acertos revelados.

ALTER TABLE public.rounds
ADD COLUMN IF NOT EXISTS result_stage smallint NOT NULL DEFAULT 0;

ALTER TABLE public.rounds
DROP CONSTRAINT IF EXISTS rounds_result_stage_check;

ALTER TABLE public.rounds
ADD CONSTRAINT rounds_result_stage_check
CHECK (result_stage BETWEEN 0 AND 2);

CREATE OR REPLACE FUNCTION public.set_speed_result_stage(
  p_game_id uuid,
  p_stage integer
)
RETURNS public.rounds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  g public.games;
  r public.rounds;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  IF p_stage NOT IN (1,2) THEN
    RAISE EXCEPTION 'Etapa de resultado inválida.';
  END IF;

  SELECT * INTO g
  FROM public.games
  WHERE id=p_game_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Partida não encontrada.';
  END IF;

  IF g.host_user_id<>auth.uid() THEN
    RAISE EXCEPTION 'Somente o anfitrião pode revelar os resultados.';
  END IF;

  SELECT * INTO r
  FROM public.rounds
  WHERE game_id=g.id AND number=5 AND type='speed' AND status='active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rodada 5 ativa não encontrada.';
  END IF;

  IF clock_timestamp() < r.started_at + interval '60 seconds' THEN
    RAISE EXCEPTION 'Os 60 segundos ainda não terminaram.';
  END IF;

  IF p_stage < r.result_stage THEN
    RAISE EXCEPTION 'Não é possível voltar uma etapa de revelação.';
  END IF;

  IF p_stage > r.result_stage + 1 THEN
    RAISE EXCEPTION 'Revele primeiro a etapa anterior.';
  END IF;

  UPDATE public.rounds
  SET result_stage=p_stage
  WHERE id=r.id
  RETURNING * INTO r;

  RETURN r;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_speed_result_stage(uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.finish_speed_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; n integer; max_correct integer; p record; pts integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode encerrar.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=5 AND type='speed' AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rodada 5 ativa não encontrada.'; END IF;
  IF clock_timestamp()<r.started_at+interval '60 seconds' THEN RAISE EXCEPTION 'Os 60 segundos ainda não terminaram.'; END IF;
  IF r.result_stage<2 THEN RAISE EXCEPTION 'Revele a quantidade respondida e os acertos antes de encerrar.'; END IF;

  SELECT count(*) INTO n FROM public.players WHERE game_id=g.id;
  SELECT coalesce(max(correct_count),0) INTO max_correct FROM (
    SELECT p2.id,count(ri.id) FILTER(WHERE a.correct=true) correct_count
    FROM public.players p2 LEFT JOIN public.answers a ON a.player_id=p2.id LEFT JOIN public.round_items ri ON ri.id=a.round_item_id AND ri.round_id=r.id
    WHERE p2.game_id=g.id GROUP BY p2.id
  ) x;
  FOR p IN
    SELECT p2.id,count(ri.id) FILTER(WHERE a.correct=true) correct_count
    FROM public.players p2 LEFT JOIN public.answers a ON a.player_id=p2.id LEFT JOIN public.round_items ri ON ri.id=a.round_item_id AND ri.round_id=r.id
    WHERE p2.game_id=g.id GROUP BY p2.id
  LOOP
    pts := CASE WHEN p.correct_count=max_correct THEN n*10 ELSE 0 END;
    UPDATE public.players SET score=score+pts WHERE id=p.id;
    INSERT INTO public.score_history(game_id,round_id,player_id,points) VALUES(g.id,r.id,p.id,pts) ON CONFLICT(round_id,player_id) DO NOTHING;
  END LOOP;
  UPDATE public.rounds SET status='finished',finished_at=now() WHERE id=r.id RETURNING * INTO r;
  UPDATE public.games SET status='final_round',current_item=r.item_count WHERE id=g.id;
  RETURN r;
END; $$;

GRANT EXECUTE ON FUNCTION public.finish_speed_round(uuid) TO authenticated;
