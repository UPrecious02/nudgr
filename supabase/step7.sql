-- Step 7: email tracking columns.
-- Run once in the Supabase SQL editor. Safe to run again.
-- These stay empty until a sending service (Brevo or Resend) is connected; then Nudgr fills them in
-- and the tracker on a lead's page shows Delivered, Clicked and Bounced.
alter table outbox add column if not exists delivered_at timestamptz;
alter table outbox add column if not exists clicked_at timestamptz;
alter table outbox add column if not exists bounced_at timestamptz;
alter table outbox add column if not exists bounce_reason text;
