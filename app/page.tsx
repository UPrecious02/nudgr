import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { Landing } from '@/components/Landing';

export const metadata: Metadata = {
  title: 'Nudgr. Stop losing clients in your DMs',
  description: 'Every prospect, conversation and follow-up in one place, so you know who to contact and when. For freelancers and small agencies.',
  // The sharing image is app/opengraph-image.png; this makes its link a full address for WhatsApp, X, LinkedIn and the rest.
  metadataBase: new URL('https://nudgr-app.precioustriumph.com'),
  openGraph: {
    type: 'website',
    siteName: 'Nudgr',
    url: '/',
    title: 'Nudgr. Stop losing clients in your DMs',
    description: 'Every prospect, conversation and follow-up in one place, so you know who to contact and when.',
  },
  twitter: { card: 'summary_large_image' },
};

export default function Home() {
  // Drop a portrait named "precious" (.jpg, .jpeg, .png or .webp, any letter case) in public/ and it appears in the About section.
  const dir = path.join(process.cwd(), 'public');
  const file = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => /^precious\.(jpe?g|png|webp)$/i.test(f)) : undefined;
  return <Landing photo={file ? `/${file}` : null} />;
}
