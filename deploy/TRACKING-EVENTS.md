# Tài liệu Chi tiết Event Tracking — Norton Park (5 Domain)

> **Cập nhật:** 09/12/2026  
> **Phạm vi:** Hệ thống 5 domain Norton Park (repo `norton-park`): `canho-nortonpark.vn` (chính) & 4 domain vệ tinh (`nortonpark-binhduong.vn`, `nortonparkhome.vn`, `nortonparkliving.vn`, `nortonparkresidences.com`).  
> **Tài liệu cài đặt kỹ thuật & GTM JSON liên quan:** [TRACKING-SETUP.md](./TRACKING-SETUP.md) · [gtm-norton-park-import.json](./gtm-norton-park-import.json) · [norton-park-analytics-events.csv](./norton-park-analytics-events.csv)

---

## 1. Tổng quan kiến trúc đo lường & Danh sách 5 Property GA4

Hệ thống Norton Park vận hành **2 luồng đo lường song song** (độc lập, không làm trùng dữ liệu):

1. **Luồng chính — Marketing & Analytics (`dataLayer` → GTM → GA4 / Google Ads / Clarity):**
   - Code website (`src/lib/analytics.js`, `src/components/seo/Seo.jsx`, `src/lib/lead.js`) **chỉ đẩy sự kiện vào `window.dataLayer`**.
   - **Tài khoản GA4:** ReverTech (`77196470`) — mỗi domain có **1 GTM Container riêng + 1 GA4 Property riêng**:

   | # | Domain | Vai trò | GTM Container ID | GA4 Measurement ID | GA4 Property ID | Trạng thái GTM |
   |---|---|---|---|---|---|---|
   | 1 | `canho-nortonpark.vn` | Domain chính | `GTM-P6JHRJ83` | `G-1NKT0S2MY2` | `564490217` | **Version 3** (10 tag GA4 event + ID đối chiếu lead) |
   | 2 | `nortonpark-binhduong.vn` | Vệ tinh (Vị trí) | `GTM-PJJ2DRLT` | `G-7EHH3Y05HJ` | `564428275` | Version 1 (Đang nhận `page_view`, chờ import tag sự kiện) |
   | 3 | `nortonparkhome.vn` | Vệ tinh (Gia đình) | `GTM-54Q77G48` | `G-Z99J4TY20H` | `564500263` | Version 1 (Đang nhận `page_view`, chờ import tag sự kiện) |
   | 4 | `nortonparkliving.vn` | Vệ tinh (Sống xanh) | `GTM-5RMRFCB5` | `G-YT0EZ82974` | `564428276` | Version 1 (Đang nhận `page_view`, chờ import tag sự kiện) |
   | 5 | `nortonparkresidences.com` | Vệ tinh (Giá & ĐT) | `GTM-N3PVVXFS` | `G-FB3BTC9GQF` | `564449853` | Version 1 (Đang nhận `page_view`, chờ import tag sự kiện) |

   - **Bảo vệ & làm sạch dữ liệu:**
     - Trigger GTM khoá cứng theo `Page Hostname` khớp 5 domain trên (`localhost` / domain lạ không bắn dữ liệu).
     - **Lọc traffic nội bộ:** mở trang kèm `?no_track=1` lưu vào `localStorage` → đẩy `traffic_type = "internal"` lên `dataLayer` trước mọi sự kiện để GA4 lọc bỏ, đồng thời tắt hẳn luồng CMS Tracker (gỡ bằng `?no_track=0`).
     - Mọi event GA4 đều tự động gắn chiều có sẵn `content_group` (*Trang chủ / Tin tức - danh sách / Tin tức - bài viết / Cảm ơn / Khác*).

2. **Luồng phụ — Dashboard Realtime của CMS (`src/lib/cmsTracker.js`):**
   - Gửi trực tiếp bằng `sendBeacon` về Supabase Edge Function `collect` (không đi qua GTM/GA4) để hiển thị người đang online realtime, nguồn truy cập và số lượt click/lead theo từng domain (`site_host`) ngay trong `landing-cms`.

---

## 2. Bảng tổng hợp 10 Sự kiện chính trên Google Analytics 4 (GTM → GA4)

