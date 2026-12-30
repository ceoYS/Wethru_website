# 위쓰루 상담·진단 일정 설정

## 선윤성 대표가 관리할 때

`/admin/schedule/`에서 관리자 키를 입력한다. 키는 비밀번호 관리 앱에 보관하고 공용 기기에서 사용한 뒤에는 로그아웃한다. 화면은 15분 동안 사용하지 않으면 잠긴다.

- **요일별 반복**에서 평일 저녁이나 토요일 오전처럼 공개할 시간만 추가하고 저장한다. 처음에는 등록된 시간이 없다. 요일별 저장은 일주일 전체를 교체하므로 다른 기기에서 바꿨다면 먼저 새로고침한다.
- **날짜별 조정**에서 하루만 시간을 추가하거나 닫는다. 날짜별 예외를 지우면 요일 설정을 다시 따른다. 그 요일에 없는 시간은 목록에서 사라진다.
- **기간 마감**에서 시작일과 종료일을 지정한다. 해당 기간에는 날짜별로 열어 둔 시간도 마감이다. 기간 마감을 해제하면 기존 요일과 날짜 설정이 살아난다. 일부 날짜만 풀 수도 있다.
- 본업이나 개인 약속을 입력할 필요가 없다. 공개 시간과 가능·마감 상태만 관리한다. 고객이 고른 희망 일시는 자동으로 자리를 차지하지 않는다. 운영자 메일에서 시간을 확인한 뒤 고객에게 메일이나 카카오톡으로 안내하고, 정해진 시간은 직접 닫는다.

## 로컬 검증

저장소 루트에서 Node.js 24와 Wrangler 4를 사용한다. 아래 두 명령은 로컬에서만 실행한다. 테스트는 메모리 SQLite와 모의 메일함을 사용한다.

```sh
node --test --test-isolation=none --test-reporter=spec workers/diagnosis-form/test/*.test.mjs
cd workers/diagnosis-form
npx wrangler@4 d1 migrations apply wethru-schedule --local
```

`migrations/0001_schedule.sql`이 요일별 시간(`schedule_weekly`), 개별 예외(`schedule_overrides`), 기간 마감일(`schedule_closed_dates`)만 만든다. 고객 연락처와 상담 내용, 개인 일정 제목·사유는 D1에 넣지 않는다. 신청자 정보와 선택한 희망 일시는 기존 접수 메일로 전달된다. 해당 메일은 [기존 처리 기준](../workers/diagnosis-form/README.md)에 따라 관리한다.

기본 사이트 미리보기에서는 일정 서버에 연결하지 않는다. 테스트용 관리 화면에는 테스트 키만 입력한다. Worker를 직접 로컬에서 실행하려면 이 폴더의 Git 제외 파일 `.dev.vars`에 임시 `SCHEDULE_ADMIN_TOKEN`, `SCHEDULE_ADMIN_ORIGINS`, `ALLOWED_ORIGINS`를 설정하고 `npx wrangler@4 dev --local`을 사용한다. 두 출처 설정은 화면을 연 정확한 주소(예: `http://127.0.0.1:4173`)다. 운영 키나 메일 전송 설정을 복사하지 않는다.

## 추후 운영 연결

**이번 작업은 브랜치와 로컬 검증까지다.** 아래 명령은 승인된 운영 연결 시에만 사용한다. 원격 데이터베이스나 Worker 버전을 변경할 수 있다. 작업 위치는 `workers/diagnosis-form`이다.

