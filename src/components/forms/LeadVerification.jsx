import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n';
import { loadRecaptcha } from '@/lib/recaptcha';

const checkboxKey = import.meta.env.VITE_RECAPTCHA_V2_SITE_KEY;

/* Widget v2 "normal" cố định 304x78 (nằm trong iframe của Google, không chỉnh CSS được).
   Thu nhỏ bằng transform: tối đa 80%, co thêm khi khung form hẹp — giống Palm River. */
const WIDGET_W = 304;
const WIDGET_H = 78;
const MAX_SCALE = 0.8;

/**
 * Ô "I'm not a robot". onVerified(token) khi khách tích, onVerified('') khi hết hạn / lỗi.
 * Đổi `key` của component (sau mỗi lần gửi) để lấy token mới — token v2 chỉ dùng được 1 lần.
 */
export default function LeadVerification({ onVerified }) {
  const t = useT();
  const box = useRef(null);
  const host = useRef(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [scale, setScale] = useState(MAX_SCALE);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const update = () => {
      if (el.clientWidth > 0) setScale(Math.min(MAX_SCALE, el.clientWidth / WIDGET_W));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!checkboxKey) return undefined;
    let active = true;
    const mount = document.createElement('div');
    host.current.appendChild(mount);
    let api;
    let widget;
    const failed = () => {
      if (!active) return;
      onVerified('');
      setError(true);
    };
    loadRecaptcha().then((loaded) => {
      if (!active) return;
      api = loaded;
      widget = api.render(mount, {
        sitekey: checkboxKey,
        callback: (token) => { if (active) onVerified(token); },
        'expired-callback': () => { if (active) onVerified(''); },
        'error-callback': failed,
      });
    }).catch(failed);
    return () => {
      active = false;
      if (widget !== undefined) api.reset(widget);
      mount.remove();
    };
  }, [attempt, onVerified]);

  return (
    <div ref={box} className="w-full min-w-0">
      <div className="relative overflow-hidden" style={{ width: WIDGET_W * scale, height: WIDGET_H * scale }}>
        <div ref={host} style={{ width: WIDGET_W, height: WIDGET_H, transform: `scale(${scale})`, transformOrigin: '0 0' }} />
      </div>
      <p className="m-0 mt-1.5 text-xs">{t('form.recaptchaNotice')}</p>
      {(error || !checkboxKey) && (
        <p role="status" className="m-0 mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#b3412e]">
          {t('form.err.captcha')}
          {error && (
            <button type="button" className="underline" onClick={() => { setError(false); setAttempt((n) => n + 1); }}>
              {t('form.retry')}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
