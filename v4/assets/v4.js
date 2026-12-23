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
  function addPicker(selector, label, choices, groups) {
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
    select(0);
  }
  addPicker(".ba-grid", "상담 전후 비교 항목", ["상담 예약", "AI 답변", "지도 정보"],
    [".ba-col--before .mock", ".ba-col--after .mock"]);
  addPicker("#analysis .stage-grid", "분석 화면", ["검색 조건", "인용 출처"], [".stage-card"]);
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
    document.querySelectorAll(".concept, .industry-tags a").forEach(function (link) {
      link.setAttribute("aria-haspopup", "dialog");
      link.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        var card = link.classList.contains("concept") ? link : document.querySelector(link.hash);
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
