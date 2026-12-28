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

  /* On phones the floating chat button steps aside while it would cover a call-to-action button. */
  var chat = document.querySelector(".kakao-float");
  if (chat) {
    var ctas = Array.prototype.slice.call(document.querySelectorAll("main .btn"));
    var chatQueued = false;
    var placeChat = function () {
      chatQueued = false;
      if (getComputedStyle(chat).display === "none") return;
      var box = chat.getBoundingClientRect();
      chat.classList.toggle("is-aside", ctas.some(function (el) {
        var r = el.getBoundingClientRect();
        return r.width > 0 && r.bottom > box.top - 8 && r.top < box.bottom + 8 &&
          r.right > box.left - 8 && r.left < box.right + 8;
      }));
    };
    var queueChat = function () {
      if (chatQueued) return;
      chatQueued = true;
      requestAnimationFrame(placeChat);
    };
    window.addEventListener("scroll", queueChat, { passive: true });
    window.addEventListener("resize", queueChat);
    queueChat();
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
    sheet.addEventListener("keydown", event => {
      if (event.key !== "Tab") return;
      const last = sheet.querySelector(".mobile-sheet-cta a");
      if (event.shiftKey && document.activeElement === sheetClose) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        sheetClose.focus();
      }
    });
    window.matchMedia("(min-width: 768px)").addEventListener("change", event => {
      if (event.matches && !sheet.hidden) {
        closeSheet();
        document.querySelector(".main-nav a").focus();
      }
    });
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

  /* Switch both comparison layers together and keep the mobile previews in sync. */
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
  addPicker(".ba-grid", "정리 전후 비교 항목", ["상담 신청", "AI 답변", "지도 정보"],
    [".ba-col--before .mock", ".ba-col--after .mock"], 1);
  addPicker("#setup .stage-grid", "준비 화면", ["질문표", "정보 지도", "안내 페이지"], [".stage-card"], 1);
  addPicker("#execution .stage-grid", "실행 화면", ["콘텐츠", "발행 채널", "검색 설정"], [".stage-card"]);

  // Use the actual HTML examples as matched layers so labels stay sharp at any zoom.
  const frame = document.getElementById("comparison-frame");
  if (frame) {
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = 0;
    slider.max = 100;
    slider.value = 50;
    slider.setAttribute("aria-label", "정리 전 화면의 비율");
    slider.setAttribute("aria-describedby", "split-help");
    const actions = document.querySelector(".split-actions");
    const before = frame.querySelector(".ba-col--before");
    const after = frame.querySelector(".ba-col--after");
    const presets = actions.querySelectorAll("button");
    const paint = () => {
      const value = Number(slider.value);
      before.setAttribute("aria-hidden", String(value === 0));
      after.setAttribute("aria-hidden", String(value === 100));
      frame.style.setProperty("--split", value + "%");
      slider.setAttribute("aria-valuetext", "정리 전 " + value + "%, 정리 후 " + (100 - value) + "%");
      presets.forEach(preset => preset.setAttribute("aria-pressed", String(preset.dataset.split === slider.value)));
    };
    presets.forEach(button => button.addEventListener("click", () => {
      slider.value = button.dataset.split;
      paint();
    }));
    actions.hidden = false;
    frame.append(slider);
    frame.classList.add("split");
    slider.addEventListener("input", paint);
    paint();
  }

  /* Concept demo: the phone and PC mock-ups open the full drafts in one dialog.
     Without JS each mock-up is a plain link to its image. */
  var viewer = document.querySelector(".concept-view");
  if (viewer && viewer.showModal) {
    var content = viewer.querySelector(".concept-content");
    document.querySelectorAll("[data-concept-open]").forEach(function (link) {
      link.setAttribute("aria-haspopup", "dialog");
      link.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        var stage = link.closest("[data-title]");
        viewer.querySelector("#concept-view-title").textContent = stage.dataset.title;
        viewer.querySelector(".concept-description").textContent = stage.dataset.description;
        content.replaceChildren(document.getElementById("atelier-drafts").content.cloneNode(true));
        viewer.showModal();
        viewer.scrollTop = 0;
      });
    });
    viewer.querySelector(".concept-close").addEventListener("click", function () { viewer.close(); });
    viewer.addEventListener("click", function (event) {
      if (event.target === viewer) viewer.close();
    });
  }

  /* Concept demo: switch the stage between the phone and the PC mock-up. */
  document.querySelectorAll(".view-switch").forEach(function (group) {
    var stage = document.getElementById(group.dataset.target);
    if (!stage) return;
    group.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-view]");
      if (!button) return;
      stage.dataset.view = button.dataset.view;
      group.querySelectorAll("button").forEach(function (item) {
        item.setAttribute("aria-pressed", String(item === button));
      });
    });
  });

  /* Hero examples: each tab shows one condition and opens the quote demo with it.
     The figures in the markup mirror the demo's sample rates in quote.js. */
  const scene = document.getElementById("scene");
  const tabs = Array.from(document.querySelectorAll(".industry-tabs button"));
  if (scene && tabs.length) {
    const estimate = document.querySelector(".scene-estimate");
    const story = scene.querySelector(".scene-story");
    function showScene(tab) {
      const { title, range, label, query, photo } = tab.dataset;
      tabs.forEach(item => item.setAttribute("aria-pressed", String(item === tab)));
      scene.querySelector("img").src = "assets/concepts/" + photo + ".jpg";
      story.querySelector("p").replaceChildren(title, document.createElement("br"), range);
      scene.querySelector(".scene-tag span").textContent = "0" + (tabs.indexOf(tab) + 1) + " / 0" + tabs.length;
      estimate.querySelector("span").textContent = label;
      estimate.href = "quote/index.html?" + query;
    }
    tabs.forEach(tab => tab.addEventListener("click", () => {
      showScene(tab);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches && scene.animate) {
        story.animate(
          [{ opacity: 0.4, transform: "translateY(7px)" }, { opacity: 1, transform: "none" }],
          { duration: 320, easing: "ease-out" }
        );
      }
    }));
    showScene(tabs.find(tab => tab.getAttribute("aria-pressed") === "true") || tabs[0]);
    document.querySelector(".industry-tabs").hidden = false;
  }

  /* On mobile keep the process overview visible and open the desired stage on demand. */
  document.querySelectorAll("#analysis, #execution, #report").forEach(section => {
    const title = section.querySelector("h2");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stage-expander";
    button.setAttribute("aria-expanded", String(section.id === "execution"));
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
      10: { ours: 5, rival: 6, cases: 1, posts: 2, inquiries: 8, bookings: 2 },
      11: { ours: 7, rival: 5, cases: 2, posts: 2, inquiries: 9, bookings: 4 }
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
    document.querySelectorAll(".showcase, .proc, .diag, .gantt, .diag-copy").forEach(node => reveal.observe(node));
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

  /* Diagnosis form. With an empty data-endpoint it only checks the input and
     sends nothing (preview). With an endpoint it posts the application to the
     mail Worker in workers/diagnosis-form. */
  var form = document.querySelector("#diag-form");
  if (form) {
    var success = form.querySelector(".form-success");
    var failure = form.querySelector(".form-fail");
    var submitButton = form.querySelector('button[type="submit"]');
    var endpoint = (form.getAttribute("data-endpoint") || "").trim();
    var sending = false;
    var sent = false;
    var idleLabel = submitButton.textContent;
    if (endpoint) {
      var note = form.querySelector(".form-note");
      if (note) note.hidden = true;
      success.textContent = success.getAttribute("data-live");
    }
    var fields = Array.from(form.querySelectorAll("input[required]"));
    var messages = {
      org: "업체명과 지역을 적어 주세요.",
      contact: "카카오톡 ID 또는 휴대폰 번호를 적어 주세요.",
      concern: "가장 답답한 점을 한 줄로 적어 주세요.",
      consent: "개인정보 수집·이용에 동의해 주세요."
    };
    /* Optional, but it must be a usable address, and the opt-in for news mail needs one. Same shape check as the Worker. */
    var emailField = form.elements.email;
    var optIns = [form.elements.promotion, form.elements.marketing];
    var more = form.querySelector(".form-more");
    var emailShape = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;
    fields.splice(3, 0, emailField);

    function problem(input) {
      if (input === emailField) {
        var address = input.value.trim();
        if (address) return emailShape.test(address) ? "" : "이메일 주소를 다시 확인해 주세요. 예) name@naver.com";
        return optIns.some(function (box) { return box.checked; }) ? "안내 메일을 받으실 이메일을 적어 주세요. 받지 않으시려면 아래 (선택) 칸의 체크를 풀어 주세요." : "";
      }
      return (input.type === "checkbox" ? input.checked : input.value.trim()) ? "" : messages[input.name];
    }

    function validate(input) {
      var message = problem(input);
      var valid = !message;
      var error = document.getElementById("err-" + input.name);
      error.textContent = message;
      error.hidden = valid;
      if (valid) input.removeAttribute("aria-invalid");
      else input.setAttribute("aria-invalid", "true");
      return valid;
    }

    form.addEventListener("input", function (event) {
      success.hidden = true;
      failure.hidden = true;
      sent = false;
      more.hidden = true;
      var changed = optIns.indexOf(event.target) > -1 ? emailField : event.target;
      if (changed.hasAttribute("aria-invalid")) validate(changed);
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      /* A second tap right after a successful send must not wipe the confirmation. */
      if (sending || sent) return;
      var invalid = fields.filter(function (field) { return !validate(field); });
      failure.hidden = true;
      if (invalid.length || !endpoint) {
        success.hidden = !!invalid.length;
        (invalid[0] || success).focus();
        return;
      }
      var data = { consent: form.elements.consent.checked, promotion: optIns[0].checked, marketing: optIns[1].checked };
      ["org", "contact", "concern", "email", "industry", "blank"].forEach(function (name) {
        data[name] = form.elements[name].value;
      });
      sending = true;
      submitButton.disabled = true;
      submitButton.textContent = submitButton.getAttribute("data-sending") || idleLabel;
      success.hidden = true;
      /* Give up after 30 seconds (a send usually takes about 7) so a stalled connection ends in the retry message. */
      var abort = new AbortController();
      var timer = setTimeout(function () { abort.abort(); }, 30000);
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: abort.signal
      }).then(function (response) {
        return response.json().then(function (result) { return response.ok && result.ok === true ? result : null; });
      }).catch(function () {
        return null;
      }).then(function (result) {
        var accepted = !!result;
        clearTimeout(timer);
        sending = false;
        sent = accepted;
        submitButton.disabled = false;
        submitButton.textContent = idleLabel;
        if (accepted) {
          form.reset();
          /* Anyone who opts in to news mail must be told the sender, the date and the result (정보통신망법 제50조 제7항). */
          success.textContent = success.getAttribute("data-live") + (result.marketing === true
            ? " 위쓰루의 광고성 정보 수신 동의도 " + new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long" }) + "에 정상 처리되었습니다." +
              (data.promotion ? "" : " 다만 홍보 목적 개인정보 수집·이용에는 동의하지 않으셔서 안내 메일은 보내 드리지 않습니다.")
            : "");
        }
        /* Only the live build loads gtag. No form content is sent. */
        if (accepted && !data.blank.trim() && typeof window.gtag === "function") window.gtag("event", "generate_lead");
        var message = accepted ? success : failure;
        message.hidden = false;
        more.hidden = !accepted;
        message.focus();
      });
    });
    submitButton.disabled = false;

    /* Visitors from another industry land on the one field meant for them. */
    var industryField = form.querySelector("#f-industry");
    var focusIndustry = function () {
      if (location.hash === "#f-industry") industryField.focus();
    };
    window.addEventListener("hashchange", focusIndustry);
    document.querySelectorAll('a[href="#f-industry"]').forEach(function (link) {
      link.addEventListener("click", function () {
        setTimeout(function () { industryField.focus(); }, 0);
      });
    });
    focusIndustry();
  }
})();
