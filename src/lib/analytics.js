/* ============================================================
   ANALYTICS — dataLayer cho Google Tag Manager + dashboard CMS + ghi nhận nguồn truy cập (UTM / click id / referrer).

   Code site CHỈ dataLayer.push; GTM chuyển tiếp sang GA4 / Google Ads (cấu hình trong GTM, không gắn trực tiếp vào code).
   GTM ID theo domain: VITE_GTM_ID trong sites/<domain>/site.env (CMS head.gtmId ghi đè lúc build — vite.config.js).
   Bảng sự kiện, file import GTM, việc còn lại cho GTM/GA4: deploy/TRACKING-SETUP.md

   Sự kiện đẩy từ code (chuẩn chung các landing, theo Palm River):
     virtual_page_view  lần đầu vào trang + mỗi lần đổi route  { page_location, page_path, page_title, content_group }
     section_view       section hiện ≥ 40% (hoặc ≥ 40% chiều cao màn hình) trong ≥ 1 giây, 1 lần/section/trang { section_id }
     click_call         bấm a[href^="tel:"]                    { cta_location }
     click_zalo         bấm link zalo.me / zalo.vn             { cta_location }
     click_cta          bấm nút / link khác (trừ nút submit)   { cta_location, cta_text, link_url, outbound, cta_label? }
     popup_open         mở popup đăng ký / bảng giá            { form_type, cta_location }
     form_start         lần đầu tương tác với ô của 1 form     { form_type }
     generate_lead      CHỈ khi endpoint lead trả thành công   { form_type, apartment_type, lead_source, transaction_id, user_data }
     web_vitals         LCP / INP / CLS người dùng thật        { metric_name, metric_value, metric_rating, metric_id }
     attribution_ready  nguồn first/last touch (giữ từ bản cũ, GTM có thể bỏ qua)
   ?no_track=1 → đánh dấu máy nội bộ (traffic_type=internal, CMS không ghi); ?no_track=0 → gỡ.
   ============================================================ */

import { cmsPageView, cmsTrack, initCmsTracker, isNoTrack } from './cmsTracker';
import { scriptUrl } from './trustedTypes';

const GTM_ID = import.meta.env?.VITE_GTM_ID || '';

const FIRST_KEY = 'np_first_touch';
const LAST_KEY = 'np_last_touch';
const NO_TRACK_KEY = 'no_track';
const TTL = 90 * 24 * 3600 * 1000; // first-touch giữ 90 ngày (bằng cửa sổ chuyển đổi mặc định của GA4)
const SECTION_DWELL_MS = 1000;

const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id'];
/* click id của nền tảng quảng cáo → suy ra nguồn khi link thiếu UTM */
const CLICK_IDS = { gclid: ['google', 'cpc'], gbraid: ['google', 'cpc'], wbraid: ['google', 'cpc'], fbclid: ['facebook', 'paid_social'], ttclid: ['tiktok', 'paid_social'], msclkid: ['bing', 'cpc'], zclid: ['zalo', 'paid_social'] };
/* referrer → nguồn tự nhiên */
const REFERRERS = [
  [/(^|\.)google\./, 'google', 'organic'], [/(^|\.)bing\.com$/, 'bing', 'organic'], [/(^|\.)coccoc\.com$/, 'coccoc', 'organic'],
  [/(^|\.)yahoo\./, 'yahoo', 'organic'], [/(^|\.)duckduckgo\.com$/, 'duckduckgo', 'organic'],
  [/(^|\.)(facebook|fb)\.com$|(^|\.)m\.me$/, 'facebook', 'social'], [/(^|\.)instagram\.com$/, 'instagram', 'social'],
  [/(^|\.)zalo\.(me|vn)$/, 'zalo', 'social'], [/(^|\.)tiktok\.com$/, 'tiktok', 'social'], [/(^|\.)youtube\.com$/, 'youtube', 'social'],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, 'linkedin', 'social'], [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'twitter', 'social'],
];
const ZALO_RE = /^https?:\/\/([a-z0-9-]+\.)*zalo\.(me|vn)(\/|$)/i;

