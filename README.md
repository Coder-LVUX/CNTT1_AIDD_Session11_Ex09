# CNTT1_AIDD_Session11_Ex09 — Dọn máy chủ mà không đổi hành vi

Bài tập Session 11 (`ex09/app`): viết test giữ hành vi (characterization tests) trước, kiểm chứng bằng mutation check, rồi tách phần xử lý API lịch đặt từ `server/index.js` sang `server/bookings.js` mà không đổi hành vi và không sửa test.

## Cấu trúc sau khi tách

- [`server/bookings.js`](server/bookings.js): xử lý toàn bộ API lịch đặt (`GET /api/bookings`, `POST /api/bookings`, `PATCH`/`POST /api/bookings/:id/cancel`) qua hàm `handleBookingsRequest`.
- [`server/index.js`](server/index.js): khởi tạo HTTP server, xử lý `/api/health`, `/api/rooms`, ủy quyền `/api/bookings*` sang `server/bookings.js`, fallback 404 và phục vụ frontend đã build.
- [`tests/bookings-characterization.test.js`](tests/bookings-characterization.test.js): 7 test giữ hành vi cho 4 nhóm hành vi API chưa được canh (commit riêng trước khi tách).

## Cách chạy

```bash
# Chạy toàn bộ test (dùng DB tạm, không đụng dữ liệu thật)
npm test

# Cài dependencies và build frontend
npm install
npm run build

# Chạy ứng dụng web (2 cửa sổ terminal)
npm run server   # Backend API ở cổng 5191
npm run dev      # Frontend Vite ở http://localhost:5190
```

## Tài liệu & bằng chứng nộp bài

- [`answers.md`](answers.md): Danh sách hành vi chưa được canh, kết quả làm hỏng từng chỗ, kết quả sau khi tách và bảng kiểm thử 3 màn hình web.
- [`ai-log.md`](ai-log.md): Nhật ký giao việc theo mẫu `templates/ai-log.md`.
- [`evidence/`](evidence/):
  - `01-baseline.txt`, `02-uncovered-mutation-still-green.txt`, `03-characterization-green.txt`, `04-mutation-checks.txt`, `05-after-extract.txt`
  - `web-01-dat-phong.png`, `web-02-phong-hop.png`, `web-03-lich-cua-toi.png`
