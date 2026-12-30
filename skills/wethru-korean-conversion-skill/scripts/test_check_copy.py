#!/usr/bin/env python3
"""Black-box acceptance tests. No network, third-party library or real customer data."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().with_name("check_copy.py")
REFERENCES = SCRIPT.parent.parent / "references"
WORDS = ["마케팅", "검색최적화", "비즈프로필", "네이버 플레이스", "정적 HTML", "영업 전화 없이",
         "주 3곳", "한 주에 3곳", "피팅 일정을 둡니다", "연락처를 맞추고", "발행", "무약정", "원본은"]


class CopyCheck(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)

    def write(self, body, name="page.html"):
        path = self.folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(body, encoding="utf-8")
        return path

    def scan(self, expected, *args):
        result = subprocess.run([sys.executable, str(SCRIPT), *args, "--json"], capture_output=True,
                                text=True, encoding="utf-8")
        self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
        if expected == 2:
            self.assertTrue(result.stderr.strip())
            return
        return json.loads(result.stdout)

    def test_all_thirteen_and_exact_lines(self):
        path = self.write("\n".join(WORDS), "copy.txt")
        findings = self.scan(1, path)["findings"]
        self.assertEqual([(h["code"], h["line"]) for h in findings],
                         [(f"W{i:02}", i) for i in range(1, 14)])
        self.assertTrue(all(h["hint"] and h["file"] == str(path) for h in findings))

    def test_scope_and_real_copy(self):
        path = self.write('''<html><head><title>발행</title></head><body>
          <p>마케팅</p><section id="diagnosis">
          <!-- 무약정 --><style>.test{content:"원본은"}</style>
          <script>const note="영업 전화 없이"</script><input id="발행">
          <p>검색 추이와 연관 검색어로 질문 10개를 만듭니다.</p>
          <p>비용 0원 · 메일이나 카톡으로 결과만 보내 드립니다.</p>
          <p>동의하지 않으셔도 무료 진단을 받을 수 있습니다.</p>
          <p hidden>발행</p></section><p>비즈프로필</p></body></html>''')
        self.assertEqual(self.scan(0, path, "--section", "#diagnosis", "--strict")["errors"], 0)
        self.assertEqual(self.scan(1, path, "--section", "diagnosis", "--include-hidden")["errors"], 1)
        self.assertEqual(self.scan(1, path)["errors"], 2)

    def test_html_front_matter_and_source_lines(self):
        path = self.write("---\ntitle: 발행\ndescription: 요금을 분석했습니다.\n---\n<p>체계적인 관리</p>")
        result = self.scan(1, path)
        self.assertEqual([(h["line"], h["code"]) for h in result["findings"]], [(5, "A02")])

    def test_inline_attributes_entities(self):
        path = self.write('''<article>
<p>알림 영업&nbsp;전<strong>화</strong><br>없이</p>
<input placeholder="발행"><img alt="정적 HTML"><a aria-label="주 3곳">보기</a>
<span data-live="네이버 플레이스" hidden></span>
<p>검색 최적화</p><p>마&#52992;팅</p></article>''')
        hits = self.scan(1, path)["findings"]
        self.assertEqual([(h["code"], h["field"]) for h in hits],
                         [("W06", "본문"), ("W11", "@placeholder"), ("W05", "@alt"),
                          ("W07", "@aria-label"), ("W04", "@data-live"), ("W02", "본문"), ("W01", "본문")])
        self.assertEqual((hits[0]["line"], hits[0]["column"]), (2, 7))

    def test_categories(self):
        path = self.write("""<p>고객 반응을 분석했습니다.</p><p>신청을 가리키는 말입니다.</p>
          <p>손님이 물어볼 만한 질문</p><p>체계적인 관리</p>
          <p>결제를 강요하지 않습니다.</p><p>가상 매출 2억</p><p>매출을 보장합니다.</p>""")
        hits = self.scan(1, path)["findings"]
        self.assertEqual([h["code"] for h in hits], ["R01", "R02", "A01", "A02", "D01", "F01", "F01"])

    def test_visibility_claims_and_booking(self):
        path = self.write("""<p>확실히 노출</p><p>노출 보장</p><p>검색 1위 보장합니다.</p>
          <p>즉시 예약</p><p>실시간 예약 접수</p><p>바로 예약할 수 있습니다.</p>
          <p>상담을 신청하시면 가능한 날짜를 확인합니다.</p>""")
        result = self.scan(1, path)
        self.assertEqual((result["errors"], result["reviews"]), (3, 3))
        self.assertEqual([h["code"] for h in result["findings"]], ["F01"]*3 + ["F02"]*3)

    def test_context_review_not_suppression(self):
        path = self.write("""<p>고동범 디자이너의 이끼 공간 작업 홈페이지입니다.
          공간별 시공 사례를 한눈에 보고 고객이 바로 상담을 신청할 수 있게 설계했습니다.</p>
          <p>비교 금액에서 도메인 비용은 제외했습니다.</p><p>검색 순위를 보장하지 않습니다.</p>
          <p>예약이 즉시 확정됩니다.</p><p>가격 미정</p>""")
        self.assertEqual(self.scan(0, path)["reviews"], 5)
        self.assertEqual(self.scan(1, path, "--strict")["errors"], 0)
        path = self.write("<p>고객이 바로 상담을 신청할 수 있게 설계했습니다. 작업을 완료했습니다. 마케팅</p>")
        result = self.scan(1, path)
        self.assertEqual((result["reviews"], result["errors"]), (1, 2))

    def test_directory_and_additive_industry_rules(self):
        self.write("원금 회수 보장", "shop/a.txt")
        self.write("실시간 예약 가능", "shop/b.md")
        self.write("발행", "shop/c.htm")
        self.write("마케팅", "shop/code.js")
        result = self.scan(1, self.folder, "--rules", REFERENCES / "franchise.json",
                           "--rules", REFERENCES / "appointment.json")
        self.assertEqual((result["files"], result["errors"]), (3, 3))

    def test_invalid_inputs_never_pass(self):
        self.scan(2, self.folder)
        path = self.write('<section id="dup">우리가 하는 일</section><p id="dup">문의</p>')
        self.scan(2, path, "--section", "dup")
        self.scan(2, path, "--section", "absent")
        self.scan(2, path, "--rules", self.write('{"rules":[]}', "bad.json"))
        self.scan(2, self.write("<script>var copy=1;</script>"))
        self.scan(2, self.folder / "missing.txt")


if __name__ == "__main__":
    unittest.main(verbosity=2)
