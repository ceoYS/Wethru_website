#!/usr/bin/env python3
"""Inspect Korean customer-facing copy offline. Requires Python 3.10+."""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import unicodedata


@dataclass(frozen=True)
class Rule:
    code: str
    group: str
    pattern: re.Pattern
    hint: str
    level: str = "error"


def literal(text):
    # Catch spacing changes and words split across inline tags without interpreting user regexes.
    return re.compile(r"\s*".join(re.escape(c) for c in unicodedata.normalize("NFKC", text) if not c.isspace()), re.I)


BLOCKED = {
    "마케팅": "누가 어떤 고객에게 무엇을 보여 주는지 쓰세요.",
    "검색최적화": "등록할 페이지나 확인할 검색어를 구체적으로 쓰세요.",
    "비즈프로필": "고객이 보는 매장 소개와 연결할 페이지를 명시하세요.",
    "네이버 플레이스": "지도에서 확인할 영업시간·위치·예약 방법을 설명하세요.",
    "정적 HTML": "대신 고객이 받는 파일과 실제 유지 비용을 설명하세요.",
    "영업 전화 없이": "결과를 받을 방법을 긍정문으로 알려 주세요.",
    "주 3곳": "근거 없는 희소성 대신 확인된 전달 기한을 적으세요.",
    "한 주에 3곳": "근거 없는 희소성 대신 확인된 전달 기한을 적으세요.",
    "피팅 일정을 둡니다": "촬영일까지 예복이 완성되는지 어떻게 확인하는지 쓰세요.",
    "연락처를 맞추고": "고객이 어디서 전화하거나 상담을 신청하는지 쓰세요.",
    "발행": "글은 올리고, 세금계산서와 증권은 발급한다고 적으세요.",
    "무약정": "다음 결제일 전 해지 등 실제 조건을 안내하세요.",
    "원본은": "무엇을 누구 명의로 넘기는지 명시하세요.",
}
RULES = [
    Rule(f"W{i:02}", "금지어", literal(term), hint)
    for i, (term, hint) in enumerate(BLOCKED.items(), 1)
] + [
    Rule("R01", "보고서체", re.compile(r"(?:했습니다|하였습니다)(?=[\s.!?…。，”’)\]]|$)"),
         "작업 완료 보고를 고객의 질문과 받을 결과로 바꾸세요."),
    Rule("R02", "보고서체", re.compile(r"(?:을|를)\s*(?:가리키는|뜻하는)\s*말입니다|(?:을|를)\s*의미합니다"),
         "용어 정의 대신 고객이 지금 판단할 조건을 알려 주세요."),
    Rule("R03", "보고서체", re.compile(r"(?:구현|배포|검수|수정|적용|테스트|작업)\s*(?:을\s*)?완료(?:함|했음|하였음)?(?![가-힣])|(?:확인|조치|개선)\s*(?:하였|했)음"),
         "내부 진행 상황 대신 실제로 가능한 고객 행동을 적으세요."),
    Rule("A01", "추상어", re.compile(r"(?:손님|고객)(?:이|들이|이\s*실제로)?\s*(?:물어볼|물을|궁금해할)\s*만한"),
         "어디서 어떤 검색어나 상담 기록을 확인했는지 적으세요."),
    Rule("A02", "추상어", re.compile(r"체계적(?:인|으로)?\s*(?:관리|운영|지원)|최적의\s*(?:솔루션|전략)|차별화된\s*(?:가치|경험|서비스)|원스톱\s*솔루션"),
         "작업 범위, 횟수, 고객에게 건네는 결과물로 바꾸세요."),
    Rule("D01", "방어 문구", re.compile(r"영업\s*전화(?:를|는|도)?\s*(?:하지\s*않|안\s*합|없(?:습니다|어요))|(?:가입|구매|계약|결제)(?:을|를)?\s*강요하지\s*않|(?:절대로?|일절)\s*(?:연락|전화)하지"),
         "신청 후 받는 것과 전달 방법만 남기세요."),
    Rule("D02", "방어 문구", re.compile(r"책임(?:을)?\s*지지\s*않|(?:보장할\s*수\s*없|보장하지\s*않)(?:습니다|아요)|(?:법적|민형사상)\s*책임"),
         "필요한 제한은 관련 조건 옆에 한 번만 쓰세요. 법정 고지는 보존하세요.", "review"),
    Rule("F01", "과장 위험", re.compile(r"(?:가상|예상)\s*(?:월\s*)?매출|(?:매출|수익률|검색\s*1위|(?:상위\s*)?노출|문의\s*증가|계약\s*성사)(?:을|를|이|가)?\s*(?:100\s*%\s*)?보장(?:합니다|됩니다|해요|해\s*드립니다|[.!]|$|\s+(?!하(?:지|는)|여부))|(?:확실히|무조건|반드시|100\s*%)\s*(?:상위\s*)?노출|(?:업계|국내)\s*유일"),
         "증빙과 공개 권한을 확인하세요. 가상 매출과 성과 보장은 삭제하세요."),
    Rule("F02", "기능 확인", re.compile(r"(?:즉시|실시간|자동)\s*(?:예약\s*)?확정(?:됩니다|해요|합니다|되는|할\s*수|[.!]|$)|(?:바로|즉시|실시간)\s*예약(?:할\s*수|하기|이\s*가능|\s*가능|\s*접수|[.!]|$)"),
         "완료 화면까지 확인하세요. 회신이 필요하면 ‘상담 신청’ 또는 ‘희망 일정 접수’로 쓰세요.", "review"),
    Rule("F03", "가격 확인", re.compile(r"(?:미정|미확정|임시|가상)\s*(?:요금|가격|금액)|(?:가격|제작비|요금)\s*[:：]?\s*(?:미정|미확정|협의\s*중|[○Xx?]+만?\s*원)"),
         "승인된 가격표와 적용 기간, 부가세, 추가 비용을 확인하세요.", "review"),
]

