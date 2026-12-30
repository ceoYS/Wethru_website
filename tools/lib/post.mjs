// 블로그 글의 틀과 글 목록. 글 제목·설명·날짜는 각 글의 맨 위 정보 한 곳에만 적습니다.
import { BASIC_OFFER } from "./site.mjs";

/** 목록의 분류 버튼. 글의 category에는 왼쪽 이름을 띄어쓰기로 나눠 적습니다. */
export const CATEGORIES = { interior: "인테리어", cost: "전환·비용", guide: "가이드" };

const CTA = {
  diagnosis: {
    title: {
      interior: "우리 시공 사례를 본 손님이 쉽게 문의할 수 있을까요?",
      cost: "방문은 늘었는데 견적 문의가 뜸한 이유를 찾고 계신가요?",
      guide: "검색부터 문의까지 손님이 어디서 막히는지 확인해 드립니다.",
    },
    text: "업체명과 지역, 고민 한 줄, 이메일 주소나 카카오톡 ID를 남겨 주세요. 비용 0원 · 메일이나 카톡으로 결과만 보내 드립니다.",
    href: "../index.html#diagnosis",
    button: "무료 진단 1장 신청",
  },
  pricing: {
    title: {
      interior: "시공 사례와 견적 안내를 담은 홈페이지, 얼마에 만들 수 있을까요?",
      cost: "처음 내는 제작비와 선택하실 월 관리비를 확인하세요.",
      guide: "계약 전에 어디까지 맡길 수 있는지 확인하세요.",
    },
    text: `${BASIC_OFFER}, 견적·예약 자동화형 (전환형) 199만&nbsp;원입니다. 직접 운영은 월 0원, 월간 관리는 월 59만&nbsp;원, 릴스 2편까지 맡기시면 월 99만&nbsp;원입니다. 부가세는 별도입니다.`,
    href: "../index.html#pricing",
    button: "요금표 보기",
  },
};

export function checkPost(meta, fail) {
  if (!meta.date) fail("date(쓴 날짜)가 없습니다.");
  if (!/^\d+$/.test(meta.minutes ?? "")) fail(`minutes는 숫자로 적습니다: ${meta.minutes ?? "없음"}`);
  for (const name of (meta.category ?? "").split(" ")) {
    if (!(name in CATEGORIES)) fail(`category는 ${Object.keys(CATEGORIES).join(", ")} 중에서 적습니다: ${name || "없음"}`);
  }
  if (!(meta.cta in CTA)) fail(`cta는 ${Object.keys(CTA).join(" 또는 ")}로 적습니다: ${meta.cta ?? "없음"}`);
  if (!["Article", "BlogPosting"].includes(meta.schema ?? "Article")) fail(`schema는 Article 또는 BlogPosting으로 적습니다: ${meta.schema}`);
  if (!meta.related.length) fail("related(함께 읽을 글)가 없습니다.");
  for (const line of meta.related) if (!line.includes(" | ")) fail(`related는 "주소 | 보일 문구"로 적습니다: ${line}`);
}

const labels = ({ category }) => category.split(" ").map((name) => CATEGORIES[name]).join(" · ");

export function renderPost({ meta, body }) {
  const { title, date, minutes } = meta;
  const kicker = meta.kicker ?? labels(meta);
  // 첫 글 3편은 머리말에 목록 링크와 <time>이 없습니다.
  const [guide, day, by] =
    meta.head === "plain"
      ? ["가이드", `<span>${date}</span>`, "위쓰루(WeThru) 가이드"]
      : ['<a href="index.html">가이드</a>', `<time datetime="${date}">${date}</time>`, "위쓰루(WeThru)"];
  const cta = CTA[meta.cta];
  const topics = meta.category.split(" ");
  const topic = topics.includes("guide") ? "guide" : topics[0];
  const related = [...meta.related.map((line) => line.split(" | ")), ["index.html", "가이드 전체 보기 →"]];
  return `<main id="main">
<div class="wrap">
  <div class="article-layout">
    <article>
      <header class="article-head">
        <p class="kicker">${guide} · ${kicker}</p>
        <h1>${title}</h1>
        <p class="meta">${day}<span>읽기 ${minutes}분</span><span>${by}</span></p>
      </header>
      <div class="prose">
${body}      </div>
      <div class="cta-banner">
        <div>
          <p>${cta.title[topic]}</p>
          <p class="cta-sub">${cta.text}</p>
        </div>
        <a class="btn btn-primary" href="${cta.href}">${cta.button}</a>
      </div>
    </article>
    <aside class="article-aside" aria-label="함께 읽을 글">
      <h2>함께 읽을 글</h2>
      <ul>
${related.map(([href, text]) => `        <li><a href="${href}">${text}</a></li>`).join("\n")}
      </ul>
    </aside>
  </div>
</div>
</main>
`;
}

/** 목차. 본문의 <h2 id="…">에서 만듭니다. */
export function contents(body, fail) {
  const items = [...body.matchAll(/<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map(([, id, text]) => `<li><a href="#${id}">${text.replace(/\s+/g, " ").trim()}</a></li>`);
  const written = body.match(/<h2\b/g)?.length ?? 0;
  if (items.length !== written) fail(`소제목 ${written}개 중 ${items.length}개만 목차에 들어갑니다. <h2 id="…">처럼 id를 붙이세요.`);
  return `<nav class="toc" aria-label="목차">
<p class="key-title">이 글에서 답하는 질문</p>
<ol>
${items.join("\n")}
</ol>
</nav>`;
}

/** 블로그 첫 화면의 카드 하나 */
export function postCard(name, meta) {
  const { title, date, minutes, category, summary = meta.description } = meta;
  return `    <a class="post-card" href="${name}" data-cat="${category}">
      <span class="post-cat">${labels(meta)}</span>
      <h2>${title}</h2>
      <p>${summary}</p>
      <span class="post-meta"><time datetime="${date}">${date}</time><span>읽기 ${minutes}분</span></span>
    </a>`;
}

export function filterButtons() {
  return Object.entries({ all: "전체", ...CATEGORIES })
    .map(([name, label]) => `      <button type="button" class="filter-btn" data-filter="${name}" aria-pressed="${name === "all"}" aria-controls="articles">${label}</button>`)
    .join("\n");
}