export const dataLayer = () => (window.dataLayer = window.dataLayer || []);

/* ---------- dashboard CMS: một chỗ duy nhất map sự kiện dataLayer → cmsTrack (chỉ nhãn, không dữ liệu cá nhân) ---------- */
const CMS_MAP = {
  section_view: (p) => ['section_view', p.section_id],
  click_call: (p) => ['cta_click', `click_call:${p.cta_location}`],
  click_zalo: (p) => ['cta_click', `click_zalo:${p.cta_location}`],
  click_cta: (p) => ['cta_click', `click_cta:${p.cta_location}:${p.cta_label || p.cta_text}`],
  popup_open: (p) => ['cta_click', `popup_open:${p.form_type}:${p.cta_location}`],
  form_start: (p) => ['form_start', p.form_type],
  generate_lead: (p) => ['lead', p.form_type],
};

/** Đẩy sự kiện vào dataLayer (GTM đọc) và dashboard CMS. Tên sự kiện theo chuẩn GA4: chữ thường, gạch dưới. Không bao giờ ném lỗi. */
export function track(event, params = {}) {
  if (typeof window === 'undefined') return;
  try {
    dataLayer().push({ event, ...params });
    const map = CMS_MAP[event];
    if (map) {
      const [type, label] = map(params);
      cmsTrack(type, label || '');
    }
  } catch { /* không để lỗi tracking làm hỏng trang */ }
}

const store = {
  get(k, s = localStorage) { try { return JSON.parse(s.getItem(k)); } catch { return null; } },
  set(k, v, s = localStorage) { try { s.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư / bị chặn */ } },
};

/* ---------- traffic nội bộ: ?no_track=1 (lưu localStorage) → traffic_type=internal trước mọi sự kiện ---------- */
function markInternalTraffic() {
  try {
    const q = new URLSearchParams(location.search).get(NO_TRACK_KEY);
    if (q === '1') localStorage.setItem(NO_TRACK_KEY, '1');
    if (q === '0') localStorage.removeItem(NO_TRACK_KEY);
  } catch { /* bị chặn localStorage */ }
  if (isNoTrack()) dataLayer().push({ traffic_type: 'internal' });
}

/* ---------- nguồn truy cập ---------- */
/** Xác định nguồn của lượt truy cập hiện tại */
function detectTouch() {
  const q = new URLSearchParams(location.search);
  const t = { landing_page: location.pathname + location.search, landing_url: location.href.slice(0, 500), ts: Date.now() };
  for (const k of UTM) if (q.get(k)) t[k] = q.get(k).slice(0, 150);
  for (const [k, [src, med]] of Object.entries(CLICK_IDS)) {
    if (q.get(k)) { t[k] = q.get(k).slice(0, 200); t.utm_source ??= src; t.utm_medium ??= med; }
  }
  let refHost = '';
  try { refHost = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* referrer lạ */ }
  if (refHost && refHost !== location.hostname) {
    t.referrer = refHost;
    if (!t.utm_source) {
      const hit = REFERRERS.find(([re]) => re.test(refHost));
      t.utm_source = hit ? hit[1] : refHost;
      t.utm_medium = hit ? hit[2] : 'referral';
    }
  }
  if (!t.utm_source) { t.utm_source = '(direct)'; t.utm_medium = '(none)'; }
  return t;
}

/**
 * first_touch: nguồn đầu tiên đưa khách tới (giữ 90 ngày).
 * last_touch: nguồn gần nhất KHÔNG phải direct (mô hình "last non-direct click" như GA4).
 */
/* ---------- click quảng cáo Google (gclid / gbraid / wbraid) ----------
   Lưu vào cookie first-party np_google_click 90 ngày (cùng thời điểm click → clicked_at) để gửi kèm lead,
   phục vụ import offline conversion lên Google Ads. Click mới trên URL ghi đè click cũ. */
