// dist/ 검사. 하나라도 틀리면 파일별 원인을 보여 주고 종료 코드 1로 끝납니다.
//   node tools/check-site.mjs
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { BASIC, BASIC_OFFER, CARD, DIST, ENGLISH, FRANCHISE, GLOBAL_SEO, GLOBAL_WEB, HOSTING, NOT_FOUND, OFFLINE_PAGES, REVIEW, Problems, ROBOTS, SCHEDULE_ADMIN, SITE, config, escapeHtml, listFiles, pageUrl, site } from "./lib/site.mjs";
import { INSIGHTS, alternates, isEnglish, isGuide } from "./lib/english.mjs";
import { plainText, readFaq } from "./lib/source.mjs";

// 사이트에 나오면 안 되는 주소와 문구
// 비공개 고객명은 검사 패턴에도 원문을 남기지 않습니다.
const privateName = /\ub178\ucee4\uc2a4|\x6b\x6e\x6f\x63\x6b\x65\x72\x73/i;
const BANNED = [
  ...["interior.wethru.com", "plan.wethru.com", "profile.wethru.com", "pages.dev", "nitual", "나이츄얼"],
  ...["간이과세", "content-map", "클로드", "Claude"],
  "준비 작업", "기초 공사", "첫 달 준비비", "운영 준비비", "둘째 달부터 월 59만 원",
  "마케팅", "검색최적화", "비즈프로필", "네이버 플레이스", "정적 HTML", "영업 전화 없이",
  "주 3곳", "한 주에 3곳", "피팅 일정을 둡니다", "연락처를 맞추고", "발행", "무약정", "원본은",
  "workers/diagnosis-form", "업종만 남겨", "월 유지비 0원", "eiec.kdi.re.kr/policy/materialView.do?num=291459",
  "VAT", // 화면 표기는 "부가세"로 통일
];
// 로고에 넣었다가 안드로이드에서 지글거려 뺀 스타일입니다.
const BANNED_STYLES = ["drop-shadow"];
const BLANK = /\[(?:발급|대표 확인)/;
const LD_JSON = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;

const problems = new Problems();
if (!existsSync(DIST)) {
  problems.add("dist/", "빌드 결과가 없습니다. 먼저 node tools/build-site.mjs를 실행하세요.");
  problems.stopIfAny("검사를 못 했습니다. 문제");
}

const files = listFiles(DIST);
const texts = new Map(files.filter((file) => /\.(html|css|js|txt|xml|svg)$/.test(file)).map((file) => [file, readFileSync(join(DIST, file), "utf8")]));
const html = new Map([...texts].filter(([file]) => file.endsWith(".html")));
const pages = [...html].filter(([file, text]) => file !== NOT_FOUND && !text.includes('http-equiv="refresh"'));
const customerPages = pages.filter(([file]) => file !== SCHEDULE_ADMIN);
const publicPages = customerPages.filter(([file]) => !OFFLINE_PAGES.has(file));
const count = { schemas: 0, links: 0 };

checkFiles();
checkBusinessInfo();
for (const file of OFFLINE_PAGES) {
  const text = html.get(file) ?? "";
  const fail = (reason) => problems.add(file, reason);
  if (!text.includes(`<meta name="robots" content="${ROBOTS.offline}">`)) fail("명함·샘플은 noindex, follow여야 합니다.");
  if (/검색최적화|네이버 플레이스|비즈프로필|마케팅/.test(text)) {
    fail("명함과 업종 샘플에 쓰지 않는 문구가 들어갔습니다.");
  }
  if (file !== CARD) {
    const phone = site.phone?.replace(/\D/g, "");
    if (/tel:/i.test(text) || (phone && text.replace(/[\s()-]/g, "").includes(phone))) {
      fail("업종 샘플에 실제 연락처나 전화 링크가 있습니다.");
    }
    if (/<svg\b|[.]svg["']/i.test(text)) fail("업종 샘플에는 사진을 사용하세요.");
    if (!text.includes("가상 업체") || !text.includes("02-0000-0000")) fail("가상 업체와 예시 번호를 확인하세요.");
    if (file === FRANCHISE) {
      if (!text.includes("가상 업체(파도낙지)") || !text.includes("상권별 운영 준비")) fail("가상 업체 표시와 상권별 운영 안내를 확인하세요.");
      if (/매출|수익률|4,280|3,840|4,060/.test(text)) fail("가맹 샘플에 매출 보장 표현이나 가상 월매출 금액이 있습니다.");
    }
  }
  if (file === CARD) {
    for (const path of [...OFFLINE_PAGES].filter(page => page !== CARD)) {
      if (!text.includes(`href="${new URL(pageUrl(path)).pathname}"`)) fail(`샘플 연결 누락: ${path}`);
    }
  } else {
    const labeled = file === FRANCHISE
      ? text.includes("예시 브랜드 · ")
      : /<footer\b[^>]*>[\s\S]*위쓰루 제작 예시 · 가상 업체 화면[\s\S]*<\/footer>/.test(text)
        && !text.includes('class="demo-strip"');
    if (!labeled || !text.includes('href="/card/"')) fail("샘플 표시와 명함 링크를 확인하세요.");
    if (!text.includes('<form method="dialog"') || /data-endpoint=|\s(?:form)?action=/.test(text)) fail("샘플 폼은 실제로 전송하면 안 됩니다.");
  }
}
for (const [file, text] of pages) checkPage(file, text);
const { robots, tracked } = checkBuildKind();
checkSchedule(robots === ROBOTS.live);
checkLinks();
const { locs, posts } = checkSitemap();

console.log(
  `페이지 ${pages.length} · robots "${robots}" (명함·샘플 ${OFFLINE_PAGES.size}쪽 "${ROBOTS.offline}") · JSON-LD ${count.schemas} · 내부 링크 ${count.links} · sitemap ${locs}(블로그 ${posts}) · 이동 페이지 ${html.size - pages.length - 1} · GA4 ${tracked}쪽`,
);
problems.stopIfAny("검사에서 걸렸습니다. 문제");
console.log("문제 0건");

function checkFiles() {
  for (const file of files) {
    if (privateName.test(file)) problems.add(file, "공개 협의 전인 고객명이 파일명에 포함되어 있습니다.");
    if (/\.(md|txt|json|map)$/.test(file) && !["robots.txt", "llms.txt"].includes(file)) problems.add(file, "공개하면 안 되는 파일입니다.");
  }
  for (const [file, text] of texts) {
    if (privateName.test(text)) problems.add(file, "공개 협의 전인 고객명이 포함되어 있습니다.");
    for (const word of BANNED) if (text.includes(word)) problems.add(file, `금지 문구 "${word}"`);
    for (const style of BANNED_STYLES) if (text.includes(style)) problems.add(file, `쓰지 않기로 한 스타일 "${style}"`);
    for (const [number] of text.matchAll(/(?<!\d)\d{3}-\d{2}-\d{5}(?!\d)/g)) if (number !== config.bizNo) problems.add(file, `설정과 다른 사업자등록번호: ${number}`);
    if (!file.endsWith(".html")) continue;
    if (/\{\{|\}\}/.test(text)) problems.add(file, "채우지 못한 표시 {{…}}가 남아 있습니다.");
    if (text.includes("<!--")) problems.add(file, "작업 메모(<!-- -->)가 남아 있습니다.");
  }
}

function checkBusinessInfo() {
  for (const file of ["index.html", "privacy.html", "estimate/index.html", "llms.txt"]) {
    const text = texts.get(file) ?? "";
    for (const term of [BASIC_OFFER, REVIEW]) if (!text.includes(term)) problems.add(file, `상품 조건 누락: ${term}`);
    if (file !== "privacy.html" && !text.includes(HOSTING)) problems.add(file, "기본 호스팅과 도메인 갱신비 안내가 없습니다.");
  }
  const calculator = texts.get("calculator/index.html") ?? "";
  for (const term of [BASIC_OFFER, HOSTING, `name="fee" value="${BASIC.price}" checked`,
                      `name="fee" value="${BASIC.regularPrice}"`, 'href="/#diagnosis"']) {
    if (!calculator.includes(term)) problems.add("calculator/index.html", `유지비 계산기 요금·조건·링크 확인: ${term}`);
  }
  const llms = texts.get("llms.txt") ?? "";
  if (!llms.includes(pageUrl("calculator/index.html"))) problems.add("llms.txt", "유지비 계산기 주소가 없습니다.");
  for (const term of [config.openingDate, config.address, config.taxType, pageUrl(ENGLISH)]) {
    if (term && !llms.includes(term)) problems.add("llms.txt", `사업자 정보 또는 영문 주소 누락: ${term}`);
  }
  for (const [file, text] of [...customerPages, [NOT_FOUND, html.get(NOT_FOUND) ?? ""]]) {
    const footer = text.split('<footer class="site-footer">')[1] ?? "";
    for (const term of [config.bizNo, config.taxType, config.openingDate, config.address, site.email]) {
      if (term && !footer.includes(escapeHtml(term))) problems.add(file, `푸터 사업자 정보 누락: ${term}`);
    }
  }
}

function checkPlans(text, fail) {
  const inputs = [...text.matchAll(/<input\b[^>]*name="(?:build|monthly|setup)"[^>]*>/g)].map(match => match[0]);
  // 맞춤형은 상담 후 견적이라 요금 대조에서 빼고, 금액이나 기본 선택이 붙지 않았는지만 본다.
  const custom = inputs.filter(input => input.includes('value="custom"'));
  const choices = inputs.filter(input => !custom.includes(input));
  if (custom.length > 1 || custom.some(input => !input.includes('name="build"') || input.includes("data-price") || input.includes(" checked"))) {
    fail("맞춤형 선택 항목은 금액과 기본 선택 없이 하나만 두세요.");
  }
  const groups = { basic: "build", conversion: "build", none: "monthly", monthly: "monthly", reels: "monthly" };
  if (choices.length !== 5 || site.offers.length !== 5) fail("제작 2종과 선택 관리 3종을 확인하세요.");
  for (const [id, group] of Object.entries(groups)) {
    const offer = site.offers.find(item => item.id === id);
    const items = choices.filter(input => input.includes(`value="${id}"`));
    if (!offer || items.length !== 1 || !items[0].includes(`name="${group}"`) || !items[0].includes('type="radio"')
        || !items[0].includes(`data-price="${offer.price}"`) || items[0].includes(" checked") !== ["basic", "none"].includes(id)) {
      fail(`선택 항목의 종류·금액·기본값이 설정과 다릅니다: ${id}`);
    }
  }
}

function checkHome(text, fail) {
  const sections = [...text.matchAll(/<section\b[^>]*id="([^"]+)"/g)].map(match => match[1]);
  if (sections.join() !== "top,search,work,before-after,service,process,pricing,report,faq,diagnosis") fail("홈 10개 섹션 순서를 확인하세요.");
  const industries = ["jewelry", "franchise", "tailor", "building-material"];
  const demos = [...text.matchAll(/data-href="demo\/([^/]+)\/"/g)].map(match => match[1]);
  if (demos.join() !== industries.join()) fail("첫 화면 시안 4종의 순서가 다릅니다.");
  for (const id of industries) {
    if (!text.includes(`aria-controls="example-${id}"`) || !text.includes(`id="example-${id}"`)) fail(`업종별 전후 비교가 없습니다: ${id}`);
  }
  for (const term of ["wethru-wordmark-white.png", "가상 답변 예시", "이끼아카이브", "https://ikkiarchive.com/#contact",
    'class="ui-stack"', 'class="ui-ch"', 'class="ui-table"', 'id="plan-first"', 'id="plan-next"', "답변 30개",
    'name="contactMethod" value="email"', 'name="contactMethod" value="kakao"', 'name="consent"', 'name="promotion"',
    'name="marketing"', config.keepPeriod, "비용 0원 · 메일이나 카톡으로 결과만 보내 드립니다."]) {
    if (!text.includes(term)) fail(`홈 화면 필수 내용 누락: ${term}`);
  }
  if ((text.match(/측정 후 표시/g) ?? []).length < 2) fail("AI 언급·링크 결과를 측정 전에는 구분해 표시하세요.");
}

function checkPage(file, text) {
  const fail = (message) => problems.add(file, message);
  const attr = (pattern) => text.match(pattern)?.[1];
  const url = pageUrl(file);
  if (attr(/<link rel="canonical" href="([^"]*)"/) !== url) fail(`canonical이 ${url}이 아닙니다.`);
  if (attr(/<meta property="og:url" content="([^"]*)"/) !== url) fail(`og:url이 ${url}이 아닙니다.`);
  const english = isEnglish(file);
  if ([ENGLISH, GLOBAL_WEB, GLOBAL_SEO].includes(file) && /\bAI\b/i.test(text)) fail("신규 서비스에서는 요청된 검색 서비스명을 써 주세요.");
  if (attr(/<html lang="([^"]+)"/) !== (english ? "en" : "ko")) fail("문서 언어가 잘못되었습니다.");
  if (attr(/<meta property="og:locale" content="([^"]+)"/) !== (english ? "en_US" : "ko_KR")) fail("OG 언어가 다릅니다.");
  if (english || file === "index.html" || file === GLOBAL_SEO) {
    for (const [lang, href] of Object.entries(alternates(file))) {
      if (!text.includes(`rel="alternate" hreflang="${lang}" href="${href}"`)) fail(`hreflang 주소가 다릅니다: ${lang}`);
    }
  }
  if (english && !text.includes(`href="mailto:${site.email}`)) fail("영문 상담 메일 링크가 없습니다.");
  const image = attr(/<meta property="og:image" content="([^"]*)"/) ?? "";
  if (!image.startsWith(SITE) || !existsSync(join(DIST, image.slice(SITE.length)))) fail(`og:image 파일이 없습니다: ${image || "태그 없음"}`);
  if (!text.includes('<meta name="twitter:card" content="summary_large_image">')) fail("twitter:card가 없습니다.");
  const headings = text.match(/<h1[\s>]/g)?.length ?? 0;
  if (headings !== 1) fail(`h1이 ${headings}개입니다.`);
  if (file === "index.html" && !text.includes('<meta name="business-profile-verification"')) fail("business-profile-verification 태그가 없습니다.");
  if (file === "index.html" || (file === ENGLISH && config.formEndpoint)) {
    const preview = file === "index.html" && text.includes(`<meta name="robots" content="${ROBOTS.preview}">`);
    const endpoint = preview ? "" : escapeHtml(config.formEndpoint);
    if (text.split(`data-endpoint="${endpoint}"`).length !== 2) fail("문의 폼 전송 주소가 현재 빌드 설정과 다릅니다.");
    if (preview && config.formEndpoint && text.includes(config.formEndpoint)) fail("미리보기에 실제 진단 접수 주소가 노출되었습니다.");
  }
  if (file === "index.html") checkHome(text, fail);
  if (file === "estimate/index.html" || file === "index.html") checkPlans(text, fail);

  const blocks = [...text.matchAll(LD_JSON)];
  if (!blocks.length) fail("JSON-LD가 없습니다.");
  for (const [, body] of blocks) {
    try {
      const data = JSON.parse(body);
      if (data["@context"] !== "https://schema.org") fail("JSON-LD @context가 다릅니다.");
      if (english && file !== ENGLISH) {
        const page = data["@graph"]?.find(item => item["@type"] === (file === INSIGHTS ? "CollectionPage" : "WebPage"));
        if (page?.url !== url || page?.inLanguage !== "en") fail("영문 페이지의 URL과 언어를 확인하세요.");
        if (isGuide(file)) {
          const article = data["@graph"].find(item => item["@type"] === "Article");
          const heading = plainText(attr(/<h1[^>]*>([\s\S]*?)<\/h1>/) ?? "");
          if (article?.url !== url || article?.inLanguage !== "en" || article?.headline !== heading ||
              article?.image !== image || !article?.datePublished || article.datePublished !== attr(/<time datetime="([^"]+)"/) ||
              article?.description !== page?.description || !text.includes('property="og:type" content="article"')) {
            fail("영문 글의 Article 정보 또는 OG 유형을 확인하세요.");
          }
        }
      }
      if ([ENGLISH, GLOBAL_WEB, GLOBAL_SEO, "index.html"].includes(file)) {
        const org = data["@graph"]?.find(item => item["@type"] === "Organization");
        const service = data["@graph"]?.find(item => item["@type"] === "Service");
        if (!org || !service || service.provider?.["@id"] !== org["@id"]) fail("서비스와 사업자 연결을 확인하세요.");
        if (file !== "index.html") {
          if (service?.url !== url || !image.endsWith("/share.jpg")) fail("서비스 주소와 전용 공유 이미지를 확인하세요.");
          const questions = data["@graph"].find(item => item["@type"] === "FAQPage")?.mainEntity;
          const visible = readFaq(text.replace(LD_JSON, ""), fail);
          if (visible.length !== (file === ENGLISH ? 6 : 3) || questions?.length !== visible.length ||
              visible.some(({ question, answer }, i) => questions[i].name !== question || questions[i].acceptedAnswer?.text !== answer)) {
            fail("화면의 FAQ와 FAQPage 문답을 확인하세요.");
          }
        } else {
          for (const { name, price } of site.offers) {
            const offer = service?.offers?.find(item => item.name === name);
            if (!offer || Number(offer.price) !== price || offer.priceCurrency !== "KRW") fail(`구조화된 상품 정보의 금액을 확인하세요: ${name}`);
          }
          const basic = service?.offers?.find(item => item.name === BASIC.name);
          if (Number(basic?.price) !== BASIC.price || !basic?.description?.includes(BASIC_OFFER)) fail("Offer 기본형 금액·조건이 다릅니다.");
        }
      }
      if (BLANK.test(body)) fail("JSON-LD에 빈칸 표시가 있습니다.");
      const entity = body.match(/&#?\w+;/)?.[0];
      if (entity) fail(`JSON-LD에 풀지 못한 문자가 있습니다: ${entity}`);
      count.schemas++;
    } catch (error) {
      fail(`JSON-LD 문법 오류: ${error.message}`);
    }
  }
}

/** 미리보기와 실배포에 각각 있어야 할 것과 없어야 할 것 */
function checkBuildKind() {
  for (const [file, text] of html) {
    if (text.includes("assets/utm.js") !== (file !== SCHEDULE_ADMIN)) {
      problems.add(file, "일정 관리 화면을 제외한 모든 진입 페이지에 UTM 스크립트가 필요합니다.");
    }
  }
  for (const [name, pattern] of [["title", /<title>([^<]*)</], ["description", /<meta name="description" content="([^"]*)"/]]) {
    const seen = new Map();
    for (const [file, text] of pages) {
      const value = text.match(pattern)?.[1];
      if (!value) problems.add(file, `${name}이 없습니다.`);
      else if (seen.has(value)) problems.add(file, `${name}이 ${seen.get(value)}와 같습니다.`);
      seen.set(value, file);
    }
  }
  const kinds = new Set(publicPages.map(([, text]) => text.match(/<meta name="robots" content="([^"]*)"/)?.[1]));
  const robots = [...kinds].join(" / ");
  if (kinds.size !== 1 || ![ROBOTS.live, ROBOTS.preview].includes(robots)) problems.add("robots", `값이 섞여 있습니다: ${robots}`);
  if (kinds.has(ROBOTS.live)) for (const [file, text] of html) if (BLANK.test(text)) problems.add(file, "빈칸 표시가 남아 있습니다.");
  if (kinds.has(ROBOTS.preview)) {
    for (const [file, text] of html) if (/googletagmanager|(?:google|naver)-site-verification/.test(text)) problems.add(file, "미리보기에 분석·소유확인 태그가 들어갔습니다.");
  }
  const tracked = pages.filter(([, text]) => text.includes("googletagmanager.com/gtag/js")).length;
  if (kinds.has(ROBOTS.live)) {
    const home = html.get("index.html") ?? "";
    for (const [name, token] of [["google", config.googleSiteVerification], ["naver", config.naverSiteVerification]]) {
      if (token && !home.includes(`name="${name}-site-verification" content="${token}"`)) problems.add("index.html", `${name} 소유 확인 태그가 다릅니다.`);
    }
    if (config.gaMeasurementId && !customerPages.every(([, text]) => text.includes(`gtag/js?id=${config.gaMeasurementId}`))) {
      problems.add("GA4", "설정된 측정 ID를 가진 태그가 누락된 페이지가 있습니다.");
    }
  }
  if (tracked && tracked !== customerPages.length) problems.add("GA4", `${customerPages.length}쪽 중 ${tracked}쪽에만 있습니다.`);
  if (html.get("privacy.html")?.includes("Google Analytics") !== tracked > 0) problems.add("privacy.html", "방문 분석 안내가 실제 GA4 사용 여부와 다릅니다.");
  return { robots, tracked };
}

function checkSchedule(live) {
  const origin = live && config.formEndpoint ? new URL(config.formEndpoint).origin : "";
  const admin = html.get(SCHEDULE_ADMIN) ?? "";
  const home = html.get("index.html") ?? "";
  const notice = html.get("privacy.html") ?? "";
  for (const file of ["index.html", "schedule/index.html"]) {
    const text = html.get(file) ?? "";
    for (const marker of [`data-schedule="${origin}"`, "assets/schedule.css", "assets/schedule.js",
      "원하시는 날짜·시간을 골라 남겨 주시면 확인 후 메일/카톡으로 확정 안내드립니다."]) {
      if (!text.includes(marker)) problems.add(file, `상담 일정 누락: ${marker}`);
    }
  }
  if (!home.includes('type="hidden" name="preferredSlot"') || !home.includes('href="schedule/"') ||
      !home.includes("상담 희망 일시는 선택") || !notice.includes("상담 희망 일시") || !notice.includes("상담 일정을 조율")) {
    problems.add("index.html", "희망 일시 선택과 개인정보 처리 안내를 확인하세요.");
  }
  if (!html.get("schedule/index.html")?.includes('href="../#diag-form"')) problems.add("schedule/index.html", "일정 없이 신청할 수 있는 경로가 없습니다.");
  for (const marker of [`data-endpoint="${origin}"`, `name="robots" content="${ROBOTS.preview}"`,
    'name="referrer" content="no-referrer"', 'http-equiv="Content-Security-Policy"', "form-action 'none'",
    "assets/schedule-admin.js", "assets/schedule-admin.css"]) {
    if (!admin.includes(marker)) problems.add(SCHEDULE_ADMIN, `일정 관리 보호 설정 또는 파일 누락: ${marker}`);
  }
  if (/gtag|googletagmanager|assets\/v4\.js|kakao-float|site-verification/.test(admin)) {
    problems.add(SCHEDULE_ADMIN, "관리 화면에 공용 추적 태그나 고객용 스크립트가 있습니다.");
  }
  for (const [file, text] of [...customerPages, ["llms.txt", texts.get("llms.txt") ?? ""]]) {
    if (text.includes("/admin/schedule/")) problems.add(file, "관리 화면은 공개 목록에 노출하지 마세요.");
  }
  for (const file of ["index.html", "schedule/index.html", SCHEDULE_ADMIN]) {
    if (!live && config.formEndpoint && html.get(file)?.includes(new URL(config.formEndpoint).origin)) {
      problems.add(file, "미리보기 일정에 운영 주소가 들어갔습니다.");
    }
  }
}

function checkLinks() {
  for (const [file, text] of html) {
    const base = new URL(file, SITE);
    for (const [, raw] of text.replace(LD_JSON, "").matchAll(/(?:href|src|url)="([^"]+)"/g)) checkLink(file, raw, base);
  }
  for (const [, raw] of (texts.get("llms.txt") ?? "").matchAll(/\]\((https:[^)]+)\)/g)) checkLink("llms.txt", raw, SITE);
}

function checkSitemap() {
  const locs = [...(texts.get("sitemap.xml") ?? "").matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => url);
  for (const [file] of publicPages) if (!locs.includes(pageUrl(file))) problems.add("sitemap.xml", `누락된 페이지: ${file}`);
  for (const url of locs) checkLink("sitemap.xml", url, SITE);
  if (locs.length !== publicPages.length || new Set(locs).size !== publicPages.length) problems.add("sitemap.xml", `주소 ${locs.length}개 ≠ 공개 페이지 ${publicPages.length}개`);
  for (const file of [GLOBAL_SEO, GLOBAL_WEB]) {
    if (!locs.includes(pageUrl(file)) || !texts.get("llms.txt")?.includes(`](${pageUrl(file)})`)) {
      problems.add(file, "서비스 주소가 sitemap 또는 llms.txt에 없습니다.");
    }
  }
  const guides = pages.filter(([file]) => isGuide(file));
  const directory = html.get(INSIGHTS) ?? "";
  const llms = texts.get("llms.txt") ?? "";
  for (const [file] of pages.filter(([file]) => isEnglish(file))) {
    if (!llms.includes(`](${pageUrl(file)})`)) problems.add("llms.txt", `영문 링크 누락: ${file}`);
    if (isGuide(file) && !directory.includes(`href="${new URL(pageUrl(file)).pathname}"`)) problems.add(INSIGHTS, `글 누락: ${file}`);
  }
  const guideCards = directory.match(/class="guide-card"/g)?.length ?? 0;
  if (!guides.length || guides.length !== guideCards) problems.add(INSIGHTS, `글 ${guides.length}편 ≠ 카드 ${guideCards}개`);
  const posts = locs.filter((url) => url.startsWith(SITE + "blog/") && url !== SITE + "blog/").length;
  const cards = html.get("blog/index.html")?.match(/class="post-card/g)?.length ?? 0;
  if (posts !== cards) problems.add("sitemap.xml", `블로그 ${posts}편 ≠ 목록 ${cards}편`);
  return { locs: locs.length, posts: posts + guides.length };
}

function checkLink(from, raw, base) {
  if (/^(mailto:|tel:|data:)/.test(raw)) return;
  const url = new URL(raw.replaceAll("&amp;", "&"), base);
  if (url.origin !== new URL(SITE).origin) return;
  count.links++;
  let path = decodeURIComponent(url.pathname).slice(1);
  if (path === "" || path.endsWith("/")) path += "index.html";
  if (!existsSync(join(DIST, path)) || statSync(join(DIST, path)).isDirectory()) return void problems.add(from, `깨진 링크: ${raw}`);
  const id = decodeURIComponent(url.hash.slice(1));
  if (id && html.has(path) && !html.get(path).includes(`id="${id}"`)) problems.add(from, `없는 위치로 가는 링크: ${raw}`);
}
