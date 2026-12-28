/**
 * 신청자에게 보내는 접수 확인 메일 (자동 회신)
 *
 * 접수 사실만 알리는 메일입니다. 가격·할인·상품 소개를 넣지 않습니다. 그런 문장이 들어가면
 * 광고성 정보가 되어, 수신에 동의하지 않은 분께는 보낼 수 없습니다.
 *
 * Cloudflare 무료 요금제는 인증해 둔 주소로만 메일을 보낼 수 있어, 신청자에게는 Resend로 보냅니다.
 *
 * 필요한 설정 (wrangler.jsonc / secret)
 *   RESEND_API_KEY   Resend 발송 키 (secret). 없으면 자동 회신만 건너뛰고 접수는 그대로 됩니다
 *   REPLY_GUARD      같은 주소로 1시간 안에 두 번, 하루에 정해 둔 수보다 많이 보내지 않게 막는 Durable Object
 *   MAIL_FROM        보내는 주소
 *   REPLY_TO         답장을 받을 주소
 */

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;
const WINDOW_MS = 60 * 60 * 1000;
// 누군가 주소를 바꿔 가며 남에게 메일을 보내게 하는 일을 막는 한도입니다. 진단은 주 3곳만 받으므로 넉넉합니다.
const DAILY_MAX = 30;
const CHECKLIST_URL = "https://wethru.com/blog/local-conversion-checklist.html";

/** 접수 확인 메일 한 통을 보냅니다. 실패해도 접수에는 영향이 없도록 오류를 밖으로 던지지 않습니다. */
export async function sendAutoReply(env, { email, org }) {
  if (!env.RESEND_API_KEY || !env.REPLY_GUARD || !env.MAIL_FROM || !env.REPLY_TO) {
    console.warn("diagnosis-form: 자동 회신 설정이 없어 접수 확인 메일을 보내지 않았습니다.");
    return "off";
  }
  try {
    const guard = env.REPLY_GUARD.get(env.REPLY_GUARD.idFromName(await sha256(email.toLowerCase())));
    const release = () => guard.fetch("https://guard/release", { method: "POST" });
    const reserved = await guard.fetch("https://guard/reserve", { method: "POST" });
    if (reserved.status === 409) return "duplicate";
    if (!reserved.ok) throw new Error("guard");

    const total = env.REPLY_GUARD.get(env.REPLY_GUARD.idFromName("total"));
    const counted = await total.fetch("https://guard/count", { method: "POST" });
    if (!counted.ok) {
      await release();
      console.warn("diagnosis-form: 하루 발송 한도를 넘어 접수 확인 메일을 보내지 않았습니다.");
      return "limit";
    }

    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        // Resend는 이 값이 없는 요청을 403으로 거절합니다. Workers는 자동으로 붙여 주지 않습니다.
        "User-Agent": "diagnosis-form/1.0",
      },
      body: JSON.stringify(buildMessage(env, { email, org })),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (response.ok) return "sent";

    // 거절당한 것이 확실할 때(4xx)만 막아 둔 것을 풉니다. 서버 오류(5xx)나 응답을 못 받은 경우에는
    // 이미 발송됐을 수 있어 그대로 둡니다.
    if (response.status < 500) await release();
    console.error("diagnosis-form: 접수 확인 메일 전송 실패", response.status);
    return "failed";
  } catch (error) {
    // 신청자 주소가 로그에 남지 않도록 오류 종류만 적습니다.
    console.error("diagnosis-form: 접수 확인 메일 전송 실패", (error && error.name) || "unknown");
    return "failed";
  }
}