const GOOGLE_CLICK_KEYS = ['gclid', 'gbraid', 'wbraid'];
const GOOGLE_CLICK_COOKIE = 'np_google_click';

function readGoogleClickCookie() {
  try {
    const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + GOOGLE_CLICK_COOKIE + '=([^;]+)'));
    const click = m ? JSON.parse(decodeURIComponent(m[1])) : null;
    return click && click.t > Date.now() - TTL ? click : null;
  } catch {
    return null;
  }
}

function captureGoogleClick() {
  const q = new URLSearchParams(location.search);
  if (!GOOGLE_CLICK_KEYS.some((k) => q.get(k))) return;
  const prev = readGoogleClickCookie();
  const click = {};
  for (const k of GOOGLE_CLICK_KEYS) click[k] = q.get(k)?.slice(0, 200) || '';
  /* tải lại cùng URL quảng cáo → giữ nguyên thời điểm click ban đầu */
  click.t = prev && GOOGLE_CLICK_KEYS.every((k) => (prev[k] || '') === click[k]) ? prev.t : Date.now();
  try {
    const maxAge = Math.ceil((click.t + TTL - Date.now()) / 1000);
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${GOOGLE_CLICK_COOKIE}=${encodeURIComponent(JSON.stringify(click))}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
  } catch { /* cookie bị chặn: vẫn còn bản trong np_first_touch / np_last_touch */ }
}

/** Click Google gần nhất: cookie → dự phòng localStorage (first/last touch). clicked_at dạng ISO. */
function googleClick(ft, lt) {
  const cookie = typeof document !== 'undefined' ? readGoogleClickCookie() : null;
  const touch = [lt, ft].find((t) => t && GOOGLE_CLICK_KEYS.some((k) => t[k]));
  const src = cookie || touch;
  if (!src) return { gclid: '', gbraid: '', wbraid: '', clicked_at: '' };
  const ts = cookie ? cookie.t : touch.ts;
  return {
    gclid: src.gclid || '',
    gbraid: src.gbraid || '',
    wbraid: src.wbraid || '',
    clicked_at: ts ? new Date(ts).toISOString() : '',
  };
}

function captureAttribution() {
  captureGoogleClick();
  const now = detectTouch();
  const first = store.get(FIRST_KEY);
  if (!first || Date.now() - first.ts > TTL) store.set(FIRST_KEY, now);
  if (now.utm_source !== '(direct)' || !store.get(LAST_KEY)) store.set(LAST_KEY, now);
}

const pick = (t, prefix) => t ? Object.fromEntries(
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'referrer', 'landing_page']
    .filter((k) => t[k]).map((k) => [prefix + k, t[k]]),
) : {};

/** Trường nguồn gắn vào lead gửi CRM: ft_* (first touch) và lt_* (last non-direct touch) */
export function attribution() {
  if (typeof window === 'undefined') return {};
  return { ...pick(store.get(FIRST_KEY), 'ft_'), ...pick(store.get(LAST_KEY), 'lt_') };
}

/**
 * Trường nguồn theo đúng schema Google Sheet (Worker be/norton-park-lead-worker → Apps Script RAW_LEAD):
 * utm_* / source_url = lần đầu khách tới (first-touch); lt_utm_* = nguồn gần nhất không phải direct.
 */
export function leadAttribution() {
  if (typeof window === 'undefined') return {};
  const ft = store.get(FIRST_KEY) || {};
  const lt = store.get(LAST_KEY) || {};
  /* giữ cả "(direct)/(none)", "google/organic", "facebook/social"… (suy từ referrer) để Sheet thấy rõ kênh */
  const direct = (v) => v || '';
  return {
    source_url: ft.landing_url || ft.landing_page || '',
    referrer: ft.referrer || lt.referrer || '',
    utm_source: direct(ft.utm_source),
    utm_medium: direct(ft.utm_medium),
    utm_campaign: ft.utm_campaign || '',
    utm_content: ft.utm_content || '',
    utm_term: ft.utm_term || '',
    ...googleClick(ft, lt),
    fbclid: lt.fbclid || ft.fbclid || '',
    ttclid: lt.ttclid || ft.ttclid || '',
    lt_utm_source: direct(lt.utm_source),
    lt_utm_medium: direct(lt.utm_medium),
    lt_utm_campaign: lt.utm_campaign || '',
  };
}

