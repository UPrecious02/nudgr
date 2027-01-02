'use server';

import { createClient } from '@/lib/supabase/server';
import { REMEMBER_COOKIE, SEEN_COOKIE } from '@/lib/remember';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { getCtx } from '@/lib/session';
import { followUpDate, todayISO, shortDate, safeTz } from '@/lib/followup';
import { STAGES, SOURCES, detectPlatform, profileKey, PERMS } from '@/lib/constants';
import { headers, cookies } from 'next/headers';
import { readMail, sendMail, hasSystemMail, sendSystemMail } from '@/lib/mail';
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
  platform?: string;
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
  const { supabase, member, settings, can, tz } = await getCtx();
  if (!can('add')) return fail('You are not allowed to add prospects.');
  const key = profileKey(input.profile_url);
  if (!key) return fail('Paste the profile link first.');

  const duplicate = await checkDuplicate(input.profile_url);
  if (duplicate) return { ok: false, error: "You've already contacted this lead", duplicate };

  const dmText = clean(input.dm?.text, 1500);
  const next = followUpDate(todayISO(tz), settings.followup_days, settings.holidays, settings.skip_holidays);
  const row: Record<string, unknown> = {
    company_id: member.company_id,
    // The source the person picked wins; otherwise it is read from the link.
    platform: (SOURCES as readonly string[]).includes(input.platform ?? '') ? input.platform : detectPlatform(input.profile_url),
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
  const { supabase, member, settings, tz } = await getCtx();
  const next = followUpDate(todayISO(tz), settings.followup_days, settings.holidays, settings.skip_holidays);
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
  if (form.has('platform') && (SOURCES as readonly string[]).includes(String(form.get('platform')))) patch.platform = String(form.get('platform'));
  if (patch.name === null) delete patch.name;
  if (Object.keys(patch).length === 0) return { ok: true };
  const { error } = await supabase.from('leads').update(patch).eq('id', leadId);
  if (error) return fail(error.message);
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function logNote(leadId: string, form: FormData): Promise<Result<{ next: string | null }>> {
  const { supabase, member, settings, tz } = await getCtx();
  const text = clean(form.get('text'), 1000);
  const kind = form.get('kind') === 'reply' ? 'reply' : form.get('kind') === 'dm' ? 'dm' : 'note';
  if (!text) return fail('Write something first.');
  const title = kind === 'reply' ? 'They replied' : kind === 'dm' ? 'DM sent' : 'Note';
  const { error } = await supabase.from('events').insert({ company_id: member.company_id, lead_id: leadId, member_id: member.id, kind, title, detail: text });
  if (error) return fail(error.message);
  // Logging a DM counts as contacting them: the next contact date moves on, as "I contacted them today" does.
  let next: string | null = null;
  if (kind === 'dm') {
    const date = followUpDate(todayISO(tz), settings.followup_days, settings.holidays, settings.skip_holidays);
    const { data: moved } = await supabase.from('leads').update({ next_contact: date }).eq('id', leadId).not('stage', 'in', '("Client","Closed")').select('id');
    if (moved?.length) {
      next = shortDate(date);
      await supabase.from('leads').update({ dm_pending: false }).eq('id', leadId); // no such column before step4.sql: the error is ignored
    }
  }
  revalidatePath('/', 'layout');
  return { ok: true, next };
}

/** Notes a problem with a lead's business. Nudgr reads these when it writes an email or a DM. */
export async function addProblem(leadId: string, form: FormData): Promise<Result> {
  const { supabase, member } = await getCtx();
  const text = clean(form.get('text'), 400);
  if (!text) return fail('Write the problem first.');
  const { error } = await supabase.from('events').insert({ company_id: member.company_id, lead_id: leadId, member_id: member.id, kind: 'problem', title: 'Problem noted', detail: text });
  if (error) return fail(error.message);
  revalidatePath(`/leads/${leadId}`);
  return { ok: true };
}

/**
 * Sends the invite email after the answer has gone back, then records on the person whether it went out.
 * The Team screen reads that, so a failed email shows there with a way to send it again.
 */
async function sendInvite(ctx: Awaited<ReturnType<typeof getCtx>>, person: { id: string; email: string; name: string | null }): Promise<boolean> {
  const { supabase, member, company, settings } = ctx;
  // The invite goes out from Nudgr's own mailbox when it is set up, otherwise from the owner's connected mailbox.
  const mail = readMail(settings.mail);
  if (!hasSystemMail() && !mail) return false;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  const site = host ? `${host.startsWith('localhost') ? 'http' : 'https'}://${host}` : '';
  const me = member.name || member.email;
  const subject = `${me} invited you to ${company.name} on Nudgr`;
  const text = `Hi${person.name ? ` ${person.name}` : ''},\n\n${me} invited you to ${company.name} on Nudgr, where we keep track of our leads and follow-ups.\n\nCreate your account here, using this email address (${person.email}):\n${site}/login?new=1\n\nOnce you are in, you will see the team's leads straight away.`;
  // step8.sql adds these columns; before it has been run the updates fail quietly and nothing else changes.
  await supabase.from('members').update({ invite_state: 'sending', invite_error: null }).eq('id', person.id);
  after(async () => {
    let state = 'sent';
    let problem: string | null = null;
    try {
      const send = hasSystemMail()
        ? sendSystemMail({ to: person.email, subject, text: `${text}\n\nNudgr`, replyTo: member.email })
        : sendMail(supabase, mail!, { to: person.email, subject, text: withSignature(text, mail!.signature) });
      const slow = new Promise<never>((_, no) => setTimeout(() => no(new Error('The mail server took too long to answer.')), 25_000));
      await Promise.race([send, slow]);
    } catch (err) {
      state = 'failed';
      problem = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      console.error('[Nudgr] invite email failed', { to: person.email, message: problem });
    }
    await supabase.from('members').update({ invite_state: state, invite_error: problem }).eq('id', person.id);
  });
  return true;
}

export async function inviteMember(form: FormData): Promise<Result<{ emailed: boolean }>> {
  const ctx = await getCtx();
  const { supabase, member, can } = ctx;
  if (!can('team')) return fail('Only people with team access can invite.');
  const email = (clean(form.get('email'), 200) ?? '').toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Enter a full email address.');
  const name = clean(form.get('name'), 80);
  const { data: row, error } = await supabase.from('members').insert({ company_id: member.company_id, email, name, perms: { add: true } }).select('id').single();
  if (error) return fail(error.code === '23505' ? 'That person is already on the team.' : error.message);
  const emailed = await sendInvite(ctx, { id: row.id, email, name });
  revalidatePath('/team');
  return { ok: true, emailed };
}

/** Sends the invite email again to someone who has not joined yet. */
export async function resendInvite(memberId: string): Promise<Result> {
  const ctx = await getCtx();
  if (!ctx.can('team')) return fail('Only people with team access can invite.');
  const { data: row } = await ctx.supabase.from('members').select('id, email, name, user_id').eq('id', memberId).maybeSingle();
  if (!row) return fail('That person was not found.');
  if (row.user_id) return fail('They have already joined.');
  const emailed = await sendInvite(ctx, { id: row.id, email: row.email, name: row.name });
  revalidatePath('/team');
  return emailed ? { ok: true } : fail('No mailbox is connected, so Nudgr cannot email them. Share the sign-up link yourself.');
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

export async function saveSettings(patch: { followup_days?: number; skip_holidays?: boolean; require_approval?: boolean; web_search?: boolean; research_cap?: number; timezone?: string; moving?: { ramadan?: string; fitr?: string; adha?: string } }): Promise<Result> {
  const { supabase, member, can } = await getCtx();
  if (!can('team')) return fail('Only people with settings access can change this.');
  const out: Record<string, unknown> = {};
  if (typeof patch.followup_days === 'number') out.followup_days = Math.min(30, Math.max(1, Math.round(patch.followup_days)));
  for (const k of ['skip_holidays', 'require_approval', 'web_search'] as const) if (typeof patch[k] === 'boolean') out[k] = patch[k];
  if (typeof patch.research_cap === 'number' && Number.isFinite(patch.research_cap)) out.research_cap = Math.min(20000, Math.max(0, Math.round(patch.research_cap)));
  if (typeof patch.timezone === 'string') {
    if (safeTz(patch.timezone) !== patch.timezone) return fail('That time zone is not recognised.');
    out.timezone = patch.timezone;
  }
  if (patch.moving) {
    const moving: Record<string, string> = {};
    for (const k of ['ramadan', 'fitr', 'adha'] as const) {
      const v = patch.moving[k];
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) moving[k] = v;
    }
    out.moving = moving;
  }
  const { error } = await supabase.from('settings').update(out).eq('company_id', member.company_id);
  if (error) return fail(/research_/.test(error.message) ? 'Run supabase/step6.sql in Supabase first, then try again.' : /timezone|moving/.test(error.message) ? 'Run supabase/step5.sql in Supabase first, then try again.' : error.message);
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** Records that a teammate has seen their welcome, so the next visit greets them by time of day. */
export async function markWelcomed(): Promise<void> {
  const { supabase } = await getCtx();
  await supabase.rpc('mark_welcomed');
}

export async function signOut() {
  // Not through getCtx: signing out must still work when loading the account is the thing that failed.
  const supabase = await createClient();
  await supabase.auth.signOut();
  const jar = await cookies();
  jar.delete(REMEMBER_COOKIE);
  jar.delete(SEEN_COOKIE);
  redirect('/login');
}
