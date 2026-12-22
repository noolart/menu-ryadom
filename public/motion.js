'use strict';
(() => {
  const button = document.getElementById('motionToggle');
  if (!button) return;
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  try { paused = localStorage.getItem('menu-ryadom-motion-off') === '1'; } catch {}
  function render() {
    const off = preference.matches || paused;
    document.documentElement.classList.toggle('motion-off', off);
    for (const image of document.querySelectorAll('.motion-frame img')) {
      if (off && image.hasAttribute('src')) {
        image.dataset.motionSrc = image.getAttribute('src');
        image.removeAttribute('src');
      } else if (!off && image.dataset.motionSrc) {
        image.setAttribute('src', image.dataset.motionSrc);
        delete image.dataset.motionSrc;
      }
    }
    button.hidden = false;
    button.disabled = preference.matches;
    button.setAttribute('aria-pressed', String(off));
    button.textContent = preference.matches ? 'GIF выключены' : off ? 'Включить GIF' : 'Остановить GIF';
    button.title = preference.matches ? 'Анимация отключена настройкой системы' : '';
  }
  button.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('menu-ryadom-motion-off', paused ? '1' : '0'); } catch {}
    render();
  });
  preference.addEventListener('change', render);
  render();
})();
