/* ============================================================
   АгроТех — інтерактив сайту
   Спершу завантажуємо контент із content.json (якщо він є),
   потім ініціалізуємо всю логіку.
   ============================================================ */

const setText = (id, value) => {
  const el = document.getElementById(id);
  if (el && value != null) el.textContent = value;
};

// Екранування для HTML (тексти й адреси фото вставляємо через innerHTML)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Блок із фотографією (порожній шлях — блок не показуємо)
const photoBox = (url, title, cls) => {
  if (!url) return '';
  return `<div class="${cls}"><img src="${esc(url)}" alt="${esc(title || '')}"></div>`;
};

/* ============ 1. Завантаження та рендер контенту ============ */

// Секцію без вмісту ховаємо — щоб на сайті не було пустих блоків.
// Заодно ховаємо посилання в меню/футері/хіро, що ведуть у цю порожню секцію,
// інакше клік по «Послуги»/«Запчастини» нікуди не прокручує.
function toggleSection(id, hasContent) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('is-empty', !hasContent);

  document.querySelectorAll('a[href="#' + id + '"]').forEach(function (link) {
    if (link.closest('header, footer')) link.hidden = !hasContent;
  });
}

/* ============ Каталог запчастин: стан і помічники ============ */

const CATALOG = {
  cat: 'all',
  sub: '',
  q: '',
  labels: {},
  sliderIdx: 0,
  sliderCount: 0,
  sliderTimer: null,
};

// Українське відмінювання: 1 товар, 2 товари, 5 товарів
function pluralUk(n, one, few, many) {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
  return many;
}
function partsLabel(n) {
  return n + ' ' + pluralUk(n, 'товар', 'товари', 'товарів');
}

/* ============ Кошик ============ */
const CART_KEY = 'agrotech_cart_v1';
let CART = [];          // [{id,title,sku,price,num,photo,qty}]

function cartLoad() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    CART = Array.isArray(arr) ? arr.filter((i) => i && i.id) : [];
  } catch (e) { CART = []; }
}
function cartSave() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(CART)); } catch (e) { /* приватний режим */ }
}
// «1 234,50 ₴» → 1234.5 ; якщо ціни немає/не число → 0
function priceNum(s) {
  const m = String(s || '').replace(/\s/g, '').replace(/,/g, '.').match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}
function money(n) {
  const rounded = Math.round(n * 100) / 100;
  const txt = Number.isInteger(rounded)
    ? rounded.toLocaleString('uk-UA')
    : rounded.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return txt + ' ₴';
}
function cartCount() { return CART.reduce((n, i) => n + i.qty, 0); }
function cartTotal() { return CART.reduce((s, i) => s + (i.num * i.qty), 0); }

function cartAdd(item) {
  const found = CART.find((i) => i.id === item.id);
  if (found) found.qty += 1;
  else CART.push(Object.assign({}, item, { qty: 1 }));
  cartSave();
  cartRender();
}
function cartSetQty(id, qty) {
  const it = CART.find((i) => i.id === id);
  if (!it) return;
  if (qty <= 0) CART = CART.filter((i) => i.id !== id);
  else it.qty = Math.min(999, qty);
  cartSave();
  cartRender();
}
function cartRemove(id) {
  CART = CART.filter((i) => i.id !== id);
  cartSave();
  cartRender();
}
function cartClear() {
  CART = [];
  cartSave();
  cartRender();
}

// Підсвітка кнопок «У кошик» на картках + лічильник у шапці
function cartSyncButtons() {
  const ids = new Set(CART.map((i) => i.id));
  document.querySelectorAll('.pcard[data-id]').forEach((card) => {
    const inCart = ids.has(card.dataset.id);
    card.classList.toggle('in-cart', inCart);
    const btn = card.querySelector('[data-add-cart]');
    if (btn) {
      btn.classList.toggle('in-cart', inCart);
      const lbl = btn.querySelector('[data-add-label]');
      if (lbl) lbl.textContent = inCart ? 'У кошику' : 'У кошик';
    }
  });

  const badge = document.getElementById('cartCount');
  if (badge) {
    const n = cartCount();
    const prev = badge.textContent;
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.hidden = n === 0;
    if (n > 0 && prev !== badge.textContent) {
      badge.classList.remove('bump');
      void badge.offsetWidth;      // перезапуск анімації
      badge.classList.add('bump');
    }
  }
}

