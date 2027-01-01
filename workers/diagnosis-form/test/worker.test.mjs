import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { ReplyGuard } from "../src/index.js";
import { displayName } from "../src/auto-reply.js";
import { createDiagnosisDb } from "./d1.mjs";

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

/** Durable Object 저장소를 흉내 냅니다. 잠금 코드는 실제 ReplyGuard를 씁니다. */
function makeGuards() {
  const guards = new Map();
  return {
    guards,
    REPLY_GUARD: {
      idFromName: (name) => name,
      get: (name) => {
        if (!guards.has(name)) {
          const map = new Map();
          guards.set(name, {
            map,
            alarm: null,
            get: async (key) => map.get(key),
            put: async (key, value) => { map.set(key, value); },
            setAlarm: async function (time) { this.alarm = time; },
            deleteAlarm: async function () { this.alarm = null; },
            deleteAll: async () => { map.clear(); },
          });
        }
        const guard = new ReplyGuard({ storage: guards.get(name) });
        return { fetch: (url, init) => guard.fetch(new Request(url, init)) };
      },
    },
  };
}

function makeEnv({ resend = () => Response.json({ id: "test" }), ...overrides } = {}) {
  const sent = [];
  return {
    sent,
    replies: [],
    resend,
    ...makeGuards(),
    DIAGNOSIS_DB: createDiagnosisDb(),
    RESEND_API_KEY: "re_test",
    REPLY_TO: "ceo@wethru.com",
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

/** 신청 한 건을 보내고, 응답 뒤에 이어지는 자동 회신까지 기다립니다. Resend로 나가는 요청은 가로챕니다. */
async function send(env, body) {
  const pending = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    env.replies.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return env.resend();
  };
  try {
    const response = await worker.fetch(post(body), env, { waitUntil: (promise) => pending.push(promise) });
    await Promise.all(pending);
    return { response };
  } finally {
    globalThis.fetch = original;
  }
}

/** 일부러 실패시키는 동안 콘솔에 찍히는 기록을 모읍니다. */
async function quiet(run, logged = []) {
  const { error, warn } = console;
  console.error = console.warn = (...args) => logged.push(args.join(" "));
  try {
    return await run();
  } finally {
    Object.assign(console, { error, warn });
  }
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

test("휴대폰 번호와 카카오톡 ID 형식을 확인하고 잘못된 연락처에는 메일을 보내지 않는다", async () => {
  for (const contact of [
    "01012345678", "010 1234 5678", "010-1234-5678", "011-123-4567",
    "+82 10-1234-5678", "+82 (0)10 1234 5678", "+821012345678", "+1-202-555-0100",
    "ab12", "My.shop_2-3", "a".repeat(20),
  ]) {
    const env = makeEnv();
    const response = await worker.fetch(post({ ...VALID, contact }), env);
    assert.equal(response.status, 200, contact);
    assert.ok(env.sent[0].text.includes("연락처: " + contact + "\n"));
  }
  for (const contact of [
    "1234", "010-123-4567", "010123456789", "02-1234-5678", "+82 2 1234 5678",
    "+0123456789", "+1234567890123456", "abc", "a".repeat(21), "----", "카톡입니다",
    "a b c d", "guest@example.com", "https://example.com",
  ]) {
    const env = makeEnv();
    const { response } = await send(env, { ...VALID, contact, email: "guest@example.com" });
    assert.equal(response.status, 400, contact);
    assert.deepEqual(await response.json(), { ok: false, error: "invalid", field: "contact" });
    assert.equal(env.sent.length + env.replies.length, 0);
  }
});

const EMAIL_ONLY = {
  org: VALID.org, concern: VALID.concern, consent: true, blank: "",
  contactMethod: "email", email: "owner+sample@example.org",
};
const KAKAO_ONLY = {
  org: VALID.org, concern: VALID.concern, consent: true, blank: "",
  contactMethod: "kakao", contact: "my_shop",
};

test("진단 접수 ID와 UTM은 운영자 메일과 D1에 똑같이 기록하고 누락값은 비워 둔다", async () => {
  const empty = { utm_source: "", utm_medium: "", utm_content: "", utm_campaign: "" };
  for (const [form, params] of [
    [EMAIL_ONLY, { utm_source: "naver", utm_medium: "cpc", utm_content: "배너 'A'", utm_campaign: "winter" }],
    [KAKAO_ONLY, { utm_source: "instagram", utm_content: "reel" }],
    [VALID, {}],
  ]) {
    const env = makeEnv();
    const { response } = await send(env, { ...form, ...params });
    assert.equal(response.status, 200);
    const rows = env.DIAGNOSIS_DB.submissions();
    assert.equal(rows.length, 1);
    const { id, created_at, ...stored } = rows[0];
    assert.ok(Number.isFinite(Date.parse(created_at)));
    assert.deepEqual(stored, { ...empty, ...params });
    const lines = env.sent[0].text.split("\n");
    assert.ok(id && lines.includes(`접수 ID: ${id}`));
    for (const [key, value] of Object.entries(stored)) {
      assert.ok(lines.includes(`${key}: ${value}`), key);
    }
    assert.doesNotMatch(env.sent[0].subject, /utm_|naver|instagram/);
    if (form.email) assert.doesNotMatch(env.replies[0].body.text, /utm_|naver|winter/);
  }
});

test("진단 D1 저장에 실패하면 메일을 보내거나 신청을 성공 처리하지 않는다", async () => {
  for (const DIAGNOSIS_DB of [
    undefined,
    { prepare() { throw new Error("private data"); } },
    { prepare: () => ({ bind: () => ({ run: async () => ({ success: false }) }) }) },
  ]) {
    const env = makeEnv({ DIAGNOSIS_DB });
    const { response } = await quiet(() => send(env, EMAIL_ONLY));
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /private data/);
    assert.equal(env.sent.length + env.replies.length, 0);
  }
});

test("이메일만으로 신청하면 운영자 알림과 신청자 접수 확인을 구분한다", async () => {
  for (const contactMethod of ["email", undefined]) {
    const env = makeEnv();
    const { response } = await send(env, { ...EMAIL_ONLY, contactMethod });
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(env.sent.length, 1);
    assert.equal(env.sent[0].to, env.MAIL_TO);
    assert.equal(env.sent[0].replyTo, undefined);
    assert.ok(!env.sent[0].subject.includes(EMAIL_ONLY.email));
    assert.match(env.sent[0].text, /진단서 전달: 이메일\n/);
    assert.ok(env.sent[0].text.includes("이메일: " + EMAIL_ONLY.email));
    assert.match(env.sent[0].text, /안내 메일 발송: 불가/);
    assert.equal(env.replies.length, 1);
    assert.deepEqual(env.replies[0].body.to, [EMAIL_ONLY.email]);
    assert.equal(env.replies[0].body.reply_to, env.REPLY_TO);
    assert.ok(!env.replies[0].body.text.includes(VALID.concern));
  }
});

test("카카오톡 ID만으로 신청하면 운영자에게만 알린다", async () => {
  const env = makeEnv();
  const { response } = await send(env, KAKAO_ONLY);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(env.sent.length, 1);
  assert.equal(env.sent[0].to, env.MAIL_TO);
  assert.match(env.sent[0].text, /진단서 전달: 카카오톡 ID my_shop\n/);
  assert.ok(!env.sent[0].subject.includes(KAKAO_ONLY.contact));
  assert.equal(env.replies.length, 0);
  assert.equal(env.guards.size, 0);
});

test("선택한 수단과 다른 연락처, 잘못된 주소, 두 수단의 동시 제출을 거절한다", async () => {
  const env = makeEnv();
  for (const [body, field] of [
    [{ ...EMAIL_ONLY, email: "" }, "email"],
    [{ ...EMAIL_ONLY, email: KAKAO_ONLY.contact }, "email"],
    [{ ...EMAIL_ONLY, email: "user@host" }, "email"],
    [{ ...EMAIL_ONLY, email: "a@b.com\r\nBcc: guest@host.com" }, "email"],
    [{ ...EMAIL_ONLY, contact: KAKAO_ONLY.contact }, "contact"],
    [{ ...KAKAO_ONLY, contact: " " }, "contact"],
    [{ ...KAKAO_ONLY, contact: VALID.contact }, "contact"],
    [{ ...KAKAO_ONLY, contact: EMAIL_ONLY.email }, "contact"],
    [{ ...KAKAO_ONLY, contact: "1234" }, "contact"],
    [{ ...KAKAO_ONLY, contact: "abc" }, "contact"],
    [{ ...KAKAO_ONLY, contact: "a".repeat(21) }, "contact"],
    [{ ...KAKAO_ONLY, email: EMAIL_ONLY.email }, "email"],
    [{ ...KAKAO_ONLY, promotion: true }, "email"],
    [{ ...KAKAO_ONLY, marketing: true }, "email"],
    [{ ...EMAIL_ONLY, contactMethod: "phone" }, "contactMethod"],
    [{ ...EMAIL_ONLY, contactMethod: null }, "contactMethod"],
  ]) {
    const { response } = await send(env, body);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).field, field);
  }
  assert.equal(env.sent.length + env.replies.length, 0);
});

