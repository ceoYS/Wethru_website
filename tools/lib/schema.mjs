// 구조화 데이터(JSON-LD). 모든 페이지의 것을 여기서 만듭니다.
import { BASIC_OFFER, BRAND, ENGLISH, GLOBAL_SEO, GLOBAL_WEB, HOSTING, REVIEW, SITE, config, pageUrl, site } from "./site.mjs";
import { INSIGHTS, isGuide } from "./english.mjs";
import { plainText } from "./source.mjs";

const ORG = { "@id": `${SITE}#org` };
const ORG_CARD = { "@type": "Organization", ...ORG, name: site.name, alternateName: site.alternateName, url: SITE };

function organization(english = false) {
  return {
    "@type": "Organization",
    ...ORG,
    name: english ? site.alternateName : site.name,
    alternateName: english ? site.name : site.alternateName,
    legalName: BRAND,
    foundingDate: config.openingDate,
    ...(config.bizNo && { taxID: config.bizNo }),
    ...(config.address && { address: postalAddress() }),
    url: SITE,
    logo: `${SITE}assets/brand/apple-touch-icon.png`,
    email: site.email,
    ...(site.phone && { telephone: site.phone.replace(/^0/, "+82-") }),
    sameAs: asIs(JSON.stringify([site.kakaoChannel])),
    founder: { "@type": "Person", name: site.owner },
  };
}

const services = {
  [ENGLISH]: {
    name: "Custom websites worldwide and market entry in Korea",
    serviceType: ["Custom web design", "Korean market entry", "Bilingual SEO"],
    contact: "en/#contact",
  },
  [GLOBAL_WEB]: {
    name: "Custom websites for international and local businesses",
    serviceType: ["Custom web design", "Google SEO", "Answer engine optimization"],
    contact: "en/?project=global#contact",
  },
  [GLOBAL_SEO]: {
    name: "외국인 고객 유치를 위한 영문 홈페이지 제작과 해외 검색 설정",
    serviceType: ["영문 홈페이지 제작", "구글 검색 최적화", "영문 예약 경로 점검"],
    contact: "#diagnosis",
  },
};

export function serviceGraph(file, { title, description, crumb, cover }, faq) {
  const url = pageUrl(file);
  const english = file !== GLOBAL_SEO;
  const { name, serviceType, contact } = services[file];
  const trail = english ? [["Home", pageUrl(ENGLISH)]] : [["홈", SITE]];
  return [
    organization(english),
    faqPage(faq, url + "#faq"),
    {
      "@type": "WebPage", "@id": url + "#page", url, name: title, description,
      inLanguage: english ? "en" : "ko-KR", publisher: ORG, mainEntity: { "@id": url + "#service" },
      image: cover,
    },
    {
      "@type": "Service", "@id": url + "#service", url, provider: ORG, name, serviceType, description,
      areaServed: english ? "Worldwide" : { "@type": "Country", name: "South Korea" },
      availableChannel: { "@type": "ServiceChannel", serviceUrl: SITE + contact, availableLanguage: ["en", "ko"] },
    },
    ...(file === ENGLISH ? [] : [breadcrumbs([...trail, [crumb, url]], false)]),
  ];
}

export function englishPageGraph(file, meta) {
  const url = pageUrl(file);
  const article = isGuide(file);
  const trail = [["Home", pageUrl(ENGLISH)]];
  if (article) trail.push(["Insights", pageUrl(INSIGHTS)]);
  trail.push([plainText(meta.head || meta.crumb || meta.title), url]);
  const page = {
    "@type": file === INSIGHTS ? "CollectionPage" : "WebPage",
    "@id": url + "#page", url, name: meta.title, description: meta.description,
    inLanguage: "en", publisher: ORG,
  };
  const graph = [organization(true), page, breadcrumbs(trail, false)];
  if (article) {
    page.mainEntity = { "@id": url + "#article" };
    graph.push({
      "@type": "Article", ...page.mainEntity, url, inLanguage: "en",
      headline: plainText(meta.head), description: meta.description,
      datePublished: meta.date, dateModified: meta.updated || meta.date,
      articleSection: plainText(meta.category), author: ORG, publisher: ORG,
      image: meta.cover || SITE + "assets/brand/og-en.jpg", mainEntityOfPage: { "@id": page["@id"] },
    });
  }
  return graph;
}

