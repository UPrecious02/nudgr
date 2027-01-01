-- Nudgr step two: email sending with approval. Run this once in Supabase, after schema.sql:
-- SQL Editor > New query > paste > Run.

alter table outbox add column if not exists to_email text;
alter table outbox add column if not exists error text;
alter table outbox add column if not exists claimed_at timestamptz;
alter table outbox drop constraint if exists outbox_status_check;
alter table outbox add constraint outbox_status_check check (status in ('pending', 'sending', 'sent', 'failed', 'rejected'));
create index if not exists outbox_status_idx on outbox (company_id, status);

-- The mailbox password, encrypted by the app before it gets here.
-- No read rule on purpose: nobody can fetch this table through the API. The app reads it with get_mail_secret().
create table if not exists mail_secrets (
  company_id uuid primary key references companies on delete cascade,
  cipher text not null,
  updated_at timestamptz not null default now()
);
alter table mail_secrets enable row level security;

create or replace function set_mail_secret(p_cipher text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_company() is null or not can('team') then raise exception 'Not allowed'; end if;
  insert into mail_secrets (company_id, cipher) values (my_company(), p_cipher)
  on conflict (company_id) do update set cipher = excluded.cipher, updated_at = now();
end $$;

create or replace function clear_mail_secret() returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_company() is null or not can('team') then raise exception 'Not allowed'; end if;
  delete from mail_secrets where company_id = my_company();
end $$;

-- Only people who may send without approval get the (still encrypted) password back.
create or replace function get_mail_secret() returns text
language sql stable security definer set search_path = public as $$
  select s.cipher from mail_secrets s
  where s.company_id = my_company()
    and (can('team') or (can('mail') and not coalesce((select require_approval from settings where company_id = my_company()), true)))
$$;

revoke execute on function set_mail_secret(text) from public, anon;
revoke execute on function clear_mail_secret() from public, anon;
revoke execute on function get_mail_secret() from public, anon;
grant execute on function set_mail_secret(text) to authenticated;
grant execute on function clear_mail_secret() to authenticated;
grant execute on function get_mail_secret() to authenticated;

-- Emails: the writer sees their own, people with settings access see all and approve.
drop policy if exists outbox_read on outbox;
drop policy if exists outbox_add on outbox;
drop policy if exists outbox_approve on outbox;
drop policy if exists outbox_cancel on outbox;

create policy outbox_read on outbox for select to authenticated
  using (company_id = my_company() and (can('team') or created_by = my_member_id()));

create policy outbox_add on outbox for insert to authenticated
  with check (company_id = my_company() and can('mail') and created_by = my_member_id() and status = 'pending'
              and exists (select 1 from leads l where l.id = lead_id));

create policy outbox_approve on outbox for update to authenticated
  using (company_id = my_company() and (
    can('team')
    or (created_by = my_member_id() and can('mail')
        and not coalesce((select require_approval from settings s where s.company_id = my_company()), true))))
  with check (company_id = my_company());

create policy outbox_cancel on outbox for delete to authenticated
  using (company_id = my_company() and status in ('pending', 'failed') and (can('team') or created_by = my_member_id()));
