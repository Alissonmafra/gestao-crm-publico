ALTER TABLE public.agency_staff ADD COLUMN IF NOT EXISTS can_chat boolean NOT NULL DEFAULT false;

-- Conversas
CREATE TABLE public.chat_conversations (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kind text NOT NULL DEFAULT 'channel',
  name text,
  dm_key text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_conversations_kind_check CHECK (kind IN ('channel','direct'))
);
CREATE UNIQUE INDEX chat_conversations_dm_key_uidx ON public.chat_conversations(dm_key) WHERE dm_key IS NOT NULL;

CREATE TABLE public.chat_participants (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, user_id)
);
CREATE INDEX chat_participants_user_idx ON public.chat_participants(user_id);

CREATE TABLE public.chat_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  sender_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name text,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  email_digest_sent_at timestamptz,
  wa_notified_at timestamptz
);
CREATE INDEX chat_messages_conversation_idx ON public.chat_messages(conversation_id, created_at DESC);
CREATE INDEX chat_messages_pending_notify_idx ON public.chat_messages(created_at) WHERE email_digest_sent_at IS NULL OR wa_notified_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_conversations TO authenticated;
GRANT ALL ON public.chat_conversations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_participants TO authenticated;
GRANT ALL ON public.chat_participants TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;

-- Helpers
CREATE OR REPLACE FUNCTION public.can_use_team_chat()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin'::app_role)
     OR EXISTS (
       SELECT 1 FROM public.agency_staff
       WHERE user_id = auth.uid() AND is_active = true
         AND (can_chat = true OR role IN ('owner','admin'))
     );
$$;

CREATE OR REPLACE FUNCTION public.is_chat_participant(_conversation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_participants
    WHERE conversation_id = _conversation_id AND user_id = auth.uid()
  );
$$;

ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "chat_conversations_select" ON public.chat_conversations
  FOR SELECT TO authenticated USING (public.is_chat_participant(id) OR created_by = auth.uid());
CREATE POLICY "chat_conversations_insert" ON public.chat_conversations
  FOR INSERT TO authenticated WITH CHECK (public.can_use_team_chat() AND created_by = auth.uid());
CREATE POLICY "chat_conversations_update" ON public.chat_conversations
  FOR UPDATE TO authenticated USING (public.is_chat_participant(id)) WITH CHECK (public.is_chat_participant(id));
CREATE POLICY "chat_conversations_delete" ON public.chat_conversations
  FOR DELETE TO authenticated USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "chat_participants_select" ON public.chat_participants
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_chat_participant(conversation_id));
CREATE POLICY "chat_participants_insert" ON public.chat_participants
  FOR INSERT TO authenticated WITH CHECK (
    public.can_use_team_chat()
    AND (
      public.is_chat_participant(conversation_id)
      OR EXISTS (SELECT 1 FROM public.chat_conversations c WHERE c.id = conversation_id AND c.created_by = auth.uid())
    )
  );
CREATE POLICY "chat_participants_update" ON public.chat_participants
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "chat_participants_delete" ON public.chat_participants
  FOR DELETE TO authenticated USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.chat_conversations c WHERE c.id = conversation_id AND c.created_by = auth.uid())
    OR public.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "chat_messages_select" ON public.chat_messages
  FOR SELECT TO authenticated USING (public.is_chat_participant(conversation_id));
CREATE POLICY "chat_messages_insert" ON public.chat_messages
  FOR INSERT TO authenticated WITH CHECK (sender_user_id = auth.uid() AND public.is_chat_participant(conversation_id));
CREATE POLICY "chat_messages_update" ON public.chat_messages
  FOR UPDATE TO authenticated USING (sender_user_id = auth.uid()) WITH CHECK (sender_user_id = auth.uid());
CREATE POLICY "chat_messages_delete" ON public.chat_messages
  FOR DELETE TO authenticated USING (sender_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER trg_chat_conversations_updated_at BEFORE UPDATE ON public.chat_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_chat_messages_updated_at BEFORE UPDATE ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.bump_chat_conversation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.chat_conversations
     SET last_message_at = NEW.created_at, updated_at = now()
   WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_bump_chat_conversation AFTER INSERT ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.bump_chat_conversation();

ALTER TABLE public.chat_messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;

-- Cria (ou reaproveita) conversa direta entre duas pessoas
CREATE OR REPLACE FUNCTION public.get_or_create_direct_chat(_other_user_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := auth.uid();
  v_key text;
  v_id uuid;
BEGIN
  IF v_me IS NULL OR NOT public.can_use_team_chat() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  IF _other_user_id IS NULL OR _other_user_id = v_me THEN
    RAISE EXCEPTION 'Destinatário inválido';
  END IF;

  v_key := LEAST(v_me::text, _other_user_id::text) || ':' || GREATEST(v_me::text, _other_user_id::text);

  SELECT id INTO v_id FROM public.chat_conversations WHERE dm_key = v_key;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  INSERT INTO public.chat_conversations (kind, dm_key, created_by)
  VALUES ('direct', v_key, v_me)
  RETURNING id INTO v_id;

  INSERT INTO public.chat_participants (conversation_id, user_id, staff_id)
  SELECT v_id, u, (SELECT s.id FROM public.agency_staff s WHERE s.user_id = u LIMIT 1)
  FROM (VALUES (v_me), (_other_user_id)) AS t(u);

  RETURN v_id;
END;
$$;

-- Lista pessoas que podem usar o chat
CREATE OR REPLACE FUNCTION public.list_chat_members()
RETURNS TABLE(user_id uuid, staff_id uuid, name text, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.user_id, s.id, s.name, s.email
  FROM public.agency_staff s
  WHERE s.is_active = true AND s.user_id IS NOT NULL
    AND (s.can_chat = true OR s.role IN ('owner','admin'))
    AND public.can_use_team_chat();
$$;