| # | Event trong `dataLayer` | Event hiển thị trên GA4 | Key Event (Chuyển đổi) | Tham số (Parameters) gửi kèm lên GA4 | Nguồn kích hoạt |
|---|---|---|---|---|---|
| 1 | `virtual_page_view` | **`page_view`** | Không | `page_location`, `page_path`, `page_title`, `content_group` | `src/components/seo/Seo.jsx` → `analytics.js` |
| 2 | `section_view` | **`section_view`** | Không | `section_id`, `content_group` | `src/lib/analytics.js` (IntersectionObserver) |
| 3 | *(GTM Scroll Depth)* | **`scroll`** | Không | `percent_scrolled` (`25`, `50`, `75`, `90`), `content_group` | Trigger GTM (25/50/75/90%) |
| 4 | `click_call` | **`click_call`** | **Có** | `cta_location`, `content_group` | `src/lib/analytics.js` (`a[href^="tel:"]`) |
| 5 | `click_zalo` | **`click_zalo`** | **Có** | `cta_location`, `content_group` | `src/lib/analytics.js` (`zalo.me` / `zalo.vn`) |
| 6 | `click_cta` | **`click_cta`** | Không | `cta_location`, `cta_text`, `cta_label`*, `link_url`, `outbound`, `content_group` | `src/lib/analytics.js` (mọi nút/link khác) |
| 7 | `popup_open` | **`popup_open`** | Không | `form_type`, `cta_location`, `content_group` | `src/components/popup/ContactPopup.jsx` |
| 8 | `form_start` | **`form_start`** | Không | `form_type`, `content_group` | `src/lib/analytics.js` (`focusin` / `input`) |
| 9 | `generate_lead` | **`generate_lead`** | **Có (+ Ads Conv)** | `form_type`, `apartment_type`, `lead_source`, `transaction_id`, `lead_id`*, `user_id`*, `visitor_id`*, `session_id`*, `ga_client_id`*, `content_group` + User Prop `has_lead=yes` | `src/lib/lead.js` → `src/lib/analytics.js` |
| 10 | `web_vitals` | **`web_vitals`** | Không | `metric_name`, `metric_value`, `metric_rating`, `metric_id` | `src/lib/analytics.js` (`web-vitals`) |

*(Các tham số đánh dấu `*` đã có sẵn trong `dataLayer`, có thể thêm biến DLV trong GTM nếu muốn đẩy thêm lên GA4).*

---

## 3. Chi tiết từng Sự kiện, Giá trị Tham số & Mục đích Phân tích

### 3.1. `page_view` (dataLayer: `virtual_page_view`)
- **Khi nào bắn:** Lần đầu tải trang và mỗi lần chuyển trang trong SPA (hỗ trợ cả tiếng Việt `/` và tiếng Anh `/en/...`).
- **Chống đếm trùng:**
  - `pageView()` trong `analytics.js` chặn bắn lặp cùng một `path`.
  - Tag khởi tạo Google tag trong GTM đặt `send_page_view = false`; trong GA4 Enhanced Measurement **TẮT** *Page changes based on browser history events*.
- **Các giá trị của `content_group`:**
  - `Trang chủ`: `/`, `/cau-chuyen`, `/ban-do`, `/dang-ky` (và bản `/en/...`).
  - `Tin tức - danh sách`: `/tin-tuc`, `/en/tin-tuc`.
  - `Tin tức - bài viết`: `/tin-tuc/<slug>` (dự phòng khi mở route bài chi tiết).
  - `Cảm ơn`: `/cam-on`, `/en/cam-on`.
  - `Khác`: các trang chuyên đề SEO (`/tong-quan`, `/vi-tri`, `/tien-ich`, `/mat-bang`, `/gia-ban`, `/chinh-sach-ban-hang`, `/chu-dau-tu`, `/tien-do`, `/hoi-dap`), công cụ `/bang-tinh-gia`, và trang `404`.

---

