-- Add 'pendente' to post_status enum
ALTER TYPE post_status ADD VALUE IF NOT EXISTS 'pendente' AFTER 'aguardando_aprovacao';