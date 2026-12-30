(() => {
  const menu = document.querySelector(".menu");
  const header = menu.closest("header");

  function showMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  }
  menu.hidden = false;
  menu.addEventListener("click", () => showMenu(menu.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("click", event => {
    if (menu.getAttribute("aria-expanded") === "true" && !menu.contains(event.target)) showMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      showMenu(false);
      menu.focus();
    }
  });
  header.addEventListener("focusout", event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) showMenu(false);
  });
  matchMedia("(max-width: 990px)").addEventListener("change", () => showMenu(false));

  const date = document.querySelector('#consult input[type="date"]');
  date.addEventListener("input", () => {
    date.setCustomValidity(date.valueAsDate?.getUTCDay() === 1
      ? "월요일은 휴무입니다. 다른 날짜를 선택해 주세요." : "");
  });
})();
