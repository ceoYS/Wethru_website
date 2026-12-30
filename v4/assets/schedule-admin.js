(() => {
  "use strict";
  const get = name => document.getElementById("sa-" + name);
  const text = (name, value) => { get(name).textContent = value; };
  const origin = document.getElementById("main").dataset.endpoint;
  if (!origin) {
    text("auth-status", "미리보기에서는 관리 화면에 연결하지 않습니다.");
    return;
  }

  const days = [..."일월화수목금토"];
  const pad = n => String(n).padStart(2, "0");
  const now = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 16);
  const today = () => now().slice(0, 10);
  const dayDate = value => new Date(value + "T00:00:00Z");
  const shift = (date, n) => new Date(+dayDate(date) + n * 86400000).toISOString().slice(0, 10);
  const monthAt = (month, n) => {
    const date = dayDate(month + "-01");
    date.setUTCMonth(date.getUTCMonth() + n);
    return date.toISOString().slice(0, 7);
  };
  const monthLabel = month => month.slice(0, 4) + "년 " + Number(month.slice(5)) + "월";
  const shortDate = date => Number(date.slice(5, 7)) + "월 " + Number(date.slice(8)) + "일";
  const label = date => shortDate(date) + " (" + days[dayDate(date).getUTCDay()] + ")";
  const future = ({ date, time }) => date + "T" + time > now();

  function element(tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function button(value, action, name, className) {
    const node = element("button", value, className);
    node.type = "button";
    node.setAttribute("aria-label", name);
    node.addEventListener("click", action);
    return node;
  }

  const inactivity = 15 * 60 * 1000;
  let secret = "", request, lastActive, statusTimer;
  let schedule, selected, weekly, lastMinute;
  let view = "day";
  const weekdays = new Set([1, 2, 3, 4, 5]);
  const changed = () => schedule && JSON.stringify(weekly) !== JSON.stringify(schedule.weekly);
  const discard = () => !changed() || window.confirm("저장하지 않은 기본 시간 변경을 취소할까요?");

  function announce(value, persistent = false) {
    clearTimeout(statusTimer);
    text("status", value);
    if (!persistent) statusTimer = setTimeout(() => text("status", ""), 3500);
  }

  function busy(active) {
    get("editor").inert = active;
    get("editor").setAttribute("aria-busy", String(active));
    for (const id of ["refresh", "reload", "signin", "key"]) get(id).disabled = active;
  }

  function lock(message) {
    secret = "";
    request?.abort();
    request = schedule = selected = weekly = lastActive = lastMinute = null;
    weekdays.clear();
    for (let day = 1; day <= 5; day++) weekdays.add(day);
    busy(false);
    announce("");
    get("app").hidden = get("account").hidden = get("error").hidden = true;
    get("lock").hidden = false;
    for (const id of ["key", "slot-time", "week-time", "from", "to"]) get(id).value = "";
    for (const id of ["from", "to"]) {
      get(id).removeAttribute("min");
      get(id).removeAttribute("max");
    }
    get("open-date").hidden = true;
    get("add-slot").hidden = false;
    get("save").disabled = get("reset").disabled = true;
    get("next").disabled = get("prev").disabled = false;
    for (const id of ["dates", "slots", "closures", "recurring", "week-choices", "updated", "month",
      "selected", "count", "description", "period", "day-message", "week-message", "error-text"]) text(id, "");
    text("auth-status", message);
    show("day");
    if (message) get("key").focus({ preventScroll: true });
  }

  // Only server responses replace the displayed schedule. A late request must never unlock a closed session.
  async function load(date, change, feedback) {
    if (request || !secret) return;
    const month = date.slice(0, 7);
    const signingIn = !schedule;
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    busy(true);
    get("error").hidden = true;
    if (signingIn) text("auth-status", "관리자 키를 확인하고 있습니다…");
    else announce(change ? "일정을 저장하고 있습니다…" : "일정을 불러오고 있습니다…", true);
    try {
      const response = await fetch(origin + "/admin/schedule?month=" + month, {
        method: change ? "POST" : "GET",
        headers: { Authorization: "Bearer " + secret, ...(change && { "Content-Type": "application/json" }) },
        body: change ? JSON.stringify(change) : undefined,
        credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
        signal: controller.signal
      });
      if (request !== controller) return;
      if (response.status === 401) return lock("관리자 키를 확인하고 다시 입력해 주세요.");
      if (response.status === 403) return lock("이 주소에서는 관리 화면을 열 수 없습니다.");
      if (!response.ok) throw new Error(String(response.status));
      const result = await response.json();
      if (request !== controller) return;
      if (result.month !== month || result.weekly?.length !== 7 ||
          ![result.slots, result.closedDates, result.overrides, ...result.weekly].every(Array.isArray)) {
        throw new Error("format");
      }
      schedule = result;
      selected = date;
      weekly = schedule.weekly.map(times => [...times]);
      get("key").value = "";
      get("lock").hidden = true;
      get("app").hidden = get("account").hidden = false;
      text("auth-status", "");
      text("updated", "· " + now().slice(11) + " 조회");
      text("week-message", "");
      get("slot-time").value = "";
      if (!change || change.action !== "vacation") setRange(date, date);
      render();
      show(view);
      if (signingIn) get("title").focus({ preventScroll: true });
      announce(feedback || "");
    } catch (error) {
      if (request !== controller) return;
      if (signingIn) return lock("일정을 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.");
      const invalid = error.message === "400";
      const problem = invalid ? "날짜와 시간을 확인해 주세요. 이미 지난 시간은 바꿀 수 없습니다."
        : change ? "저장 여부를 확인할 수 없습니다. 일정을 다시 불러와 상태를 확인해 주세요."
          : "일정을 불러올 수 없습니다. 연결을 확인한 뒤 다시 시도해 주세요.";
      text("error-text", problem);
      get("error").hidden = false;
      announce("");
      get("error").scrollIntoView({ block: "nearest" });
    } finally {
      clearTimeout(timeout);
      if (request === controller) {
        request = null;
        busy(false);
        get("editor").inert = !get("error").hidden;
      }
    }
  }

  function signIn() {
    if (request || schedule) return;
    const value = get("key").value.trim();
    get("key").value = "";
    if (!value) return lock("관리자 키를 입력해 주세요.");
    secret = value;
    lastActive = Date.now();
    load(today());
  }
  get("signin").addEventListener("click", signIn);
  get("key").addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) signIn();
  });
  get("logout").addEventListener("click", () => lock("관리 화면을 잠갔습니다."));
  window.addEventListener("pagehide", () => lock(""));
  window.addEventListener("pageshow", () => { get("key").value = ""; });
  for (const type of ["pointerdown", "keydown", "wheel"]) {
    document.addEventListener(type, () => {
      if (secret && Date.now() - lastActive >= inactivity) lock("다시 로그인해 주세요.");
      lastActive = Date.now();
    }, { capture: true, passive: true });
  }
  const refresh = () => {
    if (discard()) load(selected < today() ? today() : selected, null, "현재 일정을 불러왔습니다.");
  };
  get("refresh").addEventListener("click", refresh);
  get("reload").addEventListener("click", refresh);

  function show(next) {
    view = next;
    for (const tab of document.querySelectorAll("[data-view]")) {
      const current = tab.dataset.view === view;
      tab.setAttribute("aria-pressed", String(current));
      get(tab.dataset.view).hidden = !current;
    }
  }
  for (const tab of document.querySelectorAll("[data-view]")) {
    tab.addEventListener("click", () => {
      if (view === tab.dataset.view || !discard()) return;
      if (changed()) resetWeek();
      show(tab.dataset.view);
    });
  }
  get("to-calendar").addEventListener("click", () => {
    show("day");
    get("dates").querySelector('[aria-pressed="true"]')?.focus();
  });

  function select(date) {
    if (date.slice(0, 7) !== schedule.month) return load(date);
    selected = date;
    setRange(date, date);
    get("slot-time").value = "";
    renderDay();
    get("dates").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  get("today").addEventListener("click", () => select(today()));
  for (const [id, step] of [["prev", -1], ["next", 1]]) {
    get(id).addEventListener("click", () => {
      const first = monthAt(schedule.month, step) + "-01";
      select(first < today() ? today() : first);
    });
  }

  function renderDay() {
    const month = schedule.month;
    const first = month + "-01";
    const offset = dayDate(first).getUTCDay();
    const count = Number(shift(monthAt(month, 1) + "-01", -1).slice(-2));
    const current = today();
    const startMonth = current.slice(0, 7);
    get("prev").disabled = month <= startMonth;
    get("next").disabled = month >= monthAt(startMonth, 11);
    text("month", monthLabel(month));
    text("dates", "");
    const slots = schedule.slots.filter(future);
    for (let i = 0; i < offset; i++) get("dates").append(element("span", ""));
    for (let i = 1; i <= count; i++) {
      const date = month + "-" + pad(i);
      const items = slots.filter(slot => slot.date === date);
      const state = schedule.closedDates.includes(date) ? "기간 마감"
        : items.some(slot => slot.status === "available") ? "가능 시간 있음" : items.length ? "모두 마감" : "";
      const cell = button(i, () => select(date), label(date) + " " + state);
      cell.disabled = date < current;
      cell.setAttribute("aria-pressed", String(date === selected));
      if (date === current) cell.setAttribute("aria-current", "date");
      if (!cell.disabled && state) {
        cell.append(element("i", "", state === "기간 마감" ? "sa-cross" : state === "모두 마감" ? "sa-dot sa-gray" : "sa-dot"));
      }
      get("dates").append(cell);
    }
    const closed = schedule.closedDates.includes(selected);
    const items = slots.filter(slot => slot.date === selected).sort((a,b) => a.time.localeCompare(b.time));
    text("selected", label(selected));
    text("count", closed ? "기간 마감" : "가능 " + items.filter(item => item.status === "available").length + "개");
    text("description", closed ? "마감을 해제하면 원래 설정한 시간이 다시 적용됩니다."
      : items.length ? "열기나 닫기를 누르면 바로 반영됩니다." : "이날 남은 시간이 없습니다. 아래에서 시간을 추가해 주세요.");
    text("day-message", "");
    text("slots", "");
    for (const { time, status } of items) {
      const open = !closed && status === "available";
      const special = schedule.overrides.some(item => item.date === selected && item.time === time);
      const row = element("div", "", "sa-slot");
      const state = element("span", open ? "가능" : "마감", open ? "sa-available" : "");
      row.append(element("strong", time), state);
      if (!closed) {
        const toggle = open ? "닫기" : "열기";
        if (special) {
          const regular = schedule.weekly[dayDate(selected).getUTCDay()].includes(time);
          const reset = regular ? "기본값" : "삭제";
          row.append(button(reset, () => saveSlot(time, "default"), time + " " + reset, "sa-restore"));
        }
        row.append(button(toggle, () => saveSlot(time, open ? "closed" : "available"), time + " " + toggle, "sa-secondary"));
      }
      get("slots").append(row);
    }
    get("open-date").hidden = !closed;
    get("add-slot").hidden = closed;
  }

  function saveSlot(time, status) {
    const date = selected;
    if (!future({ date, time })) {
      text("day-message", "현재 시각 이후의 시간을 골라 주세요.");
      return;
    }
    const regular = schedule.weekly[dayDate(date).getUTCDay()].includes(time);
    const result = { available: "열림", closed: "마감", default: regular ? "기본 시간으로 복원" : "삭제" };
    load(date, { action: "slot", date, time, status }, shortDate(date) + " " + time + " · " + result[status]);
  }

  get("add-slot").addEventListener("submit", event => {
    event.preventDefault();
    const time = get("slot-time").value;
    if (schedule.slots.some(row => row.date === selected && row.time === time && row.status === "available")) {
      text("day-message", "이미 열려 있는 시간입니다.");
    } else saveSlot(time, "available");
  });
  get("open-date").addEventListener("click", () => {
    load(selected, { action: "vacation", from: selected, to: selected, closed: false }, shortDate(selected) + " · 기간 마감 해제");
  });

  function resetWeek() {
    weekly = schedule.weekly.map(times => [...times]);
    text("week-message", "");
    renderWeek();
  }

  function renderWeek() {
    text("week-choices", "");
    text("recurring", "");
    days.forEach((day, index) => {
      const choice = button(day, () => {
        if (weekdays.has(index)) weekdays.delete(index);
        else weekdays.add(index);
        choice.setAttribute("aria-pressed", String(weekdays.has(index)));
      }, day + "요일");
      choice.setAttribute("aria-pressed", String(weekdays.has(index)));
      get("week-choices").append(choice);
      const row = element("div", "", "sa-week-row");
      row.append(element("b", day + "요일"));
      if (!weekly[index].length) row.append(element("span", "시간 없음"));
      for (const time of weekly[index]) {
        row.append(button(time + " ×", () => {
          weekly[index] = weekly[index].filter(value => value !== time);
          renderWeek();
          text("week-message", changed() ? "삭제한 시간은 저장할 때 반영됩니다." : "");
        }, day + "요일 " + time + " 삭제", "sa-chip"));
      }
      get("recurring").append(row);
    });
    get("save").disabled = get("reset").disabled = !changed();
  }

  function addTimes(pairs) {
    if (!pairs.length) {
      text("week-message", "요일을 하나 이상 골라 주세요.");
      return;
    }
    const next = weekly.map(times => [...times]);
    for (const [index, time] of pairs) {
      if (!next[index].includes(time)) next[index].push(time);
      if (next[index].length > 96) {
        text("week-message", "요일마다 최대 96개까지 넣을 수 있습니다.");
        return;
      }
      next[index].sort();
    }
    const duplicate = JSON.stringify(next) === JSON.stringify(weekly);
    weekly = next;
    renderWeek();
    text("week-message", duplicate ? "이미 목록에 있는 시간입니다." : "목록을 확인한 뒤 기본 시간을 저장해 주세요.");
  }
  get("add-week").addEventListener("submit", event => {
    event.preventDefault();
    addTimes([...weekdays].map(index => [index, get("week-time").value]));
  });
  get("preset").addEventListener("click", () => {
    addTimes([...[1, 2, 3, 4, 5].map(index => [index, "20:00"]), [6, "10:00"], [6, "14:00"]]);
  });
  get("reset").addEventListener("click", resetWeek);
  get("save").addEventListener("click", () => {
    if (!weekly.some(times => times.length) && !window.confirm("모든 요일의 기본 시간을 지울까요?")) return;
    load(selected, { action: "template", weekly }, "요일별 기본 시간 저장 완료");
  });

  function setRange(from, to) {
    get("from").min = today();
    get("from").max = shift(monthAt(today().slice(0, 7), 12) + "-01", -1);
    get("from").value = from;
    get("to").value = to;
    updatePeriod();
  }

  function updatePeriod() {
    const from = get("from").value;
    const end = get("to");
    if (!from || !get("from").validity.valid) {
      text("period", "시작일은 오늘부터 12개월 안에서 골라 주세요.");
      return;
    }
    end.min = from;
    end.max = shift(from, 365);
    if (end.value && end.value < from) end.value = from;
    const to = end.value;
    const count = (dayDate(to) - dayDate(from)) / 86400000 + 1;
    text("period", to && end.validity.valid ? shortDate(from) + " – " + shortDate(to) + " · " + count + "일"
      : "시작일을 포함해 366일 안에 끝나는 기간을 골라 주세요.");
  }

  function renderClosures() {
    const dates = schedule.closedDates.filter(date => date >= today());
    text("closures", "");
    get("closures").append(element("h3", monthLabel(schedule.month) + " · " + dates.length + "일"));
    if (!dates.length) get("closures").append(element("p", "남은 기간 마감일이 없습니다.", "sa-hint"));
    for (let index = 0; index < dates.length; index++) {
      const from = dates[index];
      while (index + 1 < dates.length && shift(dates[index], 1) === dates[index + 1]) index++;
      const to = dates[index];
      const range = from === to ? label(from) : shortDate(from) + " – " + shortDate(to);
      const row = element("div", "", "sa-closure");
      row.append(element("span", range), button("선택", () => {
        setRange(from, to);
        get("from").focus();
      }, range + " 선택", "sa-secondary"));
      get("closures").append(row);
    }
  }

  get("range").addEventListener("input", updatePeriod);
  get("range").addEventListener("submit", event => {
    event.preventDefault();
    const from = get("from").value;
    const to = get("to").value;
    const closed = event.submitter?.value === "close";
    if (!event.submitter || !get("range").checkValidity()) return;
    const result = closed ? "기간 마감" : "마감 해제";
    load(from, { action: "vacation", from, to, closed }, shortDate(from) + " – " + shortDate(to) + " · " + result);
  });

  function render() {
    lastMinute = now();
    renderDay();
    renderWeek();
    renderClosures();
  }

  function tick() {
    if (secret && Date.now() - lastActive >= inactivity) return lock("다시 로그인해 주세요.");
    if (!schedule || request || !get("error").hidden || now() === lastMinute) return;
    if (lastMinute.slice(0, 10) !== today()) {
      if (selected < today()) {
        if (changed()) return lock("날짜가 바뀌었습니다. 다시 로그인해 주세요.");
        return load(today());
      }
      if (get("from").value < today()) setRange(selected, selected);
      renderClosures();
    }
    lastMinute = now();
    renderDay();
  }
  document.addEventListener("visibilitychange", tick);
  setInterval(tick, 15000);
  busy(false);
})();
