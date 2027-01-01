(function () {
  "use strict";

  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  var form = document.querySelector("#diag-form");
  var chat = document.querySelector(".kakao-float");
  if (chat) {
    var clearAreas = Array.from(document.querySelectorAll("main .btn, main [data-avoid-chat], .industry-stage, .home-plans, .estimate, .site-footer"));
    var chatQueued = false;
    var placeChat = function () {
      chatQueued = false;
      if (getComputedStyle(chat).display === "none") {
        chat.style.visibility = "";
        return;
      }
      if (form) {
        var bounds = form.getBoundingClientRect();
        chat.style.visibility = bounds.top < window.innerHeight && bounds.bottom > 0 ? "hidden" : "";
      }
      var box = chat.getBoundingClientRect();
      chat.classList.toggle("is-aside", clearAreas.some(function (el) {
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
    window.addEventListener("load", queueChat);
    if (form && "IntersectionObserver" in window) new IntersectionObserver(queueChat).observe(form);
    queueChat();
  }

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

  const scene = document.getElementById("scene");
  const tabs = Array.from(document.querySelectorAll(".industry-tabs button"));
  if (scene && tabs.length) {
    const demoLink = document.querySelector(".scene-estimate");
    const story = scene.querySelector(".scene-story");
    function showScene(tab) {
      const { title, line, caption, brand, href, photo } = tab.dataset;
      tabs.forEach(item => item.setAttribute("aria-pressed", String(item === tab)));
      scene.querySelector("img").src = photo;
      story.querySelector("p").replaceChildren(title, document.createElement("br"), line);
      story.querySelector("span").textContent = caption;
      scene.querySelector(".scene-tag span").textContent = "0" + (tabs.indexOf(tab) + 1) + " / 0" + tabs.length;
      demoLink.querySelector("span").textContent = brand;
      demoLink.href = href;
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

  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const reveal = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in-view");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -5%" });
    document.querySelectorAll(".showcase, .diag-copy").forEach(node => reveal.observe(node));
  }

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

  if (form) {
    var success = form.querySelector(".form-success");
    var failure = form.querySelector(".form-fail");
    var failureText = failure.querySelector("[data-failure]") || failure.firstChild;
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
    const contactMethod = form.elements.contactMethod;
    const contactField = form.elements.contact;
    var messages = {
      org: "업체명과 지역을 적어 주세요.",
      contact: contactMethod ? "카카오톡 ID를 적어 주세요." : "카카오톡 ID 또는 휴대폰 번호를 적어 주세요.",
      email: "결과를 받으실 이메일 주소를 적어 주세요.",
      concern: "가장 답답한 점을 한 줄로 적어 주세요.",
      consent: "개인정보 수집·이용에 동의해 주세요."
    };
    const KAKAO_ID = /^(?=.*[a-z])[a-z0-9._-]{4,20}$/i;
    const KOREAN_MOBILE = /^(?:0|\+82[ -]?(?:\(0\)[ -]?)?)1(?:0[ -]?\d{4}|[16789][ -]?\d{3,4})[ -]?\d{4}$/;
    const INTERNATIONAL_PHONE = /^\+(?!82)[1-9](?:[ -]?\d){7,14}$/;
    const contactError = contactMethod
      ? "카카오톡 ID를 확인해 주세요. 영문을 포함해 4~20자로 적어 주세요."
      : "휴대폰 번호(예: 010-0000-0000) 또는 영문을 포함한 카카오톡 ID 4~20자를 적어 주세요.";
    const emailError = "이메일 주소를 다시 확인해 주세요. 예) name@naver.com";
    const autoFillError = "자동 입력된 항목을 비웠습니다. 아직 접수되지 않았습니다. 입력 내용을 확인하고 다시 신청해 주세요.";
    const timeoutError = "답변이 늦어 접수 여부를 확인하지 못했습니다. 다시 신청하기 전에 카카오톡으로 문의해 주세요.";
    var emailField = form.elements.email;
    var optIns = [form.elements.promotion, form.elements.marketing];
    var more = form.querySelector(".form-more");
    var emailShape = /^(?=.{1,64}@)[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
    function syncContactMethod() {
      if (!contactMethod) return; // 이전 신청 화면에서는 연락처가 필수이고 이메일은 선택입니다.
      const byEmail = contactMethod.value === "email";
      [emailField, contactField].forEach(input => {
        const active = (input === emailField) === byEmail;
        input.closest(".field").hidden = !active;
        input.disabled = !active;
        input.required = active;
        if (!active) {
          input.removeAttribute("aria-invalid");
          document.getElementById("err-" + input.name).hidden = true;
        }
      });
      form.querySelector(".email-options").hidden = !byEmail;
      optIns.forEach(box => {
        box.disabled = !byEmail;
        if (!byEmail) box.checked = false;
      });
    }
    syncContactMethod();
    form.addEventListener("change", event => {
      if (event.target.name === "contactMethod") syncContactMethod();
    });

    function problem(input) {
      if (input === contactField && input.value.trim()) {
        const contact = input.value.trim().replace(/\s+/g, " ");
        if (contactMethod) return KAKAO_ID.test(contact) ? "" : contactError;
        return [KAKAO_ID, KOREAN_MOBILE, INTERNATIONAL_PHONE].some(pattern => pattern.test(contact)) ? "" : contactError;
      }
      if (input === emailField) {
        var address = input.value.trim();
        if (address) return emailShape.test(address) ? "" : emailError;
        if (input.required) return messages.email;
        return optIns.some(function (box) { return box.checked; }) ? "소식을 받으실 이메일 주소를 적어 주세요. 소식을 원하지 않으시면 아래 선택 항목의 체크를 풀어 주세요." : "";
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

    function showFailure(message) {
      failureText.textContent = message;
      failure.hidden = false;
      failure.focus();
    }

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (sending || sent) return;
      success.hidden = true;
      if (form.elements.blank.value !== "") {
        form.elements.blank.value = "";
        showFailure(autoFillError);
        return;
      }
      const fields = Array.from(form.querySelectorAll("input[required], input[name=email]"))
        .filter(input => !input.disabled && input.type !== "radio");
      var invalid = fields.filter(function (field) { return !validate(field); });
      failure.hidden = true;
      if (invalid.length || !endpoint) {
        success.hidden = !!invalid.length;
        (invalid[0] || success).focus();
        return;
      }
      const utm = window.diagnosisUtm?.() ?? {};
      var data = { consent: form.elements.consent.checked, ...utm };
      if (contactMethod) data.contactMethod = contactMethod.value;
      const requested = form.elements.preferredSlot?.value;
      if (requested) data.preferredSlot = requested;
      if (!emailField.disabled) {
        data.promotion = optIns[0].checked;
        data.marketing = optIns[1].checked;
      }
      ["org", "contact", "concern", "email", "industry", "blank"].forEach(function (name) {
        const input = form.elements[name];
        if (!input.disabled) data[name] = input.value.trim();
      });
      const controls = Array.from(form.elements).filter(control => !control.disabled);
      sending = true;
      controls.forEach(control => { control.disabled = true; });
      form.setAttribute("aria-busy", "true");
      submitButton.textContent = submitButton.getAttribute("data-sending") || idleLabel;
      let timer, result, error, slotFailure;
      try {
        const abort = new AbortController();
        timer = setTimeout(() => abort.abort(), 30000);
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          credentials: "omit",
          signal: abort.signal
        });
        result = await response.json().catch(() => null);
        if (requested && [400, 409, 503].includes(response.status) && result?.field === "preferredSlot") {
          slotFailure = response.status;
        } else if (response.status === 429) {
          error = "짧은 시간에 신청이 여러 번 들어왔습니다. 1분 뒤 다시 시도해 주세요.";
        } else if (response.status === 408 || response.status === 504) {
          error = timeoutError;
        } else if (response.status >= 500) {
          error = "서버 오류로 신청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
        } else if (!response.ok || result?.ok !== true) {
          error = "신청을 접수하지 못했습니다. 입력 내용을 확인하고 다시 시도해 주세요.";
          if (result?.field === "contact" && data.contact) error = contactError;
          if (result?.field === "email") error = emailError;
          if (result?.field === "blank") {
            form.elements.blank.value = "";
            error = autoFillError;
          }
        }
      } catch (err) {
        error = err?.name === "AbortError" || err?.name === "TimeoutError"
          ? timeoutError : "접수 여부를 확인하지 못했습니다. 인터넷 연결을 확인한 뒤 카카오톡으로 접수 여부를 문의해 주세요.";
      } finally {
        clearTimeout(timer);
        sending = false;
        controls.forEach(control => { control.disabled = false; });
        form.removeAttribute("aria-busy");
        submitButton.textContent = idleLabel;
      }
      if (slotFailure) {
        form.dispatchEvent(new CustomEvent("slot-rejected", { detail: slotFailure }));
        return;
      }
      if (error) {
        showFailure(error);
        return;
      }
      sent = true;
      form.reset();
      syncContactMethod();
      success.textContent = success.getAttribute("data-live") +
        (requested ? " 상담 희망 일시는 확인 후 선택하신 방법으로 안내드립니다." : "") +
        (result.marketing === true
        ? " 위쓰루의 광고성 정보 수신 동의도 " + new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long" }) + "에 정상 처리되었습니다." +
          (data.promotion ? "" : " 다만 홍보 목적 개인정보 수집·이용에는 동의하지 않으셔서 안내 메일은 보내 드리지 않습니다.")
        : "");
      success.hidden = false;
      more.hidden = false;
      success.focus();
      if (typeof window.gtag === "function") window.gtag("event", "generate_lead", utm);
    });
    submitButton.disabled = false;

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
