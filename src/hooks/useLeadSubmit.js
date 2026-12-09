import { createElement, useCallback, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { translate, useLang, useLocalizedNavigate } from '@/i18n';
import { submitLead } from '@/lib/lead';
import LeadVerification from '@/components/forms/LeadVerification';

const checkboxKey = import.meta.env.VITE_RECAPTCHA_V2_SITE_KEY;

/**
 * Gửi lead rồi chuyển sang trang cảm ơn /cam-on (đích chuyển đổi cho GTM / Ads).
 * Thất bại → giữ nguyên form, trả `error` (câu tiếng Việt từ Worker) để hiển thị.
 *   const { send, status, error, captcha, verified } = useLeadSubmit('register');
 *   {captcha}                                   // ô "I'm not a robot" đặt trong form, ngay trên nút gửi
 *   <button disabled={!verified || status === 'sending'}>
 *   await send({ name, phone, email, unitType, website })   // true nếu thành công
 * Mỗi lần gửi (thành công hay lỗi) ô xác thực được làm mới vì token v2 chỉ dùng 1 lần.
 */
export default function useLeadSubmit(formId) {
  const navigate = useLocalizedNavigate();
  const lang = useLang();
  const { pathname, search, hash } = useLocation();
  const [status, setStatus] = useState('idle'); // idle | sending | failed
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const [widgetVersion, setWidgetVersion] = useState(0);

  const send = useCallback(async (payload, id = formId) => {
    if (checkboxKey && !token) {
      setStatus('failed');
      setError(translate(lang, 'form.err.verify'));
      return false;
    }
    setStatus('sending');
    setError('');
    try {
      await submitLead(payload, id, token);
    } catch (err) {
      setStatus('failed');
      /* lỗi từ Worker là tiếng Việt; bản tiếng Anh hiện câu chung */
      setError(lang === 'vi' ? err.message : translate(lang, 'form.err.send') + '.');
      return false;
    } finally {
      setToken('');
      setWidgetVersion((v) => v + 1);
    }
    setStatus('idle');
    navigate('/cam-on', { state: { from: pathname + search + hash } });
    return true;
  }, [formId, token, navigate, lang, pathname, search, hash]);

  const captcha = createElement(LeadVerification, { key: widgetVersion, onVerified: setToken });

  return { send, status, error, captcha, verified: !checkboxKey || Boolean(token) };
}
