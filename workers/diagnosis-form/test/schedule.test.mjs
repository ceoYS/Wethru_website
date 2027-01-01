import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createDiagnosisDb, createScheduleDb } from "./d1.mjs";

const origin = "https://site.example";
const month = "2026-12";
const day = "2026-12-31";
const time = "20:30";
const weekly = [[], [], [], ["19:30", "19:31"], [time], ["09:00"], []];
const template = { action: "template", weekly };
const exception = { action: "slot", date: day, time, status: "closed" };
const vacation = { action: "vacation", from: day, to: "2027-01-01", closed: true };
const form = { org: "테스트 업체", contactMethod: "kakao", contact: "test_shop", concern: "방문 문의", consent: true };
const slot = (date, time, status) => ({ date, time, status });

function setup(t) {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-30T10:30:00Z") });
  const db = createScheduleDb();
  t.after(() => db.close());
  const sent = [];
  const token = crypto.randomUUID();
  const env = {
    DIAGNOSIS_DB: createDiagnosisDb(),
    SCHEDULE_DB: db, SCHEDULE_ADMIN_TOKEN: token, SCHEDULE_ADMIN_ORIGINS: origin,
    ALLOWED_ORIGINS: origin + ",https://*.preview.example",
    EMAIL: { send: async mail => sent.push(mail) }, MAIL_TO: "owner@example.org", MAIL_FROM: "sender@example.org",
  };
  async function request(path, { body, method = body ? "POST" : "GET", auth, site = origin, type = "application/json" } = {}) {
    const headers = { "Content-Type": type };
    if (site) headers.Origin = site;
    if (auth) headers.Authorization = "Bearer " + auth;
    return worker.fetch(new Request("https://worker.example" + path, {
      method, headers, body: typeof body === "string" ? body : JSON.stringify(body),
    }), env, { waitUntil: () => {} });
  }
  const admin = (body, m = month) => request("/admin/schedule?month=" + m, { body, auth: token });
  const read = (m = month) => request("/schedule?month=" + m);
  const send = (preferredSlot, extra) => request("/", { body: { ...form, preferredSlot, ...extra } });
  return { env, token, sent, request, admin, read, send };
}

test("빈 달은 시간 없이 시작하고 공개 응답에 기본 규칙과 마감 사유를 싣지 않는다", async t => {
  const { read, admin } = setup(t);
  const empty = await read();
  assert.equal(empty.status, 200);
  assert.equal(empty.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await empty.json(), { ok: true, month, slots: [] });
  await admin(vacation);
  assert.deepEqual(await (await read()).json(), { ok: true, month, slots: [] });
  await admin(template);
  const exposed = await (await read()).json();
  assert.deepEqual(Object.keys(exposed).sort(), ["month", "ok", "slots"]);
  assert.ok(exposed.slots.every(x => Object.keys(x).sort().join() === "date,status,time"));
  assert.deepEqual(exposed.slots.at(-1), slot(day, time, "closed"));
});

test("관리 조회와 변경은 인증 없거나 잘못된 토큰, Secret 미설정일 때 401로 막는다", async t => {
  const { request, env, token, read } = setup(t);
  for (const body of [undefined, template]) {
    for (const auth of [undefined, crypto.randomUUID(), token.slice(1)]) {
      const response = await request("/admin/schedule?month=" + month, { body, auth });
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.deepEqual(await response.json(), { ok: false, error: "authorization" });
    }
  }
  delete env.SCHEDULE_ADMIN_TOKEN;
  assert.equal((await request("/admin/schedule?month=" + month, { auth: token, body: template })).status, 401);
  assert.deepEqual((await (await read()).json()).slots, []);
});

