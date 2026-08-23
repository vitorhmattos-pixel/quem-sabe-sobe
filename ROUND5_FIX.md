# Correção da Rodada 5

- Corrige `answers.status` para usar explicitamente o enum `answer_status`.
- Cronômetro passa a ser calculado no PostgreSQL/Supabase, e não pelo relógio do celular/computador.
- O valor retornado é sempre limitado entre 0 e 60 segundos.
- Respostas são bloqueadas pelo backend após os 60 segundos.

Execute `supabase/004_speed_round_fix.sql` no SQL Editor antes do teste.
