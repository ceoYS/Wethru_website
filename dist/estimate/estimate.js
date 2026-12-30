(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const form = byId("build-estimate");
  if (!form) return;
  const status = byId("estimate-status");
  const summary = byId("estimate-summary");
  const copy = byId("build-copy");
  const set = (id, text) => { byId(id).textContent = text; };

  // 홈에서 선택한 값을 라디오 버튼과 대조하고, 없는 값은 기본 선택으로 둔다.
  const params = new URLSearchParams(location.search);
  for (const name of ["build", "monthly"]) {
    const option = [...form.elements[name]].find(input => input.value === params.get(name));
    if (option) option.checked = true;
  }

  function won(value) {
    const man = Math.floor(value / 10000);
    const rest = value % 10000;
    if (!man) return rest.toLocaleString("ko-KR") + "원";
    return man.toLocaleString("ko-KR") + "만" + (rest ? " " + rest.toLocaleString("ko-KR") + "원" : " 원");
  }
  const withVat = value => won(Math.round(value * 1.1));
  const nameOf = input => input.closest(".pick").querySelector(".pick-name").textContent;

  function calculate() {
    const plan = form.querySelector('[name="build"]:checked');
    const run = form.querySelector('[name="monthly"]:checked');
    const price = Number(plan.dataset.price);
    const monthly = Number(run.dataset.price);
    return { plan, run, price, monthly, first: price + monthly, year: price + 12 * monthly };
  }

  function render() {
    const { plan, run, price, monthly, first, year } = calculate();
    const options = [plan.value, run.value];
    form.querySelectorAll("[data-for]").forEach(item => {
      item.hidden = !item.dataset.for.split(" ").some(key => options.includes(key));
    });
    for (const target of ["build", "pick"]) {
      set(target + "-once", won(first));
      set(target + "-monthly", "월 " + won(monthly));
    }
    set("build-name", plan.value === "basic" ? "기본형" : "전환형");
    set("build-price", won(price));
    set("management-name", nameOf(run));
    set("management-price", won(monthly));
    set("build-year", won(year));
    set("build-vat", "첫 달 " + withVat(first) + " · 이후 월 " + withVat(monthly));
    form.querySelectorAll("[data-half]").forEach(cell => { cell.textContent = won(price / 2); });
    status.textContent = "";
    summary.hidden = true;
  }

  function summaryText() {
    const { plan, run, price, monthly, first, year } = calculate();
    return [
      "[위쓰루 홈페이지 제작 예상 견적 · 부가세 별도]",
      nameOf(plan) + " · " + won(price),
      nameOf(run) + " · 월 " + won(monthly),
      "첫 달 총액 " + won(first) + " (부가세 포함 " + withVat(first) + ")",
      "둘째 달부터 월 " + won(monthly) + " (부가세 포함 " + withVat(monthly) + ")",
      "첫해 합계 " + won(year) + " (제작비 + 관리비 12개월)",
      "제작비 착수금 " + won(price / 2) + " · 최종 인도 전 잔금 " + won(price / 2),
      ...Array.from(form.querySelectorAll("[data-for]:not([hidden])"), item => item.textContent),
      byId("build-hosting").textContent + " · Cloudflare Pages 무료 요금제 기준",
      "최종 금액과 작업 범위는 상담 후 확정합니다."
    ].join("\n");
  }

  form.addEventListener("change", render);
  form.addEventListener("submit", event => event.preventDefault());
  copy.addEventListener("click", async () => {
    const text = summaryText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      summary.value = text;
      summary.hidden = false;
      summary.focus();
      summary.select();
      status.textContent = "아래 선택한 견적을 직접 복사해 주세요.";
      return;
    }
    summary.hidden = true;
    status.textContent = "견적을 복사했습니다.";
  });
  copy.hidden = false;
  render();
  window.addEventListener("pageshow", render);
})();
