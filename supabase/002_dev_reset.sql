-- Reset rápido para testes de desenvolvimento.
-- Mantém conteúdo, remove partidas e históricos.
TRUNCATE TABLE public.game_events, public.score_history, public.position_history,
  public.answers, public.round_items, public.rounds, public.players, public.games
  RESTART IDENTITY CASCADE;
UPDATE public.questions SET used=false;
UPDATE public.images SET used=false;
UPDATE public.anagrams SET used=false;
