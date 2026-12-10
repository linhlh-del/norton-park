# Norton Park — reCAPTCHA + Worker → Rever + GA4/GTM: tiến độ và việc còn lại

Cập nhật: 10/12/2026. Áp dụng cho 5 domain: canho-nortonpark.vn, nortonpark-binhduong.vn, nortonparkhome.vn,
nortonparkliving.vn, nortonparkresidences.com.

## Đã xong

| Hạng mục | Chi tiết |
|---|---|
| Frontend (`norton-park`, nhánh `main`) | reCAPTCHA v3 + ô tick v2 trên form tư vấn, popup, form báo giá; lead chỉ gửi qua Worker; GA4 `generate_lead` có `lead_id`, `lead_ga_client_id`, `lead_ga_session_id`, `visitor_id`. Commit `aef871e`, `0aeb0be`. **Chưa push.** |
| Worker `norton-park-lead-worker` | Kiểm reCAPTCHA, chuyển lead sang Rever, chống ghi trùng theo `lead_id`. 19/19 test pass. **Đã deploy** (version `b001b5c9`). Lead hiện vẫn ghi Sheet + CMS như cũ. |
| Key reCAPTCHA (dùng chung Palm River) | Đã thêm 5 domain Norton vào cả key v3 và v2. |
| GA4 property 564490217 | Đã tạo 4 custom dimension: Lead ID, Visitor ID, GA Client ID, GA Session ID. |
| GTM | Container mới **GTM-P6JHRJ83** (account ldp-rever) đã publish version 3; `sites/canho-nortonpark.vn/site.env` đã trỏ sang. |
| Apps Script (Sheet "[NORTON PARK] Lead LDP") | Code mới **đã dán và lưu** (thêm 9 cột, tự thêm cột khi Sheet hết cột Z, bỏ qua lead_id trùng). **Chưa triển khai.** |

## Việc cần làm (theo thứ tự)

### 1. Thêm 3 secret cho Worker
Cloudflare → Workers & Pages → `norton-park-lead-worker` → Settings → Variables and Secrets → **+ Add variable** → Type **Secret**:

| Tên | Giá trị |
|---|---|
| `RECAPTCHA_SECRET_KEY` | Secret key reCAPTCHA **v3** của Palm River (site "Palm River MKT") |
| `RECAPTCHA_V2_SECRET_KEY` | Secret key reCAPTCHA **v2 checkbox** của Palm River |
| `REVER_INTAKE_KEY` | Key Lead Intake của Rever (giống Worker Palm River) |

Hoặc trong `be/norton-park-lead-worker` chạy `npx wrangler secret put <TÊN>` cho từng cái.

Kiểm tra: mở https://norton-park-lead-worker.linhlehong2208.workers.dev/health → phải thấy
`"recaptchaConfigured":true` và `"reverConfigured":true`.

### 2. Triển khai Apps Script (bằng tài khoản linhlh@rever.vn)
Tài khoản gmail cá nhân không có quyền Manage deployments, nên bước này phải làm bằng tài khoản chủ Sheet.

1. Mở Sheet "[NORTON PARK] Lead LDP" → Tiện ích mở rộng → Apps Script (code mới đã có sẵn, chỉ cần kiểm có dòng `insertColumnsAfter`).
2. **Triển khai → Quản lý triển khai** → chọn bản triển khai Web app đang dùng → biểu tượng **bút chì (Sửa)**.
3. Phiên bản: **Phiên bản mới** → **Triển khai**. *Không* tạo bản triển khai mới (URL `/exec` phải giữ nguyên, vì nó nằm trong secret `GOOGLE_SHEET_URL` của Worker).
4. Kiểm tra: gửi 1 lead thử → Sheet có thêm tiêu đề cột AA–AI (`lead_id` … `recaptcha_score`) và dòng lead mới.

### 3. Push code frontend
Trong `norton-park`: `git push origin main` (2 commit `aef871e`, `0aeb0be`).
Lưu ý: các file đang sửa dở của bạn (`index.html`, favicon, csv) chưa commit — không bị ảnh hưởng.

### 4. Build lại 5 domain trên VPS + cập nhật nginx
```bash
cd /var/www/nortonpark/src && git pull && npm ci && npm run build:release
cp deploy/nginx-nortonpark.conf /etc/nginx/sites-available/nortonpark
nginx -t && systemctl reload nginx
```
- `nginx-nortonpark.conf` mới trả 410 cho `/__rever_intake` (frontend không còn gọi Rever trực tiếp nữa; Worker gửi thay).
- Kiểm tra trên canho-nortonpark.vn: form có ô "Tôi không phải người máy", nút Gửi chỉ bật sau khi tick; View source / Tag Assistant thấy **GTM-P6JHRJ83**.

### 5. Bật bắt buộc reCAPTCHA
Sau khi bước 4 xong và gửi thử 1 lead thành công trên mỗi domain:
- `be/norton-park-lead-worker/wrangler.jsonc`: `"RECAPTCHA_REQUIRED": "true"` → `npx wrangler deploy`.
- `/health` phải báo `"recaptchaRequired":true`. Từ đây lead thiếu token (bot, bản cũ trong cache) bị chặn.

### 6. GA4 Key event (sau lead đầu tiên)
GA4 property 564490217 → Admin → Events → bấm ngôi sao ở `generate_lead` (sự kiện chỉ hiện khi đã có dữ liệu, thường sau vài giờ).

## Chưa làm / để sau
- 4 domain còn lại (binhduong, home, living, residences) vẫn dùng container GTM riêng như cũ. Muốn chuyển sang GTM-P6JHRJ83 thì điền `VITE_GTM_ID=GTM-P6JHRJ83` vào `sites/<domain>/site.env` rồi build lại (container đã có sẵn bảng GA4 ID theo hostname cho cả 5 domain).
- Nếu ai điền GTM ID trong CMS (head.gtmId), giá trị đó ghi đè `site.env`.
- Repo Worker `be/norton-park-lead-worker` chỉ là git cục bộ (chưa có remote).

## Kiểm tra nhanh sau khi xong
| Kiểm | Kỳ vọng |
|---|---|
| Gửi form trên canho-nortonpark.vn | Báo thành công; Sheet có dòng mới, cột `recaptcha_score` có điểm 0–1, `lead_id` có giá trị |
| Rever | Lead xuất hiện trên my.rever.vn (trùng số điện thoại vẫn tính là thành công) |
| GA4 Realtime | Có `generate_lead` kèm `lead_id` |
| Gửi lại cùng số điện thoại lần 2 | Vẫn được ghi (không chặn khách gửi nhiều lần), chỉ chặn bot |
