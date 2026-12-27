# 사이트 빌드와 실배포

`v4/`가 원본이고, 올리는 것은 항상 `dist/`입니다. `v4/`를 직접 올리지 않습니다.

| 명령 | 결과 |
| --- | --- |
| `node tools/build-site.mjs` | 미리보기용. 39쪽 모두 `noindex, nofollow` |
| `ALLOW_INDEX=1 node tools/build-site.mjs` | 실배포용. 39쪽 모두 `index, follow`. 빈칸이 하나라도 있으면 목록을 보여 주고 멈춤 |
| `node tools/check-site.mjs` | `dist/` 검사. JSON-LD, 내부 링크, sitemap, 금지 문구 |

빌드가 하는 일: 사업자 정보 채우기, 색인 전환, 폼 주소 연결, 내부 링크를 canonical 주소로 맞추기,
`sitemap.xml`·`_redirects` 만들기. 정해 둔 형식이 아닌 파일(메모, 출처 목록)이 `v4/`에 있으면 멈춥니다.
내부 문서는 `docs/internal/`에 둡니다.

## 미리보기 배포

```bash
node tools/build-site.mjs && node tools/check-site.mjs && \
npx wrangler pages deploy dist --project-name wethru-v5-preview --branch preview-v5-20261225
```

## 실배포

1. `tools/site.config.json`에 `bizNo`(000-00-00000), `address`를 넣습니다. 푸터·약관·JSON-LD에 함께 들어갑니다.
2. 같은 파일에 `keepPeriod`, `keepUnsent`, `mailViewer`, `privacyStart`를 넣습니다. 처리방침과 폼 동의란에 함께 들어갑니다.
   `v4/privacy.html` 이용약관의 `[대표 확인]`은 문안을 정한 뒤 직접 지웁니다.
3. `workers/diagnosis-form/README.md` 순서대로 폼을 연결하고, 나온 주소를 `formEndpoint`에 넣습니다.
4. 미리보기에 먼저 올려 신청 1건을 보내 봅니다. 메일이 와야 다음으로 갑니다.
5. 방문 분석과 소유확인은 선택입니다. 빈칸이면 아무것도 넣지 않고, 값이 있어도 미리보기에는 넣지 않습니다.
   - `gaMeasurementId`: GA4 측정 ID(`G-XXXXXXXXXX`). 39쪽에 들어가고, 진단 신청이 접수되면 `generate_lead`를 1번 보냅니다.
     처리방침 1번 문장과 5번 해외 전송 안내도 함께 바뀝니다. 문안은 `tools/build-site.mjs`의 `GA_PRIVACY`에 있습니다.
     GA4 관리 화면의 이벤트 데이터 보관 기간이 2개월인지 확인하고, `privacyStart`를 GA4를 켜는 날짜로 고칩니다.
   - `googleSiteVerification`, `naverSiteVerification`: 태그 전체가 아니라 `content="…"` 안의 값만 넣습니다. 첫 화면에만 들어갑니다.
6. `tools/promote-release.sh`를 실행합니다. release 작업 폴더를 만들고 멈춥니다. 커밋·푸시는 따로 합니다.
7. 공개한 뒤 Search Console과 네이버 서치어드바이저에 `https://wethru.com/sitemap.xml`을 제출합니다.

release 브랜치에 이 브랜치를 그대로 머지하지 않습니다. GitHub Pages는 브랜치의 맨 위 폴더를 보여 주므로,
머지만 하면 새 사이트는 `wethru.com/v4/`에만 생기고 첫 화면은 예전 그대로입니다.

## 옛 주소

GitHub Pages에서는 서버 301을 쓸 수 없습니다. 실배포 빌드가 옛 주소마다 열자마자 새 주소로 보내는 페이지를 만듭니다.
Cloudflare Pages에서는 `_redirects`가 301로 처리합니다. 목록은 `tools/build-site.mjs`의 `MOVED`에 있습니다.
