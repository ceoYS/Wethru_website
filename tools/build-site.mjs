// v4/ → dist/ 빌드. 외부 패키지를 쓰지 않습니다.
//
//   node tools/build-site.mjs                미리보기: noindex 유지
//   ALLOW_INDEX=1 node tools/build-site.mjs  실배포: index, follow. 빈칸이 남아 있으면 멈춥니다.
//
// 사업자등록번호·주소·처리방침 값·폼 주소는 tools/site.config.json 한 곳에서만 바꿉니다.
// 처리방침에 빈칸이 있으면 미리보기에서도 폼을 연결하지 않습니다.
// 방문 분석(GA4)과 검색엔진 소유확인 태그는 값이 있어도 실배포 빌드에만 넣습니다.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "v4");
const OUT = join(ROOT, "dist");
const SITE = "https://wethru.com/";
const LIVE = process.env.ALLOW_INDEX === "1";
const config = JSON.parse(readFileSync(join(ROOT, "tools/site.config.json"), "utf8"));

// 이 형식만 사이트에 올립니다. 메모(.md)나 출처 목록(.txt)이 v4/에 들어오면 빌드를 멈춥니다.
const ALLOWED = new Set([".html", ".css", ".js", ".png", ".jpg", ".webp", ".svg", ".woff2"]);
const ALLOWED_FILES = new Set(["robots.txt", "llms.txt"]);

// 옛 주소 → 새 주소. 앞의 셋은 예전 홈페이지, 뒤의 셋은 잘못 공개됐던 내부 문서입니다.
const MOVED = [
  ["showroom", "/cases/"],
  ["showroom/interior", "/cases/"],
  ["showroom/line", "/cases/"],
  ["showroom/verdant", "/cases/"],
  ["demos/atelier", "/cases/#concepts"],
  ["consult", "/#diagnosis"],
  ["service-guide", "/#pricing"],
  ["legacy/service-guide", "/#pricing"],
  ["terms", "/privacy.html#terms"],
];
const BLOCKED = [
  ["/blog/content-map.md", "/blog/"],
  ["/support/SOURCES.md", "/support/"],
  ["/assets/concepts/SOURCES.txt", "/cases/"],
];

// 설정 값 → 화면의 빈칸 표시
const BLANKS = {
  bizNo: "[발급 후 입력]",
  address: "[발급본 주소 입력]",
  keepPeriod: "[대표 확인: 보관 기간]",
  keepUnsent: "[대표 확인: 못 보낸 신청 보관 기간]",
  mailViewer: "[대표 확인: 메일함을 여는 사람]",
  privacyStart: "[대표 확인: 시행일]",
};

// GA4를 켠 실배포 빌드에서만 처리방침 1번 문장을 바꾸고 5번에 한 줄을 더합니다. [원래 문장, 바꿀 문장]
// 그 밖의 빌드는 분석 도구를 쓰지 않으므로 원래 문장이 맞습니다. 2개월은 GA4 관리 화면의 보관 기간과 같아야 합니다.
const KAKAO_LINE = '<a href="https://pf.kakao.com/_wRVBX/chat" target="_blank" rel="noopener">카카오톡 채널</a>로 문의해 주세요.</p>';
const GA_PRIVACY = [
  [
    "이 사이트는 방문 기록을 모으는 쿠키나 분석 도구를 쓰지 않습니다.",
    "방문 통계를 보려고 Google Analytics(Google LLC, 미국)를 쓰며, 쿠키로 본 페이지·들어온 경로·기기 종류·대략적인 지역·진단 신청 여부를 모아 방문자별 기록을 마지막 방문부터 2개월 보관합니다. " +
      '신청서에 적으신 내용은 보내지 않으며, 원하지 않으시면 Google의 차단 프로그램(<a href="https://tools.google.com/dlpage/gaoptout?hl=ko" target="_blank" rel="noopener">tools.google.com/dlpage/gaoptout</a>)을 설치하시면 됩니다.',
  ],
  [
    KAKAO_LINE,
    `${KAKAO_LINE}\n    <p>방문 통계를 내는 일은 Google LLC(미국 · 문의 googlekrsupport@google.com)에 맡깁니다. ` +
      "페이지를 보거나 진단을 신청하실 때 1번에 적은 방문 기록과 접속 IP 주소가 암호화된 통신(HTTPS)으로 미국을 비롯해 Google 서버가 있는 나라에 전송됩니다. " +
      "방문자별 기록은 마지막 방문부터 2개월 보관합니다. 이 전송을 원하지 않으시면 1번에 적은 차단 프로그램을 설치하시면 됩니다.</p>",
  ],
];

