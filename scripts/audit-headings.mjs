/**
 * Kiểm tra nội dung riêng từng domain sau khi build (npm run build:sites):
 *   node scripts/audit-headings.mjs                 → bảng title / description / H1 / H2 / H3 (+ eyebrow) mọi domain trong dist-sites/
 *   node scripts/audit-headings.mjs --json out.json → ghi thêm dữ liệu thô
 *   node scripts/audit-headings.mjs --dir <thư mục>  → một bản build lẻ (in danh sách, không so trùng)
 * Báo lỗi (exit 1) nếu title / description / H1 / H2 / slogan / eyebrow / đoạn dẫn section xuất hiện ở hơn một domain
 * (h3 chỉ in ra: ở site này h3 là tên thẻ/mục — trạm, tiện ích CMS, loại căn, bài báo — không phải tiêu đề section).
 * Chỉ xét trang tiếng Việt (bỏ /en), bỏ 404 và trang noindex.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };

function htmlFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (!/^(en|assets|images|fonts|skills|\.well-known)$/.test(f)) walk(p); }
      else if (f === 'index.html') out.push(p);
    }
  };
  walk(dir);
  return out.sort();
}

const clean = (s) => s.replace(/\s+/g, ' ').trim();

/**
 * Tiêu đề của một trang (trong #root, bản prerender):
 *   h1, h2           — trừ h2 tiêu đề bài tin tức (trong <article>)
 *   slogan           — dòng tiêu đề hiển thị cạnh heading sr-only (KeywordHeading: <p aria-hidden> ngay sau heading)
 *   eyebrow          — dòng nhỏ ngay trên tiêu đề section (p.eyebrow liền trước heading)
 *   intro            — đoạn dẫn ngay dưới tiêu đề section (p.lead liền sau heading/slogan, SectionHeading)
 *   h3               — chỉ liệt kê: ở site này h3 là tên thẻ/mục (trạm, tiện ích CMS, loại căn, bài báo…), không phải tiêu đề section
 */
export function extract(file) {
  const $ = cheerio.load(readFileSync(file, 'utf8'));
  if (/noindex/.test($('meta[name="robots"]').attr('content') || '')) return null;
  const $root = $('#root');
  const text = (el) => clean($(el).text());
  const heads = $root.find('h1, h2').toArray().filter((el) => !$(el).closest('article').length);
  const out = { title: clean($('title').text()), description: $('meta[name="description"]').attr('content') || '', h1: [], h2: [], slogan: [], eyebrow: [], intro: [], h3: [] };
  for (const el of heads) {
    out[el.tagName.toLowerCase()].push(text(el));
    const next = $(el).next();
    let last = $(el);
    const hasSlogan = next.is('p[aria-hidden="true"]');
    if (hasSlogan) { out.slogan.push(text(next)); last = next; }
    const prev = $(el).prev();
    if (prev.is('p.eyebrow')) out.eyebrow.push(text(prev));
    /* đoạn dẫn chỉ tính ở cụm tiêu đề section (có eyebrow hoặc slogan), không tính đoạn thân bài */
    const lead = last.next();
    if (lead.is('p.lead') && (prev.is('p.eyebrow') || hasSlogan)) out.intro.push(text(lead));
  }
  out.h3 = $root.find('h3').toArray().map(text).filter(Boolean);
  for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = out[k].filter(Boolean);
  return out;
}

function scan(dir) {
  const pages = {};
  for (const f of htmlFiles(dir)) {
    const route = '/' + relative(dir, dirname(f)).split('\\').join('/');
    const r = extract(f);
    if (r) pages[route === '/' ? '/' : route.replace(/\/$/, '')] = r;
  }
  return pages;
}

const single = opt('--dir');
const base = single ? null : join(root, 'dist-sites');
const domains = single ? [single] : readdirSync(base).filter((d) => existsSync(join(base, d, 'index.html'))).sort();
const data = Object.fromEntries(domains.map((d) => [d, scan(single ? resolve(d) : join(base, d))]));
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(data, null, 2));

/* in bảng */
for (const d of domains) {
  console.log(`\n### ${d}`);
  for (const [route, p] of Object.entries(data[d])) {
    console.log(`\n${route}\n  title: ${p.title}\n  desc : ${p.description}\n  h1   : ${p.h1.join(' | ')}`);
    if (p.h2.length) console.log(`  h2   : ${p.h2.join(' | ')}`);
    if (p.h3.length) console.log(`  h3   : ${p.h3.join(' | ')}`);
    if (p.slogan.length) console.log(`  slog : ${p.slogan.join(' | ')}`);
    if (p.eyebrow.length) console.log(`  eyeb : ${p.eyebrow.join(' | ')}`);
    if (p.intro.length) console.log(`  intro: ${p.intro.join(' | ')}`);
  }
}
if (single || domains.length < 2) process.exit(0);

/* so trùng giữa các domain: cùng một chuỗi xuất hiện ở ≥ 2 domain */
const where = new Map();
for (const d of domains) {
  for (const [route, p] of Object.entries(data[d])) {
    const items = [['title', p.title], ['description', p.description], ...['h1', 'h2', 'slogan', 'eyebrow', 'intro'].flatMap((k) => p[k].map((v) => [k, v]))];
    for (const [k, v] of items) {
      if (!v) continue;
      const key = v.toLowerCase();
      if (!where.has(key)) where.set(key, { text: v, kinds: new Set(), domains: new Set(), routes: new Set() });
      const w = where.get(key);
      w.kinds.add(k); w.domains.add(d); w.routes.add(route);
    }
  }
}
/* chuỗi dùng chung hợp lệ: nhãn không phải tiêu đề do site viết (tên riêng, nhãn kỹ thuật) */
const ALLOW = (process.env.HEADINGS_ALLOW || '').split('|').filter(Boolean).map((s) => s.toLowerCase());
const dup = [...where.values()].filter((w) => w.domains.size > 1 && !ALLOW.includes(w.text.toLowerCase()));
console.log(`\n=== Chuỗi trùng giữa các domain: ${dup.length} ===`);
for (const w of dup) console.log(`  [${[...w.kinds].join(',')}] "${w.text}" — ${[...w.domains].join(', ')} — ${[...w.routes].slice(0, 4).join(', ')}`);
process.exit(dup.length ? 1 : 0);