1. 계정과 기존 Worker `wethru-diagnosis-form`을 확인한다. 신규 일정 전용 D1이 필요할 때 한 번만 `npx wrangler@4 d1 create wethru-schedule`을 실행한다. 같은 이름의 기존 데이터베이스가 있으면 소유자와 용도를 먼저 확인한다.
2. `wrangler.jsonc`의 기존 `SCHEDULE_DB` 항목에 위 D1의 `database_id`를 지정한다. 동일한 바인딩을 하나 더 만들거나 기존 메일 발송 제한용 Durable Object를 변경하지 않는다. 데이터가 있으면 아래 백업을 먼저 마친다.
3. `npx wrangler@4 d1 migrations apply wethru-schedule --remote`로 테이블을 만든다. `npx wrangler@4 d1 migrations list wethru-schedule --remote`에서 미적용 항목을 확인한다.
4. `SCHEDULE_ADMIN_ORIGINS`에 관리 화면을 여는 HTTPS 출처만 쉼표로 구분해 넣는다. 경로·끝 빗금·와일드카드는 제외한다. 공개 화면의 `ALLOWED_ORIGINS`와 분리한다. 사이트 설정의 `formEndpoint`는 기존 Worker 루트 주소다. 일정 API도 같은 출처를 쓴다.
5. 비밀번호 관리 앱에서 영문 대소문자·숫자·밑줄·붙임표로만 구성된 무작위 키를 만든다. 허용 길이는 32~256자다. `npx wrangler@4 versions secret put SCHEDULE_ADMIN_TOKEN`의 비공개 입력란에 키를 넣는다. 이 명령은 새 버전을 만들고, 일반 `wrangler secret put`은 즉시 배포되므로 주의한다. 키는 소스·사이트 설정·URL·명령 인자·로그·화면 갈무리에 넣지 않는다.
6. 추후 활성화할 버전에 일정 코드, D1 바인딩, 출처, Secret과 기존 메일 설정이 모두 있는지 확인한다. 키가 노출되면 즉시 새 키로 교체하고 구버전 키 사용을 중지한다. 관리 권한이 없는 요청은 `401`, 허용하지 않은 출처는 `403`이어야 한다. 운영 연결 전에는 관리자 키나 실제 고객 정보를 사용하지 않는다.

## 데이터와 오류 처리

한국 시간 기준 이번 달부터 12개월을 조회한다. 각 시각은 `HH:mm`이고 현재 분과 지난 시각은 신청할 수 없다. 기간 마감이 최우선이고 그다음에 날짜별 예외, 요일별 기본 시간을 적용한다.

| 요청 | 처리 |
|---|---|
| `GET /schedule?month=YYYY-MM` | 응답의 `slots`에는 공개용 `date`, `time`, `status`(`available` 또는 `closed`)만 담는다. 등록 시간이 없으면 빈 배열이다. |
| `GET /admin/schedule?month=YYYY-MM` | 관리자 인증 후 `weekly`, `overrides`, `closedDates`를 추가로 반환한다. |
| `POST /admin/schedule?month=YYYY-MM` | 인증 후 JSON 변경 한 건과 새 월간 상태 조회를 하나의 트랜잭션으로 처리한다. |
| 기존 한국어 진단 `POST /` | 희망 일시가 있으면 `preferredSlot`에 `YYYY-MM-DDTHH:mm`을 넣는다. 메일 직전에 다시 확인하고, 선택하지 않으면 이 항목을 생략한다. |

관리 요청에는 `Authorization: Bearer` 뒤에 키를 붙인다. 공개 조회에는 키를 넣지 않는다. 관리자와 공개 조회의 응답은 모두 `no-store`다. 관리 변경 본문에는 다음 값만 받는다.

- `action: "template"`에는 일요일부터 토요일까지 시간 배열 7개인 `weekly`를 보낸다. 하루 최대 96개이고 중복은 허용하지 않는다.
- `action: "slot"`에는 `date`, `time`, `status`를 보낸다. `available`은 열기, `closed`는 등록한 시간 닫기, `default`는 예외 삭제다.
- `action: "vacation"`에는 `from`, `to`, `closed`를 보낸다. 양 끝을 포함해 최대 366일이다. `true`는 마감, `false`는 해제다. 이미 지난 기간은 오늘부터 남은 날만 변경한다.

