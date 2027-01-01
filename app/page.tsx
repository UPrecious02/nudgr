import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { Landing } from '@/components/Landing';

export const metadata: Metadata = {
  title: 'Nudgr. Stop losing clients in your DMs',
  description: 'Every prospect, conversation and follow-up in one place, so you know who to contact and when. For freelancers and small agencies.',
};

export default function Home() {
  // Drop a portrait at public/precious.jpg and it appears in the About section.
  const photo = fs.existsSync(path.join(process.cwd(), 'public', 'precious.jpg'));
  return <Landing photo={photo} />;
}
