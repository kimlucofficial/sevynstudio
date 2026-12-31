# SEVYN STUDIO Bot

discord.js 14, Node.js 20 trở lên.

## 1. Tạo bot

1. Vào https://discord.com/developers/applications > **New Application**, đặt tên SEVYN.
2. Mục **Bot**: bấm **Reset Token** và lưu token. Không gửi token cho ai.
3. Cũng ở mục **Bot**, bật **Server Members Intent** và **Message Content Intent**.
4. Có thể dùng `assets/logo.png` làm avatar bot.
5. Mục **OAuth2 > URL Generator**: chọn `bot` và `applications.commands`, quyền `Administrator`. Mở link để mời bot.
6. **Server Settings > Roles**: kéo role của bot lên trên Support, Member, Customer, Gold, Diamond.

## 2. Chạy trên Railway

1. Đưa toàn bộ thư mục này lên một repo GitHub **mới** (để private).
2. Railway > **New Project > Deploy from GitHub repo**.
3. Tab **Variables**, thêm:
   - `DISCORD_TOKEN`: token của bot
   - `GUILD_ID`: chuột phải vào tên server > Copy Server ID (cần bật Developer Mode)
4. Gắn **Volume** cho service, mount path `/data`. Bot tự nhận thư mục này.
   Không gắn Volume thì giá, ticket và lịch sử gói mất mỗi lần deploy.
5. Log hiện `... đã chạy ở SEVYN STUDIO` là xong.

## 3. Setup kênh

1. **Tắt bot cũ trước**, nếu không hai bot sẽ cùng xử lý xác minh và ticket.
2. Gõ `/setup` trong kênh `staff-chat`.
3. Đọc bản xem trước và file `kenh-se-xoa.txt`.
4. Muốn giữ thêm kênh nào (ví dụ kênh Gold đang có file) thì chọn trong menu.
   Kênh trùng tên được dùng lại và giữ bài đăng, kênh không trùng vào khu LƯU TRỮ chỉ staff thấy.
5. Bấm **Chạy setup**, gõ `XOA HET`.

Chạy lại `/setup` bất cứ lúc nào, bot không tạo trùng kênh.

## Ai thấy gì

| Khu | Chưa xác minh | Member | Customer | Gold | Diamond | Support |
|---|---|---|---|---|---|---|
| xác-minh | Xem | Ẩn | Ẩn | Ẩn | Ẩn | Gửi |
| Thông tin, Discord, App giải trí, Free | Ẩn | Xem | Xem | Xem | Xem | Gửi |
| chat | Ẩn | Gửi | Gửi | Gửi | Gửi | Gửi |
| đánh-giá | Ẩn | Xem | Gửi | Gửi | Gửi | Gửi |
| Gold | Ẩn | Ẩn | Ẩn | Xem | Xem | Gửi |
| Diamond | Ẩn | Ẩn | Ẩn | Ẩn | Xem | Gửi |
| Staff | Ẩn | Ẩn | Ẩn | Ẩn | Ẩn | Gửi (kênh log chỉ xem) |
| Ticket | Ẩn | Chỉ ticket của mình | ← | ← | ← | Gửi |

## Lệnh

| Lệnh | Ai dùng | Việc |
|---|---|---|
| `/setup` | Admin | Xem trước rồi dựng lại kênh |
| `/dang-bang` | Admin | Đăng lại các bảng |
| `/noi-quy` | Admin | Sửa nội quy |
| `/sua-gia muc` | Support | Sửa giá, mỗi dòng `Tên gói \| Giá` |
| `/bang-gia [muc]` | Mọi người | Xem giá |
| `/ticket chuyen muc` | Support | Chuyển ticket sang mục, tag Support |
| `/ticket nhan` | Support | Nhận ticket |
| `/ticket them` / `bo` | Support | Thêm, bỏ người |
| `/ticket dong` | Support, chủ ticket | Đóng, lưu nội dung vào log-ticket |
| `/goi cap` / `thu-hoi` / `xem` | Support | Gói Customer, Gold, Diamond |
| `/duyet` | Support | Xác minh tay |
| `/dang` | Support | Đăng bài kèm file, ảnh, link |

Ticket có thông tin nhạy cảm: đóng bằng `/ticket dong luu-noi-dung:False` để không lưu nội dung chat.

## Chỉnh sửa

Tên kênh, sản phẩm, mục ticket, tên role đều ở `src/config.js`. Đổi `name`, không đổi `key`, rồi chạy lại `/setup`.

Font captcha: Archivo Black, giấy phép OFL (`assets/captcha-font-LICENSE.txt`).
