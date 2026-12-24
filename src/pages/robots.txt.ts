import type { APIRoute } from 'astro';
import { asset } from '../lib/url';

export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(asset('/sitemap-index.xml'), site)}\n`);
