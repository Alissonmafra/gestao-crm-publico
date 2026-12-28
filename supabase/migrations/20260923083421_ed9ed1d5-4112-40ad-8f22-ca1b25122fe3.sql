CREATE TYPE public.cs_churn_reason AS ENUM (
  'financeiro','inadimplencia','fim_contrato','internalizou',
  'sem_resultado','expectativa','troca_socios','empresa_fechou',
  'pausa_temporaria','outro'
);

CREATE TABLE public.cs_churn_records (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id uuid REFERENCES public.agency_clients(id) ON DELETE SET NULL,
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  reason public.cs_churn_reason NOT NULL,
  reason_detail text,
  entry_month date,
  churn_date date NOT NULL,
  churn_month date NOT NULL,
  months_active integer,
  monthly_value numeric,
  retention_attempted boolean NOT NULL DEFAULT false,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cs_churn_records_month ON public.cs_churn_records(churn_month);
CREATE INDEX idx_cs_churn_records_reason ON public.cs_churn_records(reason);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cs_churn_records TO authenticated;
GRANT ALL ON public.cs_churn_records TO service_role;
ALTER TABLE public.cs_churn_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members can view churn records"
  ON public.cs_churn_records FOR SELECT TO authenticated
  USING (public.is_agency_member());
CREATE POLICY "Agency members can insert churn records"
  ON public.cs_churn_records FOR INSERT TO authenticated
  WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can update churn records"
  ON public.cs_churn_records FOR UPDATE TO authenticated
  USING (public.is_agency_member()) WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can delete churn records"
  ON public.cs_churn_records FOR DELETE TO authenticated
  USING (public.is_agency_member());

CREATE TRIGGER trg_cs_churn_records_updated_at
  BEFORE UPDATE ON public.cs_churn_records
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.cs_monthly_metrics (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  month date NOT NULL UNIQUE,
  active_clients integer,
  off_target_clients integer,
  entries integer,
  renewals integer,
  clients_in_calls integer,
  calls_delivered_pct numeric,
  overdue_clients integer,
  upsell_count integer,
  ltv_months numeric,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cs_monthly_metrics TO authenticated;
GRANT ALL ON public.cs_monthly_metrics TO service_role;
ALTER TABLE public.cs_monthly_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members can view cs metrics"
  ON public.cs_monthly_metrics FOR SELECT TO authenticated
  USING (public.is_agency_member());
CREATE POLICY "Agency members can insert cs metrics"
  ON public.cs_monthly_metrics FOR INSERT TO authenticated
  WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can update cs metrics"
  ON public.cs_monthly_metrics FOR UPDATE TO authenticated
  USING (public.is_agency_member()) WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can delete cs metrics"
  ON public.cs_monthly_metrics FOR DELETE TO authenticated
  USING (public.is_agency_member());

CREATE TRIGGER trg_cs_monthly_metrics_updated_at
  BEFORE UPDATE ON public.cs_monthly_metrics
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Carga inicial: cancelamentos da planilha
WITH seed(client_name, entry_month, churn_month, reason, reason_detail, months_active) AS (
  VALUES
  ('Retifica Lavras','2025-02-01','2025-12-01','financeiro',NULL,10),
  ('Varall Store','2025-06-01','2025-12-01','financeiro','Falta de caixa para manter o tráfego',6),
  ('Dr. Fábio','2025-06-01','2025-12-01','fim_contrato',NULL,6),
  ('Otica Chilli Beans','2025-06-01','2025-12-01','troca_socios',NULL,6),
  ('Dr. Luis Felipe','2025-10-01','2025-12-01','inadimplencia',NULL,2),
  ('Flora Pura','2025-10-01','2025-12-01','expectativa',NULL,3),
  ('Especial Vitta','2025-07-01','2025-12-01','fim_contrato',NULL,5),
  ('Bruno Terra','2025-10-01','2026-01-01','financeiro',NULL,3),
  ('Gabi Sitter','2025-11-01','2026-01-01','financeiro',NULL,2),
  ('Casa Das Pedras','2025-02-01','2026-01-01','fim_contrato',NULL,11),
  ('Milkverso','2024-10-01','2026-01-01','internalizou',NULL,15),
  ('Cia do Leite','2025-07-01','2026-01-01','internalizou',NULL,6),
  ('Vitoria Lar Perdões','2025-07-01','2026-01-01','empresa_fechou','Loja fechou por falta de mão de obra',6),
  ('Controllink','2025-09-01','2026-01-01','financeiro',NULL,4),
  ('Prosix','2025-11-01','2026-01-01','inadimplencia',NULL,2),
  ('Estanhof','2025-10-01','2026-02-01','inadimplencia',NULL,5),
  ('Constance','2025-11-01','2026-02-01','financeiro',NULL,3),
  ('Magiu','2026-01-01','2026-04-01','expectativa','Falta de expectativa',3),
  ('Unipet','2025-06-01','2026-04-01','financeiro',NULL,10),
  ('Energizar','2025-08-01','2026-04-01','fim_contrato',NULL,8),
  ('Lojao das Fabricas','2024-10-01','2026-05-01','fim_contrato',NULL,19),
  ('Mercia','2025-11-01','2026-05-01','fim_contrato',NULL,6),
  ('Savaya Grill','2026-01-01','2026-04-01','financeiro',NULL,4),
  ('Colegio Admissão','2026-02-01','2026-05-01','financeiro',NULL,3),
  ('Lminas','2026-01-01','2026-06-01','fim_contrato',NULL,5),
  ('Nala','2026-03-01','2026-06-01','fim_contrato',NULL,3),
  ('Fly Intercambio','2025-12-01','2026-06-01','fim_contrato',NULL,6),
  ('Cetec','2026-04-01','2026-06-01','financeiro',NULL,2),
  ('Romanesqaa','2025-10-01','2026-06-01','fim_contrato',NULL,8),
  ('Cafe da Giovanna','2026-01-01','2026-06-01','fim_contrato',NULL,5),
  ('Florescer','2026-04-01','2026-07-01','fim_contrato',NULL,3),
  ('Bar do Tiaozinho','2026-05-01','2026-07-01','inadimplencia',NULL,2),
  ('Condominio Entre Folhas','2025-11-01','2026-08-01','fim_contrato',NULL,9),
  ('Engseg','2026-02-01','2026-07-01','fim_contrato',NULL,6),
  ('Boteco Belém','2026-06-01','2026-08-01','sem_resultado','Não obteve resultado',2),
  ('Marmolavras','2026-04-01','2026-08-01','fim_contrato',NULL,4),
  ('Podotrat',NULL,'2026-09-01','fim_contrato',NULL,NULL),
  ('Burnertools',NULL,'2026-09-01','internalizou',NULL,NULL),
  ('Villa Aurora',NULL,'2026-09-01','pausa_temporaria','Pausa por causa da obra',NULL)
)
INSERT INTO public.cs_churn_records
  (client_id, account_id, client_name, reason, reason_detail, entry_month, churn_date, churn_month, months_active, monthly_value)
SELECT c.id, c.account_id, s.client_name, s.reason::public.cs_churn_reason, s.reason_detail,
       s.entry_month::date, s.churn_month::date, s.churn_month::date, s.months_active, c.monthly_value
FROM seed s
LEFT JOIN LATERAL (
  SELECT ac.id, ac.account_id, ac.monthly_value
  FROM public.agency_clients ac
  WHERE public._norm_name(ac.name) = public._norm_name(s.client_name)
  ORDER BY ac.created_at DESC
  LIMIT 1
) c ON true;

-- Carga inicial: métricas mensais
INSERT INTO public.cs_monthly_metrics
  (month, active_clients, off_target_clients, entries, renewals, clients_in_calls, calls_delivered_pct, overdue_clients, upsell_count, ltv_months)
VALUES
  ('2025-12-01',35,0,1,1,16,NULL,2,0,NULL),
  ('2026-01-01',33,0,3,2,18,55,4,0,7.6),
  ('2026-02-01',24,0,3,0,15,63,1,0,7.6),
  ('2026-03-01',28,0,4,0,10,36,0,0,5.2),
  ('2026-04-01',31,0,5,0,5,16,0,0,5.2),
  ('2026-05-01',30,0,5,0,5,17,1,1,5.0),
  ('2026-06-01',27,0,2,1,5,19,1,0,5.3),
  ('2026-07-01',37,0,10,0,4,11,1,0,5.1),
  ('2026-08-01',37,0,3,0,5,14,0,0,5.3),
  ('2026-09-01',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL);