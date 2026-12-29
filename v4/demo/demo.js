// 데모 폼은 JS 없이도 전송되지 않도록 method="dialog"와 이름 없는 필드만 사용합니다.
const form = document.querySelector("form");
const result = form.querySelector("output");
const date = form.querySelector('input[type="date"]');
if (date) {
  const today = new Date();
  date.min = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map(part => String(part).padStart(2, "0")).join("-");
}
form.addEventListener("submit", event => {
  event.preventDefault();
  result.hidden = false;
  result.scrollIntoView({ block: "nearest" });
});
form.addEventListener("input", () => { result.hidden = true; });
form.querySelector("button").disabled = false;

for (const item of document.querySelectorAll("[data-pick]")) {
  item.addEventListener("click", () => {
    form.querySelector("#choice").value = item.dataset.pick;
    result.hidden = true;
  });
}

const languages = document.querySelector(".languages");
if (languages) {
  const koreanTitle = document.title;
  const back = document.querySelector(".back");
  const backLabel = back.ariaLabel;
  const suit = document.querySelector(".portrait img");
  const description = suit.alt;
  const translations = [...document.querySelectorAll("[data-en]")].map(node => ({
    node, ko: node.textContent, en: node.dataset.en,
  }));
  for (const button of languages.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      const lang = button.lang;
      document.documentElement.lang = lang;
      document.title = lang === "en" ? "Seomun Tailor | WeThru tailoring demo" : koreanTitle;
      back.ariaLabel = lang === "en" ? back.dataset.enLabel : backLabel;
      suit.alt = lang === "en" ? suit.dataset.enAlt : description;
      for (const entry of translations) entry.node.textContent = entry[lang];
      for (const option of languages.querySelectorAll("button")) {
        option.setAttribute("aria-pressed", String(option === button));
      }
    });
  }
  languages.hidden = false;
}