test("관리 CORS는 명시한 주소만 허용하고 공개 조회와 일반 신청의 제한을 분리한다", async t => {
  const { request, token, env, read, send } = setup(t);
  const path = "/admin/schedule?month=" + month;
  const preflight = await request(path, { method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.match(preflight.headers.get("Access-Control-Allow-Headers"), /Authorization/);
  for (const site of ["https://x.preview.example", "https://site.example.evil", "null", null]) {
    const response = await request(path, { site, auth: token, body: template });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal((await request("/schedule?month=" + month, { site: "https://x.preview.example" })).status, 200);
  assert.equal((await request("/schedule?month=" + month, { body: template })).status, 405);
  env.SCHEDULE_LIMITER = { limit: async () => ({ success: false }) };
  assert.equal((await read()).status, 429);
  assert.equal((await send()).status, 200);
});

test("한국 시간의 현재 분과 과거는 마감이며, 달력은 이번 달부터 열두 달이다", async t => {
  const { admin, read } = setup(t);
  const saved = await (await admin(template)).json();
  assert.deepEqual(saved.weekly, weekly);
  assert.deepEqual(saved.slots.filter(x => x.date === "2026-12-30"), [
    slot("2026-12-30", "19:30", "closed"), slot("2026-12-30", "19:31", "available"),
  ]);
  assert.equal((await read("2027-11")).status, 200);
  for (const m of ["2026-11", "2027-12", "2026-13", "2027-1", "2027-01&month=2027-02"]) {
    assert.equal((await read(m)).status, 400);
  }
  t.mock.timers.tick(60000);
  assert.equal((await (await read()).json()).slots.find(x => x.date === "2026-12-30" && x.time === "19:31").status, "closed");
  t.mock.timers.tick((28 * 60 + 29) * 60000);
  assert.equal((await read()).status, 400);
  assert.equal((await read("2027-01")).status, 200);
});

test("요일·날짜 예외·휴가의 우선순위, 연도 경계와 부분 해제를 보존한다", async t => {
  const { admin, read } = setup(t);
  await admin(template);
  assert.equal((await admin({ ...exception, time: "14:00" })).status, 400);
  await admin(exception);
  await admin({ ...exception, time: "19:00", status: "available" });
  const before = (await (await read()).json()).slots.filter(x => x.date === day);
  assert.deepEqual(before, [slot(day, "19:00", "available"), slot(day, time, "closed")]);
  const closed = await (await admin(vacation)).json();
  assert.deepEqual(closed.closedDates, [day]);
  assert.equal(closed.overrides.length, 2);
  assert.ok(closed.slots.filter(x => x.date === day).every(x => x.status === "closed"));
  assert.deepEqual((await (await read("2027-01")).json()).slots[0], slot("2027-01-01", "09:00", "closed"));
  await admin({ ...vacation, closed: false, to: day });
  assert.deepEqual((await (await read()).json()).slots.filter(x => x.date === day), before);
  assert.equal((await (await read("2027-01")).json()).slots[0].status, "closed");
  await admin({ ...exception, status: "default" });
  await admin({ ...exception, status: "default", time: "19:00" });
  assert.deepEqual((await (await read()).json()).slots.filter(x => x.date === day), [slot(day, time, "available")]);
});

test("윤년 2월 29일과 3월 1일에 걸친 기간을 정확히 적용한다", async t => {
  const { admin, read } = setup(t);
  t.mock.timers.setTime(Date.parse("2028-02-01T00:00:00+09:00"));
  const everyDay = Array.from({ length: 7 }, () => ["10:00"]);
  await admin({ action: "template", weekly: everyDay }, "2028-02");
  await admin({ ...vacation, from: "2028-02-29", to: "2028-03-01" }, "2028-02");
  const feb = (await (await read("2028-02")).json()).slots;
  assert.equal(feb.length, 29);
  assert.equal(feb.at(-1).status, "closed");
  assert.equal((await (await read("2028-03")).json()).slots[0].status, "closed");
});

test("일정 외 정보·잘못된 날짜·과거 시각·중복 시간·과도한 요청은 반영하지 않는다", async t => {
  const { admin, request, token } = setup(t);
  await admin(template);
  for (const body of [
    { ...template, memo: "기록하지 않음" }, { ...template, weekly: [[], []] },
    { ...template, weekly: [[], [], ["19:00", "19:00"], [], [], [], []] },
    { ...template, weekly: [[], [], ["24:00"], [], [], [], []] },
    { ...exception, date: "2027-02-29" }, { ...exception, date: "2026-12-30", time: "19:30" },
    { ...exception, date: "2026-12-29" }, { ...exception, time: "10:60" },
    { ...exception, status: "busy" }, { ...exception, status: "available", note: "저장 금지" },
    { ...vacation, from: "2026-12-29" }, { ...vacation, to: "2026-12-30" },
    { ...vacation, to: "2028-01-01" }, { ...vacation, closed: 1 }, { action: "delete" }, "{",
  ]) assert.equal((await admin(body)).status, 400);
  assert.equal((await admin("a".repeat(8193))).status, 413);
  assert.equal((await request("/admin/schedule?month=" + month, { body: template, auth: token, type: "text/plain" })).status, 415);
  const saved = await (await admin()).json();
  assert.deepEqual(saved.weekly, weekly);
  assert.deepEqual(saved.overrides, []);
  assert.deepEqual(saved.closedDates, []);
});

test("접수 직전에 다시 읽고 마감·미등록·과거·잘못된 일시를 차단한다", async t => {
  const { admin, read, send, sent } = setup(t);
  await admin(template);
  assert.equal((await (await read()).json()).slots.at(-1).status, "available");
  await admin(exception);
  for (const [value, expected] of [
    [day + "T" + time, 409], [day + "T12:30", 409], ["2026-12-30T19:30", 409],
    ["2027-12-02T20:30", 409], ["2027-02-29T20:30", 400], ["2026-12-31 20:30", 400],
    [day + "T20:30Z", 400], [day + "T24:00", 400], [null, 400], [[], 400],
  ]) {
    const response = await send(value);
    assert.equal(response.status, expected);
    assert.equal((await response.json()).field, "preferredSlot");
  }
  await admin({ ...exception, status: "available" });
  await admin(vacation);
  assert.equal((await send(day + "T" + time)).status, 409);
  assert.equal(sent.length, 0);
});

test("메일·카톡 희망 일시를 운영자에게만 전달하고 자동으로 점유하지 않는다", async t => {
  const { admin, read, send, sent } = setup(t);
  await admin(template);
  const preferred = day + "T" + time;
  assert.equal((await send(preferred)).status, 200);
  const warn = t.mock.method(console, "warn", () => {});
  assert.equal((await send(preferred, { contactMethod: "email", contact: undefined, email: "test@example.com" })).status, 200);
  warn.mock.restore();
  assert.equal(sent.length, 2);
  for (const mail of sent) {
    assert.match(mail.text, /희망 일시: 2026-12-31 20:30 \(한국 시간, 확인 후 안내\)/);
    assert.ok(!mail.subject.includes(day));
    assert.equal(mail.to, "owner@example.org");
  }
  assert.equal((await (await read()).json()).slots.at(-1).status, "available");
  assert.equal((await send()).status, 200);
  assert.doesNotMatch(sent[2].text, /희망 일시/);
});

test("D1 장애 땐 일정 신청만 보류하고 사유를 노출하지 않는다", async t => {
  const { env, admin, read, send, sent } = setup(t);
  for (const db of [undefined, { prepare() { throw new Error("private data"); } }]) {
    env.SCHEDULE_DB = db;
    for (const check of [read(), admin(), admin(template)]) {
      const response = await check;
      assert.equal(response.status, 503);
      assert.doesNotMatch(await response.text(), /private data/);
    }
    const response = await send(day + "T" + time);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { ok: false, error: "schedule_unavailable", field: "preferredSlot" });
  }
  assert.equal(sent.length, 0);
  assert.equal((await send()).status, 200);
});