test("두 수단 모두 필수 동의와 스팸 방지 검사를 통과해야 한다", async () => {
  const env = makeEnv();
  for (const body of [EMAIL_ONLY, KAKAO_ONLY]) {
    for (const patch of [{ consent: false }, { consent: "true" }, { blank: "filled" }]) {
      const { response } = await send(env, { ...body, ...patch });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).field, Object.keys(patch)[0]);
    }
  }
  assert.equal(env.sent.length + env.replies.length, 0);
});

test("이메일 단독 신청도 두 선택 동의를 각각 기록하고 모두 동의할 때만 소식 안내를 허용한다", async () => {
  for (const promotion of [true, false]) {
    for (const marketing of [true, false]) {
      const env = makeEnv();
      const { response } = await send(env, { ...EMAIL_ONLY, promotion, marketing });
      assert.deepEqual(await response.json(), marketing ? { ok: true, marketing: true } : { ok: true });
      assert.ok(env.sent[0].text.includes("안내 메일 발송: " + (promotion && marketing ? "가능" : "불가")));
      assert.equal(env.replies.length, 1);
    }
  }
});

test("줄바꿈을 넣어도 메일 제목과 본문 줄이 깨지지 않는다", async () => {
  const env = makeEnv();
  const response = await worker.fetch(
    post({ ...VALID, org: "가게\r\nBcc: someone@example.com\u2028끝", concern: "a\tb\u0000c", utm_content: "배너\r\nBcc: fake" }),
    env,
  );
  assert.equal(response.status, 200);
  const mail = env.sent[0];
  assert.doesNotMatch(mail.subject, /[\r\n\u2028]|Bcc/);
  assert.match(mail.text, /업체명·지역: 가게 Bcc: someone@example.com 끝\n/);
  assert.equal(mail.text.split("\n").length, 20);
  assert.match(mail.text, /^utm_content: 배너 Bcc: fake$/m);
  assert.match(mail.text, /가장 답답한 점: a b c/);
  assert.deepEqual(Object.keys(mail).sort(), ["from", "subject", "text", "to"]);
});

