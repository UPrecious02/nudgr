-- Nudgr step five: time zone, moving holidays and the first-visit welcome. Run once in Supabase, after step4.sql. Safe to run twice.

-- One time zone per company. It decides what counts as "today" for follow-ups and holidays.
alter table settings add column if not exists timezone text not null default 'Africa/Lagos';

-- Holidays that move each year (Ramadan, the two Sallah days), as {"ramadan": "2027-02-08", ...}. Set in Settings.
alter table settings add column if not exists moving jsonb not null default '{}';

-- When a person first saw their Overview. Empty means they get "Welcome" once.
alter table members add column if not exists welcomed_at timestamptz;

-- Owners already use Nudgr, so they are not welcomed again.
update members set welcomed_at = now() where welcomed_at is null and role = 'owner';

-- A person marks only their own first visit.
create or replace function mark_welcomed() returns void language sql security definer set search_path = public as
$$ update members set welcomed_at = now() where user_id = auth.uid() and welcomed_at is null $$;
grant execute on function mark_welcomed() to authenticated;