export function buildMessage(env, { email, org }) {
  const name = displayName(org);
  return {
    from: `위쓰루 <${env.MAIL_FROM}>`,
    to: [email],
    reply_to: env.REPLY_TO,
    subject: `[위쓰루] 무료 진단 1장 접수 확인${name ? ` (${name})` : ""}`,
    text: [
      `${name ? `${name} ` : ""}무료 진단 1장 신청이 정상 접수되었습니다.`,
      `영업일 기준 24시간 안에 ${env.REPLY_TO}에서 보내드립니다.`,
      `기다리시는 동안 직접 먼저 확인해 보실 수 있는 점검표입니다: ${CHECKLIST_URL}`,
      "영업 전화는 드리지 않습니다. 신청 내용 수정이 필요하면 이 메일에 바로 답장해 주세요.",
      `보내는 곳: 위쓰루 / ${env.REPLY_TO}`,
    ].join("\n\n"),
    // 부재중 자동 응답끼리 메일을 주고받지 않게 하는 표시입니다.
    headers: { "Auto-Submitted": "auto-replied" },
  };
}

// "서울 상도동"처럼 지역만 적은 조각. "한빛가구"의 "구"는 지역으로 보지 않습니다.
const AREA = /^(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)(?:특별시|광역시|특별자치시|특별자치도|도|시)?(?:\s+(?!\S*가구$)\S+[시군구읍면동])*$/;

/**
 * "○○인테리어 · 서울 상도동"에서 상호만 꺼냅니다.
 * 이 폼으로 남의 주소에 엉뚱한 문구를 보내는 일을 막기 위해, 링크·메일 주소·전화번호가 들었거나
 * 상호치고 너무 길면 빈 값을 돌려주고 상호 없이 보냅니다.
 */
export function displayName(org) {
  const text = org.replace(/\p{DI}/gu, ""); // 눈에 보이지 않는 글자
  // 전각 글자(０１０, ．)로 바꿔 적은 것도 걸리도록 보통 글자로 고쳐서 검사합니다.
  const plain = text.normalize("NFKC");
  if (/:\/\/|www\.|@|[.。]\p{L}{2,}/iu.test(plain) || (plain.match(/\p{Nd}/gu) || []).length >= 7) return "";
  // "공간·집 · 서울"의 상호가 잘리지 않게, 띄어 쓴 구분 기호로 먼저 나눕니다.
  let parts = text.split(/\s+[·•ㆍ|/]\s+|\s*,\s*|\s+[-–—]\s+/).filter(Boolean);
  if (parts.length === 1) parts = text.split(/\s*[·•ㆍ|/]\s*/).filter(Boolean);
  const name = parts.find((part) => /[\p{L}\p{N}○]/u.test(part) && !AREA.test(part)) || "";
  return name.length > 30 ? "" : name;
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * 메일 주소 하나마다 하나씩 생기는 잠금입니다. 주소는 알아볼 수 없는 값(SHA-256)으로 바꿔 이름으로만 쓰고,
 * 저장하는 것은 "언제까지 막을지" 시각뿐입니다. 1시간이 지나면 스스로 지웁니다.
 * "total"이라는 이름 하나만 따로 써서 그날 보낸 수를 셉니다.
 * KV는 방금 쓴 값이 바로 보이지 않을 수 있어 연달아 누른 신청을 막지 못합니다.
 */
export class ReplyGuard {
  constructor(state) {
    this.storage = state.storage;
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/release") {
      await this.clear();
      return new Response(null, { status: 204 });
    }
    if (pathname === "/count") {
      const day = new Date().toISOString().slice(0, 10);
      const saved = await this.storage.get("sent");
      const count = saved && saved.day === day ? saved.count : 0;
      if (count >= DAILY_MAX) return new Response(null, { status: 429 });
      await this.storage.put("sent", { day, count: count + 1 });
      return new Response(null, { status: 204 });
    }
    const until = await this.storage.get("until");
    if (until && until > Date.now()) return new Response(null, { status: 409 });
    const next = Date.now() + WINDOW_MS;
    await this.storage.put("until", next);
    await this.storage.setAlarm(next);
    return new Response(null, { status: 201 });
  }

  async alarm() {
    await this.clear();
  }

  async clear() {
    await this.storage.deleteAlarm();
    await this.storage.deleteAll();
  }
}
