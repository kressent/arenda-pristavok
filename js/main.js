/* Скрипты одностраничника. Без сторонних библиотек. */
(function () {
  'use strict';

  /* ---------- Яндекс Метрика ----------
     Номер счётчика — в index.html, строка var YM_COUNTER.
     Счётчик грузится только после «Принять» на плашке cookie.
     Цели (завести в Метрике как «JavaScript-событие»):
       lead          — успешная отправка ЛЮБОЙ формы (только после ответа сервера ok);
       form_book     — то же, только форма «Бронь»;
       form_callback — то же, только окно «Перезвоните мне»;
       contact_click — клик по телефону, Telegram, WhatsApp или MAX. */
  var GOAL_LEAD = 'lead';
  var GOAL_CONTACT = 'contact_click';
  var CONSENT_KEY = 'cookie_choice'; // 'yes' | 'no'

  function counterId() { return String(window.YM_COUNTER || '').replace(/\D/g, ''); }

  function reachGoal(goal, params, done) {
    var id = counterId();
    if (typeof window.ym !== 'function' || !id) { if (done) done(); return; }
    var called = false;
    var finish = function () { if (!called) { called = true; if (done) done(); } };
    try { window.ym(Number(id), 'reachGoal', goal, params || {}, finish); } catch (e) { finish(); }
    if (done) setTimeout(finish, 800); // не ждём Метрику дольше 0,8 с
  }

  function loadMetrika() {
    var id = counterId();
    if (!id || window.ym) return;
    /* стандартный код Метрики */
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      k = e.createElement(t); a = e.getElementsByTagName(t)[0];
      k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');
    window.ym(Number(id), 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true, trackHash: true });
  }

  var body = document.body;
  var pageOpenedAt = Date.now();

  /* ---------- Режим проверки заглушек: ?check в адресе ---------- */
  if (/[?&]check\b/.test(location.search)) body.classList.add('check');

  /* ---------- Год в подвале ---------- */
  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Закреплённая шапка (вариант 2): фон появляется после начала прокрутки ---------- */
  var topBar = document.querySelector('.top[data-sticky]');
  if (topBar) {
    var onScroll = function () { topBar.classList.toggle('is-scrolled', window.scrollY > 40); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Окно «Перезвоните мне» ---------- */
  var openModalEl = null;
  var lastFocus = null;
  function openModal(id, source) {
    var modal = document.getElementById(id);
    if (!modal) return;
    var src = modal.querySelector('input[name="source"]');
    if (src) src.value = source || '';
    lastFocus = document.activeElement;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    body.classList.add('is-locked');
    openModalEl = modal;
    var first = modal.querySelector('input:not([type="hidden"]):not([tabindex="-1"])');
    if (first) setTimeout(function () { first.focus(); }, 50);
  }
  function closeModal() {
    if (!openModalEl) return;
    openModalEl.classList.remove('is-open');
    openModalEl.setAttribute('aria-hidden', 'true');
    openModalEl = null;
    body.classList.remove('is-locked');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('click', function (e) {
    var opener = e.target.closest('[data-modal]');
    if (opener) { e.preventDefault(); openModal(opener.getAttribute('data-modal'), opener.getAttribute('data-source')); return; }
    if (e.target.closest('[data-close]')) closeModal();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* ---------- Каталог из data/catalog.json ----------
     Один файл — и карточки, и список в форме брони. visible:false — приставки нет нигде.
     Порядок карточек = порядок в файле. Тексты вставляем через textContent (без HTML). */
  var CATALOG_URL = 'data/catalog.json';
  var bookForm = document.querySelector('#book form');
  var consoleSelect = document.getElementById('console-select');
  var cardsBox = document.getElementById('cards');

  function rub(n) { return Number(n).toLocaleString('ru-RU'); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function fullName(item) { return item.name + (item.gta6 ? ' + GTA 6' : ''); }

  function makeCard(item) {
    var card = el('article', 'card');
    card.id = 'console-' + item.id;

    // Картинка поверх тёмной подложки с названием. Нет файла — картинка убирается, остаётся подложка.
    var media = el('div', 'card-media' + (/^xbox/i.test(item.id) ? ' is-xbox' : ' is-ps'));
    media.appendChild(el('span', 'card-media-name', item.name));
    if (item.image) {
      var img = new Image();
      img.alt = fullName(item);
      img.width = 398; img.height = 450;
      img.loading = 'lazy'; img.decoding = 'async';
      img.addEventListener('load', function () { media.classList.add('has-img'); });
      img.addEventListener('error', function () { img.remove(); media.classList.remove('has-img'); });
      img.src = item.image;
      media.appendChild(img);
    }
    card.appendChild(media);

    var h = el('h3', null, item.name);
    if (item.gta6) { h.appendChild(document.createTextNode(' ')); h.appendChild(el('span', 'gta', '+ GTA 6')); }
    card.appendChild(h);

    if (item.kit && item.kit.length) {
      card.appendChild(el('p', 'kit-title', 'В комплекте'));
      var ul = el('ul', 'card-kit');
      item.kit.forEach(function (k) { ul.appendChild(el('li', null, k)); });
      card.appendChild(ul);
    }

    var price = el('div', 'price');
    var pr = el('div', 'price-val');
    var from = Number(item.price_from), to = Number(item.price_to);
    pr.appendChild(el('small', null, 'от '));
    pr.appendChild(el('b', null, rub(from)));
    if (to && to > from) { pr.appendChild(el('small', null, ' до ')); pr.appendChild(el('b', null, rub(to))); }
    pr.appendChild(el('small', 'per', ' ₽/сутки'));
    price.appendChild(pr);
    card.appendChild(price);

    var btn = el('a', 'btn btn-card', 'Забронировать');
    btn.href = '#book';
    btn.setAttribute('data-console', fullName(item));
    btn.setAttribute('aria-label', 'Забронировать ' + fullName(item));
    card.appendChild(btn);
    return card;
  }

  /* Выпадающий «Каталог» в шапке: те же видимые приставки, ссылка ведёт к карточке */
  function buildMenus(items) {
    document.querySelectorAll('[data-dd] .dd-list').forEach(function (ul) {
      ul.textContent = '';
      items.forEach(function (it) {
        var li = el('li');
        var a = el('a');
        a.href = '#console-' + it.id;
        a.setAttribute('data-pick', 'console-' + it.id);
        a.appendChild(el('span', 'dd-name', it.name));
        if (it.gta6) a.appendChild(el('span', 'dd-gta', '+ GTA 6'));
        a.appendChild(el('span', 'dd-price', 'от ' + rub(it.price_from) + ' ₽'));
        li.appendChild(a);
        ul.appendChild(li);
      });
    });
  }

  function renderCatalog(list) {
    var items = (Array.isArray(list) ? list : []).filter(function (it) {
      return it && it.visible !== false && it.name && Number(it.price_from) > 0;
    });
    if (!items.length) throw new Error('empty catalog');
    buildMenus(items);
    cardsBox.textContent = '';
    items.forEach(function (it) { cardsBox.appendChild(makeCard(it)); });

    if (consoleSelect) {
      var unknown = consoleSelect.querySelector('option[value="Пока не знаю"]');
      items.forEach(function (it) {
        var o = el('option', null, fullName(it));
        o.value = fullName(it);
        consoleSelect.insertBefore(o, unknown);
      });
      consoleSelect.selectedIndex = 0;
    }

    var min = Math.min.apply(null, items.map(function (it) { return Number(it.price_from); }));
    var minEl = document.getElementById('min-price');
    if (minEl && isFinite(min)) minEl.textContent = rub(min) + ' ₽';

    // плавное появление новых карточек (если оно включено ниже)
    if (window.__revealIO) cardsBox.querySelectorAll('.card').forEach(function (c) {
      if (c.getBoundingClientRect().top > window.innerHeight) { c.classList.add('reveal'); window.__revealIO.observe(c); }
    });
  }

  if (cardsBox) {
    fetch(CATALOG_URL, { cache: 'no-cache' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(renderCatalog)
      .catch(function () {
        var msg = document.getElementById('cards-msg');
        if (msg) msg.textContent = 'Каталог не загрузился. Обновите страницу или напишите нам — подскажем по наличию и ценам.';
      });
  }

  /* ---------- Выпадающее меню: наведение на компьютере, тап на телефоне, клавиатура ---------- */
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  document.querySelectorAll('[data-dd]').forEach(function (dd) {
    var btn = dd.querySelector('.dd-btn');
    var panel = dd.querySelector('.dd-panel');
    var timer = null, byHover = false;
    function links() { return Array.prototype.slice.call(panel.querySelectorAll('a')); }
    function setOpen(on) {
      clearTimeout(timer);
      dd.classList.toggle('is-open', on);
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (!on) byHover = false;
    }
    function isOpen() { return dd.classList.contains('is-open'); }
    dd.addEventListener('mouseenter', function () { if (!canHover.matches) return; if (!isOpen()) byHover = true; setOpen(true); });
    dd.addEventListener('mouseleave', function () { if (!canHover.matches) return; timer = setTimeout(function () { setOpen(false); }, 160); });
    btn.addEventListener('click', function () {
      if (byHover && isOpen()) { byHover = false; return; } // открыли наведением — клик меню не закрывает
      setOpen(!isOpen());
    });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); var l = links(); if (l[0]) l[0].focus(); }
    });
    panel.addEventListener('keydown', function (e) {
      var l = links(), i = l.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); l[(i + 1) % l.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) btn.focus(); else l[i - 1].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); l[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); l[l.length - 1].focus(); }
    });
    dd.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) { setOpen(false); btn.focus(); } });
    dd.addEventListener('focusout', function (e) { if (!dd.contains(e.relatedTarget)) timer = setTimeout(function () { if (!dd.contains(document.activeElement)) setOpen(false); }, 0); });
    document.addEventListener('click', function (e) { if (!dd.contains(e.target)) setOpen(false); });
    panel.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a) return;
      setOpen(false);
      var id = a.getAttribute('data-pick');
      var card = id && document.getElementById(id);
      if (!card) return;
      card.classList.add('is-picked', 'is-in');
      setTimeout(function () { card.classList.remove('is-picked'); }, 1800);
    });
  });

  /* Кнопка в карточке — выбираем эту приставку в форме брони */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-console]');
    if (!a || !bookForm || !consoleSelect) return;
    var val = a.getAttribute('data-console');
    if (Array.prototype.some.call(consoleSelect.options, function (o) { return o.value === val; })) consoleSelect.value = val;
  });

  /* ---------- Даты: не раньше сегодняшнего дня, «по» не раньше «с» ---------- */
  function isoDate(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  var today = isoDate(new Date());
  document.querySelectorAll('input[name="date_from"]').forEach(function (from) {
    var form = from.form;
    var to = form.querySelector('input[name="date_to"]');
    from.min = today;
    if (to) to.min = today;
    from.addEventListener('change', function () {
      if (!to) return;
      to.min = from.value || today;
      if (to.value && from.value && to.value < from.value) to.value = from.value;
    });
  });

  /* ---------- Маска телефона +7 (___) ___-__-__ ---------- */
  // Цифры номера без кода страны, без обрезки
  function phoneDigits(value) {
    var v = value.trim();
    var d = (/^\+7/.test(v) ? v.slice(2) : v).replace(/\D/g, '');
    // Код страны набрали ещё раз после «+7» (89…, 79…) или вставили номер целиком: 8 (916)…, +7 916…
    if (/^[78]9/.test(d)) return d.slice(1);
    if (d.length >= 11 && /^[78][3-9]/.test(d)) return d.slice(1); // 11-я цифра: городской номер набрали с восьмёркой (8 495…)
    return d;
  }
  function formatPhone(value) {
    var d = phoneDigits(value).slice(0, 10);
    if (!d) return /^\s*\+7/.test(value) ? '+7 ' : '';
    var out = '+7 (' + d.slice(0, 3);
    if (d.length >= 3) out += ')';
    if (d.length > 3) out += ' ' + d.slice(3, 6);
    if (d.length > 6) out += '-' + d.slice(6, 8);
    if (d.length > 8) out += '-' + d.slice(8, 10);
    return out;
  }
  // Подставляем номер с маской и возвращаем курсор к той же цифре: правка в середине не должна уносить его в конец
  function applyPhone(input) {
    var before = input.value;
    var pos = input.selectionStart;
    var after = formatPhone(before);
    input.value = after;
    if (pos == null || pos >= before.length || document.activeElement !== input) return;
    var right = before.slice(pos).replace(/\D/g, '').length;
    var all = phoneDigits(before).length;
    var left = Math.max(0, all - right);
    var i = 4, n = 0;
    while (n < left && i < after.length) { if (/\d/.test(after[i])) n++; i++; }
    i = Math.min(i, after.length);
    input.setSelectionRange(i, i);
  }
  document.querySelectorAll('input[type="tel"]').forEach(function (input) {
    input.addEventListener('input', function () {
      var before = input.value;
      if (before.length < (input.dataset.prev || '').length && /[\s()\-]$/.test(input.dataset.prev || '')) {
        input.dataset.prev = before; return; // пользователь стирает скобку или дефис — не мешаем
      }
      applyPhone(input);
      input.dataset.prev = input.value;
    });
    input.addEventListener('focus', function () {
      if (input.value) return;
      input.value = '+7 ';
      setTimeout(function () { try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) {} }, 0);
    });
    input.addEventListener('blur', function () { if (input.value.replace(/\D/g, '').length <= 1) input.value = ''; });
  });

  /* ---------- Отправка форм ---------- */
  function setInvalid(el, bad) {
    var target = el.type === 'checkbox' ? el.closest('label') : el;
    target.classList.toggle('is-invalid', bad);
    if (el.type !== 'checkbox') el.setAttribute('aria-invalid', bad ? 'true' : 'false');
  }
  function validate(form) {
    var errors = [];
    var name = form.querySelector('[name="name"]');
    var phone = form.querySelector('[name="phone"]');
    var agree = form.querySelector('[name="agree"]');
    var from = form.querySelector('[name="date_from"]');
    var to = form.querySelector('[name="date_to"]');
    var nameOk = name.value.trim().length >= 2;
    var phoneOk = phone.value.replace(/\D/g, '').length === 11;
    var agreeOk = agree.checked;
    var datesOk = !(from && to && from.value && to.value && to.value < from.value);
    setInvalid(name, !nameOk);
    setInvalid(phone, !phoneOk);
    setInvalid(agree, !agreeOk);
    if (to) setInvalid(to, !datesOk);
    if (!nameOk) errors.push('укажите имя');
    if (!phoneOk) errors.push('укажите телефон полностью');
    if (!datesOk) errors.push('проверьте даты: «по» раньше, чем «с»');
    if (!agreeOk) errors.push('отметьте согласие на обработку данных');
    return errors;
  }

  document.querySelectorAll('.js-form').forEach(function (form) {
    var errorBox = form.querySelector('.form-error');
    var button = form.querySelector('[type="submit"]');
    var goal = form.getAttribute('data-form-name') === 'Бронь' ? 'form_book' : 'form_callback';

    form.addEventListener('input', function (e) { setInvalid(e.target, false); });
    form.addEventListener('change', function (e) { if (e.target.type === 'checkbox') setInvalid(e.target, false); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      errorBox.textContent = '';
      var errors = validate(form);
      if (errors.length) {
        errorBox.textContent = 'Пожалуйста, ' + errors.join(', ') + '.';
        var bad = form.querySelector('.is-invalid');
        if (bad) (bad.querySelector('input') || bad).focus();
        return;
      }
      var data = new FormData(form);
      data.append('form_name', form.getAttribute('data-form-name') || '');
      data.append('page', location.href);
      data.append('elapsed', String(Math.round((Date.now() - pageOpenedAt) / 1000)));

      // демо-версия на github.io: сервера нет — сразу показываем страницу «Спасибо»
      if (/github\.io$/.test(location.hostname)) { location.href = 'thanks.html'; return; }
      button.disabled = true;
      fetch(form.getAttribute('action') || 'send.php', { method: 'POST', body: data, headers: { 'Accept': 'application/json' } })
        .then(function (res) { return res.json().catch(function () { return { ok: false }; }); })
        .then(function (json) {
          if (!json || json.ok !== true) throw new Error((json && json.error) || 'send failed');
          var go = function () { location.href = 'thanks.html'; };
          // Цели Метрики — только после ответа сервера ok и не для отсеянного спама
          if (json.filtered) { go(); return; }
          reachGoal(goal);
          reachGoal(GOAL_LEAD, { form: goal }, go);
        })
        .catch(function (err) {
          var msg = err && err.message && err.message !== 'send failed' && !/fetch|network|json|load/i.test(err.message)
            ? err.message
            : 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам.';
          errorBox.textContent = msg;
          button.disabled = false;
        });
    });
  });

  /* ---------- Цель contact_click: телефон и мессенджеры ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    var channel = /^tel:/i.test(href) ? 'phone'
      : /(^|\/\/)(t\.me|telegram\.me)\//i.test(href) ? 'telegram'
      : /(^|\/\/)(wa\.me|api\.whatsapp\.com)\//i.test(href) ? 'whatsapp'
      : /(^|\/\/)max\.ru\//i.test(href) ? 'max' : '';
    if (channel) reachGoal(GOAL_CONTACT, { channel: channel });
  });

  /* ---------- Нижняя кнопка на телефоне: после первого экрана, прячется у формы ---------- */
  var mbar = document.getElementById('mbar');
  var cookie = document.getElementById('cookie');
  var hero = document.querySelector('.hero .cta');
  var book = document.getElementById('book');
  if (mbar && 'IntersectionObserver' in window && hero && book) {
    var heroVisible = true, bookVisible = false;
    var sync = function () {
      var on = !heroVisible && !bookVisible;
      mbar.classList.toggle('is-on', on);
      mbar.setAttribute('aria-hidden', on ? 'false' : 'true');
      mbar.querySelectorAll('a').forEach(function (a) { a.tabIndex = on ? 0 : -1; });
      if (cookie) cookie.classList.toggle('above-bar', on);
    };
    new IntersectionObserver(function (en) { heroVisible = en[0].isIntersecting; sync(); }).observe(hero);
    new IntersectionObserver(function (en) { bookVisible = en[0].isIntersecting; sync(); }, { rootMargin: '0px 0px -20% 0px' }).observe(book);
  }

  /* ---------- Плавное появление блоков ---------- */
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    window.__revealIO = io;
    document.querySelectorAll('.card, .step, .how-photo, .term, .book-panel, .map, [data-reveal]').forEach(function (el) {
      if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add('reveal'); io.observe(el); }
    });
  }

  /* ---------- Плашка cookie и запуск Метрики ---------- */
  var choice = null;
  try { choice = localStorage.getItem(CONSENT_KEY); } catch (e) { /* приватный режим */ }
  if (choice === 'yes') loadMetrika();
  if (cookie && !choice) cookie.hidden = false;
  function decide(val) {
    if (cookie) cookie.hidden = true;
    try { localStorage.setItem(CONSENT_KEY, val); } catch (e) { /* приватный режим */ }
    if (val === 'yes') loadMetrika();
  }
  var ok = document.getElementById('cookie-ok');
  var no = document.getElementById('cookie-no');
  if (ok) ok.addEventListener('click', function () { decide('yes'); });
  if (no) no.addEventListener('click', function () { decide('no'); });
})();