### 3.2. `section_view`
- **Khi nào bắn:** Khi một `<section id="...">` cấp ngoài trong `<main>` hiển thị **≥ 40%** diện tích (hoặc ≥ 40% chiều cao màn hình đối với section dài) liên tục trong **≥ 1 giây** (`1000ms`). Mỗi section chỉ bắn **1 lần duy nhất / trang**.
- **Danh sách đầy đủ giá trị `section_id`:**
  - **Trên Trang chủ (`/`) — 15 section theo thứ tự mặc định:**
    1. `hero` — Màn hình đầu (Hero)
    2. `design-story` — Câu chuyện kiến trúc
    3. `landscape-story` — Câu chuyện cảnh quan
    4. `story` — Tinh thần dự án (3 trạm sạc)
    5. `facts` — Tổng quan & số liệu dự án
    6. `location` — Vị trí tổng quan
    7. `position` — Bản đồ vị trí tương tác
    8. `lifestyle` — Hệ tiện ích (carousel)
    9. `blocks` — Phân khu B & C
    10. `residences` — Bộ sưu tập & Mặt bằng căn hộ
    11. `news` — Tin tức dự án
    12. `register` — Form đăng ký tư vấn
    13. `developer` — Chủ đầu tư Gamuda Land
    14. `calc` — Giới thiệu công cụ Bảng tính giá
    15. `faq` — Câu hỏi thường gặp
  - **Trên Trang Bảng tính giá (`/bang-tinh-gia`):**
    - `tool` — Công cụ chọn loại căn & layout tính giá
    - `quote` — Form nhận phiếu báo giá chi tiết
  - **Trên Trang Tin tức (`/tin-tuc`):**
    - `list` — Danh sách tin tức
- **Ứng dụng:** Đo tỷ lệ rơi khách (Drop-off) từ đầu trang xuống cuối trang, biết khách thực sự dừng lại đọc phần nào ≥ 1 giây trước khi mở popup hoặc gọi hotline.

---

### 3.3. `scroll` (GTM Scroll Depth)
- **Khi nào bắn:** Trigger Scroll Depth của GTM tự bắn ở các mốc cuộn dọc **`25`**, **`50`**, **`75`**, **`90`** (%).
- **Chống đếm trùng:** Trong GA4 Enhanced Measurement bắt buộc **TẮT** mục *Scrolls* (tránh bị đếm 2 lần ở mốc 90%).
- **Tham số:** `percent_scrolled` (`25` | `50` | `75` | `90`).

---

### 3.4. `click_call` *(Key Event)*
- **Khi nào bắn:** Khách bấm vào bất kỳ link gọi điện `a[href^="tel:"]` nào trên website (Hotline: `093 448 3138`).
- **Tham số `cta_location` (vị trí nút gọi):**
  - `floating`: Nút Gọi nổi bên phải màn hình Desktop **hoặc** nút Gọi trên thanh dính đáy màn hình Mobile (`ValueNav`).
  - `header`: Nút gọi trong menu Header.
  - `footer`: Số điện thoại dưới chân trang.
  - `form`: Số hotline trong khung thông tin cạnh form / trong popup.
  - `faq`, `tool`, `quote`, `register`, ...: Nút gọi nằm trực tiếp trong từng section.

---

### 3.5. `click_zalo` *(Key Event)*
- **Khi nào bắn:** Khách bấm vào bất kỳ link nào trỏ tới `zalo.me` hoặc `zalo.vn`.
- **Tham số `cta_location`:** `floating` (cụm nút nổi Desktop / thanh đáy Mobile), `footer`, `<section_id>`, ...

---

### 3.6. `click_cta`
- **Khi nào bắn:** Khách bấm vào bất kỳ `<a>`, `<button>`, `[role="button"]`, `[data-track]` nào **không phải** gọi điện (`tel:`), **không phải** Zalo, và **không phải** nút `submit` gửi form.
- **Tham số:**
  - `cta_location`:
    - `floating`: Cụm nút nổi bên phải Desktop / thanh đáy Mobile.
    - `value_nav`: Thanh điều hướng dọc bên mép trái màn hình Desktop.
    - `header` | `footer` | `form` | `<section_id>` (`hero`, `blocks`, `residences`, `calc`, `faq`, ...) | `other`.
  - `cta_text`: Chữ hiển thị trên nút / `aria-label` / `title` (tối đa 100 ký tự).
  - `cta_label` *(trong dataLayer)*: Mã cố định của nút (không đổi khi chuyển ngôn ngữ VI/EN), gồm:
    - `header_consult`, `hero_register`, `hero_explore`, `location_map`, `block_c_register`, `residences_register`, `residences_price`, `calc_open`, `calc_back_home`, `price_table_contact`, `faq_consult`, `faq_call`, `price`, `explore`, `detail_<slug>`, `m_<menu_key>`.
  - `link_url`: URL đích đã cắt bỏ query `?utm=...` (rỗng nếu là button mở popup hoặc anchor `#`).
  - `outbound`: `"yes"` (ra domain ngoài như Google Maps, Fanpage, Tour 360°) hoặc `"no"` (link nội bộ).

