# 사이트 빌드와 실배포

`v4/`가 원본이고, 올리는 것은 항상 `dist/`입니다. `v4/`를 직접 올리지 않습니다.

| 명령 | 결과 |
| --- | --- |
| `node tools/build-site.mjs` | 미리보기용. 기존 53쪽 `noindex, nofollow` |
| `ALLOW_INDEX=1 node tools/build-site.mjs` | 실배포용. 기존 53쪽 `index, follow`. 빈칸이 하나라도 있으면 목록을 보여 주고 멈춤 |
| `node tools/check-site.mjs` | `dist/` 검사. JSON-LD, 내부 링크, sitemap, 금지 문구 |
| `tools/deploy-preview.sh` | 미리보기 빌드·검사를 통과하면 wethru-v5-preview에 배포 |

`npm run build`와 `npm run check`도 각각 같은 빌드와 검사를 실행합니다.
`npm test`는 두 단계를 차례로 실행합니다. 추가 패키지는 필요 없습니다.

명함 전용 `/card/`와 `/demo/` 아래의 franchise, building-material, tax, interior, jewelry, tailor는 두 빌드 모두
`noindex, follow`이며 사이트맵에 넣지 않습니다. 샘플 폼은 브라우저에서만 동작합니다.

명함과 신규·개편된 다섯 업종은 Pretendard에서 필요한 글자만 추린 `Industry.woff2`를 공유합니다.
파도낙지의 `WeThruQR.woff2`는 분리해 두었으며 파도낙지를 수정할 때만 스크립트에 `--franchise`를 붙입니다.
문구를 바꾼 뒤에는 필요에 따라 `npm run build` → `python3 tools/subset-offline-font.py` → `npm test`로
글꼴을 갱신합니다. 글꼴을 다시 만들 때만 Python의 fontTools와 Brotli가 필요합니다.
원본 라이선스는 `fonts/OFL-Pretendard.txt`와 새 글꼴 메타데이터에 들어 있습니다.

빌드나 검사에서 걸리면 파일별로 원인을 모아 보여 주고 멈춥니다. 정해 둔 형식이 아닌 파일(메모, 출처 목록)이
`v4/`에 있어도 멈춥니다. 공개해도 되는 출처 기록만 `docs/internal/`에 둡니다.

## 어디를 고치나

| 고칠 것 | 파일 |
| --- | --- |
| 사업자 정보, 문의 메일, 카카오톡 주소, JSON-LD 가격 | `tools/site.config.json` |
| `<head>` 메타, 상단 메뉴, 모바일 메뉴, 푸터, 채팅 버튼 | `tools/lib/layout.mjs` |
| 제작·관리 가격과 한정 조건 | `tools/site.config.json`의 `site.offers`에서 상품별 `price`, 기본형 `initialClients`, `regularPrice` (홈·견적기·약관·블로그·JSON-LD에 공통 사용) |
| 3년 유지비 계산기 | `site.offers`의 초기 요금, 한정 수량, 이후 요금을 사용합니다. 비교할 견적 예시는 `v4/calculator/index.html`에서 수정합니다. |
| 제작 견적 계산기 | `v4/estimate/`에서 제작 2종과 관리 3종을 조합합니다. 첫 달은 제작비와 관리비 1회, 첫해는 제작비와 관리비 12회입니다. |
| 영문 사이트 | `v4/en/` 본문과 스타일, `tools/lib/english.mjs`의 메뉴와 한국어 연결 대상, `tools/lib/layout.mjs`의 공통 헤더와 푸터 |
| 블로그 글의 틀, 글 끝 CTA, 분류 이름, 목록 카드 | `tools/lib/post.mjs` |
| JSON-LD | `tools/lib/schema.mjs` |
| 옛 주소 이동, sitemap | `tools/lib/routes.mjs` |
| 페이지 본문 | `v4/` |

`v4/`의 페이지는 맨 위 `---` 사이의 정보와 본문으로 되어 있습니다. 머리말과 푸터는 빌드할 때 붙습니다.

국내 무료 진단은 미리보기에서 전송 주소를 비워 실제로 접수하지 않습니다. 결과 수신 방법은 이메일 또는 카카오톡 ID 중 하나입니다. 이메일을 선택한 경우에만 접수 안내를 보내며, 소식 안내용 이메일 수집·이용과 광고성 메일 수신에 모두 동의한 경우에만 소식을 보냅니다.

영문 무료 상담은 `formEndpoint`에 `kind: "consultation"`을 보냅니다. 운영 반영 시 [Worker](../workers/diagnosis-form/README.md)를 먼저 갱신하세요. 별도 이메일 링크는 `site.email`을 씁니다.
영문 폼의 프로젝트 유형은 기존 Worker의 600자 제한에 맞게 문의 본문 앞에 붙입니다. 유형을 제외한 입력 한도는 580자입니다. `/en/?project=global#contact`와 `/en/?project=korea#contact`를 쓰면 신청서에서 해당 유형이 선택됩니다.
영문 홈과 `/en/global/`, `/global-seo/`는 본문 FAQ에서 JSON-LD를 만들고 각 폴더의 `share.jpg`를 공유 이미지로 사용합니다. 두 서비스는 대상 고객이 달라 번역본으로 서로 등록하지 않습니다. 영문 홈의 지구본과 해당 공유 이미지는
[Natural Earth](https://www.naturalearthdata.com/)의 공개 해안선 데이터(1:110m land)를 바탕으로 제작했습니다.

### 영문 Insights 추가

1. `v4/en/blog/글-주소/index.html`을 만듭니다. 기존 글의 머리말에서 `title`, `description`, `head`(화면 제목), `date`, `category`, `summary`, `kicker`(카드 그림 선택값)를 바꿉니다. 현재 그림은 `search`, `copy`, `chat`, `launch`입니다.
2. 본문은 첫 문단부터 작성합니다. `<h2 id="short-name">Heading</h2>`으로 쓴 소제목은 목차에 자동으로 실립니다. 글과 같은 폴더에 1200×630 `share.jpg`를 두면 OG·Twitter·Article에 쓰고, 없으면 기본 영문 공유 이미지를 씁니다.
3. 빌드가 Insights 목록, Article, sitemap, llms.txt와 언어 태그를 생성합니다. 한국어 홈과 영문 홈은 서로 연결합니다. 번역본이 없는 글은 영어 원문을 기본 주소로 사용하며 KR 버튼은 한국어 블로그로 연결합니다.

### 한국어 블로그 글 추가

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
