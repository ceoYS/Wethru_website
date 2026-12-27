// dist/ 검사. 하나라도 틀리면 종료 코드 1로 끝납니다.
//   node tools/check-site.mjs
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "../dist");
const SITE = "https://wethru.com/";
// 옛 법인·옛 업종 안내가 있는 주소와 문구. 사이트 어디에도 나오면 안 됩니다.
const BANNED = ["interior.wethru.com", "plan.wethru.com", "profile.wethru.com", "나이츄얼", "일반과세", "간이과세", "content-map", "클로드", "Claude"];

const errors = [];
const files = readdirSync(DIST, { recursive: true }).filter((file) => statSync(join(DIST, file)).isFile());
const html = new Map(files.filter((file) => file.endsWith(".html")).map((file) => [file, readFileSync(join(DIST, file), "utf8")]));
const isStub = (text) => text.includes('http-equiv="refresh"');
const pages = [...html].filter(([file, text]) => file !== "404.html" && !isStub(text));
const attr = (text, pattern) => text.match(pattern)?.[1];
const seen = { title: new Map(), description: new Map() };
let schemas = 0;
let links = 0;

for (const file of files) {
  if (/\.(md|txt|json|map)$/.test(file) && !["robots.txt", "llms.txt"].includes(file)) errors.push(`공개하면 안 되는 파일: ${file}`);
  if (/\.(html|css|js|txt|xml)$/.test(file)) {
    const text = readFileSync(join(DIST, file), "utf8");
    for (const word of BANNED) if (text.includes(word)) errors.push(`${file}: 금지 문구 "${word}"`);
  }
}

const robots = new Set();
for (const [file, text] of pages) {
  const url = SITE + file.replace(/(^|\/)index\.html$/, "$1");
  robots.add(attr(text, /<meta name="robots" content="([^"]*)"/));
  if (attr(text, /<link rel="canonical" href="([^"]*)"/) !== url) errors.push(`${file}: canonical`);
  if (attr(text, /<meta property="og:url" content="([^"]*)"/) !== url) errors.push(`${file}: og:url`);
  const image = attr(text, /<meta property="og:image" content="([^"]*)"/) ?? "";
  if (!image.startsWith(SITE) || !existsSync(join(DIST, image.slice(SITE.length)))) errors.push(`${file}: og:image`);
  if (!text.includes('<meta name="twitter:card" content="summary_large_image">')) errors.push(`${file}: twitter:card`);
  if ((text.match(/<h1[\s>]/g) ?? []).length !== 1) errors.push(`${file}: h1 개수`);
  for (const [name, pattern] of [["title", /<title>([^<]*)</], ["description", /<meta name="description" content="([^"]*)"/]]) {
    const value = attr(text, pattern);
    if (!value) errors.push(`${file}: ${name} 없음`);
    else if (seen[name].has(value)) errors.push(`${file}: ${name}이 ${seen[name].get(value)}와 같음`);
    seen[name].set(value, file);
  }
  const blocks = [...text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!blocks.length) errors.push(`${file}: JSON-LD 없음`);
  for (const [, body] of blocks) {
    try {
      const data = JSON.parse(body);
      if (data["@context"] !== "https://schema.org") errors.push(`${file}: JSON-LD @context`);
      if (/\[발급|\[대표/.test(body)) errors.push(`${file}: JSON-LD에 빈칸 표시`);
      schemas++;
    } catch (error) {
      errors.push(`${file}: JSON-LD 문법 — ${error.message}`);
    }
  }
}
if (robots.has("index, follow")) {
  for (const [file, text] of html) if (/\[(?:발급|대표 확인)/.test(text)) errors.push(`${file}: 빈칸 표시가 남아 있음`);
}
const tracked = pages.filter(([, text]) => text.includes("googletagmanager.com/gtag/js")).length;
if (robots.has("noindex, nofollow")) {
  for (const [file, text] of html) if (/googletagmanager|(?:google|naver)-site-verification/.test(text)) errors.push(`${file}: 미리보기에 분석·소유확인 태그가 들어감`);
} else if (tracked && tracked !== pages.length) errors.push(`GA4가 ${pages.length}쪽 중 ${tracked}쪽에만 있음`);
if (html.get("privacy.html").includes("Google Analytics") !== tracked > 0) errors.push("privacy.html: 방문 분석 안내가 실제 GA4 사용 여부와 다름");
if (!html.get("index.html").includes('<meta name="business-profile-verification"')) errors.push("index.html: 구글 비즈니스 프로필 태그가 없음");
if (robots.size !== 1) errors.push(`robots 값이 섞여 있음: ${[...robots].join(" / ")}`);

for (const [file, text] of html) {
  const base = new URL(file, SITE);
  for (const [, raw] of text.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "").matchAll(/(?:href|src|url)="([^"]+)"/g)) checkLink(file, raw, base);
}
for (const [, raw] of readFileSync(join(DIST, "llms.txt"), "utf8").matchAll(/\]\((https:[^)]+)\)/g)) checkLink("llms.txt", raw, new URL(SITE));

const locs = [...readFileSync(join(DIST, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => url);
for (const url of locs) checkLink("sitemap.xml", url, new URL(SITE));
if (locs.length !== pages.length || new Set(locs).size !== pages.length) errors.push(`sitemap ${locs.length}개 ≠ 페이지 ${pages.length}개`);
const posts = locs.filter((url) => /\/blog\/.+/.test(url)).length;
const cards = (html.get("blog/index.html").match(/class="post-card/g) ?? []).length;
if (posts !== cards) errors.push(`sitemap 블로그 ${posts}편 ≠ 목록 ${cards}편`);

function checkLink(from, raw, base) {
  if (/^(mailto:|tel:|data:)/.test(raw)) return;
  const url = new URL(raw.replaceAll("&amp;", "&"), base);
  if (url.origin !== new URL(SITE).origin) return;
  links++;
  let path = decodeURIComponent(url.pathname).slice(1);
  if (path === "" || path.endsWith("/")) path += "index.html";
  if (!existsSync(join(DIST, path)) || statSync(join(DIST, path)).isDirectory()) return void errors.push(`${from}: 깨진 링크 ${raw}`);
  const id = decodeURIComponent(url.hash.slice(1));
  if (id && html.has(path) && !html.get(path).includes(`id="${id}"`)) errors.push(`${from}: 없는 위치 ${raw}`);
}

console.log(`페이지 ${pages.length} · robots "${[...robots].join(" / ")}" · JSON-LD ${schemas} · 내부 링크 ${links} · sitemap ${locs.length}(블로그 ${posts}) · 이동 페이지 ${html.size - pages.length - 1} · GA4 ${tracked}쪽`);
if (errors.length) {
  console.error(`문제 ${errors.length}건:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log("문제 0건");
