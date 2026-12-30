(() => {
  const work = document.querySelector('.work');
  const filters = document.querySelector('.filters');
  const bookings = document.querySelector('#choice');
  const modal = document.querySelector('dialog');
  filters.hidden = false;
  for (const link of document.querySelectorAll('[data-filter]')) {
    link.addEventListener('click', () => {
      const type = link.dataset.filter;
      for (const control of filters.children) control.setAttribute('aria-pressed', String(control.dataset.filter === type));
      for (const project of work.children) project.hidden = type !== 'all' && type !== project.dataset.space;
    });
  }
  for (const project of work.children) {
    project.querySelector('button').addEventListener('click', () => {
      const image = project.querySelector('img');
      const preview = modal.querySelector('img');
      preview.src = image.src;
      preview.alt = image.alt;
      modal.querySelector('h3').textContent = project.querySelector('.project').firstChild.textContent.trim();
      modal.querySelector('small').textContent = project.querySelector('button small').textContent;
      modal.querySelector('p').textContent = project.querySelector('p').textContent;
      modal.querySelector('p + p').textContent = project.querySelector('article > small').textContent;
      modal.dataset.space = project.dataset.space;
      modal.showModal();
      modal.scrollTop = 0;
    });
  }
  modal.querySelector('.dismiss').addEventListener('click', () => modal.close());
  modal.querySelector('a').addEventListener('click', () => {
    bookings.value = modal.dataset.space;
    document.querySelector('output').hidden = true;
    modal.close();
  });
  const date = document.querySelector('input[type=date]');
  date.addEventListener('input', () => {
    const day = date.valueAsDate?.getUTCDay();
    date.setCustomValidity(day === 0 || day === 6 ? '월요일부터 금요일 사이에 예약할 수 있습니다.' : '');
  });
})();