test("숨긴 칸이 자동 입력되면 접수를 거절하고 값을 지워 다시 보낸 신청만 받는다", async () => {
  const env = makeEnv();
  const logged = [];
  const response = await quiet(() => worker.fetch(post({ ...VALID, blank: "autofill@example.com" }), env), logged);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { ok: false, error: "invalid", field: "blank" });
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.equal(env.sent.length, 0);
  assert.equal(env.DIAGNOSIS_DB.submissions().length, 0);
  assert.deepEqual(logged, []);

  const retry = await worker.fetch(post(VALID), env);
  assert.equal(retry.status, 200);
  assert.equal(env.sent.length, 1);
});

test("너무 큰 요청은 끝까지 읽지 않고 거절한다", async () => {
  const env = makeEnv();
  const big = JSON.stringify({ ...VALID, concern: "x".repeat(5000) });
  const response = await worker.fetch(post(null, { raw: big }), env);
  assert.equal(response.status, 413);
  // 크기를 미리 밝힌 요청은 본문을 읽기 전에 거절한다
  let touched = false;
  const declared = {
    url: URL_,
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

test("IPv6의 0이 앞부분부터 생략된 경우도 /64 기준으로 묶는다", async () => {
  const keys = [];
  const env = makeEnv({ RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: true }; } } });
  for (const ip of ["2001:db8::1", "2001:0DB8:0000:0:1::2", "2001:db8:0:1::1"]) {
    const request = post(VALID);
    request.headers.set("CF-Connecting-IP", ip);
    await worker.fetch(request, env);
  }
  assert.deepEqual(keys, ["2001:db8:0:0", "2001:db8:0:0", "2001:db8:0:1"]);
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

/* ---------- 광고성 정보 수신 동의 ---------- */

test("광고성 정보 수신 동의 여부와 시각을 접수 알림 메일에 적는다", async () => {
  const before = Math.floor(Date.now() / 1000) * 1000;
  const yes = makeEnv();
  const agreed = await send(yes, { ...VALID, email: "guest@example.com", promotion: true, marketing: true });
  assert.equal(agreed.response.status, 200);
  assert.deepEqual(await agreed.response.json(), { ok: true, marketing: true });
  assert.match(yes.sent[0].text, /이메일: guest@example\.com\n/);
  assert.match(yes.sent[0].text, /광고성 정보 수신 동의\(선택, 새 점검 글·운영 안내 메일\): true\n/);
  assert.match(yes.sent[0].text, /홍보 목적 개인정보 수집·이용 동의\(선택\): true\n/);
  assert.match(yes.sent[0].text, /안내 메일 발송: 가능/);
  const stamp = yes.sent[0].text.match(/선택 동의 시각: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00)\n/)[1];
  assert.ok(Date.parse(stamp) >= before && Date.parse(stamp) <= Date.now(), stamp);

  // 체크하지 않았거나, 값이 없거나, true가 아닌 값이면 동의로 적지 않는다
  for (const marketing of [false, undefined, "true", 1, null]) {
    const no = makeEnv();
    const { response } = await send(no, { ...VALID, email: "guest@example.com", promotion: marketing, marketing });
    assert.deepEqual(await response.json(), { ok: true }, String(marketing));
    assert.match(no.sent[0].text, /이용 동의\(선택\): false\n.+운영 안내 메일\): false\n선택 동의 시각: \(동의하지 않음\)\n안내 메일 발송: 불가/);
  }

  // 한쪽만 동의하면 각각 그대로 적고, 안내 메일은 보낼 수 없다고 표시한다
  for (const [promotion, marketing] of [[true, false], [false, true]]) {
    const half = makeEnv();
    const { response } = await send(half, { ...VALID, email: "guest@example.com", promotion, marketing });
    assert.deepEqual(await response.json(), marketing ? { ok: true, marketing: true } : { ok: true });
    assert.match(half.sent[0].text, new RegExp(`이용 동의\\(선택\\): ${promotion}\\n.+운영 안내 메일\\): ${marketing}\\n선택 동의 시각: 20.+\\n안내 메일 발송: 불가`));
  }
});

