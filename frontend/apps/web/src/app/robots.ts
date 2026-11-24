import type { MetadataRoute } from 'next';

const SITE = process.env.SITE_URL ?? 'https://nebriqo.com';
/** Public pages are open to search engines; learner pages are private. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: ['/', '/for-everyone', '/institutions', '/help', '/privacy', '/terms'], disallow: ['/home', '/learn', '/access', '/account', '/join-code', '/join/', '/v1/'] }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
