# Norton Park – Tracking (GTM / GA4 / Google Ads) và nội dung riêng từng domain

Cập nhật 04/12/2026. Chuẩn sự kiện chung các landing (mẫu: Palm River `palm-river-mkt/deploy/TRACKING-SETUP.md`).

Domain (mỗi domain một bản build, cấu hình ở `sites/<domain>/site.env`):

| Domain | Vai trò | Góc nội dung (`sites/<domain>/content.json`) |
| --- | --- | --- |
| `canho-nortonpark.vn` | chính | giữ nguyên nội dung gốc (không có content.json) |
| `nortonpark-binhduong.vn` | vệ tinh | vị trí & kết nối Bình Dương (AEON Mall Thuận Giao, VSIP 1) |
| `nortonparkhome.vn` | vệ tinh | tổ ấm cho gia đình trẻ (mật độ thấp, cây xanh, căn 2PN–3PN) |
| `nortonparkliving.vn` | vệ tinh | sống xanh & tiện ích (rừng Miyawaki, hồ bơi, Work Hub) |
| `nortonparkresidences.com` | vệ tinh | giá bán, thanh toán, năng lực chủ đầu tư |

File import GTM: `deploy/gtm-norton-park-import.json` (17 tag, 12 trigger, 21 biến) — sinh từ mẫu Palm River, đã đổi
hostname, bỏ mọi ID của Palm River.

## Trạng thái

- **Mỗi domain một container GTM + một property GA4** (tài khoản GA4 ReverTech `77196470`). Live đã tải đúng (audit 08/12):

  | Domain | GTM | GA4 (property) | Container |
  | --- | --- | --- | --- |
  | `canho-nortonpark.vn` | GTM-P6JHRJ83 (account ldp-rever, tạo 09/12 thay GTM-W6NG6NDX) | G-1NKT0S2MY2 (564490217) | **Version 3 (09/12): 10 tag sự kiện + generate_lead có lead_id, lead_ga_client_id, lead_ga_session_id, visitor_id** — import từ `deploy/gtm-canho-nortonpark-vn.json` |
  | `nortonpark-binhduong.vn` | GTM-PJJ2DRLT | G-7EHH3Y05HJ (564428275) | Version 1 (chỉ tag GA mặc định) |
  | `nortonparkhome.vn` | GTM-54Q77G48 | G-Z99J4TY20H (564500263) | Version 1 |
  | `nortonparkliving.vn` | GTM-5RMRFCB5 | G-YT0EZ82974 (564428276) | Version 1 |
  | `nortonparkresidences.com` | GTM-N3PVVXFS | G-FB3BTC9GQF (564449853) | Version 1 |

  Trong GTM, các container này nằm ở mục **Inherited access**. Ở trang chủ GTM phải tick "Inherited access" thì mới thấy (mặc định chỉ hiện Direct access).
- **Cách làm cho 1 container (đã làm với canho-nortonpark.vn, 08/12):**
  1. Import `deploy/gtm-norton-park-import.json` theo kiểu **Merge**, chọn Overwrite conflicting. Trước khi import, sửa file như sau:
     - điền 5 mã GA4 ở bảng trên vào `CONST - GA4 ID`;
     - **bỏ tag `Google tag - GA4`**, vì container đã có sẵn tag "Google Analytics G-…" (loại tag mới, gắn với stream);
     - **bỏ 4 tag Google Ads + Clarity cùng 2 biến của chúng**: `conversionId` giữ chỗ `XXXXXXXXXX` làm GTM báo "File format is invalid".
  2. Mở tag sẵn có "Google Analytics G-…" → Configuration settings → thêm `send_page_view = false` và `traffic_type = {{DLV - traffic_type}}`.
     Như vậy `page_view` chỉ đi qua tag "GA4 event - page_view" (sự kiện `virtual_page_view`); đã kiểm tra: mỗi lần tải trang có đúng 1 `page_view`.
  3. Publish. Trong GA4 → stream → Enhanced measurement: tắt **Scrolls** và **Page changes based on browser history events**.
