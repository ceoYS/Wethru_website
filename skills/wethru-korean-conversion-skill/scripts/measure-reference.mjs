#!/usr/bin/env node
// 한 페이지를 서로 독립적인 데스크톱·휴대폰 환경에서 읽습니다. 사진 여부는 PNG에서 직접 확인합니다.
import { createRequire } from "node:module";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const [input, output] = process.argv.slice(2);
if (!input || !output || input === "--help") {
  console.log("node scripts/measure-reference.mjs <http(s) URL> <비어 있는 결과 폴더>");
  process.exit(input === "--help" ? 0 : 1);
}
const url = new URL(input);
if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
  throw new Error("로그인 정보가 없는 공개 페이지나 로컬 HTTP(S) 주소를 사용하세요.");
}
const dir = resolve(output);
await mkdir(dir, { recursive: true });
if ((await readdir(dir)).length) throw new Error("기존 자료를 덮어쓰지 않도록 빈 결과 폴더를 지정하세요.");
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const report = { time: new Date().toISOString(), browser: browser.version(), views: [] };

// 좌표와 크기는 문서 왼쪽 위 기준 CSS px. 후보 목록은 겹침·반복·클리핑·스크롤 효과를 포함합니다.
function inspect() {
  function box(el) {
    const { x, y, width, height } = el.getBoundingClientRect();
    if (width < 1 || height < 1 || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    return { x: Math.round(x + scrollX), y: Math.round(y + scrollY), w: Math.round(width), h: Math.round(height) };
  }
  const label = el => (el.innerText || el.getAttribute("aria-label") || el.getAttribute("alt") || "")
    .trim().replace(/\s+/g, " ").slice(0, 180);
  function collect(selector, firstScreen = false) {
    return [...document.querySelectorAll(selector)].flatMap(el => {
      const rect = box(el);
      if (!rect || (firstScreen && (rect.y >= innerHeight || rect.y + rect.h <= 0 ||
          rect.x >= innerWidth || rect.x + rect.w <= 0))) return [];
      const out = { tag: el.localName, text: label(el), ...rect };
      if (el.protocol === "http:" || el.protocol === "https:") out.href = el.origin + el.pathname + el.hash;
      return [out];
    });
  }
  const media = [];
  for (const el of document.querySelectorAll("body *")) {
    const image = el.matches("img, video, canvas, svg");
    if (!image && !getComputedStyle(el).backgroundImage.includes("url(")) continue;
    const rect = box(el);
    if (!rect) continue;
    const item = { type: image ? el.localName : "background", ...rect };
    if (el.localName === "img") Object.assign(item, {
      alt: label(el), naturalWidth: el.naturalWidth, naturalHeight: el.naturalHeight
    });
    media.push(item);
  }
  return {
    url: location.origin + location.pathname, title: document.title,
    viewport: [innerWidth, innerHeight], document: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    headings: collect("h1,h2,[role=heading]"),
    topNavigation: collect("header, nav, [role=navigation], [role=banner]", true),
    firstScreenControls: collect("a[href],button,[role=button]", true),
    media
  };
}

async function measure(name, width, height, mobile) {
  const viewport = { width, height };
  const context = await browser.newContext({
    ...(mobile ? devices["Pixel 5"] : {}), viewport, screen: viewport,
    locale: "ko-KR", timezoneId: "Asia/Seoul", deviceScaleFactor: 1, acceptDownloads: false
  });
  try {
    const page = await context.newPage();
    const response = await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 45000 });
    if (!response?.ok()) throw new Error("HTTP " + (response?.status() ?? "응답 없음"));
    const loaded = await page.waitForLoadState("load", { timeout: 10000 }).then(() => true, () => false);
    await page.waitForTimeout(1400);
    const screenshot = path => ({ path: join(dir, path), animations: "disabled", scale: "css", timeout: 30000 });
    const first = name + ".png";
    await page.screenshot(screenshot(first));
    const initial = await page.evaluate(inspect);
    // 지연 로딩 이미지를 위해 스크롤합니다. 무한 스크롤과 지나치게 긴 캡처에는 상한을 둡니다.
    for (let y = 0; y < 30000; y += Math.floor(height * 0.85)) {
      const more = await page.evaluate(top => {
        window.scrollTo({ top, behavior: "instant" });
        return scrollY + innerHeight < document.documentElement.scrollHeight - 1;
      }, y);
      await page.waitForTimeout(150);
      if (!more) break;
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(750);
    const afterScroll = await page.evaluate(inspect);
    const clipped = afterScroll.document[1] > 30000;
    const full = name + (clipped ? "-partial.png" : "-full.png");
    await page.screenshot({ ...screenshot(full), fullPage: true,
      clip: clipped ? { x: 0, y: 0, width, height: 30000 } : undefined });
    const resized = initial.viewport[0] !== width || initial.viewport[1] !== height;
    return { name, requested: viewport, resized, status: response.status(), loaded, first, full, clipped, initial, afterScroll };
  } finally {
    await context.close();
  }
}
try {
  for (const config of [["pc-1440", 1440, 900, false], ["mobile-390", 390, 844, true]]) {
    const view = await measure(...config);
    report.views.push(view);
    console.log(view.first, view.full, view.initial.url, view.initial.viewport, view.afterScroll.document,
      view.loaded ? "" : "load 대기 시간 초과", view.clipped ? "전체 길이 일부만 캡처" : "",
      view.resized ? "실제 레이아웃 폭·높이와 요청 크기가 다름. 좌표 비교 전 PNG 확인 필요" : "");
  }
} finally {
  await browser.close();
  await writeFile(join(dir, "metrics.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
}
