'use client';

import { CrashScreen } from '@/components/Fault';

// Shown in place of any page that crashes, including a crash in the signed-in layout.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <CrashScreen error={error} reset={reset} />;
}