test("이메일은 없어도 접수하고, 잘못 적었거나 안내 메일에 동의했는데 비었으면 알려 준다", async () => {
  const none = makeEnv();
  assert.equal((await send(none, VALID)).response.status, 200);
  assert.match(none.sent[0].text, /이메일: \(적지 않음\)/);

  for (const email of ["guest", "guest@", "guest@naver", "a@b.com, c@d.com", "A <a@b.com>", "a@b.com;c@d.com", "가게@naver.com", "a b@naver.com"]) {
    const env = makeEnv();
    const { response } = await send(env, { ...VALID, email });
    assert.equal(response.status, 400, email);
    assert.deepEqual(await response.json(), { ok: false, error: "invalid", field: "email" });
    assert.equal(env.sent.length + env.replies.length, 0);
  }

  for (const box of ["promotion", "marketing"]) {
    const env = makeEnv();
    const { response } = await send(env, { ...VALID, [box]: true });
    assert.deepEqual(await response.json(), { ok: false, error: "required", field: "email" });
    assert.equal(env.sent.length, 0);
  }
});

/* ---------- 접수 확인 메일 (자동 회신) ---------- */

test("신청자에게 접수 확인 메일을 한 통 보낸다", async () => {
  const env = makeEnv();
  const { response } = await send(env, { ...VALID, email: "guest@example.com" });
  assert.equal(response.status, 200);
  assert.equal(env.sent.length, 1);
  assert.equal(env.replies.length, 1);
  const { url, headers, body } = env.replies[0];
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(headers.Authorization, "Bearer re_test");
  assert.ok(headers["User-Agent"]);
  assert.equal(body.from, "위쓰루 <diagnosis@wethru.com>");
  assert.deepEqual(body.to, ["guest@example.com"]);
  assert.equal(body.reply_to, "ceo@wethru.com");
  assert.equal(body.subject, "[위쓰루] 무료 진단 1장 접수 확인 (○○인테리어)");
  assert.deepEqual(body.text.split("\n").filter(Boolean), [
    "○○인테리어 무료 진단 신청을 받았습니다.",
    "영업일 기준 24시간 안에 ceo@wethru.com에서 진단서를 보내 드립니다.",
    "신청 내용을 바꾸려면 이 메일에 답장해 주세요.",
    "보내는 곳: 위쓰루 / ceo@wethru.com",
  ]);
  assert.equal(body.html, undefined);
  assert.equal(body.cc ?? body.bcc, undefined);
  // 접수 사실만 알리는 메일이어야 한다. 가격·할인·상품 문구나 링크가 들어가면 광고가 된다
  assert.doesNotMatch(body.text, /https?:|www\.|\.html/);
  assert.doesNotMatch(body.text + body.subject, /\d+만|원|할인|가격|요금|견적|이벤트|기본형|전환형|월간|혜택|마감/);
  // 신청자가 적은 연락처와 고민은 싣지 않는다
  for (const value of [VALID.contact, VALID.concern]) assert.ok(!body.text.includes(value));
});

