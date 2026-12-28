
-- First make account_id nullable on all tables
ALTER TABLE content_channels ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE content_formats ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE content_types ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE content_retina_categories ALTER COLUMN account_id DROP NOT NULL;

-- Consolidate content_channels: keep unique names, set account_id to NULL
WITH ranked AS (
  SELECT id, name, ROW_NUMBER() OVER (PARTITION BY name ORDER BY created_at) as rn
  FROM content_channels
)
DELETE FROM content_channels WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

UPDATE content_channels SET account_id = NULL WHERE account_id IS NOT NULL;

-- Consolidate content_formats: keep unique names, set account_id to NULL  
WITH ranked AS (
  SELECT id, name, ROW_NUMBER() OVER (PARTITION BY name ORDER BY created_at) as rn
  FROM content_formats
)
DELETE FROM content_formats WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

UPDATE content_formats SET account_id = NULL WHERE account_id IS NOT NULL;

-- Consolidate content_types: keep unique names, set account_id to NULL
WITH ranked AS (
  SELECT id, name, ROW_NUMBER() OVER (PARTITION BY name ORDER BY created_at) as rn
  FROM content_types
)
DELETE FROM content_types WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

UPDATE content_types SET account_id = NULL WHERE account_id IS NOT NULL;

-- Consolidate content_retina_categories: keep unique names, set account_id to NULL
WITH ranked AS (
  SELECT id, name, ROW_NUMBER() OVER (PARTITION BY name ORDER BY created_at) as rn
  FROM content_retina_categories
)
DELETE FROM content_retina_categories WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

UPDATE content_retina_categories SET account_id = NULL WHERE account_id IS NOT NULL;

-- New RLS policies for content_channels
CREATE POLICY "Authenticated users can view channels"
ON content_channels FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Agency staff can manage channels"
ON content_channels FOR ALL
USING (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
))
WITH CHECK (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
));

-- New RLS policies for content_formats
CREATE POLICY "Authenticated users can view formats"
ON content_formats FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Agency staff can manage formats"
ON content_formats FOR ALL
USING (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
))
WITH CHECK (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
));

-- New RLS policies for content_types
CREATE POLICY "Authenticated users can view types"
ON content_types FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Agency staff can manage types"
ON content_types FOR ALL
USING (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
))
WITH CHECK (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
));

-- New RLS policies for content_retina_categories
CREATE POLICY "Authenticated users can view retina categories"
ON content_retina_categories FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Agency staff can manage retina categories"
ON content_retina_categories FOR ALL
USING (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
))
WITH CHECK (EXISTS (
  SELECT 1 FROM agency_staff
  WHERE user_id = auth.uid() AND is_active = true
));

-- Ensure default global options exist
INSERT INTO content_channels (account_id, name, order_index) 
SELECT NULL, v.name, v.order_index FROM (VALUES 
  ('Instagram', 0), ('Facebook', 1), ('YouTube', 2), ('TikTok', 3), ('LinkedIn', 4)
) AS v(name, order_index)
WHERE NOT EXISTS (SELECT 1 FROM content_channels WHERE content_channels.name = v.name);

INSERT INTO content_formats (account_id, name, order_index)
SELECT NULL, v.name, v.order_index FROM (VALUES
  ('Post Simples', 0), ('Carrossel', 1), ('Reels', 2), ('Story', 3), ('Feed', 4)
) AS v(name, order_index)
WHERE NOT EXISTS (SELECT 1 FROM content_formats WHERE content_formats.name = v.name);

INSERT INTO content_types (account_id, name, order_index)
SELECT NULL, v.name, v.order_index FROM (VALUES
  ('Vídeo', 0), ('Imagem', 1), ('Texto', 2), ('Carrossel de Imagens', 3), ('GIF', 4)
) AS v(name, order_index)
WHERE NOT EXISTS (SELECT 1 FROM content_types WHERE content_types.name = v.name);

INSERT INTO content_retina_categories (account_id, name, order_index)
SELECT NULL, v.name, v.order_index FROM (VALUES
  ('Relacionamento', 0), ('Engajamento', 1), ('Transformação', 2), ('Interação', 3), ('Níveis de Consciência', 4), ('Autoridade', 5)
) AS v(name, order_index)
WHERE NOT EXISTS (SELECT 1 FROM content_retina_categories WHERE content_retina_categories.name = v.name);
