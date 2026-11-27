import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource/sora/600.css';
import '@fontsource/sora/700.css';
import 'katex/dist/katex.min.css';
import './globals.css';
import { LightWatch } from '@/components/LightMode';
import { ServiceWorker } from '@/components/ServiceWorker';
import { LIGHT_SCRIPT } from '@/lib/light';

export const metadata: Metadata = {
  title: { default: 'NEBRIQO: Where Intelligence Takes Shape.', template: '%s · NEBRIQO' },
  description: 'Aptitude, learnt in the right order. Start with a free baseline test, get a roadmap built around what you already know, and practise until you are test-ready. Powered by CCC.',
  applicationName: 'NEBRIQO',
};
export const viewport: Viewport = { themeColor: '#10162F', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script marks <html> for light mode before anything is drawn, so React must accept the extra attribute.
    <html lang="en-IN" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: LIGHT_SCRIPT }} /></head>
      <body>
        <a href="#main" className="skip-link">Skip to main content</a>
        {children}
        <ServiceWorker />
        <LightWatch />
      </body>
    </html>
  );
}
