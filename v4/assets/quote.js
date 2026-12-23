(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const panel = byId("estimate");
  if (!panel) return;

  const industry = byId("estimate-industry");
  const group = byId("strip-industry");
  const plan = byId("strip-plan");
  const vat = byId("estimate-vat");
  const summary = byId("estimate-summary");
  let summaryText;
  const social = byId("estimate-social");
  const formatter = new Intl.NumberFormat("ko-KR");
  const suggestions = {
    existing: {
      none: "새로 만들기 전에 무료 진단으로 문의가 끊기는 곳을 확인하세요.",
      search: "기존 사이트에 손님이 자주 묻는 질문부터 올려 보세요.",
      integrated: "기존 사이트의 글과 지도·리뷰를 함께 관리하세요."
    },
    basic: {
      none: "온라인 예약을 처음 받는다면 웹 기본으로 시작하세요.",
      search: "예약 폼을 열고 매달 비용과 일정에 관한 글을 쌓으세요.",
      integrated: "예약 폼을 만든 뒤 글과 지도·리뷰 관리를 맡기세요."
    },
    allinone: {
      none: "홈페이지와 예약 폼을 열고 검색용 글까지 준비하세요.",
      search: "오픈 후에도 매달 글을 발행하고 검색 결과를 점검하세요.",
      integrated: "오픈 후에도 글과 지도·리뷰 관리를 이어가세요."
    }
  };

  // Restore only the choices offered by this page. Prices always come from the price list.
  const params = new URLSearchParams(location.search);
  for (const select of [industry, plan]) {
    const wanted = params.get(select === industry ? "industry" : "plan");
    if ([...select.options].some(option => option.value === wanted)) select.value = wanted;
  }
  group.replaceChildren(...Array.from(industry.options, option => option.cloneNode(true)));
  group.value = industry.value;
  for (const name of ["build", "monthly"]) {
    const wanted = params.get(name);
    const choices = panel.querySelectorAll('[name="estimate-' + name + '"]');
    const match = [...choices].find(input => input.value === wanted);
    if (match) match.checked = true;
  }
  vat.checked = params.get("vat") === "1";

  function amount(input) {
    const { min, max } = input.dataset;
    const won = price => formatter.format(vat.checked ? price * 11 / 10 : price);
    return won(min) + (max ? " ~ " + won(max) : "") + "원";
  }

  function selected(key) {
    return panel.querySelector('[name="estimate-' + key + '"]:checked');
  }

  function shareLink(website) {
    const url = new URL(location.href);
    const choices = website ? { plan: plan.value } : {
      build: selected("build").value, monthly: selected("monthly").value, vat: vat.checked ? "1" : "0"
    };
    url.search = new URLSearchParams({ industry: industry.value, ...choices });
    url.hash = website ? "website" : "estimate";
    return url.href;
  }

  function renderPackage() {
    const build = selected("build");
    const monthly = selected("monthly");
    const option = industry.selectedOptions[0];
    const once = amount(build);
    const recurring = amount(monthly);
    const isFree = build.value === "existing" && monthly.value === "none";
    const tax = vat.checked ? "VAT 10% 포함" : "VAT 별도";
    panel.classList.toggle("is-diagnosis", isFree);
    byId("estimate-example").textContent = "구성 예　" + option.dataset.example;
    byId("estimate-once").textContent = once;
    byId("estimate-recurring").textContent = recurring;
    byId("estimate-hint").textContent = suggestions[build.value][monthly.value];
    byId("estimate-tax").textContent = tax;
    social.hidden = build.value !== "allinone" && monthly.value !== "integrated";
    byId("estimate-status").textContent = "";
    summary.hidden = true;
    summaryText = [
      "[WeThru 예상 견적 · " + tax + "]",
      "업종 · " + option.textContent,
      "화면 구성 예 · " + option.dataset.example,
      "1회 구축 · " + build.labels[0].textContent + " · " + once,
      "월 운영 · " + monthly.labels[0].textContent + " · " + recurring,
      ...(social.hidden ? [] : [social.textContent]),
      isFree ? "무료 진단 1장" : "상담 후 작업 범위와 최종 금액을 확정합니다.",
      "광고비, 도메인, 유료 API와 서버 비용은 별도입니다."
    ].join("\n");
    summary.value = summaryText;
  }

  // Website-only prices are separate from packages and always exclude VAT.
  function renderWebsite() {
    const option = plan.selectedOptions[0];
    byId("strip-cost").value = formatter.format(option.dataset.cost) + "원";
    byId("strip-note").textContent = option.dataset.note;
    byId("strip-status").textContent = "";
    byId("strip-summary").hidden = true;
  }

  function copyAction(id, getText, done, website = false) {
    const button = byId(id);
    const status = byId(website ? "strip-status" : "estimate-status");
    const manual = byId(website ? "strip-summary" : "estimate-summary");
    button.addEventListener("click", async () => {
      const text = getText();
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        if (getText() !== text) return;
        manual.value = text;
        manual.hidden = false;
        manual.focus();
        manual.select();
        let copied = false;
        try { copied = document.execCommand("copy"); } catch { /* Leave the text selected. */ }
        if (!copied) {
          status.textContent = "아래 선택된 내용을 직접 복사해 주세요.";
          return;
        }
        button.focus({ preventScroll: true });
      }
      if (getText() !== text) return;
      manual.hidden = true;
      status.textContent = done;
    });
  }

  copyAction("estimate-copy", () => summaryText, "요약을 복사했습니다. 카카오톡에 붙여넣어 주세요.");
  copyAction("estimate-share", () => shareLink(false), "선택한 패키지의 견적 링크를 복사했습니다.");
  copyAction("strip-share", () => shareLink(true), "홈페이지 기본가 링크를 복사했습니다.", true);

  for (const select of [industry, group]) {
    select.addEventListener("change", () => {
      group.value = industry.value = select.value;
      renderPackage();
      renderWebsite();
    });
  }
  panel.querySelectorAll("input").forEach(control => control.addEventListener("change", renderPackage));
  plan.addEventListener("change", renderWebsite);
  renderPackage();
  renderWebsite();
  document.querySelector(".quote-strip").hidden = false;
  byId("strip-share").hidden = false;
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
