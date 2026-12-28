ALTER TABLE public.whatsapp_campaign_recipients
  DROP CONSTRAINT whatsapp_campaign_recipients_lead_id_fkey,
  ADD CONSTRAINT whatsapp_campaign_recipients_lead_id_fkey
    FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE SET NULL;