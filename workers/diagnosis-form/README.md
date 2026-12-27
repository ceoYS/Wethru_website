# 무료 진단 신청 폼 → 접수 알림 메일

`v4/index.html`의 무료 진단 폼(`#diagnosis`)에서 보낸 신청을 메일 한 통으로 받는 Cloudflare Worker입니다.
Worker는 신청 내용을 저장하지 않고, 인증해 둔 받는 주소 한 곳으로만 보냅니다. 월 고정비는 0원입니다(Workers 무료 요금제).

2026-12-27에 1~7번을 마치고 **미리보기 사이트의 폼을 연결**했습니다. 미리보기 폼으로 보낸 시험 신청은 접수까지 약 7초 걸렸습니다(화면 제한 시간 15초).
지금부터 미리보기에서 신청하면 실제로 메일이 갑니다. wethru.com에는 아직 올리지 않았습니다.

## 연결 순서

처리방침을 먼저 끝내고, 폼 주소는 맨 마지막에 넣습니다. 순서가 바뀌면 처리방침이 비어 있는 채로 신청을 받게 됩니다.

1. **처리방침 마무리** — `tools/site.config.json`의 `keepPeriod`(보관 기간), `keepUnsent`(못 보낸 신청 보관 기간),
   `mailViewer`(메일함을 여는 사람), `privacyStart`(시행일)를 채우고, `v4/privacy.html`의 이용약관 `[대표 확인]`을 정리합니다.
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
     -d '{"org":"시험 · 서울","contact":"시험","concern":"시험 전송입니다","industry":"","blank":"","consent":true}'
   ```

6. **폼 연결** — `tools/site.config.json`의 `formEndpoint`에 3번 주소를 넣습니다. 빌드할 때 폼에 들어갑니다.
   주소가 들어가면 "미리보기 화면입니다" 문구가 사라지고 실제 접수·실패 안내가 나옵니다.
7. **사이트 다시 올리기** — 1번과 6번이 모두 끝난 뒤에만 사이트를 다시 배포합니다.

## 메일 도메인 설정에서 조심할 점

- wethru.com은 이미 Email Routing을 쓰고 있어, 인증한 받는 주소로는 지금 설정 그대로 보낼 수 있습니다. **먼저 그대로 시험해 보세요.**
- 시험에서 `E_SENDER_DOMAIN_NOT_AVAILABLE`이 나올 때만 Email Service에서 wethru.com을 보내는 도메인으로 등록합니다. 등록할 때 두 가지를 확인합니다.
  - **DMARC** — 도메인에 DMARC 기록이 없으면 `p=reject`가 자동으로 들어갑니다. 다른 서비스(메일 발송 도구, 세금계산서 서비스 등)가 @wethru.com 주소로 메일을 보내고 있다면 그 메일이 거부될 수 있으니, 그런 경우 `p=none`으로 먼저 넣고 확인한 뒤 올립니다.
  - **메일 미리보기 저장** — "Enable email preview"가 켜지면 보낸 메일 내용이 Cloudflare에 7일쯤 남습니다. 신청자 연락처가 들어 있으므로 끕니다. 켜 둘 거라면 `privacy.html` 5번의 보관 내용을 그에 맞게 적습니다.

## 막혔을 때

| 답 | 뜻 | 할 일 |
| --- | --- | --- |
| `500 config` | 받는 주소나 보내는 주소가 없음 | 4번을 실행합니다. `wrangler.jsonc`의 `MAIL_FROM`도 확인합니다 |
| `502 mail` | 메일 전송 실패 | `npx wrangler tail`을 켜고 5번을 다시 실행해 오류 이름을 봅니다. `E_RECIPIENT_PLAN_RESTRICTED`·`E_RECIPIENT_NOT_ALLOWED`면 받는 주소 인증(2번), `E_SENDER_DOMAIN_NOT_AVAILABLE`이면 위 "메일 도메인 설정"을 따릅니다. `TypeError`면 `MAIL_TO`·`MAIL_FROM`이 메일 주소 모양인지 확인합니다 |
| `403 origin` | 허용하지 않은 사이트 | `wrangler.jsonc`의 `ALLOWED_ORIGINS`에 사이트 주소를 추가하고 다시 배포합니다. 주소 끝에 `/`나 경로를 붙이지 않습니다(예: `https://wethru.com`) |
| `429 rate_limit` | 1분에 5번 넘게 보냄 | 잠시 뒤 다시 시도합니다 |
| `200`인데 메일이 안 옴 | 숨긴 칸이 채워진 요청으로 보고 버림 | 자동 입력 프로그램이 숨긴 칸까지 채운 경우입니다. `wrangler tail`에 "숨긴 칸이 채워진 요청을 버렸습니다"가 찍힙니다. 스팸함도 함께 확인합니다 |

배포할 때 `ratelimits` 설정에서 오류가 나면 `wrangler.jsonc`의 해당 묶음을 지워도 됩니다. 나머지는 그대로 동작합니다.

## 기록에 남는 것

- Worker는 신청 내용을 저장하지 않고, 기록(로그)에도 업체명·연락처·고민을 쓰지 않습니다.
- `wrangler.jsonc`에서 요청 기록(Workers Logs)을 꺼 두었습니다. 켜면 신청자의 접속 정보가 Cloudflare에 쌓이니 그대로 둡니다.

## 시험 실행

```bash
node --test test/worker.test.mjs
```