function cartRender() {
  const list = document.getElementById('cartList');
  const empty = document.getElementById('cartEmpty');
  const foot = document.getElementById('cartFoot');
  const headCount = document.getElementById('cartHeadCount');
  if (!list) return;

  cartSyncButtons();

  list.innerHTML = CART.map((i) => `
    <div class="cart-item" data-cart-id="${esc(i.id)}">
      <div class="cart-item-img">${i.photo ? `<img src="${esc(i.photo)}" alt="">` : '🔧'}</div>
      <div>
        <div class="cart-item-name" title="${esc(i.title)}">${esc(i.title)}</div>
        ${i.sku ? `<div class="cart-item-sku">Артикул: ${esc(i.sku)}</div>` : ''}
        <div class="cart-item-row">
          <span class="cart-qty">
            <button type="button" data-qty="-1" aria-label="Менше">−</button>
            <span>${i.qty}</span>
            <button type="button" data-qty="1" aria-label="Більше">+</button>
          </span>
          <span class="cart-item-price">${money(i.num * i.qty)}</span>
          <button type="button" class="cart-item-del" data-del title="Прибрати">✕</button>
        </div>
      </div>
    </div>`).join('');

  const n = cartCount();
  if (empty) empty.hidden = n > 0;
  if (foot) foot.hidden = n === 0;
  if (headCount) headCount.textContent = n ? '(' + partsLabel(n) + ')' : '';
  const totalEl = document.getElementById('cartTotal');
  if (totalEl) totalEl.textContent = money(cartTotal());
}

function cartToggle(open) {
  const drawer = document.getElementById('cartDrawer');
  const overlay = document.getElementById('cartOverlay');
  if (!drawer || !overlay) return;
  const show = open == null ? drawer.hidden : !!open;
  drawer.hidden = !show;
  overlay.hidden = !show;
  document.body.style.overflow = show ? 'hidden' : '';
  if (show) cartRender();
}

// Текст замовлення для копіювання / відправлення
function cartOrderText() {
  const c = window.SITE_CONTENT || {};
  const name = (c.site && c.site.name) || '';
  const lines = CART.map((i, n) =>
    (n + 1) + '. ' + i.title + (i.sku ? ' (арт. ' + i.sku + ')' : '') +
    ' — ' + i.qty + ' шт × ' + money(i.num) + ' = ' + money(i.num * i.qty)
  );
  return 'Замовлення' + (name ? ' — ' + name : '') + ':\n' +
    lines.join('\n') + '\n\nРазом: ' + money(cartTotal());
}

function cartCopyList() {
  const text = cartOrderText();
  const done = () => toastMsg('Скопійовано! Надішліть текст нам.');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
  } else fallbackCopy(text, done);
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
  document.body.removeChild(ta);
}

// Невелике повідомлення-сповіщення
function toastMsg(text) {
  let el = document.getElementById('siteToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'siteToast';
    el.className = 'site-toast';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastMsg._t);
  toastMsg._t = setTimeout(() => el.classList.remove('show'), 2600);
}

// Ліве меню категорій (іконки з адмінки, підкатегорії — через кому в полі «subs»)
function buildCatalogCats(parts) {
  const cats = Array.isArray(parts.categories) ? parts.categories : [];
  const items = Array.isArray(parts.items) ? parts.items : [];
  const count = (id, sub) => items.filter((p) => p.cat === id && (!sub || p.sub === sub)).length;
  const labels = {};

  let html = `<button type="button" class="cat-btn cat-all" data-cat="all">
      <span class="cat-ico-all" aria-hidden="true">▦</span>
      <span class="cat-label">Усі товари</span>
      <span class="cat-count">${items.length}</span>
    </button>`;

  cats.forEach((cat) => {
    labels[cat.id] = cat.label || cat.id;
    const subs = String(cat.subs || '').split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ name, n: count(cat.id, name) }))
      .filter((s) => s.n > 0);

    html += `<div class="cat-group" data-group="${esc(cat.id)}">
      <div class="cat-row">
        <button type="button" class="cat-btn" data-cat="${esc(cat.id)}">
          ${cat.photo ? `<img class="cat-ico" src="${esc(cat.photo)}" alt="" loading="lazy">` : '<span class="cat-ico-all" aria-hidden="true">▦</span>'}
          <span class="cat-label">${esc(cat.label || cat.id)}</span>
          <span class="cat-count">${count(cat.id)}</span>
        </button>
        ${subs.length ? `<button type="button" class="cat-arrow" data-toggle-cat="${esc(cat.id)}" aria-label="Підкатегорії: ${esc(cat.label || '')}">
          <svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M9 6l6 6-6 6z"/></svg>
        </button>` : ''}
      </div>
      ${subs.length ? `<div class="cat-subs">${subs.map((s) => `
        <button type="button" class="cat-sub" data-cat="${esc(cat.id)}" data-sub="${esc(s.name)}">
          <span>${esc(s.name)}</span><span class="cat-count">${s.n}</span>
        </button>`).join('')}
      </div>` : ''}
    </div>`;
  });

  CATALOG.labels = labels;
  return html;
}

