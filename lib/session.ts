import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import type { Perm } from '@/lib/constants';
import { safeTz } from '@/lib/followup';

export type Member = {
  id: string;
  company_id: string;
  user_id: string | null;
  email: string;
  name: string | null;
  role: 'owner' | 'member';
  perms: Record<string, boolean>;
  joined_at: string | null;
  created_at: string;
  /** Missing until supabase/step5.sql has been run. */
  welcomed_at?: string | null;
  invite_state?: string | null;
  invite_error?: string | null;
};

export type Settings = {
  company_id: string;
  followup_days: number;
  skip_holidays: boolean;
  require_approval: boolean;
  web_search: boolean;
  holidays: string[];
  mail: unknown;
  dm: unknown;
  /** Both missing until supabase/step5.sql has been run. */
  timezone?: string | null;
  moving?: unknown;
  /** These three are missing until supabase/step6.sql has been run. */
  research_cap?: number | null;
  research_used?: number | null;
  research_month?: string | null;
};

/** The signed-in person, their company and what they are allowed to do. One lookup per request. */
export const getCtx = cache(async () => {
  const supabase = await createClient();
  // Checks the login token on this server where possible, which avoids a round trip to Supabase on every page.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect('/login');
  const userId = claims.sub;

  // The person, their company and its settings in a single request.
  type Joined = Member & { company?: { id: string; name: string; settings?: unknown } | null };
  const first = await supabase.from('members').select('*, company:companies(id, name, settings(*))').eq('user_id', userId).maybeSingle();
  let joined = first.data as Joined | null;
  let member: Member | null = joined;
  if (first.error) {
    // Fall back to the plain lookup if the combined one is refused.
    joined = null;
    member = (await supabase.from('members').select('*').eq('user_id', userId).maybeSingle()).data;
  }
  if (!member) {
    // No company visible: the account may be paused, or this may be the admin login (see supabase/step3.sql).
    const { data: state, error: stateError } = await supabase.rpc('account_state');
    if (state === 'paused') redirect('/paused');
    if (state === 'admin') redirect('/admin');
    const meta = (claims.user_metadata ?? {}) as { company?: string; name?: string };
    const { data: made, error } = await supabase.rpc('bootstrap_account', { p_company: meta.company ?? '', p_name: meta.name ?? '' });
    if (error) throw new Error(`Could not set up your account: ${error.message}`);
    // Next.js answers a repeated, identical read within one page load from its own copy, so asking "find()" again
    // would return the empty answer from before the account was set up. Each look here is a new, distinct request.
    let findError: string | undefined;
    for (let i = 0; i < 3 && !member; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 300));
      const res = await supabase
        .from('members')
        .select('*')
        .eq('user_id', userId)
        .limit(2 + i)
        .abortSignal(new AbortController().signal)
        .maybeSingle();
      member = res.data as Member | null;
      findError = res.error?.message;
    }
    if (!member) {
      // The admin login has no company. If the first check failed, ask again before treating this as an error.
      const { data: again } = await supabase.rpc('account_state');
      if (again === 'paused') redirect('/paused');
      if (again === 'admin') redirect('/admin');
      console.error('getCtx: no member after setup', { state, stateError: stateError?.message, made, again, findError });
    }
  }
  if (!member) throw new Error('Your account has no company yet. Sign out and back in.');

  let settings: unknown = joined?.company?.settings ?? null;
  let company: unknown = joined?.company ? { id: joined.company.id, name: joined.company.name } : null;
  if (Array.isArray(settings)) settings = settings[0] ?? null;
  if (!settings || !company) {
    // The combined lookup did not return them (or this is a brand-new account): ask for the two directly.
    const [s, c] = await Promise.all([
      supabase.from('settings').select('*').eq('company_id', member.company_id).single(),
      supabase.from('companies').select('id, name').eq('id', member.company_id).single(),
    ]);
    settings = s.data;
    company = c.data;
  }

  const m = { ...(member as Member & { company?: unknown }) } as Member & { company?: unknown };
  delete m.company; // only the person's own fields travel further
  const can = (p: Perm) => m.role === 'owner' || m.perms?.[p] === true;
  return {
    supabase,
    userId,
    /** The company's time zone: it decides what counts as "today" for everyone in the company. */
    tz: safeTz((settings as Settings | null)?.timezone),
    member: m,
    settings: (settings ?? { company_id: m.company_id, followup_days: 3, skip_holidays: true, require_approval: true, web_search: false, holidays: [], mail: null, dm: null }) as Settings,
    company: (company ?? { id: m.company_id, name: 'My company' }) as { id: string; name: string },
    can,
  };
});

/** Names for a list of member ids, for "Written by …" lines. */
export async function writerNames(supabase: SupabaseClient, ids: (string | null)[]): Promise<Map<string | null, string>> {
  const wanted = [...new Set(ids.filter((v): v is string => !!v))];
  const out = new Map<string | null, string>();
  if (wanted.length === 0) return out;
  const { data } = await supabase.from('members').select('id, name, email').in('id', wanted);
  for (const m of data ?? []) out.set(m.id, m.name || m.email);
  return out;
}
