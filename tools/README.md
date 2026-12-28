# 사이트 빌드와 실배포

`v4/`가 원본이고, 올리는 것은 항상 `dist/`입니다. `v4/`를 직접 올리지 않습니다.

| 명령 | 결과 |
| --- | --- |
| `node tools/build-site.mjs` | 미리보기용. 41쪽 모두 `noindex, nofollow` |
| `ALLOW_INDEX=1 node tools/build-site.mjs` | 실배포용. 41쪽 모두 `index, follow`. 빈칸이 하나라도 있으면 목록을 보여 주고 멈춤 |
| `node tools/check-site.mjs` | `dist/` 검사. JSON-LD, 내부 링크, sitemap, 금지 문구 |
| `tools/deploy-preview.sh` | 미리보기 빌드·검사를 통과하면 wethru-v5-preview에 배포 |

빌드나 검사에서 걸리면 파일별로 원인을 모아 보여 주고 멈춥니다. 정해 둔 형식이 아닌 파일(메모, 출처 목록)이
`v4/`에 있어도 멈춥니다. 공개해도 되는 출처 기록만 `docs/internal/`에 둡니다.

## 어디를 고치나

| 고칠 것 | 파일 |
| --- | --- |
| 사업자 정보, 문의 메일, 카카오톡 주소, JSON-LD 가격 | `tools/site.config.json` |
| `<head>` 메타, 상단 메뉴, 모바일 메뉴, 푸터, 채팅 버튼 | `tools/lib/layout.mjs` |
| 예상 견적 확인기 금액 | `v4/estimate/index.html`의 `data-price`와 옆에 보이는 금액, 결과 칸에 처음 적힌 금액, 맨 위 `description`, 기본형의 `초기 5곳` 안내 |
| 블로그 글의 틀, 글 끝 CTA, 분류 이름, 목록 카드 | `tools/lib/post.mjs` |
| JSON-LD | `tools/lib/schema.mjs` |
| 옛 주소 이동, sitemap | `tools/lib/routes.mjs` |
| 페이지 본문 | `v4/` |

`v4/`의 페이지는 맨 위 `---` 사이의 정보와 본문으로 되어 있습니다. 머리말과 푸터는 빌드할 때 붙습니다.

### 블로그 글 추가

`v4/blog/새-글.html`을 만들고, `v4/blog/index.html` 맨 위에 `post: 새-글.html`을 원하는 순서에 넣습니다.
목록 카드, 글 수, 목차, JSON-LD(본문 FAQ 포함), sitemap은 빌드가 만듭니다.

```
---
title: 글 제목
description: 검색 결과와 목록 카드에 나오는 설명
date: 2026-12-27
minutes: 4
category: interior cost
cta: diagnosis
related: interior-quote-compare.html | 함께 읽을 글에 보일 문구
---
<section class="key-box" aria-label="3줄 요약">…</section>
{{toc}}
<h2 id="first">첫 소제목</h2>
```

`category`는 `interior`, `cost`, `guide`, `cta`는 `diagnosis`, `pricing` 중에서 고릅니다. 더 넣을 수 있는 항목은
`kicker`(글 위 분류 문구), `summary`(목록 카드 문구가 설명과 다를 때), `updated`(고친 날짜),
`schema`(JSON-LD 글 종류. `BlogPosting` 또는 `Article`, 비우면 `Article`)입니다.

## 미리보기 배포

```bash
tools/deploy-preview.sh
```

## 실배포

1. `tools/site.config.json`의 `bizNo`(000-00-00000), `taxType`, `address`, `postalCode`, `site.phone`을 사업자등록증과 대조합니다. 푸터·약관·JSON-LD에 함께 들어갑니다.
   `site.phone`을 지우면 전화번호는 어디에도 나오지 않습니다.
2. 같은 파일에 `keepPeriod`, `keepUnsent`, `mailViewer`, `privacyStart`를 넣습니다. 처리방침과 폼 동의란에 함께 들어갑니다.
3. `workers/diagnosis-form/README.md` 순서대로 폼을 연결하고, 나온 주소를 `formEndpoint`에 넣습니다.
   폼의 칸이 바뀐 사이트를 올릴 때는 Worker부터 다시 배포합니다. 접수 확인 메일(Resend) 설정도 그 파일에 있습니다.
4. 미리보기에 먼저 올려 신청 1건을 보내 봅니다. 메일이 와야 다음으로 갑니다.
5. 방문 분석과 소유확인은 선택입니다. 빈칸이면 아무것도 넣지 않고, 값이 있어도 미리보기에는 넣지 않습니다.
   - `gaMeasurementId`: GA4 측정 ID(`G-XXXXXXXXXX`). 모든 페이지에 들어가고, 진단 신청이 접수되면 `generate_lead`를 1번 보냅니다.
     처리방침 1번 문장과 5번 해외 전송 안내도 함께 바뀝니다. 두 문안 모두 `v4/privacy.html`의 `{{#if analytics}}`에 있습니다.
     GA4 관리 화면의 이벤트 데이터 보관 기간이 2개월인지 확인하고, `privacyStart`를 GA4를 켜는 날짜로 고칩니다.
   - `googleSiteVerification`, `naverSiteVerification`: 태그 전체가 아니라 `content="…"` 안의 값만 넣습니다. 첫 화면에만 들어갑니다.
6. `tools/promote-release.sh`를 실행합니다. release 작업 폴더를 만들고 멈춥니다. 커밋·푸시는 따로 합니다.
7. 공개한 뒤 Search Console과 네이버 서치어드바이저에 `https://wethru.com/sitemap.xml`을 제출합니다.

release 브랜치에 이 브랜치를 그대로 머지하지 않습니다. GitHub Pages는 브랜치의 맨 위 폴더를 보여 주므로,
머지만 하면 새 사이트는 `wethru.com/v4/`에만 생기고 첫 화면은 예전 그대로입니다.

## 옛 주소

GitHub Pages에서는 서버 301을 쓸 수 없습니다. 실배포 빌드가 옛 주소마다 열자마자 새 주소로 보내는 페이지를 만듭니다.
Cloudflare Pages에서는 `_redirects`가 301로 처리합니다. 목록은 `tools/lib/routes.mjs`의 `MOVED`에 있습니다.
