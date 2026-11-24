import type { MetadataRoute } from 'next';

/** Lets learners add NEBRIQO to their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NEBRIQO',
    short_name: 'NEBRIQO',
    description: 'Aptitude, learnt in the right order. Powered by CCC.',
    start_url: '/home',
    display: 'standalone',
    background_color: '#F8FAFF',
    theme_color: '#10162F',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