---

### 3.7. `popup_open`
- **Khi nào bắn:** Ngay khi Popup nhận tư vấn / bảng giá (`ContactPopup`) mở lên.
- **Tham số:**
  - `form_type`: Cho biết chính xác popup được mở từ nguồn nào (khớp 100% với cột `form_type` khi khách gửi form):
    - `popup_auto`: Tự động mở 1 lần/phiên sau khi khách cuộn qua hết section `facts` (Tổng quan) — lúc này `cta_location = "auto"`.
    - `popup_header`: Bấm nút **Tư vấn** trên Header Desktop.
    - `popup_mobile_menu`: Bấm nút **Tư vấn** trong menu Mobile.
    - `popup_floating_price`: Bấm nút **Bảng giá** nổi góc phải màn hình Desktop.
    - `popup_sticky_price`: Bấm nút **Bảng giá** trên thanh dính đáy Mobile.
    - `popup_block_c`: Bấm nút đăng ký ở phân khu C (`#blocks`).
    - `popup_price_table`: Bấm nhận báo giá từ bảng giá trang `/gia-ban`.
    - `popup_faq`: Bấm nút tư vấn ở mục Câu hỏi thường gặp (`#faq`).
  - `cta_location`: Vị trí nút vừa bấm trước khi popup mở (`header`, `floating`, `blocks`, `faq`, ..., hoặc `auto` nếu tự mở).

---

### 3.8. `form_start`
- **Khi nào bắn:** Lần đầu tiên khách thực sự click/focus hoặc gõ phím vào một ô nhập liệu (`input`, `select`, `textarea`) của form.
  - *Lưu ý thông minh:* Khi popup mở ra và tự động focus vào ô Họ tên (`data-auto-focus`), code **không** tính là `form_start` ngay mà chờ khách thực sự gõ ký tự đầu tiên hoặc bấm sang ô khác mới tính — tránh số liệu `form_start` ảo.
  - Trong GA4 Enhanced Measurement cần **TẮT** *Form interactions* để không bị GA4 bắn trùng `form_start` mặc định.
- **Tham số `form_type`:** `register` | `quote` | `popup_auto` | `popup_header` | `popup_mobile_menu` | `popup_floating_price` | `popup_sticky_price` | `popup_block_c` | `popup_price_table` | `popup_faq`.

---

### 3.9. `generate_lead` *(Key Event chính + Chuyển đổi Quảng cáo)*
- **Khi nào bắn:** **CHỈ bắn sau khi** `submitLead()` (`src/lib/lead.js`) gửi tới **Cloudflare Worker** (`POST .../lead`) thành công — Worker kiểm tra reCAPTCHA v3 + ô checkbox v2, ghi Sheet rồi gửi Rever Lead Intake (proxy `/__rever_intake` đã đóng) (và ô chống spam honeypot `website` trống).
- **Chống đếm trùng & Bảo mật PII:**
  - Trang `/cam-on` **KHÔNG** tự bắn conversion khi tải lại trang (F5 trang `/cam-on` không bị đếm trùng lead).
  - Không bao giờ đẩy Họ tên hay Email vào `dataLayer`. Số điện thoại chỉ đẩy ở chuẩn E.164 (`+84...`) trong `user_data.phone_number` phục vụ Google Ads Enhanced Conversions rồi bị xoá ngay (`dataLayer.push({ user_data: undefined })`).
