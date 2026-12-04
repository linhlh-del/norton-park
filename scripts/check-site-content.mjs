/**
 * Kiểm tra sites/<domain>/content.json trước khi build (giữ UI: độ dài chuỗi gần bản gốc, khoá phải tồn tại):
 *   node scripts/check-site-content.mjs            → mọi domain có content.json
 *   node scripts/check-site-content.mjs <domain>   → một domain
 * - texts["<khoá ui>"]        so với src/i18n/ui.js (vi); texts["details.<đường dẫn>"] so với src/data/details.js (vi)
 * - seo["<route>"].title/description/h1 so với src/seo/site-meta.js (pageDefaults)
 * Độ lệch cho phép: ±15% (tiêu đề h1/h2/title/slogan: ±20%); chuỗi ≤ 15 ký tự: ±3 ký tự. Giữ số dòng (\n) như bản gốc.
 * Exit 1 nếu có lỗi.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, entries: [] } });
const ui = (await server.ssrLoadModule('/src/i18n/ui.js')).default.vi;
const { details } = await server.ssrLoadModule('/src/data/details.js');
const { pageDefaults } = await server.ssrLoadModule('/src/seo/site-meta.js');
await server.close();

const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const HEADING = /(^|\.)(h1|h1a|h1b|seo|title\d?|toolTitle|tableTitle|ctaTitle|[a-z]+Title)$/;

function check(label, def, val, heading) {
  if (typeof def !== 'string') return `${label}: khoá không có trong code`;
  if (typeof val !== 'string' || !val.trim()) return `${label}: giá trị rỗng`;
  if (val.trim() === def.trim()) return `${label}: trùng bản gốc`;
  const a = [...def].length;
  const b = [...val].length;
  const tol = a <= 15 ? 3 : Math.ceil(a * (heading ? 0.2 : 0.15));
  if (Math.abs(b - a) > tol) return `${label}: ${b} ký tự, gốc ${a} (cho phép ±${tol}) — "${val}"`;
  if ((def.match(/\n/g) || []).length !== (val.match(/\n/g) || []).length) return `${label}: số dòng khác bản gốc`;
  return null;
}

const args = process.argv.slice(2);
const sitesDir = join(root, 'sites');
const domains = args.length ? args : readdirSync(sitesDir).filter((d) => existsSync(join(sitesDir, d, 'content.json')));
let errors = 0;
for (const d of domains) {
  const c = JSON.parse(readFileSync(join(sitesDir, d, 'content.json'), 'utf8'));
  const out = [];
  for (const [k, v] of Object.entries(c.texts || {})) {
    const def = k.startsWith('details.') ? get(details.vi, k.slice(8)) : ui[k];
    const e = check(k, def, typeof v === 'string' ? v : v?.vi, HEADING.test(k));
    if (e) out.push(e);
  }
  for (const [path, raw] of Object.entries(c.seo || {})) {
    const p = raw?.vi && typeof raw.vi === 'object' ? raw.vi : raw;
    const base = pageDefaults[path];
    if (!base) { out.push(`seo ${path}: route không tồn tại`); continue; }
    for (const f of ['title', 'description', 'h1']) {
      if (p[f] === undefined) continue;
      const e = check(`seo ${path}.${f}`, base[f], p[f], f !== 'description');
      if (e) out.push(e);
    }
    if (p.title && [...p.title].length > 60) out.push(`seo ${path}.title: dài hơn 60 ký tự`);
    if (p.description && [...p.description].length > 160) out.push(`seo ${path}.description: dài hơn 160 ký tự`);
  }
  console.log(`${d}: ${Object.keys(c.texts || {}).length} chữ, ${Object.keys(c.seo || {}).length} trang SEO — ${out.length ? `${out.length} lỗi` : 'OK'}`);
  out.forEach((e) => console.log('  ✗', e));
  errors += out.length;
}
process.exit(errors ? 1 : 0);
