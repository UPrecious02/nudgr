import { redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { AddProspect } from '@/components/AddProspect';

export default async function Add() {
  const { member, can } = await getCtx();
  if (!can('add')) redirect('/today');
  return (
    <>
      <header className="stack g4">
        <h1>Add prospect</h1>
        <p className="muted">A profile screenshot and the profile link. The rest is filled in for you.</p>
      </header>
      <AddProspect companyId={member.company_id} />
    </>
  );
}