test("숨긴 칸이 채워진 요청에는 자동 회신도 보내지 않는다", async () => {
  const env = makeEnv();
  for (const blank of ["x", " ", null, 1, 0, true, false, ["x"], { a: 1 }]) {
    const { response } = await quiet(() => send(env, { ...VALID, email: "guest@example.com", marketing: true, blank }));
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { ok: false, error: "invalid", field: "blank" });
    assert.equal(env.sent.length, 0, JSON.stringify(blank));
    assert.equal(env.replies.length, 0, JSON.stringify(blank));
  }
});

test("같은 이메일에는 1시간 안에 한 번만 보내고, 접수 알림은 매번 보낸다", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-28T05:00:00Z") });
  const env = makeEnv();
  await send(env, { ...VALID, email: "guest@example.com" });
  await send(env, { ...VALID, email: "Guest@Example.com" });
  t.mock.timers.tick(59 * 60 * 1000);
  await send(env, { ...VALID, email: "guest@example.com" });
  assert.equal(env.replies.length, 1);
  assert.equal(env.sent.length, 3);
  await send(env, { ...VALID, email: "other@example.com" });
  assert.equal(env.replies.length, 2);
  t.mock.timers.tick(60 * 1000);
  await send(env, { ...VALID, email: "guest@example.com" });
  assert.equal(env.replies.length, 3);
  // 잠금에는 메일 주소가 남지 않는다
  assert.deepEqual([...env.guards.get("total").map.keys()], ["sent"]);
  env.guards.delete("total");
  for (const [name, storage] of env.guards) {
    assert.match(name, /^[0-9a-f]{64}$/);
    assert.deepEqual([...storage.map.keys()], ["until"]);
  }
});

test("1시간이 지나면 잠금 기록을 지운다", async () => {
  const env = makeEnv();
  await send(env, { ...VALID, email: "guest@example.com" });
  const [storage] = env.guards.values();
  assert.ok(storage.alarm > Date.now() + 59 * 60 * 1000 && storage.alarm <= Date.now() + 60 * 60 * 1000);
  await new ReplyGuard({ storage }).alarm();
  assert.equal(storage.map.size, 0);
});

