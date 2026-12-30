(() => {
  const select = document.querySelector('#business');
  const types = document.querySelector('.types');
  const cells = [...document.querySelectorAll('[data-company]')];
  const fees = cells.map(cell => cell.textContent);
  function showFees(value) {
    const company = value === 'company';
    document.querySelector('#fee-label').textContent = company ? '법인사업자' : '개인사업자';
    for (const button of types.children) button.setAttribute('aria-pressed', String(button.dataset.business === value));
    cells.forEach((cell, i) => { cell.textContent = company ? cell.dataset.company : fees[i]; });
  }
  types.hidden = false;
  for (const button of types.children) {
    button.addEventListener('click', () => {
      select.value = button.dataset.business;
      showFees(select.value);
      document.querySelector('output').hidden = true;
    });
  }
  for (const link of document.querySelectorAll('[data-topic]')) {
    link.addEventListener('click', () => {
      document.querySelector('#topic').value = link.dataset.topic;
      document.querySelector('output').hidden = true;
    });
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!('IntersectionObserver' in window) || motion.matches) return;
  const counters = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      counters.unobserve(el);
      const end = el.textContent;
      const value = Number(end.replaceAll(',', ''));
      const start = performance.now();
      function tick(time) {
        const t = Math.max(0, (time - start) / 850);
        if (t >= 1 || motion.matches) { el.textContent = end; return; }
        el.textContent = Math.round(value * (1 - (1 - t) ** 3)).toLocaleString('ko-KR');
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
  });
  document.querySelectorAll('.figures dd span').forEach(number => counters.observe(number));
})();