HTML = {".html", ".htm"}
SUFFIXES = HTML | {".txt", ".md"}
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
BLOCKS = set("address article aside blockquote button dd details dialog div dl dt fieldset figcaption footer form h1 h2 h3 h4 h5 h6 header hr label legend li main nav ol option p pre section summary table td textarea th tr ul".split())
DISPLAY_ATTRS = set("alt title placeholder aria-label aria-description data-title data-caption data-line data-description data-live data-sending data-error data-success data-message".split())


class CopyParser(HTMLParser):
    """Collect contiguous visible text with one source position per normalized character."""
    def __init__(self, section, hidden):
        super().__init__(convert_charrefs=False)
        self.section, self.hidden = section, hidden
        self.stack = []
        self.parts, self.locations, self.chunks = [], [], []
        self.matches = 0

    def active(self):
        return self.stack[-1][1:] if self.stack else (False, not self.section)

    def add(self, text, origin=None, label=None, line_number=None):
        line, col = origin or ((line_number, 0) if line_number else self.getpos())
        chars, positions = ([], []) if label else (self.parts, self.locations)
        for char in text:
            for unit in unicodedata.normalize("NFKC", char):
                if unicodedata.category(unit) == "Cf":
                    continue
                if unit.isspace():
                    if not chars or chars[-1] == " ":
                        continue
                    unit = " "
                chars.append(unit)
                positions.append((line, col + 1))
            if origin is None:
                if char == "\n":
                    line, col = line + 1, 0
                else:
                    col += 1
        if label and chars:
            self.chunks.append(("".join(chars).rstrip(), positions, label))

    def flush(self):
        if self.parts:
            self.chunks.append(("".join(self.parts).rstrip(), self.locations, "본문"))
            self.parts, self.locations = [], []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        skip, scope = self.active()
        skip = skip or tag in {"script", "style", "template", "head"}
        found = not skip and self.section and values.get("id") == self.section
        if found:
            self.matches += 1
            scope = True
        if not skip and scope:
            # These attributes supply interactive copy even on an initially hidden element.
            for key, value in attrs:
                if value and key in DISPLAY_ATTRS and key.startswith("data-"):
                    self.add(value, self.getpos(), "@" + key)
        if not self.hidden and ("hidden" in values or re.search(
                r"(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b",
                values.get("style") or "", re.I)):
            skip = True
        if not skip and scope:
            if found or tag in BLOCKS:
                self.flush()
            elif tag == "br":
                self.add(" ")
            for key, value in attrs:
                button = key == "value" and tag == "input" and values.get("type") in {"button", "reset", "submit"}
                if value and (button or key in DISPLAY_ATTRS and not key.startswith("data-")):
                    self.add(value, self.getpos(), "@" + key)
        if tag not in VOID:
            self.stack.append((tag, skip, scope))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                skip, scope = self.active()
                del self.stack[i:]
                if not skip and scope and (tag in BLOCKS or not self.active()[1]):
                    self.flush()
                break

    def handle_data(self, text):
        if self.active() == (False, True):
            self.add(text)

    def handle_entityref(self, name):
        self.handle_data(unescape("&" + name + ";"))

    def handle_charref(self, name):
        self.handle_data(unescape("&#" + name + ";"))


def read_chunks(path, section, hidden):
    text = path.read_text(encoding="utf-8-sig")
    parser = CopyParser(section, hidden)
    if path.suffix.lower() in HTML:
        # Front matter is build metadata. Retain its newlines for source coordinates.
        text = re.sub(r"\A---[ \t]*\n.*?\n---[ \t]*(?:\n|$)", lambda m: "\n" * m.group().count("\n"), text, count=1, flags=re.S)
        parser.feed(text)
        parser.close()
        if section and parser.matches != 1:
            raise ValueError(f"{path}에서 #{section}을 {parser.matches}개 찾았습니다. HTML에 고유한 id가 필요합니다.")
    else:
        for n, line in enumerate(text.splitlines(), 1):
            parser.add(line, line_number=n)
            parser.flush()
    parser.flush()
    if not parser.chunks:
        raise ValueError(f"{path}에 검사할 문구가 없습니다.")
    return parser.chunks


