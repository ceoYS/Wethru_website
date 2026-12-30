# 한국어 문구 검사기 사용법

Python 3.10 이상에서 별도 설치 없이 실행한다. 외부로 문구를 보내지 않는다. 명령 예시는 ZIP을 풀고 `SKILL.md`가 있는 폴더로 들어간 상태를 기준으로 한다. 스킬 문서 자체에는 적발할 표현이 예시로 들어 있으므로 검사 대상에는 실제 고객용 파일을 지정한다.

```sh
python3 scripts/test_check_copy.py
python3 scripts/check_copy.py /path/to/index.html --section diagnosis --strict
python3 scripts/check_copy.py /path/to/index.html --include-hidden
python3 scripts/check_copy.py /path/to/public /path/to/draft.txt --json
python3 scripts/check_copy.py /path/to/franchise.html --rules references/franchise.json
python3 scripts/check_copy.py /path/to/appointment.html --rules references/appointment.json --strict
```

## 무엇을 검사하는가

- 파일이나 폴더를 여러 개 지정할 수 있다. 폴더에서 UTF-8 `.html`, `.htm`, `.txt`, `.md`를 재귀적으로 읽는다. 같은 경로를 중복 검사하지 않는다. 폴더 탐색 중 심볼릭 링크 파일과 `.git`, `node_modules`, `__pycache__` 디렉터리는 건너뛴다.
- HTML 한 파일만 검사할 때 `--section diagnosis` 또는 `--section '#diagnosis'`로 고유 ID를 지정할 수 있다. 대상이 없거나 ID가 중복되면 입력 오류다. 대상 범위가 비어 있어도 성공으로 표시하지 않는다.
- HTML 본문과 `alt`, `aria-label`, `aria-description`, `title`, `placeholder`, 버튼의 `value` 등을 읽는다. 위쓰루 화면에서 쓰는 `data-title`, `data-caption`, `data-line`, `data-description`, `data-live`, `data-sending`, `data-error`, `data-success`, `data-message`도 검사한다. 처음에 숨겨진 요소 자신의 상태 문구 속성도 포함한다.
- HTML 첫머리의 `---` 메타데이터, 주석, `head`, `script`, `style`, `template`은 검사하지 않는다. 기본적으로 `hidden`과 인라인 `display:none`, `visibility:hidden`은 제외한다. 접힌 상세 설명과 탭, 오류 메시지는 `--include-hidden`으로 재확인한다. `aria-hidden`만으로는 화면에서 사라지지 않으므로 본문을 검사한다.
- HTML 문자 참조, 인라인 태그, 공백 변형을 고려한다. TXT·MD는 줄별 원문 검사이므로 설명용 예시나 코드 블록도 걸릴 수 있다. HTML의 본문 행·열은 1부터 세며 속성 문구는 시작 태그의 행·열로 표시한다.
- 고객 화면에 나오지 않는 개발자 주석까지 저장소에서 금지해야 한다면 별도로 원문 검색을 병행한다. 자바스크립트가 나중에 넣는 문자열이나 외부 스타일에 의한 가시성은 브라우저로 확인한다. 메타 제목과 설명, 공유 카드, JSON-LD는 요금표와 따로 대조한다.

## 결과를 읽는 법

| 코드 | 분류 | 판단 |
|---|---|---|
| W01–W13 | 지정 금지어 | 오류. 해당 표현의 쓰임을 확인하고 고객이 할 수 있는 행동이나 정확한 조건을 쓴다. |
| R01–R03 | 보고서체·용어 정의 | 오류. 과거 작업 완료형, 용어 풀이와 완료 보고를 찾아 고친다. 구체적인 고객 사례와 비용 포함·제외 설명, 전송 실패 문장은 검토 대상으로 남긴다. |
| A01–A02 | 추상 표현 | 오류. 조사 출처와 고객의 질문, 작업량 또는 결과물을 적는다. |
| D01–D02 | 방어·면책 | 영업·강요에 관한 방어 문구는 오류다. 법적 책임과 성과 제한은 검토 대상으로 분리한다. 필수 고지는 삭제하지 않는다. |
| F01–F03 | 성과·기능·가격 | 성과 보장, 가상 매출, 검증되지 않은 우위 표현은 오류다. 예약 확정이나 미정 금액은 요금표와 기능을 대조해야 하므로 검토로 표시한다. |
| 업종 파일명-번호 | 추가 규칙 | 오류. 기본 규칙을 유지하면서 그 업종에만 필요한 표현을 더한다. |

위쓰루 기본 금지어는 번호 순으로 다음과 같다.

| 코드 | 표현 | 코드 | 표현 |
|---|---|---|---|
| W01 | 마케팅 | W08 | 한 주에 3곳 |
| W02 | 검색최적화 | W09 | 피팅 일정을 둡니다 |
| W03 | 비즈프로필 | W10 | 연락처를 맞추고 |
| W04 | 네이버 플레이스 | W11 | 발행 |
| W05 | 정적 HTML | W12 | 무약정 |
| W06 | 영업 전화 없이 | W13 | 원본은 |
| W07 | 주 3곳 | | |

검사 결과에는 파일, 행·열, 본문 또는 속성, 규칙 번호, 문맥, 교정 방법이 표시된다. `--json`으로 같은 정보를 구조화해 받을 수 있다. 결과에는 실제 원문 일부가 포함되므로 개인정보를 넣지 않는다.

| 종료 코드 | 의미 |
|---|---|
| `0` | 오류 없음. 기본 모드라면 검토 항목이 남아 있을 수 있다. |
| `1` | 오류가 있거나, `--strict`에서 검토 항목이 하나 이상 있다. |
| `2` | 명령 인자·경로·파일 형식·인코딩·섹션·업종 규칙을 확인해야 한다. |

## 업종별 조정

[가맹 본부 예시](franchise.json)와 [희망일 접수형 매장 예시](appointment.json)를 참고한다. 예를 들어 아래 내용을 UTF-8 `supply.json`에 저장한 뒤 `--rules supply.json`을 붙인다. `--rules`는 반복할 수 있다. 문자열은 정규식으로 실행하지 않는다.

```json
{
  "industry": "규격품 납품",
  "rules": [
    {"term": "전국 당일 배송 보장", "hint": "재고와 배송 가능 지역을 확인한 뒤 납기를 안내하세요."}
  ]
}
```

검사 통과만으로 사실 확인이 끝나지 않는다. 규칙은 정해진 표현과 형태를 찾는다. 이중 부정, 조사 변형, 유사어, 이미지 속 글자, 실제 가격과 서비스 지원 여부는 오탐이나 누락이 가능하다. 검토표에 판단 근거를 적고 고친 뒤 같은 명령을 다시 실행한다.
