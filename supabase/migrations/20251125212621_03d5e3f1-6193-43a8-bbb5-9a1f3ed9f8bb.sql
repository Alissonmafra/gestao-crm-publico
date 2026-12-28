-- Add ON DELETE CASCADE to foreign keys for accounts table

-- 1. Update leads foreign key
ALTER TABLE leads 
DROP CONSTRAINT IF EXISTS leads_account_id_fkey,
ADD CONSTRAINT leads_account_id_fkey 
  FOREIGN KEY (account_id) 
  REFERENCES accounts(id) 
  ON DELETE CASCADE;

-- 2. Update pipeline_stages foreign key
ALTER TABLE pipeline_stages 
DROP CONSTRAINT IF EXISTS pipeline_stages_account_id_fkey,
ADD CONSTRAINT pipeline_stages_account_id_fkey 
  FOREIGN KEY (account_id) 
  REFERENCES accounts(id) 
  ON DELETE CASCADE;

-- 3. Update whatsapp_instances foreign key
ALTER TABLE whatsapp_instances 
DROP CONSTRAINT IF EXISTS whatsapp_instances_account_id_fkey,
ADD CONSTRAINT whatsapp_instances_account_id_fkey 
  FOREIGN KEY (account_id) 
  REFERENCES accounts(id) 
  ON DELETE CASCADE;

-- 4. Update account_users foreign key
ALTER TABLE account_users 
DROP CONSTRAINT IF EXISTS account_users_account_id_fkey,
ADD CONSTRAINT account_users_account_id_fkey 
  FOREIGN KEY (account_id) 
  REFERENCES accounts(id) 
  ON DELETE CASCADE;

-- 5. Update profiles foreign keys (SET NULL to preserve user profiles)
ALTER TABLE profiles 
DROP CONSTRAINT IF EXISTS profiles_account_id_fkey,
ADD CONSTRAINT profiles_account_id_fkey 
  FOREIGN KEY (account_id) 
  REFERENCES accounts(id) 
  ON DELETE SET NULL;

ALTER TABLE profiles 
DROP CONSTRAINT IF EXISTS profiles_default_account_id_fkey,
ADD CONSTRAINT profiles_default_account_id_fkey 
  FOREIGN KEY (default_account_id) 
  REFERENCES accounts(id) 
  ON DELETE SET NULL;