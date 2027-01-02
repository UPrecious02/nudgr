-- Step 8: remember whether a teammate's invite email went out.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table members add column if not exists invite_state text;   -- sending, sent or failed
alter table members add column if not exists invite_error text;   -- why it failed
