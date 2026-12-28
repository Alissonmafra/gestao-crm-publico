-- Add contato@example.com as agency owner
INSERT INTO public.agency_staff (user_id, name, email, role, is_active)
VALUES (
  '2ec53fa8-7cab-4642-9a7a-ec8c4951d798',
  'Sua Agência',
  'contato@example.com',
  'owner',
  true
);