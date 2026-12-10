/** Máy nội bộ: mở site với ?no_track=1 (lưu localStorage), gỡ bằng ?no_track=0 */
export function isNoTrack() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(location.search);
  const q = params.get('no_track');
  const source = params.get('utm_source')?.toLowerCase();
  const medium = params.get('utm_medium')?.toLowerCase();
  const qa = (source === 'test_qa' && medium === 'cpc') || (source === 'probe' && medium === 'test');
  try {
    if (q === '1') localStorage.setItem('no_track', '1');
    if (q === '0') localStorage.removeItem('no_track');
    if (qa) sessionStorage.setItem('np_qa', '1');
    else if (source || q === '0') sessionStorage.removeItem('np_qa');
    return q === '1' || qa || localStorage.getItem('no_track') === '1' || sessionStorage.getItem('np_qa') === '1';
  } catch {
    return q === '1' || qa;
  }
}
