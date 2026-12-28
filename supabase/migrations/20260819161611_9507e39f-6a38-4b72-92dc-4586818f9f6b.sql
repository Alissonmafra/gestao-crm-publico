REVOKE SELECT, UPDATE, INSERT ON public.whatsapp_instances FROM authenticated;
REVOKE SELECT, UPDATE, INSERT ON public.whatsapp_instances FROM anon;

GRANT SELECT (id, instance_id, instance_name, qr_code_data, status, created_at, updated_at, evolution_api_base_url, connected_phone, profile_picture_url, organization_id, account_id, last_webhook_at, is_agent_instance, openai_model) ON public.whatsapp_instances TO authenticated;
GRANT INSERT (id, instance_id, instance_name, qr_code_data, status, created_at, updated_at, evolution_api_base_url, connected_phone, profile_picture_url, organization_id, account_id, last_webhook_at, is_agent_instance, openai_model) ON public.whatsapp_instances TO authenticated;
GRANT UPDATE (instance_id, instance_name, qr_code_data, status, updated_at, evolution_api_base_url, connected_phone, profile_picture_url, organization_id, account_id, last_webhook_at, is_agent_instance, openai_model) ON public.whatsapp_instances TO authenticated;
GRANT DELETE ON public.whatsapp_instances TO authenticated;
GRANT ALL ON public.whatsapp_instances TO service_role;