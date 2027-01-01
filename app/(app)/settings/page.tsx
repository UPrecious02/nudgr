import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { hasMailKey, readMail } from '@/lib/mail';
import { FollowUpSettings } from '@/components/TeamClient';
import { DmWriterForm, MailboxForm, TemplatesEditor, TikTokImport, type TemplateView } from '@/components/SettingsClient';
import { APPROACHES, readDm } from '@/lib/dm';
import { readMoving } from '@/lib/holidays';

export const maxDuration = 30;

const TABS = [
  ['mailbox', 'Mailbox'],
  ['followups', 'Follow-ups'],
  ['templates', 'Templates'],
  ['dm', 'DM writer'],
  ['import', 'Import'],
] as const;

export default async function Settings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { supabase, settings, member, can, tz } = await getCtx();
  if (!can('team')) redirect('/today');
  const { tab: wanted } = await searchParams;
  const tab = TABS.some(([id]) => id === wanted) ? wanted : 'mailbox';
  const mail = readMail(settings.mail);

  let templates: TemplateView[] = [];
  if (tab === 'templates') {
    const { data } = await supabase.from('templates').select('id, name, subject, body').order('created_at', { ascending: true });
    templates = (data ?? []) as TemplateView[];
  }

  return (
    <div className="narrow stack g24">
      <h1>Settings</h1>
      <nav className="tabs" aria-label="Settings sections">
        {TABS.map(([id, label]) => (
          <Link key={id} href={`/settings?tab=${id}`} className="tab" aria-current={tab === id ? 'page' : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === 'mailbox' && <MailboxForm mail={mail} keyReady={hasMailKey()} defaultName={member.name ?? ''} />}
      {tab === 'followups' && <FollowUpSettings days={settings.followup_days} skipHolidays={settings.skip_holidays} requireApproval={settings.require_approval} webSearch={settings.web_search} timezone={tz} moving={readMoving(settings.moving)} research={{ used: settings.research_month === new Date().toISOString().slice(0, 7) ? (settings.research_used ?? 0) : 0, cap: settings.research_cap ?? 1500 }} />}
      {tab === 'templates' && <TemplatesEditor templates={templates} />}
      {tab === 'dm' && <DmWriterForm dm={readDm(settings.dm, member.name ?? '')} approaches={APPROACHES.map((a) => ({ name: a.name, when: a.when }))} />}
      {tab === 'import' && <TikTokImport />}
    </div>
  );
}
