import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { cleanHead, cmsHeadPlugin, hostOf, readCms, resolveHead } from './scripts/cms-head.mjs';
import { siteHost } from './src/cms/site-content.js';

/* Nội dung CMS (scripts/fetch-cms.mjs ghi trước khi build): mã GTM, endpoint lead, thẻ head.
   Giá trị trong CMS được ưu tiên hơn biến môi trường Vercel. */
const cms = readCms(fileURLToPath(new URL('./src/generated/cms-content.json', import.meta.url)));
/* Thẻ head theo domain đang build (VITE_SITE_URL từ sites/<domain>/site.env hoặc .env.production):
   GTM và mã Search Console có trình chèn riêng (src/lib/analytics.js, src/seo/head.js) → CMS ghi đè biến môi trường. */
const siteUrl = process.env.VITE_SITE_URL || loadEnv('production', fileURLToPath(new URL('.', import.meta.url)), 'VITE_').VITE_SITE_URL || '';
const cmsHead = cleanHead(resolveHead(cms.head, hostOf(siteUrl)));
if (cmsHead.gtmId) process.env.VITE_GTM_ID = cmsHead.gtmId;
if (cmsHead.googleVerification) process.env.VITE_GSC_VERIFICATION = cmsHead.googleVerification;
if (/^https:\/\/\S+$/.test(cms.lead?.endpoint || '')) process.env.VITE_LEAD_ENDPOINT = cms.lead.endpoint;
/* tracker analytics → Edge Function collect của Supabase CMS */
const cmsUrl = (process.env.CMS_SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
if (cmsUrl && !process.env.VITE_CMS_COLLECT_URL) process.env.VITE_CMS_COLLECT_URL = `${cmsUrl}/functions/v1/collect`;

/* Nội dung riêng của domain đang build (versioned trong git): sites/<domain>/content.json — cùng shape với lớp CMS
   sites[host] ({ texts, seo, lists… }). Chỉ file của domain này vào bundle (client + SSR) qua module ảo
   "virtual:site-content"; gộp ở src/cms/content.js. Domain không có file → {}. */
const SITE_CONTENT_ID = 'virtual:site-content';
function siteContentPlugin(host) {
  const file = host ? fileURLToPath(new URL(`./sites/${host}/content.json`, import.meta.url)) : '';
  return {
    name: 'site-content',
    resolveId: (id) => (id === SITE_CONTENT_ID ? '\0' + SITE_CONTENT_ID : null),
    load(id) {
      if (id !== '\0' + SITE_CONTENT_ID) return null;
      if (!file || !existsSync(file)) return 'export default {};';
      this.addWatchFile(file);
      return `export default ${JSON.stringify(JSON.parse(readFileSync(file, 'utf8')))};`;
    },
  };
}

export default defineConfig(({ mode }) => {
  const rootDir = fileURLToPath(new URL('.', import.meta.url));
  const env = { ...loadEnv(mode, rootDir, ''), ...process.env };
  // Biến server-only (KHÔNG có tiền tố VITE_) để chỉ Vite dev proxy ở Node đọc, không bundle ra trình duyệt
  const reverIntakeUrl =
    env.REVER_INTAKE_URL ||
    'https://my.rever.vn/api/lead-distribution/public/lead/intake';
  const reverIntakeKey = (env.REVER_INTAKE_KEY || '').trim();
  let reverOrigin = 'https://my.rever.vn';
  let reverPath = '/api/lead-distribution/public/lead/intake';
  try {
    const parsed = new URL(reverIntakeUrl);
    reverOrigin = parsed.origin;
    reverPath = parsed.pathname + parsed.search;
  } catch {
    // fallback mặc định
  }

  return {
    /* GTM đã có trình tải riêng (src/lib/analytics.js) nên không chèn snippet GTM */
    plugins: [react(), tailwindcss(), siteContentPlugin(siteHost(siteUrl)), cmsHeadPlugin(cms, { gtm: false, nonce: '__CSP_NONCE__', host: hostOf(siteUrl), fallback: {}, omit: ['gtmId', 'googleVerification'] })],
    /* ngày build — dùng cho dateModified / article:modified_time / sitemap lastmod */
    define: { __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
    server: {
      proxy: {
        '/__rever_intake': {
          target: reverOrigin,
          changeOrigin: true,
          rewrite: () => reverPath,
          headers: {
            Origin: siteUrl || env.CMS_SITE_URL || 'https://canho-nortonpark.vn',
            ...(reverIntakeKey ? { 'X-Intake-Key': reverIntakeKey } : {}),
          },
        },
      },
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
  };
});
