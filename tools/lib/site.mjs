// 빌드·검사가 함께 쓰는 값. 경로, 사이트 설정, 주소 만들기, 문제 보고를 여기서만 정합니다.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const SRC = join(ROOT, "v4");
export const DIST = join(ROOT, "dist");
export const CONFIG_FILE = "tools/site.config.json";
export const NOT_FOUND = "404.html";

export const config = JSON.parse(readFileSync(join(ROOT, CONFIG_FILE), "utf8"));
export const site = config.site;
export const SITE = site.url;
/** 화면과 메타에 쓰는 이름. 예: 위쓰루(WeThru) */
export const BRAND = `${site.name}(${site.alternateName})`;
export const KAKAO_CHAT = `${site.kakaoChannel}/chat`;
/** 화면에 적는 주소. 우편번호가 있으면 앞에 붙입니다. 예: (11350) 경기도 … */
export const ADDRESS = [config.postalCode && `(${config.postalCode})`, config.address].filter(Boolean).join(" ");

export const ROBOTS = { live: "index, follow", preview: "noindex, nofollow" };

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