export function homeGraph(faq) {
  return [
    organization(),
    { "@type": "WebSite", "@id": `${SITE}#website`, url: SITE, name: BRAND, inLanguage: "ko-KR", publisher: ORG },
    faqPage(faq, `${SITE}#faq`),
    {
      "@type": "Service",
      name: "업종 맞춤 홈페이지 제작과 견적 안내",
      serviceType: "홈페이지 제작·검색·문의 경로 진단",
      provider: ORG,
      areaServed: "KR",
      offers: site.offers.map(({ id, name, price }) => ({
        "@type": "Offer",
        name,
        price: String(price),
        priceCurrency: "KRW",
        url: `${SITE}#pricing`,
        description: {
          basic: `${BASIC_OFFER} · 1회 제작 · 부가세 별도. 강점과 사례 정리, 카톡·전화·간단 문의 연결, AI 검색 기본 설정. ${HOSTING}.`,
          conversion: `1회 제작 · 부가세 별도. 기본형에 예상 견적 계산기, 24시간 방문·상담 예약 접수, 조건별 사례, 초기 글 4편, 당근 매장 연결을 더합니다. ${HOSTING}. ${REVIEW}`,
          none: "직접 운영 시 월 관리비 0원. 도메인과 계정은 대표님 명의로 만들고 원본 파일도 드립니다.",
          monthly: "선택한 첫 달부터 월 단위 결제 · 부가세 별도. 매월 사례 2건, 고객 질문에 답하는 글 2편, 지도 3곳 점검, AI 답변 30개의 업체명 언급과 홈페이지 링크를 따로 확인한 보고서 1장. 다음 결제일 전 언제든 해지할 수 있습니다.",
          reels: "선택한 첫 달부터 월 단위 결제 · 부가세 별도. 월간 관리 전체와 릴스 2편, 업로드 문구와 썸네일 포함. 촬영은 별도이며 다음 결제일 전 언제든 해지할 수 있습니다.",
        }[id],
      })),
    },
  ];
}

export function pageGraph(file, { schema, title, description, crumb }) {
  const url = pageUrl(file);
  return [
    { "@type": schema, "@id": `${url}#page`, url, name: title, description, inLanguage: "ko-KR", isPartOf: { "@id": `${SITE}#website` }, publisher: ORG_CARD },
    breadcrumbs([[crumb, url]]),
  ];
}

export function postGraph(file, { schema = "Article", title, description, date, updated = date }, faq) {
  const url = pageUrl(file);
  return [
    {
      "@type": schema,
      "@id": `${url}#article`,
      headline: title,
      description,
      inLanguage: "ko-KR",
      datePublished: date,
      dateModified: updated,
      author: ORG_CARD,
      publisher: ORG,
      mainEntityOfPage: url,
    },
    breadcrumbs([["가이드", pageUrl("blog/index.html")], [title, url]]),
    ...(faq.length ? [faqPage(faq)] : []),
  ];
}

function breadcrumbs(trail, includeHome = true) {
  const items = includeHome ? [["홈", SITE], ...trail] : trail;
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
  };
}

function faqPage(faq, id) {
  return {
    "@type": "FAQPage",
    ...(id && { "@id": id }),
    mainEntity: faq.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
  };
}

/** "경기도 동두천시 지행로 60, …"을 시·도 / 시·군·구 / 나머지로 나눕니다. 두 마디 이하면 통째로 적습니다. */
function postalAddress() {
  const [region, locality, ...street] = config.address.split(" ");
  const parts = street.length ? { streetAddress: street.join(" "), addressLocality: locality, addressRegion: region } : { streetAddress: config.address };
  return { "@type": "PostalAddress", ...parts, ...(config.postalCode && { postalCode: config.postalCode }), addressCountry: "KR" };
}

/** 짧은 묶음은 여러 줄로 펼치지 않고 적힌 그대로 넣습니다. */
function asIs(json) {
  return { asIs: json };
}

export function schemaScript(graph, indent) {
  const kept = [];
  const json = JSON.stringify(
    { "@context": "https://schema.org", "@graph": graph },
    (_, value) => (value?.asIs ? `\u0000${kept.push(value.asIs) - 1}` : value),
    indent,
  );
  const text = json.replace(/"\\u0000(\d+)"/g, (_, i) => kept[i]).replaceAll("<", "\\u003c");
  return `<script type="application/ld+json">\n${text}\n</script>`;
}