test("거절당한 메일은 다시 신청하면 보내고, 응답을 못 받은 메일은 다시 보내지 않는다", async () => {
  const refused = makeEnv({ resend: () => new Response("{}", { status: 429 }) });
  const logged = [];
  await quiet(async () => {
    const { response } = await send(refused, { ...VALID, email: "guest@example.com" });
    assert.equal(response.status, 200);
    await send(refused, { ...VALID, email: "guest@example.com" });
  }, logged);
  assert.equal(refused.replies.length, 2);
  assert.equal(refused.sent.length, 2);

  const lost = makeEnv({ resend: () => { throw new DOMException("guest@example.com", "TimeoutError"); } });
  await quiet(async () => {
    const { response } = await send(lost, { ...VALID, email: "guest@example.com" });
    assert.equal(response.status, 200);
    await send(lost, { ...VALID, email: "guest@example.com" });
  }, logged);
  assert.equal(lost.replies.length, 1);

  const broken = makeEnv({ resend: () => new Response("", { status: 504 }) });
  await quiet(async () => {
    await send(broken, { ...VALID, email: "guest@example.com" });
    await send(broken, { ...VALID, email: "guest@example.com" });
  }, logged);
  assert.equal(broken.replies.length, 1);
  assert.match(logged.join("\n"), /429/);
  assert.match(logged.join("\n"), /TimeoutError/);
  for (const value of ["guest@example.com", VALID.org, VALID.contact]) assert.ok(!logged.join("\n").includes(value));
});

test("자동 회신은 하루 30통까지만 보내고, 넘어도 접수는 받는다", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-28T05:00:00Z") });
  const env = makeEnv();
  await quiet(async () => {
    for (let i = 0; i < 35; i += 1) {
      const { response } = await send(env, { ...VALID, email: `guest${i}@example.com` });
      assert.equal(response.status, 200);
    }
    assert.equal(env.replies.length, 30);
    assert.equal(env.sent.length, 35);
    // 다음 날에는 다시 보내고, 한도 때문에 못 받은 주소도 막혀 있지 않다
    t.mock.timers.tick(24 * 60 * 60 * 1000);
    await send(env, { ...VALID, email: "guest34@example.com" });
  });
  assert.equal(env.replies.length, 31);
});

test("접수 알림이 실패하면 자동 회신도 보내지 않는다", async () => {
  const env = makeEnv({ EMAIL: { send: async () => { throw new Error("down"); } } });
  const { response } = await quiet(() => send(env, { ...VALID, email: "guest@example.com" }));
  assert.equal(response.status, 502);
  assert.equal(env.DIAGNOSIS_DB.submissions().length, 0);
  assert.equal(env.replies.length, 0);
});

test("자동 회신 설정이 빠졌으면 회신만 건너뛰고 접수는 그대로 된다", async () => {
  for (const missing of ["RESEND_API_KEY", "REPLY_GUARD", "REPLY_TO"]) {
    const env = makeEnv({ [missing]: undefined });
    const { response } = await quiet(() => send(env, { ...VALID, email: "guest@example.com" }));
    assert.equal(response.status, 200, missing);
    assert.equal(env.sent.length, 1);
    assert.equal(env.replies.length, 0);
  }
});

test("상호만 꺼내고, 링크나 전화번호가 섞였으면 상호 없이 보낸다", async () => {
  assert.equal(displayName("○○인테리어 · 서울 상도동"), "○○인테리어");
  assert.equal(displayName("한결인테리어/상도동"), "한결인테리어");
  assert.equal(displayName("한결 인테리어 - 상도동"), "한결 인테리어");
  assert.equal(displayName("A-1 디자인, 부산"), "A-1 디자인");
  assert.equal(displayName("한결인테리어 상도동"), "한결인테리어 상도동");
  assert.equal(displayName("24시 설비 · 서울"), "24시 설비");
  assert.equal(displayName("한결인테리어ㆍ상도동"), "한결인테리어");
  assert.equal(displayName("㈜한결 · 서울"), "㈜한결");
  assert.equal(displayName("ㅎ디자인 · 서울"), "ㅎ디자인");
  assert.equal(displayName("A.C.E 인테리어"), "A.C.E 인테리어");
  assert.equal(displayName("서울 상도동 · 한빛인테리어"), "한빛인테리어");
  assert.equal(displayName("서울 가구 · 부산"), "서울 가구");
  assert.equal(displayName("한빛가구 · 서울"), "한빛가구");
  assert.equal(displayName("공간·집 · 서울 상도동"), "공간·집");
  assert.equal(displayName("집/꾸밈 · 부산"), "집/꾸밈");
  assert.equal(displayName("서울 상도동"), "");
  for (const org of [
    "당첨 https://spam.example · 서울",
    "spam.example 확인",
    "가게 · www.spam",
    "문의 010-1234-5678",
    "문의 01012345678 · 서울",
    "me@spam.example",
    "무료코인 카지노.com",
    "카지노.한국 접속",
    "대출문의 010)1234)5678",
    "대출 010–1234–5678",
    "대출 ０１０-１２３４-５６７８",
    "spam。com 확인",
    "bit．ly／abc",
    "t\u200b.me",
    "t.\ufe0fme",
    "가".repeat(31),
    "· /",
  ]) assert.equal(displayName(org), "", org);

  const env = makeEnv();
  await send(env, { ...VALID, org: "http://spam.example", email: "guest@example.com" });
  assert.equal(env.replies[0].body.subject, "[위쓰루] 무료 진단 1장 접수 확인");
  assert.match(env.replies[0].body.text, /^무료 진단 신청을 받았습니다\.\n/);
  assert.doesNotMatch(env.replies[0].body.text, /spam/);
});

