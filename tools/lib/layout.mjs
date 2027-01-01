// 모든 페이지의 공통 틀. <head>, 상단 메뉴, 모바일 메뉴, 푸터, 채팅 버튼을 여기서만 고칩니다.
import { ADDRESS, BLANKS, BRAND, CARD, DIAGNOSIS_DEMOS, ENGLISH, FRANCHISE, GLOBAL_SEO, GLOBAL_WEB, KAKAO_CHAT, NOT_FOUND, OFFLINE_PAGES, ROBOTS, SCHEDULE_ADMIN, SITE, config, escapeHtml, pageUrl, site } from "./site.mjs";
import { EN_MENU, INSIGHTS, alternates, isEnglish, isGuide } from "./english.mjs";

const MENU = [
  ["cases/index.html", "제작 사례"],
  ["index.html#service", "서비스"],
  ["estimate/index.html", "제작 견적"],
  ["blog/index.html", "블로그"],
  ["support/index.html", "정부지원사업 찾기"],
  ["about/index.html", "회사 소개"],
];
const FOOTER_MENU = [
  ["cases/index.html", "제작 사례"],
  ["index.html#service", "서비스"],
  ["index.html#pricing", "요금표"],
  ["estimate/index.html", "제작 견적"],
  ["support/index.html", "정부지원사업 찾기"],
  [GLOBAL_SEO, "외국인 고객 유치"],
  ["quote/index.html", "고객용 견적기 예시"],
  ["calculator/index.html", "유지비 계산기"],
  ["business-plan/index.html", "사업계획서·IR"],
  ["blog/index.html", "블로그"],
  ["about/index.html", "회사 소개"],
  ["schedule/index.html", "상담 일정"],
  ["index.html#diagnosis", "무료 진단"],
  [ENGLISH, "English"],
];
const DIAGNOSIS = "index.html#diagnosis";

const SHARE_IMAGE = {
  site: { file: "og-wethru.jpg", alt: `가격과 작업 사례를 보고 상담하는 홈페이지 — ${BRAND}` },
  en: { file: "og-en.jpg", alt: "WeThru — Korean and English websites for brands entering South Korea" },
  blog: { file: "og-blog.jpg", alt: `홈페이지 제작비·검색·문의 안내 — ${BRAND}` },
};

