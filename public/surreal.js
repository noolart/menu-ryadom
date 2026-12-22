(() => {
  'use strict';
  const by = id => document.getElementById(id);
  const scene = by('surreal-scene'), results = by('results'), settings = by('settings'), cap = by('budget');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const money = n => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₽';
  let timer;
  function notice(message) {
    const box = by('dream-whisper');
    box.textContent = message;
    box.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { box.hidden = true; }, 6000);
  }
  function scroll(el) { el?.scrollIntoView({ block: 'start', behavior: reduced.matches ? 'auto' : 'smooth' }); }
  function activePlan() { return results.querySelector('.plan:not([hidden])[data-dream-total]'); }
  function openRecipe(card) {
    const button = card?.querySelector('.recipe-toggle');
    if (!button) return false;
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    scroll(card);
    return true;
  }
  by('dream-build').addEventListener('click', () => {
    if (by('workspace').inert) return notice('Подожди, приложение загружается.');
    if (by('plan').disabled) return notice('Меню ещё собирается.');
    settings.requestSubmit(by('plan'));
    if (!settings.checkValidity()) scroll(settings);
  });
  scene.querySelector('[data-dream="replace"]').addEventListener('click', () => {
    const card = activePlan()?.querySelector('.meal-card[data-meal="dinner"]') || activePlan()?.querySelector('.meal-card');
    const button = card?.querySelector('.meal-toggle');
    if (!button) return notice('Сначала собери меню.');
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    scroll(card);
  });
  scene.querySelectorAll('[data-meal-jump]').forEach(button => button.addEventListener('click', () => {
    const meal = button.dataset.mealJump;
    if (openRecipe(activePlan()?.querySelector(`.meal-card[data-meal="${meal}"]`))) return;
    const input = settings.querySelector(`input[name="meal"][value="${meal}"]`);
    if (!by('workspace').inert && input) { scroll(input.closest('.pills')); input.focus({ preventScroll: true }); }
    else notice('Сначала собери меню.');
  }));
  scene.querySelector('[data-whisper]').addEventListener('click', event => notice(event.currentTarget.dataset.whisper));
  by('dream-cart').addEventListener('click', () => { if (!activePlan()) notice('Корзина появится после сборки меню.'); });
  function sync() {
    const active = activePlan();
    const total = Number(active?.dataset.dreamTotal ?? 0);
    const target = Number(active?.dataset.dreamTarget ?? cap.value);
    const ratio = active && target > 0 ? Math.max(0, Math.min(1, total / target)) : 0;
    scene.classList.toggle('has-plan', Boolean(active));
    by('dream-cap').textContent = target > 0 ? money(target) : 'не задан';
    by('dream-sum').textContent = active ? money(total) : 'пока нет';
    by('dream-fill').style.transform = `scaleX(${ratio})`;
    const meter = scene.querySelector('[role="meter"]');
    meter.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    meter.setAttribute('aria-valuetext', active ? `${money(total)} из ${money(target)}` : 'Бюджет пока не рассчитан');
    by('dream-receipt-value').textContent = active ? `${active.querySelector('.plan-name h2').textContent}: за упаковки` : 'Заполни настройки, чтобы увидеть расчёт.';
    by('dream-cart').href = active ? `#${active.querySelector('.cart-panel').id}` : '#results';
  }
  new MutationObserver(sync).observe(results, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-dream-total', 'data-dream-target'] });
  cap.addEventListener('input', sync);
  sync();
})();
