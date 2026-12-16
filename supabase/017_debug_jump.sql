-- Ferramenta de teste: reinicia o progresso da sessão, preservando jogadores e plano.
BEGIN;
CREATE OR REPLACE FUNCTION public.debug_jump_round(p_game_id uuid, p_round_number integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.games;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Autenticação necessária.'; END IF;
 SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
 IF NOT FOUND OR g.host_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Somente o host pode usar o modo de teste.'; END IF;
 IF p_round_number IS NULL OR p_round_number NOT BETWEEN 0 AND 5 THEN RAISE EXCEPTION 'Rodada inválida.'; END IF;
 IF g.status='cancelled' THEN RAISE EXCEPTION 'Partida cancelada.'; END IF;
 IF (SELECT count(*) FROM public.players WHERE game_id=g.id)<2 THEN RAISE EXCEPTION 'São necessários pelo menos dois jogadores.'; END IF;
 DELETE FROM public.rounds WHERE game_id=g.id;
 DELETE FROM public.game_events WHERE game_id=g.id;
 UPDATE public.players SET position=NULL, score=0 WHERE game_id=g.id;
 IF p_round_number>0 THEN
  UPDATE public.players p SET position=s.pos FROM (SELECT id, row_number() OVER (ORDER BY joined_at,id)::integer AS pos FROM public.players WHERE game_id=g.id) s WHERE p.id=s.id;
 END IF;
 UPDATE public.games SET status=CASE WHEN p_round_number=0 THEN 'warming_up'::public.game_status ELSE 'playing'::public.game_status END,
 current_round=p_round_number,current_item=0,started_at=now(),finished_at=NULL WHERE id=g.id;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.debug_jump_round(uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.debug_jump_round(uuid,integer) TO authenticated;
COMMIT;
