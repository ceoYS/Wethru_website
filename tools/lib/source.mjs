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
//   {{#if live}}실배포 문장{{else}}미리보기 문장{{/if}}   조건에 따라 하나만 남김 ({{else}}는 없어도 됨)
//   <!-- 작업 메모 -->                       공개 페이지와 JSON-LD에 넣지 않음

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
  for (const key of ["date", "updated"]) {
    if (meta[key] && !isDate(meta[key])) fail(`${key}는 2026-12-27처럼 적습니다: ${meta[key]}`);
  }
  return { meta, body: withoutNotes(match[2]) };
}

export function isDate(value) {
  const day = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/** 메모만 있는 줄은 줄째 지우고, 문장 옆의 메모는 메모만 지웁니다. */
function withoutNotes(html) {
  return html.replace(/^[ \t]*<!--(?:(?!-->)[\s\S])*-->[ \t]*\n/gm, "").replace(/<!--[\s\S]*?-->/g, "");
}

export function fill(text, values, flags, fail) {
  return text
    .replace(/\{\{#if (\w+)\}\}((?:(?!\{\{#if |\{\{\/if\}\})[\s\S])*)\{\{\/if\}\}/g, (_, flag, inside) => {
      const [yes, no = "", ...more] = inside.split("{{else}}");
      if (!(flag in flags)) fail(`모르는 조건: {{#if ${flag}}}`);
      if (more.length) fail(`{{else}}가 두 번 있습니다: {{#if ${flag}}}`);
      return flags[flag] ? yes : no;
    })
    .replace(/\{\{([^{}]*)\}\}/g, (slot, key) => {
      if (key in values) return values[key];
      fail(`모르는 표시: ${slot}`);
      return slot;
    });
}

/** 본문 FAQ를 읽습니다. JSON-LD와 화면의 답이 늘 같도록 여기서만 가져갑니다. */
export function readFaq(body, fail) {
  const items = [...body.matchAll(/<details\b[^>]*\bfaq-item\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(([, question, answer]) => ({ question: plainText(question), answer: plainText(answer) }));
  const written = body.match(/\bfaq-item\b/g)?.length ?? 0;
  if (items.length !== written) fail(`FAQ ${written}개 중 ${items.length}개만 읽었습니다. <details class="faq-item"><summary>질문</summary>답</details> 모양인지 확인하세요.`);
  return items;
}

const ENTITIES = { nbsp: " ", lt: "<", gt: ">", quot: '"', middot: "·", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", times: "×", rarr: "→" };

export function plainText(html) {
  return html
    .replace(/<br\b[^>]*>|<\/(?:p|li|ul|ol|div|h\d|td|th|tr)>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&([a-z]+);/g, (entity, name) => ENTITIES[name] ?? entity)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
