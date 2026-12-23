(function () {
  "use strict";

  /* Header hairline on scroll */
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* Mobile menu sheet */
  var menuBtn = document.querySelector(".menu-toggle");
  var sheet = document.querySelector(".mobile-sheet");
  var sheetClose = document.querySelector(".sheet-close");
  if (menuBtn && sheet) {
    var openSheet = function () {
      sheet.hidden = false;
      menuBtn.setAttribute("aria-expanded", "true");
      document.body.style.overflow = "hidden";
      if (sheetClose) sheetClose.focus();
    };
    var closeSheet = function () {
      sheet.hidden = true;
      menuBtn.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "";
      menuBtn.focus();
    };
    menuBtn.addEventListener("click", openSheet);
    if (sheetClose) sheetClose.addEventListener("click", closeSheet);
    sheet.addEventListener("click", function (e) {
      if (e.target.closest("a")) closeSheet();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !sheet.hidden) closeSheet();
    });
  }

  /* Keep only one copy of each moving row in the reading order. */
  document.querySelectorAll(".motion-toggle").forEach(function (button) {
    var strip = document.getElementById(button.getAttribute("aria-controls"));
    strip.querySelectorAll(".wall-set, .qmset").forEach(function (set) {
      var copy = set.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      set.parentNode.appendChild(copy);
    });
    button.hidden = false;
    button.addEventListener("click", function () {
      var paused = strip.classList.toggle("is-paused");
      button.setAttribute("aria-pressed", String(paused));
    });
  });

  /* Keep every example in the document. On narrow screens compare one topic at a time. */
  function addPicker(selector, label, choices, groups, initial = 0) {
    var grid = document.querySelector(selector);
    if (!grid) return;
    var picker = document.createElement("div");
    picker.className = "topic-picker";
    picker.setAttribute("role", "group");
    picker.setAttribute("aria-label", label);
    var panels = groups.map(function (group) {
      return grid.querySelectorAll(group);
    });
    function select(index) {
      buttons.forEach(function (button, i) {
        button.setAttribute("aria-pressed", String(i === index));
        panels.forEach(function (set) {
          set[i].classList.toggle("other-topic", i !== index);
        });
      });
    }
    var buttons = choices.map(function (choice, i) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = choice;
      button.addEventListener("click", function () { select(i); });
      picker.appendChild(button);
      return button;
    });
    grid.before(picker);
    select(initial);
  }
  addPicker(".ba-grid", "상담 전후 비교 항목", ["상담 예약", "AI 답변", "지도 정보"],
    [".ba-col--before .mock", ".ba-col--after .mock"]);
  addPicker("#setup .stage-grid", "셋업 화면", ["질문표", "정보 지도", "안내 페이지"], [".stage-card"], 1);
  addPicker("#execution .stage-grid", "실행 화면", ["콘텐츠", "발행 채널", "검색 설정"], [".stage-card"]);

  document.querySelectorAll(".tier:not(.tier--featured)").forEach(function (tier, i) {
    var trigger = document.createElement("button");
    trigger.className = "tier-toggle";
    trigger.type = "button";
    trigger.setAttribute("aria-label", tier.querySelector("h3").textContent + " 상세 내용");
    trigger.setAttribute("aria-expanded", "false");
    var details = tier.querySelectorAll(".tier-for, .tier-cond, .tier-points, .btn");
    var ids = Array.from(details, function (item, j) {
      item.id = "tier-detail-" + i + "-" + j;
      return item.id;
    });
    trigger.setAttribute("aria-controls", ids.join(" "));
    trigger.addEventListener("click", function () {
      trigger.setAttribute("aria-expanded", String(trigger.getAttribute("aria-expanded") !== "true"));
    });
    tier.prepend(trigger);
  });

  /* Tags and thumbnails share the same accessible preview. Links still work without JS. */
  var viewer = document.querySelector(".concept-view");
  if (viewer && viewer.showModal) {
    var content = viewer.querySelector(".concept-content");
    document.querySelectorAll(".concept, .scene-open").forEach(function (link) {
      link.setAttribute("aria-haspopup", "dialog");
      link.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        var card = link.classList.contains("concept") ? link : document.getElementById(link.hash.slice(1));
        viewer.querySelector("#concept-view-title").textContent =
          "콘셉트 시안 · " + card.querySelector(".concept-label").textContent;
        viewer.querySelector(".concept-description").textContent = card.dataset.description;
        var preview = card.classList.contains("concept--atelier")
          ? document.getElementById("atelier-drafts").content : card.querySelector(".concept-art");
        content.replaceChildren(preview.cloneNode(true));
        viewer.showModal();
        viewer.scrollTop = 0;
      });
    });
    viewer.querySelector(".concept-close").addEventListener("click", function () { viewer.close(); });
    viewer.addEventListener("click", function (event) {
      if (event.target === viewer) viewer.close();
    });
  }

  /* Connect the question a visitor picks to the matching concept and quote. */
  const scene = document.getElementById("scene");
  if (scene) {
    const tabs = Array.from(document.querySelectorAll(".industry-tabs button"));
    const industry = document.getElementById("estimate-industry");
    function showIndustry(tab) {
      const { industry: id, question, path, photo } = tab.dataset;
      const target = document.getElementById("concept-" + id);
      const label = target.querySelector(".concept-label").textContent;
      tabs.forEach(item => item.setAttribute("aria-pressed", String(item === tab)));
      const image = scene.querySelector("img");
      image.src = "assets/concepts/" + photo + ".jpg";
      const [first, last] = question.split("|");
      scene.querySelector(".scene-story p").replaceChildren(first, document.createElement("br"), last);
      scene.querySelector(".scene-story span").textContent = path;
      scene.querySelector(".scene-tag span").textContent = "0" + (tabs.indexOf(tab) + 1) + " / 05";
      scene.querySelector("a").href = "#" + target.id;
      scene.querySelector("a").setAttribute("aria-label", label + " 시안 확대");
      document.querySelector(".scene-estimate span").textContent = label;
      if (industry.value !== id) {
        industry.value = id;
        industry.dispatchEvent(new Event("change"));
      }
    }
    industry.addEventListener("change", () => {
      const tab = tabs.find(item => item.dataset.industry === industry.value);
      if (tab.getAttribute("aria-pressed") !== "true") showIndustry(tab);
    });
    tabs.forEach(tab => tab.addEventListener("click", () => {
      showIndustry(tab);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches && scene.animate) {
        scene.querySelector(".scene-story").animate(
          [{ opacity: 0.4, transform: "translateY(7px)" }, { opacity: 1, transform: "none" }],
          { duration: 320, easing: "ease-out" }
        );
      }
    }));
    showIndustry(tabs.find(tab => tab.getAttribute("aria-pressed") === "true"));
    document.querySelector(".industry-tabs").hidden = false;
  }

  /* On mobile keep the process overview visible and open the desired stage on demand. */
  document.querySelectorAll("#analysis, #execution, #report").forEach(section => {
    const title = section.querySelector("h2");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stage-expander";
    button.setAttribute("aria-expanded", "false");
    const wrap = section.querySelector(".wrap");
    wrap.id = section.id + "-detail";
    button.setAttribute("aria-controls", wrap.id);
    button.append(section.querySelector(".kicker").cloneNode(true), title.textContent);
    button.addEventListener("click", () => {
      button.setAttribute("aria-expanded", String(button.getAttribute("aria-expanded") !== "true"));
    });
    section.prepend(button);
    function revealHash() {
      if (location.hash === "#" + section.id) button.setAttribute("aria-expanded", "true");
    }
    document.querySelectorAll(`a[href="#${section.id}"]`).forEach(link => {
      link.addEventListener("click", () => button.setAttribute("aria-expanded", "true"));
    });
    window.addEventListener("hashchange", revealHash);
    revealHash();
  });

  /* Fictional monthly snapshots. Each question counts at most once per business. */
  const dashboard = document.querySelector("#report .dash");
  if (dashboard) {
    const months = dashboard.querySelector(".report-months");
    const buttons = months.querySelectorAll("button");
    const stats = dashboard.querySelectorAll("[data-stat]");
    const snapshots = {
      10: { ours: 5, rival: 6, posts: 3, reels: 4, inquiries: 14, bookings: 5 },
      11: { ours: 7, rival: 5, posts: 4, reels: 3, inquiries: 17, bookings: 6 }
    };
    function showMonth(month) {
      const data = snapshots[month];
      buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.month === month)));
      stats.forEach(node => {
        const key = node.dataset.stat;
        node.textContent = key === "rate" ? (data.ours * 10) + "%" : data[key];
      });
      dashboard.querySelector(".question-meter").style.setProperty("--count", data.ours);
      dashboard.querySelectorAll(".rival-bars > div").forEach(row => {
        const key = row.querySelector("[data-stat]").dataset.stat;
        row.querySelector("i").style.setProperty("--count", data[key]);
      });
      dashboard.querySelectorAll("[data-log]").forEach(log => { log.hidden = log.dataset.log !== month; });
    }
    buttons.forEach(button => button.addEventListener("click", () => showMonth(button.dataset.month)));
    showMonth(months.querySelector('[aria-pressed="true"]').dataset.month);
    months.hidden = false;
  }

  const comparison = document.querySelector(".comparison");
  if (comparison) {
    const button = document.createElement("button");
    button.className = "compare-toggle";
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "price-comparison");
    comparison.id = "price-comparison";
    button.textContent = "비교 항목 4개 더 보기 ＋";
    button.addEventListener("click", () => {
      const show = button.getAttribute("aria-expanded") === "false";
      button.setAttribute("aria-expanded", String(show));
      button.textContent = show ? "추가 항목 접기 −" : "비교 항목 4개 더 보기 ＋";
    });
    comparison.after(button);
  }

  /* Keep content visible even when scripts or observers are unavailable. */
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const reveal = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in-view");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -5%" });
    document.querySelectorAll(".client-feature, .concepts, .proc, .diag, .estimate, .gantt, .diag-copy").forEach(node => reveal.observe(node));
  }

  /* FAQ accordion: one open at a time */
  var details = Array.prototype.slice.call(document.querySelectorAll(".faq-list details"));
  details.forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (d.open) {
        details.forEach(function (other) {
          if (other !== d && other.open) other.open = false;
        });
      }
    });
  });

  /* Blog category filter */
  var filterBar = document.querySelector(".filter-bar");
  if (filterBar) {
    var buttons = Array.prototype.slice.call(filterBar.querySelectorAll(".filter-btn"));
    var cards = Array.prototype.slice.call(document.querySelectorAll(".post-card"));
    var empty = document.querySelector(".post-empty");
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var cat = btn.getAttribute("data-filter");
        buttons.forEach(function (b) {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
        var shown = 0;
        cards.forEach(function (card) {
          var match = cat === "all" || card.dataset.cat.split(" ").includes(cat);
          card.hidden = !match;
          if (match) shown++;
        });
        if (empty) empty.hidden = shown !== 0;
        var count = document.querySelector(".post-count");
        if (count) count.textContent = shown + "편";
      });
    });
  }

  /* Diagnosis form (front-end demo only — no network request) */
  var form = document.querySelector("#diag-form");
  if (form) {
    var success = form.querySelector(".form-success");
    var fields = Array.from(form.querySelectorAll("input[required]"));
    var messages = {
      org: "업체명과 지역을 적어 주세요.",
      contact: "카카오톡 ID 또는 휴대폰 번호를 적어 주세요.",
      concern: "가장 답답한 점을 한 줄로 적어 주세요.",
      consent: "개인정보 수집·이용에 동의해 주세요."
    };

    function validate(input) {
      var valid = input.type === "checkbox" ? input.checked : !!input.value.trim();
      var error = document.getElementById(input.getAttribute("aria-describedby"));
      error.textContent = valid ? "" : messages[input.name];
      error.hidden = valid;
      if (valid) input.removeAttribute("aria-invalid");
      else input.setAttribute("aria-invalid", "true");
      return valid;
    }

    form.addEventListener("input", function (event) {
      success.hidden = true;
      if (event.target.hasAttribute("aria-invalid")) validate(event.target);
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var invalid = fields.filter(function (field) { return !validate(field); });
      success.hidden = !!invalid.length;
      (invalid[0] || success).focus();
    });
    form.querySelector('button[type="submit"]').disabled = false;
  }
})();
