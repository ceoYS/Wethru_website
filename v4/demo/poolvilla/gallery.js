(() => {
  const gallery = document.querySelector('.gallery');
  const hero = document.querySelector('.hero img');
  const photos = [hero, ...document.querySelectorAll('#rooms img')].map(({ src, alt }) => ({ src, alt }));
  let active = 0;
  gallery.querySelectorAll('button').forEach((button, index) => {
    button.addEventListener('click', () => {
      active = (active + (index ? 1 : -1) + photos.length) % photos.length;
      Object.assign(hero, photos[active]);
      gallery.querySelector('span').textContent = '0' + (active + 1) + ' / 0' + photos.length;
    });
  });
  gallery.hidden = false;

  const room = document.querySelector('#choice');
  const guests = document.querySelector('#consult input[type=number]');
  const limits = { villa: 6, cabin: 4, tent: 3 };
  function updateLimit() {
    guests.max = limits[room.value] || 6;
    guests.placeholder = '어린이 포함 최대 ' + guests.max + '인';
  }
  room.addEventListener('change', updateLimit);
  room.form.addEventListener('reset', () => queueMicrotask(updateLimit));
})();
