import { redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { AddProspect } from '@/components/AddProspect';

// Research runs from this screen after a prospect is saved.
export const maxDuration = 60;

export default async function Add() {
  const { member, settings, can } = await getCtx();
  if (!can('add')) redirect('/today');
  return (
    <>
      <header className="stack g4">
        <h1>Add prospect</h1>
        <p className="muted">A profile screenshot and the profile link. The rest is filled in for you.</p>
      </header>
      <AddProspect companyId={member.company_id} web={!!settings.web_search} />
    </>
  );
}
