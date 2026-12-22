'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
  const normalize = value => String(value ?? '').toLowerCase().replace(/ё/g, 'е').trim();
  const safeLink = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } };
  let chain = 'pyat', rows = [], limit = 32, revision = 0;
  const cache = {};
  function sourceLabel(row) {
    if (row.type === 'snapshot') return `Срез каталога${row.verifiedOn ? ' от ' + row.verifiedOn.split('-').reverse().join('.') : ''}, наличие не проверено`;
    if (row.type === 'public') return 'Публичная цена, точка не проверена';
    return 'Оценка, цена и наличие в точке не проверены';
  }
  function render() {
    const query = normalize($('productQuery').value);
    const found = rows.filter(row => normalize(`${row.name} ${row.product ?? ''} ${row.specific ?? ''}`).includes(query));
    $('catalogNote').textContent = found.length ? `Найдено: ${found.length}${found.length > limit ? ` · показано ${limit}` : ''}` : 'Ничего не найдено. Попробуй другое название.';
    $('productMore').hidden = found.length <= limit;
    $('productList').innerHTML = found.slice(0, limit).map(row => {
      const link = safeLink(row.url), photo = row.photo && /^\/product-photos\/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(row.photo.path) ? row.photo : null;
      const picture = photo ? `<img src="${escape(photo.path)}" alt="${escape(photo.name || row.name)}" loading="lazy">` : '<span aria-hidden="true">Нет фото</span>';
      const caption = photo?.kind === 'reference' ? 'Фото — пример упаковки' : photo ? 'Фото товара' : 'Фото недоступно';
      return `<article class="product-entry"><div class="product-image">${picture}</div><div class="product-copy"><h2>${escape(row.name)}</h2><p>${escape(row.product || row.specific || '')}</p><small>${escape(caption)}</small><p class="product-source">${escape(sourceLabel(row))}</p>${link ? `<a href="${escape(link)}" target="_blank" rel="noopener noreferrer">${escape(row.specific || 'Открыть источник')}</a>` : ''}</div><div class="product-price"><strong>${escape(money.format(row.price / 100))}</strong><span>за ${escape(row.pack)} ${escape(row.unit)}</span></div></article>`;
    }).join('');
  }
  async function select(next) {
    const current = ++revision;
    chain = next; limit = 32;
    document.querySelectorAll('.store-tab').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.chain === chain)));
    $('catalogNote').textContent = 'Загружаю продукты…'; $('productList').replaceChildren(); $('productMore').hidden = true;
    try {
      if (!cache[chain]) {
        const response = await fetch(`/api/products?chain=${encodeURIComponent(chain)}`, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error('Не удалось загрузить каталог. Обнови страницу.');
        cache[chain] = await response.json();
      }
      if (current !== revision) return;
      rows = cache[chain].products;
      render();
    } catch (error) { if (current === revision) $('catalogNote').textContent = error.message; }
  }
  document.querySelectorAll('.store-tab').forEach(button => button.addEventListener('click', () => select(button.dataset.chain)));
  $('productQuery').addEventListener('input', () => { limit = 32; render(); });
  $('productMore').addEventListener('click', () => { limit += 32; render(); });
  select(chain);
})();