/* ---------- virtual_page_view ---------- */
/** Nhóm nội dung theo route thật của repo (vi + /en). Không có route bài viết riêng: tin tức nằm trong /tin-tuc. */
export function contentGroupOf(path) {
  const p = (path.replace(/^\/en(?=\/|$)/, '') || '/').replace(/\/+$/, '') || '/';
  if (p === '/' || /^\/(cau-chuyen|ban-do|dang-ky)$/.test(p)) return 'Trang chủ';
  if (p === '/tin-tuc') return 'Tin tức - danh sách';
  if (p.startsWith('/tin-tuc/')) return 'Tin tức - bài viết';
  if (p === '/cam-on') return 'Cảm ơn';
  return 'Khác';
}

/** page_view cho SPA — gọi mỗi lần đổi route (kể cả lần đầu). GA4 trong GTM tắt page_view tự động, dùng sự kiện này. */
let lastPath = '';
export function pageView(path, title) {
  if (path === lastPath) return;
  lastPath = path;
  track('virtual_page_view', {
    page_location: location.href.split('#')[0],
    page_path: path,
    page_title: title || document.title,
    content_group: contentGroupOf(path),
  });
  cmsPageView(path);
}

/* ---------- vị trí CTA: [data-cta-location] → form → header → footer → id section → other ---------- */
export function ctaLocationOf(el) {
  const tagged = el.closest?.('[data-cta-location]');
  if (tagged) return tagged.getAttribute('data-cta-location');
  if (el.closest?.('form')) return 'form';
  if (el.closest?.('header')) return 'header';
  if (el.closest?.('footer')) return 'footer';
  const section = el.closest?.('section[id]');
  return section ? section.id : 'other';
}

let lastCtaLocation = 'other';

