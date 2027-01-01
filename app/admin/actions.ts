'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

/** The signed-in admin's database client. The database checks the admin list again on every call. */
async function admin() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect('/login');
  const { data: ok } = await supabase.rpc('is_admin');
  if (ok !== true) redirect('/overview');
  return supabase;
}

export async function setPaused(companyId: string, paused: boolean): Promise<Result> {
  const supabase = await admin();
  const { error } = await supabase.rpc('admin_set_paused', { p_company: companyId, p_paused: paused });
  if (error) return fail(error.message);
  revalidatePath('/admin');
  return { ok: true };
}

export async function deleteAccount(companyId: string, typedName: string): Promise<Result<{ logins: number }>> {
  const supabase = await admin();
  if (!/^[0-9a-f-]{36}$/i.test(companyId)) return fail('Unknown account.');

  // Check the typed name on the server too, against the real record.
  const { data: rows, error: listError } = await supabase.rpc('admin_accounts');
  if (listError) return fail(listError.message);
  const account = (rows as { id: string; name: string }[] | null)?.find((r) => r.id === companyId);
  if (!account) return fail('That account no longer exists.');
  if (typedName.trim().toLowerCase() !== account.name.trim().toLowerCase()) return fail('The name does not match.');

  // Screenshots first: files can only be removed through the storage service.
  const bucket = supabase.storage.from('screenshots');
  for (let round = 0; round < 50; round++) {
    const { data: files, error } = await bucket.list(companyId, { limit: 1000 });
    if (error) return fail(`The screenshots could not be removed: ${error.message}`);
    if (!files || files.length === 0) break;
    const { error: removeError } = await bucket.remove(files.map((f) => `${companyId}/${f.name}`));
    if (removeError) return fail(`The screenshots could not be removed: ${removeError.message}`);
  }

  const { data: logins, error } = await supabase.rpc('admin_delete_company', { p_company: companyId });
  if (error) return fail(error.message);
  revalidatePath('/admin');
  return { ok: true, logins: Number(logins ?? 0) };
}

export async function adminSignOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
