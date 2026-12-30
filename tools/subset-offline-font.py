"""명함과 샘플 문구를 바꿀 때 선택적으로 실행합니다. npm run build 다음에 실행하세요."""
from html import unescape
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

# 파도낙지와 나머지 샘플을 독립적으로 갱신한다.
franchise = "--franchise" in sys.argv
family = "WeThruQR" if franchise else "Industry"
pages = [Path("dist/card/index.html"), *Path("dist/demo").glob("*/index.html")]
if not all(page.exists() for page in pages) or len(pages) < 2:
    raise SystemExit("먼저 명함과 업종 샘플을 빌드하세요.")
chars = set(range(32, 127))
for page in [*pages, *Path("dist/demo").rglob("*.js")]:
    if ("franchise" in page.parts) == franchise:
        chars.update(map(ord, unescape(page.read_text(encoding="utf-8"))))
chars.update(map(ord, "₩−×·℃㎡•↗→↓"))

font = TTFont("v4/assets/fonts/PretendardVariable.woff2", recalcTimestamp=False)
options = subset.Options()
# 매출 카운트업 도중 자릿수별 너비가 바뀌지 않도록 고정폭 숫자도 보존합니다.
options.layout_features.append("tnum")
options.name_IDs = ["*"]
options.name_languages = ["*"]
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=chars)
subsetter.subset(font)

# 수정한 글꼴은 OFL의 예약 이름을 쓰지 않고 원 저작권과 라이선스를 파일에 포함합니다.
license_text = Path("fonts/OFL-Pretendard.txt").read_text(encoding="utf-8")
for name in font["name"].names:
    if name.nameID in (1, 3, 4, 6, 16, 25) or name.nameID >= 256:
        name.string = name.toUnicode().replace("Pretendard", family)
    if name.nameID == 13:
        name.string = license_text

font.save(f"v4/assets/fonts/{family}.woff2")
