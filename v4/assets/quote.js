(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const panel = byId("estimate");
  if (!panel) return;

  const size = byId("estimate-size");
  const vat = byId("estimate-vat");
  const summary = byId("estimate-summary");
  const status = byId("estimate-status");
  const note = byId("estimate-social").textContent;
  let summaryText;

  // Fictional sample rates in 만 원 per 평, [low, high]. A delivered estimator uses the
  // client's own recent jobs instead. The hero examples on the main page mirror these.
  const scopes = {
    partial: {
      rates: { basic: [28, 35], mid: [37, 46], high: [50, 62] },
      weeks: () => 1,
      included: "주방 가구·상판, 욕실 철거·방수·타일·도기",
      excluded: "도배·바닥, 샷시, 가전"
    },
    full: {
      rates: { basic: [82, 98], mid: [107, 127], high: [140, 168] },
      weeks: pyeong => pyeong <= 24 ? 3 : pyeong <= 34 ? 4 : 5,
      included: "철거·폐기물 처리, 도배·바닥, 주방, 욕실, 조명·전기",
      excluded: "샷시, 발코니 확장, 가전·가구"
    },
    fullplus: {
      rates: { basic: [108, 128], mid: [136, 160], high: [176, 210] },
      weeks: pyeong => pyeong <= 24 ? 4 : pyeong <= 34 ? 5 : 6,
      included: "올수리 전 항목, 샷시 교체, 발코니 확장·단열",
      excluded: "시스템 에어컨, 가전·가구"
    }
  };
  const grades = {
    basic: "기본 · 실속형 자재로 맞춘 구성",
    mid: "중급 · 가장 많이 고르는 구성",
    high: "고급 · 수입 타일과 원목 마루를 쓰는 구성"
  };

  function selected(key) {
    return panel.querySelector('[name="estimate-' + key + '"]:checked');
  }

  // Restore only the choices offered by this page. Amounts always come from the rate table.
  const params = new URLSearchParams(location.search);
  if ([...size.options].some(option => option.value === params.get("size"))) size.value = params.get("size");
  for (const name of ["scope", "grade"]) {
    const match = panel.querySelector('[name="estimate-' + name + '"][value="' + CSS.escape(params.get(name) || "") + '"]');
    if (match) match.checked = true;
  }
  vat.checked = params.get("vat") === "1";

  // 만 원 → "3,200만" or "1억 400만".
  function man(value) {
    const eok = Math.floor(value / 10000);
    const rest = value % 10000;
    const tail = rest ? rest.toLocaleString("ko-KR") + "만" : "";
    return eok ? eok + "억" + (tail && " " + tail) : tail;
  }

  // An estimate before the site visit is a range, rounded to the nearest 100만 원.
  function range(pyeong, rates) {
    const [low, high] = rates.map(rate => {
      const total = pyeong * rate * (vat.checked ? 1.1 : 1);
      return Math.round(total / 100) * 100;
    });
    return man(low) + " ~ " + man(high) + " 원";
  }

  function shareLink() {
    const url = new URL(location.href);
    url.search = new URLSearchParams({
      size: size.value, scope: selected("scope").value, grade: selected("grade").value, vat: vat.checked ? "1" : "0"
    });
    url.hash = "estimate";
    return url.href;
  }

  function render() {
    const scopeInput = selected("scope");
    const gradeInput = selected("grade");
    const scope = scopes[scopeInput.value];
    const pyeong = Number(size.value);
    const amount = range(pyeong, scope.rates[gradeInput.value]);
    const period = scope.weeks(pyeong) + "주 안팎";
    const tax = vat.checked ? "VAT 10% 포함" : "VAT 별도";
    const condition = [pyeong + "평", scopeInput.labels[0].textContent, gradeInput.labels[0].textContent + " 자재"].join(" · ");
    byId("estimate-example").textContent = grades[gradeInput.value];
    byId("estimate-range").textContent = amount;
    byId("estimate-period").textContent = period;
    byId("estimate-hint").replaceChildren(
      "포함　" + scope.included, document.createElement("br"), "별도　" + scope.excluded
    );
    byId("estimate-tax").textContent = tax;
    status.textContent = "";
    summary.hidden = true;
    summaryText = [
      "[WeThru 견적 범위 시뮬레이터 데모 · " + tax + "]",
      "조건 · " + condition,
      "예상 금액 · " + amount,
      "공사 기간 · " + period,
      "포함 · " + scope.included,
      "별도 · " + scope.excluded,
      note,
      "가상 단가로 만든 예시입니다. 이 견적기를 우리 업체 단가로 만들고 싶습니다."
    ].join("\n");
    summary.value = summaryText;
  }

  function copyAction(id, getText, done) {
    const button = byId(id);
    button.addEventListener("click", async () => {
      const text = getText();
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        if (getText() !== text) return;
        summary.value = text;
        summary.hidden = false;
        summary.focus();
        summary.select();
        let copied = false;
        try { copied = document.execCommand("copy"); } catch { /* Leave the text selected. */ }
        if (!copied) {
          status.textContent = "아래 선택된 내용을 직접 복사해 주세요.";
          return;
        }
        button.focus({ preventScroll: true });
      }
      if (getText() !== text) return;
      summary.hidden = true;
      status.textContent = done;
    });
  }

  copyAction("estimate-copy", () => summaryText, "요약을 복사했습니다. 카카오톡에 붙여넣어 주세요.");
  copyAction("estimate-share", shareLink, "선택한 조건의 링크를 복사했습니다.");

  size.addEventListener("change", render);
  panel.querySelectorAll("input").forEach(control => control.addEventListener("change", render));
  render();
  panel.hidden = false;

  // The mobile shortcut would cover the in-page consultation and sharing controls.
  const floatingChat = document.querySelector(".kakao-float");
  if (floatingChat && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      floatingChat.classList.toggle("quote-chat-visible", entry.isIntersecting);
    }, { rootMargin: "-60px 0px 0px" });
    observer.observe(panel.querySelector(".estimate-actions"));
  }
})();
