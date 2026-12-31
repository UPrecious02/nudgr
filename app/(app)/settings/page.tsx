import { redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { FollowUpSettings } from '@/components/TeamClient';

export default async function Settings() {
  const { settings, can } = await getCtx();
  if (!can('team')) redirect('/today');
  return (
    <div className="narrow stack g32">
      <h1>Settings</h1>
      <section className="stack g16">
        <h2>Follow-ups</h2>
        <FollowUpSettings days={settings.followup_days} skipHolidays={settings.skip_holidays} requireApproval={settings.require_approval} webSearch={settings.web_search} />
      </section>
      <section className="stack g8">
        <h2>Mailbox and templates</h2>
        <p className="empty">Connecting your mailbox, editing templates and sending with approval arrive in the next build step. Until then, the follow-up button on a lead opens your own mail app with the template filled in.</p>
      </section>
    </div>
  );
}