- `VITE_GTM_ID` của **cả 5** `sites/<domain>/site.env` = `GTM-P6JHRJ83` (11/12/2026). Container chọn GA4 ID theo hostname. Container riêng cũ của 4 domain (PJJ2DRLT, 54Q77G48, 5RMRFCB5, N3PVVXFS) không có tag event GA4 nên trước đây GA4 các domain đó chỉ có page_view. Google tag G-1NKT0S2MY2 đã bị Google gộp thành container GTM-W6NG6NDX → 10 tag event trong W6NG6NDX đã PAUSE để không gửi trùng (sửa được qua GA4 Admin → Data streams → Configure tag settings).
- **Chưa có Google Ads** → `CONST - Google Ads ID` = `AW-XXXXXXXXXX`, 4 tag Ads ở trạng thái **Paused**. Clarity: Paused, ID trống.
- Dashboard CMS (Supabase `collect`) vẫn nhận sự kiện như cũ (xem mục CMS bên dưới).
- **Dữ liệu thử trong CMS (Supabase, mục head)**: `ga4Id = G-ALLNORT123` (mọi domain), `gtmId = GTM-HOME1234`
  (nortonparkhome.vn), `googleVerification` thử cho canho-nortonpark.vn, `customHead` meta `cms-test`. Lúc build,
  CMS ghi đè `VITE_GTM_ID` / `VITE_GSC_VERIFICATION` và chèn thẳng `gtag.js` cho `ga4Id` → **xoá các giá trị thử này
  trong CMS** trước khi gắn GTM thật (gtag trực tiếp + GTM sẽ đếm đôi page_view).

## Việc còn lại (người có quyền GTM / GA4 / GSC / Google Ads)

1. **GA4**: tạo property Norton Park, web stream cho từng domain (hoặc 1 stream chung) → điền Measurement ID vào biến
   lookup `CONST - GA4 ID` (theo Page Hostname, có sẵn dòng cho cả 5 domain + www).
2. **GTM**: tạo 1 container web (dùng chung 5 domain) → Import `deploy/gtm-norton-park-import.json` (Merge → Overwrite)
   → điền `GTM-…` vào `VITE_GTM_ID` của **cả 5** `sites/<domain>/site.env` (bỏ dấu `#`) → build + deploy.
3. GTM **Preview** trên từng domain + GA4 **DebugView**: bấm Gọi, Zalo, Bảng giá, menu, mở popup, gõ form, gửi 1 lead
   "TEST REVER" rồi xoá lead test trên Sheet → **Publish**.
4. GA4 → Data streams → Enhanced measurement: TẮT "Page changes based on browser history events" và TẮT "Scrolls".
5. GA4 → tạo custom dimension / metric (bảng dưới) ngay khi có property; đánh dấu **Key event**: `generate_lead`,
   `click_call`, `click_zalo`.
6. GA4 → Data filters → Internal traffic: IP văn phòng + `traffic_type = internal` → Active sau khi kiểm tra.
7. Google Ads (khi có): điền `CONST - Google Ads ID`, conversionId/label của 3 tag conversion → bỏ Pause.
   Tag Lead form: bật Enhanced Conversions → Manual → Phone = `{{DLV - user_data.phone_number}}`.
8. **Search Console**: thêm property cho từng domain (Domain property qua DNS, hoặc URL-prefix + thẻ HTML: điền
   `VITE_GSC_VERIFICATION=` trong `site.env` của domain đó, hoặc ô Google verification theo domain trong CMS). Gửi
   `https://<domain>/sitemap.xml` cho từng domain.
9. Xoá dữ liệu thử ở mục head của CMS (xem Trạng thái).

## Sự kiện dataLayer (code: `src/lib/analytics.js`)

Code chỉ `window.dataLayer.push`; GTM chuyển sang GA4 / Google Ads. Mọi trigger trong container có điều kiện
`Page Hostname` khớp `^(www\.)?(canho-nortonpark\.vn|nortonpark-binhduong\.vn|nortonparkhome\.vn|nortonparkliving\.vn|nortonparkresidences\.com)$`
nên localhost / domain lạ không gửi dữ liệu.

| event | khi nào | tham số |
| --- | --- | --- |
| `virtual_page_view` | lần đầu vào trang + mỗi lần đổi route SPA (`src/components/seo/Seo.jsx`) | page_location, page_path, page_title, content_group |
| `section_view` | section hiện ≥ 40% (hoặc ≥ 40% chiều cao màn hình với section cao) trong ≥ 1 giây, mỗi section 1 lần/trang | section_id |
| `click_call` | bấm `a[href^="tel:"]` | cta_location |
| `click_zalo` | bấm link zalo.me / zalo.vn | cta_location |
| `click_cta` | bấm nút / link khác (không tính nút submit form) | cta_location, cta_text (≤ 100 ký tự), link_url (bỏ query), outbound yes/no, cta_label (nếu nút có `data-track-label`) |
| `popup_open` | mở popup đăng ký / bảng giá (`ContactPopup`) | form_type, cta_location (`auto` khi popup tự mở) |
| `form_start` | lần đầu khách focus/nhập vào ô của 1 form (focus tự động khi mở popup không tính) | form_type |
| `generate_lead` | CHỈ khi Worker lead trả `{ success: true }` (`src/lib/lead.js`) | form_type, apartment_type, lead_source, transaction_id, user_data.phone_number (E.164) — ngay sau đó push `{ user_data: undefined }` |
| `web_vitals` | LCP / INP / CLS người dùng thật (thư viện `web-vitals`, import động sau khi trang rảnh) | metric_name, metric_value (CLS × 1000, làm tròn), metric_rating, metric_id |
| `attribution_ready` | lúc tải trang (giữ từ bản cũ, GTM không cần dùng) | ft_* / lt_* nguồn truy cập |
| `locmap_*` | thao tác bản đồ vị trí (giữ từ bản cũ) | label |

