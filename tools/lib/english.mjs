// English routes use the same source headers and directory URLs as the Korean site.
import { ENGLISH, GLOBAL_SEO, GLOBAL_WEB, LANGUAGES, pageUrl } from "./site.mjs";
import { plainText } from "./source.mjs";

export const INSIGHTS = "en/blog/index.html";
export const isEnglish = file => file.startsWith("en/");
export const isGuide = file => file.startsWith("en/blog/") && file !== INSIGHTS;

export const EN_MENU = [
  [GLOBAL_WEB, "Global Websites", GLOBAL_SEO],
  ["en/work/index.html", "Work", "cases/index.html"],
  ["en/pricing/index.html", "Pricing", "index.html#pricing"],
  ["en/process/index.html", "Process", "index.html#process"],
  [INSIGHTS, "Insights", "blog/index.html"],
];

// Only the two homepages are paired translations. The KR switch can point to a
// related section without declaring it a translated copy to search engines.
export function alternates(file) {
  if (file === ENGLISH || file === "index.html") return LANGUAGES;
  if (file === GLOBAL_SEO) return { ko: pageUrl(file), "x-default": pageUrl(file) };
  if (isEnglish(file)) return { en: pageUrl(file), "x-default": pageUrl(file) };
  return {};
}

export function englishDirectory(pages, problems) {
  const entries = [...pages].filter(([file]) => isEnglish(file) && file !== ENGLISH);
  const guides = entries.filter(([file]) => isGuide(file));
  for (const [file, { meta }] of guides) {
    for (const key of ["date", "category", "head", "summary", "kicker"]) {
      if (!meta[key]) problems.add(file, `Missing guide field: ${key}`);
    }
    if (meta.updated && meta.updated < meta.date) problems.add(file, "Check the revision date.");
  }
  guides.sort(([, a], [, b]) => (b.meta.date ?? "").localeCompare(a.meta.date ?? ""));
  return {
    enLinks: entries.map(([file, { meta }]) =>
      `- [${plainText(meta.head || meta.crumb || meta.title)}](${pageUrl(file)}) — ${plainText(meta.description || "")}`
    ).join("\n"),
    guideCards: guides.map(([file, { meta }]) =>
      `<article class="guide-card">
        <a href="${new URL(pageUrl(file)).pathname}">
          <div class="guide-art art-${meta.kicker}" aria-hidden="true"><span></span></div>
          <div class="guide-text">
            <p class="en-label">${meta.category}</p>
            <h2>${meta.head}</h2>
            <p>${meta.summary}</p>
            <span class="en-link">Read guide <span aria-hidden="true">→</span></span>
          </div>
        </a>
      </article>`
    ).join("\n"),
  };
}

export function renderGuide(meta, body) {
  const contents = [...body.matchAll(/<h2 id="([a-z0-9-]+)">([^<]+)<\/h2>/g)]
    .map(([, id, heading]) => `<li><a href="#${id}">${heading}</a></li>`).join("\n");
  const date = new Date(meta.date).toLocaleDateString("en-GB", { timeZone: "UTC", dateStyle: "long" });
  return `<main id="main" class="wrap guide">
  <article>
    <header class="page-intro">
      <a class="en-link" href="/en/blog/"><span aria-hidden="true">←</span> All insights</a>
      <h1>${meta.head}</h1>
      <p class="byline">WeThru · ${meta.category} · <time datetime="${meta.date}">${date}</time></p>
    </header>
    <div class="reading">
      <nav aria-label="On this page"><p class="en-label">On this page</p><ol>${contents}</ol></nav>
      <div class="guide-body">${body}</div>
    </div>
  </article>
  <div class="en-next">
    <a class="en-link" href="/en/blog/">More insights <span aria-hidden="true">→</span></a>
    <a class="btn btn-primary" href="/en/#contact">Start a Project <span aria-hidden="true">↗</span></a>
  </div>
</main>\n`;
}
