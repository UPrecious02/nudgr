import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { Perm } from '@/lib/constants';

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
};

export type Settings = {
  company_id: string;
  followup_days: number;
  skip_holidays: boolean;
  require_approval: boolean;
  web_search: boolean;
  holidays: string[];
};

/** The signed-in person, their company and what they are allowed to do. One lookup per request. */
export const getCtx = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const find = () => supabase.from('members').select('*').eq('user_id', user.id).maybeSingle();
  let { data: member } = await find();
  if (!member) {
    const meta = (user.user_metadata ?? {}) as { company?: string; name?: string };
    const { error } = await supabase.rpc('bootstrap_account', { p_company: meta.company ?? '', p_name: meta.name ?? '' });
    if (error) throw new Error(`Could not set up your account: ${error.message}`);
    ({ data: member } = await find());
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
    user,
    member: m,
    settings: (settings ?? { company_id: m.company_id, followup_days: 3, skip_holidays: true, require_approval: true, web_search: false, holidays: [] }) as Settings,
    company: (company ?? { id: m.company_id, name: 'My company' }) as { id: string; name: string },
    can,
  };
});