/* ---------- click_call / click_zalo / click_cta ---------- */
function onClick(e) {
  try {
    const el = e.target?.closest?.('a, button, [role="button"], [data-track]');
    if (!el) return;
    const loc = ctaLocationOf(el);
    lastCtaLocation = loc;
    const href = el.getAttribute('href') || '';
    if (/^tel:/i.test(href)) { track('click_call', { cta_location: loc }); return; }
    if (ZALO_RE.test(href)) { track('click_zalo', { cta_location: loc }); return; }
    /* nút submit form không tính — đã có form_start / generate_lead */
    if (el.tagName === 'BUTTON' && (el.type || 'submit') === 'submit' && el.form) return;
    const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '')
      .replace(/\s+/g, ' ').trim().slice(0, 100);
    let linkUrl = '';
    let outbound = false;
    if (href && !href.startsWith('#') && !/^javascript:/i.test(href)) {
      try {
        const url = new URL(href, location.href);
        linkUrl = url.href.split(/[?#]/)[0];
        outbound = /^https?:$/.test(url.protocol) && url.hostname !== location.hostname;
      } catch { /* href lạ */ }
    }
    track('click_cta', {
      cta_location: loc,
      cta_text: text || '(không có chữ)',
      link_url: linkUrl,
      outbound: outbound ? 'yes' : 'no',
      /* nhãn cố định của nút (data-track-label) — ổn định hơn cta_text khi đổi câu chữ / ngôn ngữ */
      ...(el.dataset.trackLabel ? { cta_label: el.dataset.trackLabel } : {}),
    });
  } catch { /* noop */ }
}

/* ---------- popup_open ---------- */
/**
 * Gọi khi popup đăng ký / bảng giá mở. formType = giá trị form_type của form trong popup (trùng cột form_type trên Sheet).
 * cta_location = vị trí nút vừa bấm (popup tự mở: "auto").
 */
export function trackPopupOpen(formType, { auto = false } = {}) {
  track('popup_open', { form_type: formType, cta_location: auto ? 'auto' : lastCtaLocation });
}

/* ---------- form_start: lần đầu focus (do người dùng) hoặc nhập vào ô của form ---------- */
const startedForms = new WeakSet();
function formStart(field) {
  if (!field?.closest || !/^(INPUT|SELECT|TEXTAREA)$/.test(field.tagName)) return;
  if (field.type === 'hidden' || field.tabIndex === -1) return; // ô ẩn / honeypot
  const form = field.closest('form');
  if (!form || startedForms.has(form)) return;
  startedForms.add(form);
  track('form_start', { form_type: form.getAttribute('data-form-type') || 'unknown' });
}
function onFocusIn(e) {
  const field = e.target;
  /* focus tự động khi mở popup (data-auto-focus) không phải hành động của khách → chờ khách nhập (sự kiện input) */
  if (field?.dataset?.autoFocus !== undefined) { delete field.dataset.autoFocus; return; }
  formStart(field);
}
function onInput(e) { formStart(e.target); }

/* ---------- section_view: ≥ 40% trong ≥ 1 giây, mỗi section 1 lần / trang ---------- */
function initSectionView() {
  if (!('IntersectionObserver' in window)) return;
  const timers = new Map();
  const seen = new Set();
  const observed = new WeakSet();
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const id = entry.target.id;
      const key = `${location.pathname}#${id}`;
      if (!id || seen.has(key)) continue;
      /* section cao hơn màn hình không bao giờ đạt 40% diện tích → tính theo 40% chiều cao viewport */
      const visible = entry.isIntersecting
        && (entry.intersectionRatio >= 0.4 || entry.intersectionRect.height >= innerHeight * 0.4);
      if (visible && !timers.has(key)) {
        timers.set(key, setTimeout(() => {
          timers.delete(key);
          seen.add(key);
          track('section_view', { section_id: id });
        }, SECTION_DWELL_MS));
      } else if (!visible && timers.has(key)) {
        clearTimeout(timers.get(key));
        timers.delete(key);
      }
    }
  }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });
  /* chỉ section cấp ngoài (bỏ section con trong bản đồ vị trí, vd. #secTime) */
  const observe = () => document.querySelectorAll('main section[id]').forEach((s) => {
    if (!observed.has(s) && !s.parentElement?.closest('section[id]')) { observed.add(s); io.observe(s); }
  });
  observe();
  /* section render muộn (lazy / đổi route) → quét lại */
  new MutationObserver(observe).observe(document.getElementById('root') || document.body, { childList: true, subtree: true });
}

/* ---------- web_vitals: thư viện web-vitals, import động (không nằm trong bundle chính) ---------- */
async function initWebVitals() {
  try {
    const { onLCP, onINP, onCLS } = await import('web-vitals');
    const send = ({ name, value, rating, id }) => track('web_vitals', {
      metric_name: name,
      metric_value: Math.round(name === 'CLS' ? value * 1000 : value),
      metric_rating: rating,
      metric_id: id,
    });
    onLCP(send);
    onINP(send);
    onCLS(send);
  } catch { /* trình duyệt cũ / chặn tải */ }
}

/* ---------- generate_lead ---------- */
/** Số VN → E.164 (+84…). Trả "" nếu không hợp lệ. */
export function toE164(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('84')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  if (d.length < 8 || d.length > 10) return '';
  return `+84${d}`;
}

