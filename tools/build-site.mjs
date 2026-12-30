// v4/ → dist/ 빌드. 외부 패키지를 쓰지 않습니다.
//
//   node tools/build-site.mjs                미리보기: noindex 유지
//   ALLOW_INDEX=1 node tools/build-site.mjs  실배포: index, follow. 빈칸이 남아 있으면 멈춥니다.
//
// 사업자등록번호·주소·처리방침 값·폼 주소는 tools/site.config.json 한 곳에서만 바꿉니다.
// 머리말·메뉴·푸터는 lib/layout.mjs, 블로그 틀과 목록은 lib/post.mjs, JSON-LD는 lib/schema.mjs가 만듭니다.
// 처리방침에 빈칸이 있으면 미리보기에서도 폼을 연결하지 않습니다.
// 방문 분석(GA4)과 검색엔진 소유확인 태그는 값이 있어도 실배포 빌드에만 넣습니다.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { englishDirectory, isEnglish, isGuide, renderGuide } from "./lib/english.mjs";
import { cleanLinks, renderLayout } from "./lib/layout.mjs";
import { checkPost, contents, filterButtons, postCard, renderPost } from "./lib/post.mjs";
import { redirectPages, redirects, sitemap } from "./lib/routes.mjs";
import { serviceGraph, englishPageGraph, homeGraph, pageGraph, postGraph, schemaScript } from "./lib/schema.mjs";
import {
  ADDRESS, BASIC, BASIC_LIMIT, BASIC_OFFER, BASIC_PRICE, BLANKS, CONFIG_FILE, DIST, ENGLISH, GLOBAL_WEB, GLOBAL_SEO,
  HOSTING, KAKAO_CHAT, NOT_FOUND, OFFLINE_PAGES, Problems, REVIEW, SCHEDULE_ADMIN, SRC, config, escapeHtml, listFiles, pageUrl, site,
} from "./lib/site.mjs";
import { fill, isDate, parseSource, plainText, readFaq } from "./lib/source.mjs";

const LIVE = process.env.ALLOW_INDEX === "1";
const BLOG_INDEX = "blog/index.html";
const problems = new Problems();

// 이 형식만 사이트에 올립니다. 메모(.md)나 출처 목록(.txt)이 v4/에 들어오면 빌드를 멈춥니다.
const ASSETS = new Set([".css", ".js", ".png", ".jpg", ".webp", ".svg", ".woff2"]);
const TEXTS = new Set(["robots.txt", "llms.txt"]);

checkConfig();
const files = listFiles(SRC);
/** 파일 → { meta, body } */
const pages = new Map();
for (const file of files) {
  if (extname(file) === ".html") {
    const page = parseSource(read(file), (message) => problems.add(`v4/${file}`, message));
    if (page) pages.set(file, page);
  } else if (!ASSETS.has(extname(file)) && !TEXTS.has(file)) {
    problems.add(`v4/${file}`, "사이트에 올리면 안 되는 형식입니다. 내부 문서는 v4/ 밖에 둡니다.");
  }
}
for (const file of TEXTS) if (!files.includes(file)) problems.add(`v4/${file}`, "파일이 없습니다.");
const posts = orderedPosts();
stopIfBroken();

const values = {
  ...englishDirectory(pages, problems),
  ...Object.fromEntries(Object.entries(BLANKS).map(([key, blank]) => [key, escapeHtml(config[key] || blank)])),
  address: escapeHtml(ADDRESS || BLANKS.address),
  openingDate: config.openingDate,
  ...Object.fromEntries(site.offers.map(({ id, price }) => [id + "Amount", price])),
  basicRegularAmount: BASIC.regularPrice,
  basicRegularPrice: `${BASIC.regularPrice / 10000}만 원`,
  basicInitialClients: BASIC.initialClients,
  basicPrice: BASIC_PRICE,
  basicLimit: BASIC_LIMIT,
  basicOffer: BASIC_OFFER,
  hosting: HOSTING,
  review: REVIEW,
  taxType: escapeHtml(config.taxType ?? ""),
  formEndpoint: escapeHtml(config.formEndpoint),
  scheduleEndpoint: LIVE && config.formEndpoint ? new URL(config.formEndpoint).origin : "",
  email: site.email,
  phone: escapeHtml(site.phone ?? ""),
  kakaoChat: KAKAO_CHAT,
  postCount: posts.length,
  postCards: posts.map((file) => postCard(basename(file), pages.get(file).meta)).join("\n"),
  filterButtons: filterButtons(),
};
const flags = { live: LIVE, form: Boolean(config.formEndpoint), analytics: LIVE && Boolean(config.gaMeasurementId), phone: Boolean(site.phone), taxType: Boolean(config.taxType) };