// Фільтр товарів за категорією / підкатегорією
function applyCatalogFilter(cat, sub, opts) {
  opts = opts || {};
  cat = cat || 'all';
  sub = sub || '';
  const grid = document.getElementById('partsGrid');
  if (!grid) return;

  const labels = CATALOG.labels || {};
  if (cat !== 'all' && !labels[cat]) { cat = 'all'; sub = ''; }
  if (cat === 'all') sub = '';

  // Пошуковий запит: кілька слів через пробіл — усі мають збігатися.
  // Якщо є запит — шукаємо по всьому каталогу, незалежно від вибраної категорії.
  const words = String(CATALOG.q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searching = words.length > 0;

  let shown = 0;
  const cards = grid.querySelectorAll('.pcard');
  cards.forEach((card) => {
    const okCat = searching
      ? true
      : (cat === 'all' || card.dataset.cat === cat) && (!sub || card.dataset.sub === sub);
    const hay = card.dataset.search || '';
    const okSearch = !searching || words.every((w) => hay.indexOf(w) !== -1);
    const ok = okCat && okSearch;
    card.hidden = !ok;
    if (ok) shown += 1;
  });

  CATALOG.cat = cat;
  CATALOG.sub = sub;

  document.querySelectorAll('#catalogShell .cat-btn').forEach((btn) => {
    const btnSub = btn.dataset.sub || '';
    let active;
    if (btnSub) active = !!sub && btn.dataset.cat === cat && btnSub === sub;
    else if (btn.classList.contains('cat-all')) active = cat === 'all';
    else active = !sub && btn.dataset.cat === cat;
    btn.classList.toggle('active', active);
  });
  document.querySelectorAll('#catalogShell .cat-sub').forEach((btn) => {
    btn.classList.toggle('active', !!sub && btn.dataset.cat === cat && btn.dataset.sub === sub);
  });
  document.querySelectorAll('#catalogShell .cat-group').forEach((group) => {
    group.classList.toggle('active', !!cat && cat !== 'all' && group.dataset.group === cat);
    if (sub && group.dataset.group === cat) group.classList.add('open');
  });
  document.querySelectorAll('#catalogShell .cat-arrow').forEach((arrow) => {
    arrow.classList.toggle('active', !!cat && cat !== 'all' && arrow.dataset.toggleCat === cat);
  });

  const current = document.getElementById('sideCurrent');
  if (current) {
    current.textContent = cat === 'all' ? 'Усі товари' : (labels[cat] || '') + (sub ? ' · ' + sub : '');
  }

  const total = cards.length;
  const hasQuery = words.length > 0;
  const countEl = document.getElementById('partsCount');
  if (countEl) {
    countEl.textContent = (cat === 'all' && !sub && !hasQuery)
      ? 'Показано ' + partsLabel(total)
      : 'Показано ' + partsLabel(shown) + ' з ' + total;
  }
  const reset = document.getElementById('partsReset');
  if (reset) reset.hidden = (cat === 'all' && !sub && !hasQuery);
  const empty = document.getElementById('partsEmpty');
  if (empty) {
    empty.hidden = shown > 0;
    empty.textContent = hasQuery
      ? 'За запитом «' + String(CATALOG.q).trim() + '» нічого не знайдено.'
      : 'У цій категорії поки немає товарів.';
  }
  grid.hidden = shown === 0 && total > 0;

  if (opts.closeSide) {
    document.getElementById('catalogSide')?.classList.remove('open');
    document.getElementById('sideToggle')?.setAttribute('aria-expanded', 'false');
  }
}

// Слайдер банерів
function sliderGo(n) {
  const track = document.getElementById('sliderTrack');
  const slides = track ? track.querySelectorAll('.slide') : [];
  if (!slides.length) return;
  const count = slides.length;
  CATALOG.sliderIdx = ((n % count) + count) % count;
  track.style.transform = 'translateX(-' + (CATALOG.sliderIdx * 100) + '%)';
  document.querySelectorAll('#sliderDots .slider-dot').forEach((dot, i) => {
    dot.classList.toggle('active', i === CATALOG.sliderIdx);
  });
}

function restartSliderTimer() {
  clearInterval(CATALOG.sliderTimer);
  if (CATALOG.sliderCount > 1) {
    CATALOG.sliderTimer = setInterval(() => sliderGo(CATALOG.sliderIdx + 1), 5500);
  }
}

function initSlider() {
  const slides = document.querySelectorAll('#sliderTrack .slide');
  CATALOG.sliderCount = slides.length;
  if (!slides.length) {
    clearInterval(CATALOG.sliderTimer);
    return;
  }
  if (CATALOG.sliderIdx >= slides.length) CATALOG.sliderIdx = 0;
  sliderGo(CATALOG.sliderIdx);
  restartSliderTimer();
}

function renderContent(c) {
  if (!c) return;

  // --- Шапка / SEO ---
  if (c.site) {
    if (c.site.title) document.title = c.site.title;
    setText('siteTitle', c.site.title);
    const desc = document.getElementById('siteDesc');
    if (desc && c.site.description) desc.setAttribute('content', c.site.description);

    setText('headerPhoneText', c.site.phone);
    const phoneLink = document.getElementById('headerPhoneLink');
    if (phoneLink && c.site.phoneHref) phoneLink.setAttribute('href', 'tel:' + c.site.phoneHref);

    document.querySelectorAll('.logo-text').forEach((el) => { el.textContent = c.site.name; });

    // Контакти
    setText('cPhone', c.site.phone);
    setText('cHours', c.site.hours);
    setText('cEmail', c.site.email);
    setText('cAddress', c.site.address);
    setText('footerCopy', c.site.copyright);

    // Порожні контакти не показуємо — щоб не було пустих рядків з іконками
    const contactList = document.querySelector('.contact-list');
    if (contactList) {
      contactList.querySelectorAll('li').forEach((li) => {
        const main = li.querySelector('strong');
        li.hidden = !main || !main.textContent.trim();
      });
    }
    const headerPhone = document.querySelector('.header-phone');
    if (headerPhone) headerPhone.hidden = !String(c.site.phone || '').trim();
  }

  // --- Меню ---
  if (Array.isArray(c.nav) && c.nav.length) {
    const nav = document.getElementById('nav');
    if (nav) {
      nav.innerHTML = c.nav
        .map((n) => `<a href="${n.href}" class="nav-link">${n.label}</a>`)
        .join('');
    }
  }
  // --- Послуги ---
  if (c.services) {
    setText('servicesTag', c.services.tag);
    setText('servicesTitle', c.services.title);
    setText('servicesSub', c.services.subtitle);

    if (Array.isArray(c.services.items) && c.services.items.length) {
      const grid = document.getElementById('servicesGrid');
      if (grid) {
        grid.innerHTML = c.services.items
          .map((s) => `
          <article class="card" data-reveal>
            ${photoBox(s.photo, s.title, 'card-photo')}
            <div class="card-icon">${s.icon || '🔧'}</div>
            <h3 class="card-title">${s.title || ''}</h3>
            <p class="card-text">${s.text || ''}</p>
            ${s.price ? `<div class="card-price">${s.price}</div>` : ''}
          </article>`)
          .join('');
      }
    }
  }

  // --- Запчастини (каталог) ---
  if (c.parts) {
    const catsBox = document.getElementById('partsCats');
    if (catsBox) catsBox.innerHTML = buildCatalogCats(c.parts);

    // --- Сітка товарів ---
    const items = Array.isArray(c.parts.items) ? c.parts.items : [];
    const catById = {};
    (Array.isArray(c.parts.categories) ? c.parts.categories : []).forEach((cat) => { catById[cat.id] = cat; });
    const orderHref = (c.site && c.site.phoneHref) ? 'tel:' + esc(c.site.phoneHref) : '#contacts';

    const grid = document.getElementById('partsGrid');
    if (grid) {
      grid.innerHTML = items.map((p, idx) => {
        const cat = catById[p.cat] || {};
        const stockCls = p.stock === 'in' ? 'in' : (p.stock === 'order' ? 'order' : '');
        const stockText = (p.stock !== 'none' && String(p.stockText || '').trim()) ? String(p.stockText).trim() : '';
        const photo = p.photo
          ? `<img src="${esc(p.photo)}" alt="${esc(p.title || '')}" loading="lazy">`
          : `<span class="pcard-noimg">${cat.photo ? `<img src="${esc(cat.photo)}" alt="">` : '🔧'}</span>`;
        // Текст для пошуку: назва + артикул + категорія + підкатегорія
        const haystack = [p.title, p.sku, p.sub, cat.label].filter(Boolean).join(' ').toLowerCase();
        // Унікальний id товару для кошика
        const cartId = String(p.sku || '').trim() || ('i' + idx);
        return `<article class="pcard" data-cat="${esc(p.cat || '')}" data-sub="${esc(p.sub || '')}" data-search="${esc(haystack)}"
          data-id="${esc(cartId)}" data-title="${esc(p.title || '')}" data-sku="${esc(p.sku || '')}"
          data-price="${esc(p.price || '')}" data-photo="${esc(p.photo || '')}"
          data-description="${esc(p.description || '')}">
          <div class="pcard-img">${photo}</div>
          <div class="pcard-body">
            ${stockText ? `<div class="pcard-stock ${stockCls}">${esc(stockText)}</div>` : ''}
            <h3 class="pcard-name" title="${esc(p.title || '')}">${esc(p.title || '')}</h3>
            ${p.sku ? `<div class="pcard-sku">Артикул: ${esc(p.sku)}</div>` : ''}
            <div class="pcard-foot">
              <div class="pcard-price">${esc(p.price || '')}</div>
              <div class="pcard-btns">
                <button type="button" class="pcard-add" data-add-cart title="Додати в кошик">
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4m10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4M7.16 14h9.45a2 2 0 0 0 1.96-1.62l1.68-7A1 1 0 0 0 19.3 4H5.21l-.94-2H1v2h2l3.6 7.59-1.35 2.44A2 2 0 0 0 7 18h12v-2H7.42a.25.25 0 0 1-.22-.37L8.1 14Z"/></svg>
                  <span data-add-label>У кошик</span>
                </button>
                <a class="pcard-order" href="${orderHref}">${esc(p.order || 'Замовити')}</a>
              </div>
            </div>
          </div>
        </article>`;
      }).join('');
    }

    applyCatalogFilter(CATALOG.cat, CATALOG.sub);
    cartSyncButtons();   // підсвітити «У кошику» після перемальовування сітки
  }

  // --- Відгуки ---
  if (c.reviews) {
    setText('reviewsTag', c.reviews.tag);
    setText('reviewsTitle', c.reviews.title);
    setText('reviewsSub', c.reviews.subtitle);

    if (Array.isArray(c.reviews.items) && c.reviews.items.length) {
      const grid = document.getElementById('reviewsGrid');
      if (grid) {
        grid.innerHTML = c.reviews.items
          .map((r) => `
          <article class="review" data-reveal>
            <div class="review-stars">${'★'.repeat(Math.max(0, Math.min(5, Number(r.stars) || 5)))}</div>
            <p class="review-text">${r.text || ''}</p>
            <div class="review-author"><span class="avatar">${r.avatar || ''}</span><div><strong>${r.name || ''}</strong><span>${r.role || ''}</span></div></div>
          </article>`)
          .join('');
      }
    }
  }

  // --- Контакти ---
  if (c.contacts) {
    setText('contactsTag', c.contacts.tag);
    setText('contactsTitle', c.contacts.title);
  }

  // --- Футер ---
  if (Array.isArray(c.footerLinks) && c.footerLinks.length) {
    const box = document.getElementById('footerLinks');
    if (box) {
      box.innerHTML = c.footerLinks.map((l) => {
        // Для посилання «Вхід» додаємо id, щоб JavaScript міг підключити обробник
        const idAttr = l.label === 'Вхід' ? ' id="loginLink"' : '';
        const titleAttr = l.title ? ` title="${l.title}"` : '';
        return `<a href="${l.href}"${idAttr}${titleAttr}>${l.label}</a>`;
      }).join('');
    }
  }

  // --- Порожні секції ховаємо (з'являться, щойно додаси вміст) ---
  toggleSection('services', c.services && Array.isArray(c.services.items) && c.services.items.length > 0);
  toggleSection('parts',    c.parts    && Array.isArray(c.parts.items)    && c.parts.items.length > 0);
  toggleSection('reviews',  c.reviews  && Array.isArray(c.reviews.items)  && c.reviews.items.length > 0);
  const siteInfo = c.site || {};
  toggleSection('contacts', [siteInfo.phone, siteInfo.email, siteInfo.address]
    .some((v) => String(v || '').trim().length > 0));

  // Якщо в меню немає жодного видимого пункту — ховаємо кнопку меню
  const burgerBtn = document.getElementById('burger');
  const navBox = document.getElementById('nav');
  if (burgerBtn && navBox) {
    const anyVisible = Array.from(navBox.querySelectorAll('.nav-link')).some((a) => !a.hidden);
    burgerBtn.hidden = !anyVisible;
  }
}

let LAST_RENDERED = '';

function renderIfChanged(data) {
  const json = JSON.stringify(data);
  if (!data || json === LAST_RENDERED) return false;
  LAST_RENDERED = json;
  renderContent(data);
  return true;
}

/*
  Сайт сам перевіряє, чи не змінився контент (раз у 5 секунд).
  Тобто правки в адмінці з'являються тут самі — F5 не потрібен.
*/
function startLiveRefresh() {
  if (location.protocol === 'file:') return;   // у file:// сервера немає
  setInterval(async () => {
    try {
      const res = await fetch('content.json', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data === 'object' && Object.keys(data).length) {
        renderIfChanged(data);
      }
    } catch (err) {
      // сервер недоступний — просто чекаємо наступної спроби
    }
  }, 5000);
}

async function loadContent() {
  // Через сервер підтягуємо найсвіжіший вміст
  if (location.protocol !== 'file:') {
    try {
      const res = await fetch('content.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object' && Object.keys(data).length) {
          renderIfChanged(data);
          return;
        }
      }
    } catch (err) {
      // сервер недоступний — переходимо до вбудованої копії нижче
    }
  }

  // file:// або сервер недоступний — беремо копію з content.js
  if (window.SITE_CONTENT && typeof window.SITE_CONTENT === 'object') {
    renderIfChanged(window.SITE_CONTENT);
  }
}

