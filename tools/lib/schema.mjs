// 구조화 데이터(JSON-LD). 모든 페이지의 것을 여기서 만듭니다.
import { BRAND, SITE, config, pageUrl, site } from "./site.mjs";

const ORG = { "@id": `${SITE}#org` };
const ORG_CARD = { "@type": "Organization", ...ORG, name: site.name, alternateName: site.alternateName, url: SITE };

export function homeGraph(faq) {
  return [
    {
      "@type": "Organization",
      ...ORG,
      name: site.name,
      alternateName: site.alternateName,
      legalName: BRAND,
      ...(config.bizNo && { taxID: config.bizNo }),
      ...(config.address && { address: asIs(JSON.stringify({ "@type": "PostalAddress", streetAddress: config.address, addressCountry: "KR" })) }),
      url: SITE,
      logo: `${SITE}assets/brand/apple-touch-icon.png`,
      email: site.email,
      sameAs: asIs(JSON.stringify([site.kakaoChannel])),
      founder: { "@type": "Person", name: site.owner },
    },
    { "@type": "WebSite", "@id": `${SITE}#website`, url: SITE, name: BRAND, inLanguage: "ko-KR", publisher: ORG },
    faqPage(faq, `${SITE}#faq`),
    {
      "@type": "Service",
      name: "인테리어·리모델링 업체 예상 견적 범위 페이지",
      serviceType: "전환 페이지 제작·검색·AI 진단",
      provider: ORG,
      areaServed: "KR",
      offers: site.offers.map(({ name, price }) => asIs(`{ "@type": "Offer", "name": ${JSON.stringify(name)}, "price": "${price}", "priceCurrency": "KRW" }`)),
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

function breadcrumbs(trail) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [["홈", SITE], ...trail].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
  };
}

function faqPage(faq, id) {
  return {
    "@type": "FAQPage",
    ...(id && { "@id": id }),
    mainEntity: faq.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
  };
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
