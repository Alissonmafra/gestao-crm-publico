
ALTER TABLE public.whatsapp_campaigns ADD COLUMN image_url text;

INSERT INTO storage.buckets (id, name, public) VALUES ('campaign-media', 'campaign-media', true);

CREATE POLICY "Auth users can upload campaign media"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'campaign-media');

CREATE POLICY "Public can view campaign media"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'campaign-media');
