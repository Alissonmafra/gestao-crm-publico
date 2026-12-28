-- A edge function agency-task-recurrence chamava generate_series_occurrences uma vez
-- por série (265 séries ativas hoje) via RPC individual — cada chamada é uma ida e
-- volta HTTP (Kong -> PostgREST -> Postgres), e isso sozinho já estourava o limite de
-- CPU do isolate do edge-runtime (confirmado: as 265 séries rodam em 0.18s direto no
-- Postgres, mas via 265 requisições HTTP sequenciais trava). Processa tudo numa única
-- chamada de função, dentro do próprio Postgres.
CREATE OR REPLACE FUNCTION public.run_weekly_task_generation()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_total integer := 0;
  v_n integer;
BEGIN
  FOR r IN
    SELECT s.id
    FROM agency_task_series s
    WHERE s.active AND NOT s.auto_distribute
      AND (s.end_date IS NULL OR s.end_date >= CURRENT_DATE)
      AND (
        s.account_id IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM agency_clients c WHERE c.account_id = s.account_id AND c.status = 'cancelado'
        )
      )
  LOOP
    SELECT generate_series_occurrences(r.id) INTO v_n;
    v_total := v_total + COALESCE(v_n, 0);
  END LOOP;
  RETURN v_total;
END;
$$;
