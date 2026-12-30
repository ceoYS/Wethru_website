/* 홈페이지 유지비 계산기. 모든 금액은 원 단위로 계산하고 차이를 요약할 때만 반올림합니다. */
(function () {
  "use strict";

  const form = document.getElementById("cost-form");
  const { setup, monthly, hosting, domain, years, fee } = form.elements;
  const amounts = [setup, monthly, hosting, domain];
  const drafts = new Map();
  let plan;
  const field = name => document.getElementById("cost-" + name);
  const number = value => value.toLocaleString("ko-KR");
  const won = value => number(value) + "원";

  function readAmount(input) {
    const text = input.value.trim();
    // 빈칸은 입력하는 동안 0원으로 계산합니다. 음수나 소수점을 지워 금액이 달라지지 않게 합니다.
    const valid = /^(?:\d{0,9}|\d{1,3}(?:,\d{3}){1,2})$/.test(text);
    input.setAttribute("aria-invalid", String(!valid));
    return valid ? Number(text.replaceAll(",", "")) : NaN;
  }

  function render() {
    const [once, perMonth, perYear, shared] = amounts.map(readAmount);
    const basic = Number(fee.value);
    const period = Number(years.value);
    const months = period * 12;
    const name = plan.labels[0].textContent;
    const other = once + perMonth * months + (perYear + shared) * period;
    const wethru = basic + shared * period;
    const gap = Math.abs(other - wethru);
    const valid = Number.isFinite(gap);

    field("error").textContent = valid ? "" : "금액은 0부터 999,999,999까지 원 단위 정수로 입력해 주세요.";
    field("hint").textContent = plan.dataset.hint;
    field("plan").textContent = name;
    field("months").textContent = "× " + months + "개월";
    field("years").textContent = "× " + period + "년";
    field("total-label").textContent = period + "년 합계";
    const cells = {
      setup: once, basic, monthly: perMonth * months,
      annual: (perYear + shared) * period, domain: shared * period,
      total: other, "basic-total": wethru
    };
    for (const [key, value] of Object.entries(cells)) {
      field(key).textContent = Number.isFinite(value) ? won(value) : "—";
    }
    const max = Math.max(other, wethru);
    form.querySelector("table").classList.toggle("long-prices", max >= 10000000);
    form.querySelectorAll(".cost-track i").forEach((bar, i) => {
      bar.style.width = valid ? [other, wethru][i] / max * 100 + "%" : "0%";
    });

    const summary = field("gap");
    field("direction").textContent = "";
    if (!valid) {
      summary.textContent = "입력 금액을 확인해 주세요.";
    } else if (gap === 0) {
      summary.textContent = period + "년 총비용이 같습니다.";
    } else {
      const amount = document.createElement("strong");
      amount.textContent = gap < 10000 ? won(gap) : number(Math.round(gap / 1000) / 10) + "만 원";
      summary.replaceChildren(period + "년 기준 " + (gap < 10000 ? "" : "약 "), amount, " 차이");
      field("direction").textContent = (other > wethru ? "위쓰루 기본형" : name) + "이 더 저렴합니다.";
    }
    field("preview").textContent = summary.textContent;
  }

  // 견적을 번갈아 봐도 입력한 금액은 유지합니다. 기간과 도메인 비용은 두 견적에 공통입니다.
  function loadPlan() {
    plan = form.querySelector('input[name="plan"]:checked');
    [setup.value, monthly.value, hosting.value] = drafts.get(plan) ?? ["0", number(Number(plan.dataset.monthly)), "0"];
    render();
  }

  form.addEventListener("input", event => {
    if (event.target.name === "plan") {
      drafts.set(plan, [setup.value, monthly.value, hosting.value]);
      loadPlan();
    } else render();
  });
  for (const input of amounts) {
    input.addEventListener("focus", () => {
      const value = readAmount(input);
      if (Number.isFinite(value)) input.value = String(value);
      input.select();
    });
    input.addEventListener("blur", () => {
      const value = readAmount(input);
      if (Number.isFinite(value)) input.value = number(value);
    });
  }
  form.addEventListener("submit", event => event.preventDefault());
  field("reset").addEventListener("click", () => {
    form.reset();
    drafts.clear();
    loadPlan();
  });
  loadPlan();
  form.hidden = false;
  window.addEventListener("pageshow", () => {
    plan = form.querySelector('input[name="plan"]:checked');
    render();
  });
})();