/* ============ 2. Ініціалізація після контенту ============ */

function init() {
  const root = document.documentElement;
  const themeToggle = document.getElementById('themeToggle');
  const savedTheme = localStorage.getItem('agroteh-theme');

  if (savedTheme) root.setAttribute('data-theme', savedTheme);

  themeToggle?.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    localStorage.setItem('agroteh-theme', next);
  });

  // --- Шапка: тень при скроллі + кнопка "нагору" ---
  const header = document.getElementById('header');
  const toTop = document.getElementById('toTop');

  const onScroll = () => {
    header?.classList.toggle('scrolled', window.scrollY > 8);
    toTop?.classList.toggle('show', window.scrollY > 600);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  toTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  // --- Кошик ---
  cartLoad();
  cartRender();

  document.getElementById('cartBtn')?.addEventListener('click', () => cartToggle());
  document.getElementById('cartClose')?.addEventListener('click', () => cartToggle(false));
  document.getElementById('cartOverlay')?.addEventListener('click', () => cartToggle(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cartToggle(false);
  });

  // Кліки всередині панелі кошика (делегування — список перемальовується)
  document.getElementById('cartDrawer')?.addEventListener('click', (e) => {
    const row = e.target.closest('.cart-item');
    if (!row) return;
    const id = row.dataset.cartId;
    if (e.target.closest('[data-del]')) { cartRemove(id); return; }
    const q = e.target.closest('[data-qty]');
    if (q) {
      const it = CART.find((i) => i.id === id);
      if (it) cartSetQty(id, it.qty + Number(q.dataset.qty));
    }
  });

  document.getElementById('cartClear')?.addEventListener('click', () => {
    if (CART.length && confirm('Очистити кошик?')) cartClear();
  });

  // Телефон для кнопки «Замовити по телефону»
  const orderBtn = document.getElementById('cartOrder');
  if (orderBtn) {
    const setTel = () => {
      const c = window.SITE_CONTENT || {};
      const href = (c.site && c.site.phoneHref) ? 'tel:' + c.site.phoneHref : '';
      if (href) {
        orderBtn.setAttribute('href', href);
      } else {
        // Телефону ще немає — кнопка копіює список замовлення
        orderBtn.removeAttribute('href');
        orderBtn.innerHTML = '📋 Скопіювати замовлення';
        orderBtn.title = 'Номер телефону ще не вказано в адмінці';
      }
    };
    setTel();
    orderBtn.addEventListener('click', (e) => {
      if (!orderBtn.getAttribute('href')) {
        e.preventDefault();
        cartCopyList();
      }
    });
  }

  // Скопіювати список товарів
  document.getElementById('cartCopy')?.addEventListener('click', cartCopyList);

  // --- Мобільне меню ---
  const burger = document.getElementById('burger');
  const nav = document.getElementById('nav');

  burger?.addEventListener('click', () => nav.classList.toggle('open'));
  nav?.addEventListener('click', (e) => {
    if (e.target.classList.contains('nav-link')) nav.classList.remove('open');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') nav?.classList.remove('open');
  });

  // --- Поява блоків при прокрутці ---
  const revealItems = document.querySelectorAll('[data-reveal]');

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    revealItems.forEach((el) => io.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add('visible'));
  }

  // --- Каталог: категорії, фільтр (делегування — живе після перемальовування) ---
  const catalogShell = document.getElementById('catalogShell');
  const catalogSide = document.getElementById('catalogSide');
  const sideToggle = document.getElementById('sideToggle');

  sideToggle?.addEventListener('click', () => {
    const open = catalogSide.classList.toggle('open');
    sideToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  catalogShell?.addEventListener('click', (e) => {
    const toggle = e.target.closest('.cat-arrow');
    if (toggle) {
      e.preventDefault();
      const group = toggle.closest('.cat-group');
      if (group) {
        const willOpen = !group.classList.contains('open');
        document.querySelectorAll('#catalogShell .cat-group.open').forEach((g) => {
          if (g !== group) g.classList.remove('open');
        });
        group.classList.toggle('open', willOpen);
      }
      return;
    }

    // Кнопка «У кошик» на картці товару
    const addBtn = e.target.closest('[data-add-cart]');
    if (addBtn) {
      const card = addBtn.closest('.pcard');
      if (card && card.dataset.id) {
        cartAdd({
          id: card.dataset.id,
          title: card.dataset.title || '',
          sku: card.dataset.sku || '',
          price: card.dataset.price || '',
          num: priceNum(card.dataset.price),
          photo: card.dataset.photo || '',
        });
        toastMsg('Додано в кошик: ' + (card.dataset.title || ''));
      }
      return;
    }

    // Кнопка «Редагувати» (адмін-режим)
    const editBtn = e.target.closest('.pcard-edit');
    if (editBtn) {
      e.stopPropagation();
      const card = editBtn.closest('.pcard');
      if (card) openEditModal(card);
      return;
    }

    const resetBtn = e.target.closest('#partsReset');
    if (resetBtn) {
      const inp = document.getElementById('partsSearch');
      if (inp) inp.value = '';
      CATALOG.q = '';
      toggleSearchClear('');
      applyCatalogFilter('all', '', { closeSide: true });
      return;
    }

    const subBtn = e.target.closest('.cat-sub');
    if (subBtn) {
      applyCatalogFilter(subBtn.dataset.cat, subBtn.dataset.sub, { closeSide: true });
      return;
    }

    const catBtn = e.target.closest('.cat-btn');
    if (catBtn) {
      applyCatalogFilter(catBtn.dataset.cat || 'all', '', { closeSide: true });
      return;
    }
  });

  // --- Пошук по каталогу ---
  const searchInput = document.getElementById('partsSearch');
  const searchClear = document.getElementById('searchClear');

  function toggleSearchClear(q) {
    if (searchClear) searchClear.hidden = !String(q || '').trim();
  }

  if (searchInput) {
    toggleSearchClear(searchInput.value);
    // Затримка 180 мс — щоб не фільтрувати на кожну клавішу
    let searchTimer = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        CATALOG.q = searchInput.value;
        toggleSearchClear(CATALOG.q);
        applyCatalogFilter(CATALOG.cat, CATALOG.sub);
      }, 180);
    });
    // Enter — одразу застосувати (без очікування)
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(searchTimer);
        CATALOG.q = searchInput.value;
        toggleSearchClear(CATALOG.q);
        applyCatalogFilter(CATALOG.cat, CATALOG.sub);
      }
      if (e.key === 'Escape' && searchInput.value) {
        searchInput.value = '';
        CATALOG.q = '';
        toggleSearchClear('');
        applyCatalogFilter(CATALOG.cat, CATALOG.sub);
      }
    });
  }

  if (searchClear) {
    searchClear.addEventListener('click', () => {
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      CATALOG.q = '';
      toggleSearchClear('');
      applyCatalogFilter(CATALOG.cat, CATALOG.sub);
    });
  }

  // --- Підсвітка активного пункту меню ---
  const sections = document.querySelectorAll('section[id]');

  if ('IntersectionObserver' in window) {
    const navIO = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          document.querySelectorAll('.nav-link').forEach((link) => {
            link.classList.toggle('active', link.getAttribute('href') === '#' + entry.target.id);
          });
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px' });

    sections.forEach((s) => navIO.observe(s));
  }

  // --- АДМІН-РЕЖИМ ---
  initAdminMode();
}