- **Toàn bộ tham số của `generate_lead`:**
  - `form_type`:
    - `register`: Form đăng ký nhúng ở cuối trang chủ & cuối các trang chuyên đề (`/vi-tri`, `/tien-ich`, ...).
    - `quote`: Form nhận phiếu báo giá chi tiết trên trang `/bang-tinh-gia` (gửi kèm loại căn + mã Layout khách đang chọn).
    - `popup_header`, `popup_floating_price`, `popup_sticky_price`, `popup_auto`, `popup_mobile_menu`, `popup_block_c`, `popup_price_table`, `popup_faq`: Form trong Popup theo từng điểm mở.
  - `apartment_type`: Loại căn khách chọn (vd: `Studio`, `1PN`, `1PN+`, `2PN`, `2PN+`, `3PN`, `Duplex`, `Penthouse`, hoặc rỗng nếu gửi từ form `register` 2 trường).
  - `lead_source`: Nguồn mang khách về (`utm_source` gần nhất không phải direct → `utm_source` lần đầu → suy từ `gclid`/`fbclid`/`ttclid`/referrer → `(direct)`).
  - `transaction_id` & `lead_id`: Mã UUID duy nhất của lượt gửi lead — **khớp 1-1** với `custom_fields.lead_id` trên **My Rever**, dữ liệu gửi Worker, và Order ID trên Google Ads.
  - `user_id` & `visitor_id`: Định danh trình duyệt ẩn danh (`localStorage['cms_vid']`) — thống nhất xuyên suốt từ lúc vào trang giữa GA4, CMS Analytics và My Rever.
  - `session_id`: Mã phiên hiện tại (`sessionStorage['cms_sid']`, hết hạn sau 30 phút không tương tác).
  - `ga_client_id`: Mã Client ID gốc đọc từ cookie `_ga` (vd: `1247934161.1796785606`) để tra cứu trực tiếp trong **GA4 → Explore → User Explorer**.
  - *(User Property trên GA4)*: `has_lead = "yes"` (dùng để tạo tệp đối tượng loại trừ quảng cáo bám đuổi cho khách đã để lại SĐT).

---

### 3.10. `web_vitals`
- **Khi nào bắn:** Tự động đo tốc độ trải nghiệm thực tế của khách (RUM) qua thư viện `web-vitals` (nạp trễ sau khi trang rảnh để không ảnh hưởng tốc độ tải).
- **Tham số:**
  - `metric_name`: `LCP` (ms) | `INP` (ms) | `CLS` (nhân `1000` và làm tròn thành số nguyên, vd `0.04` → `40`).
  - `metric_value`: Giá trị số nguyên (đăng ký làm **Custom Metric** trên GA4).
  - `metric_rating`: `good` | `needs-improvement` | `poor`.
  - `metric_id`: ID lần đo.

---

### 3.11. Sự kiện phụ trong `dataLayer` (Tuỳ chọn mở rộng)
Ngoài 10 sự kiện GA4 chính ở trên, code còn đẩy sẵn vào `dataLayer` các sự kiện tương tác bản đồ vị trí (`#position`) để bạn có thể tạo thêm Trigger trong GTM bất cứ lúc nào nếu muốn phân tích sâu hành vi xem bản đồ:
- `locmap_<action>` kèm tham số `label` (bấm chọn điểm kết nối giao thông, đổi mốc thời gian di chuyển, lọc tiện ích ngoại khu).
- `attribution_ready`: đẩy bộ `ft_*` (first-touch 90 ngày) và `lt_*` (last non-direct touch) ngay khi vào trang.

---

## 4. Bảng Cấu hình Custom Definitions & Key Events trên GA4 Admin

Khi cài đặt mỗi Property GA4 (trong 5 Property của Norton Park), vào **Admin → Data display → Custom definitions** và khai báo đúng bảng sau:

### 4.1. Custom Dimensions (11 Event-scoped + 1 User-scoped, cộng thêm 2 tuỳ chọn định danh)

| # | Dimension Name (Tên hiển thị gợi ý) | Scope | Event Parameter / User Property | Trạng thái trên `canho-nortonpark.vn` (`564490217`) |
|---|---|---|---|---|
| 1 | `Form type` | Event | `form_type` | Đã tạo |
| 2 | `CTA location` | Event | `cta_location` | Đã tạo |
| 3 | `CTA text` | Event | `cta_text` | Đã tạo |
| 4 | `Link URL` | Event | `link_url` | Đã tạo |
| 5 | `Outbound` | Event | `outbound` | Đã tạo |
| 6 | `Section ID` | Event | `section_id` | Đã tạo |
| 7 | `Apartment type` | Event | `apartment_type` | Đã tạo |
| 8 | `Lead source` | Event | `lead_source` | Đã tạo |
| 9 | `Percent scrolled` | Event | `percent_scrolled` | Đã tạo |
| 10 | `Web vital name` | Event | `metric_name` | Đã tạo |
| 11 | `Web vital rating` | Event | `metric_rating` | Đã tạo |
| 12 | `Has lead` | **User** | `has_lead` | Đã tạo |
| 13 | *(Tuỳ chọn)* `Lead ID` | Event | `lead_id` | Có sẵn trong `dataLayer` (hoặc dùng chiều có sẵn `Transaction ID`) |
| 14 | *(Tuỳ chọn)* `Visitor ID` | Event | `visitor_id` | Có sẵn trong `dataLayer` |

