-- Experiences RLS fix — live audit 2026-12-09 proved the anonymous write
-- path on public.experiences was OPEN (anon INSERT 201, PATCH/DELETE on a
-- real row 200) while every other content table denied it. The README base
-- script looks correct on paper, so the hosted project drifted: an extra
-- permissive policy (or RLS off) that the other tables do not have.
--
-- This migration makes the policy set deterministic instead of guessing the
-- drifted policy's name: drop EVERY policy on the table, recreate exactly
-- the two intended ones, and pin the grants (anon = SELECT only, so even a
-- future permissive policy cannot grant anon writes without a grant).
-- Idempotent. Run in the Supabase SQL Editor, then `npm run check-api`.

ALTER TABLE public.experiences ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'experiences'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.experiences', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "public read experiences"
ON public.experiences FOR SELECT
USING (true);

CREATE POLICY "admin manage experiences"
ON public.experiences FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- Grants are the floor policies cannot raise: anon reads, never writes.
-- Authenticated keeps write grants; the admin policy above is what limits
-- them to admins (signups are disabled, so non-admin accounts do not exist).
REVOKE INSERT, UPDATE, DELETE ON public.experiences FROM anon;
GRANT SELECT ON public.experiences TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.experiences TO authenticated;

-- Verify after running:
--   npm run check-api   -- experiences INSERT probe must be denied (401)
-- select policyname, cmd, roles, qual, with_check
--   from pg_policies where schemaname = 'public' and tablename = 'experiences';
--   -- expect exactly: public read experiences (SELECT), admin manage experiences (ALL)
