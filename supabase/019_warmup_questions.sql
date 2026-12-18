-- 019_warmup_questions.sql — Execute após 018.
-- Somente novos conteúdos de aquecimento usam o catálogo separado.
-- Não apaga nem converte perguntas, planos ou partidas anteriores.
-- O novo valor do enum precisa estar confirmado antes de ser usado.
BEGIN;
ALTER TYPE public.round_content_type ADD VALUE IF NOT EXISTS 'warmup';
COMMIT;

BEGIN;
CREATE TABLE IF NOT EXISTS public.warmup_questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 question text NOT NULL CHECK (length(trim(question)) > 0),
 answer text NOT NULL CHECK (length(trim(answer)) > 0),
 category varchar(100),
 difficulty smallint NOT NULL DEFAULT 1 CHECK (difficulty = 1),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.warmup_questions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.warmup_questions FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.warmup_questions TO authenticated;
DROP POLICY IF EXISTS warmup_admin ON public.warmup_questions;
CREATE POLICY warmup_admin ON public.warmup_questions FOR ALL TO authenticated
 USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE INDEX IF NOT EXISTS warmup_active_category_idx ON public.warmup_questions(active,category);

-- Os planos legados continuam legíveis e editáveis; o trigger e a validação
-- impedem que sejam usados como aquecimento de uma NOVA partida.
-- Identifica os checks existentes por suas expressões, inclusive em bancos antigos.
DO $$
DECLARE c record;
BEGIN
 FOR c IN SELECT conname FROM pg_constraint
   WHERE conrelid='public.planned_game_items'::regclass AND contype='c'
     AND pg_get_constraintdef(oid) LIKE '%content_type%'
 LOOP
   EXECUTE format('ALTER TABLE public.planned_game_items DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE public.planned_game_items ADD CONSTRAINT planned_items_content_round_check
 CHECK (
   (round_number=0 AND content_type IN ('question','warmup'))
   OR (round_number IN (2,4,5) AND content_type='question')
   OR (round_number=1 AND content_type='image')
   OR (round_number=3 AND content_type='anagram')
 );

CREATE OR REPLACE FUNCTION public.validate_planned_item() RETURNS trigger
LANGUAGE plpgsql SET search_path='public' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.planned_games p WHERE p.id=NEW.plan_id AND p.owner_id=auth.uid() AND public.is_admin()) THEN RAISE EXCEPTION 'Plano não autorizado'; END IF;
 -- Permite apenas reordenar um item legado sem trocar seu conteúdo.
 IF NEW.round_number=0 AND NEW.content_type<>'warmup' THEN
  IF TG_OP='UPDATE' THEN
   IF OLD.round_number=0 AND OLD.content_type='question' AND NEW.content_type='question'
      AND OLD.content_id=NEW.content_id AND OLD.plan_id=NEW.plan_id THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Aquecimento deve usar o novo catálogo de resposta única.';
 END IF;
 IF NEW.content_type='warmup' AND NOT EXISTS (SELECT 1 FROM public.warmup_questions WHERE id=NEW.content_id AND active) THEN RAISE EXCEPTION 'Pergunta de aquecimento inexistente ou inativa'; END IF;
 IF NEW.content_type='question' AND NOT EXISTS (SELECT 1 FROM public.questions WHERE id=NEW.content_id AND active) THEN RAISE EXCEPTION 'Pergunta inexistente ou inativa'; END IF;
 IF NEW.content_type='image' AND NOT EXISTS (SELECT 1 FROM public.images WHERE id=NEW.content_id AND active) THEN RAISE EXCEPTION 'Imagem inexistente ou inativa'; END IF;
 IF NEW.content_type='anagram' AND NOT EXISTS (SELECT 1 FROM public.anagrams WHERE id=NEW.content_id AND active) THEN RAISE EXCEPTION 'Anagrama inexistente ou inativo'; END IF;
 RETURN NEW;
END $$;

-- Impede exclusão de conteúdo referenciado por planos e partidas (inclusive
-- itens congelados que ainda não foram exibidos). Desativar é permitido.
CREATE OR REPLACE FUNCTION public.guard_warmup_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM public.planned_game_items WHERE content_type='warmup' AND content_id=OLD.id)
 OR EXISTS (SELECT 1 FROM public.game_plan_items WHERE content_type='warmup' AND content_id=OLD.id)
 OR EXISTS (SELECT 1 FROM public.round_items WHERE content_type='warmup' AND content_id=OLD.id) THEN
   RAISE EXCEPTION 'Esta pergunta está vinculada a um plano ou partida. Remova do plano ou desative-a para preservar o histórico.';
 END IF;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS guard_warmup_delete_trigger ON public.warmup_questions;
CREATE TRIGGER guard_warmup_delete_trigger BEFORE DELETE ON public.warmup_questions
 FOR EACH ROW EXECUTE FUNCTION public.guard_warmup_delete();

