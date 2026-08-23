-- Quem Sabe, Sobe
-- 012_session_content_filters.sql
-- Filtros de conteúdo por partida: categorias e faixa de dificuldade.
-- O aquecimento continua SEMPRE em dificuldade 1, respeitando apenas as categorias da sessão.

BEGIN;

ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS content_categories text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS content_difficulty_min smallint,
  ADD COLUMN IF NOT EXISTS content_difficulty_max smallint;

DO $$ BEGIN
  ALTER TABLE public.games ADD CONSTRAINT games_content_difficulty_min_check
    CHECK (content_difficulty_min IS NULL OR content_difficulty_min BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.games ADD CONSTRAINT games_content_difficulty_max_check
    CHECK (content_difficulty_max IS NULL OR content_difficulty_max BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.games ADD CONSTRAINT games_content_difficulty_range_check
    CHECK (
      content_difficulty_min IS NULL OR content_difficulty_max IS NULL
      OR content_difficulty_min <= content_difficulty_max
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Categorias são informação administrativa não sensível. Esta RPC devolve somente nomes e contagens.
CREATE OR REPLACE FUNCTION public.get_content_filter_options()
RETURNS TABLE(category text, question_count bigint, image_count bigint, anagram_count bigint)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path TO 'public'
AS $$
  WITH categories AS (
    SELECT DISTINCT trim(category)::text AS category
    FROM (
      SELECT category FROM public.questions WHERE active = true
      UNION ALL
      SELECT category FROM public.images WHERE active = true
      UNION ALL
      SELECT category FROM public.anagrams WHERE active = true
    ) src
    WHERE category IS NOT NULL AND length(trim(category)) > 0
  )
  SELECT
    c.category,
    (SELECT count(*) FROM public.questions q WHERE q.active = true AND lower(trim(q.category)) = lower(c.category)) AS question_count,
    (SELECT count(*) FROM public.images i WHERE i.active = true AND lower(trim(i.category)) = lower(c.category)) AS image_count,
    (SELECT count(*) FROM public.anagrams a WHERE a.active = true AND lower(trim(a.category)) = lower(c.category)) AS anagram_count
  FROM categories c
  ORDER BY lower(c.category);
$$;

GRANT EXECUTE ON FUNCTION public.get_content_filter_options() TO authenticated;

-- Nova assinatura de criação de partida.
DROP FUNCTION IF EXISTS public.create_game(integer);
DROP FUNCTION IF EXISTS public.create_game(integer,text[],smallint,smallint);

CREATE OR REPLACE FUNCTION public.create_game(
  p_player_limit integer,
  p_categories text[] DEFAULT '{}'::text[],
  p_difficulty_min smallint DEFAULT NULL,
  p_difficulty_max smallint DEFAULT NULL
)
RETURNS public.games
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_game public.games; v_categories text[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;
  IF p_player_limit IS NULL OR p_player_limit < 2 OR p_player_limit > 6 THEN
    RAISE EXCEPTION 'A partida deve possuir entre 2 e 6 jogadores.';
  END IF;
  IF p_difficulty_min IS NOT NULL AND (p_difficulty_min < 1 OR p_difficulty_min > 5) THEN
    RAISE EXCEPTION 'Dificuldade mínima inválida.';
  END IF;
  IF p_difficulty_max IS NOT NULL AND (p_difficulty_max < 1 OR p_difficulty_max > 5) THEN
    RAISE EXCEPTION 'Dificuldade máxima inválida.';
  END IF;
  IF p_difficulty_min IS NOT NULL AND p_difficulty_max IS NOT NULL AND p_difficulty_min > p_difficulty_max THEN
    RAISE EXCEPTION 'A dificuldade mínima não pode ser maior que a máxima.';
  END IF;

  SELECT coalesce(array_agg(DISTINCT trim(x)) FILTER (WHERE length(trim(x)) > 0), '{}'::text[])
  INTO v_categories
  FROM unnest(coalesce(p_categories, '{}'::text[])) x;

  INSERT INTO public.games(
    code,status,player_limit,current_round,current_item,host_user_id,
    content_categories,content_difficulty_min,content_difficulty_max
  ) VALUES(
    public.generate_game_code(),'waiting',p_player_limit,0,0,auth.uid(),
    v_categories,p_difficulty_min,p_difficulty_max
  ) RETURNING * INTO v_game;

  INSERT INTO public.game_events(game_id,event_type,payload)
  VALUES(v_game.id,'game_created',jsonb_build_object(
    'code',v_game.code,
    'player_limit',v_game.player_limit,
    'content_categories',v_game.content_categories,
    'difficulty_min',v_game.content_difficulty_min,
    'difficulty_max',v_game.content_difficulty_max
  ));
  RETURN v_game;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_game(integer,text[],smallint,smallint) TO authenticated;

-- Aquecimento: dificuldade 1 obrigatória; filtro de categoria da partida continua valendo.
CREATE OR REPLACE FUNCTION public.create_warmup_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_game public.games; v_round public.rounds; v_question public.questions; v_item public.round_items;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;
  SELECT * INTO v_game FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partida não encontrada.'; END IF;
  IF v_game.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode iniciar a rodada.'; END IF;
  IF v_game.status<>'warming_up' THEN RAISE EXCEPTION 'A partida não está no aquecimento.'; END IF;
  IF EXISTS(SELECT 1 FROM public.rounds WHERE game_id=v_game.id AND number=0) THEN RAISE EXCEPTION 'O aquecimento já foi criado.'; END IF;

  SELECT q.* INTO v_question
  FROM public.questions q
  WHERE q.active=true
    AND q.difficulty=1
    AND (
      coalesce(array_length(v_game.content_categories,1),0)=0
      OR EXISTS (
        SELECT 1 FROM unnest(v_game.content_categories) c
        WHERE lower(trim(c))=lower(trim(coalesce(q.category,'')))
      )
    )
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem perguntas fáceis ativas para o filtro desta sessão.'; END IF;

  INSERT INTO public.rounds(game_id,number,type,status,item_count,confirm_answer,started_at)
    VALUES(v_game.id,0,'warmup','active',GREATEST((SELECT count(*)-1 FROM public.players WHERE game_id=v_game.id),1),false,now()) RETURNING * INTO v_round;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at)
    VALUES(v_round.id,'question',v_question.id,1,'active',true,now()) RETURNING * INTO v_item;
  UPDATE public.games SET current_round=0,current_item=1 WHERE id=v_game.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(v_game.id,'round_started',jsonb_build_object('round_id',v_round.id,'round_type','warmup'));
  RETURN v_round;
END; $$;

CREATE OR REPLACE FUNCTION public.next_warmup_question(p_game_id uuid)
RETURNS public.round_items
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_game public.games; v_round public.rounds; v_question public.questions; v_item public.round_items; v_seq integer;
BEGIN
  SELECT * INTO v_game FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF v_game.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode apresentar a próxima pergunta.'; END IF;
  SELECT * INTO v_round FROM public.rounds WHERE game_id=v_game.id AND number=0 AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aquecimento não encontrado.'; END IF;
  IF EXISTS(SELECT 1 FROM public.round_items WHERE round_id=v_round.id AND status IN ('active','player_answering','result')) THEN RAISE EXCEPTION 'Ainda existe uma pergunta em andamento.'; END IF;
  SELECT coalesce(max(sequence),0)+1 INTO v_seq FROM public.round_items WHERE round_id=v_round.id;
  IF v_seq>v_round.item_count THEN RAISE EXCEPTION 'Todas as perguntas do aquecimento já foram apresentadas.'; END IF;

  SELECT q.* INTO v_question FROM public.questions q
  WHERE q.active=true
    AND q.difficulty=1
    AND (
      coalesce(array_length(v_game.content_categories,1),0)=0
      OR EXISTS (SELECT 1 FROM unnest(v_game.content_categories) c WHERE lower(trim(c))=lower(trim(coalesce(q.category,''))))
    )
    AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=v_round.id AND ri.content_id=q.id)
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem perguntas fáceis inéditas suficientes para o filtro desta sessão.'; END IF;

  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at)
    VALUES(v_round.id,'question',v_question.id,v_seq,'active',true,now()) RETURNING * INTO v_item;
  UPDATE public.games SET current_item=v_seq WHERE id=v_game.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(v_game.id,'item_started',jsonb_build_object('round_item_id',v_item.id,'sequence',v_seq));
  RETURN v_item;
END; $$;

-- Rodada 1: imagens filtradas pela sessão.
CREATE OR REPLACE FUNCTION public.create_image_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; c public.images; i public.round_items; n integer; conf boolean;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode iniciar a rodada.'; END IF;
  IF g.status<>'playing' OR g.current_round<>1 OR g.current_item<>0 THEN RAISE EXCEPTION 'A partida não está pronta para a Rodada 1.'; END IF;
  IF EXISTS(SELECT 1 FROM public.rounds WHERE game_id=g.id AND number=1) THEN RAISE EXCEPTION 'A Rodada 1 já foi criada.'; END IF;
  SELECT default_item_count,confirm_answer INTO n,conf FROM public.round_type_settings WHERE type='image';
  SELECT x.* INTO c FROM public.images x WHERE x.active=true
    AND (coalesce(array_length(g.content_categories,1),0)=0 OR EXISTS(SELECT 1 FROM unnest(g.content_categories) sc WHERE lower(trim(sc))=lower(trim(coalesce(x.category,'')))))
    AND (g.content_difficulty_min IS NULL OR x.difficulty>=g.content_difficulty_min)
    AND (g.content_difficulty_max IS NULL OR x.difficulty<=g.content_difficulty_max)
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem imagens disponíveis para o filtro desta sessão.'; END IF;
  INSERT INTO public.rounds(game_id,number,type,status,item_count,confirm_answer,started_at) VALUES(g.id,1,'image','active',n,conf,now()) RETURNING * INTO r;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'image',c.id,1,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=1 WHERE id=g.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(g.id,'round_started',jsonb_build_object('round_id',r.id,'round_number',1,'round_type','image'));
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.next_image_item(p_game_id uuid)
RETURNS public.round_items
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; c public.images; i public.round_items; seq integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode apresentar a próxima imagem.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=1 AND type='image' AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rodada de imagens não encontrada.'; END IF;
  UPDATE public.round_items SET status='finished' WHERE round_id=r.id AND status='result';
  IF EXISTS(SELECT 1 FROM public.round_items WHERE round_id=r.id AND status IN('active','player_answering')) THEN RAISE EXCEPTION 'Ainda existe uma imagem em andamento.'; END IF;
  SELECT coalesce(max(sequence),0)+1 INTO seq FROM public.round_items WHERE round_id=r.id;
  IF seq>r.item_count THEN RAISE EXCEPTION 'Todos os itens da rodada já foram apresentados.'; END IF;
  SELECT x.* INTO c FROM public.images x WHERE x.active=true
    AND (coalesce(array_length(g.content_categories,1),0)=0 OR EXISTS(SELECT 1 FROM unnest(g.content_categories) sc WHERE lower(trim(sc))=lower(trim(coalesce(x.category,'')))))
    AND (g.content_difficulty_min IS NULL OR x.difficulty>=g.content_difficulty_min)
    AND (g.content_difficulty_max IS NULL OR x.difficulty<=g.content_difficulty_max)
    AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=r.id AND ri.content_id=x.id)
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem imagens suficientes para o filtro desta sessão.'; END IF;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'image',c.id,seq,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=seq WHERE id=g.id;
  RETURN i;
