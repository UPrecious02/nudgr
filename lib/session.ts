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

  const find = () => supabase.from('members').select('*').eq('user_id', userId).maybeSingle();
  let { data: member } = await find();
  if (!member) {
    // No company visible: the account may be paused, or this may be the admin login (see supabase/step3.sql).
    const { data: state, error: stateError } = await supabase.rpc('account_state');
    if (state === 'paused') redirect('/paused');
    if (state === 'admin') redirect('/admin');
    const meta = (claims.user_metadata ?? {}) as { company?: string; name?: string };
    const { data: made, error } = await supabase.rpc('bootstrap_account', { p_company: meta.company ?? '', p_name: meta.name ?? '' });
    if (error) throw new Error(`Could not set up your account: ${error.message}`);
    // Straight after the confirmation link the new record can take a moment to show up, so look a few times before giving up.
    let findError: string | undefined;
    for (let i = 0; i < 4 && !member; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 350));
      const res = await find();
      member = res.data;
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

  const [{ data: settings }, { data: company }] = await Promise.all([
    supabase.from('settings').select('*').eq('company_id', member.company_id).single(),
    supabase.from('companies').select('id, name').eq('id', member.company_id).single(),
  ]);

  const m = member as Member;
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