- **form_type** = giá trị cột `form_type` trên Google Sheet: `register` (form section), `quote` (bảng tính giá),
  `popup`, `popup_auto` (popup tự mở), `popup_header`, `popup_floating_price`, `popup_sticky_price`, `popup_faq`,
  `popup_block_c`, `popup_price_table`. Gắn ở thẻ `<form data-form-type>`.
- **cta_location**: `[data-cta-location]` gần nhất → `form` → `header` → `footer` → id section → `other`.
  Nút nổi máy tính và thanh liên hệ đáy điện thoại: `floating`; cột nhãn dọc mép trái: `value_nav`.
- **section_id** = id thật của section: `hero`, `design-story`, `landscape-story`, `story`, `facts`, `location`,
  `position`, `lifestyle`, `blocks`, `residences`, `news`, `register`, `developer`, `calc`, `faq` (trang chủ) và các
  section trang chi tiết / bảng tính giá có id. Chỉ tính `section[id]` cấp ngoài trong `<main>` (section lồng bên trong,
  vd. `#secTime` trong bản đồ vị trí, không bắn riêng).
- **content_group**: `Trang chủ` (/, /cau-chuyen, /ban-do, /dang-ky), `Tin tức - danh sách` (/tin-tuc), `Cảm ơn`
  (/cam-on), `Khác` (trang chủ đề, bảng tính giá, 404); cả bản /en. Site chưa có route bài viết riêng
  (`Tin tức - bài viết` dự phòng cho /tin-tuc/<slug>). Biến `RT - content_group` trong GTM dùng cùng quy tắc.
- **lead_source** = utm_source gần nhất không phải direct (suy cả từ gclid/fbclid/referrer) → lần đầu → `(direct)`.
- **transaction_id** = `id` / `lead_id` Worker trả về nếu có, không thì UUID (Google Ads loại trùng theo orderId).
- Không đẩy tên / email / SĐT thô vào dataLayer. SĐT chỉ ở dạng E.164 trong `user_data` cho Enhanced Conversions.
- **Trang cảm ơn `/cam-on` không bắn conversion** (không có `gtag('event','conversion')`); conversion Google Ads bắn
  theo `generate_lead` trong GTM.

### Traffic nội bộ

Mở site với `?no_track=1` → lưu `localStorage.no_track = 1` → mọi lần tải trang push `{ traffic_type: 'internal' }`
trước mọi sự kiện (GTM gắn vào Google tag để GA4 lọc) và tracker CMS **không gửi gì**. `?no_track=0` để gỡ.

### Đổi tên so với bản cũ (chưa có GTM nào dùng nên không ảnh hưởng)

| Cũ | Mới |
| --- | --- |
| `cta_click` / `value_nav` / `sticky_bar` (từ `data-track`) | `click_cta` (nhãn cũ nằm ở `cta_label`); gọi/Zalo trong thanh sticky → `click_call` / `click_zalo` |
| `click_call { phone }` | `click_call { cta_location }` |
| `click_outbound { link_url, link_domain }`, `click_email` | `click_cta { link_url, outbound: 'yes' }` |
| `popup_open { form_position }` | `popup_open { form_type, cta_location }` |
| `generate_lead { form_id, unit_type }` | `generate_lead { form_type, apartment_type, lead_source, transaction_id, user_data }` |
| `virtual_page_view { page_path, page_location, page_title }` | thêm `content_group` |
| `generate_lead` cả khi chưa cấu hình endpoint (dev) | chỉ khi endpoint trả thành công |

### Dashboard CMS (Supabase `collect`, `src/lib/cmsTracker.js`)

Một chỗ map duy nhất trong `track()` (`src/lib/analytics.js`), không bắn trùng:

