import {
  createLeadId,
  getAnalyticsIdentity,
  leadAttribution,
  pushGenerateLead,
} from './analytics';

/**
 * Gửi lead song song tới:
 * 1. Cloudflare Worker (be/norton-park-lead-worker) → Apps Script (Google Sheet) & CMS Supabase.
 * 2. Same-origin proxy (/__rever_intake) → Nginx / Vite dev server đính kèm X-Intake-Key ở tầng server (không lộ key ra browser).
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

const REVER_INTAKE_PROXY_PATH = '/__rever_intake';
const REVER_INTAKE_TIMEOUT_MS = 8000;

function toStr(val) {
  return val == null ? '' : String(val).trim();
}

function normalizePhoneForRever(raw) {
  let d = toStr(raw).replace(/[^\d+]/g, '');
  if (d.startsWith('+84')) d = '0' + d.slice(3);
  else if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  const digits = d.replace(/\D/g, '');
  return digits || toStr(raw);
}

function splitVietnameseName(rawName) {
  const cleaned = toStr(rawName).replace(/\s+/g, ' ');
  if (!cleaned) return { firstName: '', lastName: '' };
  const parts = cleaned.split(' ');
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: '' };
  }
  return {
    firstName: parts[parts.length - 1],
    lastName: parts.slice(0, -1).join(' '),
  };
}

/**
 * Chuyển toàn bộ payload gửi về Worker sang format chuẩn của Rever Lead Intake API,
 * khớp đầy đủ các trường trên form "Cập nhật thông tin liên hệ" của My Rever:
 * - phone, last_name (Họ và tên đệm), first_name (Tên)
 * - email, nhu_cau (Nhu cầu), tags
 * - custom_fields (utm_source, utm_campaign, utm_medium, utm_content + toàn bộ cột tracking)
 * - note (Ghi chú thêm về lead): ghép need / nhu_cau / message bằng dấu " | " (text thuần, không JSON).
 */
export function buildReverIntakePayload(workerPayload) {
  const phone = normalizePhoneForRever(workerPayload.phone);
  const fullName = toStr(workerPayload.name).replace(/\s+/g, ' ');
  const { firstName, lastName } = splitVietnameseName(fullName);
  const email = toStr(workerPayload.email);
  const need = toStr(workerPayload.apartment_types ?? workerPayload.need);
  const nhuCau = toStr(workerPayload.nhu_cau);
  const message = toStr(workerPayload.message);
  const formType = toStr(workerPayload.form_type);
  const submittedAt = toStr(workerPayload.submitted_at);
  const timestamp = toStr(workerPayload.timestamp) || submittedAt;
  const sourceUrl = toStr(workerPayload.source_url);
  const utmSource = toStr(workerPayload.utm_source);
  const utmCampaign = toStr(workerPayload.utm_campaign);
  const utmMedium = toStr(workerPayload.utm_medium);
  const utmContent = toStr(workerPayload.utm_content);
  const utmTerm = toStr(workerPayload.utm_term);

  const sourceText =
    toStr(workerPayload.source) ||
    (formType ? `Norton Park - ${formType}` : 'Norton Park');
  const sourceData = sourceUrl || toStr(workerPayload.page_url);

  // Ghép text thuần từ need, nhu_cau, message (loại bỏ rỗng & trùng lặp), cách nhau bằng " | "
  const noteParts = [];
  for (const part of [need, nhuCau, message]) {
    if (part && !noteParts.includes(part)) {
      noteParts.push(part);
    }
  }
  const note = noteParts.join(' | ');

  const customFields = {
    utm_source: utmSource,
    utm_campaign: utmCampaign,
    utm_medium: utmMedium,
    utm_content: utmContent,
    utm_term: utmTerm,
    timestamp,
    name: fullName,
    phonenumber: phone,
    email,
    need,
    apartment_types: need,
    message,
    form_type: formType,
    source_url: sourceUrl,
    page_url: toStr(workerPayload.page_url),
    referrer: toStr(workerPayload.referrer),
    submitted_at: submittedAt,
  };

  for (const [key, rawVal] of Object.entries(workerPayload)) {
    if (
      !(key in customFields) &&
      key !== 'phone' &&
      key !== 'website' &&
      rawVal != null &&
      toStr(rawVal) !== ''
    ) {
      customFields[key] = toStr(rawVal);
    }
  }

  const payload = {
    phone,
    first_name: firstName,
    custom_fields: {
      ...customFields,
      source: sourceText,
    },
  };

  if (lastName) payload.last_name = lastName;
  if (email) payload.email = email;
  if (sourceData) payload.source_data = sourceData;
  if (note) payload.note = note;
  if (formType) payload.tags = [formType];
  if (need) {
    payload.nhu_cau = need;
  } else if (message) {
    payload.nhu_cau = message;
  }

  return payload;
}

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
    if (!res.ok || !out?.success) {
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

async function sendToReverIntake(workerPayload) {
  // Chặn bot điền honeypot gửi rác sang Rever Intake
  if (toStr(workerPayload.website) !== '') {
    return { skipped: true, ok: true };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REVER_INTAKE_TIMEOUT_MS);
  try {
    // Gọi qua same-origin proxy /__rever_intake; Nginx (production) hoặc Vite proxy (dev)
    // tự đính kèm X-Intake-Key ở phía server để tuyệt đối không lộ API key ra trình duyệt.
    const res = await fetch(REVER_INTAKE_PROXY_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildReverIntakePayload(workerPayload)),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (import.meta.env.DEV) {
        console.error('[Rever Intake] API trả lỗi:', res.status, data);
      }
      return {
        ok: false,
        errorMessage: data?.error_msg || 'Gửi thông tin không thành công, vui lòng thử lại.',
      };
    }
    return { ok: true, data };
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('[Rever Intake] Lỗi kết nối:', err);
    }
    return {
      ok: false,
      errorMessage: 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function submitLead(payload, formId = 'unknown') {
  const identity = getAnalyticsIdentity();
  const clientLeadId = createLeadId();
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
  };

  if (!ENDPOINT) {
    // Dev chưa cấu hình VITE_LEAD_ENDPOINT: thử gửi Rever proxy nếu có REVER_INTAKE_KEY, nếu không chỉ log console
    const reverRes = await sendToReverIntake(body);
    if (!reverRes.ok) {
      console.info('[lead] Chưa cấu hình VITE_LEAD_ENDPOINT — dữ liệu:', body);
    }
    return { ok: true };
  }

  const [workerResult, reverResult] = await Promise.all([
    sendToWorker(body),
    sendToReverIntake(body),
  ]);

  const primaryOk = ENDPOINT ? workerResult.ok : reverResult.ok;
  if (!primaryOk) {
    throw new Error(
      workerResult.errorMessage ||
      reverResult.errorMessage ||
      'Gửi thông tin không thành công, vui lòng thử lại.',
    );
  }

  // Bot điền ô honeypot: giả vờ thành công nhưng không bắn conversion generate_lead
  if (toStr(body.website) !== '') {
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
    phone: body.phone,
  });
  return { ok: true };
}

/* số điện thoại Việt Nam: 10 số bắt đầu bằng 0, hoặc +84 */
export const isVnPhone = (v) => /^(\+?84|0)(3|5|7|8|9)\d{8}$/.test(String(v).replace(/[\s.-]/g, ''));
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());
