'use client';

import './globals.css';
import { CrashScreen } from '@/components/Fault';

// The last line of defence: a crash in the outermost layout, where app/error.tsx cannot help.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <CrashScreen error={error} reset={reset} />
      </body>
    </html>
  );
}
