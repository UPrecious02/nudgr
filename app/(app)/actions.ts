'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { followUpDate, todayISO, shortDate } from '@/lib/followup';
import { STAGES, detectPlatform, profileKey, PERMS } from '@/lib/constants';
import { headers } from 'next/headers';
import { readMail, sendMail } from '@/lib/mail';
import { withSignature } from '@/lib/template';
import { approachName } from '@/lib/dm';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const clean = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || null;

export type Duplicate = { id: string; name: string; stage: string; added_by_name: string | null; created_at: string };

export async function checkDuplicate(url: string): Promise<Duplicate | null> {
  const { supabase } = await getCtx();
  const key = profileKey(url);
  if (!key) return null;
  const { data } = await supabase.rpc('find_duplicate', { p_key: key });
  return (data as Duplicate[] | null)?.[0] ?? null;
}

export type NewLead = {
  profile_url: string;
  name?: string;
  handle?: string;
  bio?: string;
  followers?: string;
  website?: string;
  niche?: string;
  email?: string;
  screenshot_path?: string | null;
  insights?: { does?: string; problems?: string; angle?: string } | null;
  dm?: { text: string; approach?: string | null; edited?: boolean } | null;
};

function tidyInsights(raw: NewLead['insights']) {
  if (!raw) return null;
  const out = { does: clean(raw.does, 500) ?? '', problems: clean(raw.problems, 500) ?? '', angle: clean(raw.angle, 500) ?? '' };
  return out.does || out.problems || out.angle ? out : null;
}

export async function addLead(input: NewLead): Promise<Result<{ id: string; next: string }> | { ok: false; error: string; duplicate: Duplicate }> {
  const { supabase, member, settings, can } = await getCtx();
  if (!can('add')) return fail('You are not allowed to add prospects.');
  const key = profileKey(input.profile_url);
  if (!key) return fail('Paste the profile link first.');

  const duplicate = await checkDuplicate(input.profile_url);
  if (duplicate) return { ok: false, error: "You've already contacted this lead", duplicate };

  const dmText = clean(input.dm?.text, 1500);
  const next = followUpDate(todayISO(), settings.followup_days, settings.holidays, settings.skip_holidays);
  const row: Record<string, unknown> = {
    company_id: member.company_id,
    platform: detectPlatform(input.profile_url),
    profile_url: input.profile_url.trim(),
    profile_key: key,
    name: clean(input.name, 120) ?? clean(input.handle, 120) ?? 'Unnamed prospect',
    handle: clean(input.handle, 80),
    bio: clean(input.bio, 600),
    followers: clean(input.followers, 20),
    website: clean(input.website, 200),
    niche: clean(input.niche, 80),
    email: clean(input.email, 200),
    screenshot_path: input.screenshot_path ?? null,
    insights: tidyInsights(input.insights),
    next_contact: next,
    added_by: member.id,
  };
  const withDm = dmText ? { ...row, dm_text: dmText, dm_approach: approachName(input.dm?.approach) ? input.dm?.approach : null, dm_edited: input.dm?.edited === true } : row;
  let { data, error } = await supabase.from('leads').insert(withDm).select('id').single();
  // Before supabase/step4.sql has been run the DM columns do not exist: save the lead anyway. The DM is still kept in the timeline.
  if (error && dmText && /dm_(text|approach|edited)/.test(error.message)) ({ data, error } = await supabase.from('leads').insert(row).select('id').single());
  if (error || !data) return fail(error?.code === '23505' ? "You've already contacted this lead" : (error?.message ?? 'The prospect could not be saved.'));

  await supabase.from('events').insert({
    company_id: member.company_id,
    lead_id: data.id,
    member_id: member.id,
    kind: 'added',
    title: 'Lead added, DM sent',
    detail: dmText ? `By ${member.name || member.email}. ${approachName(input.dm?.approach) ?? 'Own'} DM${input.dm?.edited ? ', edited' : ''}:\n${dmText}` : `By ${member.name || member.email}`,
  });
  revalidatePath('/', 'layout');
  return { ok: true, id: data.id, next: shortDate(next) };
}