/* ============ АДМІН-РЕЖИМ ============ */

let ADMIN = false;
let EDITING_SKU = null;

function initAdminMode() {
  // Перевіряємо, чи користувач уже залогінений
  checkAdminStatus();

  // Кнопка «Вхід» у футері — делегування на document (працює навіть після перерендерингу футера)
  document.addEventListener('click', (e) => {
    const link = e.target.closest('#loginLink');
    if (link) {
      e.preventDefault();
      openLoginModal();
    }
  });

  // Закриття модалки входу
  document.getElementById('loginClose')?.addEventListener('click', closeLoginModal);
  document.getElementById('loginOverlay')?.addEventListener('click', closeLoginModal);

  // Відправлення форми входу
  document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = document.getElementById('loginPw').value;
    const err = document.getElementById('loginErr');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pw }),
      });
      if (res.ok) {
        closeLoginModal();
        ADMIN = true;
        showAdminBanner();
        addEditButtons();
        toastMsg('✅ Вхід успішний! Режим адміністратора увімкнено.');
      } else if (res.status === 401) {
        err.textContent = 'Невірний пароль';
        err.hidden = false;
        document.getElementById('loginPw').value = '';
      } else {
        // Немає сервера (GitHub Pages: 404/405) — редагування можливе лише локально
        err.textContent = '⚠️ Редагування доступне лише на локальному сайті (127.0.0.1:8777)';
        err.hidden = false;
      }
    } catch (e) {
      err.textContent = 'Помилка з\'єднання';
      err.hidden = false;
    }
  });

  // Вихід з адмін-режиму
  document.getElementById('adminLogout')?.addEventListener('click', () => {
    ADMIN = false;
    hideAdminBanner();
    removeEditButtons();
    toastMsg('👋 Ви вийшли з режиму адміністратора.');
  });

  // Закриття модалки редагування
  document.getElementById('editClose')?.addEventListener('click', closeEditModal);
  document.getElementById('editOverlay')?.addEventListener('click', closeEditModal);
  document.getElementById('editCancel')?.addEventListener('click', closeEditModal);

  // Завантаження нового фото
  document.getElementById('editPhoto')?.addEventListener('change', handlePhotoUpload);

  // Збереження товару
  document.getElementById('editForm')?.addEventListener('submit', handleSaveProduct);

  // Escape закриває модалки
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLoginModal();
      closeEditModal();
    }
  });
}