END; $$;

-- Rodada 3: anagramas filtrados.
CREATE OR REPLACE FUNCTION public.create_anagram_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; c public.anagrams; i public.round_items; n integer; conf boolean;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode iniciar a rodada.'; END IF;
  IF g.status<>'playing' OR g.current_round<>3 OR g.current_item<>0 THEN RAISE EXCEPTION 'A partida não está pronta para a Rodada 3.'; END IF;
  SELECT default_item_count,confirm_answer INTO n,conf FROM public.round_type_settings WHERE type='anagram';
  SELECT x.* INTO c FROM public.anagrams x WHERE x.active=true
    AND (coalesce(array_length(g.content_categories,1),0)=0 OR EXISTS(SELECT 1 FROM unnest(g.content_categories) sc WHERE lower(trim(sc))=lower(trim(coalesce(x.category,'')))))
    AND (g.content_difficulty_min IS NULL OR x.difficulty>=g.content_difficulty_min)
    AND (g.content_difficulty_max IS NULL OR x.difficulty<=g.content_difficulty_max)
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem anagramas disponíveis para o filtro desta sessão.'; END IF;
  INSERT INTO public.rounds(game_id,number,type,status,item_count,confirm_answer,started_at) VALUES(g.id,3,'anagram','active',n,conf,now()) RETURNING * INTO r;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'anagram',c.id,1,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=1 WHERE id=g.id;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.next_anagram_item(p_game_id uuid)
