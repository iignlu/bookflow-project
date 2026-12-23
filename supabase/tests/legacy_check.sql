DO $$
BEGIN
  ASSERT (SELECT count(*) = 2 FROM public.users WHERE email LIKE '%@legacy.test'), 'missing profile is backfilled';
  ASSERT (SELECT file_path = 'aaaaaaaa-0000-0000-0000-000000000001/1.pdf' FROM public.appointments), 'file_url becomes file_path';
  ASSERT (SELECT NOT available FROM public.time_slots), 'booked slot is marked unavailable';
  ASSERT (SELECT NOT public FROM storage.buckets WHERE id = 'attachments'), 'bucket becomes private';
  ASSERT NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname IN ('Public read access', 'Some other hand-made policy')), 'old policies are gone';
  ASSERT NOT has_column_privilege('authenticated', 'public.users', 'role', 'UPDATE'), 'old column grant is gone';
END $$;
