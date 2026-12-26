/**
 * 무료 진단 신청 폼 → 접수 알림 메일 (Cloudflare Worker)
 *
 * 신청 내용을 검증한 뒤, 미리 인증해 둔 받는 주소 한 곳(MAIL_TO)으로만 메일을 보냅니다.
 * 이 Worker는 신청 내용을 저장하지 않고 로그에도 남기지 않습니다. 메일 제목에도 넣지 않습니다.
 * (메일을 전달하는 Cloudflare와 받는 메일함에는 각자의 기준대로 남습니다.)
 *
 * 필요한 설정 (wrangler.jsonc / secret)
 *   EMAIL            send_email 바인딩
 *   MAIL_TO          받는 주소. Cloudflare에서 인증한 주소여야 합니다 (secret)
 *   MAIL_FROM        보내는 주소. wethru.com 주소여야 합니다
 *   ALLOWED_ORIGINS  폼을 둔 사이트 주소 목록 (쉼표로 구분)
 *   RATE_LIMITER     같은 곳에서 연달아 보내는 요청을 막는 바인딩 (없어도 동작)
 */

const MAX_BODY_BYTES = 4096;
const LIMITS = { org: 80, contact: 60, concern: 180, industry: 60 };
const REQUIRED = ["org", "contact", "concern"];

export default {
  async fetch(request, env) {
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

    // 사람 눈에 보이지 않는 칸입니다. 채워져 있으면 자동 프로그램으로 보고,
    // 접수된 것처럼 답하되 메일은 보내지 않습니다.
    if (typeof data.blank === "string" && data.blank.trim() !== "") {
      console.warn("diagnosis-form: 숨긴 칸이 채워진 요청을 버렸습니다.");
      return reply(200, null, cors);
    }

    const fields = {};
    for (const name of Object.keys(LIMITS)) {
      const value = oneLine(data[name]);
      if (value.length > LIMITS[name]) return reply(400, "too_long", cors, name);
      if (!value && REQUIRED.includes(name)) return reply(400, "required", cors, name);
      fields[name] = value;
    }
    if (data.consent !== true) return reply(400, "required", cors, "consent");

    if (!env.EMAIL || !env.MAIL_TO || !env.MAIL_FROM) {
      console.error("diagnosis-form: EMAIL, MAIL_TO, MAIL_FROM 설정이 빠졌습니다.");
      return reply(500, "config", cors);
    }

    const receivedAt = new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date());

    try {
      await env.EMAIL.send({
        to: env.MAIL_TO,
        from: { email: env.MAIL_FROM, name: "위쓰루 진단 신청" },
        subject: `[무료 진단 신청] ${receivedAt} 접수`,
        text: [
          "무료 진단 신청이 들어왔습니다.",
          "",
          `업체명·지역: ${fields.org}`,
          `연락처: ${fields.contact}`,
          `가장 답답한 점: ${fields.concern}`,
          `업종: ${fields.industry || "(적지 않음)"}`,
          "",
          "개인정보 수집·이용 동의: 동의함",
          `신청 일시: ${receivedAt} (한국 시간)`,
          `신청 화면: ${origin}`,
        ].join("\n"),
      });
    } catch (error) {
      // 신청 내용이 로그에 남지 않도록 오류 종류만 적습니다.
      const code = error && typeof error === "object" && "code" in error ? error.code : "";
      console.error("diagnosis-form: 메일 전송 실패", code || (error && error.name) || "unknown");
      return reply(502, "mail", cors);
    }

    return reply(200, null, cors);
  },
};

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
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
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

function reply(status, error, headers = {}, field) {
  const body = error ? { ok: false, error } : { ok: true };
  if (field) body.field = field;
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
