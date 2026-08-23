-- Quem Sabe, Sobe - Public Preview v0.1
-- Hardening do conteúdo e respostas antes de expor o frontend na internet.

-- Remove a policy ampla de desenvolvimento das tabelas que contêm gabaritos.
DROP POLICY IF EXISTS dev_authenticated_read ON public.questions;
DROP POLICY IF EXISTS dev_authenticated_read ON public.images;
DROP POLICY IF EXISTS dev_authenticated_read ON public.anagrams;
DROP POLICY IF EXISTS dev_authenticated_read ON public.answers;

-- Admin continua podendo consultar o conteúdo completo.
DROP POLICY IF EXISTS admin_questions_select ON public.questions;
CREATE POLICY admin_questions_select ON public.questions FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS admin_images_select ON public.images;
CREATE POLICY admin_images_select ON public.images FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS admin_anagrams_select ON public.anagrams;
CREATE POLICY admin_anagrams_select ON public.anagrams FOR SELECT TO authenticated USING (public.is_admin());

-- Cada jogador só pode ler suas próprias respostas diretamente.
DROP POLICY IF EXISTS player_answers_read_self ON public.answers;
CREATE POLICY player_answers_read_self ON public.answers
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.players p
    WHERE p.id = answers.player_id AND p.user_id = auth.uid()
  )
);

-- Helpers de autorização.
CREATE OR REPLACE FUNCTION public.is_game_host(p_game_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public' AS $$
  SELECT EXISTS(SELECT 1 FROM public.games g WHERE g.id=p_game_id AND g.host_user_id=auth.uid());
$$;
REVOKE ALL ON FUNCTION public.is_game_host(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_game_host(uuid) TO authenticated;

-- Conteúdo seguro do item atual. O gabarito só sai para host ou depois do resultado.
CREATE OR REPLACE FUNCTION public.get_warmup_content(p_round_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE r record;
BEGIN
  SELECT q.id,q.question INTO r
  FROM public.round_items ri JOIN public.questions q ON q.id=ri.content_id
  WHERE ri.id=p_round_item_id AND ri.content_type='question';
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('id',r.id,'question',r.question);
END $$;

CREATE OR REPLACE FUNCTION public.get_image_content(p_round_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE r record; v_host boolean;
BEGIN
  SELECT i.id,i.storage_path,i.answer,ri.status,ro.game_id INTO r
  FROM public.round_items ri JOIN public.rounds ro ON ro.id=ri.round_id JOIN public.images i ON i.id=ri.content_id
  WHERE ri.id=p_round_item_id AND ri.content_type='image';
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_host := public.is_game_host(r.game_id);
  RETURN jsonb_build_object('id',r.id,'storage_path',r.storage_path,
    'answer',CASE WHEN v_host OR r.status='result' THEN r.answer ELSE NULL END);
END $$;

CREATE OR REPLACE FUNCTION public.get_multiple_choice_content(p_round_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE r record; v_host boolean;
BEGIN
  SELECT q.id,q.question,q.answer_a,q.answer_b,q.answer_c,q.correct_answer,ri.status,ro.game_id,ro.number
  INTO r FROM public.round_items ri JOIN public.rounds ro ON ro.id=ri.round_id JOIN public.questions q ON q.id=ri.content_id
  WHERE ri.id=p_round_item_id AND ri.content_type='question';
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_host := public.is_game_host(r.game_id);
  RETURN jsonb_build_object('id',r.id,'question',r.question,'answer_a',r.answer_a,'answer_b',r.answer_b,'answer_c',r.answer_c,
    'correct_answer',CASE WHEN v_host OR (r.number<>5 AND r.status='result') THEN r.correct_answer::text ELSE NULL END);
END $$;

CREATE OR REPLACE FUNCTION public.get_anagram_content(p_round_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE r record; v_host boolean;
BEGIN
  SELECT a.id,a.scrambled,a.answer,ri.status,ro.game_id INTO r
  FROM public.round_items ri JOIN public.rounds ro ON ro.id=ri.round_id JOIN public.anagrams a ON a.id=ri.content_id
  WHERE ri.id=p_round_item_id AND ri.content_type='anagram';
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_host := public.is_game_host(r.game_id);
  RETURN jsonb_build_object('id',r.id,'scrambled',r.scrambled,
    'answer',CASE WHEN v_host OR r.status='result' THEN r.answer ELSE NULL END);
END $$;

-- Host pode acompanhar respostas; demais clientes só recebem o conjunto quando o item já está em resultado.
CREATE OR REPLACE FUNCTION public.get_item_answers_secure(p_round_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE v_game uuid; v_status public.round_item_status; v_host boolean;
BEGIN
  SELECT ro.game_id,ri.status INTO v_game,v_status FROM public.round_items ri JOIN public.rounds ro ON ro.id=ri.round_id WHERE ri.id=p_round_item_id;
  IF v_game IS NULL THEN RETURN '[]'::jsonb; END IF;
  v_host := public.is_game_host(v_game);
  IF NOT v_host AND v_status<>'result' THEN RETURN '[]'::jsonb; END IF;
  RETURN COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at) FROM public.answers a WHERE a.round_item_id=p_round_item_id),'[]'::jsonb);
END $$;

-- Resultado da Rodada 5: quantidade respondida no estágio 1; acertos somente no estágio 2 (ou para host).
CREATE OR REPLACE FUNCTION public.get_speed_results_secure(p_game_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE v_round uuid; v_stage smallint; v_host boolean;
BEGIN
  SELECT id,result_stage INTO v_round,v_stage FROM public.rounds WHERE game_id=p_game_id AND number=5;
  IF v_round IS NULL THEN RETURN '[]'::jsonb; END IF;
  v_host := public.is_game_host(p_game_id);
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'playerId',x.id,'name',x.name,
      'answeredCount',CASE WHEN v_host OR v_stage>=1 THEN x.answered_count ELSE 0 END,
      'correctCount',CASE WHEN v_host OR v_stage>=2 THEN x.correct_count ELSE 0 END
    ) ORDER BY x.position NULLS LAST,x.joined_at)
    FROM (
      SELECT p.id,p.name,p.position,p.joined_at,
             count(a.id)::integer AS answered_count,
             (count(a.id) FILTER (WHERE a.correct=true))::integer AS correct_count
      FROM public.players p
      LEFT JOIN public.answers a ON a.player_id=p.id AND a.round_item_id IN (SELECT id FROM public.round_items WHERE round_id=v_round)
      WHERE p.game_id=p_game_id
      GROUP BY p.id,p.name,p.position,p.joined_at
    ) x
  ),'[]'::jsonb);
END $$;

GRANT EXECUTE ON FUNCTION public.get_warmup_content(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_image_content(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_multiple_choice_content(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_anagram_content(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_item_answers_secure(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_speed_results_secure(uuid) TO authenticated;

-- Tokens legados não são usados pelo frontend atual. Removê-los evita exposição acidental via SELECT amplo.
ALTER TABLE public.games DROP COLUMN IF EXISTS host_token;
ALTER TABLE public.players DROP COLUMN IF EXISTS access_token;
