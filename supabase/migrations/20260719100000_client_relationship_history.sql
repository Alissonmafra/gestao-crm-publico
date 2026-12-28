-- Histórico de relacionamento com o cliente via WhatsApp (grupo + direto),
-- lido diariamente por IA e resumido pra uso interno do CS. Tudo aqui é
-- só-agência de propósito — o cliente nunca deve ver essas tabelas.

CREATE TABLE public.client_relationship_settings (
  account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  whatsapp_group_jid text,
  whatsapp_group_name text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_client_relationship_settings_updated_at
BEFORE UPDATE ON public.client_relationship_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.client_relationship_settings ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.client_relationship_settings TO service_role;

CREATE POLICY "Agencia gerencia configuracao de relacionamento"
ON public.client_relationship_settings FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE TABLE public.client_relationship_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  sender_phone text,
  sender_name text,
  message text,
  media_type text,
  direction text NOT NULL DEFAULT 'in',
  wa_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_client_relationship_messages_account_date
  ON public.client_relationship_messages(account_id, created_at);
CREATE UNIQUE INDEX idx_client_relationship_messages_dedup
  ON public.client_relationship_messages(account_id, wa_message_id)
  WHERE wa_message_id IS NOT NULL;

ALTER TABLE public.client_relationship_messages ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.client_relationship_messages TO service_role;

CREATE POLICY "Agencia ve mensagens de relacionamento"
ON public.client_relationship_messages FOR SELECT TO authenticated
USING (public.is_agency_member());

CREATE TABLE public.client_relationship_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  summary_date date NOT NULL,
  summary text NOT NULL,
  sentiment text,
  highlights text[],
  message_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, summary_date)
);

CREATE INDEX idx_client_relationship_history_account_date
  ON public.client_relationship_history(account_id, summary_date DESC);

ALTER TABLE public.client_relationship_history ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.client_relationship_history TO service_role;

CREATE POLICY "Agencia ve historico de relacionamento"
ON public.client_relationship_history FOR SELECT TO authenticated
USING (public.is_agency_member());
