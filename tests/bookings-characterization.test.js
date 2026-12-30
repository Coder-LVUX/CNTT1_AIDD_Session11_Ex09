import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {addDaysISO} from '../src/date.js';
import {startTestServer} from './support/app-server.js';

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

const getTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

test('hành vi 1: GET /api/bookings?owner=Nam chỉ trả lịch của Nam kèm roomName', async () => {
  const response = await app.api('/api/bookings?owner=Nam');
  assert.equal(response.status, 200);
  assert.ok(response.body.length >= 2);
  assert.ok(response.body.every((item) => item.owner === 'Nam'));
  assert.ok(response.body.every((item) => typeof item.roomName === 'string' && item.roomName.length > 0));
  assert.equal(response.body.some((item) => item.title === 'Phỏng vấn'), false);
});

test('hành vi 2a: chuỗi lặp trùng một phần với skipConflicts=true chỉ tạo các tuần còn trống', async () => {
  assert.equal((await app.book({roomId: 2, date: '2099-07-13', title: 'Chặn giữa'})).status, 201);
  const response = await app.book({
    roomId: 2,
    date: '2099-07-06',
    title: 'Chuỗi bỏ qua tuần trùng',
    repeatWeekly: true,
    weeks: 3,
    skipConflicts: true,
  });
  assert.equal(response.status, 201);
  assert.equal(response.body.createdCount, 2);
  assert.deepEqual(response.body.dates, ['2099-07-06', '2099-07-20']);
  assert.ok(typeof response.body.seriesId === 'string' && response.body.seriesId.length > 0);
  const all = await app.listBookings();
  assert.equal(all.filter((item) => item.title === 'Chặn giữa').length, 1);
  assert.equal(all.filter((item) => item.title === 'Chuỗi bỏ qua tuần trùng').length, 2);
});

test('hành vi 2b: chuỗi lặp trùng toàn bộ tuần trả 409 không có partialConflict', async () => {
  assert.equal((await app.book({roomId: 2, date: '2099-08-03', title: 'Chặn đủ 1'})).status, 201);
  assert.equal((await app.book({roomId: 2, date: '2099-08-10', title: 'Chặn đủ 2'})).status, 201);
  const response = await app.book({
    roomId: 2,
    date: '2099-08-03',
    title: 'Chuỗi trùng toàn bộ',
    repeatWeekly: true,
    weeks: 2,
  });
  assert.equal(response.status, 409);
  assert.equal(response.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
  assert.equal(response.body.partialConflict, undefined);
});

test('hành vi 3a: số tuần lặp ngoài khoảng 2..12 bị từ chối 400 và không lưu', async () => {
  const low = await app.book({roomId: 2, date: '2099-09-07', title: 'Tuần thấp', repeatWeekly: true, weeks: 1});
  assert.equal(low.status, 400);
  assert.equal(low.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');

  const high = await app.book({roomId: 2, date: '2099-09-14', title: 'Tuần cao', repeatWeekly: true, weeks: 13});
  assert.equal(high.status, 400);
  assert.equal(high.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');

  const all = await app.listBookings();
  assert.equal(all.filter((item) => item.title === 'Tuần thấp' || item.title === 'Tuần cao').length, 0);
});

test('hành vi 3b: khung giờ của lịch đã hủy được phép đặt lại', async () => {
  assert.equal((await app.book({roomId: 2, date: '2099-09-01', title: 'Đặt lần 1'})).status, 201);
  const first = (await app.listBookings()).find((item) => item.title === 'Đặt lần 1');
  assert.equal((await app.api(`/api/bookings/${first.id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);
  const rebook = await app.book({roomId: 2, date: '2099-09-01', title: 'Đặt lần 2'});
  assert.equal(rebook.status, 201);
});

test('hành vi 4a: hủy các buổi còn lại ở tuần 2 chỉ hủy tuần 2 và tuần 3', async () => {
  const createRes = await app.book({
    roomId: 2,
    date: '2099-10-05',
    title: 'Chuỗi tương lai',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(createRes.status, 201);
  const series = (await app.listBookings())
    .filter((item) => item.title === 'Chuỗi tương lai')
    .sort((a, b) => a.date.localeCompare(b.date));
  assert.equal(series.length, 3);

  const cancelRes = await app.api(`/api/bookings/${series[1].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 200);
  assert.deepEqual(cancelRes.body.cancelledIds, [series[1].id, series[2].id]);

  const after = (await app.listBookings())
    .filter((item) => item.title === 'Chuỗi tương lai')
    .sort((a, b) => a.date.localeCompare(b.date));
  assert.equal(after[0].status, 'booked');
  assert.equal(after[1].status, 'cancelled');
  assert.equal(after[2].status, 'cancelled');
});

test('hành vi 4b: hủy các buổi còn lại trên chuỗi hỗn hợp chỉ hủy buổi chưa bắt đầu', async () => {
  const startDate = addDaysISO(getTodayISO(), -8);
  const createRes = await app.book({
    roomId: 2,
    date: startDate,
    startTime: '11:00',
    endTime: '12:00',
    title: 'Chuỗi hỗn hợp',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(createRes.status, 201);
  const series = (await app.listBookings())
    .filter((item) => item.title === 'Chuỗi hỗn hợp')
    .sort((a, b) => a.date.localeCompare(b.date));
  assert.equal(series.length, 3);

  const cancelRes = await app.api(`/api/bookings/${series[0].id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 200);
  assert.deepEqual(cancelRes.body.cancelledIds, [series[2].id]);

  const after = (await app.listBookings())
    .filter((item) => item.title === 'Chuỗi hỗn hợp')
    .sort((a, b) => a.date.localeCompare(b.date));
  assert.equal(after[0].status, 'booked');
  assert.equal(after[1].status, 'booked');
  assert.equal(after[2].status, 'cancelled');
});
