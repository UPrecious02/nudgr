import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

// The fonts ship with the app: no request to Google, nothing blocks the first paint, and the files are cached for good.
const inter = localFont({ src: './fonts/inter-latin-wght-normal.woff2', weight: '100 900', display: 'swap', variable: '--font-inter' });
const manrope = localFont({ src: './fonts/manrope-latin-wght-normal.woff2', weight: '200 800', display: 'swap', variable: '--font-manrope' });

export const metadata: Metadata = {
  title: 'Nudgr',
  description: "Don't lose the lead.",
};
export const viewport: Viewport = { themeColor: '#101010', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${manrope.variable}`}>
      {/* Browser extensions add attributes to <body>; this stops React reporting them as a mismatch. */}
      <body suppressHydrationWarning>
        <div className="glow" aria-hidden="true">
          <i />
        </div>
        {children}
      </body>
    </html>
  );
}
