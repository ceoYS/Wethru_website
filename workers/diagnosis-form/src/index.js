/**
 * 무료 진단 신청 폼 → 접수 알림 메일 (Cloudflare Worker)
 *
 * 신청 내용을 검증한 뒤, 미리 인증해 둔 받는 주소 한 곳(MAIL_TO)으로 접수 알림 메일을 보냅니다.
 * 신청자가 이메일을 적었으면 접수 확인 메일도 한 통 보냅니다(auto-reply.js).
 * 한국어 진단은 접수 ID, 시각, UTM만 D1에 저장합니다. 신청 내용은 로그나 제목에 넣지 않습니다.
 * (메일을 전달하는 Cloudflare와 받는 메일함에는 각자의 기준대로 남습니다.)
 *
 * 필요한 설정 (wrangler.jsonc / secret)
 *   EMAIL            send_email 바인딩
 *   DIAGNOSIS_DB     한국어 무료 진단 유입 기록 D1
 *   MAIL_TO          받는 주소. Cloudflare에서 인증한 주소여야 합니다 (secret)
 *   MAIL_FROM        보내는 주소. wethru.com 주소여야 합니다
 *   ALLOWED_ORIGINS  폼을 둔 사이트 주소 목록 (쉼표로 구분)
 *   RATE_LIMITER     같은 곳에서 연달아 보내는 요청을 막는 바인딩 (없어도 동작)
 *   자동 회신에 필요한 설정은 auto-reply.js 맨 위에 있습니다
 */

import { sendAutoReply } from "./auto-reply.js";
import { authorized, checkPreferredSlot, invalidChange, schedule, validMonth } from "./schedule.js";

export { ReplyGuard } from "./auto-reply.js";