const errors = [];
const fail = (message) => errors.push(message);

const files = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(SRC, join(entry.parentPath, entry.name)))
  .sort();
for (const file of files) {
  if (!ALLOWED.has(extname(file)) && !ALLOWED_FILES.has(file)) fail(`사이트에 올리면 안 되는 파일: v4/${file}`);
}

checkConfig();

rmSync(OUT, { recursive: true, force: true });
const pages = [];
for (const file of files) {
  const target = join(OUT, file);
  mkdirSync(dirname(target), { recursive: true });
  if (extname(file) !== ".html") {
    cpSync(join(SRC, file), target);
    continue;
  }
  const html = renderPage(file, readFileSync(join(SRC, file), "utf8"));
  writeFileSync(target, html);
  if (file !== "404.html") pages.push({ file, html });
}
writeFileSync(join(OUT, "sitemap.xml"), sitemap());
writeFileSync(join(OUT, "_redirects"), redirects());
if (LIVE) writeStubs();
else writeFileSync(join(OUT, "_headers"), "/*\n  X-Robots-Tag: noindex, nofollow\n");

if (errors.length) {
  rmSync(OUT, { recursive: true, force: true });
  stop();
}
console.log(`${LIVE ? "실배포(index, follow)" : "미리보기(noindex)"} 빌드 완료: dist/ · ${pages.length}쪽 + 404`);

