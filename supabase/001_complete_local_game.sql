-- Quem Sabe, Sobe - banco completo para desenvolvimento local
-- Execute no SQL Editor do Supabase sobre o banco atual.
-- O script preserva os dados existentes e recria as RPCs do jogo.

-- ============================================================
-- 1. Tipos
-- ============================================================
DO $$ BEGIN
  CREATE TYPE public.game_status AS ENUM (
    'waiting','warming_up','playing','final_round','finished','cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.round_type AS ENUM (
    'warmup','image','multiple_choice','anagram','speed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.round_status AS ENUM (
    'waiting','ready','active','result','finished'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.round_item_status AS ENUM (
    'waiting','active','player_answering','result','finished'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.answer_status AS ENUM (
    'pending','confirmed','correct','incorrect'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.round_content_type AS ENUM (
    'question','anagram','image'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.game_event_type AS ENUM (
    'game_created','player_joined','player_left','game_started',
    'round_started','item_started','player_selected','answer_submitted',
    'answer_confirmed','answer_validated','position_changed','item_finished',
    'round_finished','game_finished'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 2. Tabelas base (CREATE IF NOT EXISTS para permitir setup novo)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(5) NOT NULL UNIQUE,
  status public.game_status NOT NULL DEFAULT 'waiting',
  player_limit integer NOT NULL CHECK (player_limit BETWEEN 2 AND 6),
  current_round integer NOT NULL DEFAULT 0,
  current_item integer NOT NULL DEFAULT 0,
  host_token uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  host_user_id uuid
);

CREATE TABLE IF NOT EXISTS public.players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  name varchar(50) NOT NULL,
  access_token uuid NOT NULL DEFAULT gen_random_uuid(),
  position integer,
  score integer NOT NULL DEFAULT 0,
  connected boolean NOT NULL DEFAULT true,
  joined_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid
);

DO $$ BEGIN
  ALTER TABLE public.players
    ADD CONSTRAINT players_position_check CHECK (position IS NULL OR position BETWEEN 1 AND 6);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS players_game_user_uidx
  ON public.players(game_id, user_id)
  WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS players_game_position_uidx
  ON public.players(game_id, position)
  WHERE position IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.round_type_settings (
  type public.round_type PRIMARY KEY,
  confirm_answer boolean NOT NULL DEFAULT false,
  default_item_count integer NOT NULL,
  description text
);

CREATE TABLE IF NOT EXISTS public.rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  number integer NOT NULL,
  type public.round_type NOT NULL,
  status public.round_status NOT NULL DEFAULT 'waiting',
  item_count integer NOT NULL DEFAULT 0,
  confirm_answer boolean NOT NULL DEFAULT false,
  started_at timestamptz,
  finished_at timestamptz,
  result_stage smallint NOT NULL DEFAULT 0 CHECK (result_stage BETWEEN 0 AND 2)
);
ALTER TABLE public.rounds ADD COLUMN IF NOT EXISTS result_stage smallint NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS rounds_game_number_uidx ON public.rounds(game_id, number);

CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question text NOT NULL,
  answer_a text NOT NULL,
  answer_b text NOT NULL,
  answer_c text NOT NULL,
  correct_answer char(1) NOT NULL CHECK (correct_answer IN ('A','B','C')),
  category varchar(100),
  difficulty smallint,
  active boolean NOT NULL DEFAULT true,
  used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_path text NOT NULL,
  answer text NOT NULL,
  category varchar(100),
  difficulty smallint,
  active boolean NOT NULL DEFAULT true,
  used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.anagrams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  word text,
  scrambled text,
  answer text,
  category varchar(100),
  difficulty smallint,
  active boolean NOT NULL DEFAULT true,
  used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS word text;
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS scrambled text;
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS answer text;
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS category varchar(100);
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS difficulty smallint;
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS used boolean NOT NULL DEFAULT false;
ALTER TABLE public.anagrams ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.round_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  content_type public.round_content_type NOT NULL,
  content_id uuid NOT NULL,
  sequence integer NOT NULL,
  status public.round_item_status NOT NULL DEFAULT 'waiting',
  presented boolean NOT NULL DEFAULT false,
  selected_player_id uuid REFERENCES public.players(id),
  selected_at timestamptz,
  presented_at timestamptz,
  finished_at timestamptz
);
ALTER TABLE public.round_items ADD COLUMN IF NOT EXISTS selected_at timestamptz;
ALTER TABLE public.round_items ADD COLUMN IF NOT EXISTS result_correct boolean;
CREATE UNIQUE INDEX IF NOT EXISTS round_items_round_sequence_uidx ON public.round_items(round_id, sequence);

-- Corrige bancos antigos onde content_type usava round_type.
DO $$
DECLARE v_udt text;
BEGIN
  SELECT udt_name INTO v_udt
  FROM information_schema.columns
  WHERE table_schema='public' AND table_name='round_items' AND column_name='content_type';
  IF v_udt IS NOT NULL AND v_udt <> 'round_content_type' THEN
    EXECUTE $q$
      ALTER TABLE public.round_items
      ALTER COLUMN content_type TYPE public.round_content_type
      USING (
        CASE content_type::text
          WHEN 'warmup' THEN 'question'
          WHEN 'multiple_choice' THEN 'question'
          WHEN 'speed' THEN 'question'
          WHEN 'anagram' THEN 'anagram'
          WHEN 'image' THEN 'image'
          WHEN 'question' THEN 'question'
          ELSE 'question'
        END
      )::public.round_content_type
    $q$;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_item_id uuid NOT NULL REFERENCES public.round_items(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  selected_answer char(1),
  status public.answer_status NOT NULL DEFAULT 'pending',
  correct boolean,
  answered_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS answers_item_player_uidx ON public.answers(round_item_id, player_id);

CREATE TABLE IF NOT EXISTS public.position_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  round_id uuid NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  position integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.position_history DROP CONSTRAINT IF EXISTS position_history_round_id_player_id_key;
ALTER TABLE public.position_history DROP CONSTRAINT IF EXISTS position_history_round_id_position_key;
CREATE INDEX IF NOT EXISTS idx_position_history_round_player
  ON public.position_history(round_id, player_id, created_at);
CREATE INDEX IF NOT EXISTS idx_position_history_round_position
  ON public.position_history(round_id, position, created_at);

CREATE TABLE IF NOT EXISTS public.score_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  round_id uuid NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  points integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.score_history ADD COLUMN IF NOT EXISTS game_id uuid REFERENCES public.games(id) ON DELETE CASCADE;
ALTER TABLE public.score_history ADD COLUMN IF NOT EXISTS round_id uuid REFERENCES public.rounds(id) ON DELETE CASCADE;
ALTER TABLE public.score_history ADD COLUMN IF NOT EXISTS player_id uuid REFERENCES public.players(id) ON DELETE CASCADE;
ALTER TABLE public.score_history ADD COLUMN IF NOT EXISTS points integer;
ALTER TABLE public.score_history ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS score_history_round_player_uidx ON public.score_history(round_id, player_id);

CREATE TABLE IF NOT EXISTS public.game_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  player_id uuid REFERENCES public.players(id) ON DELETE SET NULL,
  event_type public.game_event_type NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 3. Configuração das rodadas
-- ============================================================
INSERT INTO public.round_type_settings(type, confirm_answer, default_item_count, description)
VALUES
 ('warmup', false, 0, 'Aquecimento. Quantidade depende do número de jogadores.'),
 ('image', false, 5, 'Imagens reveladas progressivamente.'),
 ('multiple_choice', true, 10, 'Perguntas com três alternativas e confirmação.'),
 ('anagram', false, 10, 'Anagramas com resposta oral e validação do host.'),
 ('speed', false, 30, '60 segundos, até 30 perguntas por jogador.')
ON CONFLICT (type) DO UPDATE SET
  confirm_answer=EXCLUDED.confirm_answer,
  default_item_count=EXCLUDED.default_item_count,
  description=EXCLUDED.description;

-- ============================================================
-- 4. RLS de desenvolvimento local
-- Escritas que alteram o resultado continuam pelas RPCs SECURITY DEFINER.
-- ============================================================
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.round_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anagrams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.position_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_events ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['games','players','rounds','round_items','questions','images','anagrams','answers','position_history','score_history','game_events']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS dev_authenticated_read ON public.%I', t);
    EXECUTE format('CREATE POLICY dev_authenticated_read ON public.%I FOR SELECT TO authenticated USING (true)', t);
  END LOOP;
END $$;

-- ============================================================
-- 4.1 Administração de conteúdo (Admin v0.1)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

DROP POLICY IF EXISTS admin_users_read_self ON public.admin_users;
CREATE POLICY admin_users_read_self ON public.admin_users
FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS admin_questions_insert ON public.questions;
CREATE POLICY admin_questions_insert ON public.questions
FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS admin_questions_update ON public.questions;
CREATE POLICY admin_questions_update ON public.questions
FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS admin_questions_delete ON public.questions;
CREATE POLICY admin_questions_delete ON public.questions
FOR DELETE TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS questions_admin_active_idx ON public.questions(active);
CREATE INDEX IF NOT EXISTS questions_admin_category_idx ON public.questions(category);
CREATE INDEX IF NOT EXISTS questions_admin_difficulty_idx ON public.questions(difficulty);

-- ============================================================
-- 5. Helpers
-- ============================================================
CREATE OR REPLACE FUNCTION public.generate_game_code()
RETURNS varchar
LANGUAGE plpgsql
AS $$
DECLARE v_code varchar(5); i integer;
BEGIN
  LOOP
    v_code := '';
    FOR i IN 1..5 LOOP
      v_code := v_code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', floor(random()*32)::int + 1, 1);
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM public.games WHERE code=v_code) THEN RETURN v_code; END IF;
  END LOOP;
END; $$;

CREATE OR REPLACE FUNCTION public.award_position_points(p_game_id uuid, p_round_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_count integer; r record; v_points integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.players WHERE game_id=p_game_id;
  FOR r IN SELECT id, position FROM public.players WHERE game_id=p_game_id ORDER BY position LOOP
    v_points := (v_count - r.position + 1) * 10;
    UPDATE public.players SET score=score+v_points WHERE id=r.id;
    INSERT INTO public.score_history(game_id,round_id,player_id,points)
      VALUES(p_game_id,p_round_id,r.id,v_points)
      ON CONFLICT (round_id,player_id) DO NOTHING;
  END LOOP;
END; $$;

CREATE OR REPLACE FUNCTION public.swap_single_player_position(
  p_game_id uuid, p_round_id uuid, p_player_id uuid, p_correct boolean
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_player public.players; v_other public.players; v_count integer; v_old integer; v_new integer;
BEGIN
  SELECT * INTO v_player FROM public.players WHERE id=p_player_id AND game_id=p_game_id FOR UPDATE;
  IF NOT FOUND OR v_player.position IS NULL THEN RAISE EXCEPTION 'Jogador inválido ou sem posição.'; END IF;
  SELECT count(*) INTO v_count FROM public.players WHERE game_id=p_game_id;
  v_old := v_player.position; v_new := v_old;
  IF p_correct AND v_old>1 THEN v_new:=v_old-1;
  ELSIF NOT p_correct AND v_old<v_count THEN v_new:=v_old+1;
  END IF;
  IF v_new<>v_old THEN
    SELECT * INTO v_other FROM public.players WHERE game_id=p_game_id AND position=v_new FOR UPDATE;
    UPDATE public.players SET position=NULL WHERE id=v_player.id;
    UPDATE public.players SET position=v_old WHERE id=v_other.id;
    UPDATE public.players SET position=v_new WHERE id=v_player.id;
    INSERT INTO public.position_history(game_id,round_id,player_id,position)
      VALUES(p_game_id,p_round_id,v_player.id,v_new),(p_game_id,p_round_id,v_other.id,v_old);
    INSERT INTO public.game_events(game_id,player_id,event_type,payload)
      VALUES(p_game_id,v_player.id,'position_changed',jsonb_build_object('round_id',p_round_id,'from',v_old,'to',v_new));
  END IF;
  RETURN v_new;
END; $$;

-- ============================================================
-- 6. Sala / lobby
-- ============================================================
CREATE OR REPLACE FUNCTION public.create_game(p_player_limit integer)
RETURNS public.games
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_game public.games;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;
  IF p_player_limit IS NULL OR p_player_limit<2 OR p_player_limit>6 THEN
    RAISE EXCEPTION 'A partida deve possuir entre 2 e 6 jogadores.';
  END IF;
  INSERT INTO public.games(code,status,player_limit,current_round,current_item,host_user_id)
    VALUES(public.generate_game_code(),'waiting',p_player_limit,0,0,auth.uid()) RETURNING * INTO v_game;
  INSERT INTO public.game_events(game_id,event_type,payload)
    VALUES(v_game.id,'game_created',jsonb_build_object('code',v_game.code,'player_limit',v_game.player_limit));
  RETURN v_game;
END; $$;

CREATE OR REPLACE FUNCTION public.join_game(p_game_code varchar, p_name varchar)
RETURNS public.players
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_game public.games; v_player public.players;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;
  IF p_name IS NULL OR length(trim(p_name))=0 THEN RAISE EXCEPTION 'Nome inválido.'; END IF;
  SELECT * INTO v_game FROM public.games WHERE code=upper(trim(p_game_code)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partida não encontrada.'; END IF;
  SELECT * INTO v_player FROM public.players WHERE game_id=v_game.id AND user_id=auth.uid() LIMIT 1;
  IF FOUND THEN RETURN v_player; END IF;
  IF v_game.status<>'waiting' THEN RAISE EXCEPTION 'Esta partida não está aceitando jogadores.'; END IF;
  IF (SELECT count(*) FROM public.players WHERE game_id=v_game.id)>=v_game.player_limit THEN RAISE EXCEPTION 'A partida está cheia.'; END IF;
  INSERT INTO public.players(game_id,name,user_id,position,score,connected)
    VALUES(v_game.id,trim(p_name),auth.uid(),NULL,0,true) RETURNING * INTO v_player;
  INSERT INTO public.game_events(game_id,player_id,event_type,payload)
    VALUES(v_game.id,v_player.id,'player_joined',jsonb_build_object('name',v_player.name));
  RETURN v_player;
END; $$;

CREATE OR REPLACE FUNCTION public.start_game(p_game_id uuid)
RETURNS public.games
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_game public.games;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;
  SELECT * INTO v_game FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partida não encontrada.'; END IF;
  IF v_game.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode iniciar a partida.'; END IF;
  IF v_game.status<>'waiting' THEN RAISE EXCEPTION 'Esta partida não pode ser iniciada.'; END IF;
  IF (SELECT count(*) FROM public.players WHERE game_id=v_game.id)<2 THEN RAISE EXCEPTION 'São necessários pelo menos 2 jogadores.'; END IF;
  UPDATE public.games SET status='warming_up',started_at=now(),current_round=0,current_item=0 WHERE id=v_game.id RETURNING * INTO v_game;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(v_game.id,'game_started',jsonb_build_object('status','warming_up'));
  RETURN v_game;
END; $$;

-- ============================================================
-- 7. Aquecimento
-- ============================================================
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
  SELECT * INTO v_question FROM public.questions WHERE active=true ORDER BY random() LIMIT 1;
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
    WHERE q.active=true AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=v_round.id AND ri.content_id=q.id)
    ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN SELECT * INTO v_question FROM public.questions WHERE active=true ORDER BY random() LIMIT 1; END IF;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at)
    VALUES(v_round.id,'question',v_question.id,v_seq,'active',true,now()) RETURNING * INTO v_item;
  UPDATE public.games SET current_item=v_seq WHERE id=v_game.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(v_game.id,'item_started',jsonb_build_object('round_item_id',v_item.id,'sequence',v_seq));
  RETURN v_item;
END; $$;

CREATE OR REPLACE FUNCTION public.claim_warmup_answer(p_round_item_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_item public.round_items; v_round public.rounds; v_game public.games; v_player public.players; v_selected uuid;
BEGIN
  SELECT * INTO v_item FROM public.round_items WHERE id=p_round_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
  SELECT * INTO v_round FROM public.rounds WHERE id=v_item.round_id;
  SELECT * INTO v_game FROM public.games WHERE id=v_round.game_id;
  IF v_round.type<>'warmup' OR v_round.status<>'active' OR v_game.status<>'warming_up' THEN RAISE EXCEPTION 'Aquecimento não está ativo.'; END IF;
  SELECT * INTO v_player FROM public.players WHERE game_id=v_game.id AND user_id=auth.uid() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jogador não encontrado nesta partida.'; END IF;
  IF v_player.position IS NOT NULL THEN RAISE EXCEPTION 'Você já possui uma posição no aquecimento.'; END IF;
  UPDATE public.round_items SET selected_player_id=v_player.id,selected_at=now(),status='player_answering'
    WHERE id=p_round_item_id AND selected_player_id IS NULL AND status='active'
    RETURNING selected_player_id INTO v_selected;
  IF v_selected IS NULL THEN SELECT selected_player_id INTO v_selected FROM public.round_items WHERE id=p_round_item_id; END IF;
  RETURN v_selected;
END; $$;

CREATE OR REPLACE FUNCTION public.resolve_warmup_answer(p_round_item_id uuid,p_correct boolean)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_item public.round_items; v_round public.rounds; v_game public.games; v_player public.players;
  v_count integer; v_pos integer; v_left integer; v_last public.players; v_remaining integer;
BEGIN
  SELECT * INTO v_item FROM public.round_items WHERE id=p_round_item_id FOR UPDATE;
  SELECT * INTO v_round FROM public.rounds WHERE id=v_item.round_id FOR UPDATE;
  SELECT * INTO v_game FROM public.games WHERE id=v_round.game_id FOR UPDATE;
  IF v_game.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode confirmar.'; END IF;
  IF v_item.status<>'player_answering' OR v_item.selected_player_id IS NULL THEN RAISE EXCEPTION 'Nenhum jogador está respondendo.'; END IF;
  SELECT * INTO v_player FROM public.players WHERE id=v_item.selected_player_id;
  SELECT count(*) INTO v_count FROM public.players WHERE game_id=v_game.id;
  IF p_correct THEN
    SELECT min(s.n) INTO v_pos FROM generate_series(1,v_count) AS s(n) WHERE NOT EXISTS(SELECT 1 FROM public.players p WHERE p.game_id=v_game.id AND p.position=s.n);
  ELSE
    SELECT max(s.n) INTO v_pos FROM generate_series(1,v_count) AS s(n) WHERE NOT EXISTS(SELECT 1 FROM public.players p WHERE p.game_id=v_game.id AND p.position=s.n);
  END IF;
  UPDATE public.players SET position=v_pos WHERE id=v_player.id;
  INSERT INTO public.position_history(game_id,round_id,player_id,position) VALUES(v_game.id,v_round.id,v_player.id,v_pos);
  UPDATE public.round_items SET status='finished',finished_at=now() WHERE id=v_item.id;
  INSERT INTO public.game_events(game_id,player_id,event_type,payload) VALUES(v_game.id,v_player.id,'answer_validated',jsonb_build_object('correct',p_correct,'position',v_pos));
  SELECT count(*) INTO v_left FROM public.players WHERE game_id=v_game.id AND position IS NULL;
  IF v_left=1 THEN
    SELECT * INTO v_last FROM public.players WHERE game_id=v_game.id AND position IS NULL LIMIT 1;
    SELECT min(s.n) INTO v_remaining FROM generate_series(1,v_count) AS s(n) WHERE NOT EXISTS(SELECT 1 FROM public.players p WHERE p.game_id=v_game.id AND p.position=s.n);
    UPDATE public.players SET position=v_remaining WHERE id=v_last.id;
    INSERT INTO public.position_history(game_id,round_id,player_id,position) VALUES(v_game.id,v_round.id,v_last.id,v_remaining);
    UPDATE public.rounds SET status='finished',finished_at=now() WHERE id=v_round.id;
    UPDATE public.games SET status='playing',current_round=1,current_item=0 WHERE id=v_game.id;
    INSERT INTO public.game_events(game_id,event_type,payload) VALUES(v_game.id,'round_finished',jsonb_build_object('round_id',v_round.id,'round_type','warmup'));
  END IF;
  RETURN v_pos;
END; $$;

-- ============================================================
-- 8. Rodadas de resposta única: imagem/anagrama
-- ============================================================
CREATE OR REPLACE FUNCTION public.claim_single_answer(p_round_item_id uuid,p_expected_type public.round_type)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_item public.round_items; v_round public.rounds; v_game public.games; v_player public.players; v_selected uuid;
BEGIN
  SELECT * INTO v_item FROM public.round_items WHERE id=p_round_item_id;
  SELECT * INTO v_round FROM public.rounds WHERE id=v_item.round_id;
  SELECT * INTO v_game FROM public.games WHERE id=v_round.game_id;
  IF v_round.type<>p_expected_type OR v_round.status<>'active' OR v_game.status<>'playing' THEN RAISE EXCEPTION 'Item não está disponível.'; END IF;
  SELECT * INTO v_player FROM public.players WHERE game_id=v_game.id AND user_id=auth.uid() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jogador não encontrado nesta partida.'; END IF;
  UPDATE public.round_items SET selected_player_id=v_player.id,selected_at=now(),status='player_answering'
    WHERE id=p_round_item_id AND selected_player_id IS NULL AND status='active'
    RETURNING selected_player_id INTO v_selected;
  IF v_selected IS NULL THEN SELECT selected_player_id INTO v_selected FROM public.round_items WHERE id=p_round_item_id; END IF;
  RETURN v_selected;
END; $$;

CREATE OR REPLACE FUNCTION public.resolve_single_answer(p_round_item_id uuid,p_correct boolean,p_expected_type public.round_type)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_item public.round_items; v_round public.rounds; v_game public.games; v_new integer;
BEGIN
  SELECT * INTO v_item FROM public.round_items WHERE id=p_round_item_id FOR UPDATE;
  SELECT * INTO v_round FROM public.rounds WHERE id=v_item.round_id FOR UPDATE;
  SELECT * INTO v_game FROM public.games WHERE id=v_round.game_id FOR UPDATE;
  IF v_game.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode confirmar.'; END IF;
  IF v_round.type<>p_expected_type OR v_item.status<>'player_answering' OR v_item.selected_player_id IS NULL THEN RAISE EXCEPTION 'Nenhum jogador está respondendo.'; END IF;
  v_new := public.swap_single_player_position(v_game.id,v_round.id,v_item.selected_player_id,p_correct);
  UPDATE public.round_items SET status='result',result_correct=p_correct,finished_at=now() WHERE id=v_item.id;
  INSERT INTO public.game_events(game_id,player_id,event_type,payload)
    VALUES(v_game.id,v_item.selected_player_id,'answer_validated',jsonb_build_object('correct',p_correct,'new_position',v_new,'round_item_id',v_item.id));
  RETURN v_new;
END; $$;

CREATE OR REPLACE FUNCTION public.claim_image_answer(p_round_item_id uuid) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.claim_single_answer(p_round_item_id,'image'); $$;
CREATE OR REPLACE FUNCTION public.resolve_image_answer(p_round_item_id uuid,p_correct boolean) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.resolve_single_answer(p_round_item_id,p_correct,'image'); $$;
CREATE OR REPLACE FUNCTION public.claim_anagram_answer(p_round_item_id uuid) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.claim_single_answer(p_round_item_id,'anagram'); $$;
CREATE OR REPLACE FUNCTION public.resolve_anagram_answer(p_round_item_id uuid,p_correct boolean) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.resolve_single_answer(p_round_item_id,p_correct,'anagram'); $$;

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
  SELECT * INTO c FROM public.images WHERE active=true ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem imagens disponíveis.'; END IF;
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
  SELECT x.* INTO c FROM public.images x WHERE x.active=true AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=r.id AND ri.content_id=x.id) ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem imagens suficientes para esta rodada.'; END IF;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'image',c.id,seq,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=seq WHERE id=g.id;
  RETURN i;
END; $$;

CREATE OR REPLACE FUNCTION public.finish_image_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; done integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode encerrar a rodada.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=1 AND type='image' AND status='active' FOR UPDATE;
  UPDATE public.round_items SET status='finished' WHERE round_id=r.id AND status='result';
  SELECT count(*) INTO done FROM public.round_items WHERE round_id=r.id AND status='finished';
  IF done<r.item_count THEN RAISE EXCEPTION 'Ainda existem imagens pendentes nesta rodada.'; END IF;
  PERFORM public.award_position_points(g.id,r.id);
  UPDATE public.rounds SET status='finished',finished_at=now() WHERE id=r.id RETURNING * INTO r;
  UPDATE public.games SET current_round=2,current_item=0 WHERE id=g.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(g.id,'round_finished',jsonb_build_object('round_id',r.id,'round_number',1));
  RETURN r;
END; $$;

-- Anagramas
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
  SELECT * INTO c FROM public.anagrams WHERE active=true ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem anagramas disponíveis.'; END IF;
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
  SELECT x.* INTO c FROM public.anagrams x WHERE x.active=true AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=r.id AND ri.content_id=x.id) ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem anagramas suficientes.'; END IF;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'anagram',c.id,seq,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=seq WHERE id=g.id;
  RETURN i;
END; $$;

CREATE OR REPLACE FUNCTION public.finish_anagram_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; done integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode encerrar.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=3 AND status='active' FOR UPDATE;
  UPDATE public.round_items SET status='finished' WHERE round_id=r.id AND status='result';
  SELECT count(*) INTO done FROM public.round_items WHERE round_id=r.id AND status='finished';
  IF done<r.item_count THEN RAISE EXCEPTION 'Ainda existem anagramas pendentes.'; END IF;
  PERFORM public.award_position_points(g.id,r.id);
  UPDATE public.rounds SET status='finished',finished_at=now() WHERE id=r.id RETURNING * INTO r;
  UPDATE public.games SET current_round=4,current_item=0 WHERE id=g.id;
  RETURN r;
END; $$;

-- ============================================================
-- 9. Múltipla escolha (Rodadas 2 e 4)
-- ============================================================
DROP FUNCTION IF EXISTS public.create_multiple_choice_round(uuid);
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
  SELECT * INTO q FROM public.questions WHERE active=true ORDER BY random() LIMIT 1;
  INSERT INTO public.rounds(game_id,number,type,status,item_count,confirm_answer,started_at) VALUES(g.id,p_round_number,'multiple_choice','active',n,conf,now()) RETURNING * INTO r;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'question',q.id,1,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=1 WHERE id=g.id;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.save_multiple_choice_answer(p_round_item_id uuid,p_selected_answer char)
RETURNS public.answers
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE i public.round_items; r public.rounds; g public.games; p public.players; a public.answers;
BEGIN
  IF upper(p_selected_answer) NOT IN ('A','B','C') THEN RAISE EXCEPTION 'Alternativa inválida.'; END IF;
  SELECT * INTO i FROM public.round_items WHERE id=p_round_item_id;
  SELECT * INTO r FROM public.rounds WHERE id=i.round_id;
  SELECT * INTO g FROM public.games WHERE id=r.game_id;
  IF r.type<>'multiple_choice' OR i.status<>'active' THEN RAISE EXCEPTION 'Pergunta não está disponível.'; END IF;
  SELECT * INTO p FROM public.players WHERE game_id=g.id AND user_id=auth.uid() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jogador não encontrado nesta partida.'; END IF;
  IF EXISTS(SELECT 1 FROM public.answers WHERE round_item_id=i.id AND player_id=p.id AND status IN ('confirmed','correct','incorrect')) THEN
    RAISE EXCEPTION 'A resposta já foi confirmada e não pode ser alterada.';
  END IF;
  INSERT INTO public.answers(round_item_id,player_id,selected_answer,status,answered_at,correct,confirmed_at)
    VALUES(i.id,p.id,upper(p_selected_answer),'pending',now(),NULL,NULL)
    ON CONFLICT (round_item_id,player_id) DO UPDATE SET selected_answer=EXCLUDED.selected_answer,status='pending',answered_at=now(),correct=NULL,confirmed_at=NULL
    RETURNING * INTO a;
  RETURN a;
END; $$;

CREATE OR REPLACE FUNCTION public.confirm_multiple_choice_answer(p_round_item_id uuid)
RETURNS public.answers
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE r public.rounds; g public.games; p public.players; a public.answers;
BEGIN
  SELECT ro.* INTO r FROM public.rounds ro JOIN public.round_items i ON i.round_id=ro.id WHERE i.id=p_round_item_id;
  SELECT * INTO g FROM public.games WHERE id=r.game_id;
  SELECT * INTO p FROM public.players WHERE game_id=g.id AND user_id=auth.uid() LIMIT 1;
  UPDATE public.answers SET status='confirmed',confirmed_at=now()
    WHERE round_item_id=p_round_item_id AND player_id=p.id AND selected_answer IS NOT NULL AND status='pending'
    RETURNING * INTO a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selecione uma alternativa antes de confirmar.'; END IF;
  RETURN a;
END; $$;

CREATE OR REPLACE FUNCTION public.validate_multiple_choice_item(p_round_item_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE i public.round_items; r public.rounds; g public.games; q public.questions; player_count integer; confirmed_count integer;
  ordered_ids uuid[]; pid uuid; idx integer:=0;
BEGIN
  SELECT * INTO i FROM public.round_items WHERE id=p_round_item_id FOR UPDATE;
  SELECT * INTO r FROM public.rounds WHERE id=i.round_id FOR UPDATE;
  SELECT * INTO g FROM public.games WHERE id=r.game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode validar.'; END IF;
  IF r.type<>'multiple_choice' OR i.status<>'active' THEN RAISE EXCEPTION 'Pergunta não está ativa.'; END IF;
  SELECT count(*) INTO player_count FROM public.players WHERE game_id=g.id;
  SELECT count(*) INTO confirmed_count FROM public.answers WHERE round_item_id=i.id AND status='confirmed';
  IF confirmed_count<player_count THEN RAISE EXCEPTION 'Ainda existem jogadores sem resposta confirmada.'; END IF;
  SELECT * INTO q FROM public.questions WHERE id=i.content_id;
  UPDATE public.answers SET correct=(upper(selected_answer)=q.correct_answer),status=CASE WHEN upper(selected_answer)=q.correct_answer THEN 'correct'::public.answer_status ELSE 'incorrect'::public.answer_status END
    WHERE round_item_id=i.id;
  SELECT array_agg(p.id ORDER BY CASE WHEN a.correct THEN 0 ELSE 1 END,p.position)
    INTO ordered_ids FROM public.players p JOIN public.answers a ON a.player_id=p.id AND a.round_item_id=i.id WHERE p.game_id=g.id;
  -- reorganiza sem violar o índice único de posição e registra a nova posição
  UPDATE public.players SET position=NULL WHERE game_id=g.id;
  FOREACH pid IN ARRAY ordered_ids LOOP
    idx:=idx+1;
    UPDATE public.players SET position=idx WHERE id=pid;
    INSERT INTO public.position_history(game_id,round_id,player_id,position) VALUES(g.id,r.id,pid,idx);
  END LOOP;
  UPDATE public.round_items SET status='result',finished_at=now() WHERE id=i.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(g.id,'answer_validated',jsonb_build_object('round_item_id',i.id));
  RETURN confirmed_count;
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
  SELECT x.* INTO q FROM public.questions x WHERE x.active=true AND NOT EXISTS(SELECT 1 FROM public.round_items ri WHERE ri.round_id=r.id AND ri.content_id=x.id) ORDER BY random() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não existem perguntas suficientes para esta rodada.'; END IF;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at) VALUES(r.id,'question',q.id,seq,'active',true,now()) RETURNING * INTO i;
  UPDATE public.games SET current_item=seq WHERE id=g.id;
  RETURN i;
END; $$;

CREATE OR REPLACE FUNCTION public.finish_multiple_choice_round(p_game_id uuid,p_round_number integer)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; done integer; next_round integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode encerrar.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=p_round_number AND type='multiple_choice' AND status='active' FOR UPDATE;
  UPDATE public.round_items SET status='finished' WHERE round_id=r.id AND status='result';
  SELECT count(*) INTO done FROM public.round_items WHERE round_id=r.id AND status='finished';
  IF done<r.item_count THEN RAISE EXCEPTION 'Ainda existem perguntas pendentes.'; END IF;
  PERFORM public.award_position_points(g.id,r.id);
  UPDATE public.rounds SET status='finished',finished_at=now() WHERE id=r.id RETURNING * INTO r;
  next_round := CASE WHEN p_round_number=2 THEN 3 ELSE 5 END;
  UPDATE public.games SET current_round=next_round,current_item=0 WHERE id=g.id;
  RETURN r;
END; $$;

-- ============================================================
-- 10. Rodada 5 - 60 segundos
-- ============================================================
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
    FROM (SELECT id FROM public.questions WHERE active=true ORDER BY random() LIMIT n) q;
  SELECT count(*) INTO actual FROM public.round_items WHERE round_id=r.id;
  UPDATE public.rounds SET item_count=actual WHERE id=r.id RETURNING * INTO r;
  UPDATE public.games SET current_item=1 WHERE id=g.id;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.submit_speed_answer(p_round_item_id uuid,p_selected_answer char)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE i public.round_items; r public.rounds; g public.games; p public.players; q public.questions; ok boolean;
BEGIN
  IF upper(p_selected_answer) NOT IN ('A','B','C') THEN RAISE EXCEPTION 'Alternativa inválida.'; END IF;
  SELECT * INTO i FROM public.round_items WHERE id=p_round_item_id;
  SELECT * INTO r FROM public.rounds WHERE id=i.round_id;
  SELECT * INTO g FROM public.games WHERE id=r.game_id;
  IF r.type<>'speed' OR r.status<>'active' THEN RAISE EXCEPTION 'Rodada não está ativa.'; END IF;
  IF now()>r.started_at+interval '60 seconds' THEN RAISE EXCEPTION 'O tempo terminou.'; END IF;
  SELECT * INTO p FROM public.players WHERE game_id=g.id AND user_id=auth.uid() LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jogador não encontrado nesta partida.'; END IF;
  IF EXISTS(SELECT 1 FROM public.answers WHERE round_item_id=i.id AND player_id=p.id) THEN RAISE EXCEPTION 'Pergunta já respondida.'; END IF;
  SELECT * INTO q FROM public.questions WHERE id=i.content_id;
  ok := upper(p_selected_answer)=q.correct_answer;
  INSERT INTO public.answers(round_item_id,player_id,selected_answer,status,correct,answered_at,confirmed_at)
    VALUES(i.id,p.id,upper(p_selected_answer),CASE WHEN ok THEN 'correct'::public.answer_status ELSE 'incorrect'::public.answer_status END,ok,now(),now());
  RETURN ok;
END; $$;

CREATE OR REPLACE FUNCTION public.get_speed_remaining_seconds(p_game_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE r public.rounds; remaining integer;
BEGIN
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

CREATE OR REPLACE FUNCTION public.set_speed_result_stage(p_game_id uuid,p_stage integer)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds;
BEGIN
  IF p_stage NOT IN (1,2) THEN RAISE EXCEPTION 'Etapa de resultado inválida.'; END IF;
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode revelar os resultados.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=5 AND type='speed' AND status='active' FOR UPDATE;
  IF clock_timestamp()<r.started_at+interval '60 seconds' THEN RAISE EXCEPTION 'Os 60 segundos ainda não terminaram.'; END IF;
  IF p_stage<r.result_stage OR p_stage>r.result_stage+1 THEN RAISE EXCEPTION 'Etapa de revelação inválida.'; END IF;
  UPDATE public.rounds SET result_stage=p_stage WHERE id=r.id RETURNING * INTO r;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.finish_speed_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games; r public.rounds; n integer; max_correct integer; p record; pts integer;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode encerrar.'; END IF;
  SELECT * INTO r FROM public.rounds WHERE game_id=g.id AND number=5 AND type='speed' AND status='active' FOR UPDATE;
  IF now()<r.started_at+interval '60 seconds' AND EXISTS(
    SELECT 1 FROM public.players p2 WHERE p2.game_id=g.id AND (SELECT count(*) FROM public.answers a JOIN public.round_items ri ON ri.id=a.round_item_id WHERE ri.round_id=r.id AND a.player_id=p2.id)<r.item_count
  ) THEN RAISE EXCEPTION 'Os 60 segundos ainda não terminaram.'; END IF;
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

CREATE OR REPLACE FUNCTION public.finish_game(p_game_id uuid)
RETURNS public.games
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE g public.games;
BEGIN
  SELECT * INTO g FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF g.host_user_id<>auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode finalizar.'; END IF;
  IF g.status<>'final_round' THEN RAISE EXCEPTION 'O resultado final ainda não está disponível.'; END IF;
  UPDATE public.games SET status='finished',finished_at=now() WHERE id=g.id RETURNING * INTO g;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(g.id,'game_finished','{}');
  RETURN g;
END; $$;

-- ============================================================
-- 11. Conteúdo de desenvolvimento
-- ============================================================
WITH seed(question,a,b,c,correct,category,difficulty) AS (
VALUES
('Qual é a capital do Brasil?','São Paulo','Brasília','Rio de Janeiro','B','Geografia',1),
('Qual planeta é conhecido como Planeta Vermelho?','Vênus','Marte','Júpiter','B','Ciência',1),
('Quantos lados tem um hexágono?','5','6','7','B','Conhecimentos Gerais',1),
('Quem pintou a Mona Lisa?','Leonardo da Vinci','Michelangelo','Pablo Picasso','A','Arte',1),
('Qual é o maior planeta do Sistema Solar?','Saturno','Júpiter','Netuno','B','Ciência',1),
('Qual oceano é o maior do mundo?','Atlântico','Pacífico','Índico','B','Geografia',1),
('Quantos minutos há em uma hora?','50','60','100','B','Conhecimentos Gerais',1),
('Qual animal é conhecido como rei da selva?','Leão','Tigre','Elefante','A','Animais',1),
('Qual é a fórmula química da água?','CO2','H2O','O2','B','Ciência',1),
('Em qual continente fica o Egito?','África','Ásia','Europa','A','Geografia',1),
('Qual instrumento possui teclas pretas e brancas?','Violino','Piano','Flauta','B','Música',1),
('Qual cor resulta da mistura de azul e amarelo?','Verde','Roxo','Laranja','A','Arte',1),
('Quantos dias tem uma semana?','5','7','10','B','Conhecimentos Gerais',1),
('Qual destes é um mamífero?','Tubarão','Golfinho','Polvo','B','Animais',1),
('Qual país tem formato aproximado de uma bota?','Itália','França','Portugal','A','Geografia',1),
('Qual metal é representado pelo símbolo Au?','Prata','Ouro','Cobre','B','Ciência',2),
('Qual é o primeiro mês do ano?','Janeiro','Março','Dezembro','A','Conhecimentos Gerais',1),
('Qual destes esportes usa uma cesta?','Basquete','Futebol','Tênis','A','Esportes',1),
('Qual é a capital da Argentina?','Lima','Buenos Aires','Santiago','B','Geografia',1),
('Quantos planetas há no Sistema Solar?','7','8','9','B','Ciência',1),
('Qual personagem vive em Gotham City?','Batman','Superman','Homem-Aranha','A','Cultura Pop',1),
('Qual destes animais põe ovos?','Galinha','Cachorro','Gato','A','Animais',1),
('Qual é o resultado de 9 x 7?','56','63','72','B','Matemática',1),
('Qual é a capital do Japão?','Pequim','Tóquio','Seul','B','Geografia',1),
('Qual gás as plantas absorvem principalmente?','Oxigênio','Dióxido de carbono','Hélio','B','Ciência',2),
('Quantos segundos há em um minuto?','30','60','90','B','Conhecimentos Gerais',1),
('Quem escreveu Dom Quixote?','Miguel de Cervantes','William Shakespeare','Machado de Assis','A','Literatura',2),
('Qual destes é um país da América do Sul?','Canadá','Chile','México','B','Geografia',1),
('Qual é o maior animal terrestre?','Elefante africano','Girafa','Rinoceronte','A','Animais',1),
('Qual planeta tem anéis mais visíveis?','Marte','Saturno','Mercúrio','B','Ciência',1),
('Qual destes é um navegador de internet?','Chrome','Excel','PowerPoint','A','Tecnologia',1),
('Qual é o idioma oficial do Brasil?','Espanhol','Português','Inglês','B','Conhecimentos Gerais',1),
('Quantas cores tradicionais tem o arco-íris?','5','7','9','B','Ciência',1),
('Qual destes é um instrumento de cordas?','Violão','Trompete','Bateria','A','Música',1),
('Qual é o ponto de congelamento da água em Celsius?','0','32','100','A','Ciência',1)
)
INSERT INTO public.questions(question,answer_a,answer_b,answer_c,correct_answer,category,difficulty,active,used)
SELECT s.question,s.a,s.b,s.c,s.correct,s.category,s.difficulty,true,false FROM seed s
WHERE NOT EXISTS(SELECT 1 FROM public.questions q WHERE q.question=s.question);

WITH seed(scrambled,answer,category,difficulty) AS (
VALUES
('SILARB','BRASIL','Países',1),('TAPLANE','PLANETA','Ciência',1),('OÃUTBAR','TUBARÃO','Animais',1),
('NIOPA','PIANO','Música',1),('FETELANE','ELEFANTE','Animais',1),('OQURAD','QUADRO','Arte',1),
('FÁCIRA','ÁFRICA','Geografia',1),('NTERTIEN','INTERNET','Tecnologia',2),('LOTEFUB','FUTEBOL','Esportes',1),('NORTUSA','SATURNO','Ciência',1)
)
INSERT INTO public.anagrams(word,scrambled,answer,category,difficulty,active,used)
SELECT s.answer,s.scrambled,s.answer,s.category,s.difficulty,true,false FROM seed s
WHERE NOT EXISTS(SELECT 1 FROM public.anagrams a WHERE upper(a.answer)=upper(s.answer));

-- Mantém os paths já usados no projeto. Faça upload desses arquivos no bucket game-images/images.
WITH seed(path,answer,category) AS (
VALUES ('images/teste-1.jpg','Torre Eiffel','Lugares'),('images/teste-2.jpg','Cristo Redentor','Lugares'),
('images/teste-3.jpg','Mona Lisa','Arte'),('images/teste-4.jpg','Tubarão','Animais'),('images/teste-5.jpg','Saturno','Ciência')
)
INSERT INTO public.images(storage_path,answer,category,difficulty,active,used)
SELECT s.path,s.answer,s.category,1,true,false FROM seed s
WHERE NOT EXISTS(SELECT 1 FROM public.images i WHERE i.answer=s.answer);

-- Bucket público de imagens
INSERT INTO storage.buckets(id,name,public) VALUES('game-images','game-images',true)
ON CONFLICT(id) DO UPDATE SET public=true;

-- ============================================================
-- 12. Grants RPC
-- ============================================================
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
