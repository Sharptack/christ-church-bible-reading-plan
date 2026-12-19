-- Turns on the weekly email. Run this once, AFTER the three email secrets are set (see README.md)
-- and a test from the Manage tab has arrived. Change PROJECT to your project's id.
-- Sundays at 21:00 UTC: 4 pm in Nashville in summer, 3 pm in winter.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('weekly-reading-email', '0 21 * * 0', $$
  select net.http_post(
    url := 'https://PROJECT.supabase.co/functions/v1/weekly-email',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-key', (select cron_key from public.settings)),
    body := '{"mode":"send"}'::jsonb, timeout_milliseconds := 60000)
$$);
-- To turn it off:  select cron.unschedule('weekly-reading-email');
