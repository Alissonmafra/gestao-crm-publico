-- Criar tabela de campanhas de WhatsApp
create table if not exists public.whatsapp_campaigns (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  instance_name text not null,
  nome text not null,
  mensagem text not null,
  delay_seconds integer not null default 2,
  status text not null default 'draft',
  total_recipients integer default 0,
  sent_count integer default 0,
  failed_count integer default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Criar tabela de destinatários das campanhas
create table if not exists public.whatsapp_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.whatsapp_campaigns(id) on delete cascade,
  lead_id uuid references public.leads(id),
  phone text not null,
  lead_name text,
  status text not null default 'pending',
  error_message text,
  sent_at timestamptz,
  created_at timestamptz default now()
);

-- Habilitar RLS nas tabelas
alter table public.whatsapp_campaigns enable row level security;
alter table public.whatsapp_campaign_recipients enable row level security;

-- Políticas RLS para whatsapp_campaigns
create policy "Admins podem gerenciar todas as campanhas"
on public.whatsapp_campaigns
for all
using (has_role(auth.uid(), 'admin'::app_role))
with check (has_role(auth.uid(), 'admin'::app_role));

create policy "Usuários podem ver campanhas da sua account"
on public.whatsapp_campaigns
for select
using (account_id = get_user_account_id());

create policy "Usuários podem criar campanhas na sua account"
on public.whatsapp_campaigns
for insert
with check (account_id = get_user_account_id());

create policy "Usuários podem atualizar campanhas da sua account"
on public.whatsapp_campaigns
for update
using (account_id = get_user_account_id());

create policy "Usuários podem deletar campanhas da sua account"
on public.whatsapp_campaigns
for delete
using (account_id = get_user_account_id());

-- Políticas RLS para whatsapp_campaign_recipients
create policy "Admins podem gerenciar todos os destinatários"
on public.whatsapp_campaign_recipients
for all
using (has_role(auth.uid(), 'admin'::app_role))
with check (has_role(auth.uid(), 'admin'::app_role));

create policy "Usuários podem ver destinatários das suas campanhas"
on public.whatsapp_campaign_recipients
for select
using (
  exists (
    select 1 from public.whatsapp_campaigns
    where id = campaign_id
    and account_id = get_user_account_id()
  )
);

create policy "Usuários podem criar destinatários nas suas campanhas"
on public.whatsapp_campaign_recipients
for insert
with check (
  exists (
    select 1 from public.whatsapp_campaigns
    where id = campaign_id
    and account_id = get_user_account_id()
  )
);

create policy "Usuários podem atualizar destinatários das suas campanhas"
on public.whatsapp_campaign_recipients
for update
using (
  exists (
    select 1 from public.whatsapp_campaigns
    where id = campaign_id
    and account_id = get_user_account_id()
  )
);

-- Trigger para atualizar updated_at automaticamente
create trigger update_whatsapp_campaigns_updated_at
before update on public.whatsapp_campaigns
for each row
execute function public.update_updated_at_column();