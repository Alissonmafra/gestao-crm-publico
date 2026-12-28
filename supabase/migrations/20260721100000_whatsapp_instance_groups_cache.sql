-- Cache dos grupos de WhatsApp por instância — evita ter que chamar a
-- Evolution API (lenta quando a instância participa de muitos grupos) toda
-- vez que o admin abre o seletor de grupos. Atualizado sob demanda pelo
-- botão "Atualizar lista de grupos".
CREATE TABLE public.whatsapp_instance_groups (
  instance_name text NOT NULL,
  group_jid text NOT NULL,
  group_name text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (instance_name, group_jid)
);

ALTER TABLE public.whatsapp_instance_groups ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.whatsapp_instance_groups TO service_role;

CREATE POLICY "Agencia ve grupos de whatsapp em cache"
ON public.whatsapp_instance_groups FOR SELECT TO authenticated
USING (public.is_agency_member());
