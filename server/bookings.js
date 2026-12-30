import {randomUUID} from 'node:crypto';
import {generateWeeklyDates} from '../src/date.js';
import {db} from './db.js';

const getCurrentLocalDateTime = (now = new Date()) => {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}`,
  };
};

const isBookingNotStarted = (booking, current = getCurrentLocalDateTime()) =>
  booking.date > current.date || (booking.date === current.date && booking.startTime > current.time);

const readRequestBody = async (request) => {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw;
};

const handleListBookings = (url, response, send) => {
  const owner = url.searchParams.get('owner');
  const baseQuery = `
    SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title, b.date,
           b.start_time AS startTime, b.end_time AS endTime, b.status, b.series_id AS seriesId
    FROM bookings b
    JOIN rooms r ON r.id = b.room_id
  `;
  const rows = owner
    ? db.prepare(`${baseQuery} WHERE b.owner = ? ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all(owner)
    : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all();
  send(response, 200, rows);
};

const handleCreateBooking = async (request, response, send) => {
  const raw = await readRequestBody(request);
  const {
    roomId,
    owner,
    title,
    date,
    startTime,
    endTime,
    repeatWeekly = false,
    weeks,
    skipConflicts = false,
  } = JSON.parse(raw);

  const isValidDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
  if (!roomId || !owner || !title || !isValidDate || !startTime || !endTime || endTime <= startTime) {
    send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    return;
  }

  const clashStmt = db.prepare(
    "SELECT id FROM bookings WHERE room_id = ? AND date = ? AND status = 'booked' AND start_time < ? AND end_time > ?",
  );

  if (!repeatWeekly) {
    const clash = clashStmt.get(roomId, date, endTime, startTime);
    if (clash) {
      send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
      return;
    }
    db.prepare("INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?, 'booked')").run(
      roomId, owner, title, date, startTime, endTime,
    );
    send(response, 201, {ok: true});
    return;
  }

  if (!Number.isInteger(weeks) || weeks < 2 || weeks > 12) {
    send(response, 400, {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'});
    return;
  }

  const candidateDates = generateWeeklyDates(date, weeks);
  const conflictDates = [];
  const availableDates = [];
  for (const candidateDate of candidateDates) {
    if (clashStmt.get(roomId, candidateDate, endTime, startTime)) {
      conflictDates.push(candidateDate);
    } else {
      availableDates.push(candidateDate);
    }
  }

  if (availableDates.length === 0) {
    send(response, 409, {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'});
    return;
  }

  if (conflictDates.length > 0 && !skipConflicts) {
    send(response, 409, {
      error: 'Một số tuần đã có lịch đặt',
      partialConflict: true,
      conflictDates,
      availableDates,
    });
    return;
  }

  const seriesId = randomUUID();
  const insertStmt = db.prepare(
    "INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status, series_id) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)",
  );
  db.exec('BEGIN');
  try {
    for (const availableDate of availableDates) {
      insertStmt.run(roomId, owner, title, availableDate, startTime, endTime, seriesId);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  send(response, 201, {
    ok: true,
    createdCount: availableDates.length,
    seriesId,
    dates: availableDates,
  });
};

const handleCancelBooking = async (bookingId, request, response, send) => {
  const raw = await readRequestBody(request);
  let scope = 'single';
  if (raw.trim()) {
    const parsed = JSON.parse(raw);
    if (parsed?.scope === 'following') scope = 'following';
  }

  const existing = db
    .prepare('SELECT id, status, series_id AS seriesId, date, start_time AS startTime FROM bookings WHERE id = ?')
    .get(bookingId);
  if (!existing) {
    send(response, 404, {error: 'Không tìm thấy lịch đặt'});
    return;
  }

  const current = getCurrentLocalDateTime();
  let cancelledIds = [];
  if (scope === 'following' && existing.seriesId) {
    const candidates = db
      .prepare(
        "SELECT id, date, start_time AS startTime FROM bookings WHERE series_id = ? AND date >= ? AND status = 'booked' ORDER BY date ASC, id ASC",
      )
      .all(existing.seriesId, existing.date);
    cancelledIds = candidates.filter((row) => isBookingNotStarted(row, current)).map((row) => row.id);
    if (candidates.length > 0 && cancelledIds.length === 0) {
      send(response, 409, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
      return;
    }
    if (cancelledIds.length > 0) {
      const placeholders = cancelledIds.map(() => '?').join(', ');
      db.prepare(`UPDATE bookings SET status = 'cancelled' WHERE id IN (${placeholders})`).run(...cancelledIds);
    }
  } else {
    if (!isBookingNotStarted(existing, current)) {
      send(response, 409, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
      return;
    }
    if (existing.status === 'booked') {
      db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(bookingId);
      cancelledIds = [bookingId];
    }
  }

  send(response, 200, {ok: true, id: bookingId, status: 'cancelled', cancelledIds});
};

export async function handleBookingsRequest(request, response, url, send) {
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    handleListBookings(url, response, send);
    return true;
  }

  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    await handleCreateBooking(request, response, send);
    return true;
  }

  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if ((request.method === 'PATCH' || request.method === 'POST') && cancelMatch) {
    await handleCancelBooking(Number(cancelMatch[1]), request, response, send);
    return true;
  }

  return false;
}