def inspect(path, rules, section, hidden):
    for text, positions, field in read_chunks(path, section, hidden):
        for rule in rules:
            for match in rule.pattern.finditer(text):
                line, col = positions[match.start()]
                level, hint = rule.level, rule.hint
                if rule.code == "R01":
                    # Keep concrete case descriptions and transaction messages visible for review.
                    sentence = re.split(r"[.?!]\s*", text[:match.end()])[-1]
                    if re.search(r"(?:고객|손님|방문자).{0,35}(?:신청|문의|연락|예약)할 수 있게 (?:설계|제작)했습니다$", sentence):
                        level = "review"
                        hint = "실제 사례에서 확인된 기능이면 승인 문장을 보존하세요. 신청과 예약 확정을 구분하세요."
                    elif re.search(r"(부가세|도메인|광고비|추가 비용|관리비).{0,70}(?:포함|제외)했습니다$", sentence):
                        level, hint = "review", "비용 비교의 포함·제외 조건을 남기고 요금표와 대조하세요."
                    elif re.fullmatch(r"(?:전송|처리|접수|저장|확인)하지 못했습니다", sentence):
                        level, hint = "review", "전송 결과를 알려 주는 오류 문구라면 실제 상태와 일치하는지 확인하세요."
                point = match.start()
                yield {"file": str(path), "line": line, "column": col, "field": field,
                       "code": rule.code, "group": rule.group, "level": level,
                       "match": match.group(), "context": text[max(point-22,0):match.end()+22], "hint": hint}


def custom_rules(path):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict) or set(data) != {"industry", "rules"} or not isinstance(data["industry"], str) or not data["industry"].strip():
        raise ValueError(f"{path}에 industry와 rules를 지정하세요.")
    if not isinstance(data["rules"], list) or not data["rules"]:
        raise ValueError(f"{path}의 rules는 비어 있지 않은 배열이어야 합니다.")
    for n, item in enumerate(data["rules"], 1):
        if (not isinstance(item, dict) or set(item) != {"term", "hint"}
                or not all(isinstance(value, str) and value.strip() for value in item.values())):
            raise ValueError(f"{path}의 규칙 {n}에 term과 hint를 적으세요.")
        yield Rule(f"{path.stem}-{n:02}", data["industry"], literal(item["term"]), item["hint"])


def paths(inputs):
    files = {}
    for path in inputs:
        if path.is_dir():
            group = sorted(p for p in path.rglob("*") if p.is_file() and not p.is_symlink()
                           and p.suffix.lower() in SUFFIXES and not set(p.relative_to(path).parts) & {".git", "node_modules", "__pycache__"})
        elif path.is_file() and path.suffix.lower() in SUFFIXES:
            group = [path]
        else:
            group = []
        if not group:
            raise ValueError(f"검사할 HTML·TXT·MD 파일이 없습니다. {path}")
        for file in group:
            files.setdefault(file.resolve(), file)
    return list(files.values())


def main():
    cli = argparse.ArgumentParser(description="한국어 고객 문구를 검사합니다. 원본 파일을 바꾸지 않습니다.")
    cli.add_argument("paths", type=Path, nargs="+", help="UTF-8 HTML, TXT, MD 파일 또는 폴더")
    cli.add_argument("--section", help="HTML 한 파일의 고유 id. 예: diagnosis")
    cli.add_argument("--rules", type=Path, action="append", default=[], help="업종별 JSON 규칙을 추가합니다. 반복 가능")
    cli.add_argument("--strict", action="store_true", help="검토 사항이 있어도 실패로 처리합니다.")
    cli.add_argument("--include-hidden", action="store_true", help="hidden 및 인라인 숨김 문구까지 검사합니다.")
    cli.add_argument("--json", action="store_true", help="결과를 JSON으로 출력합니다.")
    args = cli.parse_args()
    try:
        targets = paths(args.paths)
        section = args.section.removeprefix("#") if args.section is not None else None
        if args.section is not None and (not section or len(targets) != 1 or targets[0].suffix.lower() not in HTML):
            raise ValueError("--section에는 HTML 한 파일과 비어 있지 않은 id가 필요합니다.")
        rules = RULES + [rule for path in args.rules for rule in custom_rules(path)]
        hits = [hit for path in targets for hit in inspect(path, rules, section, args.include_hidden)]
    except (OSError, ValueError) as error:
        cli.error(str(error))
    errors = sum(hit["level"] == "error" for hit in hits)
    reviews = len(hits) - errors
    if args.json:
        print(json.dumps({"files": len(targets), "errors": errors, "reviews": reviews, "findings": hits}, ensure_ascii=False, indent=2))
    else:
        for hit in hits:
            level = "오류" if hit["level"] == "error" else "검토"
            print(f"{hit['file']}:{hit['line']}:{hit['column']} {hit['field']} [{level} {hit['code']} {hit['group']}] {hit['context']}\n  → {hit['hint']}")
        print(f"파일 {len(targets)}개 · 오류 {errors}건 · 검토 {reviews}건")
    return int(errors > 0 or args.strict and reviews > 0)


if __name__ == "__main__":
    sys.exit(main())
