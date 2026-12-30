(() => {
  const find = selector => document.querySelector(selector);
  const header = find(".bar");
  const toggle = find("#nav-toggle");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const format = new Intl.NumberFormat("ko-KR");
  const clamp = x => Math.max(0, Math.min(1, x));

  function menu(open) {
    header.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "닫기" : "메뉴";
  }
  toggle.hidden = false;
  toggle.addEventListener("click", () => menu(!header.classList.contains("open")));
  document.addEventListener("click", event => {
    if (header.classList.contains("open") && !toggle.contains(event.target)) menu(false);
  });
  header.addEventListener("focusout", event => {
    if (!header.contains(event.relatedTarget)) menu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && header.classList.contains("open")) {
      menu(false);
      toggle.focus();
    }
  });
  matchMedia("(max-width: 920px)").addEventListener("change", () => menu(false));

  // 이름 없는 필드와 dialog 방식으로 JS가 꺼져도 전송되지 않는다.
  const form = find("#consult form");
  const result = form.querySelector("output");
  form.addEventListener("submit", event => {
    event.preventDefault();
    form.reset();
    result.hidden = false;
    result.scrollIntoView({ block: "nearest" });
  });
  form.addEventListener("input", () => { result.hidden = true; });
  form.querySelector("button").disabled = false;

  function options(selector, update) {
    const group = find(selector);
    const buttons = [...group.querySelectorAll("button")];
    buttons.forEach((button, index) => button.addEventListener("click", () => {
      for (const item of buttons) item.setAttribute("aria-pressed", String(item === button));
      update(button.value, index);
    }));
    group.hidden = false;
  }
  const fromCell = cell => parseInt(cell.textContent.replaceAll(",", ""), 10);
  const items = [...document.querySelectorAll("#cost tbody td")].map(cell => ({
    cell, initial: fromCell(cell),
  }));
  options(".sizes", area => {
    let total = 0;
    for (const { cell, initial } of items) {
      const price = Number(cell.dataset[area] ?? initial);
      cell.textContent = format.format(price) + "만 원";
      total += price;
    }
    for (const el of document.querySelectorAll("[data-total]")) el.textContent = format.format(total) + "만 원";
    for (const el of document.querySelectorAll("[data-area]")) el.textContent = area;
  });

  const chart = find(".dashboard");
  const stores = [...chart.querySelectorAll("article")].map(card => {
    const parts = [...card.querySelectorAll("dd")].map(fromCell);
    const sum = parts.reduce((a, b) => a + b, 0);
    return {
      card, values: [sum, ...parts], amount: card.querySelector(".amount"),
      bar: card.querySelector(".track span"), labels: card.querySelectorAll("dl div"),
    };
  });
  // 모든 지점과 판매 방식에 같은 원점과 축을 적용한다.
  const ceiling = Math.ceil(Math.max(...stores.map(store => store.values[0])) / 500) * 500;
  // 숫자 프레임을 한 번에 만들고 한 줄 높이의 창 안에서 이동한다.
  // 매 프레임 텍스트를 바꾸지 않으며 보조기기에는 최종값만 읽힌다.
  function countUp(store, from, to) {
    const mask = document.createElement("span");
    mask.className = "counter";
    mask.setAttribute("aria-hidden", "true");
    const reel = document.createElement("span");
    const steps = 54;
    reel.dataset.frames = Array.from({ length: steps }, (_, i) => {
      const progress = 1 - (1 - i / (steps - 1)) ** 3;
      return format.format(Math.round(from + (to - from) * progress));
    }).join("\n");
    mask.append(reel);
    store.amount.append(mask);
    const effect = reel.animate([
      { transform: "translateY(0)" },
      { transform: "translateY(-100%)" },
    ], { duration: 900, easing: "steps(" + steps + ", end)" });
    store.effect = effect;
    effect.onfinish = effect.oncancel = () => mask.remove();
  }
  function showSales(store, index, animate) {
    const { amount, bar, values, labels } = store;
    const target = values[index];
    labels.forEach((label, i) => label.classList.toggle("chosen", index === i + 1));
    store.effect?.cancel();
    bar.style.transform = 'scaleX(' + target / ceiling + ')';
    const initial = store.started ? fromCell(amount) : 0;
    amount.textContent = format.format(target);
    store.started = true;
    if (animate && !motion.matches && amount.animate && initial !== target) {
      // 자릿수가 줄면 새 금액의 좁은 칸에 이전 숫자가 잘리지 않도록 0부터 센다.
      const start = format.format(initial).length > amount.textContent.length ? 0 : initial;
      countUp(store, start, target);
    }
  }
  let metric = 0;
  const canObserve = "IntersectionObserver" in window;
  const charts = canObserve && new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const store = stores.find(item => item.card === entry.target);
      if (!store.started) showSales(store, metric, true);
      charts.unobserve(entry.target);
    }
  }, { threshold: .08 });
  for (const store of stores) {
    if (charts && !motion.matches) {
      store.bar.style.transform = "scaleX(0)";
      charts.observe(store.card);
    } else showSales(store, 0, false);
  }
  chart.classList.add("chart-ready");
  options(".filters", (_, index) => {
    metric = index;
    for (const store of stores) showSales(store, index, true);
  });

  // 기본 스타일은 항상 보인다. 진입한 요소에만 일시적으로 효과를 적용한다.
  const animations = new Set();
  function reveal(node, keyframes, delay) {
    const effect = node.animate(keyframes, {
      duration: 700, delay, easing: "cubic-bezier(.2,.68,.22,1)", fill: "backwards",
    });
    animations.add(effect);
    effect.onfinish = effect.oncancel = () => animations.delete(effect);
  }
  if (canObserve && Element.prototype.animate) {
    const observer = new IntersectionObserver(entries => {
      let order = 0;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (motion.matches) continue;
        const delay = Math.min(order++, 3) * 100;
        reveal(target, [
          { opacity: 0, transform: "translateY(32px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], delay);
        const frame = target.matches(".frame") ? target : target.querySelector(".frame");
        if (frame) {
          const image = frame.querySelector("img");
          reveal(image, [
            { transform: "translateY(24%) scale(1.1)" },
            { transform: "translateY(0) scale(1)" },
          ], delay);
        }
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll("[data-reveal]").forEach(item => observer.observe(item));
  }

  const depth = find(".depth");
  const reading = find(".reading");
  const timeline = find(".timeline");
  const steps = [...timeline.children];
  const vertical = matchMedia("(max-width: 720px)");
  // 치수는 레이아웃이 바뀔 때만 읽고, 스크롤 중에는 진행도만 계산한다.
  let pending = false;
  let range, heroHeight, startY, length;
  let lastStep, lastLine, lastOffset;
  function measure() {
    const height = window.innerHeight;
    const first = steps[0].querySelector("span").getBoundingClientRect();
    const distance = steps[steps.length - 1].offsetTop - steps[0].offsetTop;
    range = Math.max(1, document.documentElement.scrollHeight - height);
    heroHeight = depth.offsetHeight;
    startY = window.scrollY + first.top + first.height / 2 - height * (vertical.matches ? .64 : .78);
    length = vertical.matches ? Math.max(1, distance) : height * .46;
    if (vertical.matches) timeline.style.setProperty("--length", distance + "px");
    timeline.classList.toggle("tracking", !motion.matches);
    schedule();
  }
  function paint() {
    pending = false;
    const y = window.scrollY;
    header.classList.toggle("scrolled", y > 36);
    reading.style.transform = 'scaleX(' + clamp(y / range) + ')';
    const offset = motion.matches ? 0 : Math.round(Math.min(heroHeight, Math.max(0, y)) * .23);
    if (lastOffset !== offset) {
      depth.style.transform = offset ? 'translate3d(0,' + offset + 'px,0)' : "none";
      lastOffset = offset;
    }
    const progress = motion.matches ? 1 : (y - startY) / length;
    const line = clamp(progress);
    const current = progress < 0 ? -1 : Math.floor(line * (steps.length - 1));
    if (line !== lastLine) {
      timeline.style.setProperty("--progress", line);
      lastLine = line;
    }
    if (current !== lastStep) {
      steps.forEach((step, i) => step.classList.toggle("reached", i <= current));
      lastStep = current;
    }
  }
  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(paint);
    }
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", measure);
  window.addEventListener("pageshow", measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
  motion.addEventListener("change", () => {
    if (motion.matches) {
      for (const effect of animations) effect.cancel();
      for (const store of stores) showSales(store, metric, false);
    }
    measure();
  });
  measure();
})();
