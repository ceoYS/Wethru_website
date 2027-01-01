// 주소 목록. sitemap.xml, 옛 주소 이동(_redirects와 이동 페이지)을 만듭니다.
import { SITE, pageUrl } from "./site.mjs";

// 예전 홈페이지 주소 → 새 주소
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
// 예전 홈페이지의 /support.html. 폴더 주소(/support/)는 새 사이트에서도 그대로 씁니다.
const SUPPORT = ["support.html", "/support/"];
// 더 이상 두지 않는 파일의 주소
const REMOVED = [
  ["blog/content-map.md", "/blog/"],
  ["support/SOURCES.md", "/support/"],
  ["assets/concepts/SOURCES.txt", "/cases/"],
];

/** @param {{ file: string, updated?: string }[]} pages 글은 화면에 적힌 날짜를 쓰고, 나머지는 수정일을 관리하지 않으므로 비워 둡니다. */
export function sitemap(pages) {
  const rows = pages.map(({ file, updated }) => `  <url><loc>${pageUrl(file)}</loc>${updated ? `<lastmod>${updated}</lastmod>` : ""}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`;
}

/** Cloudflare Pages용 301. GitHub Pages는 이 파일을 읽지 않습니다. */
export function redirects() {
  const rules = [...REMOVED, SUPPORT, ...MOVED.flatMap(([from, to]) => [[from, to], [`${from}/`, to], [`${from}.html`, to]])];
  return rules.map(([from, to]) => `/${from} ${to} 301\n`).join("");
}

/** GitHub Pages용. 서버 301을 쓸 수 없어, 열자마자 새 주소로 보내는 페이지를 둡니다. */
export function redirectPages() {
  const moves = [SUPPORT, ...MOVED.flatMap(([from, to]) => [[`${from}.html`, to], [`${from}/index.html`, to]])];
  return moves.map(([file, to]) => {
    const url = SITE + to.slice(1);
    return {
      file,
      html: `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>옮긴 페이지 | 위쓰루(WeThru)</title>
<script src="/assets/utm.js"></script>
<meta http-equiv="refresh" content="0; url=${url}">
<link rel="canonical" href="${url.split("#")[0]}">
</head>
<body><p><a href="${url}">새 주소로 이동합니다.</a></p></body>
</html>
`,
    };
  });
}
