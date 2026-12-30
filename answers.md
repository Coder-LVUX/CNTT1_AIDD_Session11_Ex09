# Báo cáo bài tập Ex09 — Dọn máy chủ mà không đổi hành vi

## 1. Các hành vi API chưa được bộ test cũ canh

Trước khi viết thêm test, bộ test gốc `tests/booking-basics.test.js` chỉ có `9` test ([evidence/01-baseline.txt](evidence/01-baseline.txt)) và **chưa canh** các hành vi sau của các đường API trong `server/index.js`:

| STT | Đường API | Hành vi chưa được canh |
|---|---|---|
| 1 | `GET /api/bookings?owner=...` | Lọc danh sách lịch theo `owner`, trả kèm `roomName` và sắp xếp theo ngày/giờ. |
| 2 | `GET /api/rooms?date=...` | Trả kèm `bookedSlots` đúng ngày, bỏ qua các lịch đã `cancelled`. |
| 3 | `POST /api/bookings` (đặt lặp) | Tham số `skipConflicts: true` chỉ lưu các tuần trống, bỏ qua tuần trùng và trả `createdCount`, `seriesId`, `dates`. |
| 4 | `POST /api/bookings` (đặt lặp) | Khi tất cả các tuần đều trùng → trả `409` với `'Tất cả các tuần được chọn đều đã có lịch đặt'`, không có `partialConflict`. |
| 5 | `POST /api/bookings` (đặt lặp) | Kiểm tra `weeks` ngoài khoảng số nguyên `2..12` → trả `400`, không lưu gì. |
| 6 | `POST /api/bookings` | Khung giờ của một lịch đã hủy (`cancelled`) được mở lại để đặt mới (`201`). |
| 7 | `PATCH /api/bookings/:id/cancel` | `scope: 'following'` trên chuỗi tương lai chỉ hủy từ buổi chọn trở đi; trên chuỗi hỗn hợp quá khứ + tương lai chỉ hủy các buổi chưa bắt đầu. |
| 8 | `POST /api/bookings` | Thiếu `roomId`/`owner`/`title`, sai định dạng `date` (`YYYY-MM-DD`) → trả `400`. |
| 9 | `PATCH /api/bookings/:id/cancel` | Gọi `POST` (ngoài `PATCH`) tới `/api/bookings/:id/cancel`, hoặc hủy lịch đã bắt đầu khi tất cả buổi `following` đều đã qua → `409`. |

### Kiểm chứng 1 chỗ chưa được canh (làm hỏng trước khi viết test mới)
- Đã tạm bỏ lọc `WHERE b.owner = ?` trong `GET /api/bookings` của `server/index.js`.
- Chạy `npm test`: bộ test cũ vẫn **XANH `9/9` pass** ([evidence/02-uncovered-mutation-still-green.txt](evidence/02-uncovered-mutation-still-green.txt)).
- Điều này chứng minh nếu tách nhầm và làm mất lọc `owner`, bộ test gốc sẽ không hề phát hiện.

---

## 2. Test giữ hành vi đã bổ sung trước khi tách tệp

Tệp mới: `tests/bookings-characterization.test.js` (commit `ea5f26b`), bổ sung **7 test cho 4 nhóm hành vi** (vượt yêu cầu tối thiểu 3 hành vi).
Chạy ngay sau khi viết (chưa tách code): **`16 tests | 16 pass | 0 fail`** ([evidence/03-characterization-green.txt](evidence/03-characterization-green.txt)).

