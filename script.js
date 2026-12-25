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

/* --- Лічильники в hero: стійкі до перемальовування контенту --- */
let COUNTERS_DONE = false;       // анімація вже відбулась
let COUNTERS_OBSERVED = false;   // observer уже підключено

const counterFinalText = (el) => {
  const t = parseInt(el.dataset.count, 10) || 0;
  return t.toLocaleString('uk-UA') + (t >= 90 ? '+' : '');
};

function animateCounters() {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = parseInt(el.dataset.count, 10) || 0;
    const duration = 1200;
    const start = performance.now();

    const step = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(target * eased);
      el.textContent = value.toLocaleString('uk-UA') + (target >= 90 && progress === 1 ? '+' : '');
      if (progress < 1) requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
  });
  COUNTERS_DONE = true;
}

function syncCounters() {
  const counters = document.querySelectorAll('[data-count]');
  if (!counters.length) return;

  // Після перемальовування сторінки — одразу показуємо фінальні числа,
  // щоб не було «0 років на ринку»
  if (COUNTERS_DONE) {
    counters.forEach((el) => { el.textContent = counterFinalText(el); });
    return;
  }

  if (COUNTERS_OBSERVED) return;      // уже чекаємо, коли блок з'явиться в екрані
  COUNTERS_OBSERVED = true;

  const box = counters[0].closest('.hero-stats') || counters[0];

  if (!('IntersectionObserver' in window)) {
    counters.forEach((el) => { el.textContent = counterFinalText(el); });
    COUNTERS_DONE = true;
    return;
  }

  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && !COUNTERS_DONE) {
      animateCounters();
      io.disconnect();
    }
  }, { threshold: 0.25 });

  io.observe(box);
}

/* ============ 1. Завантаження та рендер контенту ============ */

// Секцію без вмісту ховаємо — щоб на сайті не було пустих блоків.
// Заодно ховаємо посилання в меню/футері/хіро, що ведуть у цю порожню секцію,
// інакше клік по «Послуги»/«Запчастини» нікуди не прокручує.
function toggleSection(id, hasContent) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('is-empty', !hasContent);

  document.querySelectorAll('a[href="#' + id + '"]').forEach(function (link) {
    if (link.closest('header, footer, .hero')) link.hidden = !hasContent;
  });
}

/* ============ Каталог запчастин: стан і помічники ============ */

