create or replace function public.increment_campaign_counters(
  p_campaign_id uuid,
  p_sent integer,
  p_failed integer,
  p_today date
)
returns public.whatsapp_campaigns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.whatsapp_campaigns;
begin
  update public.whatsapp_campaigns
     set sent_count = coalesce(sent_count, 0) + coalesce(p_sent, 0),
         failed_count = coalesce(failed_count, 0) + coalesce(p_failed, 0),
         daily_sent_count = case
           when daily_count_date is distinct from p_today then coalesce(p_sent, 0)
           else coalesce(daily_sent_count, 0) + coalesce(p_sent, 0)
         end,
         daily_count_date = p_today,
         updated_at = now()
   where id = p_campaign_id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.increment_campaign_counters(uuid, integer, integer, date) from public, anon;
grant execute on function public.increment_campaign_counters(uuid, integer, integer, date) to service_role;