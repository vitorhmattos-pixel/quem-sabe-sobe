-- Ajuste incremental para bancos que já executaram 001_complete_local_game.sql.
-- Não apaga partidas nem conteúdo existente.

ALTER TABLE public.round_items
ADD COLUMN IF NOT EXISTS result_correct boolean;

CREATE OR REPLACE FUNCTION public.resolve_single_answer(
  p_round_item_id uuid,
  p_correct boolean,
  p_expected_type public.round_type
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_item public.round_items;
  v_round public.rounds;
  v_game public.games;
  v_new integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  SELECT *
  INTO v_item
  FROM public.round_items
  WHERE id = p_round_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item da rodada não encontrado.';
  END IF;

  SELECT *
  INTO v_round
  FROM public.rounds
  WHERE id = v_item.round_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rodada não encontrada.';
  END IF;

  SELECT *
  INTO v_game
  FROM public.games
  WHERE id = v_round.game_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Partida não encontrada.';
  END IF;

  IF v_game.host_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Somente o anfitrião pode confirmar.';
  END IF;

  IF v_round.type <> p_expected_type
     OR v_item.status <> 'player_answering'
     OR v_item.selected_player_id IS NULL THEN
    RAISE EXCEPTION 'Nenhum jogador está respondendo.';
  END IF;

  v_new := public.swap_single_player_position(
    v_game.id,
    v_round.id,
    v_item.selected_player_id,
    p_correct
  );

  UPDATE public.round_items
  SET
    status = 'result',
    result_correct = p_correct,
    finished_at = now()
  WHERE id = v_item.id;

  INSERT INTO public.game_events(
    game_id,
    player_id,
    event_type,
    payload
  )
  VALUES (
    v_game.id,
    v_item.selected_player_id,
    'answer_validated',
    jsonb_build_object(
      'correct', p_correct,
      'new_position', v_new,
      'round_item_id', v_item.id
    )
  );

  RETURN v_new;
END;
$$;