RETURNS public.round_items
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; c public.anagrams; i public.round_items; seq integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode avançar.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=3 AND status='active' FOR UPDATE;
  UPDATE public.round_items SET status='finished' WHERE round_id=r.id AND status='result';
  IF EXISTS(SELECT 1 FROM public.round_items WHERE round_id=r.id AND status IN('active','player_answering')) THEN RAISE EXCEPTION 'Ainda existe um anagrama em andamento.'; END IF;
  SELECT coalesce(max(sequence),0)+1 INTO seq FROM public.round_items WHERE round_id=r.id;
  IF seq>r.item_count THEN RAISE EXCEPTION 'Todos os anagramas já foram apresentados.'; END IF;
  SELECT x.* INTO c FROM public.anagrams x WHERE x.active=true
    AND (coalesce(array_length(g.content_categories,1),0)=0 OR EXISTS(SELECT 1 FROM unnest(g.content_categories) sc WHERE lower(trim(sc))=lower(trim(coalesce(x.category,'')))))
    AND (g.content_difficulty_min IS NULL OR x.difficulty>=g.content_difficulty_min)
    AND (g.content_difficulty_max IS NULL OR x.difficulty<=g.content_difficulty_max)
    AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=r.id AND ri.content_id=x.id)
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem anagramas suficientes para o filtro desta sessão.'; END IF;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'anagram',c.id,seq,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=seq WHERE id=g.id;
  RETURN i;
