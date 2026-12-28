-- Bucket para proposta pronta (PDF) anexada direto na aba Propostas, sem
-- passar pelo gerador. RLS espelha o mesmo gate de commercial_docs
-- (can_access_commercial()) — não precisa de checagem de dono por pasta.
insert into storage.buckets (id, name, public)
values ('proposta-attachments', 'proposta-attachments', false)
on conflict (id) do nothing;

drop policy if exists "Comercial vê anexos de proposta" on storage.objects;
create policy "Comercial vê anexos de proposta"
on storage.objects for select to authenticated
using (bucket_id = 'proposta-attachments' and public.can_access_commercial());

drop policy if exists "Comercial sobe anexos de proposta" on storage.objects;
create policy "Comercial sobe anexos de proposta"
on storage.objects for insert to authenticated
with check (bucket_id = 'proposta-attachments' and public.can_access_commercial());

drop policy if exists "Comercial apaga anexos de proposta" on storage.objects;
create policy "Comercial apaga anexos de proposta"
on storage.objects for delete to authenticated
using (bucket_id = 'proposta-attachments' and public.can_access_commercial());
