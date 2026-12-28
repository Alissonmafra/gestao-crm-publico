-- Add follow_up_date column to leads table
ALTER TABLE leads ADD COLUMN follow_up_date timestamp with time zone;