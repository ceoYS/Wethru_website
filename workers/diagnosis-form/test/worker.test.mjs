import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const URL_ = "https://wethru-diagnosis-form.example.workers.dev/";
const SITE = "https://wethru-v5-preview.pages.dev";
const VALID = {
  org: "○○인테리어 · 서울 상도동",
  contact: "010-0000-0000",
  concern: "견적만 묻고 연락이 끊기는 상담이 많아요",
  industry: "",
  blank: "",
  consent: true,
};

function makeEnv(overrides = {}) {
  const sent = [];
  return {
    sent,
    EMAIL: { send: async (message) => { sent.push(message); return { messageId: "test" }; } },
    MAIL_TO: "owner@example.com",
    MAIL_FROM: "diagnosis@wethru.com",
    ALLOWED_ORIGINS: `${SITE},https://*.wethru-v5-preview.pages.dev,https://wethru.com`,
    ...overrides,
  };
}

function post(body, { origin = SITE, type = "application/json", raw } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (type) headers["Content-Type"] = type;
  return new Request(URL_, { method: "POST", headers, body: raw ?? JSON.stringify(body) });
}

test("올바른 신청은 받는 주소 한 곳으로 메일을 보낸다", async () => {
  const env = makeEnv();
  const response = await worker.fetch(post(VALID), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(env.sent.length, 1);
  const mail = env.sent[0];
  assert.equal(mail.to, "owner@example.com");
  assert.deepEqual(mail.from, { email: "diagnosis@wethru.com", name: "위쓰루 진단 신청" });
  assert.match(mail.subject, /^\[무료 진단 신청\] .+ 접수$/);
  for (const value of [VALID.org, VALID.contact, VALID.concern]) assert.ok(!mail.subject.includes(value));
  assert.match(mail.text, /업체명·지역: ○○인테리어 · 서울 상도동/);
  assert.match(mail.text, /연락처: 010-0000-0000/);
  assert.match(mail.text, /가장 답답한 점: 견적만 묻고 연락이 끊기는 상담이 많아요/);
  assert.match(mail.text, /업종: \(적지 않음\)/);
  assert.match(mail.text, /개인정보 수집·이용 동의: 동의함/);
  assert.equal(mail.html, undefined);
  assert.equal(mail.replyTo, undefined);
});

test("허용하지 않은 사이트에서 온 요청은 거절한다", async () => {
  for (const origin of [
    "https://evil.example",
    "https://wethru-v5-preview.pages.dev.evil.example",
    "https://a.b.wethru-v5-preview.pages.dev",
    "http://wethru.com",
    "https://evilwethru.com",
    null,
  ]) {
    const env = makeEnv();
    const response = await worker.fetch(post(VALID, { origin }), env);
    assert.equal(response.status, 403, String(origin));
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
    assert.equal(env.sent.length, 0);
  }
});

test("Pages 미리보기 주소(앞 이름만 다른 주소)는 허용한다", async () => {
  const env = makeEnv();
  const origin = "https://85aed930.wethru-v5-preview.pages.dev";
  const response = await worker.fetch(post(VALID, { origin }), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  assert.match(env.sent[0].text, /신청 화면: https:\/\/85aed930\.wethru-v5-preview\.pages\.dev/);
});

test("사전 요청(OPTIONS)에 허용 헤더를 돌려준다", async () => {
  const ok = await worker.fetch(new Request(URL_, { method: "OPTIONS", headers: { Origin: SITE } }), makeEnv());
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.equal(ok.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");
  assert.equal(ok.headers.get("Access-Control-Allow-Headers"), "Content-Type");
  assert.equal(ok.headers.get("Vary"), "Origin");
  const blocked = await worker.fetch(new Request(URL_, { method: "OPTIONS", headers: { Origin: "https://evil.example" } }), makeEnv());
  assert.equal(blocked.status, 403);
});

test("POST가 아닌 요청과 JSON이 아닌 요청은 받지 않는다", async () => {
  const env = makeEnv();
  const get = await worker.fetch(new Request(URL_, { headers: { Origin: SITE } }), env);
  assert.equal(get.status, 405);
  const formPost = await worker.fetch(post(null, { type: "application/x-www-form-urlencoded", raw: "org=a" }), env);
  assert.equal(formPost.status, 415);
  const plain = await worker.fetch(post(null, { type: "text/plain", raw: JSON.stringify(VALID) }), env);
  assert.equal(plain.status, 415);
  assert.equal(env.sent.length, 0);
});

test("필수 칸이 비었거나 동의가 없으면 어느 칸인지 알려 준다", async () => {
  for (const [patch, field] of [
    [{ org: "   " }, "org"],
    [{ contact: "" }, "contact"],
    [{ concern: undefined }, "concern"],
    [{ consent: false }, "consent"],
    [{ consent: "true" }, "consent"],
    [{ org: 123 }, "org"],
  ]) {
    const env = makeEnv();
    const response = await worker.fetch(post({ ...VALID, ...patch }), env);
    assert.equal(response.status, 400, field);
    assert.deepEqual(await response.json(), { ok: false, error: "required", field });
    assert.equal(env.sent.length, 0);
  }
});

test("정해 둔 길이를 넘으면 거절한다", async () => {
  const env = makeEnv();
  const response = await worker.fetch(post({ ...VALID, concern: "가".repeat(181) }), env);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { ok: false, error: "too_long", field: "concern" });
  const edge = await worker.fetch(post({ ...VALID, concern: "가".repeat(180) }), env);
  assert.equal(edge.status, 200);
  assert.equal(env.sent.length, 1);
});

test("줄바꿈을 넣어도 메일 제목과 본문 줄이 깨지지 않는다", async () => {
  const env = makeEnv();
  const response = await worker.fetch(
    post({ ...VALID, org: "가게\r\nBcc: someone@example.com\u2028끝", contact: "a\tb\u0000c" }),
    env,
  );
  assert.equal(response.status, 200);
  const mail = env.sent[0];
  assert.doesNotMatch(mail.subject, /[\r\n\u2028]|Bcc/);
  assert.match(mail.text, /업체명·지역: 가게 Bcc: someone@example.com 끝\n/);
  assert.equal(mail.text.split("\n").length, 10);
  assert.match(mail.text, /연락처: a b c/);
  assert.deepEqual(Object.keys(mail).sort(), ["from", "subject", "text", "to"]);
});

test("숨긴 칸이 채워져 있으면 접수된 것처럼 답하고 메일은 보내지 않는다", async () => {
  const env = makeEnv();
  const logged = [];
  const original = console.warn;
  console.warn = (...args) => logged.push(args.join(" "));
  let response;
  try {
    response = await worker.fetch(post({ ...VALID, blank: "http://spam.example" }), env);
  } finally {
    console.warn = original;
  }
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(env.sent.length, 0);
  // 버렸다는 사실만 남기고 신청 내용은 남기지 않는다
  assert.equal(logged.length, 1);
  for (const value of [VALID.org, VALID.contact, VALID.concern, "spam.example"]) assert.ok(!logged[0].includes(value));
});

test("너무 큰 요청은 끝까지 읽지 않고 거절한다", async () => {
  const env = makeEnv();
  const big = JSON.stringify({ ...VALID, concern: "x".repeat(5000) });
  const response = await worker.fetch(post(null, { raw: big }), env);
  assert.equal(response.status, 413);
  // 크기를 미리 밝힌 요청은 본문을 읽기 전에 거절한다
  let touched = false;
  const declared = {
    method: "POST",
    headers: new Headers({ Origin: SITE, "Content-Type": "application/json", "Content-Length": "5000" }),
    get body() { touched = true; return null; },
  };
  const early = await worker.fetch(declared, env);
  assert.equal(early.status, 413);
  assert.equal(touched, false);
  // Content-Length 없이 조각으로 오는 요청은 한도를 넘는 순간 읽기를 멈춘다
  let pulled = 0;
  const stream = new ReadableStream({
    pull(controller) {
      pulled += 1;
      controller.enqueue(new TextEncoder().encode("x".repeat(1000)));
      if (pulled >= 50) controller.close();
    },
  }, { highWaterMark: 0 });
  const streamed = await worker.fetch(
    new Request(URL_, { method: "POST", headers: { Origin: SITE, "Content-Type": "application/json" }, body: stream, duplex: "half" }),
    env,
  );
  assert.equal(streamed.status, 413);
  assert.ok(pulled < 10, `읽은 조각 수 ${pulled}`);
  assert.equal(env.sent.length, 0);
});

test("JSON이 깨졌거나 객체가 아니면 거절한다", async () => {
  const env = makeEnv();
  for (const raw of ["{", "[]", "null", '"text"', "42"]) {
    const response = await worker.fetch(post(null, { raw }), env);
    assert.equal(response.status, 400, raw);
    assert.equal((await response.json()).error, "invalid_json");
  }
  assert.equal(env.sent.length, 0);
});

test("연달아 보내면 막고, 막는 기능이 없어도 동작한다", async () => {
  const keys = [];
  const env = makeEnv({ RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: false }; } } });
  const request = post(VALID);
  request.headers.set("CF-Connecting-IP", "203.0.113.7");
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["203.0.113.7"]);
  assert.equal(env.sent.length, 0);

  // 한도 안이면 그대로 접수한다 (실제 운영에서 대부분 이 길)
  const open = makeEnv({ RATE_LIMITER: { limit: async () => ({ success: true }) } });
  const passed = await worker.fetch(post(VALID), open);
  assert.equal(passed.status, 200);
  assert.equal(open.sent.length, 1);
});

