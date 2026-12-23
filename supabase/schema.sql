-- =====================================================================
-- BookFlow - database schema, security policies and storage
--
-- Run the whole file in the Supabase SQL Editor (or with psql).
--   * Works on a new project and on one that already has an older BookFlow
--     schema: existing rows are kept.
--   * Safe to run again. It runs in one transaction, so a failure changes
--     nothing.
--   * It owns the access rules of its four tables: any other policy on them
--     is dropped, so an old permissive policy cannot stay behind.
--
-- Security model
--   * Browser roles (anon, authenticated) get only the privileges granted
--     below, column by column. RLS then decides which rows.
--   * Roles are never writable from the browser. See "FIRST ADMIN" at the end.
--   * Slot availability and notifications are maintained by triggers.
-- =====================================================================

BEGIN;

-- Helper functions live outside the schemas exposed by the API.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;

-- =====================================================================
-- TABLES
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.time_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL,
  time TEXT NOT NULL,
  available BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (date, time)
);

CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  time_slot_id UUID NOT NULL REFERENCES public.time_slots(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  notes TEXT,
  file_path TEXT, -- object path in the private "attachments" bucket
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('booking', 'confirmation', 'cancellation', 'reminder')),
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- =====================================================================
-- UPGRADE FROM THE OLDER SCHEMA (no effect on a new project)
-- =====================================================================
-- Attachments used to be stored as public URLs in file_url. Keep the object
-- path instead; the old column is left in place but the app ignores it.
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS file_path TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name = 'file_url'
  ) THEN
    EXECUTE $sql$
      UPDATE public.appointments
      SET file_path = substring(file_url FROM '/object/public/attachments/(.+)$')
      WHERE file_path IS NULL
        AND split_part(substring(file_url FROM '/object/public/attachments/(.+)$'), '/', 1) = user_id::text
    $sql$;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.appointments
    WHERE status <> 'cancelled' GROUP BY time_slot_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Some time slots have more than one active appointment'
      USING HINT = 'Cancel the duplicates first. To list them: SELECT time_slot_id, count(*) FROM public.appointments WHERE status <> ''cancelled'' GROUP BY 1 HAVING count(*) > 1;';
  END IF;
END $$;

-- =====================================================================
-- INDEXES
-- =====================================================================
-- One active booking per slot. Cancelled bookings do not count, so a slot can
-- be booked again after a cancellation.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_appointments_active_slot
  ON public.appointments (time_slot_id) WHERE status <> 'cancelled';

CREATE INDEX IF NOT EXISTS idx_time_slots_date ON public.time_slots(date);
CREATE INDEX IF NOT EXISTS idx_time_slots_available ON public.time_slots(available);
CREATE INDEX IF NOT EXISTS idx_appointments_user_id ON public.appointments(user_id);
CREATE INDEX IF NOT EXISTS idx_appointments_time_slot_id ON public.appointments(time_slot_id);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON public.appointments(status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON public.notifications(read);

-- =====================================================================
-- FUNCTIONS USED BY THE POLICIES
-- SECURITY DEFINER: they read the tables without going through RLS, which is
-- what keeps the policies from recursing into each other.
-- =====================================================================
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION private.has_appointment_in_slot(slot_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.appointments
    WHERE time_slot_id = slot_id AND user_id = auth.uid()
  );
$$;

-- =====================================================================
-- TRIGGERS
-- =====================================================================

-- Sign-up: create the profile. The role is always the default, 'user';
-- anything the client puts in the sign-up metadata except the name is ignored.
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, email, name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''), split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- Accounts created before the trigger existed.
INSERT INTO public.users (id, email, name)
SELECT id, email, COALESCE(NULLIF(trim(raw_user_meta_data ->> 'name'), ''), split_part(email, '@', 1))
FROM auth.users
WHERE email IS NOT NULL
ON CONFLICT DO NOTHING;

-- Before booking: lock the slot and check that it is free. The lock makes
-- simultaneous bookings wait for each other; the unique index is the backstop.
CREATE OR REPLACE FUNCTION private.check_appointment()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  slot_available BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT available INTO slot_available
    FROM public.time_slots WHERE id = NEW.time_slot_id FOR UPDATE;

    IF slot_available IS NOT TRUE AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'This time slot is no longer available';
    END IF;
  ELSE
    IF NEW.time_slot_id <> OLD.time_slot_id OR NEW.user_id <> OLD.user_id THEN
      RAISE EXCEPTION 'An appointment cannot be moved: cancel it and book again';
    END IF;
    IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'A cancelled appointment cannot be reopened: book again';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS check_appointment ON public.appointments;
CREATE TRIGGER check_appointment
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.check_appointment();

-- After a booking changes: keep the slot in step and notify the user.
CREATE OR REPLACE FUNCTION private.handle_appointment_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  slot_label TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'cancelled' THEN
      UPDATE public.time_slots SET available = TRUE WHERE id = OLD.time_slot_id;
    END IF;
    RETURN NULL;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status THEN
    RETURN NULL;
  END IF;

  SELECT date || ' at ' || time INTO slot_label
  FROM public.time_slots WHERE id = NEW.time_slot_id;

  IF TG_OP = 'INSERT' AND NEW.status <> 'cancelled' THEN
    UPDATE public.time_slots SET available = FALSE WHERE id = NEW.time_slot_id;
    INSERT INTO public.notifications (user_id, title, message, type)
    VALUES (NEW.user_id, 'Appointment Booked',
      'Your appointment has been booked for ' || slot_label || '. Status: Pending confirmation.', 'booking');
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'confirmed' THEN
    INSERT INTO public.notifications (user_id, title, message, type)
    VALUES (NEW.user_id, 'Appointment Confirmed',
      'Your appointment for ' || slot_label || ' has been confirmed!', 'confirmation');
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'cancelled' THEN
    UPDATE public.time_slots SET available = TRUE WHERE id = NEW.time_slot_id;
    INSERT INTO public.notifications (user_id, title, message, type)
    VALUES (NEW.user_id, 'Appointment Cancelled',
      'Your appointment for ' || slot_label || ' has been cancelled.', 'cancellation');
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS handle_appointment_change ON public.appointments;
CREATE TRIGGER handle_appointment_change
  AFTER INSERT OR UPDATE OR DELETE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.handle_appointment_change();

