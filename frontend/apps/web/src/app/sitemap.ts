import type { MetadataRoute } from 'next';

const SITE = process.env.SITE_URL ?? 'https://nebriqo.com';
export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/for-everyone', '/institutions', '/join', '/help', '/privacy', '/terms'].map((p) => ({ url: `${SITE}${p}`, changeFrequency: 'monthly', priority: p === '' ? 1 : 0.6 }));
}
