-- Race-condition locks for the rate-limit / flood guards — live audit
-- 2026-12-09 (OWASP A06) proved the TOCTOU: 5 parallel posts from one
-- rate-limit bucket were ALL stored (serial-correct is 1). The edge
-- function checks the ledger, then inserts; concurrent requests all pass
-- the check before any of them writes. The DB flood triggers have the
-- identical shape (SELECT count, then the row lands) with no lock either.
--
-- Fix at the layer that cannot race: inside the transaction that writes.
-- pg_advisory_xact_lock serializes writers per key for the duration of the
-- insert, so the count the guard reads includes every committed predecessor.
-- Idempotent. Run in the Supabase SQL Editor after 20261026, then deploy the
-- updated submit-comment function (it maps 'comment_rate_limited' to 429).

-- 1. Per-IP ledger guard: 1 per 30s, 20 per hour (mirrors WINDOW_SECONDS /
--    HOURLY_LIMIT in supabase/functions/submit-comment/index.ts).
CREATE OR REPLACE FUNCTION public.comment_rate_limits_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('comment_rate:' || NEW.ip_hash));
  IF (SELECT count(*) FROM public.comment_rate_limits
       WHERE ip_hash = NEW.ip_hash
         AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'comment_rate_limited' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.comment_rate_limits
       WHERE ip_hash = NEW.ip_hash
         AND created_at > now() - interval '30 seconds') THEN
    RAISE EXCEPTION 'comment_rate_limited' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.comment_rate_limits_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS comment_rate_limits_guard ON public.comment_rate_limits;
CREATE TRIGGER comment_rate_limits_guard
  BEFORE INSERT ON public.comment_rate_limits
  FOR EACH ROW EXECUTE FUNCTION public.comment_rate_limits_guard();

-- 2. Global comment flood cap: serialize the count-then-insert.
CREATE OR REPLACE FUNCTION public.portfolio_comments_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.created_at := now();
  NEW.profile_image := NULL;

  PERFORM pg_advisory_xact_lock(hashtext('portfolio_comments_flood'));
  IF (SELECT count(*) FROM public.portfolio_comments
      WHERE created_at > now() - interval '60 seconds') >= 30 THEN
    RAISE EXCEPTION 'comment_flood' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END $$;

-- 3. Global analytics cap: same shape, same fix.
CREATE OR REPLACE FUNCTION public.portfolio_events_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.created_at := now();

  PERFORM pg_advisory_xact_lock(hashtext('portfolio_events_flood'));
  IF (SELECT count(*) FROM public.portfolio_events
      WHERE created_at > now() - interval '60 seconds') >= 120 THEN
    RAISE EXCEPTION 'event_flood' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END $$;

-- Verify after running (+ after deploying the function):
--   5 parallel posts from one bucket -> exactly 1 stored, 4x 429
--   npm run check-api -- --xff        -- second post limited
