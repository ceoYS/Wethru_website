(() => {
  "use strict";

  const picker = document.querySelector("[data-schedule]");
  if (!picker) return;
  const api = picker.dataset.schedule;
  const form = picker.closest("#diag-form");
  const disclosure = picker.closest("details");
  const input = form?.elements.preferredSlot;
  const summary = document.querySelector("[data-selection]");
  const clear = document.querySelector(".slot-clear");
  const proceed = document.querySelector("#continue-diagnosis");
  const warning = document.querySelector("#slot-warning");
  const transferKey = "wethru:preferredSlot";
  const week = Array.from("일월화수목금토");
  const pad = value => String(value).padStart(2, "0");
  // 한국은 연중 UTC+9. 방문자의 기기 시간대와 무관하게 날짜 경계를 계산한다.
  const now = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 16);
  const monthOf = slot => slot.slice(0, 7);
  const nextMonth = (key, step) => {
    const [year, month] = key.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 7);
  };
  const dayName = date => Number(date.slice(5, 7)) + "월 " + Number(date.slice(8, 10)) + "일 (" +
    week[new Date(date.slice(0, 10) + "T00:00:00Z").getUTCDay()] + ")";
  const timeLabel = slot => (slot.slice(0, 4) === now().slice(0, 4) ? "" : slot.slice(0, 4) + "년 ") +
    dayName(slot) + " " + slot.slice(11);
  const validSlot = slot => typeof slot === "string" && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot) &&
    !isNaN(Date.parse(slot + "Z")) && new Date(slot + "Z").toISOString().startsWith(slot);

  picker.innerHTML = `
    <div class="slot-month">
      <button type="button" aria-label="이전 달" data-step="-1"></button>
      <strong aria-live="polite"></strong>
      <button type="button" aria-label="다음 달" data-step="1"></button>
    </div>
    <div class="slot-week" aria-hidden="true">${week.map(day => "<span>" + day + "</span>").join("")}</div>
    <div class="slot-days" role="group" aria-label="상담 날짜"></div>
    <div class="slot-key"><span>가능</span><span>마감</span><span>한국 시간</span></div>
    <div class="slot-message" role="status"></div>
    <button type="button" class="slot-retry" hidden>다시 불러오기</button>
    <div class="slot-times" role="group" aria-label="상담 시간"></div>`;
  const days = picker.querySelector(".slot-days");
  const times = picker.querySelector(".slot-times");
  const status = picker.querySelector(".slot-message");
  const retry = picker.querySelector(".slot-retry");
  const [prev, next] = picker.querySelectorAll("[data-step]");
  let month = monthOf(now()), selected = "", date = "", slots = [], request;
  function button(text, label, active) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    el.setAttribute("aria-label", label);
    el.setAttribute("aria-pressed", String(active));
    return el;
  }

  function select(slot, notify = true) {
    selected = slot;
    if (input) input.value = slot;
    if (proceed) document.querySelector("#slot-transfer-error").hidden = true;
    summary.textContent = slot ? timeLabel(slot) : form ? "" : "선택 전";
    clear.hidden = !slot;
    if (proceed) proceed.disabled = !slot;
    if (notify && input) {
      warning.hidden = true;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function renderTimes() {
    times.replaceChildren();
    if (!date) return;
    status.textContent = dayName(date) + " 상담 시간";
    for (const slot of slots.filter(s => s.date === date)) {
      const key = date + "T" + slot.time;
      const open = slot.status === "available" && key > now();
      const label = slot.time + (open ? " 가능" : " 마감");
      const el = button(label, dayName(date) + " " + label, key === selected);
      el.disabled = !open;
      el.addEventListener("click", () => {
        if (form?.getAttribute("aria-busy") === "true") return;
        if (key <= now()) return rejectSlot(409);
        select(key === selected ? "" : key);
        for (const item of times.children) item.setAttribute("aria-pressed", String(item === el && selected === key));
        if (disclosure && selected) {
          disclosure.open = false;
          disclosure.querySelector("summary").focus();
        }
      });
      times.append(el);
    }
  }

  function renderDays() {
    const today = now();
    const [year, number] = month.split("-").map(Number);
    const count = new Date(Date.UTC(year, number, 0)).getUTCDate();
    const offset = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
    const opened = new Set(slots.filter(s => s.status === "available" && s.date + "T" + s.time > today).map(s => s.date));
    const published = new Set(slots.map(s => s.date));
    date = opened.has(date) ? date : [...opened].sort()[0] || "";
    days.replaceChildren();
    for (let i = 0; i < offset; i++) days.append(document.createElement("span"));
    for (let i = 1; i <= count; i++) {
      const key = month + "-" + pad(i);
      const past = key < today.slice(0, 10);
      const state = past ? "지난 날짜" : opened.has(key) ? "가능" : published.has(key) ? "마감" : "일정 없음";
      const el = button(String(i), dayName(key) + " " + state, key === date);
      el.disabled = !opened.has(key);
      if (key === today.slice(0, 10)) el.setAttribute("aria-current", "date");
      if (state === "마감") el.className = "slot-closed";
      el.addEventListener("click", () => {
        if (form?.getAttribute("aria-busy") === "true") return;
        if (date !== key) select("");
        date = key;
        for (const item of days.querySelectorAll("button")) item.setAttribute("aria-pressed", String(item === el));
        renderTimes();
      });
      days.append(el);
    }
    renderTimes();
  }

  async function load() {
    request?.abort();
    const start = monthOf(now()), end = nextMonth(start, 11);
    if (month < start || month > end) month = start;
    prev.disabled = month === start;
    next.disabled = month === end;
    picker.querySelector(".slot-month strong").textContent = month.slice(0, 4) + "년 " + Number(month.slice(5)) + "월";
    slots = [];
    retry.hidden = true;
    renderDays();
    if (!api) {
      status.textContent = form
        ? "일정 확인은 운영 연결 후 표시됩니다 (날짜 없이 바로 신청 가능)"
        : "미리보기에서는 상담 가능 시간을 불러오지 않습니다.";
      return;
    }
    status.textContent = "가능한 시간을 확인하고 있습니다.";
    const current = request = new AbortController();
    const timer = setTimeout(() => current.abort(), 10000);
    try {
      const response = await fetch(api + "/schedule?month=" + month, {
        signal: current.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"
      });
      if (!response.ok) throw new Error("schedule");
      const data = await response.json();
      if (current !== request) return;
      if (data.month !== month || !Array.isArray(data.slots) || !data.slots.every(s =>
        typeof s.date === "string" && s.date.startsWith(month + "-") && typeof s.time === "string" &&
        validSlot(s.date + "T" + s.time) && ["available", "closed"].includes(s.status))) throw new Error("slots");
      slots = data.slots;
      if (selected && form?.getAttribute("aria-busy") !== "true" && !slots.some(s => s.date + "T" + s.time === selected && s.status === "available" && selected > now())) {
        rejectSlot(409, false);
      }
      date = selected.slice(0, 10) || date;
      renderDays();
      if (!date) status.textContent = "이번 달에는 가능한 시간이 없습니다. 다른 달을 보거나 일정 없이 신청해 주세요.";
    } catch {
      if (current !== request) return;
      status.textContent = "일정을 불러오지 못했어요. 다시 시도하거나 일정 없이 신청해 주세요.";
      retry.hidden = false;
    } finally {
      clearTimeout(timer);
    }
  }

  function rejectSlot(code, refresh = true) {
    select("");
    if (warning) {
      warning.textContent = code === 503
        ? "상담 시간을 확인할 수 없습니다. 다시 선택하거나 일정 없이 신청해 주세요."
        : "선택하신 시간이 마감됐습니다. 다른 시간을 고르거나 일정 없이 신청해 주세요.";
      warning.hidden = false;
      if (refresh) warning.focus();
    }
    if (disclosure && !disclosure.open) disclosure.open = true;
    else if (refresh) load();
  }

  for (const arrow of [prev, next]) arrow.addEventListener("click", () => {
    select("");
    month = nextMonth(month, Number(arrow.dataset.step));
    load();
  });
  retry.addEventListener("click", load);
  clear.addEventListener("click", () => {
    select("");
    renderTimes();
    (disclosure?.querySelector("summary") || days.querySelector('[aria-pressed="true"]'))?.focus();
  });

  if (form) {
    form.addEventListener("slot-rejected", event => rejectSlot(event.detail));
    form.addEventListener("reset", () => {
      request?.abort();
      request = null;
      select("", false);
      disclosure.open = false;
      warning.hidden = true;
    });
    // 처음부터 열린 경우에도 한 번만 조회하고, 다시 펼치면 최신 일정을 받는다.
    let wasOpen = disclosure.open;
    disclosure.addEventListener("toggle", () => {
      if (disclosure.open && !wasOpen) load();
      wasOpen = disclosure.open;
    });
    disclosure.querySelector("summary").addEventListener("click", event => {
      if (form.getAttribute("aria-busy") === "true") event.preventDefault();
    });
    // 한 탭에서만, 신청서로 이동할 때 한 번 전달한다. 주소·통계에는 일시를 넣지 않는다.
    try {
      const pending = sessionStorage.getItem(transferKey);
      sessionStorage.removeItem(transferKey);
      if (api && pending && location.hash === "#diag-form") {
        const { slot, created } = JSON.parse(pending);
        const age = Date.now() - created;
        if (validSlot(slot) && age >= 0 && age < 300000 && slot > now() && monthOf(slot) <= nextMonth(month, 11)) {
          select(slot, false);
          month = monthOf(slot);
        } else {
          warning.textContent = "선택한 시간이 지났습니다. 상담 시간을 다시 선택해 주세요.";
          warning.hidden = false;
        }
      }
    } catch { /* 브라우저 저장이 꺼져도 폼에서 바로 선택할 수 있다. */ }
    if (disclosure.open || selected) load();
  } else {
    load();
    proceed.addEventListener("click", () => {
      if (!selected || selected <= now()) return rejectSlot(409);
      try {
        sessionStorage.setItem(transferKey, JSON.stringify({ slot: selected, created: Date.now() }));
        location.assign("../#diag-form");
      } catch {
        document.querySelector("#slot-transfer-error").hidden = false;
      }
    });
  }
})();
