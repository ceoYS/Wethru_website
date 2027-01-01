# 무료 진단 신청 폼 → 접수 알림 메일 · 접수 확인 메일

`v4/index.html`의 무료 진단 폼(`#diagnosis`)에서 보낸 신청을 메일로 받는 Cloudflare Worker입니다. 메일은 두 가지입니다.

- **접수 알림** — 신청 내용을 인증해 둔 받는 주소 한 곳으로 보냅니다(Cloudflare 메일). 선택 동의 두 가지(홍보 목적 개인정보 이용, 광고성 정보 수신)의 여부(true/false)와 시각도 여기에 적힙니다. **둘 다 true인 분께만** 안내 메일을 보낼 수 있습니다.
- **접수 확인(자동 회신)** — 이메일로 신청한 경우 신청자에게 한 통 보냅니다(Resend). 문안은 `src/auto-reply.js`에 있습니다. 카카오톡을 고르면 운영자에게만 알립니다. 운영자가 해당 ID로 직접 진단서를 전달합니다.

한국어 진단 신청은 접수 ID, 시각, UTM만 D1에 저장합니다. 연락처와 신청 내용은 메일로만 전달합니다. 월 고정비는 0원입니다(Workers·Resend 무료 요금제).

한국어 홈의 미리보기에서는 전송 주소를 비워 두고 입력만 확인합니다. 운영 주소를 쓰는 화면에서 시험할 때는 전송 요청을 모의 응답으로 대체하세요.

## 한국어 진단 신청

업체명과 지역(`org`), 고민 한 줄(`concern`), 개인정보 수집·이용 동의(`consent: true`)와 아래 연락처 한 가지가 필요합니다. 업종(`industry`)은 선택이고, 숨긴 칸(`blank`)은 비워 둡니다.

| 선택 | 필수 입력 | 동작 |
| --- | --- | --- |
| `contactMethod: "email"` | `email` | 카카오톡 ID를 보내지 않습니다. 두 선택 동의(`promotion`, `marketing`)를 따로 받습니다. |
| `contactMethod: "kakao"` | `contact` | 카카오톡 ID만 받습니다. 이메일과 두 선택 동의는 보내지 않습니다. |

선택을 바꿔도 이전 칸의 값은 전송하지 않습니다. 두 연락처를 동시에 보내거나 선택한 수단과 다른 값을 보내면 접수하지 않습니다. 수단 구분이 없는 이전 요청은 기존 휴대폰 번호·카카오톡 ID와 추가 이메일을 지원하며 이메일만 있어도 접수합니다.
운영자 알림 수신 주소는 `MAIL_TO`, 신청자 확인 메일의 수신 주소는 `email`, 신청자가 답장할 곳은 `REPLY_TO`입니다.

### 진단 유입 기록

같은 탭에서 처음으로 값이 있는 UTM 묶음을 `sessionStorage`에 보관합니다. `utm_source`, `utm_medium`, `utm_content`, `utm_campaign`은 각각 한 줄 최대 160자이고, 빠진 값은 빈 문자열입니다. 운영자 메일의 접수 ID로 `diagnosis_submissions.id`를 조회할 수 있습니다. GA4의 `generate_lead`에는 접수 성공 후 네 UTM만 전달합니다. UTM에 고객 정보를 넣지 마세요.

일정용 `SCHEDULE_DB`와 별도로 `DIAGNOSIS_DB`를 사용합니다. 로컬에서는 Worker 폴더에서 `npx wrangler@4 d1 migrations apply wethru-diagnosis --local`로 초기화합니다. 운영 연결 전에 해당 DB의 `database_id` 설정과 `diagnosis-migrations/0001_diagnosis_submissions.sql` 적용이 필요합니다.

## 영문 상담

`/en/#contact`는 같은 주소에 `kind: "consultation"`과 회사명, 이메일, 서비스, 문의 내용, 필수 동의, 스팸 방지 칸을 보냅니다.
메일 회신용으로만 접수하며 한국어 자동 회신이나 홍보 메일은 보내지 않습니다. 운영자 메일 발송이 성공해야 접수됩니다.
기존 한국어 폼은 그대로 작동하므로 영문 폼을 공개할 때는 이 요청을 지원하는 Worker를 먼저 반영합니다.

## 연결 순서

처리방침을 먼저 끝내고, 폼 주소는 맨 마지막에 넣습니다. 순서가 바뀌면 처리방침이 비어 있는 채로 신청을 받게 됩니다.