function checkConfig() {
  if (config.bizNo && !validBizNo(config.bizNo)) fail(`사업자등록번호를 다시 확인하세요(000-00-00000, 검증번호 불일치): ${config.bizNo}`);
  if (config.formEndpoint && !/^https:\/\/[^\s"<>]+$/.test(config.formEndpoint)) fail("formEndpoint는 https:// 주소여야 합니다.");
  if (config.gaMeasurementId && !/^G-[A-Z0-9]+$/.test(config.gaMeasurementId)) fail(`gaMeasurementId는 G-로 시작하는 측정 ID여야 합니다: ${config.gaMeasurementId}`);
  for (const key of ["googleSiteVerification", "naverSiteVerification"]) {
    if (config[key] && !/^[\w-]+$/.test(config[key])) fail(`${key}에는 태그 전체가 아니라 content="…" 안의 값만 넣습니다: ${config[key]}`);
  }
  if (!LIVE) return;
  if (!config.bizNo) fail("사업자등록번호(bizNo)가 비어 있습니다.");
  if (!config.address) fail("사업장 주소(address)가 비어 있습니다.");
  if (!config.formEndpoint) fail("진단 폼 전송 주소(formEndpoint)가 비어 있습니다.");
}

/** 국세청 검증번호 규칙으로 오타를 잡습니다. */
function validBizNo(value) {
  if (!/^\d{3}-\d{2}-\d{5}$/.test(value)) return false;
  const digits = [...value.replaceAll("-", "")].map(Number);
  const sum = [1, 3, 7, 1, 3, 7, 1, 3, 5].reduce((total, weight, i) => total + weight * digits[i], 0);
  return (10 - ((sum + Math.floor((digits[8] * 5) / 10)) % 10)) % 10 === digits[9];
}

function renderPage(file, source) {
  let html = source;
  const swap = (from, to) => {
    if (html.split(from).length !== 2) fail(`v4/${file}: 한 번 있어야 할 문구가 ${html.split(from).length - 1}번 있습니다 — ${from}`);
    html = html.replace(from, () => to);
  };

  if (file !== "404.html") {
    if (LIVE) swap('<meta name="robots" content="noindex, nofollow">', '<meta name="robots" content="index, follow">');
    if (!html.includes(`<link rel="canonical" href="${pageUrl(file)}">`)) fail(`v4/${file}: canonical이 ${pageUrl(file)}이 아닙니다.`);
  }
  for (const [key, blank] of Object.entries(BLANKS)) {
    if (config[key]) html = html.replaceAll(blank, () => escapeHtml(config[key]));
  }

  if (file === "index.html") {
    if (config.formEndpoint) swap('data-endpoint=""', `data-endpoint="${escapeHtml(config.formEndpoint)}"`);
    const facts = {};
    if (config.bizNo) facts.taxID = config.bizNo;
    if (config.address) facts.address = { "@type": "PostalAddress", streetAddress: config.address, addressCountry: "KR" };
    const legalName = '"legalName": "위쓰루(WeThru)",';
    const extra = Object.entries(facts).map(([key, value]) => `\n      "${key}": ${JSON.stringify(value).replaceAll("<", "\\u003c")},`).join("");
    if (extra) swap(legalName, legalName + extra);
  }
  if (file === "privacy.html" && config.formEndpoint) {
    swap(
      "미리보기용 초안입니다. 현재 진단 폼에 입력한 정보는 전송하거나 저장하지 않습니다. 아래 내용은 신청 접수를 시작하는 날부터 적용합니다.",
      "무료 진단을 신청하실 때 남기신 정보를 어디에 쓰고 언제 지우는지 적었습니다.",
    );
  }
  if (LIVE || config.formEndpoint) {
    for (const [blank] of html.matchAll(/\[대표 확인[^\]]*\]/g)) fail(`v4/${file}: ${blank}`);
  }
  if (LIVE && file !== "404.html") {
    const tags = headTags(file);
    if (tags) swap("</head>", `${tags}</head>`);
    if (config.gaMeasurementId && file === "privacy.html") for (const [from, to] of GA_PRIVACY) swap(from, to);
  }
  if (LIVE) {
    swap("<span>v5 미리보기 · 인테리어 전용 · 비공개 검토용</span>", "<span>인테리어·리모델링 업체 전용</span>");
    if (file === "business-plan/index.html") {
      swap("위쓰루(WeThru)는 사업자등록 발급을 진행하고 있습니다. 세금계산서는 등록을 마친 뒤 발행합니다. 모든 금액은", "모든 금액은");
    }
  }

  // 내부 링크를 canonical과 같은 주소로 맞춥니다. blog/index.html → blog/, index.html#faq → ./#faq
  return html.replace(/href="((?:\.\.\/)*(?:[a-z-]+\/)*)index\.html(?=["?#])/g, (_, path) => `href="${path || "./"}`);
}

/** 소유확인 태그는 검색엔진이 확인하는 첫 화면에만, GA4는 39쪽 모두에 넣습니다. */
function headTags(file) {
  const { gaMeasurementId: ga, googleSiteVerification: google, naverSiteVerification: naver } = config;
  let tags = "";
  if (file === "index.html") {
    if (google) tags += `<meta name="google-site-verification" content="${google}">\n`;
    if (naver) tags += `<meta name="naver-site-verification" content="${naver}">\n`;
  }
  if (ga) {
    tags +=
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script>\n` +
      `<script>window.dataLayer = window.dataLayer || []; function gtag() { dataLayer.push(arguments); } gtag("js", new Date()); gtag("config", "${ga}");</script>\n`;
  }
  return tags;
}

function pageUrl(file) {
  return SITE + file.replace(/(^|\/)index\.html$/, "$1");
}

function sitemap() {
  const rows = pages.map(({ file, html }) => {
    // 글은 화면에 적힌 날짜를 씁니다. 나머지는 수정일을 관리하지 않으므로 넣지 않습니다.
    const date = html.match(/"dateModified": "(\d{4}-\d{2}-\d{2})"/)?.[1];
    return `  <url><loc>${pageUrl(file)}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`;
}

/** Cloudflare Pages용 301. GitHub Pages는 이 파일을 읽지 않습니다. */
function redirects() {
  const rules = [...BLOCKED.map(([from, to]) => `${from} ${to} 301`), "/support.html /support/ 301"];
  for (const [from, to] of MOVED) rules.push(`/${from} ${to} 301`, `/${from}/ ${to} 301`, `/${from}.html ${to} 301`);
  return rules.join("\n") + "\n";
}

/** GitHub Pages용. 서버 301을 쓸 수 없어, 열자마자 새 주소로 보내는 페이지를 둡니다. */
function writeStubs() {
  const stubs = [["support.html", "/support/"]];
  for (const [from, to] of MOVED) stubs.push([`${from}.html`, to], [`${from}/index.html`, to]);
  for (const [file, to] of stubs) {
    const url = SITE + to.slice(1);
    const target = join(OUT, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(
      target,
      `<!DOCTYPE html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<title>옮긴 페이지 | 위쓰루(WeThru)</title>\n` +
        `<meta http-equiv="refresh" content="0; url=${url}">\n<link rel="canonical" href="${url.split("#")[0]}">\n</head>\n` +
        `<body><p><a href="${url}">새 주소로 이동합니다.</a></p></body>\n</html>\n`,
    );
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function stop() {
  console.error(`빌드를 멈췄습니다. 고칠 곳 ${errors.length}건:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
