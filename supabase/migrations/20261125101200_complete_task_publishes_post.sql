-- Inverte a trava que eu tinha colocado: ao invés de só permitir concluir o card
-- publicando o post no Calendário, o Alisson quer poder concluir o card direto na
-- Gestão de Tarefas e, com isso, o post correspondente virar "Publicado" sozinho.
-- A sincronização continua existindo nos dois sentidos (publicar no Calendário também
-- conclui o card, como já era) — o guard "WHERE status <> alvo" em cada lado evita
-- loop entre os dois triggers.
CREATE OR REPLACE FUNCTION public.sync_task_completion_to_post()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.social_post_id IS NOT NULL AND NEW.status = 'concluido' AND OLD.status IS DISTINCT FROM 'concluido' THEN
    UPDATE social_posts SET status = 'publicado'
     WHERE id = NEW.social_post_id AND status <> 'publicado';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_task_completion_to_post ON public.agency_tasks;
CREATE TRIGGER trg_sync_task_completion_to_post
  AFTER UPDATE OF status ON public.agency_tasks
  FOR EACH ROW EXECUTE FUNCTION public.sync_task_completion_to_post();