/** 페이지에서 사이트 안의 다른 파일로 가는 상대 주소를 만듭니다. 404는 어느 주소에서나 뜨므로 /로 시작합니다. */
function linksFrom(file) {
  const up = file === NOT_FOUND ? "/" : "../".repeat(file.split("/").length - 1);
  return (target) => {
    if (file === "index.html" && target.startsWith("index.html#")) return target.slice("index.html".length);
    const path = up + target.replace(/(^|\/)index\.html(?=#|$)/, "$1");
    return /^(#|$)/.test(path) ? `./${path}` : path;
  };
}

/** 본문에 적힌 내부 링크를 canonical과 같은 주소로 맞춥니다. blog/index.html → blog/, index.html#faq → ./#faq */
export function cleanLinks(html) {
  return html.replace(/href="((?:\.\.\/)*(?:[a-z-]+\/)*)index\.html(?=["?#])/g, (_, path) => `href="${path || "./"}`);
}

/**
 * @param {{ file: string, meta: object, content: string, jsonLd?: string }} page content에서 <main> 앞에 적은 것(아이콘 모음)은 body 맨 앞에 넣습니다.
 * @param {boolean} live 실배포 빌드인지
 */
export function renderLayout({ file, meta, content, jsonLd }, live) {
  const link = linksFrom(file);
  const english = isEnglish(file);
  if (file === SCHEDULE_ADMIN) {
    return `<!DOCTYPE html>
<html lang="ko">
<head>
${head({ file, meta, jsonLd }, live, link)}
</head>
<body>
${content}
${meta.script.map((src) => `<script src="${src}" defer></script>`).join("\n")}
</body>
</html>
`;
  }
  if (OFFLINE_PAGES.has(file)) {
    const demo = file !== CARD;
    return `<!DOCTYPE html>
<html lang="ko">
<head>
${head({ file, meta, jsonLd }, live, link)}
</head>
<body class="${demo ? file.split("/")[1] : "hub"}">
${content}
${offlineFooter(demo, file)}
${meta.script.map((src) => `<script src="${src}" defer></script>`).join("\n")}
</body>
</html>
`;
  }
  const main = content.indexOf("<main");
  return `<!DOCTYPE html>
<html lang="${english ? "en" : "ko"}">
<head>
${head({ file, meta, jsonLd }, live, link)}
</head>
<body>
${content.slice(0, main)}<a class="skip-link" href="#main">${english ? "Skip to content" : "본문으로 건너뛰기"}</a>
${english ? englishHeader(file, link) : [header(file, link), mobileMenu(file, link)].join("\n")}
${content.slice(main)}${english ? englishFooter(file, link) : footer(file, link, live)}
${english ? "" : chatButton()}
${["assets/v4.js"].map(link).concat(meta.script).map((src) => `<script src="${src}" defer></script>`).join("\n")}
</body>
</html>
`;
}

function head({ file, meta, jsonLd }, live, link) {
  const isPage = file !== NOT_FOUND;
  const offline = OFFLINE_PAGES.has(file);
  const industry = offline && file !== FRANCHISE;
  const font = industry ? "Industry" : offline ? "WeThruQR" : "PretendardVariable";
  const admin = file === SCHEDULE_ADMIN;
  const apiOrigin = admin && live && config.formEndpoint ? " " + new URL(config.formEndpoint).origin : "";
  const robots = admin ? ROBOTS.preview : offline ? ROBOTS.offline : ROBOTS[live ? "live" : "preview"];
  const isHome = file === "index.html";
  const english = isEnglish(file);
  const title = meta.title.replaceAll('"', "&quot;");
  const description = meta.description?.replaceAll('"', "&quot;");
  const url = pageUrl(file);
  const image = SHARE_IMAGE[english ? "en" : file.startsWith("blog/") ? "blog" : "site"];
  const imageUrl = meta.cover || `${SITE}assets/brand/${image.file}`;
  const lines = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta name="robots" content="${isPage ? robots : "noindex"}">`,
    admin && '<meta name="referrer" content="no-referrer">',
    admin && `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'${apiOrigin}; object-src 'none'; base-uri 'none'; form-action 'none'">`,
    offline && '<meta name="format-detection" content="telephone=no">',
    isHome && `<meta name="business-profile-verification" content="${site.businessProfileVerification}">`,
    `<title>${title}</title>`,
    ...Object.entries(alternates(file)).map(([lang, href]) =>
      `<link rel="alternate" hreflang="${lang}" href="${href}">`),
    isPage && `<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="${meta.date ? "article" : "website"}">
<meta property="og:locale" content="${english ? "en_US" : "ko_KR"}">
<meta property="og:site_name" content="${english ? site.alternateName : BRAND}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${imageUrl}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${meta.cover ? title : image.alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${imageUrl}">`,
    `<link rel="icon" type="image/png" sizes="32x32" href="${link("assets/brand/favicon-32.png")}">
<link rel="icon" type="image/png" sizes="64x64" href="${link("assets/brand/favicon-64.png")}">
<link rel="apple-touch-icon" href="${link("assets/brand/apple-touch-icon.png")}">
<link rel="preload" href="${link(`assets/fonts/${font}.woff2`)}" as="font" type="font/woff2" crossorigin>`,
    ...[offline ? "assets/offline.css" : "assets/v4.css", ...(industry ? ["assets/industry.css"] : []), ...(english ? ["en/en.css"] : [])].map(link).concat(meta.style).map((href) => `<link rel="stylesheet" href="${href}">`),
    ...(isGuide(file) ? [
      `<meta property="article:published_time" content="${meta.date}">`,
      `<meta property="article:modified_time" content="${meta.updated || meta.date}">`,
    ] : []),
    jsonLd,
    !admin && `<script src="${link("assets/utm.js")}" defer></script>`,
    ...(live && isPage && !admin ? liveTags(isHome) : []),
  ];
  return lines.filter(Boolean).join("\n");
}

/** 실배포에만 넣는 태그. 소유확인은 검색엔진이 확인하는 첫 화면에만, GA4는 모든 페이지에 넣습니다. */
function liveTags(isHome) {
  const { gaMeasurementId: ga, googleSiteVerification: google, naverSiteVerification: naver } = config;
  return [
    isHome && google && `<meta name="google-site-verification" content="${google}">`,
    isHome && naver && `<meta name="naver-site-verification" content="${naver}">`,
    ga && `<script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script>
<script>window.dataLayer = window.dataLayer || []; function gtag() { dataLayer.push(arguments); } gtag("js", new Date()); gtag("config", "${ga}");</script>`,
  ];
}

function menuItems(items, file, link, indent) {
  return items
    .map(([target, label]) => {
      const folder = target.match(/^(.+\/)index\.html$/)?.[1];
      const current = folder && file.startsWith(folder) ? ' aria-current="page"' : "";
      return `${indent}<li><a href="${link(target)}"${current}>${label}</a></li>`;
    })
    .join("\n");
}

function logo(link, extra = "") {
  return `<img src="${link("assets/brand/wethru-wordmark-white.png")}" width="998" height="454" alt="${site.alternateName}"${extra}>`;
}

function englishHeader(file, link) {
  const section = isGuide(file) ? INSIGHTS : file;
  const korean = EN_MENU.find(([target]) => target === section)?.[2] ?? "index.html";
  const items = menuItems(EN_MENU, file, link, "        ");
  const contact = file === GLOBAL_WEB ? "/en/?project=global#contact" : "/en/#contact";
  const cta = `<a class="btn btn-primary btn-sm" href="${contact}">Start a Project <span aria-hidden="true">↗</span></a>`;
  const languages = `<div class="en-languages">
        <a href="${link(korean)}" hreflang="ko" aria-label="Switch to Korean">KR</a>
        <span aria-hidden="true">/</span>
        <a href="${link(ENGLISH)}" hreflang="en" aria-label="English home">EN</a>
      </div>`;
  return `<header class="site-header">
  <div class="wrap en-header">
    <a class="wordmark" href="${link(ENGLISH)}" aria-label="WeThru home">${logo(link)}</a>
    <nav class="main-nav" aria-label="Main navigation"><ul>
${items}
    </ul></nav>
    <div class="header-cta">
      ${languages}
      ${cta}
      <button class="menu-toggle" type="button" aria-label="Open menu" aria-controls="en-menu" aria-expanded="false">
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 6h20M2 12h20M2 18h20"/></svg>
      </button>
    </div>
  </div>
</header>
<div class="mobile-sheet en-sheet" id="en-menu" role="dialog" aria-modal="true" aria-label="Menu" hidden>
  <div class="mobile-sheet-top">
    <span class="wordmark">${logo(link)}</span>
    <button type="button" class="sheet-close" aria-label="Close menu">
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7"><path d="M4 4l16 16M20 4 4 20"/></svg>
    </button>
  </div>
  <nav class="mobile-sheet-nav" aria-label="Mobile navigation"><ul>
${items}
  </ul></nav>
  ${languages}
  <div class="mobile-sheet-cta">${cta}</div>
</div>`;
}

function englishFooter(file, link) {
  return `<footer class="site-footer">
  <div class="wrap">
    <nav class="en-footer-links" aria-label="Footer">
      ${EN_MENU.map(([target, label]) => `<a href="${link(target)}">${label}</a>`).join("\n      ")}
      <a href="${file === GLOBAL_WEB ? "/en/?project=global#contact" : "/en/#contact"}">Start a Project <span aria-hidden="true">↗</span></a>
    </nav>
    <div class="en-business">
      <div>
        <span class="wordmark">${logo(link, ' loading="lazy"')}</span>
        <p><a href="mailto:${site.email}">${site.email}</a>${site.phone ? ` · <a href="tel:${site.phone.replace(/^0/, "+82-")}">${site.phone.replace(/^0/, "+82 ")}</a>` : ""}</p>
      </div>
      <div>
        <p><span lang="ko">${BRAND}</span> · Representative <span lang="ko">${site.owner}</span></p>
        <p>Business registration ${escapeHtml(config.bizNo)} · <span lang="ko">${escapeHtml(config.taxType ?? "")}</span> · Established ${config.openingDate}</p>
        <p lang="ko">${escapeHtml(ADDRESS)}</p>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 ${site.alternateName}</span>
      <span><a href="${link("privacy.html")}" hreflang="ko">Privacy</a> · <a href="${link("privacy.html#terms")}" hreflang="ko">Terms</a> (Korean)</span>
    </div>
  </div>
</footer>`;
}

function header(file, link) {
  return `<header class="site-header">
  <div class="wrap header-inner">
    <a class="wordmark" href="${file === "index.html" ? "#top" : link("index.html")}" aria-label="${site.name} ${site.alternateName} 홈">${logo(link)}</a>
    <nav class="main-nav" aria-label="주 메뉴">
      <ul>
${menuItems(MENU, file, link, "        ")}
      </ul>
    </nav>
    <div class="header-cta">
      <a class="language-link" href="${link(file === GLOBAL_SEO ? GLOBAL_WEB : ENGLISH)}" lang="en" hreflang="en" aria-label="English">EN</a>
      <a class="btn btn-primary btn-sm" href="${link(DIAGNOSIS)}">무료 진단</a>
    </div>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-menu">메뉴</button>
  </div>
</header>`;
}

function mobileMenu(file, link) {
  return `<div class="mobile-sheet" id="mobile-menu" role="dialog" aria-modal="true" aria-label="모바일 메뉴" hidden>
  <div class="mobile-sheet-top">
    <span class="wordmark">${logo(link)}</span>
    <button class="menu-toggle sheet-close" type="button">닫기</button>
  </div>
  <nav class="mobile-sheet-nav" aria-label="모바일 메뉴">
    <ul>
${menuItems(MENU, file, link, "      ")}
    </ul>
  </nav>
  <div class="mobile-sheet-cta">
    <a class="btn btn-primary" href="${link(DIAGNOSIS)}">무료 진단</a>
  </div>
</div>`;
}

function footer(file, link, live) {
  const description = file === GLOBAL_SEO
    ? "국내 매장을 찾는 외국인 손님을 위한<br>영문 홈페이지 제작과 검색 설정."
    : "손님이 궁금해하는 가격과 사례를 담아<br>상담까지 이어지는 홈페이지를 만듭니다.";
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-brand">
        <span class="wordmark">${logo(link, ' loading="lazy"')}</span>
        <p>${description}</p>
      </div>
      <div class="footer-col">
        <h3>메뉴</h3>
        <ul>
${menuItems(FOOTER_MENU, file, link, "          ")}
        </ul>
      </div>
      <div class="footer-col">
        <h3>사업자 정보</h3>
        <ul>
          <li>${BRAND} · 대표 ${site.owner}</li>
          <li><a href="mailto:${site.email}">${site.email}</a></li>${site.phone ? `
          <li>전화 <a href="tel:${site.phone}">${site.phone}</a></li>` : ""}
          <li>사업자등록번호 ${escapeHtml(config.bizNo || BLANKS.bizNo)}</li>
          <li>과세 유형 ${escapeHtml(config.taxType ?? "")} · 개업일 ${config.openingDate}</li>
          <li>사업장 주소 ${escapeHtml(ADDRESS || BLANKS.address)}</li>
        </ul>
      </div>
      <div class="footer-col">
        <h3>사이트</h3>
        <ul>
          <li><a href="${SITE}" target="_blank" rel="noopener">${new URL(SITE).host}</a></li>
          <li><a href="${link("privacy.html")}">개인정보 처리방침</a></li>
          <li><a href="${link("privacy.html#terms")}">이용약관</a></li>
        </ul>
      </div>
    </div>
    <p class="other-industry"><a href="${link(DIAGNOSIS)}">우리 업체 홈페이지 무료로 진단받기 →</a></p>
    <div class="footer-bottom">
      <span>© 2026 ${site.alternateName}</span>
      <span>${live ? "업종 맞춤 홈페이지 제작" : "홈페이지 미리보기"}</span>
    </div>
  </div>
</footer>`;
}

function chatButton() {
  return `<a class="kakao-float" href="${KAKAO_CHAT}" target="_blank" rel="noopener" aria-label="카카오톡 바로 문의 (새 창)">
  <svg width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
    <path d="M20 10c0 4.1-4 7.5-9 7.5l-1.8-.1L4.5 20l1-4A7.3 7.3 0 0 1 2 10c0-4.1 4-7.5 9-7.5s9 3.4 9 7.5Z"/>
    <path d="M7 10h.1m3.9 0h.1m3.9 0h.1" stroke-width="2.3" stroke-linecap="round"/>
  </svg>
  카카오톡 문의
</a>`;
}

function offlineFooter(demo, file) {
  const info = `<div class="business" lang="ko">
    <p>${BRAND} · 대표 ${site.owner} · <a href="mailto:${site.email}">${site.email}</a></p>
    <p>사업자등록번호 ${escapeHtml(config.bizNo)} · ${escapeHtml(config.taxType)} · 개업일 ${config.openingDate}</p>
    <p>${escapeHtml(ADDRESS)}</p>
  </div>`;
  if (!demo) return `<footer class="site-footer">${info}</footer>`;
  const inquiry = DIAGNOSIS_DEMOS.has(file)
    ? `<a class="inquiry" href="/card/" data-en="Explore other demos">다른 업종 샘플 보기</a>
  <a class="production" href="/#diagnosis" data-en="Ask WeThru about a site like this →">이런 홈페이지 제작 문의 →</a>`
    : file === FRANCHISE
      ? '<a class="inquiry" href="/card/">위쓰루 제작 문의 <span aria-hidden="true">↗</span></a>'
      : '<a class="inquiry" href="/card/"><span data-en="Website inquiries · WeThru">위쓰루 제작 문의</span> <span aria-hidden="true">↗</span></a>';
  return `<footer class="site-footer">
  <details>
    <summary data-en="WeThru business details">위쓰루 사업자 정보</summary>
    ${info}
  </details>
  ${inquiry}${file === FRANCHISE ? "" : '\n  <p class="demo-credit" data-en="A WeThru demo · Fictional business">위쓰루 제작 예시 · 가상 업체 화면</p>'}
</footer>`;
}