| dataLayer | CMS `type` | `label` |
| --- | --- | --- |
| `virtual_page_view` | `pageview` (qua `cmsPageView(path)`) | — |
| `section_view` | `section_view` | section_id |
| `click_call` / `click_zalo` | `cta_click` | `click_call:floating`, `click_zalo:header`… |
| `click_cta` | `cta_click` | `click_cta:<cta_location>:<cta_label hoặc cta_text>` |
| `popup_open` | `cta_click` | `popup_open:<form_type>:<cta_location>` |
| `form_start` | `form_start` | form_type |
| `generate_lead` | `lead` | form_type |

Bộ đếm section riêng của tracker CMS tắt (`initCmsTracker({ sections: false })`) vì section_view đã gửi qua `track()`.
Heartbeat / leave giữ nguyên.

### Tải GTM trễ (không tăng LCP/TBT)

Giữ cơ chế cũ: GTM và `web-vitals` chỉ tải khi trang `load` xong và trình duyệt rảnh (`requestIdleCallback`, tối đa
3,5 giây) hoặc ngay lần tương tác đầu (pointerdown / keydown / scroll). `web-vitals` là chunk riêng (~7 KB), không
nằm trong bundle chính.

## GA4 – cấu hình trong Admin

**Custom definitions → custom dimension** (Event parameter phải gõ đúng):

| Tên hiển thị | Scope | Event parameter / User property |
| --- | --- | --- |
| Form type | Event | `form_type` |
| CTA location | Event | `cta_location` |
| CTA text | Event | `cta_text` |
| Link URL | Event | `link_url` |
| Outbound | Event | `outbound` |
| Section ID | Event | `section_id` |
| Apartment type | Event | `apartment_type` |
| Lead source | Event | `lead_source` |
| Percent scrolled | Event | `percent_scrolled` |
| Web vital name | Event | `metric_name` |
| Web vital rating | Event | `metric_rating` |
| Has lead | User | `has_lead` |

`content_group` là chiều có sẵn. **Custom metric**: `metric_value` (Event, Standard).
**Key events**: `generate_lead`, `click_call`, `click_zalo`. Data retention 14 tháng.
Phân biệt domain trong báo cáo: chiều có sẵn **Hostname** (hoặc stream riêng từng domain).

## Search Console & SEO theo domain

- Canonical, `og:url`, hreflang, sitemap.xml, robots.txt, llms.txt của mỗi bản build trỏ về **chính domain đó**
  (`VITE_SITE_URL` trong `site.env`). Vệ tinh đã có nội dung riêng → **không** canonical về domain chính, **không** noindex.
- Thẻ xác minh: `VITE_GSC_VERIFICATION` trong `site.env` (hoặc ô Google verification theo domain trong CMS, CMS thắng)
  → `src/seo/head.js` ghi `<meta name="google-site-verification">` vào HTML prerender của mọi trang.

## Nội dung riêng domain vệ tinh

- File: `sites/<domain>/content.json`, cùng shape lớp CMS `sites[host]`: `{ texts, seo }` (có thể thêm `lists`,
  `images`… như CMS). Chỉ đổi tiếng Việt; bản `/en` giữ như domain chính.
  - `texts["<khoá ui>"]`: chữ giao diện (`src/i18n/ui.js`) — tiêu đề section (`*.seo` = H2 chứa từ khoá, `*.title` =
    slogan hiển thị, `*.eyebrow`, đoạn dẫn), hero, bảng tính giá (`pc.*`), trang tin tức (`np.*`).
  - `texts["details.<đường dẫn>"]`: tiêu đề khối trang chi tiết (`src/data/details.js`, vd. `details.price.title`).
  - `seo["<route>"]`: `title`, `description`, `h1` (h1 dùng cho trang chủ đề `src/pages/Topic.jsx`).
- Thứ tự gộp khi build domain X: **CMS `sites[X]` > `sites/X/content.json` > CMS chung > mặc định trong code**
  (`src/cms/content.js`, `withSiteFile`). File được nạp lúc build qua module ảo `virtual:site-content`
  (`vite.config.js`) — chỉ file của domain đang build vào bundle, chạy cả build trình duyệt lẫn SSR/prerender.
- Kiểm tra trước khi build: `node scripts/check-site-content.mjs` (khoá tồn tại, độ dài ±15% / tiêu đề ±20%,
  chuỗi ≤ 15 ký tự ±3). Sau khi build: `node scripts/audit-headings.mjs` (bảng title/description/H1/H2/slogan/eyebrow
  mọi domain, báo lỗi nếu trùng giữa các domain).
- Không bịa số liệu: chỉ dùng dữ kiện đã có trong repo (vị trí, quy mô, giá 11/2026, phương thức thanh toán, mốc HĐMB/bàn giao).
