(() => {
  const menu = document.querySelector('.menu');
  const nav = document.querySelector('#sections');
  function showMenu(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.hidden = false;
  menu.addEventListener('click', () => {
    showMenu(!nav.classList.contains('open'));
    if (nav.classList.contains('open')) nav.querySelector('a').focus();
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) showMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      showMenu(false);
      menu.focus();
    }
  });
  document.querySelector('.mast').addEventListener('focusout', event => {
    if (!event.currentTarget.contains(event.relatedTarget)) showMenu(false);
  });

  const hero = document.querySelector('.scene img');
  const controls = document.querySelector('.slides');
  const gallery = [...document.querySelectorAll('.projects button')];
  const shots = [hero.cloneNode(), gallery[0].querySelector('img'), gallery[3].querySelector('img')];
  let current = 0;
  controls.hidden = false;
  controls.querySelectorAll('button').forEach((button, index) => {
    button.addEventListener('click', () => {
      current = (current + (index ? 1 : -1) + shots.length) % shots.length;
      const next = shots[current];
      hero.srcset = next.srcset;
      hero.src = next.src;
      hero.alt = next.alt;
      document.querySelector('#slide-count').textContent = '0' + (current + 1) + ' / 03';
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        hero.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 420 });
      }
    });
  });

  const dialog = document.querySelector('#gallery dialog');
  for (const photo of gallery) {
    photo.addEventListener('click', () => {
      const img = photo.querySelector('img').cloneNode();
      img.loading = 'eager';
      document.querySelector('#photo-name').textContent = photo.textContent;
      document.querySelector('#preview').replaceChildren(img);
      dialog.showModal();
    });
  }
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  const size = document.querySelector('#size');
  const area = document.querySelector('#area');
  const joint = document.querySelector('#joint');
  const waste = document.querySelector('#waste');
  const total = document.querySelector('#total');
  const copy = document.querySelector('#copy-count');
  const quantity = document.querySelector('#quantity');

  function calculate() {
    const gap = Number(joint.value);
    const face = (Number(size.value) + gap) * (Number(size.selectedOptions[0].dataset.height) + gap);
    const valid = area.validity.valid;
    // 면적은 0.01㎡ 단위로 정수화한 뒤 mm²로 환산해 올림 오차를 피한다.
    const surface = Math.round(area.valueAsNumber * 100) * 10000;
    const count = Math.ceil(surface * (100 + Number(waste.value)) / (face * 100));
    document.querySelector('#per-meter').textContent = '약 ' + (1000000 / face).toFixed(1) + '장';
    document.querySelector('#net').textContent = valid ? Math.ceil(surface / face).toLocaleString('ko-KR') + '장' : '—';
    area.setAttribute('aria-invalid', String(!valid));
    total.classList.toggle('invalid', !valid);
    total.textContent = valid ? count.toLocaleString('ko-KR') + '장' : '면적은 0.01~1,000,000㎡ 사이로 소수 둘째 자리까지 입력해 주세요.';
    copy.hidden = !valid;
    return count;
  }
  for (const link of document.querySelectorAll('[data-product]')) {
    link.addEventListener('click', () => {
      size.value = link.dataset.product;
      calculate();
    });
  }
  copy.addEventListener('click', () => {
    document.querySelector('#choice').value = size.value;
    quantity.value = calculate();
    quantity.dispatchEvent(new Event('input', { bubbles: true }));
  });
  document.querySelector('#dimensions').addEventListener('input', calculate);
  calculate();
})();