export async function setStage(leadId: string, stage: string): Promise<Result> {
  const { supabase, member } = await getCtx();
  if (!(STAGES as readonly string[]).includes(stage)) return fail('Unknown stage.');
  const done = stage === 'Client' || stage === 'Closed';
  const patch: Record<string, unknown> = { stage };
  if (done) patch.next_contact = null;
  const { error } = await supabase.from('leads').update(patch).eq('id', leadId);
  if (error) return fail(error.message);
  await supabase.from('events').insert({ company_id: member.company_id, lead_id: leadId, member_id: member.id, kind: 'stage', title: `Stage moved to ${stage}` });
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** "Done" on the Today list: logs the contact and schedules the next one. */
export async function markDone(leadId: string): Promise<Result<{ next: string }>> {
  const { supabase, member, settings } = await getCtx();
  const next = followUpDate(todayISO(), settings.followup_days, settings.holidays, settings.skip_holidays);
  const { error } = await supabase.from('leads').update({ next_contact: next }).eq('id', leadId);
  if (error) return fail(error.message);
  await supabase.from('events').insert({ company_id: member.company_id, lead_id: leadId, member_id: member.id, kind: 'dm', title: 'Followed up', detail: `By ${member.name || member.email}. Next contact ${shortDate(next)}.` });
  revalidatePath('/', 'layout');
  return { ok: true, next: shortDate(next) };
}

const EDITABLE = ['name', 'handle', 'niche', 'email', 'phone', 'website', 'notes', 'demo_url', 'demo_status', 'next_contact'] as const;

export async function saveLead(leadId: string, form: FormData): Promise<Result> {
  const { supabase, can } = await getCtx();
  const patch: Record<string, unknown> = {};
  for (const key of EDITABLE) {
    if (!form.has(key)) continue;
    if ((key === 'demo_url' || key === 'demo_status') && !can('demo')) continue;
    patch[key] = clean(form.get(key), key === 'notes' ? 4000 : 300);
  }
  if (form.has('demo_hours') && can('demo')) {
    const n = Number(form.get('demo_hours'));
    patch.demo_hours = Number.isFinite(n) && n >= 0 && form.get('demo_hours') !== '' ? n : null;
  }
  if (patch.name === null) delete patch.name;
  if (Object.keys(patch).length === 0) return { ok: true };
  const { error } = await supabase.from('leads').update(patch).eq('id', leadId);
  if (error) return fail(error.message);
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function logNote(leadId: string, form: FormData): Promise<Result<{ next: string | null }>> {
  const { supabase, member, settings } = await getCtx();
  const text = clean(form.get('text'), 1000);
  const kind = form.get('kind') === 'reply' ? 'reply' : form.get('kind') === 'dm' ? 'dm' : 'note';
  if (!text) return fail('Write something first.');
  const title = kind === 'reply' ? 'They replied' : kind === 'dm' ? 'DM sent' : 'Note';
  const { error } = await supabase.from('events').insert({ company_id: member.company_id, lead_id: leadId, member_id: member.id, kind, title, detail: text });
  if (error) return fail(error.message);
  // Logging a DM counts as contacting them: the next contact date moves on, as "I contacted them today" does.
  let next: string | null = null;
  if (kind === 'dm') {
    const date = followUpDate(todayISO(), settings.followup_days, settings.holidays, settings.skip_holidays);
    const { data: moved } = await supabase.from('leads').update({ next_contact: date }).eq('id', leadId).not('stage', 'in', '("Client","Closed")').select('id');
    if (moved?.length) {
      next = shortDate(date);
      await supabase.from('leads').update({ dm_pending: false }).eq('id', leadId); // no such column before step4.sql: the error is ignored
    }
  }
  revalidatePath('/', 'layout');
  return { ok: true, next };
}

export async function inviteMember(form: FormData): Promise<Result<{ emailed: boolean }>> {
  const { supabase, member, company, settings, can } = await getCtx();
  if (!can('team')) return fail('Only people with team access can invite.');
  const email = (clean(form.get('email'), 200) ?? '').toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Enter a full email address.');
  const name = clean(form.get('name'), 80);
  const { error } = await supabase.from('members').insert({ company_id: member.company_id, email, name, perms: { add: true } });
  if (error) return fail(error.code === '23505' ? 'That person is already on the team.' : error.message);
  revalidatePath('/team');

  // The invite goes out from the connected mailbox. Without one, the owner passes the address on themselves.
  const mail = readMail(settings.mail);
  let emailed = false;
  if (mail) {
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
    const site = host ? `${host.startsWith('localhost') ? 'http' : 'https'}://${host}` : '';
    const me = member.name || member.email;
    const text = `Hi${name ? ` ${name}` : ''},\n\n${me} invited you to ${company.name} on Nudgr, where we keep track of our leads and follow-ups.\n\nCreate your account here, using this email address (${email}):\n${site}/login?new=1\n\nYou will land in ${company.name} straight away.`;
    try {
      await sendMail(supabase, mail, { to: email, subject: `${me} invited you to ${company.name} on Nudgr`, text: withSignature(text, mail.signature) });
      emailed = true;
    } catch {
      emailed = false;
    }
  }
  return { ok: true, emailed };
}

export async function setPerm(memberId: string, perm: string, value: boolean): Promise<Result> {
  const { supabase, can } = await getCtx();
  if (!can('team')) return fail('Only people with team access can change this.');
  if (!PERMS.some((p) => p.id === perm)) return fail('Unknown permission.');
  const { data: row } = await supabase.from('members').select('perms, role').eq('id', memberId).single();
  if (!row || row.role === 'owner') return fail('The owner always has full access.');
  const { error } = await supabase.from('members').update({ perms: { ...(row.perms ?? {}), [perm]: value } }).eq('id', memberId);
  if (error) return fail(error.message);
  revalidatePath('/team');
  return { ok: true };
}

export async function removeMember(memberId: string): Promise<Result> {
  const { supabase, can } = await getCtx();
  if (!can('team')) return fail('Only people with team access can remove someone.');
  const { error } = await supabase.from('members').delete().eq('id', memberId);
  if (error) return fail(error.message);
  revalidatePath('/team');
  return { ok: true };
}

export async function saveSettings(patch: { followup_days?: number; skip_holidays?: boolean; require_approval?: boolean; web_search?: boolean }): Promise<Result> {
  const { supabase, member, can } = await getCtx();
  if (!can('team')) return fail('Only people with settings access can change this.');
  const out: Record<string, unknown> = {};
  if (typeof patch.followup_days === 'number') out.followup_days = Math.min(30, Math.max(1, Math.round(patch.followup_days)));
  for (const k of ['skip_holidays', 'require_approval', 'web_search'] as const) if (typeof patch[k] === 'boolean') out[k] = patch[k];
  const { error } = await supabase.from('settings').update(out).eq('company_id', member.company_id);
  if (error) return fail(error.message);
  revalidatePath('/settings');
  return { ok: true };
}

export async function signOut() {
  const { supabase } = await getCtx();
  await supabase.auth.signOut();
  redirect('/login');
}
