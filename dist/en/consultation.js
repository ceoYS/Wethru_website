(() => {
  "use strict";

  const form = document.getElementById("consultation");
  if (!form || !form.dataset.endpoint) return;
  const { org, email, projectType, service, concern, consent, blank } = form.elements;
  const fields = [org, email, projectType, service, concern, consent];
  const emailFormat = /^(?=.{1,64}@)[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
  const required = {
    org: "Enter your brand or company name.",
    email: "Enter an email address where we can reach you.",
    projectType: "Choose Entering Korea or Global Website.",
    service: "Choose a service or ask for help choosing.",
    concern: "Tell us a little about your project.",
    consent: "Please agree so we can reply to your inquiry.",
  };
  const submit = form.querySelector("button[type=submit]");
  const error = form.querySelector(".en-error");
  const success = form.querySelector(".en-success");
  const autoFill = "We cleared an automatically filled field. Your inquiry hasn’t been sent. Please review it and send again.";
  const timeout = "The request timed out. We couldn’t confirm receipt. Please check with us by email before resending.";
  let sending = false;
  let sent = false;

  function validate(input) {
    const output = document.getElementById("error-" + input.name);
    let issue = "";
    if (input === consent ? !input.checked : !input.value.trim()) issue = required[input.name];
    else if (input === email && (input.validity.typeMismatch || !emailFormat.test(input.value.trim()))) {
      issue = "Check your email address, for example name@company.com.";
    }
    output.textContent = issue;
    output.hidden = !issue;
    if (issue) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
    return !issue;
  }
  function announce(element, text) {
    element.textContent = text;
    element.hidden = false;
    element.focus();
  }
  function editing() {
    error.hidden = success.hidden = true;
    sent = false;
  }
  form.addEventListener("input", event => {
    editing();
    if (event.target.hasAttribute("aria-invalid")) validate(event.target);
  });
  const query = new URLSearchParams(location.search);
  const requested = query.get("service");
  const project = query.get("project");
  const koreaSearch = service.querySelector('[value="search"]');
  function syncOptions() {
    const global = projectType.value === "global";
    if (global && service.value === "search") service.value = "explore";
    koreaSearch.hidden = koreaSearch.disabled = global;
  }
  if (["korea", "global"].includes(project)) projectType.value = project;
  if (Array.from(service.options).some(option => option.value === requested)) service.value = requested;
  if (requested === "search" && !projectType.value) projectType.value = "korea";
  if (projectType.value === "global" && !requested) service.value = "website";
  syncOptions();
  projectType.addEventListener("change", syncOptions);
  window.addEventListener("pageshow", syncOptions);

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (sending || sent) return;
    error.hidden = true;
    if (blank.value) {
      blank.value = "";
      announce(error, autoFill);
      return;
    }
    const invalid = fields.filter(input => !validate(input));
    if (invalid.length) {
      invalid[0].focus();
      return;
    }
    // Keep the current Worker contract. The selected label and brief together fit its 600-character limit.
    const brief = "[" + projectType.selectedOptions[0].text + "] " + concern.value.trim();
    const body = JSON.stringify({
      kind: "consultation", org: org.value.trim(), email: email.value.trim(),
      service: service.value, concern: brief, consent: consent.checked, blank: "",
    });
    const controls = Array.from(form.elements).filter(item => !item.disabled);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    sending = true;
    form.setAttribute("aria-busy", "true");
    controls.forEach(item => { item.disabled = true; });
    submit.firstChild.textContent = "Sending… ";
    let problem = "";
    try {
      const response = await fetch(form.dataset.endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body, signal: controller.signal, credentials: "omit",
      });
      if (response.status === 429) problem = "Too many requests. Please wait one minute before trying again.";
      else if ([408, 504].includes(response.status)) problem = timeout;
      else if (response.status >= 500) problem = "The server couldn’t send your inquiry. Try again shortly or email us directly.";
      else {
        const result = await response.json();
        if (!response.ok || result?.ok !== true) {
          problem = result?.field === "blank" ? autoFill : "We couldn’t accept this inquiry. Check your details or email us directly.";
        }
      }
    } catch {
      problem = controller.signal.aborted ? timeout : "We couldn’t confirm receipt. Check your connection or email us directly.";
    } finally {
      clearTimeout(timer);
      controls.forEach(item => { item.disabled = false; });
      submit.firstChild.textContent = "Send inquiry ";
      form.removeAttribute("aria-busy");
      sending = false;
    }
    if (problem) {
      announce(error, problem);
      return;
    }
    sent = true;
    form.reset();
    syncOptions();
    announce(success, "Thank you. We received your inquiry and will reply by email.");
    if (typeof window.gtag === "function") window.gtag("event", "generate_lead");
  });
  submit.disabled = false;
})();
