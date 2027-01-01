-- Nudgr step four: the DM writer. Run once in Supabase, after step3.sql. Safe to run twice.

-- The sender's name, offer, rules and example DMs, per company.
alter table settings add column if not exists dm jsonb;

-- The first DM that went out to each lead, and how it was written.
alter table leads add column if not exists dm_text text;
alter table leads add column if not exists dm_approach text;
alter table leads add column if not exists dm_edited boolean not null default false;

-- True while a DM has been drafted for a new prospect but not sent yet. The follow-up clock starts on "I sent it".
alter table leads add column if not exists dm_pending boolean not null default false;
