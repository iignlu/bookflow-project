-- Security and behaviour tests. Everything runs in a transaction that is rolled
-- back, so this can also be pointed at a local Supabase stack.
\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on
BEGIN;

CREATE SCHEMA t;
CREATE TABLE t.ids (name TEXT PRIMARY KEY, id UUID DEFAULT gen_random_uuid());
INSERT INTO t.ids (name) VALUES ('alice'), ('bob'), ('admin'), ('mallory'), ('slot1'), ('slot2'), ('slot3');
CREATE FUNCTION t.id(n TEXT) RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT id FROM t.ids WHERE name = n $$;

-- Run a statement as a browser user ('anon' or a name above); returns the row count.
-- {name} in the statement is replaced by that id.
CREATE FUNCTION t.run(who TEXT, stmt TEXT) RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  n INT; r RECORD; db_role TEXT := CASE WHEN who = 'anon' THEN 'anon' ELSE 'authenticated' END;
BEGIN
  FOR r IN SELECT * FROM t.ids LOOP stmt := replace(stmt, '{' || r.name || '}', r.id::text); END LOOP;
  PERFORM set_config('request.jwt.claims',
    CASE WHEN who = 'anon' THEN '{"role":"anon"}'
         ELSE json_build_object('sub', t.id(who), 'role', 'authenticated')::text END, TRUE);
  EXECUTE 'SET LOCAL ROLE ' || db_role;
  EXECUTE stmt;
  GET DIAGNOSTICS n = ROW_COUNT;
  RESET ROLE;
  RETURN n;
END $$;

