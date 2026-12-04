/* ============================================================
   NỘI DUNG TỪ CMS (bản đã đăng) — đè lên nội dung mặc định trong code.
   src/generated/cms-content.json do scripts/fetch-cms.mjs tải từ Supabase lúc build (không có file → dùng mặc định).
   Quy ước khoá (khớp src/cms/schema.js và CMS):
   - texts["hero.title1"]            → chữ giao diện (src/i18n/ui.js)
   - texts["site.stations.0.body"]   → nội dung src/data/site.js theo đường dẫn
   - images["site.images.hero"]      → { src } ảnh theo đường dẫn trong site.js (ảnh đã tải về public/images/cms/)
   - settings["site.contact.hotline"]→ thông tin chung
   - giá trị chữ: "chuỗi" (chỉ tiếng Việt) hoặc { vi, en }
   ============================================================ */
import { applyList, inLists } from './lists-core';
import { CMS_LISTS } from './lists';
import { SITE_GROUPS, resolveSiteContent, siteHost, siteOverride } from './site-content';
import siteFile from 'virtual:site-content';

const files = import.meta.glob('../generated/cms-content.json', { eager: true, import: 'default' });
const host = siteHost(import.meta.env?.VITE_SITE_URL);

const groupsOf = (o) => Object.fromEntries(SITE_GROUPS.filter((g) => o?.[g] && typeof o[g] === 'object').map((g) => [g, o[g]]));

/**
 * Thứ tự gộp khi build domain X: CMS sites[X] > sites/X/content.json (git) > CMS chung > mặc định trong code.
 * Hai lớp riêng của X gộp với nhau bằng chính resolveSiteContent (file làm nền, CMS sites[X] đè lên), kết quả đặt vào
 * content.sites[X] rồi resolveSiteContent(content, X) như cũ. src/cms/site-content.js giữ nguyên (dùng chung nhiều repo).
 */
export function withSiteFile(content, h, file) {
  const base = content && typeof content === 'object' ? content : {};
  const fileLayer = groupsOf(file);
  if (!h || !Object.keys(fileLayer).length) return base;
  const cmsSite = siteOverride(base, h);
  const merged = resolveSiteContent({ ...fileLayer, ...(cmsSite ? { sites: { [h]: cmsSite } } : {}) }, h);
  return { ...base, sites: { ...(base.sites || {}), [h]: groupsOf(merged) } };
}

/* nội dung chung + lớp riêng của domain đang build (VITE_SITE_URL trong sites/<domain>/site.env) */
export const cms = resolveSiteContent(withSiteFile(Object.values(files)[0] || {}, host, siteFile), host);

const pick = (v, lang) => (v == null ? undefined : typeof v === 'string' ? (lang === 'vi' ? v : undefined) : v[lang] || undefined);

/** Chữ giao diện từ CMS (undefined = dùng mặc định) */
export const cmsText = (key, lang) => pick(cms.texts?.[key], lang);

/* gán giá trị theo đường dẫn "a.0.b", sao chép nông từng tầng để không sửa dữ liệu gốc */
function setPath(root, path, value) {
  const keys = path.split('.');
  const out = Array.isArray(root) ? [...root] : { ...root };
  let cur = out;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const k = keys[i];
    const next = cur[k];
    if (next == null || typeof next !== 'object') return out; // đường dẫn không tồn tại → bỏ qua
    cur[k] = Array.isArray(next) ? [...next] : { ...next };
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value;
  return out;
}

const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

/** Áp nội dung CMS vào object site (src/data/site.js đã gộp bản dịch) */
export function applySiteOverrides(site, lang) {
  let s = site;
  /* danh sách thêm/bớt được: thay cả mảng; khoá phẳng cũ cùng tiền tố bị bỏ qua */
  const lists = cms.lists || {};
  for (const spec of CMS_LISTS) {
    const items = lists[spec.key];
    const path = spec.key.slice(5);
    const defaults = getPath(s, path);
    if (Array.isArray(items) && Array.isArray(defaults)) s = setPath(s, path, applyList(defaults, items, spec, (v) => pick(v, lang)));
  }
  for (const [key, v] of Object.entries(cms.texts || {})) {
    const val = pick(v, lang);
    if (key.startsWith('site.') && val !== undefined && !inLists(key, lists)) s = setPath(s, key.slice(5), val);
  }
  for (const [key, v] of Object.entries(cms.settings || {})) {
    if (key.startsWith('site.') && v) s = setPath(s, key.slice(5), v);
  }
  for (const [key, v] of Object.entries(cms.images || {})) {
    if (key.startsWith('site.') && v?.src && !inLists(key, lists)) s = setPath(s, key.slice(5), v.src);
  }
  return s;
}

/** Bố cục trang chủ: thứ tự, section ẩn, biến thể */
export const cmsLayout = {
  order: cms.layout?.order || [],
  hidden: new Set(cms.layout?.hidden || []),
  variants: cms.layout?.variants || {},
};

/** SEO 1 trang: { title, description, h1, ogImage } — mọi trường đều tuỳ chọn (h1: trang chủ đề, src/pages/Topic.jsx) */
export function cmsSeo(path, lang) {
  const p = cms.seo?.[path];
  if (!p) return {};
  const byLang = p[lang] && typeof p[lang] === 'object' ? p[lang] : lang === 'vi' ? p : {};
  return { title: byLang.title, description: byLang.description, h1: byLang.h1, ogImage: p.ogImage?.src };
}

/**
 * Chữ theo đường dẫn cho dữ liệu ngoài site.js: texts["details.overview.title"] → applyTextOverrides(details.vi, 'details.', 'vi')
 * đổi details.vi.overview.title (src/data/details.js). Không có khoá nào → trả lại đúng object gốc.
 */
export function applyTextOverrides(obj, prefix, lang) {
  let out = obj;
  for (const [key, v] of Object.entries(cms.texts || {})) {
    const val = pick(v, lang);
    if (key.startsWith(prefix) && val !== undefined) out = setPath(out, key.slice(prefix.length), val);
  }
  return out;
}

export const cmsHead = cms.head || {};
