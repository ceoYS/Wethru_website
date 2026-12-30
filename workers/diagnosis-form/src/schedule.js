// 모든 날짜·시각은 한국 시간 문자열입니다. UTC 연산은 날짜의 요일·말일 계산에만 씁니다.
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DAY = 86400000;
const KST = 9 * 3600000;
const nowKst = () => new Date(Date.now() + KST).toISOString().slice(0, 16);
const validTime = value => typeof value === "string" && TIME.test(value);
const weekday = date => new Date(date + "T00:00:00Z").getUTCDay();

function validDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const value = new Date(date + "T00:00:00Z");
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === date;
}

export function validMonth(month, now = nowKst()) {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return false;
  const start = now.slice(0, 7);
  const end = String(Number(start.slice(0, 4)) + 1) + start.slice(4);
  return month >= start && month < end;
}

// 런타임이 제공하는 HMAC 검증으로 토큰을 비교합니다. 키와 서명은 요청 처리 후 남기지 않습니다.
export async function authorized(header, secret) {
  if (typeof secret !== "string" || !/^[A-Za-z0-9_-]{32,256}$/.test(secret)) return false;
  if (!header || !/^Bearer [A-Za-z0-9_-]{32,256}$/.test(header)) return false;
  const encode = new TextEncoder();
  const key = await crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  const signature = await crypto.subtle.sign("HMAC", key, encode.encode(secret));
  return crypto.subtle.verify("HMAC", key, signature, encode.encode(header.slice(7)));
}

export function invalidChange(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "action";
  const hasExtra = names => Object.keys(data).some(key => key !== "action" && !names.includes(key));
  const now = nowKst();
  switch (data.action) {
    case "template":
      if (hasExtra(["weekly"]) || !Array.isArray(data.weekly) || data.weekly.length !== 7) return "weekly";
      for (const times of data.weekly) {
        if (!Array.isArray(times) || times.length > 96 || times.some(time => !validTime(time)) ||
            new Set(times).size !== times.length) return "weekly";
      }
      break;
    case "slot":
      if (hasExtra(["date", "time", "status"])) return "action";
      if (!validDate(data.date) || !validMonth(data.date.slice(0, 7), now)) return "date";
      if (!validTime(data.time) || data.date + "T" + data.time <= now) return "time";
      if (!["available", "closed", "default"].includes(data.status)) return "status";
      break;
    case "vacation":
      if (hasExtra(["from", "to", "closed"])) return "action";
      if (!validDate(data.from) || data.from < now.slice(0, 10) || !validMonth(data.from.slice(0, 7), now)) return "from";
      if (!validDate(data.to) || data.to < data.from || Date.parse(data.to) - Date.parse(data.from) >= 366 * DAY) return "to";
      if (typeof data.closed !== "boolean") return "closed";
      break;
    default: return "action";
  }
  return null;
}

function changes(db, data) {
  if (!data) return [];
  if (data.action === "template") {
    return [
      db.prepare("DELETE FROM schedule_weekly"),
      db.prepare(`INSERT INTO schedule_weekly (weekday, time)
        SELECT days.key, times.value FROM json_each(?) days JOIN json_each(days.value) times`)
        .bind(JSON.stringify(data.weekly)),
    ];
  }
  if (data.action === "vacation") {
    if (!data.closed) return [db.prepare("DELETE FROM schedule_closed_dates WHERE date BETWEEN ? AND ?").bind(data.from, data.to)];
    return [db.prepare(`WITH RECURSIVE days(d) AS (
          SELECT ? UNION ALL SELECT date(d, '+1 day') FROM days WHERE d < ?
        ) INSERT OR IGNORE INTO schedule_closed_dates(date) SELECT d FROM days`).bind(data.from, data.to)];
  }
  const { date, time, status } = data;
  if (status === "default") {
    return [db.prepare("DELETE FROM schedule_overrides WHERE date = ? AND time = ?").bind(date, time)];
  }
  // 공개한 적 없는 시간을 마감으로 추가할 수 없습니다.
  return [db.prepare(`INSERT INTO schedule_overrides(date, time, status)
    SELECT ?, ?, ? WHERE ? = 'available'
      OR EXISTS (SELECT 1 FROM schedule_weekly WHERE weekday = ? AND time = ?)
      OR EXISTS (SELECT 1 FROM schedule_overrides WHERE date = ? AND time = ?)
    ON CONFLICT(date, time) DO UPDATE SET status = excluded.status`)
    .bind(date, time, status, status, weekday(date), time, date, time)];
}

// 수정과 조회를 한 번의 D1 트랜잭션으로 묶어 요일 변경 도중의 빈 상태를 노출하지 않습니다.
export async function schedule(db, month, admin = false, data = null, day = null) {
  const [year, number] = month.split("-").map(Number);
  const start = day || month + "-01";
  const end = day || month + "-" + new Date(Date.UTC(year, number, 0)).getUTCDate();
  const result = await db.batch([
    ...changes(db, data),
    db.prepare("SELECT weekday, time FROM schedule_weekly ORDER BY weekday, time"),
    db.prepare("SELECT date, time, status FROM schedule_overrides WHERE date BETWEEN ? AND ? ORDER BY date, time").bind(start, end),
    db.prepare("SELECT date FROM schedule_closed_dates WHERE date BETWEEN ? AND ? ORDER BY date").bind(start, end),
  ]);
  if (result.some(row => !row.success)) throw new Error("schedule");
  if (data?.action === "slot" && data.status === "closed" && result[0].meta.changes === 0) return null;
  const [template, exceptions, vacation] = result.slice(-3);
  const weekly = Array.from({ length: 7 }, () => []);
  for (const { weekday, time } of template.results) weekly[weekday].push(time);
  const overrides = exceptions.results;
  const closedDates = vacation.results.map(row => row.date);
  const byDate = new Map();
  for (const { date, time, status } of overrides) {
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push([time, status]);
  }
  const now = nowKst();
  const slots = [];
  for (let stamp = Date.parse(start); stamp <= Date.parse(end); stamp += DAY) {
    const date = new Date(stamp).toISOString().slice(0, 10);
    const times = new Map(weekly[weekday(date)].map(time => [time, "available"]));
    for (const [time, status] of byDate.get(date) || []) times.set(time, status);
    for (const time of [...times.keys()].sort()) {
      const closed = date + "T" + time <= now || closedDates.includes(date);
      slots.push({ date, time, status: closed ? "closed" : times.get(time) });
    }
  }
  return admin ? { month, slots, weekly, overrides, closedDates } : { month, slots };
}

export async function checkPreferredSlot(db, value) {
  if (typeof value !== "string" || value.length !== 16 || value[10] !== "T" ||
      !validDate(value.slice(0, 10)) || !validTime(value.slice(11))) return 400;
  const month = value.slice(0, 7);
  if (value <= nowKst() || !validMonth(month)) return 409;
  try {
    const { slots } = await schedule(db, month, false, null, value.slice(0, 10));
    return slots.some(slot => slot.time === value.slice(11) && slot.status === "available") ? 200 : 409;
  } catch {
    return 503;
  }
}