-- The statement works and touches exactly this many rows.
CREATE FUNCTION t.rows(label TEXT, who TEXT, stmt TEXT, expected INT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE n INT;
BEGIN
  n := t.run(who, stmt);
  IF n <> expected THEN RAISE EXCEPTION 'FAIL: % (expected % rows, got %)', label, expected, n; END IF;
  RETURN 'ok - ' || label;
END $$;

-- The statement is refused, for the expected reason.
CREATE FUNCTION t.denied(label TEXT, who TEXT, stmt TEXT, reason TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE msg TEXT;
BEGIN
  BEGIN
    PERFORM t.run(who, stmt);
  EXCEPTION WHEN OTHERS THEN
    msg := SQLERRM;
  END;
  IF msg IS NULL THEN RAISE EXCEPTION 'FAIL: % (was allowed)', label; END IF;
  IF msg !~ reason THEN RAISE EXCEPTION 'FAIL: % (wrong reason: %)', label, msg; END IF;
  RETURN 'ok - ' || label;
END $$;

CREATE FUNCTION t.is(label TEXT, actual ANYELEMENT, expected ANYELEMENT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'FAIL: % (expected %, got %)', label, expected, actual; END IF;
  RETURN 'ok - ' || label;
END $$;

\echo '# Sign-up and roles'
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  (t.id('alice'), 'alice@bookflow.test', '{"name":"Alice"}'),
  (t.id('bob'), 'bob@bookflow.test', '{}'),
  (t.id('admin'), 'admin@bookflow.test', '{"name":"Admin"}'),
  (t.id('mallory'), 'mallory@bookflow.test', '{"name":"Mallory","role":"admin"}');
SELECT t.is('sign-up creates the profile with its name', (SELECT name FROM public.users WHERE id = t.id('alice')), 'Alice');
SELECT t.is('a missing name falls back to the email', (SELECT name FROM public.users WHERE id = t.id('bob')), 'bob');
SELECT t.is('role in sign-up metadata is ignored', (SELECT role FROM public.users WHERE id = t.id('mallory')), 'user');
UPDATE public.users SET role = 'admin' WHERE id = t.id('admin');
SELECT t.is('SQL can appoint an admin', (SELECT role FROM public.users WHERE id = t.id('admin')), 'admin');

SELECT t.denied('user cannot make self admin', 'mallory', $$UPDATE public.users SET role = 'admin' WHERE id = '{mallory}'$$, 'permission denied');
SELECT t.denied('user cannot slip role into a name change', 'mallory', $$UPDATE public.users SET name = 'x', role = 'admin' WHERE id = '{mallory}'$$, 'permission denied');
SELECT t.denied('user cannot insert an admin profile', 'mallory', $$INSERT INTO public.users (id, email, name, role) VALUES ('{mallory}', 'm@x', 'M', 'admin')$$, 'permission denied');
SELECT t.denied('user cannot delete a profile to recreate it', 'mallory', $$DELETE FROM public.users WHERE id = '{mallory}'$$, 'permission denied');
SELECT t.rows('user reads only own profile, without recursion', 'alice', 'SELECT * FROM public.users', 1);
SELECT t.rows('user renames self', 'alice', $$UPDATE public.users SET name = 'Alice B' WHERE id = '{alice}'$$, 1);
SELECT t.rows('user cannot rename others', 'mallory', $$UPDATE public.users SET name = 'x' WHERE id = '{alice}'$$, 0);
SELECT t.rows('admin reads all profiles', 'admin', $$SELECT * FROM public.users WHERE email LIKE '%@bookflow.test'$$, 4);
SELECT t.denied('visitor cannot read profiles', 'anon', 'SELECT * FROM public.users', 'permission denied');

\echo '# Time slots'
SELECT t.rows('admin creates slots', 'admin', $$INSERT INTO public.time_slots (date, time, available) VALUES
  ('2031-05-05', '09:00 AM', TRUE), ('2031-05-05', '10:00 AM', TRUE), ('2031-05-05', '11:00 AM', TRUE)$$, 3);
UPDATE t.ids SET id = (SELECT id FROM public.time_slots WHERE date = '2031-05-05' AND time = '09:00 AM') WHERE name = 'slot1';
UPDATE t.ids SET id = (SELECT id FROM public.time_slots WHERE date = '2031-05-05' AND time = '10:00 AM') WHERE name = 'slot2';
UPDATE t.ids SET id = (SELECT id FROM public.time_slots WHERE date = '2031-05-05' AND time = '11:00 AM') WHERE name = 'slot3';
SELECT t.rows('admin disables a slot', 'admin', $$UPDATE public.time_slots SET available = FALSE WHERE id = '{slot3}'$$, 1);
SELECT t.rows('visitor sees only available slots', 'anon', $$SELECT * FROM public.time_slots WHERE date = '2031-05-05'$$, 2);
SELECT t.rows('user sees only available slots', 'alice', $$SELECT * FROM public.time_slots WHERE date = '2031-05-05'$$, 2);
SELECT t.rows('admin sees all slots', 'admin', $$SELECT * FROM public.time_slots WHERE date = '2031-05-05'$$, 3);
SELECT t.denied('visitor cannot change slots', 'anon', $$UPDATE public.time_slots SET time = 'x'$$, 'permission denied');
SELECT t.denied('visitor cannot create slots', 'anon', $$INSERT INTO public.time_slots (date, time) VALUES ('2031-01-01', 'x')$$, 'permission denied');
SELECT t.denied('visitor cannot delete slots', 'anon', 'DELETE FROM public.time_slots', 'permission denied');
SELECT t.rows('user cannot change slots', 'mallory', $$UPDATE public.time_slots SET available = FALSE$$, 0);
SELECT t.rows('user cannot delete slots', 'mallory', 'DELETE FROM public.time_slots', 0);
SELECT t.denied('user cannot create slots', 'mallory', $$INSERT INTO public.time_slots (date, time) VALUES ('2031-01-01', 'x')$$, 'row-level security');

\echo '# Booking'
SELECT t.denied('user cannot book for someone else', 'mallory', $$INSERT INTO public.appointments (user_id, time_slot_id) VALUES ('{alice}', '{slot1}')$$, 'row-level security');
SELECT t.denied('user cannot book as already confirmed', 'mallory', $$INSERT INTO public.appointments (user_id, time_slot_id, status) VALUES ('{mallory}', '{slot1}', 'confirmed')$$, 'permission denied');
SELECT t.denied('user cannot attach a file from another folder', 'mallory', $$INSERT INTO public.appointments (user_id, time_slot_id, file_path) VALUES ('{mallory}', '{slot1}', '{alice}/1.pdf')$$, 'row-level security');
SELECT t.denied('visitor cannot book', 'anon', $$INSERT INTO public.appointments (user_id, time_slot_id) VALUES ('{alice}', '{slot1}')$$, 'permission denied');
SELECT t.denied('disabled slot cannot be booked', 'alice', $$INSERT INTO public.appointments (user_id, time_slot_id) VALUES ('{alice}', '{slot3}')$$, 'no longer available');
SELECT t.rows('user books a slot', 'alice', $$INSERT INTO public.appointments (user_id, time_slot_id, notes, file_path) VALUES ('{alice}', '{slot1}', 'hi', '{alice}/1.pdf')$$, 1);
SELECT t.is('booking starts as pending', (SELECT status FROM public.appointments WHERE time_slot_id = t.id('slot1')), 'pending');
SELECT t.is('booking takes the slot', (SELECT available FROM public.time_slots WHERE id = t.id('slot1')), FALSE);
SELECT t.rows('user still sees the slot of own booking', 'alice', $$SELECT * FROM public.time_slots WHERE id = '{slot1}'$$, 1);
SELECT t.rows('others no longer see the slot', 'bob', $$SELECT * FROM public.time_slots WHERE id = '{slot1}'$$, 0);
SELECT t.denied('taken slot cannot be booked twice', 'bob', $$INSERT INTO public.appointments (user_id, time_slot_id) VALUES ('{bob}', '{slot1}')$$, 'no longer available');
SELECT t.denied('admin cannot re-offer a booked slot', 'admin', $$UPDATE public.time_slots SET available = TRUE WHERE id = '{slot1}'$$, 'active appointment');

ALTER TABLE public.appointments DISABLE TRIGGER check_appointment;
SELECT t.denied('unique index alone also stops a double booking', 'bob', $$INSERT INTO public.appointments (user_id, time_slot_id) VALUES ('{bob}', '{slot1}')$$, 'uniq_appointments_active_slot');
ALTER TABLE public.appointments ENABLE TRIGGER check_appointment;

SELECT t.denied('user cannot confirm own booking', 'alice', $$UPDATE public.appointments SET status = 'confirmed' WHERE user_id = '{alice}'$$, 'row-level security');
SELECT t.denied('user cannot edit other booking columns', 'alice', $$UPDATE public.appointments SET time_slot_id = '{slot2}' WHERE user_id = '{alice}'$$, 'permission denied');
SELECT t.rows('user cannot see bookings of others', 'mallory', 'SELECT * FROM public.appointments', 0);
SELECT t.rows('user cannot cancel bookings of others', 'mallory', $$UPDATE public.appointments SET status = 'cancelled'$$, 0);
SELECT t.rows('admin sees the booking', 'admin', $$SELECT * FROM public.appointments WHERE user_id = '{alice}'$$, 1);
SELECT t.rows('admin confirms the booking', 'admin', $$UPDATE public.appointments SET status = 'confirmed' WHERE user_id = '{alice}'$$, 1);
SELECT t.rows('user cancels own booking', 'alice', $$UPDATE public.appointments SET status = 'cancelled' WHERE user_id = '{alice}'$$, 1);
SELECT t.is('cancelling frees the slot', (SELECT available FROM public.time_slots WHERE id = t.id('slot1')), TRUE);
SELECT t.rows('user cannot reopen a cancelled booking', 'alice', $$UPDATE public.appointments SET status = 'cancelled' WHERE user_id = '{alice}'$$, 0);
SELECT t.denied('admin cannot reopen a cancelled booking', 'admin', $$UPDATE public.appointments SET status = 'confirmed' WHERE user_id = '{alice}'$$, 'cannot be reopened');
SELECT t.rows('slot can be booked again after a cancellation', 'bob', $$INSERT INTO public.appointments (user_id, time_slot_id) VALUES ('{bob}', '{slot1}')$$, 1);
SELECT t.rows('admin cancels a booking', 'admin', $$UPDATE public.appointments SET status = 'cancelled' WHERE user_id = '{bob}'$$, 1);

\echo '# Notifications'
SELECT t.is('booking, confirming and cancelling notify the user',
  (SELECT string_agg(type, ',' ORDER BY type) FROM public.notifications WHERE user_id = t.id('alice')), 'booking,cancellation,confirmation');
SELECT t.is('admin cancellation notifies the user',
  (SELECT count(*)::int FROM public.notifications WHERE user_id = t.id('bob') AND type = 'cancellation'), 1);
SELECT t.denied('visitor cannot send a notification', 'anon', $$INSERT INTO public.notifications (user_id, title, message, type) VALUES ('{alice}', 'x', 'x', 'booking')$$, 'permission denied');
SELECT t.denied('user cannot notify others', 'mallory', $$INSERT INTO public.notifications (user_id, title, message, type) VALUES ('{alice}', 'x', 'x', 'booking')$$, 'row-level security');
SELECT t.denied('user cannot notify self either', 'mallory', $$INSERT INTO public.notifications (user_id, title, message, type) VALUES ('{mallory}', 'x', 'x', 'booking')$$, 'row-level security');
SELECT t.rows('admin can send a notification', 'admin', $$INSERT INTO public.notifications (user_id, title, message, type) VALUES ('{mallory}', 'x', 'x', 'reminder')$$, 1);
SELECT t.rows('user reads only own notifications', 'mallory', 'SELECT * FROM public.notifications', 1);
SELECT t.rows('user marks own notifications as read', 'alice', 'UPDATE public.notifications SET read = TRUE', 3);
SELECT t.is('notifications of others stay unread', (SELECT read FROM public.notifications WHERE user_id = t.id('mallory')), FALSE);
SELECT t.denied('user cannot rewrite a notification', 'alice', $$UPDATE public.notifications SET message = 'x'$$, 'permission denied');
SELECT t.denied('user cannot delete notifications', 'alice', 'DELETE FROM public.notifications', 'permission denied');

\echo '# Attachments'
SELECT t.is('bucket is private', (SELECT public FROM storage.buckets WHERE id = 'attachments'), FALSE);
SELECT t.is('bucket has a 5 MB limit', (SELECT file_size_limit FROM storage.buckets WHERE id = 'attachments'), 5242880::bigint);
SELECT t.is('bucket allows 5 file types', (SELECT cardinality(allowed_mime_types) FROM storage.buckets WHERE id = 'attachments'), 5);
SELECT t.rows('user uploads to own folder', 'alice', $$INSERT INTO storage.objects (bucket_id, name) VALUES ('attachments', '{alice}/1.pdf')$$, 1);
SELECT t.denied('user cannot upload to another folder', 'mallory', $$INSERT INTO storage.objects (bucket_id, name) VALUES ('attachments', '{alice}/2.pdf')$$, 'row-level security');
SELECT t.rows('user cannot delete a submitted file', 'alice', $$DELETE FROM storage.objects WHERE name LIKE '{alice}/%'$$, 0);
SELECT t.denied('visitor cannot upload', 'anon', $$INSERT INTO storage.objects (bucket_id, name) VALUES ('attachments', '{alice}/2.pdf')$$, 'row-level security');
SELECT t.rows('owner reads the file', 'alice', $$SELECT * FROM storage.objects WHERE name LIKE '{alice}/%'$$, 1);
SELECT t.rows('admin reads the file', 'admin', $$SELECT * FROM storage.objects WHERE name LIKE '{alice}/%'$$, 1);
SELECT t.rows('other users cannot read the file', 'mallory', $$SELECT * FROM storage.objects WHERE bucket_id = 'attachments'$$, 0);
SELECT t.rows('visitors cannot read the file', 'anon', $$SELECT * FROM storage.objects WHERE bucket_id = 'attachments'$$, 0);

\echo '# Account removal'
SELECT t.rows('user books before leaving', 'mallory', $$INSERT INTO public.appointments (user_id, time_slot_id) VALUES ('{mallory}', '{slot2}')$$, 1);
DELETE FROM auth.users WHERE id = t.id('mallory');
SELECT t.is('deleting an account frees its slot', (SELECT available FROM public.time_slots WHERE id = t.id('slot2')), TRUE);

ROLLBACK;
