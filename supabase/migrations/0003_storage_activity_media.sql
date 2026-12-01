-- Outliers Club Tracker — Supabase Storage Bucket for Activity Images
-- Run in Supabase SQL Editor to enable CDN-backed image uploads (5 MB max, images only).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'activity-media',
  'activity-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

DROP POLICY IF EXISTS "Public read activity media" ON storage.objects;
CREATE POLICY "Public read activity media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'activity-media');

DROP POLICY IF EXISTS "Authenticated upload activity media" ON storage.objects;
CREATE POLICY "Authenticated upload activity media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'activity-media');

DROP POLICY IF EXISTS "Authenticated delete activity media" ON storage.objects;
CREATE POLICY "Authenticated delete activity media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'activity-media');
