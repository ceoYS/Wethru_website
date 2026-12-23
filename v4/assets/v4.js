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
          var match = cat === "all" || card.getAttribute("data-cat") === cat;
          card.hidden = !match;
          if (match) shown++;
        });
        if (empty) empty.hidden = shown !== 0;
      });
    });
  }

  /* Diagnosis form (front-end demo only — no network request) */
  var form = document.querySelector("#diag-form");
  if (form) {
    var noChannel = form.querySelector("#no-channel");
    var linkInput = form.querySelector("#f-link");
    var linkErr = form.querySelector("#err-link");

    var setError = function (id, message) {
      var el = form.querySelector("#" + id);
      if (!el) return;
      if (message) {
        el.textContent = message;
        el.hidden = false;
        var field = el.closest(".field") || el.closest(".consent-wrap");
        var input = field ? field.querySelector("input") : null;
        if (input) input.setAttribute("aria-invalid", "true");
      } else {
        el.hidden = true;
        el.textContent = "";
        var field2 = el.closest(".field") || el.closest(".consent-wrap");
        var input2 = field2 ? field2.querySelector("input") : null;
        if (input2) input2.removeAttribute("aria-invalid");
      }
    };

    if (noChannel && linkInput) {
      noChannel.addEventListener("change", function () {
        linkInput.disabled = noChannel.checked;
        if (noChannel.checked) {
          linkInput.value = "";
          setError("err-link", "");
        }
      });
      linkInput.addEventListener("input", function () {
        if (linkInput.value.trim()) setError("err-link", "");
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var org = form.querySelector("#f-org");
      var contact = form.querySelector("#f-contact");
      var consent = form.querySelector("#f-consent");
      var ok = true;

      if (!org.value.trim()) {
        setError("err-org", "상호와 업종을 적어 주세요.");
        ok = false;
      } else {
        setError("err-org", "");
      }

      if (!contact.value.trim()) {
        setError("err-contact", "연락처나 카카오톡 ID 중 하나를 적어 주세요.");
        ok = false;
      } else {
        setError("err-contact", "");
      }

      if (!noChannel.checked && !linkInput.value.trim()) {
        setError("err-link", "링크를 모르시면 '채널이 없어요'를 눌러 주세요.");
        ok = false;
      } else {
        setError("err-link", "");
      }

      if (!consent.checked) {
        setError("err-consent", "개인정보 수집·이용에 동의해 주세요.");
        ok = false;
      } else {
        setError("err-consent", "");
      }

      if (!ok) {
        var firstInvalid = form.querySelector('[aria-invalid="true"]');
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      var submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.textContent = "보내는 중…";
      submitBtn.setAttribute("aria-busy", "true");
      submitBtn.disabled = true;

      window.setTimeout(function () {
        var zone = form.parentNode;
        var success = document.createElement("div");
        success.className = "form-success";
        success.setAttribute("role", "status");
        success.setAttribute("tabindex", "-1");
        success.innerHTML =
          "<h3>접수되었습니다.</h3>" +
          "<p>보내 주신 링크를 기준으로 아래 3가지를 정리해 1장으로 보내드립니다.</p>" +
          '<ul class="success-list">' +
          "<li>① 문의가 끊기는 곳</li>" +
          "<li>② 지도·플레이스 빈칸</li>" +
          "<li>③ AI 검색 현재 상태</li>" +
          "</ul>" +
          "<p>보내드리는 곳: 입력하신 연락처</p>" +
          "<p>보통 영업일 기준 2일 안에 보내드립니다.</p>" +
          '<p class="success-hint">※ 이 페이지는 v4 미리보기(데모)입니다. 입력하신 내용은 외부로 전송되지 않았습니다.</p>';
        form.hidden = true;
        zone.appendChild(success);
        success.focus();
      }, 400);
    });
  }
})();
