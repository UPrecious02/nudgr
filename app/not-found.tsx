import type { Metadata } from 'next';
import { LostScreen } from '@/components/Fault';

export const metadata: Metadata = { title: 'Page not found · Nudgr' };

export default function NotFound() {
  return <LostScreen />;
}
