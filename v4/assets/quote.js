(function () {
  "use strict";

  const panel = document.getElementById("estimate");
  if (!panel) return;
  const get = selector => panel.querySelector(selector);
  const industry = get("#estimate-industry");
  const vat = get("#estimate-vat");
  const copy = get("#estimate-copy");
  const status = get("#estimate-status");
  const manual = get("#estimate-summary");
  const formatter = new Intl.NumberFormat("ko-KR");
  const suggestions = {
    existing: {
      none: "무료 진단으로 문의가 끊기는 곳부터 확인하세요.",
      search: "기존 사이트에 손님이 자주 묻는 질문부터 올려 보세요.",
      integrated: "기존 사이트의 글과 지도·리뷰를 함께 관리하세요."
    },
    basic: {
      none: "온라인 예약을 처음 받는다면 웹 기본으로 시작하세요.",
      search: "예약 폼을 열고 매달 비용과 일정에 관한 글을 쌓으세요.",
      integrated: "예약 폼을 만든 뒤 매달 글과 릴스 운영을 맡기세요."
    },
    allinone: {
      none: "오픈과 동시에 홈페이지, 글, 릴스가 필요할 때 알맞아요.",
      search: "오픈 후에도 매달 글을 발행하고 검색 결과를 점검하세요.",
      integrated: "오픈 후에도 글과 릴스, 지도·리뷰 관리를 이어가세요."
    }
  };

  function amount(input) {
    const { min, max } = input.dataset;
    const won = price => formatter.format(vat.checked ? price * 11 / 10 : price);
    return won(min) + (max ? " ~ " + won(max) : "") + "원";
  }

  function render() {
    const build = get('[name="estimate-build"]:checked');
    const monthly = get('[name="estimate-monthly"]:checked');
    const option = industry.selectedOptions[0];
    const once = amount(build);
    const recurring = amount(monthly);
    const isFree = build.value === "existing" && monthly.value === "none";
    panel.classList.toggle("is-diagnosis", isFree);
    get("#estimate-example").textContent = "구성 예　" + option.dataset.example;
    get("#estimate-once").textContent = once;
    get("#estimate-recurring").textContent = recurring;
    get("#estimate-hint").textContent = suggestions[build.value][monthly.value];
    status.textContent = "";
    manual.hidden = true;
    manual.value = [
      "[WeThru 예상 견적 · " + (vat.checked ? "VAT 10% 포함" : "VAT 별도") + "]",
      "업종 · " + option.textContent,
      "화면 구성 예 · " + option.dataset.example,
      "1회 구축 · " + build.labels[0].textContent + " · " + once,
      "월 운영 · " + monthly.labels[0].textContent + " · " + recurring,
      isFree ? "무료 진단 1장" : "상담 후 작업 범위와 최종 금액을 확정합니다.",
      "광고비, 도메인, 유료 API와 서버 비용은 별도입니다."
    ].join("\n");
  }

  copy.addEventListener("click", async function () {
    const text = manual.value;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (manual.value !== text) return;
      manual.hidden = false;
      manual.focus({ preventScroll: true });
      manual.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* Keep the summary selected. */ }
      if (!copied) {
        status.textContent = "아래 선택된 견적을 직접 복사해 주세요.";
        return;
      }
      copy.focus({ preventScroll: true });
    }
    if (manual.value !== text) return;
    manual.hidden = true;
    status.textContent = "요약을 복사했습니다. 카카오톡에 붙여넣어 주세요.";
  });

  // Also listen to non-bubbling changes from the hero industry selector.
  panel.querySelectorAll("select, input").forEach(control => control.addEventListener("change", render));
  render();
  panel.hidden = false;
})();
