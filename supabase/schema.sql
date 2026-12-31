-- Nudgr database. Run this once in Supabase: SQL Editor > New query > paste > Run.

create extension if not exists pgcrypto;

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- A row here is a person in a company. user_id stays empty until an invited person signs up.
create table members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  user_id uuid references auth.users on delete set null,
  email text not null,
  name text,
  role text not null default 'member' check (role in ('owner', 'member')),
  perms jsonb not null default '{"add": true}',
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  unique (company_id, email)
);
create unique index members_user_idx on members (user_id) where user_id is not null;

create table settings (
  company_id uuid primary key references companies on delete cascade,
  followup_days int not null default 3 check (followup_days between 1 and 30),
  skip_holidays boolean not null default true,
  require_approval boolean not null default true,
  web_search boolean not null default false,
  holidays jsonb not null default '["01-01", "12-25", "12-26"]',
  mail jsonb
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  platform text not null default 'Other',
  profile_url text not null,
  profile_key text not null,
  name text not null default '',
  handle text,
  bio text,
  followers text,
  website text,
  email text,
  phone text,
  niche text,
  stage text not null default 'Cold'
    check (stage in ('Cold', 'Replied', 'Demo requested', 'Demo sent', 'Liked demo', 'Client', 'Closed')),
  next_contact date,
  screenshot_path text,
  insights jsonb,
  notes text,
  demo_url text,
  demo_status text,
  demo_hours numeric,
  added_by uuid references members on delete set null,
  dm_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (company_id, profile_key)
);
create index leads_due_idx on leads (company_id, next_contact);
create index leads_stage_idx on leads (company_id, stage);

create table events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  lead_id uuid not null references leads on delete cascade,
  member_id uuid references members on delete set null,
  kind text not null,
  title text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index events_lead_idx on events (lead_id, created_at desc);

-- Used by the email step (build step two). Created now so the database is set up once.
create table templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  name text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table outbox (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  lead_id uuid not null references leads on delete cascade,
  template_id uuid references templates on delete set null,
  subject text not null,
  body text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  created_by uuid references members on delete set null,
  approved_by uuid references members on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

-- Helpers. They run with the table owner's rights so the security rules below can use them.
create function my_company() returns uuid language sql stable security definer set search_path = public as
$$ select company_id from members where user_id = auth.uid() limit 1 $$;

create function my_member_id() returns uuid language sql stable security definer set search_path = public as
$$ select id from members where user_id = auth.uid() limit 1 $$;

create function can(p text) returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'owner' or coalesce((perms ->> p)::boolean, false) from members where user_id = auth.uid() limit 1), false) $$;

-- Called after sign-in. Joins an invite sent to this email, or creates a new company.
create function bootstrap_account(p_company text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(auth.jwt() ->> 'email');
  v_member members;
  v_company uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into v_member from members where user_id = auth.uid();
  if found then return v_member.company_id; end if;

  select * into v_member from members where lower(email) = v_email and user_id is null order by created_at limit 1;
  if found then
    update members set user_id = auth.uid(), joined_at = now(), name = coalesce(nullif(p_name, ''), name) where id = v_member.id;
    return v_member.company_id;
  end if;

  insert into companies (name) values (coalesce(nullif(p_company, ''), 'My company')) returning id into v_company;
  insert into members (company_id, user_id, email, name, role, perms, joined_at)
    values (v_company, auth.uid(), v_email, nullif(p_name, ''), 'owner',
            '{"add": true, "all": true, "page": true, "mail": true, "demo": true, "team": true}', now());
  insert into settings (company_id) values (v_company);
  insert into templates (company_id, name, subject, body) values
    (v_company, 'Also sent you a DM', 'I sent you a message on {{platform}}',
     E'Hi {{first_name}},\n\nI sent you a DM on {{platform}} a few days ago about {{business_name}}. Sending it here too in case it got buried.\n\nI put together an idea for your website and would like to show you. It costs nothing to look.\n\nWould you be open to seeing it?'),
    (v_company, 'Demo check-in', 'The demo I sent on {{platform}}',
     E'Hi {{first_name}},\n\nI sent the demo for {{business_name}} on {{platform}}. Putting it here too in case the DM got buried.\n\nIs it close to what you had in mind?');
  return v_company;
end $$;

-- Duplicate check. Sees every lead in the company, even ones the caller cannot open.
create function find_duplicate(p_key text)
returns table (id uuid, name text, stage text, added_by_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.name, l.stage, coalesce(m.name, m.email), l.created_at
  from leads l left join members m on m.id = l.added_by
  where l.company_id = my_company() and l.profile_key = p_key
$$;

-- Security rules: people only see their own company, and limited members only see leads they added.
alter table companies enable row level security;
alter table members enable row level security;
alter table settings enable row level security;
alter table leads enable row level security;
alter table events enable row level security;
alter table templates enable row level security;
alter table outbox enable row level security;

create policy companies_read on companies for select to authenticated using (id = my_company());
create policy companies_edit on companies for update to authenticated using (id = my_company() and can('team'));

create policy members_read on members for select to authenticated using (company_id = my_company());
create policy members_add on members for insert to authenticated with check (company_id = my_company() and can('team') and role = 'member' and user_id is null);
create policy members_edit on members for update to authenticated using (company_id = my_company() and can('team') and role = 'member') with check (company_id = my_company() and role = 'member');
create policy members_remove on members for delete to authenticated using (company_id = my_company() and can('team') and role = 'member');

create policy settings_read on settings for select to authenticated using (company_id = my_company());
create policy settings_edit on settings for update to authenticated using (company_id = my_company() and can('team'));

create policy leads_read on leads for select to authenticated using (company_id = my_company() and (can('all') or added_by = my_member_id()));
create policy leads_add on leads for insert to authenticated with check (company_id = my_company() and can('add') and added_by = my_member_id());
create policy leads_edit on leads for update to authenticated using (company_id = my_company() and (can('all') or added_by = my_member_id())) with check (company_id = my_company());
create policy leads_remove on leads for delete to authenticated using (company_id = my_company() and can('team'));

create policy events_read on events for select to authenticated using (company_id = my_company() and exists (select 1 from leads l where l.id = lead_id));
create policy events_add on events for insert to authenticated with check (company_id = my_company() and member_id = my_member_id() and exists (select 1 from leads l where l.id = lead_id));

create policy templates_read on templates for select to authenticated using (company_id = my_company());
create policy templates_write on templates for all to authenticated using (company_id = my_company() and can('team')) with check (company_id = my_company());

create policy outbox_read on outbox for select to authenticated using (company_id = my_company());
create policy outbox_add on outbox for insert to authenticated with check (company_id = my_company() and can('mail') and created_by = my_member_id());
create policy outbox_approve on outbox for update to authenticated using (company_id = my_company() and can('team')) with check (company_id = my_company());

-- Private storage for profile screenshots. Files live under <company id>/<file>.
insert into storage.buckets (id, name, public) values ('screenshots', 'screenshots', false) on conflict (id) do nothing;
create policy screenshots_read on storage.objects for select to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = my_company()::text);
create policy screenshots_add on storage.objects for insert to authenticated
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = my_company()::text);
