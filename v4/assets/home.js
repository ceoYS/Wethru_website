(() => {
  "use strict";
  const group = document.querySelector(".story-switch");
  const choices = [...group.querySelectorAll("button")];
  function select(button) {
    for (const item of choices) {
      item.setAttribute("aria-selected", String(item === button));
      item.tabIndex = item === button ? 0 : -1;
      document.getElementById(item.getAttribute("aria-controls")).hidden = item !== button;
    }
  }
  for (const choice of choices) choice.addEventListener("click", () => select(choice));
  select(choices[0]);
  group.hidden = false;

  // 키보드로 두 업종 목록을 따로 둘러볼 수 있게 한다.
  for (const list of [group, document.querySelector(".industry-tabs")]) {
    const buttons = [...list.querySelectorAll("button")];
    list.addEventListener("keydown", event => {
      const index = buttons.indexOf(event.target);
      const key = event.key;
      if (index < 0 || !["ArrowRight", "ArrowLeft", "Home", "End"].includes(key)) return;
      event.preventDefault();
      const next = key === "Home" ? 0 : key === "End" ? buttons.length - 1
        : (index + (key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus();
      buttons[next].click();
    });
  }

  // 선택값은 기본 GET 폼으로 상세 견적에 전달한다.
  const plans = document.getElementById("home-plans");
  const readPrice = name => Number(plans.querySelector('[name="' + name + '"]:checked').dataset.price);
  const won = value => value ? (value / 10000).toLocaleString("ko-KR") + "만 원" : "0원";
  // 맞춤형은 금액이 없어 합계 대신 안내 문구를 보여 주고, 버튼은 무료 진단으로 보낸다.
  const isCustom = () => plans.elements.build.value === "custom";
  function total() {
    const monthly = readPrice("monthly");
    document.getElementById("plan-first").textContent = isCustom() ? "상담 후 견적" : won(readPrice("build") + monthly);
    document.getElementById("plan-next").textContent = won(monthly);
    plans.querySelector("dl").hidden = false;
  }
  plans.addEventListener("change", total);
  plans.addEventListener("submit", event => {
    if (!isCustom()) return;
    event.preventDefault();
    location.assign("#diagnosis");
  });
  window.addEventListener("pageshow", total);
  total();
})();
