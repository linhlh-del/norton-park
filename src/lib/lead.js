import {
  createLeadId,
  getAnalyticsIdentity,
  leadAttribution,
  pushGenerateLead,
} from './analytics';
import { getRecaptchaToken } from './recaptcha';

/**
 * Gửi lead tới Cloudflare Worker (be/norton-park-lead-worker). Worker kiểm tra reCAPTCHA (v3 + ô checkbox v2)
 * rồi mới ghi Google Sheet (Apps Script), gửi Rever Lead Intake (X-Intake-Key nằm trong secret của Worker)
 * và đồng bộ CMS Supabase. Trình duyệt không còn gọi /__rever_intake.
 *
 * Đặt endpoint trong .env.production: VITE_LEAD_ENDPOINT=https://<worker>.workers.dev/lead
 * generate_lead chỉ bắn khi gửi thành công — trang /cam-on không bắn conversion.
 *
 * payload: { name, phone, email?, unitType?, message?, layout?, website? (honeypot) }
 * formId: popup / popup_auto / register / quote / floating_price… → cột form_type trên Sheet.
 * Lỗi → ném Error có message tiếng Việt hiển thị được cho khách.
 */
const ENDPOINT = import.meta.env.VITE_LEAD_ENDPOINT;
const TIMEOUT_MS = 20000;

async function sendToWorker(workerPayload) {
  if (!ENDPOINT) {
    return { skipped: true, ok: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workerPayload),
      signal: controller.signal,
    });
    const out = await res.json().catch(() => null);
    if (!res.ok || out?.success !== true || out.recaptcha_verified !== true) {
      return {
        ok: false,
        errorMessage: out?.error || 'Gửi thông tin không thành công, vui lòng thử lại.',
      };
    }
    const leadId = out?.id ?? out?.lead_id ?? out?.leadId ?? null;
    return { ok: true, leadId };
  } catch {
    return {
      ok: false,
      errorMessage: 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/* Gửi lại đúng dữ liệu vừa lỗi (mạng chập chờn) → giữ lead_id cũ để Worker / Apps Script không ghi 2 dòng.
   Khách gửi lần mới (khác dữ liệu, hoặc sau khi đã thành công) → lead_id mới. */
let pendingLead;

export async function submitLead(payload, formId = 'unknown', checkboxToken = '') {
  const identity = getAnalyticsIdentity();
  const signature = JSON.stringify([payload, formId]);
  if (pendingLead?.signature !== signature) pendingLead = { signature, id: createLeadId() };
  const clientLeadId = pendingLead.id;
  const submittedAt = new Date().toISOString();

  const body = {
    name: payload.name,
    phone: payload.phone,
    email: payload.email || '',
    apartment_types: payload.unitType || payload.unit || '',
    message: payload.message || (payload.layout ? `Layout: ${payload.layout}` : ''),
    form_type: formId,
    page_url: typeof window !== 'undefined' ? window.location.href : '',
    submitted_at: submittedAt,
    website: payload.website || '', // honeypot
    ...leadAttribution(),
    // Bộ mã định danh xuyên suốt để đối chiếu Lead (My Rever / Sheet) <-> GA4 / Google Ads / CMS Analytics / Clarity
    lead_id: clientLeadId,
    visitor_id: identity.visitor_id || '',
    session_id: identity.session_id || '',
    ga_client_id: identity.ga_client_id || '',
    ga_session_id: identity.ga_session_id || '',
  };

  if (!ENDPOINT) {
    throw new Error('Form chưa sẵn sàng, vui lòng gọi hotline.');
  }

  /* token reCAPTCHA chỉ gửi Worker, không lưu Sheet / Rever */
  const recaptchaToken = await getRecaptchaToken();
  if (!recaptchaToken?.trim() || !checkboxToken?.trim()) {
    throw new Error('Chưa xác thực được, vui lòng tích lại ô xác thực và thử lại.');
  }
  const workerResult = await sendToWorker({
    ...body,
    recaptcha_token: recaptchaToken,
    recaptcha_checkbox_token: checkboxToken,
  });
  if (!workerResult.ok) {
    throw new Error(workerResult.errorMessage || 'Gửi thông tin không thành công, vui lòng thử lại.');
  }
  pendingLead = undefined;

  // Bot điền ô honeypot: giả vờ thành công nhưng không bắn conversion generate_lead
  if (String(body.website || '').trim() !== '') {
    return { ok: true };
  }

  const finalLeadId =
    workerResult.leadId != null ? String(workerResult.leadId) : clientLeadId;

  /* không gửi tên / email vào dataLayer; SĐT chỉ ở dạng E.164 trong user_data rồi xoá ngay (Enhanced Conversions) */
  pushGenerateLead({
    formType: formId,
    apartmentType: body.apartment_types,
    leadId: finalLeadId,
    visitorId: identity.visitor_id,
    sessionId: identity.session_id,
    gaClientId: identity.ga_client_id,
    gaSessionId: identity.ga_session_id,
    phone: body.phone,
  });
  return { ok: true };
}

/* số điện thoại Việt Nam: 10 số bắt đầu bằng 0, hoặc +84 */
export const isVnPhone = (v) => /^(\+?84|0)(3|5|7|8|9)\d{8}$/.test(String(v).replace(/[\s.-]/g, ''));
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());