| Nhóm hành vi | Test mới đã viết | Cách làm hỏng để kiểm chứng | Kết quả khi làm hỏng ([evidence/04-mutation-checks.txt](evidence/04-mutation-checks.txt)) |
|---|---|---|---|
| **Hành vi 1:** Lọc `GET /api/bookings?owner=Nam` | `hành vi 1: GET /api/bookings?owner=Nam chỉ trả lịch của Nam kèm roomName` | Đổi `const rows = owner` thành `const rows = false` (bỏ lọc `owner`) | **ĐỎ** (`15 pass, 1 fail` — fail đúng `hành vi 1`) |
| **Hành vi 2:** `skipConflicts: true` & trùng toàn bộ tuần | `hành vi 2a` (tạo tuần còn trống), `hành vi 2b` (trùng toàn bộ trả `409` không có `partialConflict`) | Bỏ `&& !skipConflicts` trong điều kiện `if (conflictDates.length > 0 && !skipConflicts)` | **ĐỎ** (`15 pass, 1 fail` — fail đúng `hành vi 2a`) |
| **Hành vi 3:** Validate `weeks` (`2..12`) & đặt lại lịch đã hủy | `hành vi 3a` (`weeks = 1`, `weeks = 13` trả `400`), `hành vi 3b` (khung giờ đã hủy đặt lại được `201`) | Nới điều kiện `weeks < 2 \|\| weeks > 12` thành `weeks < 1 \|\| weeks > 20` | **ĐỎ** (`15 pass, 1 fail` — fail đúng `hành vi 3a`) |
| **Hành vi 4:** `scope: 'following'` | `hành vi 4a` (từ tuần 2 chỉ hủy tuần 2–3), `hành vi 4b` (chuỗi hỗn hợp chỉ hủy buổi chưa bắt đầu) | Bỏ lọc `isBookingNotStarted(row, current)` ở nhánh `following` | **ĐỎ** (`15 pass, 1 fail` — fail đúng `hành vi 4b`) |

Sau mỗi lần làm hỏng đều khôi phục ngay bằng `server/index.js` gốc rồi chạy lại xác nhận xanh `16/16`.

---

## 3. Kết quả sau khi tách `server/bookings.js`

Commit tách tệp: `5c969fc` (`refactor: tách xử lý API lịch đặt sang server/bookings.js`).
Bằng chứng đầy đủ: [evidence/05-after-extract.txt](evidence/05-after-extract.txt).

- Cấu trúc sau khi tách:
  - `server/bookings.js`: chứa `getCurrentLocalDateTime`, `isBookingNotStarted`, `readRequestBody`, `handleListBookings`, `handleCreateBooking`, `handleCancelBooking` và export `handleBookingsRequest(request, response, url, send)`.
  - `server/index.js`: chỉ còn phục vụ `/api/health`, `/api/rooms`, ủy quyền `/api/bookings*` sang `handleBookingsRequest`, fallback `/api/` 404 và static frontend.
- `npm test`: **`16 tests | 16 pass | 0 fail`**.
- `git diff --stat -- tests`: **trống**.
- `git diff ea5f26b -- tests`: **trống** (tệp test giữ nguyên 100%).

---

## 4. Kiểm thử đi qua 3 màn hình web sau khi tách

| Màn hình | Thao tác thực tế (`http://localhost:5190`) | Kết quả hiển thị | Ảnh chụp màn hình |
|---|---|---|---|
| **1. Đặt phòng** | Chọn `Phòng Sen`, nhập `Họp kiểm tra sau tách`, ngày `31/12/2026`, giờ `10:00`–`11:00`, bấm `Đặt phòng` | Hiện thông báo `Đã đặt phòng`, ngày hiển thị `31/12/2026` | [web-01-dat-phong.png](evidence/web-01-dat-phong.png) |
| **2. Phòng họp** | Chuyển tab `Phòng họp`, lọc ngày `31/12/2026` | `Phòng Sen` hiển thị `10:00–11:00 đã đặt`; `Phòng Trúc` và `Phòng Mai` hiển thị `Còn trống cả ngày` | [web-02-phong-hop.png](evidence/web-02-phong-hop.png) |
| **3. Lịch của tôi** | Chuyển tab `Lịch của tôi` | Chỉ hiện 3 lịch của `Nam` (không có lịch `Phỏng vấn` của `Hà`), có thẻ `Họp kiểm tra sau tách` (`31/12/2026 · 10:00–11:00`, `Đã đặt`) | [web-03-lich-cua-toi.png](evidence/web-03-lich-cua-toi.png) |