CREATE OR REPLACE FUNCTION public.create_planned_game(p_plan_id uuid)
RETURNS public.games LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE p public.planned_games; g public.games; n integer; r integer; needed integer; v_type text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso administrativo necessário.'; END IF;
 SELECT * INTO p FROM public.planned_games WHERE id=p_plan_id AND owner_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Configuração não encontrada ou sem permissão.'; END IF;
 IF p.player_limit NOT BETWEEN 2 AND 6 THEN RAISE EXCEPTION 'A quantidade de jogadores deve ser entre 2 e 6.'; END IF;
 FOR r IN 0..5 LOOP
  SELECT count(*) INTO n FROM public.planned_game_items WHERE plan_id=p.id AND round_number=r;
  IF r=0 THEN needed:=p.player_limit-1;
  ELSE
   v_type:=CASE WHEN r=1 THEN 'image' WHEN r=3 THEN 'anagram' WHEN r=5 THEN 'speed' ELSE 'multiple_choice' END;
   SELECT default_item_count INTO needed FROM public.round_type_settings WHERE type::text=v_type;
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
   AND i.content_type <> CASE WHEN r=0 THEN 'warmup' WHEN r=1 THEN 'image' WHEN r=3 THEN 'anagram' ELSE 'question' END
  ) THEN RAISE EXCEPTION 'Rodada % contém conteúdo do tipo incorreto. Substitua perguntas antigas do aquecimento pelo novo catálogo.',r; END IF;
 END LOOP;
 IF EXISTS (
  SELECT 1 FROM public.planned_game_items i
  LEFT JOIN public.warmup_questions w ON i.content_type='warmup' AND i.content_id=w.id AND w.active=true
  LEFT JOIN public.questions q ON i.content_type='question' AND i.content_id=q.id AND q.active=true
  LEFT JOIN public.images im ON i.content_type='image' AND i.content_id=im.id AND im.active=true
  LEFT JOIN public.anagrams a ON i.content_type='anagram' AND i.content_id=a.id AND a.active=true
  WHERE i.plan_id=p.id AND w.id IS NULL AND q.id IS NULL AND im.id IS NULL AND a.id IS NULL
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

CREATE OR REPLACE FUNCTION public.planned_item_selection() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE planned record; r record;
BEGIN
 SELECT game_id,number INTO r FROM public.rounds WHERE id=NEW.round_id;
 IF EXISTS(SELECT 1 FROM public.games WHERE id=r.game_id AND planned_game_id IS NOT NULL) THEN
  SELECT content_type,content_id INTO planned FROM public.game_plan_items
  WHERE game_id=r.game_id AND round_number=r.number AND sequence=NEW.sequence;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item % da rodada % não configurado.',NEW.sequence,r.number; END IF;
  NEW.content_type:=planned.content_type::public.round_content_type;
  NEW.content_id:=planned.content_id;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.get_content_filter_options_v2()
RETURNS TABLE(category text, question_count bigint, image_count bigint, anagram_count bigint, warmup_count bigint)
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
      SELECT category FROM public.warmup_questions WHERE active = true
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
    (SELECT count(*) FROM public.anagrams a WHERE a.active = true AND lower(trim(a.category)) = lower(c.category)) AS anagram_count,
    (SELECT count(*) FROM public.warmup_questions w WHERE w.active AND lower(trim(w.category))=lower(c.category)) AS warmup_count
  FROM categories c
  ORDER BY lower(c.category);
$$;

GRANT EXECUTE ON FUNCTION public.get_content_filter_options_v2() TO authenticated;


CREATE OR REPLACE FUNCTION public.select_warmup_item(p_game_id uuid,p_sequence integer)
RETURNS TABLE(item_type public.round_content_type,item_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE g public.games;
BEGIN
 SELECT * INTO g FROM public.games WHERE id=p_game_id;
 IF NOT FOUND OR auth.uid() IS NULL OR g.host_user_id IS DISTINCT FROM auth.uid() THEN
   RAISE EXCEPTION 'Somente o anfitrião pode selecionar o aquecimento.';
 END IF;
 IF g.planned_game_id IS NOT NULL OR EXISTS (SELECT 1 FROM public.game_plan_items WHERE game_id=g.id) THEN
   RETURN QUERY SELECT i.content_type::public.round_content_type,i.content_id
   FROM public.game_plan_items i WHERE i.game_id=g.id AND i.round_number=0 AND i.sequence=p_sequence;
   IF NOT FOUND THEN RAISE EXCEPTION 'Pergunta % do aquecimento não configurada.',p_sequence; END IF;
 ELSE
   RETURN QUERY SELECT 'warmup'::public.round_content_type,w.id
    FROM public.warmup_questions w
    WHERE w.active AND w.difficulty=1
      AND (coalesce(array_length(g.content_categories,1),0)=0
        OR EXISTS (SELECT 1 FROM unnest(g.content_categories) c WHERE lower(trim(c))=lower(trim(coalesce(w.category,'')))))
      AND NOT EXISTS(SELECT 1 FROM public.round_items ri JOIN public.rounds ro ON ro.id=ri.round_id
        WHERE ro.game_id=g.id AND ro.number=0 AND ri.content_type='warmup' AND ri.content_id=w.id)
    ORDER BY random() LIMIT 1;
   IF NOT FOUND THEN RAISE EXCEPTION 'Não há perguntas de aquecimento fáceis e inéditas suficientes para esta sessão.'; END IF;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.select_warmup_item(uuid,integer) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.create_warmup_round(p_game_id uuid)
RETURNS public.rounds
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_game public.games; v_round public.rounds; v_question record; v_item public.round_items;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado.'; END IF;
  SELECT * INTO v_game FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partida não encontrada.'; END IF;
  IF auth.uid() IS NULL OR v_game.host_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode iniciar a rodada.'; END IF;
  IF v_game.status<>'warming_up' THEN RAISE EXCEPTION 'A partida não está no aquecimento.'; END IF;
  IF EXISTS(SELECT 1 FROM public.rounds WHERE game_id=v_game.id AND number=0) THEN RAISE EXCEPTION 'O aquecimento já foi criado.'; END IF;

  SELECT * INTO v_question FROM public.select_warmup_item(v_game.id,1);

  INSERT INTO public.rounds(game_id,number,type,status,item_count,confirm_answer,started_at)
    VALUES(v_game.id,0,'warmup','active',GREATEST((SELECT count(*)-1 FROM public.players WHERE game_id=v_game.id),1),false,now()) RETURNING * INTO v_round;
  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at)
    VALUES(v_round.id,v_question.item_type,v_question.item_id,1,'active',true,now()) RETURNING * INTO v_item;
  UPDATE public.games SET current_round=0,current_item=1 WHERE id=v_game.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(v_game.id,'round_started',jsonb_build_object('round_id',v_round.id,'round_type','warmup'));
  RETURN v_round;
END; $$;

CREATE OR REPLACE FUNCTION public.next_warmup_question(p_game_id uuid)
RETURNS public.round_items
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_game public.games; v_round public.rounds; v_question record; v_item public.round_items; v_seq integer;
BEGIN
  SELECT * INTO v_game FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF auth.uid() IS NULL OR v_game.host_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Somente o anfitrião pode apresentar a próxima pergunta.'; END IF;
  SELECT * INTO v_round FROM public.rounds WHERE game_id=v_game.id AND number=0 AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aquecimento não encontrado.'; END IF;
  IF EXISTS(SELECT 1 FROM public.round_items WHERE round_id=v_round.id AND status IN ('active','player_answering','result')) THEN RAISE EXCEPTION 'Ainda existe uma pergunta em andamento.'; END IF;
  SELECT coalesce(max(sequence),0)+1 INTO v_seq FROM public.round_items WHERE round_id=v_round.id;
  IF v_seq>v_round.item_count THEN RAISE EXCEPTION 'Todas as perguntas do aquecimento já foram apresentadas.'; END IF;

  SELECT * INTO v_question FROM public.select_warmup_item(v_game.id,v_seq);

  INSERT INTO public.round_items(round_id,content_type,content_id,sequence,status,presented,presented_at)
    VALUES(v_round.id,v_question.item_type,v_question.item_id,v_seq,'active',true,now()) RETURNING * INTO v_item;
  UPDATE public.games SET current_item=v_seq WHERE id=v_game.id;
  INSERT INTO public.game_events(game_id,event_type,payload) VALUES(v_game.id,'item_started',jsonb_build_object('round_item_id',v_item.id,'sequence',v_seq));
  RETURN v_item;
END; $$;


-- O gabarito textual só é retornado ao host da partida. Jogadores e telão
-- recebem apenas id/pergunta; partidas existentes podem usar conteúdo legado.
CREATE OR REPLACE FUNCTION public.get_warmup_content(p_round_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
DECLARE r record;
BEGIN
 SELECT ri.content_id AS id, ro.game_id, coalesce(w.question,q.question) AS question,
   coalesce(w.answer, CASE q.correct_answer WHEN 'A' THEN q.answer_a WHEN 'B' THEN q.answer_b WHEN 'C' THEN q.answer_c ELSE NULL END) AS answer
 INTO r
 FROM public.round_items ri
 JOIN public.rounds ro ON ro.id=ri.round_id
 LEFT JOIN public.warmup_questions w ON ri.content_type='warmup' AND w.id=ri.content_id
 LEFT JOIN public.questions q ON ri.content_type='question' AND q.id=ri.content_id
 WHERE ri.id=p_round_item_id AND ro.number=0 AND (w.id IS NOT NULL OR q.id IS NOT NULL);
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF public.is_game_host(r.game_id) THEN
   RETURN jsonb_build_object('id',r.id,'question',r.question,'answer',r.answer);
 END IF;
 RETURN jsonb_build_object('id',r.id,'question',r.question);
END $$;
REVOKE ALL ON FUNCTION public.get_warmup_content(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_warmup_content(uuid) TO authenticated;

COMMIT;