`400`이면 날짜·형식·허용 항목을, `429`이면 반복 요청 수를 확인한다. 일정 조회와 관리는 각각 분당 60회로 기존 진단 신청 제한과 분리했다. 신청 당시 닫혔거나 없는 시간은 `409`, D1 장애는 `503`과 `field: "preferredSlot"`으로 돌려주며 신청 메일을 보내지 않는다. 다른 시간을 고르거나 희망 일시를 비우고 신청할 수 있다.

## 백업과 복구

SQL 파일은 접근이 제한된 저장소 외부 폴더에서 보관한다. 운영 DB의 백업에는 운영 접근 권한이 필요하다. 아래 `BACKUP_DIR`은 미리 만든 전용 폴더 경로다. 복구 검증을 위한 `--persist-to`는 매번 새 디렉터리를 사용한다.

```sh
umask 077
SNAPSHOT="${BACKUP_DIR:?백업 폴더를 먼저 지정하세요}/schedule-$(date -u +%Y%m%dT%H%M%SZ).sql"
npx wrangler@4 d1 export wethru-schedule --remote --output="$SNAPSHOT"
RESTORE_DIR="$(mktemp -d)"
npx wrangler@4 d1 execute wethru-schedule --local --persist-to="$RESTORE_DIR" --file="$SNAPSHOT"
npx wrangler@4 d1 execute wethru-schedule --local --persist-to="$RESTORE_DIR" --command="SELECT (SELECT count(*) FROM schedule_weekly) AS weekly, (SELECT count(*) FROM schedule_overrides) AS overrides, (SELECT count(*) FROM schedule_closed_dates) AS closed_dates"
```

- 각 표의 행 수와 실제 공개 시간이 백업 시점과 일치하는지 확인한다. 작업용 백업은 복원 검증 후 종류별 최신 3개만 남긴다. 별도 보존 대상과 운영 데이터는 건드리지 않는다.
- 원격 복구는 먼저 변경을 멈추고 현재 DB도 백업한다. 최근 7일 이내라면 `npx wrangler@4 d1 time-travel info wethru-schedule`로 현재 북마크를 기록한다. 원하는 시각에 해당하는 북마크를 `--timestamp`로 조회하고 복구 범위를 확인한다. 승인된 경우에만 `npx wrangler@4 d1 time-travel restore wethru-schedule --bookmark="$BOOKMARK"`를 실행한다. 지정 시각 이후의 변경도 함께 되돌아간다.
- SQL로 복원할 때는 별도 빈 D1에 `npx wrangler@4 d1 execute "$RESTORE_DB" --remote --file="$SNAPSHOT"`로 불러온다. 기존 운영 DB에 덧씌우지 않는다. 세 표와 공개·관리 응답을 대조한 뒤 검증된 DB로 바인딩을 전환한다. 이전 DB는 확인을 마칠 때까지 유지한다.

## 월 비용과 공식 자료

Workers Free와 D1 무료 한도 안에서 일정 기능의 월 고정비는 0원이다. 계정 전체에서 Workers 요청은 하루 100,000회, D1은 하루 500만 행 읽기·10만 행 쓰기, 저장 공간은 DB 하나당 500MB·총 5GB가 한도다. 페이지를 여는 횟수와 읽은 행 수는 다르다. 기존 서비스를 포함한 계정 사용량과 무료 한도를 운영 전에 확인한다.

[Workers 한도](https://developers.cloudflare.com/workers/platform/limits/) · [D1 요금](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 한도](https://developers.cloudflare.com/d1/platform/limits/) · [Secret 등록](https://developers.cloudflare.com/workers/configuration/secrets/) · [Wrangler D1 명령](https://developers.cloudflare.com/workers/wrangler/commands/d1/) · [SQL 백업과 복원](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [시점 복구](https://developers.cloudflare.com/d1/reference/time-travel/)
