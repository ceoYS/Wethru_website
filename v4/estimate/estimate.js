/* 위쓰루 제작 예상 견적. 금액은 index.html의 data-price에만 적고, 여기서는 더하기만 한다. */
(function () {
  "use strict";

  const form = document.getElementById("build-estimate");
  if (!form) return;

  const byId = id => document.getElementById(id);
  const { build, setup, monthly } = form.elements;
  const note = byId("setup-note");
  const noteText = note.textContent;
  const status = byId("estimate-status");
  const summary = byId("estimate-summary");
  const copy = byId("build-copy");
  // 월간 운영을 고르면 기초 공사가 함께 켜진다. 되돌릴 때 쓰려고 직접 고른 값을 따로 기억한다.
  let ownSetup = setup.checked && monthly.value === "none";

  // 395000 → "39만 5,000원"
  function won(value) {
    const man = Math.floor(value / 10000);
    const rest = value % 10000;
    if (!man) return rest.toLocaleString("ko-KR") + "원";
    return man.toLocaleString("ko-KR") + "만" + (rest ? " " + rest.toLocaleString("ko-KR") + "원" : " 원");
  }
  const withVat = value => won(Math.round(value * 1.1));
  const chosen = name => form.querySelector('[name="' + name + '"]:checked');
  const nameOf = input => input.closest(".pick").querySelector(".pick-name").textContent;

  function calculate() {
    const plan = chosen("build");
    const run = chosen("monthly");
    const price = Number(plan.dataset.price);
    // 기초 공사에 당근 연결 세팅이 들어 있으므로 두 번 받지 않는다.
    const option = setup.checked ? 0 : Number(plan.dataset.option || 0);
    const setupPrice = setup.checked ? Number(setup.dataset.price) : 0;
    return {
      plan, run, price, option,
      make: price + option,
      once: price + option + setupPrice,
      perMonth: Number(run.dataset.price),
      setupPrice
    };
  }

  // 세팅비를 따로 보여 주므로 이름은 "기본형"만 쓴다.
  const optionText = c => c.option ? won(c.option) : "기초 공사에 포함";
  const planName = plan => plan.dataset.option ? "기본형" : nameOf(plan);

  function render() {
    const running = monthly.value !== "none";
    setup.disabled = running;
    setup.checked = running || ownSetup;

    const c = calculate();
    const saved = setup.checked && c.plan.dataset.option;
    note.textContent = (running ? "월간 운영의 첫 달 작업이라 함께 계산합니다. " : "") +
      (saved ? noteText.replace("당근 연결 세팅도 포함입니다.", "당근 연결 세팅이 들어 있어 " + won(Number(saved)) + "은 따로 더하지 않습니다.") : noteText);
    const on = new Set([c.plan.value, c.run.value, setup.checked && "setup"]);
    form.querySelectorAll("[data-for]").forEach(item => {
      item.hidden = !item.dataset.for.split(" ").some(key => on.has(key));
    });
    byId("build-once").textContent = won(c.once);
    byId("pick-once").textContent = won(c.once);
    byId("pick-monthly").textContent = won(c.perMonth);
    byId("build-monthly-label").textContent = running ? "둘째 달부터 매달" : "매달 내는 돈";
    byId("build-monthly").textContent = (running ? "월 " : "") + won(c.perMonth);
    byId("build-name").textContent = planName(c.plan);
    byId("build-price").textContent = won(c.price);
    byId("build-option").textContent = optionText(c);
    byId("build-setup").textContent = won(c.setupPrice);
    form.querySelectorAll("[data-half]").forEach(cell => { cell.textContent = won(c.make / 2); });
    byId("build-vat").textContent = withVat(c.once) + (running ? " · 월 " + withVat(c.perMonth) : "");
    status.textContent = "";
    summary.hidden = true;
  }

  function summaryText() {
    const c = calculate();
    const lines = ["[WeThru 홈페이지 제작 예상 견적 · 부가세 별도]", planName(c.plan) + " · " + won(c.price) + (c.plan.dataset.limit ? " (" + c.plan.dataset.limit + ")" : "")];
    if (c.plan.dataset.option) lines.push("당근 비즈프로필 연결 세팅 · " + optionText(c));
    if (c.setupPrice) lines.push("기초 공사 · " + won(c.setupPrice) + " (착수 시 전액 선불)");
    if (c.perMonth) lines.push(nameOf(c.run) + " · 둘째 달부터 월 " + won(c.perMonth));
    lines.push(
      "처음 한 번 내는 돈 · " + won(c.once) + " (부가세 포함 " + withVat(c.once) + ")",
      "제작비 결제" + (c.setupPrice ? "(기초 공사 제외)" : "") + " · 착수금 " + won(c.make / 2) + ", 인도 전 잔금 " + won(c.make / 2),
      byId("build-hosting").textContent,
      "공개한 요금표로 계산한 예상 금액입니다. 최종 금액과 작업 범위는 상담 후 확정합니다."
    );
    return lines.join("\n");
  }

  setup.addEventListener("change", () => { ownSetup = setup.checked; });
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
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* 선택된 상태로 남겨 직접 복사하게 한다. */ }
      if (!copied) {
        status.textContent = "아래 선택된 내용을 직접 복사해 주세요.";
        return;
      }
      copy.focus({ preventScroll: true });
    }
    summary.hidden = true;
    status.textContent = "요약을 복사했습니다. 카카오톡에 붙여 넣어 주세요.";
  });

  copy.hidden = false;
  render();
  // 뒤로 가기로 돌아오면 브라우저가 고른 항목만 되살리므로 금액을 다시 계산한다.
  window.addEventListener("pageshow", event => {
    if (event.persisted) return;
    ownSetup = setup.checked && monthly.value === "none";
    render();
  });
})();