const output = new Map();
for (const [file, page] of pages) output.set(file, renderPage(file, page));
for (const file of TEXTS) output.set(file, fill(read(file), values, flags, (message) => problems.add(`v4/${file}`, message)));
output.set("sitemap.xml", sitemap([...pages].filter(([file]) => file !== NOT_FOUND && file !== SCHEDULE_ADMIN && !OFFLINE_PAGES.has(file)).map(([file, { meta }]) => ({ file, updated: meta.updated ?? meta.date }))));
output.set("_redirects", redirects());
if (LIVE) for (const { file, html } of redirectPages()) output.set(file, html);
output.set("_headers", (LIVE ? "" : `/*
  X-Robots-Tag: noindex, nofollow
/card/*
  ! X-Robots-Tag
/demo/*
  ! X-Robots-Tag
`) + `/admin/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store
  Referrer-Policy: no-referrer
  Content-Security-Policy: frame-ancestors 'none'
`);
stopIfBroken();

rmSync(DIST, { recursive: true, force: true });
for (const file of files) if (ASSETS.has(extname(file))) cpSync(join(SRC, file), join(DIST, file));
const photos = join(SRC, "../src/assets/franchise");
for (const file of listFiles(photos)) {
  if (extname(file) === ".webp") cpSync(join(photos, file), join(DIST, "demo/franchise/photos", file));
}
for (const [file, text] of output) {
  mkdirSync(dirname(join(DIST, file)), { recursive: true });
  writeFileSync(join(DIST, file), text);
}
console.log(`${LIVE ? "실배포(index, follow)" : "미리보기(noindex)"} 빌드 완료: dist/ · ${pages.size - 1}쪽(명함·샘플 ${OFFLINE_PAGES.size}쪽은 noindex, follow) + 404`);

function read(file) {
  return readFileSync(join(SRC, file), "utf8");
}

/** 잘못된 결과가 배포되지 않도록 이전 dist/도 지우고 멈춥니다. */
function stopIfBroken() {
  if (problems.count) rmSync(DIST, { recursive: true, force: true });
  problems.stopIfAny("빌드를 멈췄습니다. 고칠 곳");
}