test("IPv6는 주소 뒤쪽을 바꿔도 같은 곳으로 센다", async () => {
  const keys = [];
  const env = makeEnv({ RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: true }; } } });
  for (const ip of ["2001:db8:1:2::1", "2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:db8:1:3::1"]) {
    const request = post(VALID);
    request.headers.set("CF-Connecting-IP", ip);
    await worker.fetch(request, env);
  }
  assert.deepEqual(keys, ["2001:db8:1:2", "2001:db8:1:2", "2001:db8:1:3"]);
});

test("허용 목록에 주소 끝 빗금이 붙어 있어도 같은 사이트로 본다", async () => {
  const env = makeEnv({ ALLOWED_ORIGINS: "https://wethru.com/ , https://www.wethru.com//" });
  const response = await worker.fetch(post(VALID, { origin: "https://wethru.com" }), env);
  assert.equal(response.status, 200);
  const blocked = await worker.fetch(post(VALID, { origin: "https://wethru.com.evil.example" }), env);
  assert.equal(blocked.status, 403);
});

test("메일 전송에 실패하면 502로 답하고, 신청 내용은 로그에 남기지 않는다", async () => {
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args.join(" "));
  try {
    const error = Object.assign(new Error("recipient 010-0000-0000 rejected"), { code: "E_RECIPIENT_NOT_ALLOWED" });
    const env = makeEnv({ EMAIL: { send: async () => { throw error; } } });
    const response = await worker.fetch(post(VALID), env);
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { ok: false, error: "mail" });
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), SITE);
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 1);
  assert.match(logged[0], /E_RECIPIENT_NOT_ALLOWED/);
  for (const value of [VALID.org, VALID.contact, VALID.concern]) assert.ok(!logged[0].includes(value));
});

test("설정이 빠졌으면 메일을 보내지 않고 500으로 답한다", async () => {
  const original = console.error;
  console.error = () => {};
  try {
    for (const missing of ["EMAIL", "MAIL_TO", "MAIL_FROM"]) {
      const env = makeEnv({ [missing]: undefined });
      const response = await worker.fetch(post(VALID), env);
      assert.equal(response.status, 500, missing);
      assert.equal((await response.json()).error, "config");
    }
  } finally {
    console.error = original;
  }
});

test("답에 신청 내용을 되돌려 보내지 않는다", async () => {
  const env = makeEnv();
  const response = await worker.fetch(post({ ...VALID, org: "<script>alert(1)</script>" }), env);
  const text = await response.text();
  assert.equal(text, '{"ok":true}');
});
