(() => {
  const picker = document.querySelector(".view-pick");
  const buttons = picker.querySelectorAll("button");
  function select(active) {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button === active));
      document.getElementById(button.getAttribute("aria-controls")).hidden = button !== active;
    }
  }
  for (const button of buttons) button.addEventListener("click", () => select(button));
  select(buttons[0]);
  picker.hidden = false;
})();