1. **처리방침 마무리** — `tools/site.config.json`의 `keepPeriod`(보관 기간), `keepUnsent`(못 보낸 신청 보관 기간),
   `mailViewer`(메일함을 여는 사람), `privacyStart`(시행일)를 채웁니다.
   빈칸이 남아 있으면 `formEndpoint`를 넣어도 빌드가 멈춥니다.
2. **받는 주소 인증** — Cloudflare 대시보드 › Compute › Email Service › Email Routing › Destination Addresses 에서
   신청 메일을 받을 실제 메일 주소가 "인증됨"인지 확인합니다.
   `ceo@wethru.com`은 전달용 주소라 이 목록에 없습니다. 그 주소가 전달하는 실제 메일함 주소를 씁니다. 없으면 추가하고 인증 메일의 버튼을 누릅니다.
   무료 요금제에서는 인증한 주소로만 메일을 보낼 수 있습니다.
3. **배포** — `cd workers/diagnosis-form && npx wrangler deploy`
   끝나면 `https://wethru-diagnosis-form.<계정 이름>.workers.dev` 주소가 나옵니다.
4. **받는 주소 넣기** — `npx wrangler secret put MAIL_TO` 를 실행하고 2번에서 인증한 주소를 입력합니다.
   공개 저장소에 주소가 남지 않도록 파일에는 적지 않습니다.
5. **시험 전송** — 창을 하나 더 열어 `npx wrangler tail`을 켜 둔 채로 아래 명령을 실행하고, 메일이 오는지 확인합니다.
   기록은 켜 둔 동안에만 보이므로 순서를 지킵니다.

   ```bash
   curl -i https://wethru-diagnosis-form.<계정 이름>.workers.dev/ \
     -H 'Origin: https://wethru-v5-preview.pages.dev' -H 'Content-Type: application/json' \
     -d '{"org":"시험 · 서울","contact":"test_id","concern":"시험 전송입니다","industry":"","blank":"","consent":true}'
   ```

6. **폼 연결** — `tools/site.config.json`의 `formEndpoint`에 3번 주소를 넣습니다. 빌드할 때 폼에 들어갑니다.
   운영 빌드에 주소가 들어가면 "미리보기 화면입니다" 문구가 사라지고 실제 접수·실패 안내가 나옵니다.
7. **사이트 다시 올리기** — 1번과 6번이 모두 끝난 뒤에만 사이트를 다시 배포합니다.
   폼의 칸이 바뀌었으면 **Worker를 먼저 다시 배포합니다**(`npx wrangler deploy`). Resend 키가 아직 없어도 그렇게 합니다.
   이전 Worker는 `contact`를 필수로 검사해서 이메일 단독 신청을 받지 못합니다.

## 접수 확인 메일 켜기 (Resend)

Cloudflare 무료 요금제는 인증한 주소로만 메일을 보낼 수 있어, 신청자에게 가는 메일은 Resend로 보냅니다(무료: 하루 100통, 월 3,000통).
`RESEND_API_KEY`를 넣기 전에는 이 메일만 나가지 않고 접수는 그대로 됩니다.
접수 성공 응답은 운영자에게 보낼 알림이 처리됐다는 뜻입니다. 새 폼을 공개하기 전에 아래 설정을 마치고 신청자에게도 확인 메일이 도착하는지 확인합니다.

1. **처리방침 시행일** — 이메일 칸, 선택 동의, Resend는 `v4/privacy.html`에 이미 적혀 있습니다. 시행일(`tools/site.config.json`의 `privacyStart`)을 새 폼을 올리는 날짜로 바꿉니다.
2. **도메인 확인** — wethru.com은 `ceo@wethru.com` 메일 발송(Gmail › Resend SMTP)에 이미 쓰고 있고 Region은 Tokyo(ap-northeast-1)입니다(2026-12-28 대표 확인). 도메인을 새로 추가하지 않습니다.
   루트(`wethru.com`)의 MX·SPF는 건드리지 않습니다. 루트 MX가 바뀌면 ceo@wethru.com 메일을 못 받게 되므로 "Receiving"은 켜지 않습니다.
   Region을 바꾸면 처리방침 5번의 "일본(도쿄 서버에서 발송)"도 고칩니다.