async function checkAdminStatus() {
  try {
    const res = await fetch('/api/admin-check', { cache: 'no-store' });
    if (res.ok) {
      ADMIN = true;
      showAdminBanner();
      addEditButtons();
    }
  } catch (e) {
    // Не залогінений — просто ігноруємо
  }
}

function showAdminBanner() {
  const banner = document.getElementById('adminBanner');
  if (banner) {
    banner.hidden = false;
    // Зсуваємо шапку вниз, щоб банер не перекривав
    document.body.style.paddingTop = '40px';
  }
}

function hideAdminBanner() {
  const banner = document.getElementById('adminBanner');
  if (banner) {
    banner.hidden = true;
    document.body.style.paddingTop = '';
  }
}

function addEditButtons() {
  if (!ADMIN) return;
  document.querySelectorAll('.pcard-img').forEach((imgBox) => {
    if (imgBox.querySelector('.pcard-edit')) return; // вже є
    const card = imgBox.closest('.pcard');
    if (!card) return;
    const sku = card.dataset.sku || '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pcard-edit';
    btn.textContent = '✏️ Редагувати';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      openEditModal(card);
    });
    imgBox.appendChild(btn);
  });
}

function removeEditButtons() {
  document.querySelectorAll('.pcard-edit').forEach((btn) => btn.remove());
}

