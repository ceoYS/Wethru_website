// v4/ 페이지 원본을 읽습니다. 원본은 맨 위의 정보(--- 사이)와 본문으로 되어 있습니다.
//
//   ---
//   title: 회사 소개 | 위쓰루(WeThru)
//   description: 검색 결과에 나오는 설명
//   ---
//   <main id="main">…</main>
//
// 본문에서 쓸 수 있는 표시
//   {{email}}                               값 하나
//   {{#if live}}실배포 문장{{else}}미리보기 문장{{/if}}   조건에 따라 하나만 남김

// 여러 번 쓸 수 있는 항목. 나머지는 한 번만 씁니다.
const LISTS = new Set(["style", "script", "related", "post"]);
const SINGLES = new Set(["title", "description", "schema", "crumb", "date", "updated", "minutes", "category", "kicker", "summary", "cta", "head"]);

export function parseSource(text, fail) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) {
    fail("맨 위에 --- 로 감싼 페이지 정보가 없습니다.");
    return null;
  }
  const meta = Object.fromEntries([...LISTS].map((key) => [key, []]));
  for (const line of match[1].split("\n")) {
    const [, key, value] = line.match(/^([a-z]+): (.+)$/) ?? [];
    if (LISTS.has(key)) meta[key].push(value);
    else if (!SINGLES.has(key)) fail(`페이지 정보를 읽을 수 없는 줄: ${line}`);
    else if (key in meta) fail(`페이지 정보가 두 번 있습니다: ${key}`);
    else meta[key] = value;
  }
  if (!meta.title) fail("페이지 정보에 title이 없습니다.");
  return { meta, body: match[2] };
}

export function fill(text, values, flags, fail) {
  return text
    .replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{else\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, flag, yes, no) => {
      if (!(flag in flags)) fail(`모르는 조건: {{#if ${flag}}}`);
      return flags[flag] ? yes : no;
    })
    .replace(/\{\{([^{}]*)\}\}/g, (slot, key) => {
      if (key in values) return values[key];
      fail(`모르는 표시: ${slot}`);
      return slot;
    });
}

/** 본문 FAQ를 읽습니다. JSON-LD와 화면의 답이 늘 같도록 여기서만 가져갑니다. */
export function readFaq(body) {
  return [...body.matchAll(/<details class="faq-item">\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(([, question, answer]) => ({ question: plainText(question), answer: plainText(answer) }));
}

export function plainText(html) {
  return html
    .replace(/<br>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
