/* WeThru 자체 제작 시연(인테리어 · 가상 브랜드)의 화면 동작.
   외부 라이브러리 없음. 스크롤에 따라 글이 나타나고, 사례 제목이 천천히 움직이고, 머리글 상태와 모바일 메뉴를 바꿉니다. 문의서는 보내지 않습니다. */
(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasIO = 'IntersectionObserver' in window;

  /* ---------- 글과 블록이 스크롤에 맞춰 나타남 ---------- */
  const revealEls = document.querySelectorAll('[data-reveal]');
  if (!hasIO || reduceMotion) {
    revealEls.forEach((el) => el.classList.add('is-in'));
  } else {
    const revealIO = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        revealIO.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });
    revealEls.forEach((el) => revealIO.observe(el));
  }

  /* ---------- 사례 제목이 사진 위에서 천천히 위로 움직임 ---------- */
  const drifters = Array.from(document.querySelectorAll('[data-drift]'));
  if (hasIO && !reduceMotion && drifters.length) {
    const active = new Set();
    let ticking = false;

    const update = () => {
      ticking = false;
      const vh = window.innerHeight;
      active.forEach((el) => {
        const host = el.closest('[data-drift-host]') || el;
        const rect = host.getBoundingClientRect();
        // 사진이 아래에서 들어올 때 0 → 위로 나갈 때 1
        const progress = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
        const amount = parseFloat(el.dataset.drift) || 24;
        // 위로만 움직여서 제목이 사진 아래로 잘리지 않게 합니다.
        el.style.transform = `translate3d(0, ${(-progress * amount).toFixed(1)}px, 0)`;
      });
    };
    const request = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };

    const driftIO = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const el = entry.target.querySelector('[data-drift]');
        if (!el) return;
        if (entry.isIntersecting) active.add(el); else active.delete(el);
      });
      request();
    });
    drifters.forEach((el) => driftIO.observe(el.closest('[data-drift-host]') || el));
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
  }

  /* ---------- 머리글: 첫 화면의 사진 위에서는 투명, 지나면 불투명 ----------
     사진이 화면에 남아 있는지를 스크롤 위치로 직접 잽니다. 미리보기 틀이 화면을 한 번에 다른 구역으로 옮겨도,
     다시 맨 위로 돌아와도 상태가 어긋나지 않습니다(사진 위에 불투명한 띠가 남지 않습니다). */
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  const quickbar = document.querySelector('.quickbar');
  const consult = document.getElementById('consult');
  let pastHero = false;
  let consultInView = false;

  const syncChrome = () => {
    header.classList.toggle('is-solid', pastHero);
    if (quickbar) quickbar.classList.toggle('is-visible', pastHero && !consultInView);
  };
  const measure = () => {
    // 사진이 머리글 아래로 120px 남았을 때부터 불투명하게 바꿉니다.
    pastHero = hero ? hero.getBoundingClientRect().bottom <= header.offsetHeight + 120 : true;
    if (consult) {
      const box = consult.getBoundingClientRect();
      const shown = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
      consultInView = shown >= Math.min(box.height, window.innerHeight) * 0.15;
    }
    syncChrome();
  };
  let measuring = false;
  const requestMeasure = () => {
    if (measuring) return;
    measuring = true;
    requestAnimationFrame(() => { measuring = false; measure(); });
  };
  measure();
  window.addEventListener('scroll', requestMeasure, { passive: true });
  window.addEventListener('resize', requestMeasure);
  window.addEventListener('load', measure);

  /* ---------- 자재 사진: 좁은 화면에서는 옆으로 넘기는 목록 ----------
     옆으로 넘길 때만 키보드 초점을 받게 해서, 방향키로도 넘길 수 있게 합니다(넓은 화면에서는 넘길 것이 없어 초점을 받지 않습니다). */
  const specimens = document.querySelector('.specimens');
  if (specimens) {
    const narrow = window.matchMedia('(max-width: 900px)');
    const syncSpecimens = () => { if (narrow.matches) specimens.setAttribute('tabindex', '0'); else specimens.removeAttribute('tabindex'); };
    syncSpecimens();
    narrow.addEventListener('change', syncSpecimens);
  }

  /* ---------- 모바일 메뉴 ---------- */
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  const setMenu = (open) => {
    root.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.nav-toggle__label').textContent = open ? 'Close' : 'Menu';
  };
  toggle.addEventListener('click', () => setMenu(!root.classList.contains('nav-open')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('nav-open')) { setMenu(false); toggle.focus(); }
  });
  window.matchMedia('(min-width: 901px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

  /* ---------- 시연용 문의서 (아무것도 보내지 않습니다) ---------- */
  const form = document.getElementById('consult-form');
  if (form) {
    const status = form.querySelector('.form__status');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      form.classList.add('was-validated');
      if (!form.checkValidity()) {
        status.classList.add('is-error');
        status.textContent = '이름, 연락처, 개인정보 동의를 확인해 주세요.';
        const firstInvalid = form.querySelector(':invalid');
        if (firstInvalid) firstInvalid.focus();
        return;
      }
      status.classList.remove('is-error');
      status.textContent = '시연용 문의서입니다. 입력한 내용은 어디에도 보내지 않았습니다.';
    });
  }

  body.classList.add('is-ready');
})();
