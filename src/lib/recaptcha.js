import { scriptUrl } from './trustedTypes';

/* reCAPTCHA (dùng chung key với Palm River):
   - v3 (VITE_RECAPTCHA_SITE_KEY): chấm điểm ngầm lúc bấm gửi, action "generate_lead"
   - v2 checkbox (VITE_RECAPTCHA_V2_SITE_KEY): ô "I'm not a robot" trong form
   Worker be/norton-park-lead-worker kiểm tra cả 2 token trước khi ghi Sheet và gửi Rever.
   Script nạp qua policy Trusted Types "np" (CSP require-trusted-types-for 'script'). */
const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
let apiReady;

export function loadRecaptcha() {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'));
  if (window.grecaptcha?.render && window.grecaptcha?.execute) return Promise.resolve(window.grecaptcha);
  if (!apiReady) {
    apiReady = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.async = true;
      const hl = document.documentElement.lang?.startsWith('en') ? 'en' : 'vi';
      s.src = scriptUrl(`https://www.google.com/recaptcha/api.js?hl=${hl}&render=${encodeURIComponent(siteKey || 'explicit')}`);
      s.onload = () => window.grecaptcha.ready(() => resolve(window.grecaptcha));
      s.onerror = () => {
        apiReady = undefined;
        s.remove();
        reject(new Error('reCAPTCHA unavailable'));
      };
      document.head.appendChild(s);
    });
  }
  return apiReady;
}

/** Token v3 cho lượt gửi; null nếu chưa cấu hình key hoặc Google không phản hồi trong 3,5 giây. */
export async function getRecaptchaToken() {
  if (!siteKey) return null;
  let timer;
  try {
    return await Promise.race([
      loadRecaptcha().then((api) => api.execute(siteKey, { action: 'generate_lead' })),
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), 3500); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
