/* K-Startup 공고 원문의 한국 시간(+09:00)을 사용한다. 검색은 수록된 공고에만 적용한다. */
(function () {
  "use strict";

  const filters = document.getElementById("notice-filters");
  const list = document.querySelector(".notice-list");
  const rows = Array.from(list.children);
  const count = document.getElementById("notice-count");
  const more = document.querySelector(".notice-results .show-next");
  const external = document.querySelector(".official-more");
  const fullList = external.href;
  const stateButtons = filters.querySelectorAll("[data-state]");
  const pageSize = 5;
  let refreshTimer;
  let state = "all";
  let limit = pageSize;
  const kstDay = ms => Math.floor((ms + 9 * 3600000) / 86400000);
  const normalize = text => text.normalize("NFC").toLowerCase().replace(/\s/g, "");

  const notices = rows.map(row => ({
    row,
    start: Date.parse(row.dataset.start),
    end: Date.parse(row.querySelector("time").dateTime),
    search: normalize(row.querySelector(".notice-item").textContent),
    status: row.querySelector(".program-status"),
    day: row.querySelector(".program-day"),
    gauge: row.querySelector(".program-gauge span")
  }));
  for (const name of ["region", "interest"]) {
    const values = new Set(rows.map(row => row.dataset[name]));
    Array.from(values).sort((a, b) => a.localeCompare(b, "ko")).forEach(value => {
      filters.elements[name].add(new Option(value, value));
    });
  }

  function render() {
    const now = Date.now();
    const today = kstDay(now);
    const { q, region, interest } = filters.elements;
    const words = q.value.trim().split(/\s+/).map(normalize);
    const url = new URL(fullList);
    if (q.value.trim()) url.searchParams.set("schStr", q.value.trim());
    external.href = url.href;
    external.textContent = q.value.trim() ? "K-Startup에서 같은 검색어로 찾기 ↗" : "K-Startup 전체 공고 마감순으로 보기 ↗";
    stateButtons.forEach(btn => btn.setAttribute("aria-pressed", String(btn.dataset.state === state)));
    let hits = 0;
    const active = list.contains(document.activeElement) ? document.activeElement : null;
    // Recheck Korean midnight and each opening/closing instant, even between minute ticks.
    let next = Math.min(now + 60000, (today + 1) * 86400000 - 9 * 3600000);
    const ordered = notices.map(record => {
      const { start, end } = record;
      const phase = now >= end ? "closed" : now < start ? "future" : "open";
      if (phase !== "closed") next = Math.min(next, phase === "future" ? start : end);
      const days = kstDay(end) - today;
      const soon = phase === "open" && days <= 7;
      return { ...record, phase, days, soon };
    }).sort((a, b) => {
      if (a.phase === "closed" && b.phase === "closed") return b.end - a.end;
      if (a.phase === "closed") return 1;
      if (b.phase === "closed") return -1;
      if (a.phase !== b.phase) return a.phase === "open" ? -1 : 1;
      return a.end - b.end;
    });
    ordered.forEach(({ row, search, status, day, gauge, phase, days, soon }, i) => {
      // Keep keyboard focus stable while the clock updates.
      if (list.children[i] !== row) list.insertBefore(row, list.children[i]);
      const closed = phase === "closed";
      status.textContent = closed ? "" : phase === "future" ? "접수 예정" :
        days === 0 ? "오늘 마감" : soon ? "마감 임박" : "접수 중";
      day.textContent = closed ? "마감" : "D-" + days;
      gauge.style.width = Math.max(0, Math.min(1, days / 30)) * 100 + "%";
      row.classList.toggle("is-closed", closed);
      row.classList.toggle("ending", soon);
      const match = (!region.value || row.dataset.region === region.value) &&
        (!interest.value || row.dataset.interest === interest.value) &&
        (state === "all" || state === phase || (state === "soon" && soon)) &&
        words.every(word => search.includes(word));
      if (match) hits++;
      row.hidden = !match || hits > limit;
    });
    if (count.textContent !== hits + "건") count.textContent = hits + "건";
    if (active) {
      const target = active.closest("[hidden]") ? document.getElementById("notice-title") : active;
      target.focus({ preventScroll: true });
    }
    document.querySelector(".empty-list").hidden = hits > 0;
    more.hidden = hits <= limit;
    more.textContent = "공고 더 보기 · " + Math.min(hits, limit) + " / " + hits;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(render, Math.max(100, next - Date.now()));
  }
  function search() {
    limit = pageSize;
    render();
  }

  filters.addEventListener("submit", event => {
    event.preventDefault();
    search();
    document.getElementById("notice-title").focus();
  });
  filters.addEventListener("input", search);
  filters.addEventListener("reset", () => {
    state = "all";
    requestAnimationFrame(search);
  });
  stateButtons.forEach(btn => btn.addEventListener("click", () => {
    state = btn.dataset.state;
    search();
  }));
  more.addEventListener("click", () => {
    const first = limit;
    limit += pageSize;
    render();
    list.querySelectorAll("li:not([hidden]) a")[first]?.focus({ preventScroll: true });
  });

  const panel = document.getElementById("prepare");
  const chosen = panel.querySelector(".chosen");
  const copy = document.getElementById("copy-brief");
  const status = document.getElementById("brief-status");
  const fallback = panel.querySelector("textarea");
  let selected = null;

  function updateBrief() {
    const need = panel.querySelector("input:checked").value;
    status.textContent = "";
    fallback.hidden = true;
    fallback.value = [
      "위쓰루 " + need + " 상담을 요청합니다.",
      selected ? selected.textContent + "\n" + selected.href : "지원사업 공고를 찾고 있습니다.",
      "준비할 자료와 예상 비용, 일정을 알려 주세요."
    ].join("\n");
    panel.querySelector("#funding-kakao").textContent = need + " 카카오톡 문의 ↗";
  }
  function selectNotice(link) {
    selected = link;
    rows.forEach(row => row.classList.toggle("is-selected", row.contains(link)));
    chosen.hidden = !link;
    chosen.querySelector("p").textContent = link?.textContent || "";
    updateBrief();
    document.getElementById("prepare-title").focus({ preventScroll: true });
    if (!link) return;
    panel.scrollIntoView({ block: panel.offsetHeight > window.innerHeight - 160 ? "start" : "nearest" });
  }
  list.addEventListener("click", event => {
    const button = event.target.closest(".prepare-notice");
    if (button) selectNotice(button.closest("li").querySelector("a"));
  });
  document.getElementById("unselect").addEventListener("click", () => {
    const row = selected?.closest("li");
    selectNotice(null);
    if (row && !row.hidden) row.querySelector(".prepare-notice").focus();
  });
  panel.addEventListener("change", updateBrief);
  copy.addEventListener("click", async () => {
    const text = fallback.value;
    try {
      await navigator.clipboard.writeText(text);
      if (fallback.value !== text) return;
      status.textContent = "복사했습니다. 카카오톡에 붙여 넣어 주세요.";
    } catch {
      if (fallback.value !== text) return;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
      status.textContent = "아래 내용을 직접 복사해 주세요.";
    }
  });

  document.getElementById("total-count").textContent = rows.length;
  rows.forEach(row => { row.querySelector("button").hidden = false; });
  filters.hidden = false;
  panel.querySelector(".need-options").hidden = false;
  copy.hidden = false;
  updateBrief();
  render();
  window.addEventListener("pageshow", event => { if (event.persisted) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
})();
