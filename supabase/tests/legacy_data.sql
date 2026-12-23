-- Rows an older project could hold, including damage its open policies allowed.
INSERT INTO auth.users VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'old@legacy.test', '{"name":"Old"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'noprofile@legacy.test', '{}');
INSERT INTO public.users (id, email, name)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 'old@legacy.test', 'Old');
INSERT INTO public.time_slots (id, date, time, available)
  VALUES ('bbbbbbbb-0000-0000-0000-000000000001', '2030-01-01', '09:00 AM', TRUE);
INSERT INTO public.appointments (user_id, time_slot_id, file_url) VALUES (
  'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
  'https://x.supabase.co/storage/v1/object/public/attachments/aaaaaaaa-0000-0000-0000-000000000001/1.pdf');
INSERT INTO storage.buckets VALUES ('attachments', 'attachments', TRUE);
CREATE POLICY "Public read access" ON storage.objects FOR SELECT USING (bucket_id = 'attachments');
CREATE POLICY "Some other hand-made policy" ON public.users FOR ALL USING (TRUE);
GRANT UPDATE (role) ON public.users TO authenticated;