END; $$;

-- Rodadas 2 e 4: perguntas filtradas.
DROP FUNCTION IF EXISTS public.create_multiple_choice_round(uuid,integer);
CREATE OR REPLACE FUNCTION public.create_multiple_choice_round(p_game_id uuid,p_round_number integer DEFAULT 2)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; q public.questions; i public.round_items; n integer; conf boolean;
BEGIN
  IF p_round_number NOT IN (2,4) THEN RAISE EXCEPTION 'Rodada inválida.'; END IF;
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode iniciar.'; END IF;
  IF g.status<>'playing' OR g.current_round<>p_round_number OR g.current_item<>0 THEN RAISE EXCEPTION 'A partida não está pronta para esta rodada.'; END IF;
  IF EXISTS(SELECT 1 FROM public.rounds WHERE game_id=g.id AND number=p_round_number) THEN RAISE EXCEPTION 'A rodada já foi criada.'; END IF;
  SELECT default_item_count,confirm_answer INTO n,conf FROM public.round_type_settings WHERE type='multiple_choice';
  SELECT x.* INTO q FROM public.questions x WHERE x.active=true
    AND (coalesce(array_length(g.content_categories,1),0)=0 OR EXISTS(SELECT 1 FROM unnest(g.content_categories) sc WHERE lower(trim(sc))=lower(trim(coalesce(x.category,'')))))
    AND (g.content_difficulty_min IS NULL OR x.difficulty>=g.content_difficulty_min)
    AND (g.content_difficulty_max IS NULL OR x.difficulty<=g.content_difficulty_max)
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem perguntas disponíveis para o filtro desta sessão.'; END IF;
  INSERT INTO public.rounds(game_id,number,type,status,item_count,confirm_answer,started_at) VALUES(g.id,p_round_number,'multiple_choice','active',n,conf,now()) RETURNING * INTO r;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'question',q.id,1,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=1 WHERE id=g.id;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.next_multiple_choice_item(p_game_id uuid,p_round_number integer)
