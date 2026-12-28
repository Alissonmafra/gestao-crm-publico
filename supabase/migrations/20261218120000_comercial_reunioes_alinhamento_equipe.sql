-- O subtipo "alinhamento_equipe" (reunião puramente interna da equipe) já existe
-- no front-end e na IA, mas o gatilho de guarda da tabela ainda não aceitava
-- esse valor — por isso o botão "Alinhamento da equipe" dava erro ao gravar.
CREATE OR REPLACE FUNCTION public.commercial_meetings_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  livres text[] := ARRAY[
    'tipo', 'tipoManual', 'tipoCorrigidoPor', 'titulo', 'tituloManual', 'tituloCorrigidoPor',
    'ignoradaManual', 'subTipoCliente', 'subTipoClienteManual', 'subTipoCorrigidoPor', 'tarefasSugeridas'
  ];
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
    RAISE EXCEPTION 'Só dá para marcar "não é comercial", corrigir o tipo/subtipo, renomear ou mexer nas tarefas sugeridas da reunião.'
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
  IF NEW.data ? 'titulo'
     AND (jsonb_typeof(NEW.data->'titulo') <> 'string'
          OR char_length(trim(NEW.data->>'titulo')) = 0
          OR char_length(NEW.data->>'titulo') > 200) THEN
    RAISE EXCEPTION 'Título inválido.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'tituloManual' AND jsonb_typeof(NEW.data->'tituloManual') <> 'boolean' THEN
    RAISE EXCEPTION 'tituloManual deve ser booleano.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'tituloCorrigidoPor'
     AND (jsonb_typeof(NEW.data->'tituloCorrigidoPor') <> 'string' OR char_length(NEW.data->>'tituloCorrigidoPor') > 120) THEN
    RAISE EXCEPTION 'tituloCorrigidoPor inválido.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'ignoradaManual' AND jsonb_typeof(NEW.data->'ignoradaManual') <> 'boolean' THEN
    RAISE EXCEPTION 'ignoradaManual deve ser booleano.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'subTipoCliente' AND NEW.data->>'subTipoCliente' IS NOT NULL
     AND (NEW.data->>'subTipoCliente') NOT IN ('onboarding', 'kickoff', 'resultados', 'alinhamento', 'alinhamento_equipe', 'outra_rotina') THEN
    RAISE EXCEPTION 'Subtipo de reunião de cliente inválido.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'subTipoClienteManual' AND jsonb_typeof(NEW.data->'subTipoClienteManual') <> 'boolean' THEN
    RAISE EXCEPTION 'subTipoClienteManual deve ser booleano.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'subTipoCorrigidoPor'
     AND (jsonb_typeof(NEW.data->'subTipoCorrigidoPor') <> 'string' OR char_length(NEW.data->>'subTipoCorrigidoPor') > 120) THEN
    RAISE EXCEPTION 'subTipoCorrigidoPor inválido.' USING ERRCODE = '22023';
  END IF;
  IF NEW.data ? 'tarefasSugeridas' AND jsonb_typeof(NEW.data->'tarefasSugeridas') <> 'array' THEN
    RAISE EXCEPTION 'tarefasSugeridas deve ser uma lista.' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$function$;
