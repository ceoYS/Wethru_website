(() => {
  // 가상 상담은 제출 후 초기화한다. 입력 내용은 URL이나 브라우저 저장소에 남기지 않는다.
  const form = document.querySelector('#consult form');
  if (form) {
    const result = form.querySelector('output');
    const today = new Date();
    for (const date of form.querySelectorAll('input[type="date"]')) {
      date.min = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
        .map(part => String(part).padStart(2, '0')).join('-');
      if (date.dataset.closedDay) {
        date.addEventListener('input', () => {
          const closed = date.valueAsDate?.getUTCDay() === Number(date.dataset.closedDay);
          date.setCustomValidity(closed ? date.dataset.error : '');
        });
      }
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      form.reset();
      result.hidden = false;
      result.scrollIntoView({ block: 'nearest' });
    });
    form.addEventListener('input', () => { result.hidden = true; });
    form.querySelector('button[type="submit"]').disabled = false;
    const choice = form.querySelector('#choice');
    if (choice) {
      for (const item of document.querySelectorAll('[data-pick]')) {
        item.addEventListener('click', () => {
          choice.value = item.dataset.pick;
          choice.dispatchEvent(new Event('input', { bubbles: true }));
          choice.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }
    }
  }

  const languages = document.querySelector('.languages');
  if (languages) {
    const title = document.title;
    const translations = [];
    for (const [suffix, attr] of [['', ''], ['-alt', 'alt'], ['-label', 'aria-label'], ['-placeholder', 'placeholder'], ['-title', 'title']]) {
      const key = 'data-en' + suffix;
      for (const node of document.querySelectorAll('[' + key + ']')) {
        translations.push({ node, attr, ko: attr ? node.getAttribute(attr) : node.textContent, en: node.getAttribute(key) });
      }
    }
    const options = languages.querySelectorAll('button[lang]');
    for (const button of options) {
      button.addEventListener('click', () => {
        const lang = button.lang;
        document.documentElement.lang = lang;
        document.title = lang === 'en' ? 'Seomun Tailor | Wedding Suits in Seoul · Demo' : title;
        for (const entry of translations) {
          if (entry.attr) entry.node.setAttribute(entry.attr, entry[lang]);
          else entry.node.textContent = entry[lang];
        }
        for (const option of options) option.setAttribute('aria-pressed', String(option === button));
      });
    }
    languages.hidden = false;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Set();
  function enter(node, delay, duration, offset) {
    if (reduced.matches || !node.animate) return;
    const effect = node.animate([
      { opacity: 0, transform: 'translateY(' + offset + 'px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration, delay, fill: 'backwards', easing: 'cubic-bezier(.2,.64,.24,1)' });
    running.add(effect);
    effect.oncancel = effect.onfinish = () => running.delete(effect);
  }
  // 본문은 처음부터 보이게 두고, 화면에 진입한 경우에만 한 번 재생한다.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      let i = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        enter(entry.target, Math.min(i++, 3) * 90, 680, 22);
      }
    }, { rootMargin: '0px 0px -5%' });
    document.querySelectorAll('[data-reveal]').forEach(node => observer.observe(node));
  }
  for (const item of document.querySelectorAll('main details')) {
    item.addEventListener('toggle', () => {
      if (item.open && item.querySelector('summary + *')) enter(item.querySelector('summary + *'), 0, 260, 6);
    });
  }

  const header = document.querySelector('[data-header]');
  const photos = [...document.querySelectorAll('[data-parallax]')].map(img => {
    const depth = Math.min(9, Math.max(1, Number(img.dataset.parallax) || 5));
    img.style.setProperty('--photo-scale', 1 + (depth + 1) / 50);
    return { img, depth };
  });
  let pending = false;
  function paint() {
    pending = false;
    header?.classList.toggle('is-scrolled', scrollY > 24);
    if (reduced.matches) return;
    for (const { img, depth } of photos) {
      const rect = img.parentElement.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) continue;
      const ratio = 1 - 2 * rect.bottom / (rect.height + innerHeight);
      img.style.setProperty('--photo-y', (ratio * depth).toFixed(3) + '%');
    }
  }
  function requestPaint() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(paint);
    }
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches) for (const effect of running) effect.cancel();
    requestPaint();
  });
  window.addEventListener('scroll', requestPaint, { passive: true });
  window.addEventListener('resize', requestPaint);
  window.addEventListener('pageshow', requestPaint);
  paint();
})();