function openLoginModal() {
  document.getElementById('loginOverlay').hidden = false;
  document.getElementById('loginModal').hidden = false;
  document.getElementById('loginPw').value = '';
  document.getElementById('loginErr').hidden = true;
  document.getElementById('loginPw').focus();
}

function closeLoginModal() {
  document.getElementById('loginOverlay').hidden = true;
  document.getElementById('loginModal').hidden = true;
}

function openEditModal(card) {
  const sku = card.dataset.sku || '';
  const title = card.dataset.title || '';
  const price = card.dataset.price || '';
  const photo = card.dataset.photo || '';
  const description = card.dataset.description || '';
  const stock = card.querySelector('.pcard-stock')?.classList.contains('in') ? 'in'
    : card.querySelector('.pcard-stock')?.classList.contains('order') ? 'order' : 'none';
  const stockText = card.querySelector('.pcard-stock')?.textContent || '';

  EDITING_SKU = sku;

  document.getElementById('editTitle').value = title;
  document.getElementById('editSku').value = sku;
  document.getElementById('editPrice').value = price;
  document.getElementById('editStock').value = stock;
  document.getElementById('editStockText').value = stockText;
  document.getElementById('editDesc').value = description;
  document.getElementById('editPhotoUrl').value = photo;

  // Прев'ю фото
  const previewImg = document.getElementById('editPreviewImg');
  const previewEmpty = document.getElementById('editPreviewEmpty');
  if (photo) {
    previewImg.src = photo;
    previewImg.hidden = false;
    previewEmpty.hidden = true;
  } else {
    previewImg.hidden = true;
    previewEmpty.hidden = false;
  }

  document.getElementById('editOverlay').hidden = false;
  document.getElementById('editModal').hidden = false;
}