RETURNS public.round_items
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; q public.questions; i public.round_items; seq integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode avançar.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=p_round_number AND type='multiple_choice' AND status='active' FOR UPDATE;
  UPDATE public.round_items SET status='finished' WHERE round_id=r.id AND status='result';
  IF EXISTS(SELECT 1 FROM public.round_items WHERE round_id=r.id AND status='active') THEN RAISE EXCEPTION 'Ainda existe uma pergunta ativa.'; END IF;
  SELECT coalesce(max(sequence),0)+1 INTO seq FROM public.round_items WHERE round_id=r.id;
  IF seq>r.item_count THEN RAISE EXCEPTION 'Todos os itens da rodada já foram apresentados.'; END IF;
  SELECT x.* INTO q FROM public.questions x WHERE x.active=true
    AND (coalesce(array_length(g.content_categories,1),0)=0 OR EXISTS(SELECT 1 FROM unnest(g.content_categories) sc WHERE lower(trim(sc))=lower(trim(coalesce(x.category,'')))))
    AND (g.content_difficulty_min IS NULL OR x.difficulty>=g.content_difficulty_min)
    AND (g.content_difficulty_max IS NULL OR x.difficulty<=g.content_difficulty_max)
    AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=r.id AND ri.content_id=x.id)
  ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem perguntas suficientes para o filtro desta sessão.'; END IF;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'question',q.id,seq,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=seq WHERE id=g.id;
  RETURN i;
END; $$;

-- Rodada 5: conjunto inteiro da rodada respeita o filtro da sessão.
CREATE OR REPLACE FUNCTION public.create_speed_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; n integer; conf boolean; actual integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode iniciar.'; END IF;
  IF g.status<>'playing' OR g.current_round<>5 OR g.current_item<>0 THEN RAISE EXCEPTION 'A partida não está pronta para a Rodada 5.'; END IF;
  SELECT default_item_count,confirm_answer INTO n,conf FROM public.round_type_settings WHERE type='speed';
  INSERT INTO public.rounds(game_id,number,type,status,item_count,confirm_answer,started_at) VALUES(g.id,5,'speed','active',n,conf,now()) RETURNING * INTO r;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at)
    SELECT r.id,'question',q.id,(row_number() over ())::int,'active',true,now()
    FROM (
      SELECT x.id FROM public.questions x
      WHERE x.active=true
        AND (coalesce(array_length(g.content_categories,1),0)=0 OR EXISTS(SELECT 1 FROM unnest(g.content_categories) sc WHERE lower(trim(sc))=lower(trim(coalesce(x.category,'')))))
        AND (g.content_difficulty_min IS NULL OR x.difficulty>=g.content_difficulty_min)
        AND (g.content_difficulty_max IS NULL OR x.difficulty<=g.content_difficulty_max)
      ORDER BY random() LIMIT n
    ) q;
  SELECT count(*) INTO actual FROM public.round_items WHERE round_id=r.id;
  IF actual=0 THEN RAISE EXCEPTION 'Não existem perguntas disponíveis para o filtro desta sessão.'; END IF;
  UPDATE public.rounds SET item_count=actual WHERE id=r.id RETURNING * INTO r;
  UPDATE public.games SET current_item=1 WHERE id=g.id;
  RETURN r;
END; $$;

COMMIT;