*(Lưu ý: `content_group` và `transaction_id` là chiều có sẵn của GA4 nên không cần tạo Custom Dimension).*

### 4.2. Custom Metrics (1 chỉ số)
| Metric Name | Scope | Event Parameter | Unit of Measurement |
|---|---|---|---|
| `Web vital value` | Event | `metric_value` | Standard |

### 4.3. Key Events (Sự kiện chuyển đổi quan trọng) & Enhanced Measurement
- **Đánh dấu Key Event (Admin → Data display → Events / Key events):**
  1. **`generate_lead`** *(Chuyển đổi chính — Điền form thành công)*
  2. **`click_call`** *(Chuyển đổi liên hệ nóng — Bấm gọi Hotline)*
  3. **`click_zalo`** *(Chuyển đổi liên hệ nóng — Bấm mở chat Zalo)*
- **Tắt 3 mục trong GA4 Enhanced Measurement** *(Admin → Data streams → Web stream → Enhanced measurement)* để không bị đếm trùng với GTM:
  - **TẮT** *Page changes based on browser history events* (đã có `virtual_page_view`).
  - **TẮT** *Scrolls* (đã có GTM Scroll Depth 25/50/75/90%).
  - **TẮT** *Form interactions* (đã có `form_start` chống auto-focus từ code).

---

## 5. Gợi ý 4 Báo cáo Phễu (Funnel Exploration) trên GA4

Trong **GA4 → Explore → Funnel exploration**, bạn có thể dựng ngay 4 phễu đo hiệu quả:

1. **Phễu Popup Tư vấn / Bảng giá:**  
   `page_view` → `popup_open` → `form_start` → `generate_lead` *(Breakdown theo `Form type` để biết nút `popup_header`, `popup_floating_price`, `popup_sticky_price` hay `popup_auto` ra nhiều khách nhất)*.
2. **Phễu Đọc nội dung Trang chủ → Đăng ký:**  
   `page_view` (`content_group = Trang chủ`) → `section_view` (`facts`) → `section_view` (`residences`) → `section_view` (`register`) → `form_start` (`register`) → `generate_lead` (`register`).
3. **Phễu Công cụ Bảng tính giá (`/bang-tinh-gia`):**  
   `page_view` (`page_path` chứa `/bang-tinh-gia`) → `section_view` (`tool`) → `form_start` (`quote`) → `generate_lead` (`quote`) *(Breakdown theo `Apartment type` để xem loại căn nào được tính giá & xin báo giá nhiều nhất)*.
4. **Phễu Liên hệ nóng trên Mobile:**  
   `page_view` → `section_view` (bất kỳ) → `click_call` hoặc `click_zalo` *(Breakdown theo `CTA location = floating` để đo hiệu quả thanh liên hệ dính đáy màn hình)*.

---

## 6. Đối soát 1-1 giữa My Rever / Google Sheet và GA4

Mỗi khi có 1 lead mới đổ về **My Rever** (qua `/__rever_intake`) và **Google Sheet** (qua Worker), trong `custom_fields` của lead trên My Rever luôn lưu sẵn 4 mã:
- **`ga_client_id`**: Copy mã này vào **GA4 → Explore → User Explorer** → xem lại toàn bộ lịch sử khách đó vào từ quảng cáo nào, đọc những `section_id` nào, cuộn bao nhiêu %, mở trang `/bang-tinh-gia` hay `/vi-tri` trước khi điền số.
- **`lead_id`**: Trùng khớp 100% với trường **`Transaction ID`** của sự kiện `generate_lead` trên GA4.
- **`visitor_id`** & **`session_id`**: Trùng khớp 100% với bảng `cms_events` trên Supabase CMS và Custom Tag trên Microsoft Clarity.