function closeEditModal() {
  document.getElementById('editOverlay').hidden = true;
  document.getElementById('editModal').hidden = true;
  EDITING_SKU = null;
}

async function handlePhotoUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const previewImg = document.getElementById('editPreviewImg');
  const previewEmpty = document.getElementById('editPreviewEmpty');

  // Локальне прев'ю
  const reader = new FileReader();
  reader.onload = (ev) => {
    previewImg.src = ev.target.result;
    previewImg.hidden = false;
    previewEmpty.hidden = true;
  };
  reader.readAsDataURL(file);

  // Завантаження на сервер
  try {
    const formData = new FormData();
    formData.append('photo', file);
    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (res.ok && data.ok && data.url) {
      document.getElementById('editPhotoUrl').value = data.url;
      previewImg.src = data.url;
      toastMsg('📷 Фото завантажено!');
    } else {
      toastMsg('❌ Помилка завантаження фото', 3000);
    }
  } catch (err) {
    toastMsg('❌ Помилка: ' + err.message, 3000);
  }
}

async function handleSaveProduct(e) {
  e.preventDefault();
  if (!EDITING_SKU) return;

  const update = {
    sku: EDITING_SKU,
    title: document.getElementById('editTitle').value.trim(),
    price: document.getElementById('editPrice').value.trim(),
    photo: document.getElementById('editPhotoUrl').value.trim(),
    description: document.getElementById('editDesc').value.trim(),
    stock: document.getElementById('editStock').value,
    stockText: document.getElementById('editStockText').value.trim(),
  };

  try {
    const res = await fetch('/api/product', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      closeEditModal();
      toastMsg('✅ Товар збережено!', 2000);
      // Оновлюємо локальні дані та перерисовуємо
      if (window.SITE_CONTENT && window.SITE_CONTENT.parts && window.SITE_CONTENT.parts.items) {
        const item = window.SITE_CONTENT.parts.items.find(i => i.sku === EDITING_SKU);
        if (item) Object.assign(item, update);
      }
      // Оновлюємо картку на сторінці
      const card = document.querySelector(`.pcard[data-sku="${EDITING_SKU}"]`);
      if (card) {
        card.dataset.title = update.title;
        card.dataset.price = update.price;
        card.dataset.photo = update.photo;
        card.dataset.description = update.description || '';
        card.querySelector('.pcard-name').textContent = update.title;
        card.querySelector('.pcard-price').textContent = update.price;
        if (update.photo) {
          card.querySelector('.pcard-img img')?.setAttribute('src', update.photo);
        }
      }
    } else {
      toastMsg('❌ ' + (data.error || 'Помилка збереження'), 3000);
    }
  } catch (err) {
    toastMsg('❌ Помилка: ' + err.message, 3000);
  }
}

/* ============ Старт ============ */

loadContent().then(() => {
  init();
  startLiveRefresh();
});
