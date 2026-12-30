# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 | `Giao agent liệt kê hành vi của các đường API mà bộ test chưa canh. Kiểm lại một chỗ bằng cách làm hỏng và thấy test vẫn xanh.` | Liệt kê 9 hành vi chưa được canh trong `answers.md`; tạm bỏ lọc `owner` ở `GET /api/bookings` và chạy `npm test`. | Xác nhận bộ test gốc vẫn xanh `9/9` (`evidence/02-uncovered-mutation-still-green.txt`), khôi phục `server/index.js` ngay. |
| 2 | `Giao viết thêm test cho ít nhất ba hành vi đó, trước khi tách. Chúng xanh ngay, nên làm hỏng từng chỗ để thấy đỏ. Commit.` | Tạo `tests/bookings-characterization.test.js` (7 test cho 4 nhóm hành vi), chạy `npm test` xanh ngay `16/16`, sau đó thử làm hỏng 4 chỗ (mỗi lần 1 chỗ) để thấy Đỏ và khôi phục. | Kiểm từng log trong `evidence/04-mutation-checks.txt`: cả 4 lần đều fail đúng test tương ứng (`15 pass, 1 fail`). Commit riêng tệp test (`ea5f26b`). |
| 3 | `Giao tách tệp, rồi dừng. Chạy npm test, xem git status và git diff --stat -- tests (phải trống).` | Tách toàn bộ handler `/api/bookings*` sang `server/bookings.js`, rút gọn `server/index.js` gọi `handleBookingsRequest`. | Chạy `npm test` (`16/16` pass), `git status`, `git diff --stat -- tests` và `git diff ea5f26b -- tests` đều trống (`evidence/05-after-extract.txt`). Commit (`5c969fc`). |
| 4 | `Mở web đi qua ba màn hình, chụp ảnh. Commit.` | Build frontend (`npm run build`), chạy server + Vite, đi qua 3 màn hình `Đặt phòng`, `Phòng họp`, `Lịch của tôi` trên Chrome headless và chụp 3 ảnh PNG. | Kiểm tra trực quan cả 3 ảnh PNG trong `evidence/`: đặt thành công, lọc phòng hiện đúng khung giờ đã đặt, `Lịch của tôi` chỉ hiện lịch của `Nam`. |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `npm test` | `tests 9, pass 9, fail 0` | Không có lỗi (`evidence/01-baseline.txt`) | `2d0e545` |
| Làm hỏng `owner` trước khi viết test mới | `npm test` | `tests 9, pass 9, fail 0` | Vẫn xanh dù đã mất lọc `owner` (`evidence/02-uncovered-mutation-still-green.txt`) | `2d0e545` |
| Sau khi thêm test giữ hành vi (chưa tách) | `npm test` | `tests 16, pass 16, fail 0` | Xanh ngay (`evidence/03-characterization-green.txt`) | `ea5f26b` |
| Sau khi tách `server/bookings.js` | `npm test` | `tests 16, pass 16, fail 0` | Không có lỗi, `git diff --stat -- tests` trống (`evidence/05-after-extract.txt`) | `5c969fc` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| **(Trước khi thêm test)** Bỏ lọc `owner` ở `GET /api/bookings` | Xanh (`9 pass, 0 fail` — `evidence/02-uncovered-mutation-still-green.txt`) | Chứng minh bộ test cũ bỏ lọt hành vi; khôi phục code và viết thêm test giữ hành vi trước khi tách. |
| **Mutation 1:** Đổi `const rows = owner` → `const rows = false` | Đỏ (`15 pass, 1 fail` — fail `hành vi 1`) | Khôi phục `server/index.js` về nguyên trạng (`evidence/04-mutation-checks.txt`). |
| **Mutation 2:** Bỏ `&& !skipConflicts` ở nhánh kiểm tra trùng một phần | Đỏ (`15 pass, 1 fail` — fail `hành vi 2a`) | Khôi phục `server/index.js` về nguyên trạng. |
| **Mutation 3:** Nới điều kiện `weeks` từ `2..12` sang `1..20` | Đỏ (`15 pass, 1 fail` — fail `hành vi 3a`) | Khôi phục `server/index.js` về nguyên trạng. |
| **Mutation 4:** Bỏ lọc `isBookingNotStarted(row, current)` ở nhánh `following` | Đỏ (`15 pass, 1 fail` — fail `hành vi 4b`) | Khôi phục `server/index.js` về nguyên trạng và chạy lại `npm test` (`16/16` pass). |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- **Lệch gì:** Ở lần đầu chạy script PowerShell gọi `node -e` để chạy 4 mutation, ký tự escape `\` trong template literal của Mutation 1 bị PowerShell xử lý sai khiến script dừng sớm (`Target not found`) trước khi ghi `evidence/04-mutation-checks.txt`.
- **Phát hiện bằng cách nào:** Đọc trực tiếp thông báo lỗi `Error: Target not found for: Mutation 1` từ terminal.
- **Đã xử lý và kiểm lại ra sao:** Đổi mẫu thay thế Mutation 1 sang chuỗi đơn giản `const rows = owner` → `const rows = false`, chạy lại thành công cả 4 mutation, xác nhận `evidence/04-mutation-checks.txt` ghi đủ 4 kết quả fail đúng mục tiêu và khôi phục `server/index.js` sạch sẽ.

## 5. Giải thích bằng lời của mình

- **Test nào canh quy tắc, nó gửi gì và mong gì?**
  - `hành vi 1`: gọi `GET /api/bookings?owner=Nam`, mong `200`, mọi phần tử đều thuộc `Nam`, có `roomName`, không lẫn lịch `Phỏng vấn` của `Hà`.
  - `hành vi 2a`: tạo lịch chặn ở tuần 2 rồi gửi `POST /api/bookings` lặp 3 tuần kèm `skipConflicts: true`, mong `201`, chỉ tạo 2 buổi tuần 1 & 3, không đè lịch tuần 2.
  - `hành vi 2b`: đặt trước đủ 2 tuần rồi gửi chuỗi lặp 2 tuần trùng toàn bộ, mong `409` với đúng câu lỗi và không có cờ `partialConflict`.
  - `hành vi 3a`: gửi `weeks: 1` và `weeks: 13`, mong đều bị từ chối `400` và không lưu dòng nào.
  - `hành vi 3b`: đặt rồi hủy lịch tương lai, sau đó đặt lại đúng khung giờ đó, mong `201`.
  - `hành vi 4a`: chuỗi 3 tuần tương lai, gọi `scope: 'following'` trên tuần 2, mong `200`, tuần 1 giữ `booked`, tuần 2 & 3 thành `cancelled`.
  - `hành vi 4b`: chuỗi 3 tuần (2 buổi đã qua, 1 buổi sắp tới tính theo ngày hiện tại), gọi `scope: 'following'` trên buổi 1, mong `200`, 2 buổi quá khứ giữ `booked`, chỉ buổi tương lai thành `cancelled`.
- **Bộ test còn chưa canh điều gì?**
  - `GET /api/rooms?date=...` (danh sách `bookedSlots` và loại bỏ lịch đã hủy).
  - Thiếu/sai định dạng trường đầu vào (`roomId`, `owner`, `title`, `date`) khi `POST /api/bookings`.
  - Gọi hủy lịch qua phương thức `POST` (ngoài `PATCH`) tới `/api/bookings/:id/cancel` và trường hợp chuỗi `following` mà mọi buổi đang `booked` đều đã bắt đầu/đã qua (`409`).
