// Doorly — small progressive enhancements. Every page works without JS;
// this adds confirmations, live validation, toasts and a few conveniences.
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  // ---------- mobile menu ----------
  $$('[data-open-menu]').forEach((b) => b.addEventListener('click', () => document.body.classList.add('menu-open')));
  $$('[data-close-menu]').forEach((b) => b.addEventListener('click', () => document.body.classList.remove('menu-open')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.body.classList.remove('menu-open'); });

  // ---------- flash: dismiss + move successes into toasts ----------
  document.addEventListener('click', (e) => {
    const x = e.target.closest('[data-dismiss]');
    if (x) x.closest('.alert').remove();
  });
  const toasts = $('#toasts');
  $$('[data-toast]').forEach((t) => {
    toasts.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 400); }, 6000);
  });
  $$('.flash-stack').forEach((s) => { if (!s.children.length) s.remove(); });

  // ---------- confirm dialogs for actions that can't be undone ----------
  // <form data-confirm="Body text" data-confirm-title="Suspend X?" data-confirm-ok="Suspend"
  //       data-confirm-field="reason" data-confirm-field-label="Reason">
  const dlg = $('#confirm-dialog');
  let pending = null;
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!form.matches('form[data-confirm]') || form.dataset.confirmed === '1') return;
    if (!dlg || typeof dlg.showModal !== 'function') return; // old browsers: fall through
    e.preventDefault();
    pending = { form, submitter: e.submitter };
    $('#confirm-title').textContent = form.dataset.confirmTitle || 'Are you sure?';
    $('#confirm-body').textContent = form.dataset.confirm;
    $('#confirm-ok').textContent = form.dataset.confirmOk || 'Confirm';
    $('#confirm-ok').className = 'btn ' + (form.dataset.confirmTone === 'calm' ? 'btn-primary' : 'btn-danger');
    $('.modal-card', dlg).classList.toggle('calm', form.dataset.confirmTone === 'calm');
    const extra = $('#confirm-extra');
    extra.innerHTML = '';
    if (form.dataset.confirmField) {
      const name = form.dataset.confirmField;
      const wrap = document.createElement('div');
      wrap.className = 'field';
      wrap.innerHTML = `<label for="cf-${name}">${form.dataset.confirmFieldLabel || 'Reason'}</label>
        <textarea class="input" id="cf-${name}" maxlength="255" required placeholder="${form.dataset.confirmFieldPlaceholder || ''}"></textarea>
        <span class="field-err">Write a reason first.</span>`;
      extra.appendChild(wrap);
    }
    dlg.showModal();
    const ta = $('textarea', extra);
    if (ta) setTimeout(() => ta.focus(), 50);
  });
  if (dlg) {
    dlg.addEventListener('close', () => {
      if (!pending) return;
      const { form, submitter } = pending;
      if (dlg.returnValue === 'ok') {
        if (form.dataset.confirmField) {
          let input = form.querySelector(`input[name="${form.dataset.confirmField}"]`);
          if (!input) { input = document.createElement('input'); input.type = 'hidden'; input.name = form.dataset.confirmField; form.appendChild(input); }
          input.value = $('#confirm-extra textarea').value.trim();
        }
        form.dataset.confirmed = '1';
        if (submitter && submitter.name) {
          const h = document.createElement('input'); h.type = 'hidden'; h.name = submitter.name; h.value = submitter.value; form.appendChild(h);
        }
        form.submit();
      } else {
        // cancelled: put toggles back the way they were
        $$('input[type=checkbox]', form).forEach((c) => { c.checked = c.defaultChecked; });
      }
      pending = null;
    });
    // block "ok" when a reason is required but empty
    $('#confirm-ok').addEventListener('click', (e) => {
      const ta = $('#confirm-extra textarea');
      if (ta && !ta.value.trim()) {
        e.preventDefault();
        ta.closest('.field').classList.add('has-err');
        ta.setAttribute('aria-invalid', 'true');
        ta.focus();
      }
    });
  }

  // ---------- live validation ----------
  const rules = {
    phone: { re: /^\d{11}$/, msg: 'Phone numbers have exactly 11 digits, like 01012345678.' },
    card: { re: /^\d{16}$/, msg: 'Card numbers have exactly 16 digits.' },
  };
  function fieldOf(input) { return input.closest('.field'); }
  function setErr(input, msg) {
    const f = fieldOf(input);
    if (!f) return;
    let el = $('.field-err', f);
    if (!el) { el = document.createElement('span'); el.className = 'field-err'; f.appendChild(el); }
    el.textContent = msg || '';
    f.classList.toggle('has-err', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }
  function validate(input) {
    const v = input.value.trim();
    const kind = input.dataset.kind;
    if (input.required && !v) return setErr(input, `${input.dataset.label || 'This field'} is required.`), false;
    if (kind === 'card') {
      const digits = v.replace(/\s/g, '');
      if (v && !rules.card.re.test(digits)) return setErr(input, rules.card.msg), false;
    } else if (kind && rules[kind] && v && !rules[kind].re.test(v)) return setErr(input, rules[kind].msg), false;
    if (input.type === 'number' && v) {
      const n = Number(v);
      if (input.min !== '' && n < Number(input.min)) return setErr(input, `Enter ${input.min} or more.`), false;
      if (input.max !== '' && n > Number(input.max)) return setErr(input, `Enter ${input.max} or less.`), false;
    }
    if (input.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return setErr(input, 'Enter a valid email address.'), false;
    if ((input.type === 'date' || input.type === 'month') && v) {
      if (input.min && v < input.min) return setErr(input, input.dataset.minMsg || 'This date is too early.'), false;
      if (input.max && v > input.max) return setErr(input, input.dataset.maxMsg || 'This date is too late.'), false;
    }
    if (input.dataset.match) {
      const other = document.getElementsByName(input.dataset.match)[0];
      if (other && v !== other.value) return setErr(input, 'The two passwords don’t match.'), false;
    }
    setErr(input, '');
    return true;
  }
  $$('form[data-validate]').forEach((form) => {
    const inputs = $$('input, select, textarea', form).filter((i) => i.type !== 'hidden' && !i.disabled);
    inputs.forEach((i) => {
      i.addEventListener('blur', () => { if (i.value || i.dataset.touched) validate(i); i.dataset.touched = '1'; });
      i.addEventListener('input', () => { if (fieldOf(i) && fieldOf(i).classList.contains('has-err')) validate(i); });
    });
    form.setAttribute('novalidate', '');
    form.addEventListener('submit', (e) => {
      const bad = inputs.filter((i) => !i.disabled && i.offsetParent !== null).filter((i) => !validate(i));
      if (bad.length) { e.preventDefault(); e.stopImmediatePropagation(); bad[0].focus(); }
    }, true);
  });

  // digit counters for phone / card
  $$('[data-kind="phone"], [data-kind="card"]').forEach((i) => {
    const need = i.dataset.kind === 'phone' ? 11 : 16;
    const c = i.closest('.field') && $('.counter', i.closest('.field'));
    const upd = () => {
      if (i.dataset.kind === 'card') {
        const d = i.value.replace(/\D/g, '').slice(0, 16);
        const pos = i.selectionStart; const before = i.value.length;
        i.value = d.replace(/(.{4})/g, '$1 ').trim();
        if (document.activeElement === i) { const p = pos + (i.value.length - before); i.setSelectionRange(p, p); }
      } else {
        i.value = i.value.replace(/\D/g, '').slice(0, 11);
      }
      const n = i.value.replace(/\D/g, '').length;
      if (c) { c.textContent = `${n}/${need}`; c.classList.toggle('ok', n === need); }
    };
    i.addEventListener('input', upd); upd();
  });
  // strip spaces from card numbers before submit
  $$('form').forEach((f) => f.addEventListener('submit', () => {
    $$('[data-kind="card"]', f).forEach((i) => { i.value = i.value.replace(/\s/g, ''); });
  }));

  // show / hide password
  $$('[data-reveal]').forEach((b) => b.addEventListener('click', () => {
    const input = b.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    b.classList.toggle('on', show);
  }));

  // ---------- quantity steppers ----------
  $$('.stepper').forEach((s) => {
    const input = $('input', s);
    $$('button', s).forEach((b) => b.addEventListener('click', () => {
      const n = Math.min(Number(input.max || 10), Math.max(Number(input.min || 1), Number(input.value || 1) + Number(b.dataset.step)));
      input.value = n;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }));
  });
  $$('[data-note-toggle]').forEach((b) => b.addEventListener('click', () => {
    const p = b.closest('.product');
    p.classList.toggle('with-note');
    if (p.classList.contains('with-note')) $('.note-input', p).focus();
  }));

  // ---------- show / hide by radio or select value ----------
  // <div data-show-when="name=value"> is shown only when that control has that value
  function syncShowWhen() {
    $$('[data-show-when]').forEach((el) => {
      const [name, value] = el.dataset.showWhen.split('=');
      const ctl = $$(`[name="${name}"]`);
      const cur = ctl.length && ctl[0].type === 'radio' ? (ctl.find((c) => c.checked) || {}).value : (ctl[0] || {}).value;
      const on = value.split('|').includes(cur);
      el.hidden = !on;
      $$('input, select, textarea', el).forEach((i) => { i.disabled = !on; });
    });
  }
  document.addEventListener('change', syncShowWhen);
  syncShowWhen();

  // ---------- open/close <dialog> drawers ----------
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open-dialog]');
    if (o) {
      const d = document.getElementById(o.dataset.openDialog);
      if (d) {
        // optional prefill: data-fill='{"field":"value"}'
        if (o.dataset.fill) {
          const data = JSON.parse(o.dataset.fill);
          Object.entries(data).forEach(([k, v]) => {
            const el = d.querySelector(`[name="${k}"]`);
            if (!el) return;
            if (el.type === 'checkbox') el.checked = !!v; else el.value = v === null ? '' : v;
            el.dispatchEvent(new Event('input', { bubbles: true }));
          });
          $$('[data-fill-text]', d).forEach((t) => { if (data[t.dataset.fillText] !== undefined) t.textContent = data[t.dataset.fillText]; });
          if (data._action) d.querySelector('form').action = data._action;
        }
        syncShowWhen();
        d.showModal();
      }
    }
    const c = e.target.closest('[data-close-dialog]');
    if (c) c.closest('dialog').close();
  });

  // ---------- auto-submit controls (filters, voucher choice) ----------
  $$('[data-autosubmit]').forEach((el) => el.addEventListener('change', () => el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit()));

  // ---------- route line fill ----------
  $$('.route').forEach((r) => {
    const stops = $$('.route-stop', r);
    const idx = stops.reduce((m, s, i) => (s.classList.contains('done') || s.classList.contains('now') ? i : m), 0);
    const fill = $('.route-fill', r);
    if (fill) requestAnimationFrame(() => { fill.style.width = `${(idx / (stops.length - 1)) * 75}%`; });
  });

  // ---------- charts (Chart.js, data in <script type="application/json">) ----------
  if (window.Chart) {
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 12.5;
    const dark = document.documentElement.dataset.theme === 'dark';
    const css = getComputedStyle(document.documentElement);
    const tok = (n, f) => (css.getPropertyValue(n) || '').trim() || f;
    Chart.defaults.color = tok('--ink-3', '#7A737D');
    Chart.defaults.borderColor = tok('--line-soft', '#F1ECE8');
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.plugins.tooltip.backgroundColor = '#1F1A1E';
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    $$('canvas[data-chart]').forEach((cv) => {
      const cfg = JSON.parse(document.getElementById(cv.dataset.chart).textContent);
      if (dark) {
        // Charts are drawn with light-theme colours; re-step the neutrals for the dark surface.
        const swap = (c) => (typeof c !== 'string' ? c : /^#(fff|ffffff)$/i.test(c) ? tok('--surface', '#1C181B') : /^#1f1a1e$/i.test(c) ? '#EDE6EA' : /^#f1ece8$/i.test(c) ? tok('--line-soft', '#2B2529') : c);
        (cfg.data.datasets || []).forEach((d) => { ['backgroundColor', 'borderColor', 'pointBorderColor', 'pointBackgroundColor'].forEach((k) => { d[k] = Array.isArray(d[k]) ? d[k].map(swap) : swap(d[k]); }); });
        Object.values((cfg.options && cfg.options.scales) || {}).forEach((sc) => { if (sc.grid && sc.grid.color) sc.grid.color = swap(sc.grid.color); });
      }
      cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {});
      new Chart(cv, cfg);
    });
  }

  // ---------- voucher discount preview on checkout ----------
  const vSel = $('#voucher-select');
  if (vSel) {
    const out = $('#discount-line');
    const totalEl = $('#grand-total');
    const base = Number(totalEl.dataset.base);
    const fmt = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const walletOpt = $('#pay-wallet');
    const walletBal = walletOpt ? Number(walletOpt.dataset.balance) : 0;
    async function update() {
      let d = 0;
      if (vSel.value) {
        out.hidden = false;
        $('.val', out).textContent = '…';
        try {
          const r = await fetch(`/customer/checkout/discount?voucher_id=${encodeURIComponent(vSel.value)}`, { headers: { Accept: 'application/json' } });
          const j = await r.json();
          d = Number(j.discount || 0);
          $('.lbl', out).textContent = `Voucher ${j.code || ''}`;
        } catch (e) { d = 0; }
        $('.val', out).textContent = `− ${fmt(d)}`;
      } else {
        out.hidden = true;
      }
      const total = Math.max(0, base - d);
      totalEl.textContent = fmt(total);
      $$('[data-total-mirror]').forEach((m) => { m.textContent = fmt(total); });
      if (walletOpt) {
        const enough = walletBal >= total;
        walletOpt.disabled = !enough;
        $('#wallet-note').textContent = enough ? `Balance ${fmt(walletBal)} EGP` : `Balance ${fmt(walletBal)} EGP, not enough`;
        if (!enough && walletOpt.checked) { walletOpt.checked = false; $('#pay-cash').checked = true; }
      }
      syncShowWhen();
    }
    vSel.addEventListener('change', update);
    update();
  }

  // ======================================================================
  // Doorly customer app interactions
  // ======================================================================
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(type, text, fix) {
    const el = document.createElement('div');
    el.className = 'alert alert-' + (type === 'success' ? 'success' : 'error');
    el.setAttribute('role', type === 'success' ? 'status' : 'alert');
    el.innerHTML = `<svg class="i" aria-hidden="true"><use href="/icons.svg#${type === 'success' ? 'circle-check' : 'circle-x'}"/></svg><div><p>${esc(text)}</p>${fix ? `<a class="alert-fix" href="${esc(fix.href)}">${esc(fix.label)}</a>` : ''}</div><button class="alert-x" type="button" data-dismiss aria-label="Dismiss"><svg class="i"><use href="/icons.svg#x"/></svg></button>`;
    toasts.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 400); }, type === 'success' ? 4000 : 8000);
  }

  // ---------- dropdown menus (address, account) ----------
  $$('[data-menu-toggle]').forEach((btn) => {
    const box = btn.parentElement;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      $$('.addr-switch.open').forEach((o) => { if (o !== box) o.classList.remove('open'); });
      box.classList.toggle('open');
      btn.setAttribute('aria-expanded', box.classList.contains('open'));
    });
  });
  document.addEventListener('click', (e) => { $$('.addr-switch.open').forEach((o) => { if (!o.contains(e.target)) o.classList.remove('open'); }); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.addr-switch.open').forEach((o) => o.classList.remove('open')); });

  // ---------- button loading state on normal submits ----------
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (e.defaultPrevented || f.method === 'dialog' || f.matches('[data-add],[data-fav]') || f.method.toLowerCase() === 'get') return;
    const b = e.submitter && e.submitter.classList.contains('btn') ? e.submitter : null;
    if (b) setTimeout(() => b.classList.add('is-loading'), 0);
  });
  window.addEventListener('pageshow', () => $$('.is-loading').forEach((b) => b.classList.remove('is-loading')));

  // ---------- cart sheet ----------
  const cartSheet = $('#cart-sheet');
  $$('[data-cart-open]').forEach((b) => b.addEventListener('click', () => cartSheet && cartSheet.showModal()));
  if (cartSheet) cartSheet.addEventListener('click', (e) => { if (e.target === cartSheet) cartSheet.close(); });

  // ---------- add to bag without reloading ----------
  function setCount(n) {
    $$('[data-cart-count]').forEach((c) => {
      c.textContent = n; c.hidden = !n;
      c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
    });
    const cb = $('#cart-btn'); if (cb) cb.setAttribute('aria-label', `Cart, ${n} items`);
  }
  function fly(from) {
    const to = window.innerWidth <= 900 ? $('.cx-tabs a[href="/customer/cart"]') : $('#cart-btn');
    if (!from || !to || reduced) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const dot = document.createElement('span');
    dot.className = 'fly';
    dot.style.left = a.left + a.width / 2 - 11 + 'px';
    dot.style.top = a.top + a.height / 2 - 11 + 'px';
    document.body.appendChild(dot);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    dot.animate([
      { transform: 'translate(0,0) scale(1)' },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 90}px) scale(1.15)`, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(.4)`, opacity: 0.3 },
    ], { duration: 650, easing: 'cubic-bezier(.5,0,.5,1)' }).onfinish = () => dot.remove();
  }
  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (!f.matches('form[data-add]') || e.defaultPrevented) return;
    e.preventDefault();
    const btn = e.submitter || $('button[type=submit]', f);
    if (btn) btn.disabled = true;
    try {
      const r = await fetch(f.action, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(f)) });
      const j = await r.json();
      if (j.ok) {
        fly(btn);
        setTimeout(() => setCount(j.count), reduced ? 0 : 600);
        if (j.sheet && $('#cart-sheet')) $('#cart-sheet').innerHTML = j.sheet;
        const pid = f.querySelector('[name=product_id]').value;
        $$(`[data-in-cart="${pid}"]`).forEach((b) => { b.hidden = !j.inCartNow; $('span', b).textContent = j.inCartNow; });
        if (btn && btn.classList.contains('add-btn')) {
          btn.classList.add('done'); btn.innerHTML = '<svg class="i"><use href="/icons.svg#check"/></svg>';
          setTimeout(() => { btn.classList.remove('done'); btn.innerHTML = '<svg class="i"><use href="/icons.svg#plus"/></svg>'; btn.disabled = j.inCartNow >= 10; }, 1200);
        } else if (btn) btn.disabled = false;
        const sheet = f.closest('dialog'); if (sheet) sheet.close();
        toast('success', j.text);
      } else {
        if (btn) btn.disabled = false;
        toast('error', j.text, j.fix);
      }
    } catch (err) {
      f.removeAttribute('data-add'); f.submit(); // fall back to a normal post
    }
  });

  // ---------- favorites without reloading ----------
  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (!f.matches('form[data-fav]') || e.defaultPrevented) return;
    e.preventDefault();
    const btn = $('button', f), on = $('[name=on]', f);
    const was = on.value === '1';
    btn.classList.toggle('on', !was); btn.setAttribute('aria-pressed', String(!was));
    try {
      const r = await fetch(f.action, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(f)) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.text);
      on.value = j.on ? '1' : '0';
      btn.classList.toggle('on', j.on); btn.setAttribute('aria-pressed', String(j.on));
      toast('success', j.text);
    } catch (err) {
      btn.classList.toggle('on', was); btn.setAttribute('aria-pressed', String(was));
      toast('error', err.message || 'Couldn’t update favorites. Try again.');
    }
  });

  // ---------- product detail sheet (with "often ordered with") ----------
  const ps = $('#product-sheet');
  if (ps) {
    const form = $('[data-sheet-form]', ps);
    const qty = $('[name=quantity]', form);
    let cur = null;
    const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const upd = () => { const t = $('[data-ps=total]', ps); if (t && cur) t.textContent = money(cur.final * Math.max(1, Number(qty.value || 1))); };
    async function loadAlso(id) {
      const box = $('[data-ps=also]', ps), list = $('[data-ps=also-list]', ps);
      box.hidden = true; list.innerHTML = '';
      try {
        const r = await fetch(`/customer/api/products/${id}/also`, { headers: { Accept: 'application/json' } });
        const j = await r.json();
        if (!j.items.length || !cur || cur.id !== id) return;
        list.innerHTML = j.items.map((x) => `<div class="also-item"><div><strong>${esc(x.name)}</strong><small>${esc(x.shop)} · ${esc(x.price)} EGP · together ${x.times}×</small></div><span></span><form method="post" action="/customer/cart/add" data-add><input type="hidden" name="product_id" value="${x.id}"><input type="hidden" name="quantity" value="1"><input type="hidden" name="name" value="${esc(x.name)}"><button class="add-btn sm" type="submit" aria-label="Add ${esc(x.name)}"><svg class="i"><use href="/icons.svg#plus"/></svg></button></form></div>`).join('');
        box.hidden = false;
      } catch (e) { /* optional section */ }
    }
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-product]');
      if (!b) return;
      cur = JSON.parse(b.dataset.product);
      const have = Number(($(`[data-in-cart="${cur.id}"] span`) || {}).textContent || cur.have || 0);
      $('[data-ps=name]', ps).textContent = cur.name;
      $('[data-ps=cat]', ps).textContent = (cur.shop ? cur.shop + ' · ' : '') + cur.cat;
      $('[data-ps=desc]', ps).textContent = cur.desc || 'No description from the shop.';
      $('[data-ps=price]', ps).textContent = money(cur.final);
      $('[data-ps=was]', ps).textContent = cur.disc ? money(cur.price) : '';
      $('[data-ps=icon]', ps).innerHTML = `<svg class="i"><use href="/icons.svg#${cur.icon}"/></svg>`;
      $('[data-ps=flags]', ps).innerHTML = (cur.pct ? `<span class="flag flag-deal">−${cur.pct}%</span>` : '') + (cur.sold ? `<span class="flag flag-hot">${cur.sold} ordered</span>` : '');
      $('[data-ps=have]', ps).textContent = have ? `You already have ${have} in your bag. The limit is 10 per product.` : 'Up to 10 per product.';
      form.querySelector('[name=product_id]').value = cur.id;
      form.querySelector('[name=name]').value = cur.name;
      qty.max = Math.max(1, 10 - have); qty.value = 1; $('[name=notes]', form).value = '';
      fillChips($('[data-note-chips]', form), /pharm|vitamin|pain|hygiene|medic|skin|baby|cold|first aid/i.test((cur.cat || '') + ' ' + (cur.kind || '')) ? 'Pharmacy' : 'Restaurant');
      upd(); ps.showModal(); loadAlso(cur.id);
    });
    $$('[data-qty]', ps).forEach((b) => b.addEventListener('click', () => { qty.value = Math.min(Number(qty.max), Math.max(1, Number(qty.value || 1) + Number(b.dataset.qty))); upd(); }));
    qty.addEventListener('input', upd);
    ps.addEventListener('click', (e) => { if (e.target === ps) ps.close(); });
  }

  // ---------- explore: instant item filters ----------
  const itemsBox = $('[data-items]');
  if (itemsBox) {
    const cards = $$('.icard', itemsBox), grid = $('[data-f-grid]', itemsBox);
    const fq = $('[data-f-q]', itemsBox), fp = $('[data-f-price]', itemsBox), fpo = $('[data-f-price-out]', itemsBox);
    const fo = $('[data-f-open]', itemsBox), fd = $('[data-f-deal]', itemsBox), fe = $('[data-f-express]', itemsBox), fs = $('[data-f-sort]', itemsBox);
    const fcats = $$('[data-f-cat]', itemsBox), count = $('[data-f-count]', itemsBox), empty = $('[data-f-empty]', itemsBox);
    const mission = itemsBox.dataset.mission;
    const apply = () => {
      const q = fq.value.trim().toLowerCase(), max = Number(fp.value), cats = fcats.filter((c) => c.checked).map((c) => c.value);
      fpo.textContent = `${max} EGP`;
      let n = 0;
      cards.forEach((c) => {
        const ok = (!q || c.dataset.name.includes(q)) && Number(c.dataset.price) <= max && (!fo.checked || c.dataset.open === '1')
          && (!fd.checked || c.dataset.deal === '1') && (!fe.checked || c.dataset.express === '1') && (!cats.length || cats.includes(c.dataset.cat))
          && (!mission || c.dataset.missions.split(' ').includes(mission));
        c.hidden = !ok; if (ok) n += 1;
      });
      const key = { popular: (c) => -Number(c.dataset.sold), savings: (c) => -Number(c.dataset.pct), low: (c) => Number(c.dataset.price), high: (c) => -Number(c.dataset.price), fast: (c) => Number(c.dataset.eta) }[fs.value];
      cards.slice().sort((a, b) => (b.dataset.open - a.dataset.open) || key(a) - key(b)).forEach((c) => grid.appendChild(c));
      count.textContent = `${n} of ${cards.length} items`;
      empty.hidden = n > 0; grid.hidden = n === 0;
    };
    [fq, fp, fo, fd, fe, fs, ...fcats].forEach((el) => el.addEventListener('input', apply));
    $$('[data-f-reset]', itemsBox).forEach((b) => b.addEventListener('click', () => { fq.value = ''; fp.value = fp.max; [fo, fd, fe, ...fcats].forEach((x) => { x.checked = false; }); if (mission) location.href = '/customer/browse?view=items'; apply(); }));
    apply();
  }

  // ---------- home: budget dial ----------
  const bud = $('[data-budget]');
  if (bud) {
    const data = JSON.parse($('[data-budget-data]', bud).textContent);
    const fee = Number(bud.dataset.fee || 0), range = $('[data-budget-range]', bud), out = $('[data-budget-out]', bud), list = $('[data-budget-list]', bud);
    const show = () => {
      const b = Number(range.value); out.textContent = b;
      const room = b - fee;
      const fits = data.filter((x) => x.p <= room).sort((x, y) => (y.o - x.o) || (y.p - x.p)).slice(0, 6);
      list.innerHTML = fits.length ? fits.map((x) => `<div class="budget-item"><div><strong>${esc(x.n)}</strong><small>${esc(x.s)}${x.o ? '' : ' · closed now'}${room - x.p >= 0 ? ' · ' + Math.round(room - x.p) + ' EGP to spare' : ''}</small></div><span class="price">${x.p.toFixed(2)}</span><form method="post" action="/customer/cart/add" data-add><input type="hidden" name="product_id" value="${x.id}"><input type="hidden" name="quantity" value="1"><input type="hidden" name="name" value="${esc(x.n)}"><button class="add-btn sm" type="submit" aria-label="Add ${esc(x.n)}"><svg class="i"><use href="/icons.svg#plus"/></svg></button></form></div>`).join('')
        : `<p class="budget-note">Under ${b} EGP there’s nothing left after the ${fee} EGP delivery fee. Slide a little higher.</p>`;
    };
    range.addEventListener('input', show); show();
  }

  // ---------- store: tabs, menu search, section highlight ----------
  const tabs = $('[data-tabs]');
  if (tabs) {
    const panes = $$('[data-pane]');
    const go = (name, push) => {
      $$('[data-tab]', tabs).forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
      panes.forEach((p) => { p.hidden = p.dataset.pane !== name; });
      if (push) history.replaceState(null, '', '#' + name);
    };
    tabs.addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (t) { e.preventDefault(); go(t.dataset.tab, true); } });
    go(['reviews', 'info'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'menu', false);
  }
  const ms = $('[data-menu-search]');
  if (ms) {
    ms.addEventListener('input', () => {
      const q = ms.value.trim().toLowerCase(); let any = 0;
      $$('[data-menu-block]').forEach((block) => {
        const items = $$('[data-menu-item]', block);
        if (!items.length) { block.hidden = !!q; return; }
        let n = 0; items.forEach((it) => { const ok = !q || it.dataset.name.includes(q); it.hidden = !ok; if (ok) n += 1; });
        block.hidden = n === 0; any += n;
      });
      $('[data-menu-empty]').hidden = !q || any > 0;
    });
  }
  const spy = $('[data-spy]');
  if (spy && 'IntersectionObserver' in window) {
    const links = $$('a', spy);
    const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) links.forEach((l) => l.classList.toggle('on', l.getAttribute('href') === '#' + en.target.id)); }), { rootMargin: '-140px 0px -60% 0px' });
    links.map((l) => document.getElementById((l.getAttribute('href') || '').slice(1))).filter(Boolean).forEach((b) => io.observe(b));
  }

  // ---------- tracking map: move each rider along its route ----------
  const map = $('[data-map]');
  if (map) {
    const place = () => $$('.route-g', map).forEach((g) => {
      const path = $('.route-progress', g), rider = $('[data-rider]', g);
      if (!path || !rider) return;
      const st = g.dataset.status;
      let f = 0;
      if (st === 'Delivered') f = 1;
      else if (st === 'Picked Up' && g.dataset.picked) f = Math.min(0.94, Math.max(0.06, (Date.now() - new Date(g.dataset.picked)) / 60000 / Number(g.dataset.ride || 15)));
      const L = path.getTotalLength();
      const pt = path.getPointAtLength(L * f);
      rider.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
      path.setAttribute('stroke-dasharray', `${f} 1`);
    });
    place(); setInterval(place, 5000);
  }

  // ---------- instant search overlay ----------
  const sd = $('#search-dlg');
  if (sd) {
    const q = $('#sd-q'), out = $('[data-sd-out]', sd), idle = $('[data-sd-idle]', sd);
    let ctrl = null, timer = null, sel = -1;
    const recentKey = 'mw-recent';
    const getRecent = () => { try { return JSON.parse(localStorage.getItem(recentKey) || '[]'); } catch (e) { return []; } };
    const saveRecent = (t) => { try { const r = [t, ...getRecent().filter((x) => x !== t)].slice(0, 5); localStorage.setItem(recentKey, JSON.stringify(r)); } catch (e) { /* storage off */ } };
    const showRecent = () => {
      const r = getRecent(), box = $('[data-sd-recent]', sd);
      box.hidden = !r.length;
      $('[data-sd-recent-list]', sd).innerHTML = r.map((t) => `<a class="sd-res" href="/customer/browse?q=${encodeURIComponent(t)}"><svg class="i"><use href="/icons.svg#history"/></svg>${esc(t)}</a>`).join('');
    };
    const open = () => { sd.showModal(); q.value = ''; out.innerHTML = ''; idle.hidden = false; showRecent(); setTimeout(() => q.focus(), 30); };
    $$('[data-search-open]').forEach((b) => b.addEventListener('click', open));
    document.addEventListener('keydown', (e) => {
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName))) { e.preventDefault(); open(); }
    });
    sd.addEventListener('click', (e) => { if (e.target === sd) sd.close(); });
    const mark = (name, term) => { const i = name.toLowerCase().indexOf(term.toLowerCase()); return i < 0 ? esc(name) : esc(name.slice(0, i)) + '<mark>' + esc(name.slice(i, i + term.length)) + '</mark>' + esc(name.slice(i + term.length)); };
    q.addEventListener('input', () => {
      const term = q.value.trim();
      clearTimeout(timer); sel = -1;
      if (!term) { out.innerHTML = ''; idle.hidden = false; return; }
      idle.hidden = true;
      out.innerHTML = '<div class="sd-label">Searching…</div>' + '<div class="sk-row"><span class="sk"></span><span class="sk"></span></div>'.repeat(3);
      timer = setTimeout(async () => {
        if (ctrl) ctrl.abort();
        ctrl = new AbortController();
        try {
          const r = await fetch('/customer/api/search?q=' + encodeURIComponent(term), { signal: ctrl.signal, headers: { Accept: 'application/json' } });
          const j = await r.json();
          const shopsHtml = j.results.length ? '<div class="sd-label">Shops</div>' + j.results.map((s) => `<a class="sd-res" href="/customer/business/${s.id}"><span class="shop-mono ${esc(s.type)}">${esc(s.initials)}</span><span style="flex:1"><strong>${mark(s.name, term)}</strong><small>${esc(s.type || 'Shop')}${s.open ? (s.eta ? ' · ~' + s.eta + ' min' : '') : ' · closed now'}</small></span>${s.express ? '<span class="flag flag-express">Express</span>' : ''}</a>`).join('') : '';
          const itemsHtml = (j.items || []).length ? '<div class="sd-label">Items</div>' + j.items.map((x) => `<a class="sd-res" href="/customer/business/${x.bid}"><span class="shop-mono"><svg class="i"><use href="/icons.svg#shopping-basket"/></svg></span><span style="flex:1"><strong>${mark(x.name, term)}</strong><small>${esc(x.shop)} · ${esc(x.price)} EGP${x.open ? '' : ' · closed now'}</small></span>${x.deal ? `<span class="flag flag-deal">−${x.deal}%</span>` : ''}</a>`).join('') : '';
          out.innerHTML = (shopsHtml || itemsHtml)
            ? shopsHtml + itemsHtml + `<a class="sd-res" href="/customer/browse?q=${encodeURIComponent(term)}"><svg class="i"><use href="/icons.svg#arrow-right"/></svg>See everything matching “${esc(term)}”</a>`
            : `<div class="empty" style="padding:26px"><p>Nothing on your street matches “${esc(term)}”. Try a need or category below.</p></div>`;
          if (!shopsHtml && !itemsHtml) idle.hidden = false;
        } catch (err) { if (err.name !== 'AbortError') out.innerHTML = '<div class="empty" style="padding:26px"><p>Search isn’t responding. Press Enter to search the full page.</p></div>'; }
      }, 180);
    });
    q.addEventListener('keydown', (e) => {
      const items = $$('.sd-res', out);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((x, i) => x.classList.toggle('sel', i === sel));
        if (items[sel]) items[sel].scrollIntoView({ block: 'nearest' });
      }
      if (e.key === 'Enter') {
        if (q.value.trim()) saveRecent(q.value.trim());
        if (items[sel]) { e.preventDefault(); location.href = items[sel].href; }
      }
    });
  }

  // ---------- ribbons, countdowns, live polling ----------
  requestAnimationFrame(() => setTimeout(() => $$('.rb-fill[data-w]').forEach((f) => { f.style.width = f.dataset.w + '%'; }), 120));
  function tickCountdowns() {
    $$('[data-countdown]').forEach((c) => {
      const mins = Math.round((new Date(c.dataset.countdown) - Date.now()) / 60000);
      const first = c.firstChild;
      if (first && first.nodeType === 3) first.textContent = mins > 0 ? mins : 'Soon';
    });
  }
  setInterval(tickCountdowns, 30000);
  const poller = $('[data-poll]');
  if (poller) {
    const check = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(poller.dataset.poll, { headers: { Accept: 'application/json' } });
        const j = await r.json();
        if (j.signature && j.signature !== poller.dataset.signature) location.reload();
      } catch (e) { /* offline: try again next time */ }
    };
    setInterval(check, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  }

  // ---------- a little celebration when an order is placed ----------
  if (/[?&]placed=1/.test(location.search) && !reduced) {
    const colors = ['#D6265F', '#F0396F', '#FF7A3D', '#FFB27F', '#FDEAF0'];
    const host = $('.track') || document.body;
    const rect = host.getBoundingClientRect();
    for (let i = 0; i < 46; i++) {
      const p = document.createElement('span');
      const size = 6 + Math.random() * 8;
      Object.assign(p.style, { position: 'fixed', left: rect.left + rect.width * 0.75 + 'px', top: rect.top + 70 + 'px', width: size + 'px', height: size * (Math.random() > 0.5 ? 1 : 0.4) + 'px', background: colors[i % colors.length], borderRadius: '2px', zIndex: 500, pointerEvents: 'none' });
      document.body.appendChild(p);
      const ang = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 220;
      p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist + 180}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
    }
    history.replaceState(null, '', location.pathname);
  }
  // checkout: the scooter rides off once the order is really on its way to the server
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (e.defaultPrevented || !f.matches('form[data-checkout]')) return;
    const d = $('[data-drop]');
    if (d) d.classList.add('is-departing');
  });
  // login: fill in the sample account and log in
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sample-user]');
    if (!b) return;
    const f = $('form[action^="/login/"]');
    if (!f) return;
    $('#username', f).value = b.dataset.sampleUser;
    $('#password', f).value = b.dataset.samplePass;
    f.requestSubmit ? f.requestSubmit() : f.submit();
  });
  // ---------- tab cards (home and elsewhere): [data-tabset] ----------
  $$('[data-tabset]').forEach((set) => {
    const btns = $$('[data-tab-btn]', set);
    const panels = $$('[data-tab-panel]', set);
    const go = (name) => {
      btns.forEach((b) => { const on = b.dataset.tabBtn === name; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      panels.forEach((p) => { p.hidden = p.dataset.tabPanel !== name; });
    };
    btns.forEach((b, i) => {
      b.addEventListener('click', () => go(b.dataset.tabBtn));
      b.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const n = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length];
        n.focus(); go(n.dataset.tabBtn);
      });
    });
    if (btns.length) go(btns[0].dataset.tabBtn);
  });
  // ---------- pages that refresh themselves (partner live board) ----------
  const auto = $('[data-autorefresh]');
  if (auto) {
    const secs = Number(auto.dataset.autorefresh) || 30;
    const started = Date.now();
    const agoEl = $('[data-ago-now]');
    setInterval(() => { if (agoEl) { const s = Math.round((Date.now() - started) / 1000); agoEl.textContent = s < 10 ? 'just now' : s + 's ago'; } }, 5000);
    setTimeout(() => { if (!document.hidden) location.reload(); else document.addEventListener('visibilitychange', () => location.reload(), { once: true }); }, secs * 1000);
  }
  // ---------- rider daily goal (goal kept in this browser) ----------
  const goalEl = $('[data-goal]');
  if (goalEl) {
    const done = Number(goalEl.dataset.done) || 0;
    let target = 6;
    try { target = Math.min(30, Math.max(1, Number(localStorage.getItem('doorly-rider-goal')) || 6)); } catch (e) { /* storage blocked */ }
    const paint = () => {
      $$('[data-goal-target]', goalEl).forEach((x) => { x.textContent = target; });
      const f = Math.min(1, done / target);
      requestAnimationFrame(() => { $('[data-goal-arc]', goalEl).style.strokeDasharray = `${(f * 100).toFixed(1)} 100`; });
      const left = target - done;
      goalEl.classList.toggle('met', left <= 0);
      $('[data-goal-title]', goalEl).textContent = left <= 0 ? 'Goal reached today!' : 'Today’s goal';
      $('[data-goal-msg]', goalEl).textContent = left <= 0 ? `${done} deliveries done. Anything more is a bonus.` : `${left} more deliver${left === 1 ? 'y' : 'ies'} to reach your goal of ${target}.`;
    };
    $$('[data-goal-step]', goalEl).forEach((b) => b.addEventListener('click', () => {
      target = Math.min(30, Math.max(1, target + Number(b.dataset.goalStep)));
      try { localStorage.setItem('doorly-rider-goal', String(target)); } catch (e) { /* ignore */ }
      paint();
    }));
    paint();
  }
  // ---------- admin zone map: switch the measure ----------
  const zmap = $('[data-zmap]');
  if (zmap) {
    const zonesEls = $$('.zm-zone', zmap);
    const fmtVal = { orders: (v) => `${v} orders`, value: (v) => `${Number(v).toLocaleString('en-US')} EGP`, speed: (v) => (v === '' ? 'no deliveries' : `${v} min`), businesses: (v) => `${v} businesses` };
    const show = (metric) => {
      const vals = zonesEls.map((z) => (z.dataset[metric] === '' ? null : Number(z.dataset[metric])));
      const max = Math.max(1, ...vals.filter((v) => v != null));
      zonesEls.forEach((z, i) => {
        const v = vals[i]; const f = v == null ? 0 : v / max;
        z.style.setProperty('--za', (0.15 + 0.85 * f).toFixed(2));
        $('.zm-mark', z).style.transform = `scale(${(0.75 + 0.65 * f).toFixed(2)})`;
        $('[data-zval]', z).textContent = fmtVal[metric](z.dataset[metric]);
      });
      $$('[data-zmetric]', zmap).forEach((b) => b.classList.toggle('active', b.dataset.zmetric === metric));
    };
    $$('[data-zmetric]', zmap).forEach((b) => b.addEventListener('click', () => show(b.dataset.zmetric)));
    show('orders');
  }
  // ---------- admin: download any table as CSV (opens in Excel) ----------
  $$('table[data-csv]').forEach((table, n) => {
    const host = table.closest('.panel');
    if (!host || table.dataset.csvReady) return;
    table.dataset.csvReady = '1';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-ghost btn-sm csv-btn';
    btn.innerHTML = '<svg class="i" aria-hidden="true"><use href="/icons.svg#download"></use></svg>Download CSV';
    btn.addEventListener('click', () => {
      const cell = (c) => '"' + c.innerText.replace(/\s+/g, ' ').trim().replace(/"/g, '""') + '"';
      const rows = $$('tr', table).map((tr) => $$('th, td', tr).filter((c) => !c.classList.contains('act')).map(cell).join(','));
      const heading = (host.querySelector('h2, h3') || {}).textContent || table.dataset.csv;
      const name = (table.dataset.csv + ' ' + heading).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
      const blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      if (window.toast) window.toast('Downloaded ' + name);
    });
    const head = host.querySelector('.panel-head');
    if (head) head.appendChild(btn); else host.insertBefore(btn, host.firstChild);
  });
  // ---------- light / dark mode (remembered in this browser) ----------
  $$('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('doorly-theme', next); } catch (e) { /* ignore */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#141114' : '#FAF8F6');
    if ($('canvas[data-chart]')) location.reload(); // charts redraw in the new colours
  }));
  // ---------- Christmas theme: the tree button flips it on and off ----------
  const festiveOn = () => document.documentElement.dataset.festive === 'on';
  let snow = null;
  const startSnow = () => {
    if (snow || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = document.createElement('canvas');
    cv.className = 'fx-snow'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');
    let w, h, flakes, raf;
    const size = () => { const r = window.devicePixelRatio || 1; w = innerWidth; h = innerHeight; cv.width = w * r; cv.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0); };
    size(); addEventListener('resize', size);
    const n = Math.min(70, Math.round(innerWidth / 20));
    flakes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.4, s: 0.3 + Math.random() * 0.7, d: Math.random() * Math.PI * 2 }));
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      const dark = document.documentElement.dataset.theme === 'dark';
      ctx.fillStyle = dark ? 'rgba(255,255,255,.85)' : 'rgba(150,170,200,.55)';
      flakes.forEach((f) => {
        f.y += f.s; f.d += 0.01; f.x += Math.sin(f.d) * 0.35;
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      });
      raf = requestAnimationFrame(tick);
    };
    tick();
    const vis = () => { if (document.hidden) cancelAnimationFrame(raf); else tick(); };
    document.addEventListener('visibilitychange', vis);
    snow = { stop: () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); cv.remove(); snow = null; } };
  };
  const paintFestive = () => {
    $$('[data-festive-toggle]').forEach((b) => b.setAttribute('aria-pressed', festiveOn() ? 'true' : 'false'));
    if (festiveOn()) startSnow(); else if (snow) snow.stop();
  };
  $$('[data-festive-toggle]').forEach((b) => b.addEventListener('click', () => {
    const next = festiveOn() ? 'off' : 'on';
    document.documentElement.dataset.festive = next;
    try { localStorage.setItem('doorly-festive', next); } catch (e) { /* ignore */ }
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    paintFestive();
  }));
  paintFestive();
  // ---------- Doorly Wrapped: story player ----------
  const wr = $('[data-wrapped]');
  if (wr) {
    const slides = $$('.wr-slide', wr);
    const bars = $('.wr-bars', wr);
    bars.innerHTML = slides.map(() => '<i><b></b></i>').join('');
    const barEls = $$('i', bars);
    const DUR = 6500;
    let idx = 0, start = 0, elapsed = 0, paused = false, raf;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const countUp = (el) => {
      const to = Number(el.dataset.count) || 0;
      if (reduce || to === 0) { el.textContent = to.toLocaleString('en-US'); return; }
      const t0 = performance.now();
      const step = (t) => { const f = Math.min(1, (t - t0) / 1100); el.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))).toLocaleString('en-US'); if (f < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    const show = (n) => {
      idx = Math.max(0, Math.min(slides.length - 1, n));
      slides.forEach((sl, k) => sl.classList.toggle('on', k === idx));
      barEls.forEach((b, k) => { b.classList.toggle('done', k < idx); $('b', b).style.width = k < idx ? '100%' : '0'; });
      $$('[data-count]', slides[idx]).forEach(countUp);
      wr.classList.toggle('at-end', idx === slides.length - 1);
      wr.classList.toggle('light', slides[idx].classList.contains('s-blush') || slides[idx].classList.contains('s-peach'));
      elapsed = 0; start = performance.now();
    };
    const loop = (t) => {
      if (!paused && idx < slides.length - 1) {
        elapsed += t - start;
        $('b', barEls[idx]).style.width = Math.min(100, (elapsed / DUR) * 100) + '%';
        if (elapsed >= DUR) show(idx + 1);
      } else if (idx === slides.length - 1) { $('b', barEls[idx]).style.width = '100%'; }
      start = t; raf = requestAnimationFrame(loop);
    };
    const setPaused = (p) => { paused = p; wr.classList.toggle('paused', p); };
    $('[data-wr-next]', wr).addEventListener('click', () => show(idx + 1));
    $('[data-wr-prev]', wr).addEventListener('click', () => show(idx - 1));
    const pb = $('[data-wr-pause]', wr); if (pb) pb.addEventListener('click', () => setPaused(!paused));
    const rs = $('[data-wr-restart]', wr); if (rs) rs.addEventListener('click', () => show(0));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') show(idx + 1);
      else if (e.key === 'ArrowLeft') show(idx - 1);
      else if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
      else if (e.key === 'Escape') location.href = '/customer';
    });
    // hold to pause, like stories
    let holdT;
    $$('.wr-nav', wr).forEach((n) => {
      n.addEventListener('pointerdown', () => { holdT = setTimeout(() => setPaused(true), 260); });
      n.addEventListener('pointerup', () => { clearTimeout(holdT); });
    });
    // shareable card: drawn on a canvas and downloaded as a PNG
    const saveBtn = $('[data-wr-save]', wr);
    if (saveBtn) saveBtn.addEventListener('click', async () => {
      const d = JSON.parse(wr.dataset.share);
      try { await document.fonts.ready; } catch (e) { /* ignore */ }
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 1080, 1350); grd.addColorStop(0, '#F0396F'); grd.addColorStop(1, '#FF7A3D');
      g.fillStyle = grd; g.fillRect(0, 0, 1080, 1350);
      g.fillStyle = 'rgba(255,255,255,.12)';
      const arch = (x, y, w, h) => { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); g.fill(); };
      arch(800, 50, 200, 300); arch(890, 190, 150, 240);
      const serif = '"Fraunces Variable", Georgia, serif', sans = '"Instrument Sans Variable", Arial, sans-serif';
      g.fillStyle = '#fff';
      g.font = `700 34px ${sans}`; g.fillText('DOORLY WRAPPED ' + d.year, 80, 130);
      g.font = `560 96px ${serif}`; g.fillText(d.name + '’s', 80, 260); g.fillText(String(d.year), 80, 360);
      const rows = [['Orders', String(d.orders)], ['Items at my door', String(d.items)], ['Favourite shop', d.fav || '–'], ['Dish of the year', d.dish || '–'], ['Personality', d.persona || '–'], ['Fastest delivery', d.fastest ? d.fastest + ' min' : '–'], ['Shops tried', String(d.tried)]];
      let y = 470;
      rows.forEach(([k, v]) => {
        g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.roundRect(80, y, 920, 98, 24); g.fill();
        g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `700 26px ${sans}`; g.fillText(k, 112, y + 40);
        g.fillStyle = '#fff'; g.font = `560 40px ${serif}`;
        let txt = v; while (g.measureText(txt).width > 560 && txt.length > 4) txt = txt.slice(0, -2);
        if (txt !== v) txt += '…';
        g.textAlign = 'right'; g.fillText(txt, 968, y + 64); g.textAlign = 'left';
        y += 112;
      });
      g.font = `600 30px ${sans}`; g.fillStyle = '#fff'; g.fillText('Your neighbourhood, delivered.', 80, 1290);
      c.toBlob((blob) => {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `doorly-wrapped-${d.year}.png`;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }, 'image/png');
    });
    show(0); raf = requestAnimationFrame((t) => { start = t; loop(t); });
    document.addEventListener('visibilitychange', () => setPaused(document.hidden || paused));
  }

  // ---------- one-tap note suggestions ----------
  const NOTE_CHIPS = {
    Restaurant: ['No onions', 'Extra spicy', 'Not spicy', 'Sauce on the side', 'Extra tahini', 'No cutlery'],
    Pharmacy: ['Generic brand is fine', 'Call me before swapping', 'Check expiry date', 'Smallest pack'],
  };
  function fillChips(box, kind) {
    if (!box) return;
    const input = box.closest('form').querySelector('[name=notes]');
    box.innerHTML = '';
    (NOTE_CHIPS[kind] || NOTE_CHIPS.Restaurant).forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'note-chip'; b.textContent = '+ ' + t;
      b.addEventListener('click', () => {
        const parts = input.value.split(',').map((x) => x.trim()).filter(Boolean);
        const i = parts.findIndex((x) => x.toLowerCase() === t.toLowerCase());
        if (i >= 0) parts.splice(i, 1); else parts.push(t);
        input.value = parts.join(', ').slice(0, 255);
        b.classList.toggle('on', i < 0);
        input.focus();
      });
      box.appendChild(b);
    });
  }
  document.querySelectorAll('[data-note-chips]:not([data-note-chips=auto])').forEach((b) => fillChips(b, b.dataset.noteChips));
  document.querySelectorAll('details.note-edit').forEach((d) => d.addEventListener('toggle', () => { if (d.open) { const i = d.querySelector('[name=notes]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }));
  // Arriving from the bag drawer's "Add note" link opens that item's note box.
  if (/^#item-\d+$/.test(location.hash)) { const d = document.querySelector(location.hash + ' details.note-edit'); if (d && !d.querySelector('.note-text')) d.open = true; }
})();
