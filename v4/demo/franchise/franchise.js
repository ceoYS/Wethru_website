(() => {
  const header = document.querySelector(".bar");
  const menuButton = header.querySelector(".nav-toggle");
  const setMenu = open => {
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  };
  menuButton.hidden = false;
  menuButton.addEventListener("click", () => setMenu(menuButton.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("click", event => {
    if (!menuButton.contains(event.target)) setMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
      setMenu(false);
      menuButton.focus();
    }
  });
  header.addEventListener("focusout", event => {
    if (!header.contains(event.relatedTarget)) setMenu(false);
  });

  // 스크립트가 없으면 두 메뉴가 모두 보이고 비용표는 12평으로 유지됩니다.
  function choices(selector, change) {
    const group = document.querySelector(selector);
    const buttons = group.querySelectorAll("button");
    const select = button => {
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
      change(button);
    };
    for (const button of buttons) button.addEventListener("click", () => select(button));
    select(buttons[0]);
    group.hidden = false;
  }
  choices(".meals", button => {
    for (const dish of document.querySelectorAll(".dish")) {
      dish.hidden = dish.id !== button.getAttribute("aria-controls");
    }
  });

  const rows = [...document.querySelectorAll("#cost tbody td")].map(cell => ({
    cell, base: parseInt(cell.textContent.replaceAll(",", ""), 10),
  }));
  const money = amount => amount.toLocaleString("ko-KR") + "만 원";
  const feedback = document.querySelector("#consult output");
  choices(".sizes", button => {
    const area = button.value;
    let sum = 0;
    for (const { cell, base } of rows) {
      const amount = Number(cell.dataset[area] ?? base);
      cell.textContent = money(amount);
      sum += amount;
    }
    for (const label of document.querySelectorAll("[data-area]")) label.textContent = area;
    for (const total of document.querySelectorAll("[data-total]")) total.textContent = money(sum);
    feedback.hidden = true;
  });

  const tips = {
    mine: "점포 평면도와 배기구 위치를 준비하면 주방 동선과 공사 범위를 구체적으로 살펴볼 수 있어요.",
    search: "관심 상권을 두 곳 골라 점심과 저녁에 각각 방문해 보세요. 유동 인구와 주변 식당의 좌석 회전을 비교해 보세요.",
    change: "계속 쓰고 싶은 주방 설비의 크기와 상태를 기록해 두세요. 교체할 항목과 재사용할 항목을 구분하는 데 도움이 됩니다.",
  };
  document.querySelector("#consult form").addEventListener("submit", () => {
    document.querySelector("#advice").textContent = tips[document.querySelector("#premises").value];
    feedback.scrollIntoView({ block: "nearest" });
  });
})();