const INQUIRY = {
  kind: "consultation", org: "Example Studio", email: "hello@example.com",
  service: "website", concern: "Korean launch\nProduct catalog", consent: true, blank: "",
};

test("영문 문의는 국내 연락처 없이 접수하고 운영자에게만 한 통 보낸다", async () => {
  for (const service of ["explore", "website", "search", "care"]) {
    const env = makeEnv();
    const { response } = await send(env, { ...INQUIRY, service });
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(env.replies.length, 0);
    assert.equal(env.DIAGNOSIS_DB.submissions().length, 0);
    assert.equal(env.sent.length, 1);
    const [mail] = env.sent;
    assert.equal(mail.to, env.MAIL_TO);
    assert.match(mail.subject, /영문 무료 상담/);
    assert.ok(!mail.subject.includes(INQUIRY.org));
    assert.match(mail.text, /Korean launch Product catalog/);
    assert.ok(mail.text.includes(INQUIRY.email));
    assert.ok(mail.text.includes("동의함"));
    assert.ok(!mail.text.includes("홍보"));
  }
});

test("영문 문의의 필수 항목, 서비스, 동의, 자동 입력과 길이를 서버에서 확인한다", async () => {
  const env = makeEnv();
  for (const change of [
    { org: " " }, { email: "" }, { email: "bad@" }, { concern: [] },
    { service: "constructor" }, { kind: "other" }, { consent: "true" },
    { blank: "autofill" }, { consent: false }, { marketing: true }, { promotion: true },
    { concern: "a".repeat(601) }, { org: "a".repeat(81) }, { email: "a".repeat(100) + "@x.com" },
  ]) {
    const { response } = await send(env, { ...INQUIRY, ...change });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).ok, false);
  }
  assert.equal(env.sent.length, 0);
  assert.equal(env.replies.length, 0);
  assert.equal((await worker.fetch(post({ ...INQUIRY, concern: "a".repeat(600) }), env)).status, 200);
});

test("영문 문의도 출처, 요청 제한 및 운영자 발송 실패에 따라 실패 응답을 보낸다", async () => {
  const env = makeEnv();
  assert.equal((await worker.fetch(post(INQUIRY, { origin: "https://unlisted.example" }), env)).status, 403);
  const limited = makeEnv({ RATE_LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal((await worker.fetch(post(INQUIRY), limited)).status, 429);
  const broken = makeEnv({ EMAIL: { send: async () => { throw new Error("failed"); } } });
  const response = await quiet(() => worker.fetch(post(INQUIRY), broken), []);
  assert.equal(response.status, 502);
  assert.equal((await response.json()).ok, false);
});

test("두 폼 모두 회신 불가능한 이메일은 거절하고 하위 도메인과 + 태그는 허용한다", async () => {
  for (const form of [VALID, INQUIRY]) {
    const env = makeEnv();
    for (const email of [".name@example.com", "name.@example.com", "a..b@example.com",
      "a@-host.example", "a@host-.example", "a".repeat(65) + "@example.com", "a@" + "x".repeat(64) + ".com"]) {
      const { response } = await send(env, { ...form, email });
      assert.equal(response.status, 400, email);
      assert.equal((await response.json()).field, "email");
    }
    assert.equal(env.sent.length + env.replies.length, 0);
    const { response } = await send(env, { ...form, email: "a.b+quote@my-brand.example.org" });
    assert.equal(response.status, 200);
  }
});