const MAX_BODY_BYTES = 4096;
const LIMITS = { org: 80, contact: 60, concern: 180, email: 100, industry: 60 };
const REQUIRED = ["org", "concern"];
const UTM_FIELDS = ["utm_source", "utm_medium", "utm_content", "utm_campaign"];
const CONSULTATION = { org: 80, email: 100, service: 16, concern: 600 };
const SERVICES = new Map([
  ["explore", "Help choosing a service"], ["website", "Website"],
  ["search", "Korea SEO · AEO"], ["care", "Ongoing Care"],
]);
// v4/assets/v4.js와 같은 형식만 받습니다.
const KAKAO_ID = /^(?=.*[a-z])[a-z0-9._-]{4,20}$/i;
const KOREAN_MOBILE = /^(?:0|\+82[ -]?(?:\(0\)[ -]?)?)1(?:0[ -]?\d{4}|[16789][ -]?\d{3,4})[ -]?\d{4}$/;
const INTERNATIONAL_PHONE = /^\+(?!82)[1-9](?:[ -]?\d){7,14}$/;
const EMAIL_SHAPE = /^(?=.{1,64}@)[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    if (path === "/schedule" || path === "/admin/schedule") {
      return handleSchedule(request, url, env, path === "/admin/schedule");
    }
    if (path) return reply(404, "path");
    const origin = matchOrigin(request.headers.get("Origin"), env.ALLOWED_ORIGINS);
    const cors = origin ? corsHeaders(origin) : {};

    if (request.method === "OPTIONS") {
      return origin ? new Response(null, { status: 204, headers: cors }) : reply(403, "origin");
    }
    if (request.method !== "POST") {
      return reply(405, "method", { ...cors, Allow: "POST, OPTIONS" });
    }
    if (!origin) return reply(403, "origin");

    const type = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    if (type !== "application/json") return reply(415, "content_type", cors);

    if (env.RATE_LIMITER) {
      const key = rateKey(request.headers.get("CF-Connecting-IP"));
      const { success } = await env.RATE_LIMITER.limit({ key });
      if (!success) return reply(429, "rate_limit", cors);
    }

    const raw = await readBody(request, MAX_BODY_BYTES);
    if (raw === null) return reply(413, "too_large", cors);

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return reply(400, "invalid_json", cors);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return reply(400, "invalid_json", cors);
    }

    // 자동완성으로 채워지는 경우도 있으므로 신청 화면에서 다시 시도할 수 있게 합니다.
    if (data.blank !== undefined && data.blank !== "") {
      return reply(400, "invalid", cors, "blank");
    }

    // 기존 한국어 신청은 kind가 없습니다. 영문 상담은 메일 회신만 받고 홍보에는 동의할 수 없습니다.
    const consultation = data.kind === "consultation";
    if (data.kind !== undefined && !consultation) return reply(400, "invalid", cors, "kind");
    if (consultation && (data.marketing || data.promotion)) return reply(400, "invalid", cors, "consent");
    const method = data.contactMethod;
    if (method !== undefined && (consultation || !["email", "kakao"].includes(method))) {
      return reply(400, "invalid", cors, "contactMethod");
    }
    const limits = consultation ? CONSULTATION : LIMITS;
    const fields = {};
    for (const name of Object.keys(limits)) {
      const value = oneLine(data[name]);
      if (value.length > limits[name]) return reply(400, "too_long", cors, name);
      if (!value && (consultation || REQUIRED.includes(name))) return reply(400, "required", cors, name);
      fields[name] = value;
    }
    if (data.consent !== true) return reply(400, "required", cors, "consent");
    if (consultation && !SERVICES.has(fields.service)) return reply(400, "invalid", cors, "service");
    if (fields.email && !EMAIL_SHAPE.test(fields.email)) return reply(400, "invalid", cors, "email");
    if (!consultation) {
      if (method === "email") {
        if (!fields.email) return reply(400, "required", cors, "email");
        if (fields.contact) return reply(400, "invalid", cors, "contact");
      } else if (method === "kakao") {
        if (!fields.contact) return reply(400, "required", cors, "contact");
        if (!KAKAO_ID.test(fields.contact)) return reply(400, "invalid", cors, "contact");
        if (fields.email) return reply(400, "invalid", cors, "email");
      } else {
        // 수단 구분이 없는 이전 폼의 휴대폰·카카오톡 ID와 추가 이메일도 받습니다.
        if (!fields.contact && !fields.email) return reply(400, "required", cors, "contact");
        if (fields.contact && ![KAKAO_ID, KOREAN_MOBILE, INTERNATIONAL_PHONE].some(pattern => pattern.test(fields.contact))) {
          return reply(400, "invalid", cors, "contact");
        }
      }
    }
    // 정확히 true일 때만 동의로 적습니다. 안내 메일을 받겠다고 했으면 받을 주소가 있어야 합니다.
    // 이메일을 홍보에 써도 된다는 동의(개인정보 보호법)와 광고를 받겠다는 동의(정보통신망법)는 서로 다릅니다.
    const promotion = data.promotion === true;
    const marketing = data.marketing === true;
    if ((promotion || marketing) && !fields.email) return reply(400, "required", cors, "email");

    if (!env.EMAIL || !env.MAIL_TO || !env.MAIL_FROM) {
      console.error("diagnosis-form: EMAIL, MAIL_TO, MAIL_FROM 설정이 빠졌습니다.");
      return reply(500, "config", cors);
    }

    const now = new Date();
    const receivedAt = new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(now);

    if (data.preferredSlot !== undefined) {
      const status = consultation ? 400 : await checkPreferredSlot(env.SCHEDULE_DB, data.preferredSlot);
      if (status !== 200) {
        const code = status === 503 ? "schedule_unavailable" : status === 409 ? "closed" : "invalid";
        return reply(status, code, cors, "preferredSlot");
      }
    }

    const id = consultation ? null : crypto.randomUUID();
    if (!consultation) {
      for (const name of UTM_FIELDS) {
        fields[name] = Array.from(oneLine(data[name])).slice(0, 160).join("").trimEnd();
      }
      try {
        const result = await env.DIAGNOSIS_DB.prepare(`INSERT INTO diagnosis_submissions
          (id, created_at, utm_source, utm_medium, utm_content, utm_campaign)
          VALUES (?, ?, ?, ?, ?, ?)`)
          .bind(id, now.toISOString(), fields.utm_source, fields.utm_medium, fields.utm_content, fields.utm_campaign)
          .run();
        if (!result.success) return reply(503, "storage", cors);
      } catch {
        return reply(503, "storage", cors);
      }
    }

    try {
      await env.EMAIL.send({
        to: env.MAIL_TO,
        from: { email: env.MAIL_FROM, name: consultation ? "WeThru 영문 상담" : "위쓰루 진단 신청" },
        subject: `[${consultation ? "영문 무료 상담" : "무료 진단 신청"}] ${receivedAt} 접수`,
        text: consultation ? [
          "영문 무료 상담 문의가 들어왔습니다.",
          "",
          `브랜드·회사: ${fields.org}`,
          `회신 이메일: ${fields.email}`,
          `서비스: ${SERVICES.get(fields.service)}`,
          `문의 내용: ${fields.concern}`,
          "",
          "개인정보 수집·이용 동의: 동의함 (상담 회신용)",
          `신청 일시: ${receivedAt} (한국 시간)`,
          `신청 화면: ${origin}/en/`,
        ].join("\n") : [
          "무료 진단 신청이 들어왔습니다.",
          "",
          `업체명·지역: ${fields.org}`,
          !fields.contact ? "진단서 전달: 이메일"
            : method === "kakao" ? `진단서 전달: 카카오톡 ID ${fields.contact}`
            : `연락처: ${fields.contact}`,
          `가장 답답한 점: ${fields.concern}`,
          `이메일: ${fields.email || "(적지 않음)"}`,
          `업종: ${fields.industry || "(적지 않음)"}`,
          ...(data.preferredSlot ? [`희망 일시: ${data.preferredSlot.replace("T", " ")} (한국 시간, 확인 후 안내)`] : []),
          "",
          "개인정보 수집·이용 동의: 동의함",
          `홍보 목적 개인정보 수집·이용 동의(선택): ${promotion}`,
          `광고성 정보 수신 동의(선택, 새 점검 글·운영 안내 메일): ${marketing}`,
          `선택 동의 시각: ${promotion || marketing ? koreanIso(now) : "(동의하지 않음)"}`,
          `안내 메일 발송: ${promotion && marketing ? "가능" : "불가"} (두 선택 동의가 모두 true일 때만)`,
          `신청 일시: ${receivedAt} (한국 시간)`,
          `신청 화면: ${origin}`,
          `접수 ID: ${id}`,
          ...UTM_FIELDS.map(name => `${name}: ${fields[name]}`),
        ].join("\n"),
      });
    } catch (error) {
      // 운영자 메일에 실패한 신청은 전환 건수에 포함하지 않습니다.
      if (id) {
        try {
          await env.DIAGNOSIS_DB.prepare("DELETE FROM diagnosis_submissions WHERE id = ?").bind(id).run();
        } catch {
          console.error("diagnosis-form: 미접수 유입 기록 삭제 실패");
        }
      }
      // 신청 내용이 로그에 남지 않도록 오류 종류만 적습니다.
      const code = error && typeof error === "object" && "code" in error ? error.code : "";
      console.error("diagnosis-form: 메일 전송 실패", code || (error && error.name) || "unknown");
      return reply(502, "mail", cors);
    }

    // 접수 알림이 나간 뒤에만 보냅니다. 신청자 화면은 이 메일을 기다리지 않습니다.
    if (!consultation && fields.email) ctx.waitUntil(sendAutoReply(env, fields));

    // 수신 동의를 실제로 기록했을 때만 알려 줍니다. 화면은 이 값이 있어야 "처리되었습니다"라고 보여 줍니다.
    return reply(200, null, cors, marketing ? { marketing: true } : {});
  },
};