-- A slot with an active booking cannot be offered again.
CREATE OR REPLACE FUNCTION private.check_time_slot()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.available AND NOT OLD.available AND EXISTS (
    SELECT 1 FROM public.appointments WHERE time_slot_id = NEW.id AND status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'This slot has an active appointment: cancel the appointment first';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS check_time_slot ON public.time_slots;
CREATE TRIGGER check_time_slot
  BEFORE UPDATE ON public.time_slots
  FOR EACH ROW EXECUTE FUNCTION private.check_time_slot();

-- Bring slots from the older schema in step with their bookings.
UPDATE public.time_slots s SET available = FALSE
WHERE available IS DISTINCT FROM FALSE AND (available IS NULL OR EXISTS (
  SELECT 1 FROM public.appointments a WHERE a.time_slot_id = s.id AND a.status <> 'cancelled'
));
ALTER TABLE public.time_slots ALTER COLUMN available SET NOT NULL;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_admin(), private.has_appointment_in_slot(UUID)
  TO anon, authenticated, service_role;

-- =====================================================================
-- PRIVILEGES: what the browser may do at all
-- =====================================================================
REVOKE ALL ON public.users, public.time_slots, public.appointments, public.notifications
  FROM PUBLIC, anon, authenticated;

-- Privileges given on single columns survive the REVOKE above.
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT table_name, string_agg(quote_ident(column_name), ', ') AS cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('users', 'time_slots', 'appointments', 'notifications')
    GROUP BY table_name
  LOOP
    EXECUTE format('REVOKE ALL (%s) ON public.%I FROM PUBLIC, anon, authenticated', c.cols, c.table_name);
  END LOOP;
END $$;

GRANT ALL ON public.users, public.time_slots, public.appointments, public.notifications
  TO service_role;

GRANT SELECT ON public.time_slots TO anon;
GRANT SELECT ON public.users, public.time_slots, public.appointments, public.notifications
  TO authenticated;

GRANT UPDATE (name) ON public.users TO authenticated; -- never "role"
GRANT INSERT (date, time, available), UPDATE (date, time, available), DELETE
  ON public.time_slots TO authenticated; -- admins only, by policy
GRANT INSERT (user_id, time_slot_id, notes, file_path), UPDATE (status)
  ON public.appointments TO authenticated; -- "status" always starts as pending
GRANT INSERT (user_id, title, message, type), UPDATE (read)
  ON public.notifications TO authenticated; -- insert: admins only, by policy

-- =====================================================================
-- POLICIES: which rows
-- =====================================================================
DO $$
DECLARE
  p RECORD;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname FROM pg_policies
    WHERE (schemaname = 'public'
           AND tablename IN ('users', 'time_slots', 'appointments', 'notifications'))
       OR (schemaname = 'storage' AND tablename = 'objects'
           AND concat(qual, with_check) LIKE '%''attachments''%')
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;

-- users: profiles are created by the sign-up trigger, so there is no INSERT.
CREATE POLICY "Read own profile, admins read all" ON public.users
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT private.is_admin()));

CREATE POLICY "Update own profile" ON public.users
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

-- time_slots: free slots are public. A user also sees the slots of their own
-- appointments, otherwise a booked appointment would show no date.
CREATE POLICY "Anyone can read available slots" ON public.time_slots
  FOR SELECT TO anon, authenticated
  USING (available);

CREATE POLICY "Read slots of own appointments" ON public.time_slots
  FOR SELECT TO authenticated
  USING (private.has_appointment_in_slot(id));

CREATE POLICY "Admins manage slots" ON public.time_slots
  FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

-- appointments
CREATE POLICY "Read own appointments, admins read all" ON public.appointments
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_admin()));

CREATE POLICY "Book for yourself" ON public.appointments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (file_path IS NULL OR split_part(file_path, '/', 1) = (SELECT auth.uid())::text)
  );

CREATE POLICY "Cancel own appointment" ON public.appointments
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND status <> 'cancelled')
  WITH CHECK (user_id = (SELECT auth.uid()) AND status = 'cancelled');

CREATE POLICY "Admins update appointments" ON public.appointments
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

-- notifications
CREATE POLICY "Read own notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Mark own notifications as read" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND read);

CREATE POLICY "Admins send notifications" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

-- =====================================================================
-- STORAGE: private bucket, limits enforced by the Storage server
-- Files are stored as <user id>/<file>. They are opened with signed URLs.
-- =====================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attachments', 'attachments', FALSE, 5242880, -- 5 MB
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Attachments: upload to own folder" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'attachments' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Attachments: owner and admins read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'attachments'
    AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR (SELECT private.is_admin()))
  );

-- =====================================================================
-- REALTIME
-- =====================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['appointments', 'time_slots', 'notifications'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

COMMIT;

-- =====================================================================
-- FIRST ADMIN
-- The app has no way to grant the admin role. Sign up in the app, then run
-- this here in the SQL Editor (or use the service role from a server):
--
--   UPDATE public.users SET role = 'admin' WHERE email = 'you@example.com';
--
-- To check who is an admin:
--
--   SELECT email, created_at FROM public.users WHERE role = 'admin';
-- =====================================================================
