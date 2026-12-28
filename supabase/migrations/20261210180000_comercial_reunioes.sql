-- Módulo Comercial (Fase 4): Reuniões comerciais. Veio do Agência Hub
-- (coleção reunioesComerciais + subcoleção transcricao).
--
-- Toda reunião de venda transcrita pelo Meet vira um resumo SPIN, gerado na
-- edge function commercial-meetings (varredura de hora em hora + pedidos da
-- tela). O diagnóstico guarda só um SNAPSHOT do resumo; a transcrição
-- inteira mora em commercial_meeting_transcripts.
--
--   commercial_meetings              uma linha por reunião. id = '<spaceId>_<YYYY-MM-DD>'
--                                    (a mesma sala no mesmo dia = a mesma reunião, picada em
--                                    vários registros do Meet) ou 'colada-<hex>' (texto colado).
--                                    `data` tem os campos do ReuniaoComercial do Hub (título,
--                                    lead, spin, números, objeções…), menos status/ignorada,
--                                    que são colunas.
--   commercial_meeting_transcripts   a transcrição inteira (só leitura para a equipe).
--
-- Quem grava: só o servidor (service_role). A equipe do Comercial lê, marca
-- "não é comercial" (coluna ignorada) e corrige o tipo que a IA deu (chaves
-- tipo / tipoManual / tipoCorrigidoPor de `data`) — o gatilho
-- commercial_meetings_guard barra qualquer outra mudança vinda de usuário.
--
-- A configuração (contas varridas e padrões de título) mora em
-- commercial_script, id 'reunioes-config', content {contas: [], padroes: []};
-- gestores do Comercial já podem gravar lá. Sem a linha, valem os padrões do
-- código da função.
--
-- O agendamento (pg_cron) NÃO está aqui: ver supabase/sql/cron_commercial_meetings.sql.

CREATE TABLE IF NOT EXISTS public.commercial_meetings (
  id text PRIMARY KEY CHECK (char_length(id) BETWEEN 1 AND 160),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  inicio timestamptz NOT NULL,
  ignorada boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'processando'
    CHECK (status IN ('processando', 'processada', 'sem-transcricao', 'em-andamento', 'transcricao-em-preparo', 'erro')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS commercial_meetings_inicio_idx ON public.commercial_meetings (inicio DESC);
CREATE INDEX IF NOT EXISTS commercial_meetings_status_idx ON public.commercial_meetings (status) WHERE status = 'processando';

CREATE TABLE IF NOT EXISTS public.commercial_meeting_transcripts (
  meeting_id text PRIMARY KEY REFERENCES public.commercial_meetings(id) ON DELETE CASCADE,
  texto text NOT NULL DEFAULT '',
  falas jsonb NOT NULL DEFAULT '0'::jsonb,
  participantes jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----- permissões -----
REVOKE ALL ON public.commercial_meetings FROM anon;
REVOKE ALL ON public.commercial_meeting_transcripts FROM anon;
GRANT SELECT, UPDATE ON public.commercial_meetings TO authenticated;
GRANT SELECT ON public.commercial_meeting_transcripts TO authenticated;
GRANT ALL ON public.commercial_meetings TO service_role;
GRANT ALL ON public.commercial_meeting_transcripts TO service_role;

ALTER TABLE public.commercial_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_meeting_transcripts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Comercial vê reuniões" ON public.commercial_meetings;
CREATE POLICY "Comercial vê reuniões" ON public.commercial_meetings
  FOR SELECT TO authenticated USING (public.can_access_commercial());

-- Só ignorada/tipo/tipoManual/tipoCorrigidoPor — quem garante é o gatilho abaixo.
DROP POLICY IF EXISTS "Comercial marca reuniões" ON public.commercial_meetings;
CREATE POLICY "Comercial marca reuniões" ON public.commercial_meetings
  FOR UPDATE TO authenticated
  USING (public.can_access_commercial())
  WITH CHECK (public.can_access_commercial());

DROP POLICY IF EXISTS "Comercial vê transcrições" ON public.commercial_meeting_transcripts;
CREATE POLICY "Comercial vê transcrições" ON public.commercial_meeting_transcripts
  FOR SELECT TO authenticated USING (public.can_access_commercial());

-- ----- o que a equipe pode mudar -----
CREATE OR REPLACE FUNCTION public.commercial_meetings_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  livres text[] := ARRAY['tipo', 'tipoManual', 'tipoCorrigidoPor'];
BEGIN
  NEW.updated_at := now();
  -- o servidor (service key) e o dono do banco gravam qualquer coisa
  IF coalesce(auth.role(), '') = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.inicio IS DISTINCT FROM OLD.inicio
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR (NEW.data - livres) IS DISTINCT FROM (OLD.data - livres) THEN
    RAISE EXCEPTION 'Só dá para marcar "não é comercial" ou corrigir o tipo da reunião.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.data ? 'tipo' AND (NEW.data->>'tipo') NOT IN ('diagnostico', 'proposta', 'retorno', 'outra') THEN
    RAISE EXCEPTION 'Tipo de reunião inválido.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'tipoManual' AND jsonb_typeof(NEW.data->'tipoManual') <> 'boolean' THEN
    RAISE EXCEPTION 'tipoManual deve ser booleano.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'tipoCorrigidoPor'
     AND (jsonb_typeof(NEW.data->'tipoCorrigidoPor') <> 'string' OR char_length(NEW.data->>'tipoCorrigidoPor') > 120) THEN
    RAISE EXCEPTION 'tipoCorrigidoPor inválido.' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_commercial_meetings_guard ON public.commercial_meetings;
CREATE TRIGGER trg_commercial_meetings_guard
  BEFORE UPDATE ON public.commercial_meetings
  FOR EACH ROW EXECUTE FUNCTION public.commercial_meetings_guard();

DROP TRIGGER IF EXISTS trg_commercial_meeting_transcripts_updated_at ON public.commercial_meeting_transcripts;
CREATE TRIGGER trg_commercial_meeting_transcripts_updated_at
  BEFORE UPDATE ON public.commercial_meeting_transcripts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Atualização parcial pela tela (jsonb merge em `data` + a coluna ignorada).
-- Roda com as permissões de quem chama: RLS e o gatilho acima valem.
-- Devolve false se a reunião não existe ou a RLS barrou.
CREATE OR REPLACE FUNCTION public.commercial_meeting_patch(p_id text, p_patch jsonb)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $$
DECLARE
  n integer;
BEGIN
  UPDATE public.commercial_meetings
     SET data = data || (coalesce(p_patch, '{}'::jsonb) - 'ignorada'),
         ignorada = CASE WHEN p_patch ? 'ignorada' THEN (p_patch->>'ignorada')::boolean ELSE ignorada END
   WHERE id = p_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.commercial_meeting_patch(text, jsonb) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.commercial_meeting_patch(text, jsonb) TO authenticated, service_role;