async function handleSchedule(request, url, env, admin) {
  const origin = request.headers.get("Origin");
  const allowed = admin
    ? origin && origin !== "null" && env.SCHEDULE_ADMIN_ORIGINS?.split(",").some(site => site.trim() === origin)
    : matchOrigin(origin, env.ALLOWED_ORIGINS);
  const methods = admin ? "GET, POST, OPTIONS" : "GET, OPTIONS";
  const cors = allowed ? {
    ...corsHeaders(origin),
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": admin ? "Authorization, Content-Type" : "Content-Type",
  } : {};
  if (request.method === "OPTIONS") {
    return allowed ? new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } }) : reply(403, "origin");
  }
  if (origin && !allowed) return reply(403, "origin");
  if (request.method !== "GET" && !(admin && request.method === "POST")) {
    return reply(405, "method", { ...cors, Allow: methods });
  }
  if (env.SCHEDULE_LIMITER) {
    const key = (admin ? "admin:" : "public:") + rateKey(request.headers.get("CF-Connecting-IP"));
    if (!(await env.SCHEDULE_LIMITER.limit({ key })).success) return reply(429, "rate_limit", cors);
  }
  if (admin && !await authorized(request.headers.get("Authorization"), env.SCHEDULE_ADMIN_TOKEN)) {
    return reply(401, "authorization", { ...cors, "WWW-Authenticate": "Bearer" });
  }
  if (admin && !allowed) return reply(403, "origin");
  const month = url.searchParams.get("month");
  if (!validMonth(month) || url.searchParams.size !== 1) return reply(400, "invalid", cors, "month");
  let change = null;
  if (request.method === "POST") {
    const type = request.headers.get("Content-Type") || "";
    if (type.split(";")[0].trim().toLowerCase() !== "application/json") return reply(415, "content_type", cors);
    const body = await readBody(request, 8192);
    if (body === null) return reply(413, "too_large", cors);
    try { change = JSON.parse(body); } catch { return reply(400, "invalid_json", cors); }
    const field = invalidChange(change);
    if (field) return reply(400, "invalid", cors, field);
  }
  try {
    const data = await schedule(env.SCHEDULE_DB, month, admin, change);
    if (!data) return reply(400, "invalid", cors, "time");
    return reply(200, null, cors, data);
  } catch {
    return reply(503, "schedule_unavailable", cors);
  }
}