const uuid = () => {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch { /* noop */ }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

let memVisitorId = '';
let memSessionId = '';

/** Sinh UUID mới cho mỗi lượt gửi lead (dùng chung cho lead_id, transaction_id GA4 & Google Ads). */
export function createLeadId() {
  return uuid();
}

/** Lấy hoặc khởi tạo visitor_id ẩn danh thống nhất giữa GTM/GA4 (user_id), CMS Tracker (cms_vid) và Lead CRM. */
export function getOrCreateVisitorId() {
  if (typeof window === 'undefined') return '';
  try {
    let vid = window.localStorage.getItem('cms_vid') || window.localStorage.getItem('np_vid');
    if (!vid) vid = memVisitorId || uuid();
    window.localStorage.setItem('cms_vid', vid);
    memVisitorId = vid;
    return vid;
  } catch {
    if (!memVisitorId) memVisitorId = uuid();
    return memVisitorId;
  }
}

/** Lấy hoặc khởi tạo session_id thống nhất với CMS Tracker (cms_sid, TTL 30 phút). */
export function getOrCreateSessionId() {
  if (typeof window === 'undefined') return '';
  const SESSION_TTL_MS = 30 * 60 * 1000;
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem('cms_last') || 0);
    let sid = window.sessionStorage.getItem('cms_sid');
    if (!sid || (last > 0 && now - last > SESSION_TTL_MS)) {
      sid = memSessionId || uuid();
      window.sessionStorage.setItem('cms_sid', sid);
    }
    window.sessionStorage.setItem('cms_last', String(now));
    memSessionId = sid;
    return sid;
  } catch {
    if (!memSessionId) memSessionId = uuid();
    return memSessionId;
  }
}

/** Đọc GA4 Client ID từ cookie `_ga` (vd: "GA1.1.1718681953.1796639032" → "1718681953.1796639032"). */
export function getGaClientId() {
  if (typeof document === 'undefined') return '';
  try {
    const match = document.cookie.match(/(?:^|;\s*)_ga=([^;]+)/);
    if (!match) return '';
    const raw = decodeURIComponent(match[1]).trim();
    const parsed = raw.match(/^GA\d+\.\d+\.(.+)$/i);
    return parsed ? parsed[1] : raw;
  } catch {
    return '';
  }
}

/**
 * Đọc GA4 Session ID từ cookie `_ga_<ID>` của Google tag (mỗi domain Norton có 1 property GA4 riêng nên
 * không gắn cứng measurement ID). Hỗ trợ cả định dạng cũ "GS1.1.<sid>.…" và mới "GS2.1.s<sid>$o…".
 */
export function getGaSessionId() {
  if (typeof document === 'undefined') return '';
  try {
    const m = document.cookie.match(/(?:^|;\s*)_ga_[A-Z0-9]+=([^;]+)/);
    if (!m) return '';
    const raw = decodeURIComponent(m[1]);
    const sid = raw.match(/^GS\d\.\d\.s(\d+)/) || raw.match(/^GS\d\.\d\.(\d+)/);
    return sid ? sid[1] : '';
  } catch {
    return '';
  }
}

/** Bộ mã định danh ẩn danh của khách hiện tại để đính kèm vào lead & dataLayer. */
export function getAnalyticsIdentity() {
  return {
    visitor_id: getOrCreateVisitorId(),
    session_id: getOrCreateSessionId(),
    ga_client_id: getGaClientId(),
    ga_session_id: getGaSessionId(),
  };
}

function syncIdentityToDataLayer() {
  try {
    const visitorId = getOrCreateVisitorId();
    const sessionId = getOrCreateSessionId();
    if (visitorId) {
      dataLayer().push({
        user_id: visitorId,
        visitor_id: visitorId,
        session_id: sessionId || undefined,
      });
      if (typeof window.clarity === 'function') {
        window.clarity('set', 'visitor_id', visitorId);
      }
    }
  } catch { /* noop */ }
}

/** Kênh của lead: utm_source gần nhất (last non-direct) → lần đầu → (direct) */
export function leadSource() {
  if (typeof window === 'undefined') return '(direct)';
  const lt = store.get(LAST_KEY) || {};
  const ft = store.get(FIRST_KEY) || {};
  return lt.utm_source || ft.utm_source || '(direct)';
}

