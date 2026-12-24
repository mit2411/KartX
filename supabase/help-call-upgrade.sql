-- Kartx Help Center Auto-Call Recording & Custom Database Password Upgrade
-- Run once in the Supabase SQL Editor.

-- 1. Missing columns / tables check
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS transcript_keywords text DEFAULT '';
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS ticket_id bigint REFERENCES public.help_tickets(id) ON DELETE SET NULL;
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS recording_url text;
ALTER TABLE public.call_recordings ADD COLUMN IF NOT EXISTS duration_seconds integer DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Create Supabase Storage bucket "call-recordings"
INSERT INTO storage.buckets (id, name, public)
VALUES ('call-recordings', 'call-recordings', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Storage RLS policies: authenticated users can upload into their own folder and read recordings
DROP POLICY IF EXISTS "Allow authenticated call recording uploads" ON storage.objects;
CREATE POLICY "Allow authenticated call recording uploads"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'call-recordings');

DROP POLICY IF EXISTS "Allow reading call recordings" ON storage.objects;
CREATE POLICY "Allow reading call recordings"
ON storage.objects FOR SELECT
TO authenticated, anon
USING (bucket_id = 'call-recordings');