/** 허용 목록에 있는 주소면 그대로 돌려주고, 아니면 null. */
function matchOrigin(origin, allowed) {
  if (!origin || typeof allowed !== "string") return null;
  // 주소 끝의 "/"는 떼고 비교합니다. 브라우저가 보내는 Origin에는 붙지 않습니다.
  const entries = allowed.split(",").map((item) => item.trim().replace(/\/+$/, "")).filter(Boolean);
  for (const entry of entries) {
    if (entry === origin) return origin;
    // "https://*.example.pages.dev"는 맨 앞 이름 한 칸만 바뀌는 주소를 허용합니다
    // (Cloudflare Pages가 배포마다 만드는 미리보기 주소).
    const star = entry.indexOf("://*.");
    if (star < 1) continue;
    const scheme = entry.slice(0, star + 3);
    const suffix = entry.slice(star + 4);
    if (origin.startsWith(scheme) && origin.endsWith(suffix)) {
      const label = origin.slice(scheme.length, origin.length - suffix.length);
      if (/^[a-z0-9-]+$/i.test(label)) return origin;
    }
  }
  return null;
}

/** 같은 곳에서 연달아 보내는지 셀 때 쓰는 값. IPv6는 주소 뒤쪽을 바꿔 가며 보낼 수 있어 앞 64비트만 씁니다. */
function rateKey(ip) {
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;
  // 생략된 0을 먼저 채워야 같은 /64에 속한 축약 주소도 같은 키를 씁니다.
  const [start, end] = ip.split("::");
  const left = start ? start.split(":") : [];
  const right = end ? end.split(":") : [];
  const groups = left.concat(Array(Math.max(0, 8 - left.length - right.length)).fill("0"), right);
  return groups.slice(0, 4).map(group => parseInt(group, 16).toString(16)).join(":");
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** 정해 둔 크기를 넘으면 끝까지 읽지 않고 null을 돌려줍니다. */
async function readBody(request, maxBytes) {
  if (Number(request.headers.get("Content-Length")) > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** 줄바꿈과 제어 문자를 지워 한 줄로 만듭니다. 메일 제목·본문의 줄이 깨지지 않게 합니다. */
function oneLine(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 한국 시간으로 적은 ISO 8601 시각. 예: 2026-12-28T14:05:09+09:00 */
function koreanIso(date) {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, "+09:00");
}

/** 오류면 어느 칸인지(field), 접수됐으면 함께 알릴 값(extra)을 덧붙입니다. */
function reply(status, error, headers = {}, extra) {
  const body = error ? { ok: false, error } : { ok: true };
  Object.assign(body, typeof extra === "string" ? { field: extra } : extra);
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}
