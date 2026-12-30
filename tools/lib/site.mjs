// 빌드·검사가 함께 쓰는 값. 경로, 사이트 설정, 주소 만들기, 문제 보고를 여기서만 정합니다.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const SRC = join(ROOT, "v4");
export const DIST = join(ROOT, "dist");
export const CONFIG_FILE = "tools/site.config.json";
export const SCHEDULE_ADMIN = "admin/schedule/index.html";
export const NOT_FOUND = "404.html";

export const config = JSON.parse(readFileSync(join(ROOT, CONFIG_FILE), "utf8"));
export const site = config.site;
export const SITE = site.url;
export const ENGLISH = "en/index.html";
export const GLOBAL_WEB = "en/global/index.html";
export const GLOBAL_SEO = "global-seo/index.html";
export const LANGUAGES = { ko: SITE, en: pageUrl(ENGLISH), "x-default": SITE };
export const BASIC = site.offers.find(({ id }) => id === "basic") ?? {};
export const BASIC_PRICE = `${BASIC.price / 10000}만 원`;
export const BASIC_LIMIT = `초기 ${BASIC.initialClients}곳 한정, 이후 ${BASIC.regularPrice / 10000}만 원`;
export const BASIC_OFFER = `${BASIC.name} ${BASIC_PRICE} (${BASIC_LIMIT})`;
export const HOSTING = "기본 호스팅 월 0원 · 도메인 갱신비 별도";
export const REVIEW = "전환형은 최종 검수본을 보내 드린 날부터 14일 안에 수정 요청이나 이의가 없으면 검수를 마친 것으로 봅니다.";
/** 화면과 메타에 쓰는 이름. 예: 위쓰루(WeThru) */
export const BRAND = `${site.name}(${site.alternateName})`;
export const KAKAO_CHAT = `${site.kakaoChannel}/chat`;
/** 화면에 적는 주소. 우편번호가 있으면 앞에 붙입니다. 예: (11350) 경기도 … */
export const ADDRESS = [config.postalCode && `(${config.postalCode})`, config.address].filter(Boolean).join(" ");

// 명함으로만 안내하는 페이지. 미리보기와 실배포 모두 색인과 사이트맵에서 제외합니다.
export const CARD = "card/index.html";
export const FRANCHISE = "demo/franchise/index.html";
export const DIAGNOSIS_DEMOS = new Set([
  "demo/building-material/index.html", "demo/tailor/index.html",
  "demo/poolvilla/index.html", "demo/wellness/index.html", "demo/clinic/index.html", "demo/cafe/index.html",
]);
export const OFFLINE_PAGES = new Set([
  CARD, FRANCHISE, "demo/tax/index.html", "demo/interior/index.html", "demo/jewelry/index.html",
  ...DIAGNOSIS_DEMOS,
]);
export const ROBOTS = { live: "index, follow", preview: "noindex, nofollow", offline: "noindex, follow" };

// 값이 비어 있으면 화면에 이렇게 보입니다.
export const BLANKS = {
  bizNo: "[발급 후 입력]",
  address: "[발급본 주소 입력]",
  keepPeriod: "[대표 확인: 보관 기간]",
  keepUnsent: "[대표 확인: 못 보낸 신청 보관 기간]",
  mailViewer: "[대표 확인: 메일함을 여는 사람]",
  privacyStart: "[대표 확인: 시행일]",
};

/** 폴더 안의 모든 파일을 상대 경로로 돌려줍니다. */
export function listFiles(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)))
    .sort();
}

/** blog/index.html → https://wethru.com/blog/ */
export function pageUrl(file) {
  return SITE + file.replace(/(^|\/)index\.html$/, "$1");
}

export function escapeHtml(value) {
  return value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

/** 문제를 모았다가 파일별로 묶어 한꺼번에 보여 줍니다. */
export class Problems {
  #byFile = new Map();
  count = 0;

  add(file, message) {
    if (!this.#byFile.has(file)) this.#byFile.set(file, []);
    this.#byFile.get(file).push(message);
    this.count++;
  }

  /** 문제가 있으면 목록을 보여 주고 종료 코드 1로 끝냅니다. */
  stopIfAny(title) {
    if (!this.count) return;
    const list = [...this.#byFile].map(([file, messages]) => `\n${file}\n${messages.map((message) => `  - ${message}`).join("\n")}`);
    console.error(`${title} ${this.count}건${list.join("")}`);
    process.exit(1);
  }
}