/**
 * Gọi SAU KHI endpoint lead trả thành công (trang /cam-on KHÔNG bắn conversion).
 * Đồng bộ cùng 1 bộ ID (transaction_id/lead_id, user_id/visitor_id, ga_client_id) giữa GA4, Google Ads, Clarity và CRM.
 * SĐT chỉ ở dạng E.164 trong user_data (Enhanced Conversions), xoá khỏi dataLayer ngay sau đó.
 */
export function pushGenerateLead({ formType, apartmentType, leadId, visitorId, sessionId, gaClientId, gaSessionId, phone }) {
  const phoneE164 = toE164(phone);
  const txId = leadId ? String(leadId) : uuid();
  const uid = visitorId || getOrCreateVisitorId();
  const sid = sessionId || getOrCreateSessionId();
  const cid = gaClientId || getGaClientId();

  track('generate_lead', {
    form_type: formType || 'unknown',
    apartment_type: apartmentType || '',
    lead_source: leadSource(),
    transaction_id: txId,
    lead_id: txId,
    user_id: uid || undefined,
    visitor_id: uid || undefined,
    session_id: sid || undefined,
    ga_client_id: cid || undefined,
    ga_session_id: gaSessionId || getGaSessionId() || undefined,
    user_data: phoneE164 ? { phone_number: phoneE164 } : undefined,
  });

  try {
    if (typeof window.clarity === 'function') {
      if (uid) window.clarity('set', 'visitor_id', uid);
      window.clarity('set', 'lead_id', txId);
    }
  } catch { /* noop */ }

  try { dataLayer().push({ user_data: undefined }); } catch { /* noop */ }
}

/* ---------- GTM ---------- */
function loadGtm() {
  if (!GTM_ID || document.getElementById('gtm-js')) return;
  dataLayer().push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const s = document.createElement('script');
  s.id = 'gtm-js';
  s.async = true;
  s.src = scriptUrl(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`);
  /* CSP nonce (nếu server chèn) — GTM chuyển tiếp nonce cho tag Custom HTML có thuộc tính nonce */
  const nonce = document.querySelector('script[nonce]')?.nonce;
  if (nonce) s.nonce = nonce;
  document.head.appendChild(s);
}

/**
 * Khởi động: đánh dấu traffic nội bộ, ghi nguồn (rẻ), gắn lắng nghe sự kiện, rồi tải GTM + web-vitals khi trang đã tải xong
 * và rảnh (hoặc ngay khi người dùng tương tác) — không chặn hiển thị, giữ TBT/LCP thấp.
 */
let started = false;
export function initAnalytics() {
  if (typeof window === 'undefined' || started) return;
  started = true;
  markInternalTraffic();
  captureAttribution();
  /* section_view gửi CMS qua track() ở đây → tắt bộ đếm section riêng của tracker CMS (tránh bắn trùng) */
  initCmsTracker({ sections: false });
  syncIdentityToDataLayer();
  track('attribution_ready', attribution());
  document.addEventListener('click', onClick, { capture: true, passive: true });
  document.addEventListener('focusin', onFocusIn, { capture: true, passive: true });
  document.addEventListener('input', onInput, { capture: true, passive: true });
  document.addEventListener('change', onInput, { capture: true, passive: true });
  initSectionView();

  let loaded = false;
  const start = () => {
    if (loaded) return;
    loaded = true;
    ['pointerdown', 'keydown', 'scroll'].forEach((ev) => removeEventListener(ev, start));
    loadGtm();
    initWebVitals();
  };
  ['pointerdown', 'keydown', 'scroll'].forEach((ev) => addEventListener(ev, start, { once: true, passive: true }));
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(start, { timeout: 3500 }) : setTimeout(start, 2000));
  if (document.readyState === 'complete') idle();
  else addEventListener('load', idle, { once: true });
}