function checkConfig() {
  const fail = (message) => problems.add(CONFIG_FILE, message);
  const { address, bizNo, formEndpoint, gaMeasurementId, postalCode, taxType } = config;
  if (!isDate(config.openingDate)) fail("openingDate: 개업일을 YYYY-MM-DD 형식으로 입력하세요.");
  if (![BASIC.price, BASIC.initialClients, BASIC.regularPrice].every(n => Number.isSafeInteger(n) && n > 0)) fail("기본형 가격과 초기 고객 수를 확인하세요.");
  if (bizNo && !validBizNo(bizNo)) fail(`bizNo: 사업자등록번호를 다시 확인하세요(000-00-00000, 검증번호 불일치): ${bizNo}`);
  if (address && address !== address.trim().split(/\s+/).join(" ")) fail("address: 앞뒤 공백이나 두 칸 띄어쓰기, 줄바꿈을 지워 주세요. JSON-LD 주소가 어긋납니다.");
  if (postalCode && !(typeof postalCode === "string" && /^\d{5}$/.test(postalCode))) fail(`postalCode: 우편번호는 따옴표로 감싼 숫자 5자리입니다: ${postalCode}`);
  if (taxType && taxType !== "일반과세자") fail(`taxType: 약관과 사업 안내 문안이 일반과세자 기준입니다. 다른 값이면 두 문안부터 고쳐야 합니다: ${taxType}`);
  if (site.phone && !/^0\d{1,2}-\d{3,4}-\d{4}$/.test(site.phone)) fail(`site.phone: 전화번호는 010-0000-0000 모양으로 적습니다: ${site.phone}`);
  if (formEndpoint && !/^https:\/\/[^\s"<>]+$/.test(formEndpoint)) fail("formEndpoint: https:// 주소여야 합니다.");
  if (gaMeasurementId && !/^G-[A-Z0-9]+$/.test(gaMeasurementId)) fail(`gaMeasurementId: G-로 시작하는 측정 ID여야 합니다: ${gaMeasurementId}`);
  for (const key of ["googleSiteVerification", "naverSiteVerification"]) {
    if (config[key] && !/^[\w-]+$/.test(config[key])) fail(`${key}: 태그 전체가 아니라 content="…" 안의 값만 넣습니다: ${config[key]}`);
  }
  if (!LIVE) return;
  for (const [key, label] of [["bizNo", "사업자등록번호"], ["taxType", "과세 유형"], ["address", "사업장 주소"], ["formEndpoint", "진단 폼 전송 주소"]]) {
    if (!config[key]) fail(`${key}: ${label}가 비어 있습니다.`);
  }
}

/** 국세청 검증번호 규칙으로 오타를 잡습니다. */
function validBizNo(value) {
  if (!/^\d{3}-\d{2}-\d{5}$/.test(value)) return false;
  const digits = [...value.replaceAll("-", "")].map(Number);
  const sum = [1, 3, 7, 1, 3, 7, 1, 3, 5].reduce((total, weight, i) => total + weight * digits[i], 0);
  return (10 - ((sum + Math.floor((digits[8] * 5) / 10)) % 10)) % 10 === digits[9];
}

/** 블로그 첫 화면에 적은 순서대로 글을 돌려줍니다. 빠진 글이나 없는 글이 있으면 알립니다. */
function orderedPosts() {
  const listed = (pages.get(BLOG_INDEX)?.meta.post ?? []).map((name) => `blog/${name}`);
  const written = files.filter((file) => /^blog\/.+\.html$/.test(file) && file !== BLOG_INDEX);
  for (const file of written) if (!listed.includes(file)) problems.add(`v4/${BLOG_INDEX}`, `목록에 없는 글입니다. 맨 위 정보에 추가하세요 — post: ${basename(file)}`);
  for (const file of listed) if (!written.includes(file)) problems.add(`v4/${BLOG_INDEX}`, `목록에 적힌 글이 없습니다: ${file}`);
  if (new Set(listed).size !== listed.length) problems.add(`v4/${BLOG_INDEX}`, "같은 글이 목록에 두 번 있습니다.");
  for (const file of written) if (pages.has(file)) checkPost(pages.get(file).meta, (message) => problems.add(`v4/${file}`, message));
  return listed;
}

function renderPage(file, { meta, body: source }) {
  const fail = (message) => problems.add(`v4/${file}`, message);
  if (meta.description) meta = { ...meta, description: fill(meta.description, values, flags, fail) };
  const diagnosisPreview = !LIVE && (file === "index.html" || file === "privacy.html");
  const pageValues = diagnosisPreview ? { ...values, formEndpoint: "" } : values;
  const pageFlags = diagnosisPreview ? { ...flags, form: false } : flags;
  const body = fill(source, source.includes("{{toc}}") ? { ...pageValues, toc: contents(source, fail) } : pageValues, pageFlags, fail);
  const isPost = posts.includes(file);
  const servicePage = [ENGLISH, GLOBAL_WEB, GLOBAL_SEO].includes(file);
  if (isGuide(file) || servicePage || OFFLINE_PAGES.has(file)) {
    const cover = join(dirname(file), "share.jpg");
    if (files.includes(cover)) meta = { ...meta, cover: pageUrl(cover) };
  }
  const content = cleanLinks(isPost ? renderPost({ meta, body }) : isGuide(file) ? renderGuide(meta, body) : body);

  if (file !== NOT_FOUND && !meta.description) fail("페이지 정보에 description이 없습니다.");
  const plain = { ...meta, title: plainText(meta.title ?? ""), description: plainText(meta.description ?? "") };
  let graph;
  if (file === "index.html") graph = homeGraph(readFaq(body, fail));
  else if (servicePage) graph = serviceGraph(file, plain, readFaq(body, fail));
  else if (isEnglish(file)) graph = englishPageGraph(file, plain);
  else if (isPost) graph = postGraph(file, plain, readFaq(body, fail));
  else if (file !== NOT_FOUND) {
    if (!meta.schema || !meta.crumb) fail("페이지 정보에 schema와 crumb이 필요합니다.");
    graph = pageGraph(file, plain);
  }
  const html = renderLayout(
    {
      file,
      meta: { ...meta, title: meta.title.replaceAll("&nbsp;", " ") + (isPost ? ` | ${site.name}(${site.alternateName})` : "") },
      content,
      jsonLd: graph && schemaScript(graph, file === "index.html" ? 2 : 1),
    },
    LIVE,
  );
  if (LIVE || flags.form) for (const [blank] of html.matchAll(/\[대표 확인[^\]]*\]/g)) fail(`빈칸이 남아 있습니다: ${blank}`);
  return html;
}
