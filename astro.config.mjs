// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import subsetFonts from './integrations/subset-fonts.mjs';

// GitHub Pages 的網址由部署流程帶入（見 .github/workflows/deploy.yml），
// 本機開發時不需要設定。換成自訂網域時，只要把 SITE_URL 改成網域、BASE_PATH 留空。
const site = process.env.SITE_URL || 'http://localhost:4321';
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  integrations: [sitemap(), subsetFonts()],
  vite: { plugins: [tailwindcss()] },
});