const CATALOG = {
  cat: 'all',
  sub: '',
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

  let shown = 0;
  const cards = grid.querySelectorAll('.pcard');
  cards.forEach((card) => {
    const ok = (cat === 'all' || card.dataset.cat === cat) && (!sub || card.dataset.sub === sub);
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
  const countEl = document.getElementById('partsCount');
  if (countEl) {
    countEl.textContent = (cat === 'all' && !sub)
      ? 'Показано ' + partsLabel(total)
      : 'Показано ' + partsLabel(shown) + ' з ' + total;
  }
  const reset = document.getElementById('partsReset');
  if (reset) reset.hidden = (cat === 'all' && !sub);
  const empty = document.getElementById('partsEmpty');
  if (empty) empty.hidden = shown > 0;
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
  // --- Hero ---
  if (c.hero) {
    setText('heroBadge', c.hero.badge);
    setText('heroTitleBefore', c.hero.titleBefore);
    setText('heroTitleAccent', c.hero.titleAccent);
    setText('heroTitleAfter', c.hero.titleAfter);
    setText('heroSub', c.hero.subtitle);
    setText('heroCta2', c.hero.ctaSecondary);

    if (Array.isArray(c.hero.stats) && c.hero.stats.length) {
      const box = document.getElementById('heroStats');
      if (box) {
        box.innerHTML = c.hero.stats
          .map((s) => {
            const n = Number(s.num) || 0;
            // одразу показуємо реальне число, а не 0 —
            // навіть якщо анімація не запуститься
            const shown = n.toLocaleString('uk-UA') + (n >= 90 ? '+' : '');
            return `<div class="stat"><span class="stat-num" data-count="${n}">${shown}</span><span class="stat-label">${s.label}</span></div>`;
          })
          .join('');
        syncCounters();
      }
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
    setText('partsTag', c.parts.tag);
    setText('partsTitle', c.parts.title);
    setText('partsSub', c.parts.subtitle);

    const catsBox = document.getElementById('partsCats');
    if (catsBox) catsBox.innerHTML = buildCatalogCats(c.parts);

    // --- Банери-слайдер ---
    const banners = Array.isArray(c.parts.banners) ? c.parts.banners : [];
    const slider = document.getElementById('partsSlider');
    const track = document.getElementById('sliderTrack');
    const dots = document.getElementById('sliderDots');
    const prevBtn = document.getElementById('sliderPrev');
    const nextBtn = document.getElementById('sliderNext');

    if (slider && track && dots) {
      if (banners.length) {
        slider.hidden = false;
        track.innerHTML = banners.map((b) => {
          const cat = b.cat || '';
          // порожній cat — банер просто веде до каталогу
          const text = (b.label || b.brand)
            ? `<div class="slide-text">${b.label ? `<span>${esc(b.label)}</span>` : ''}${b.brand ? `<b>${esc(b.brand)}</b>` : ''}</div>`
            : '';
          return `<a class="slide" href="#parts" data-cat="${esc(cat)}" data-sub="${esc(b.sub || '')}">
            ${b.photo ? `<img src="${esc(b.photo)}" alt="${esc(((b.label || '') + ' ' + (b.brand || '')).trim())}" loading="lazy">` : ''}
            <div class="slide-overlay">
              ${text}
              ${b.btn ? `<span class="slide-btn">${esc(b.btn)} <svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M5 11h11.2l-4.6-4.6L13 5l7 7-7 7-1.4-1.4 4.6-4.6H5z"/></svg></span>` : ''}
            </div>
          </a>`;
        }).join('');
        dots.innerHTML = banners.length > 1
          ? banners.map((_, i) => `<button type="button" class="slider-dot${i === 0 ? ' active' : ''}" data-slide="${i}" aria-label="Банер ${i + 1}"></button>`).join('')
          : '';
        if (prevBtn) prevBtn.hidden = banners.length <= 1;
        if (nextBtn) nextBtn.hidden = banners.length <= 1;
      } else {
        slider.hidden = true;
        track.innerHTML = '';
        dots.innerHTML = '';
      }
    }
    CATALOG.sliderIdx = 0;

    // --- Сітка товарів ---
    const items = Array.isArray(c.parts.items) ? c.parts.items : [];
    const catById = {};
    (Array.isArray(c.parts.categories) ? c.parts.categories : []).forEach((cat) => { catById[cat.id] = cat; });
    const orderHref = (c.site && c.site.phoneHref) ? 'tel:' + esc(c.site.phoneHref) : '#contacts';

    const grid = document.getElementById('partsGrid');
    if (grid) {
      grid.innerHTML = items.map((p) => {
        const cat = catById[p.cat] || {};
        const stockCls = p.stock === 'in' ? 'in' : (p.stock === 'order' ? 'order' : '');
        const stockText = (p.stock !== 'none' && String(p.stockText || '').trim()) ? String(p.stockText).trim() : '';
        const photo = p.photo
          ? `<img src="${esc(p.photo)}" alt="${esc(p.title || '')}" loading="lazy">`
          : `<span class="pcard-noimg">${cat.photo ? `<img src="${esc(cat.photo)}" alt="">` : '🔧'}</span>`;
        return `<article class="pcard" data-cat="${esc(p.cat || '')}" data-sub="${esc(p.sub || '')}">
          <div class="pcard-img">${photo}</div>
          <div class="pcard-body">
            ${stockText ? `<div class="pcard-stock ${stockCls}">${esc(stockText)}</div>` : ''}
            <h3 class="pcard-name" title="${esc(p.title || '')}">${esc(p.title || '')}</h3>
            ${p.sku ? `<div class="pcard-sku">Артикул: ${esc(p.sku)}</div>` : ''}
            <div class="pcard-foot">
              <div class="pcard-price">${esc(p.price || '')}</div>
              <a class="pcard-order" href="${orderHref}">${esc(p.order || 'Замовити')}</a>
            </div>
          </div>
        </article>`;
      }).join('');
    }

    applyCatalogFilter(CATALOG.cat, CATALOG.sub);
    initSlider();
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
      box.innerHTML = c.footerLinks.map((l) => `<a href="${l.href}">${l.label}</a>`).join('');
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
    header.classList.toggle('scrolled', window.scrollY > 8);
    toTop.classList.toggle('show', window.scrollY > 600);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  toTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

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

  // --- Лічильники в hero (логіка у syncCounters вище) ---
  syncCounters();

  // --- Каталог: категорії, слайдер, фільтр (делегування — живе після перемальовування) ---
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

    const resetBtn = e.target.closest('#partsReset');
    if (resetBtn) {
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

    const slide = e.target.closest('.slide');
    if (slide) {
      e.preventDefault();
      const cat = slide.dataset.cat || '';
      if (cat) {
        applyCatalogFilter(cat, slide.dataset.sub || '', { closeSide: true });
        document.getElementById('catalogShell')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    const dot = e.target.closest('.slider-dot');
    if (dot) {
      sliderGo(Number(dot.dataset.slide) || 0);
      return;
    }

    if (e.target.closest('#sliderPrev')) { sliderGo(CATALOG.sliderIdx - 1); return; }
    if (e.target.closest('#sliderNext')) { sliderGo(CATALOG.sliderIdx + 1); return; }
  });

  // Пауза автопрокрутки, поки курсор над слайдером
  const sliderEl = document.getElementById('partsSlider');
  sliderEl?.addEventListener('mouseenter', () => clearInterval(CATALOG.sliderTimer));
  sliderEl?.addEventListener('mouseleave', restartSliderTimer);

  // Свайп на телефоні
  let touchX = null;
  sliderEl?.addEventListener('touchstart', (e) => {
    touchX = e.touches[0] ? e.touches[0].clientX : null;
  }, { passive: true });
  sliderEl?.addEventListener('touchend', (e) => {
    if (touchX == null) return;
    const dx = (e.changedTouches[0] ? e.changedTouches[0].clientX : touchX) - touchX;
    touchX = null;
    if (Math.abs(dx) > 40) sliderGo(CATALOG.sliderIdx + (dx < 0 ? 1 : -1));
  }, { passive: true });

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
}

/* ============ Старт ============ */

loadContent().then(() => {
  init();
  startLiveRefresh();
});