3. **발송 키 만들기** — [resend.com/api-keys](https://resend.com/api-keys) › Create API Key › 권한 "Sending access", 도메인 "wethru.com". Gmail에 넣어 둔 키는 그대로 두고 새로 만듭니다.
4. **키 넣기** — `cd workers/diagnosis-form && npx wrangler secret put RESEND_API_KEY` 를 실행하고 붙여 넣습니다. 파일이나 대화창에는 적지 않습니다.
5. **Worker 배포** — `npx wrangler deploy`. 중복 발송을 막는 저장 공간(Durable Object)이 이때 함께 만들어집니다.
6. **시험** — 창을 하나 더 열어 `npx wrangler tail`을 켜 두고, 아래의 "본인 주소"를 바꿔 실행합니다.
   메일이 오는지, 답장이 ceo@wethru.com으로 가는지 봅니다. 메일을 받은 주소로는 1시간 동안 다시 오지 않습니다.

   ```bash
   curl -i https://wethru-diagnosis-form.<계정 이름>.workers.dev/ \
     -H 'Origin: https://wethru-v5-preview.pages.dev' -H 'Content-Type: application/json' \
     -d '{"org":"시험 · 서울","contact":"test_id","concern":"시험 전송입니다","email":"본인 주소","promotion":false,"marketing":false,"industry":"","blank":"","consent":true}'
   ```

보내지 않는 경우: 숨긴 칸이 채워진 요청, 같은 이메일로 1시간 안에 다시 한 신청, 접수 알림이 실패한 신청, 하루 30통을 넘긴 뒤의 신청.
상호 자리에 링크·전화번호가 있으면 상호를 빼고 보냅니다. 둘 다 남의 주소를 적어 엉뚱한 메일을 보내는 일을 막기 위해서입니다.

## 메일 도메인 설정에서 조심할 점

- wethru.com은 이미 Email Routing을 쓰고 있어, 인증한 받는 주소로는 지금 설정 그대로 보낼 수 있습니다. **먼저 그대로 시험해 보세요.**
- 시험에서 `E_SENDER_DOMAIN_NOT_AVAILABLE`이 나올 때만 Email Service에서 wethru.com을 보내는 도메인으로 등록합니다. 등록할 때 두 가지를 확인합니다.
  - **DMARC** — 도메인에 DMARC 기록이 없으면 `p=reject`가 자동으로 들어갑니다. 다른 서비스(메일 발송 도구, 세금계산서 서비스 등)가 @wethru.com 주소로 메일을 보내고 있다면 그 메일이 거부될 수 있으니, 그런 경우 `p=none`으로 먼저 넣고 확인한 뒤 올립니다.
  - **메일 미리보기 저장** — "Enable email preview"가 켜지면 보낸 메일 내용이 Cloudflare에 7일쯤 남습니다. 신청자 연락처가 들어 있으므로 끕니다. 켜 둘 거라면 `privacy.html` 5번의 보관 내용을 그에 맞게 적습니다.

## 막혔을 때

카카오톡 ID는 영문이 들어간 4~20자(영문·숫자·마침표·밑줄·붙임표)입니다. 휴대폰 번호는 이전 폼에서만 받습니다. 이 검사는 형식만 확인합니다.

신청 화면은 전송 중에 입력란과 동의 체크박스, 신청 버튼을 잠급니다. 실패하면 적어 둔 내용을 유지하고 다시 입력할 수 있게 합니다. 30초 동안 응답이 없으면 접수 여부가 불분명하므로 다시 보내기 전에 접수 알림을 확인합니다.

| 답 | 뜻 | 할 일 |
| --- | --- | --- |
| `400 invalid` · `field: blank` | 숨긴 칸에 값이 있어 접수하지 않음 | 신청 화면에서 자동 입력된 값을 지우고 재확인을 요청합니다. 내용을 확인한 뒤 다시 신청합니다 |
| `400 invalid` · `field: contactMethod` | 수단 오류 | `email` 또는 `kakao` 중 하나를 선택합니다 |
| `400 invalid` · `field: contact` | 연락처 형식 오류 | 카카오톡 ID를 확인합니다. 이메일로 신청할 때는 이 칸을 비웁니다 |
| `400 invalid` · `field: email` | 이메일 형식 오류 | 이메일 주소를 확인합니다. 카카오톡으로 신청할 때는 이 칸을 비웁니다 |
| `500 config` | 받는 주소나 보내는 주소가 없음 | "연결 순서" 4번(받는 주소 넣기)을 실행합니다. `wrangler.jsonc`의 `MAIL_FROM`도 확인합니다 |
| `503 storage` | 진단 유입 기록 저장 실패로 메일을 보내지 않음 | `DIAGNOSIS_DB` 연결과 마이그레이션 적용 여부를 확인합니다 |
| `502 mail` | 메일 전송 실패 | `npx wrangler tail`을 켜고 "연결 순서" 5번(시험 전송)을 다시 실행해 오류 이름을 봅니다. `E_RECIPIENT_PLAN_RESTRICTED`·`E_RECIPIENT_NOT_ALLOWED`면 "연결 순서" 2번(받는 주소 인증), `E_SENDER_DOMAIN_NOT_AVAILABLE`이면 위 "메일 도메인 설정"을 따릅니다. `TypeError`면 `MAIL_TO`·`MAIL_FROM`이 메일 주소 모양인지 확인합니다 |
| `403 origin` | 허용하지 않은 사이트 | `wrangler.jsonc`의 `ALLOWED_ORIGINS`에 사이트 주소를 추가하고 다시 배포합니다. 주소 끝에 `/`나 경로를 붙이지 않습니다(예: `https://wethru.com`) |
| `429 rate_limit` | 1분에 5번 넘게 보냄 | 잠시 뒤 다시 시도합니다 |
| `200`인데 접수 알림이 안 옴 | 받는 주소와 수신 상태 확인 필요 | `MAIL_TO`를 확인하고 수신함과 스팸함을 확인합니다 |

접수 확인 메일만 안 올 때는 `npx wrangler tail`에 찍힌 숫자를 봅니다. `401`은 키가 틀린 경우, `403`은 도메인이 인증되지 않은 경우, `429`는 Resend 한도(하루 100통, Gmail에서 `ceo@wethru.com` 이름으로 보낸 메일 포함)를 넘긴 경우입니다. "하루 발송 한도를 넘어"는 이 Worker가 정한 30통을 넘긴 것으로, 누군가 폼으로 메일을 마구 보내고 있다는 뜻일 수 있습니다.

배포할 때 `ratelimits` 설정에서 오류가 나도, 접수 확인 메일을 켠 뒤에는 그 묶음을 지우지 않습니다. 지우면 한곳에서 주소를 바꿔 가며 연달아 메일을 보내게 할 수 있습니다.
꼭 지워야 하면 먼저 `npx wrangler secret delete RESEND_API_KEY`로 접수 확인 메일을 끕니다.

## 기록에 남는 것

- Worker는 신청 내용을 저장하지 않고, 기록(로그)에도 업체명·연락처·고민·이메일을 쓰지 않습니다.
- 중복 발송을 막으려고 이메일을 알아볼 수 없는 값(SHA-256)으로 바꿔 표시해 두고, 1시간이 지나면 지웁니다. 그날 보낸 통수도 숫자로만 셉니다.
- 접수 확인 메일과 `ceo@wethru.com` 이름으로 보낸 메일(진단 1장, 답장)의 내용은 Resend에 30일 남고, 백업본은 최대 7일 더 남습니다(미국). 무료 요금제에서는 끌 수 없습니다.
  메일 한 통만 골라 지우는 기능도 없습니다. 신청자가 삭제를 요청하면 resend.com/support#contact 문의 양식에 Resend 가입 메일 주소를 넣고, 법에 따른 삭제 요청이라는 점과 메일 ID(resend.com/emails에서 확인)를 적어 보냅니다.
  메일이 되돌아오거나 스팸으로 신고된 주소는 30일이 지나도 resend.com/emails/suppressions 목록에 남습니다. 보관 기간이 끝나거나 삭제 요청을 받으면 이 목록에서도 그 주소를 뺍니다.
- `ceo@wethru.com` 이름으로 보낸 메일은 Gmail 보낸편지함에도 남습니다. 지울 때는 받은 메일과 보낸 메일을 모두 지우고 휴지통까지 비웁니다.
- 진단을 보내지 못한 신청은 30일 안에 접수 알림 메일을 지웁니다. 두 선택 동의가 모두 true면 지우기 전에 이메일, 동의 여부, 동의 시각만 따로 옮겨 적고, 신청일부터 6개월이 되면 그것도 지웁니다.
- `wrangler.jsonc`에서 요청 기록(Workers Logs)을 꺼 두었습니다. 켜면 신청자의 접속 정보가 Cloudflare에 쌓이니 그대로 둡니다.

## 시험 실행

```bash
node --test test/worker.test.mjs
```
