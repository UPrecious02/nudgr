-- Nudgr step six: web research for business insights, with a monthly cap. Run once in Supabase, after step5.sql. Safe to run twice.

-- How many web searches the company may use in a calendar month, how many it has used, and which month that count is for.
alter table settings add column if not exists research_cap integer not null default 1500;
alter table settings add column if not exists research_used integer not null default 0;
alter table settings add column if not exists research_month text;

-- Anyone who may add leads can run research, so the count is kept by a function rather than by the settings edit policy.
create or replace function add_research(n integer) returns void language sql security definer set search_path = public as
$$ update settings
   set research_used = case when research_month = to_char(now(), 'YYYY-MM') then research_used + greatest(n, 0) else greatest(n, 0) end,
       research_month = to_char(now(), 'YYYY-MM')
   where company_id = my_company() $$;
grant execute on function add_research(integer) to authenticated;
