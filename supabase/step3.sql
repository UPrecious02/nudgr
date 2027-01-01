-- Nudgr step three: the admin page (pause and delete accounts). Run once in Supabase, after step2.sql:
-- SQL Editor > New query > paste > Run. Safe to run twice.
--
-- Then make yourself the admin by running this one line with your own address (lower case):
--   insert into admins (email) values ('you@example.com') on conflict do nothing;

alter table companies add column if not exists paused_at timestamptz;

-- Who may open /admin. No read rule on purpose: this list cannot be fetched through the API.
create table if not exists admins (email text primary key check (email = lower(email)));
alter table admins enable row level security;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from admins a where a.email = lower(auth.jwt() ->> 'email')) $$;

-- A paused company's people lose every table and file at once: all security rules go through this function.
create or replace function my_company() returns uuid
language sql stable security definer set search_path = public as $$
  select m.company_id from members m join companies c on c.id = m.company_id
  where m.user_id = auth.uid() and c.paused_at is null limit 1
$$;

-- Where the app should send someone who has just signed in.
create or replace function account_state() returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from members m join companies c on c.id = m.company_id where m.user_id = auth.uid() and c.paused_at is not null) then 'paused'
    when exists (select 1 from members m where m.user_id = auth.uid()) then 'active'
    when is_admin() then 'admin'
    else 'none'
  end
$$;

-- Same as before, except the admin login does not get a company of its own.
create or replace function bootstrap_account(p_company text, p_name text) returns uuid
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

  if is_admin() then return null; end if;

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

-- Every company with its totals, for the admin page.
create or replace function admin_accounts()
returns table (id uuid, name text, created_at timestamptz, paused_at timestamptz, owner_email text,
               people bigint, logins bigint, leads bigint, emails bigint, bytes bigint, last_active timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  return query
  select c.id, c.name, c.created_at, c.paused_at,
    (select m.email from members m where m.company_id = c.id and m.role = 'owner' order by m.created_at limit 1),
    (select count(*) from members m where m.company_id = c.id),
    (select count(*) from members m where m.company_id = c.id and m.user_id is not null),
    (select count(*) from leads l where l.company_id = c.id),
    (select count(*) from outbox ob where ob.company_id = c.id and ob.status = 'sent'),
    coalesce((select sum((so.metadata ->> 'size')::bigint) from storage.objects so
              where so.bucket_id = 'screenshots' and (storage.foldername(so.name))[1] = c.id::text), 0)::bigint,
    (select max(u.last_sign_in_at) from members m join auth.users u on u.id = m.user_id where m.company_id = c.id)
  from companies c
  order by c.created_at;
end $$;

create or replace function admin_set_paused(p_company uuid, p_paused boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  update companies set paused_at = case when p_paused then coalesce(paused_at, now()) else null end where id = p_company;
  if not found then raise exception 'Account not found'; end if;
end $$;

-- Deletes the company, everything it owns, and the logins of its people. Screenshots are removed by the app first.
create or replace function admin_delete_company(p_company uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_users uuid[];
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  select array_agg(m.user_id) into v_users from members m where m.company_id = p_company and m.user_id is not null;
  delete from companies where id = p_company;
  if not found then raise exception 'Account not found'; end if;
  delete from auth.users u where u.id = any (coalesce(v_users, '{}'::uuid[]))
    and not exists (select 1 from admins a where a.email = lower(u.email));
  return coalesce(array_length(v_users, 1), 0);
end $$;

revoke execute on function is_admin() from public, anon;
revoke execute on function account_state() from public, anon;
revoke execute on function admin_accounts() from public, anon;
revoke execute on function admin_set_paused(uuid, boolean) from public, anon;
revoke execute on function admin_delete_company(uuid) from public, anon;
grant execute on function is_admin() to authenticated;
grant execute on function account_state() to authenticated;
grant execute on function admin_accounts() to authenticated;
grant execute on function admin_set_paused(uuid, boolean) to authenticated;
grant execute on function admin_delete_company(uuid) to authenticated;

-- The admin may list and remove any company's screenshots (needed to clear them on delete).
drop policy if exists screenshots_admin_read on storage.objects;
drop policy if exists screenshots_admin_delete on storage.objects;
create policy screenshots_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'screenshots' and is_admin());
create policy screenshots_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'screenshots' and is_admin());
