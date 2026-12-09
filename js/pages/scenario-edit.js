/* Scenario editor (main since 2026-12-04; built first as the “logic” variant).
   Concept Logic Builder v2: one rule, three layers, each step shows up only once the one before it is done:
     1 How it starts   — I tap it | Automatically (the only place a scene vs an automation is decided)
     2 Trigger         — any one starts it (OR)         · Only if — all must hold (AND), else skipped + logged why
     3 Then do         — the devices                    · Close the loop — put things back later (optional)
   Two pickers that used to be long lists (user, 2026-12-03):
   · a sensor that measures several things (temperature AND humidity): tabs pick ONE metric, then a two-way
     segmented (Rises above | Drops below), then the value on the big − 27.0 °C + — never four mixed rows;
   · a 3-key wall switch / remote: one row in the list; its sheet has one card per button with Press once / twice /
     Hold (Apple Home, IKEA) — chunks of three instead of “Right · 1 click, Right · 2 clicks, …” in one long list.
   No tabs and no drawings (user, 2026-12-03: “the buttons look strange, the two tabs look strange”). */
(() => {
  UI.mount({ variant: 'elevated', panel: true });   // desktop test panel on the right: press the buttons of a switch / remote
  const esc = UI.esc, P = UI.param, SC = Scenarios;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  let s, isNew = false, dirty = false, startOpen = false;
  if (P('id')) { const o = SC.get(P('id')); if (!o) { UI.go('scenarios.html'); return; } s = clone(o); }
  else {
    isNew = true;
    const k = P('new'), manual = k === 'tap' ? true : k === 'auto' ? false : null;   // "+" leaves it open: How it starts comes first
    s = { name: 'New scenario', icon: 'start-auto', manual, on: true, when: [], only: [], do: [] };   // the rocket by default (user, 2026-12-04)
    const pr = /^([\w-]+):(\d+):(\w+)$/.exec(P('press') || '');   // from the Buttons page / a remote's page: this key, this press
    if (pr) { s.manual = false; s.icon = 'dev-buttons'; s.when = [{ k: 'dev', id: pr[1], ch: +pr[2], ev: 'press', v: pr[3] }]; const rd = Store.device(pr[1]);
      s.name = SC.isRemote(rd) ? `${SC.keysOf(rd).length > 1 ? SC.keyName(pr[1], +pr[2]) : rd.name} · ${pressLabel(pr[3])}` : `${keyPos(pr[1], +pr[2])} button · ${pressLabel(pr[3])}`; }
  }
  s = Object.assign({ when: [], only: [], do: [], on: true, log: [] }, s);
  if (isNew) { s.id = Store.uid('s'); s.log = []; }
  startOpen = s.manual == null;   // a new “+” scenario starts with its first question open
  const touch = () => { dirty = true; render(); };

  /* ---------- words ---------- */
  function keyPos(id, ch) { const d = Store.device(id), n = d ? SC.tilesOf(d).length : 1; return n === 2 ? ['Left', 'Right'][ch] : n === 3 ? ['Left', 'Middle', 'Right'][ch] : n > 3 ? `Button ${ch + 1}` : 'The'; }
  function pressLabel(v) { return (SC.PRESS.find((p) => p[0] === v) || SC.PRESS[0])[1].toLowerCase(); }
  const M = (m) => SC.METRIC[m];
  /** [title, sub] of a trigger / condition / close-when row — the device goes in the sub line, so the title says what happens */
  function trigRow(t) {
    if (t.k === 'dev' && t.m) return [`${M(t.m).label} ${SC.OPS[t.ev][1]} ${SC.valText(t.m, t.v)}`, SC.devName(t.id)];
    if (t.k === 'dev' && t.ev === 'press') {
      const d = Store.device(t.id);
      if (SC.isRemote(d)) return [SC.keysOf(d).length > 1 ? `${SC.keyName(t.id, t.ch || 0)} ${SC.pressPhrase(t.v)}` : cap1(SC.pressPhrase(t.v)), SC.devName(t.id)];
      return [`${keyPos(t.id, t.ch || 0)} button ${SC.pressPhrase(t.v)}`.replace('The button', 'Button'), `${SC.devName(t.id)} · ${SC.nameOf(t.id, t.ch || 0)}`];
    }
    if (t.k === 'after') return [cap1(SC.closeWhenText(t)), ''];
    return [cap1(SC.triggerText(t).replace(/^when /, '')), ''];
  }
  function condRow(c) {
    if (c.k === 'value') return [`${M(c.m).label} ${SC.OPS[c.op][3]} ${SC.valText(c.m, c.v)}`, SC.devName(c.id)];
    return [cap1(SC.condText(c).replace(/^only (if )?/, (m, f) => (f ? 'if ' : ''))), ''];
  }

  /* ---------- rows ---------- */
  const tIcon = (t) => (t.k === 'time' ? 'clock' : t.k === 'after' ? 'hourglass' : t.k === 'sun' ? (t.ev === 'sunrise' ? 'sunrise' : 'sunset') : t.k === 'dev' ? (t.ev === 'press' ? 'dev-buttons' : SC.iconOf(t.id, t.ch)) : 'my-location');
  const cIcon = (c) => (c.k === 'days' ? 'clock' : SC.iconOf(c.id, c.ch));
  const aIcon = (a) => (a.k === 'dev' ? SC.iconOf(a.id, a.ch) : a.k === 'notify' ? 'notification-bell' : 'tab-scenarios');
  const row = (act, i, ic, text, sub = '') => `<button class="cell scn-row" data-action="${act}" data-i="${i}">
      <span class="cell-icon">${icon(ic, 'icon')}</span><span class="cell-main"><span class="cell-title" style="display:block">${esc(text)}</span>${sub ? `<span class="cell-sub" style="display:block">${esc(sub)}</span>` : ''}</span>${icon('chevron-right', 'chev')}</button>`;
  const addRow = (act, text) => `<button class="cell scn-add-row" data-action="${act}"><span class="cell-icon"><span class="scn-plus">${icon('plus-small', 'icon')}</span></span><span class="cell-main cell-title">${esc(text)}</span></button>`;
  const actSub = (a) => (a.k === 'notify' ? `“${a.text}”` : '');
  const head = (key, title, note = '') => `<div class="list-header scn-lh lg-step" data-key="h-${key}">${esc(title)}${note ? `<span class="lg-opt">${esc(note)}</span>` : ''}</div>`;
  const foot = (key, text) => `<div class="list-footer" data-key="f-${key}">${esc(text)}</div>`;
  const ownDevs = () => { const seen = new Set(); return s.do.filter((a) => a.k === 'dev' && !seen.has(a.id + ':' + (a.ch || 0)) && seen.add(a.id + ':' + (a.ch || 0))); };

  function render() {
    const kind = s.manual == null ? null : s.manual ? 'tap' : 'auto', warn = kind ? SC.warnings(s) : [];
    let h = UI.toolbar({ title: isNew ? 'New scenario' : 'Edit scenario', back: '', plain: true }).replace('<span class="spacer"></span>', `<button class="icon-btn" data-action="cancel" aria-label="Back">${icon('back')}</button>`);
    h += `<div style="height:12px"></div><div class="edit-avatar" style="margin:0 auto 24px"><div class="ring">${SC.ic(s.icon, 'icon', 'style="width:48px;height:48px"')}</div>
        <button class="pen" data-action="pick-icon" aria-label="Change icon">${icon('pen', 'icon', 'style="width:20px;height:20px"')}</button></div>
      <div class="field static" role="button" tabindex="0" data-action="rename"><span class="field-label">Scenario Name</span><div class="t-lg">${esc(s.name)}</div></div>`;
    // 1 · How it starts
    // ONE card: the row “How it starts — Automatically ⌄” and, when open, its two radio choices inside the same card
    // (user, 2026-12-04). Open on a new scenario until something is chosen.
    // icons from Figma Samo-home Icons: “Scenarios/tap-it” 7296:44856, “Scenarios/Rocket” 7129:386 (grey, never blue)
    const KINDS = [['tap', 'I tap it', 'On Home, or by voice', 'start-tap'], ['auto', 'Automatically', 'At a time, or when a device notices something', 'start-auto']];
    h += `<div class="list lg-start" data-key="start"><button class="cell scn-disclose" data-action="start-open" aria-expanded="${startOpen}"><span class="cell-main cell-title">How it starts</span><span class="cell-value">${kind ? KINDS.find((k) => k[0] === kind)[1] : 'Choose'}</span>${icon('chevron-down', 'chev')}</button>
      ${UI.collapse(startOpen, `<div class="lg-kinds" role="radiogroup" aria-label="How it starts">${KINDS.map(([v, l, sub, ic]) => `<button class="option lg-kind" role="radio" aria-checked="${kind === v}" data-action="start" data-v="${v}"><span class="lg-kind-ic">${icon(ic, 'icon')}</span>
        <span class="option-main"><span class="option-title" style="display:block">${l}</span><span class="option-sub" style="display:block">${sub}</span></span><span class="radio">${icon('radio-on')}</span></button>`).join('')}</div>`)}</div>`;
    // 2 · Trigger + Only if
    if (kind === 'auto') {
      h += head('when', 'Trigger') + `<div class="list" data-key="l-when">${s.when.map((t, i) => row('trig', i, tIcon(t), ...trigRow(t))).join('')}${addRow('trig-add', 'Add a trigger')}</div>`
        + (s.when.length > 1 ? foot('when', 'Any one of these starts it.') : '');
      if (s.when.length) h += head('only', 'Only if', 'optional') + `<div class="list" data-key="l-only">${s.only.map((c, i) => row('cond', i, cIcon(c), ...condRow(c))).join('')}${addRow('cond-add', 'Add a condition')}</div>`
        + foot('only', s.only.length > 1 ? 'All of these must be true — otherwise it doesn’t run, and its history says why.' : 'Checked the moment it starts. If it isn’t true, it doesn’t run.');
    }
    // 3 · Then do + Close the loop
    if (kind === 'tap' || (kind === 'auto' && s.when.length)) {
      h += head('do', 'Then do') + `<div class="list" data-key="l-do">${s.do.map((a, i) => row('act', i, aIcon(a), cap1(SC.actionText(a)), actSub(a))).join('')}${addRow('act-add', 'Add an action')}</div>`;
      const nx = SC.next(s);
      if (nx.length) h += `<div class="scn-next" data-key="next">${icon('arrow-fork', 'icon')}<span>When this runs, it also starts ${nx.map((x) => `<b>${esc(x.name)}</b>`).join(', ')}.</span></div>`;
    }
    if (ownDevs().length) {
      const c = s.close;
      h += head('close', 'Close the loop', 'optional');
      if (c && c.when) {
        const left = ownDevs().filter((a) => !c.do.some((x) => x.id === a.id && (x.ch || 0) === (a.ch || 0)));
        h += `<div class="list" data-key="l-close">${row('cl-when', 0, tIcon(c.when), ...trigRow(c.when))}${c.do.map((a, i) => row('cdo', i, aIcon(a), cap1(SC.actionText(a)))).join('')}${left.length ? addRow('cdo-add', 'Add what goes back') : ''}</div>`
          + foot('close', c.do.length ? 'Runs once after each run, then waits for the next one.' : 'Now choose what goes back — only this scenario’s own devices.');
      } else h += `<div class="list" data-key="l-close">${addRow('close-add', 'Add a closing step')}</div>` + foot('close', 'Put things back later — after a while, at a time, or when the device changes back.');
    }
    if (kind) h += settingsCard();
    if (warn.length) h += `<div class="pad" data-key="warn" style="margin-top:20px">${warn.map((w) => `<div class="banner warn" style="margin-top:8px">${icon('round-info')}<div>${esc(w)}</div></div>`).join('')}</div>`;
    if (kind) h += `<div class="pad scn-foot" data-key="foot"><button class="btn btn-glass btn-block" data-action="try" ${s.do.length ? '' : 'disabled'}>Try it now</button></div>`;
    if (!isNew && !s.sys) h += `<div class="pad" data-key="del" style="margin-top:24px"><button class="btn btn-danger btn-block" data-action="delete">Delete scenario</button></div>`;
    h += '<div style="height:24px"></div>';
    UI.patch(UI.screen, h);
    const showSave = (isNew && kind) || dirty;
    UI.screen.classList.toggle('with-footer', !!showSave);
    let f = UI.phone.querySelector('.footer-cta');
    if (!f) { f = document.createElement('div'); f.className = 'footer-cta scn-save'; UI.phone.appendChild(f); }
    f.classList.toggle('shown', !!showSave);
    UI.patch(f, `<button class="btn btn-primary btn-block" data-action="save" ${showSave ? '' : 'tabindex="-1"'}>${isNew ? 'Add scenario' : 'Save'}</button>`);
    drawPanel();
  }
  function settingsCard() {
    const rows = [];
    // Turned on: only when editing — a new automation is simply on (user, 2026-12-03: “why is Turned on on the create page”)
    if (!s.manual && !isNew) rows.push(`<button class="cell" data-action="on-toggle"><span class="cell-main cell-title">Turned on</span><span class="switch" role="switch" aria-checked="${s.on !== false}"></span></button>`);
    if (s.manual && !s.sys) rows.push(`<button class="cell" data-action="home-toggle"><span class="cell-main cell-title">Show on Home Screen</span><span class="switch" role="switch" aria-checked="${s.home !== false}"></span></button>`);
    if (!isNew) { const l = (s.log || [])[0]; rows.push(`<button class="cell" data-action="history"><span class="cell-main cell-title">Event History</span><span class="cell-value">${l ? esc(when(l.at)) : 'Nothing yet'}</span>${icon('chevron-right', 'chev')}</button>`); }
    return rows.length ? `<div class="list" style="margin-top:32px" data-key="settings">${rows.join('')}</div>` : '';
  }
  function openHistory() {
    UI.sheet({ title: 'Event History', render: () => {
      const L = (s.log || []).slice(0, 30);
      const rows = L.map((l) => `<div class="cell"><span class="cell-main"><span class="cell-title" style="display:block">${esc(l.ok ? (l.cause === 'Tapped' ? 'Ran' : l.cause ? (/^Back/.test(l.cause) ? l.cause : `Ran · ${l.cause}`) : 'Ran') : (l.text || 'Didn’t finish'))}</span>${!l.ok || (l.text && l.ok) ? `<span class="cell-sub" style="display:block">${esc(l.ok ? l.text : l.cause || '')}</span>` : ''}</span><span class="cell-value">${esc(when(l.at))}</span></div>`).join('');
      return UI.group('', rows || '<div class="cell"><span class="cell-main cell-sub">Nothing yet</span></div>') + '<div class="list-footer">Kept by our server — the last 20 runs.</div>';
    } });
  }
  function when(t) { const d = new Date(t), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return new Date().toDateString() === d.toDateString() ? `Today ${hm}` : `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${hm}`; }

  /* ---------- sheet helpers ---------- */
  const choice = (act, ic, title, sub, data = '') => `<button class="cell" data-action="${act}" ${data}><span class="cell-icon">${icon(ic, 'icon')}</span><span class="cell-main"><span class="cell-title" style="display:block">${esc(title)}</span>${sub ? `<span class="cell-sub" style="display:block">${esc(sub)}</span>` : ''}</span>${icon('chevron-right', 'chev')}</button>`;
  const done = (act, removable) => `<div class="scn-sheet-foot">${removable ? `<button class="btn btn-danger" data-action="${act}-remove">Remove</button>` : ''}<button class="btn btn-primary" data-action="${act}-done">Done</button></div>`;
  const devRows = (L, act) => {
    if (!L.length) return '<div class="pad scn-none">No devices for this yet.</div>';
    const rooms = [...new Set(L.map((x) => x.room))];
    return rooms.map((r) => UI.group(r, L.filter((x) => x.room === r).map((x) => `<button class="cell" data-action="${act}" data-id="${x.id}" data-ch="${x.ch}" data-part="${x.part || 'ev'}"><span class="cell-icon">${icon(x.icon, 'icon')}</span><span class="cell-main"><span class="cell-title" style="display:block">${esc(x.name)}${x.offline ? ' <span class="cell-tag">Offline</span>' : ''}</span>${x.sub ? `<span class="cell-sub" style="display:block">${esc(x.sub)}</span>` : ''}</span>${icon('chevron-right', 'chev')}</button>`).join(''))).join('');
  };
  const deviceList = (role, act) => devRows(SC.pickable(role), act);
  const seg = (act, cur, opts, cls = '') => `<div class="segmented ${cls}">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-action="${act}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${esc(l)}</button>`).join('')}</div>`;
  const clockWheels = (at, kh, km) => { const [hh, mm] = at.split(':').map(Number); return `<div class="tw tw-clock">${UI.wheelHTML(kh, 23, hh, '', true)}<span class="tw-colon">:</span>${UI.wheelHTML(km, 59, mm, '', true)}</div>`; };
  const bindClock = (el, x, field, kh, km) => UI.bindWheels(el, (k) => +x[field].split(':')[k === kh ? 0 : 1], (k, v) => { const p = x[field].split(':'); p[k === kh ? 0 : 1] = String(v).padStart(2, '0'); x[field] = p.join(':'); });
  const DAYNAME = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const repKind = (days) => ({ 1234567: 'all', 12345: 'wd', 67: 'we' }[[...days].sort().join('')] || 'custom');
  const repWord = (days) => ({ all: 'Every day', wd: 'Weekdays', we: 'Weekends' }[repKind(days)] || days.map((d) => DAYNAME[d].slice(0, 3)).join(', '));
  const repeatCard = (x, title = 'Repeat') => `<div class="list-header">${title}</div><div class="list"><div class="cell scn-days" role="group" aria-label="${title}">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button class="scn-day" data-action="rep-day" data-d="${d}" aria-pressed="${x.days.includes(d)}" aria-label="${DAYNAME[d]}">${DAYNAME[d][0]}</button>`).join('')}</div></div>
    <div class="list-footer" data-out="rep">${repWord(x.days)}</div>`;
  /* ---------- Sheet history (user, 2026-12-04: “× on an inner sheet doesn't go back to the trigger / action sheet —
     the user has to start over; a rough UX bug”). A sheet opened FROM a list sheet (Add a trigger → Temperature)
     goes back to that list on × or a tap outside; the sheet stays up and only its content changes (no close / reopen).
     Done and Remove still close everything. ---------- */
  let onList = null, backSheet = null, closingAll = false;
  function showList(fn, cfg) { onList = fn; backSheet = null; const r = UI.sheet(Object.assign({}, cfg, { onClose: () => { onList = null; setTimeout(drawPanel, 0); } })); drawPanel(); return r; }
  function showDetail(cfg) {
    if (onList) { backSheet = onList; onList = null; }   // opened from the list on screen → remember it
    const back = backSheet;
    const r = UI.sheet(Object.assign({}, cfg, { onClose: () => { backSheet = null; setTimeout(drawPanel, 0); if (closingAll || !back) return; sh = null; SC.sheetBack(back); } }));
    setTimeout(drawPanel, 0);
    return r;
  }
  function closeAll() { closingAll = true; onList = null; backSheet = null; UI.closeSheet(); closingAll = false; }
  let sh = null;   // the open sheet's draft: { kind, i, x }
  /* ---------- Desktop test panel (user, 2026-12-04): press a switch's / remote's buttons as if for real, so a button
     sheet shows which one was pressed. While a button sheet is open only that device is listed. Not part of the app. */
  function drawPanel() {
    const panel = document.getElementById('protoPanel'); if (!panel) return;
    const one = sh && sh.d && sh.x && sh.x.ev === 'press' && UI.sheetOpen ? sh.d : null;
    const devs = one ? [one] : Store.state.devices.filter((d) => SC.hasButtons(d));
    UI.patch(panel, `<div class="pp-title">Press a button</div>
      <p class="pp-note">Not part of the app. Plays a real press on the device — an open button sheet lights up the one you pressed, and scenarios run as they would.</p>
      ${devs.map((d) => `<h3>${esc(d.name.replace(/ [rs]$/, ''))}</h3>${SC.keysOf(d).map((k, ch) => `<div class="pp-group">${esc(SC.isRemote(d) ? k : `${keyPos(d.id, ch)} · ${k}`)}</div><div class="pp-row">${SC.pressesOf(d).map((p) => `<button class="pp-btn" data-action="pp-press" data-id="${d.id}" data-ch="${ch}" data-v="${p[0]}">${esc(p[1])}</button>`).join('')}</div>`).join('')}`).join('')}`);
  }
  function simPress(id, ch, v) {
    const d = Store.device(id); if (!d) return;
    if (Devices[d.type].press) { Devices[d.type].press(d, ch, v); Store.save(); return; }   // no toast: the open sheet itself shows it
    d.events.unshift({ action: v, ch, t: Date.now() }); d.events.length = Math.min(d.events.length, 20); Store.save();
  }
  const reopen = () => sh && sh.open && sh.open();

  /* ---------- Trigger ---------- */
  function trigChooser() {
    showList(trigChooser, { title: 'Add a trigger', render: () => UI.group('',
      choice('t-time', 'clock', 'At a time', 'e.g. 07:30 on weekdays')) + deviceList('ev', 't-dev-pick') });   // no sunrise / sunset (user, 2026-12-04)
  }
  function timeSheet(kind, i, x, title) {
    sh = { kind, i, x, open: () => showDetail({ title, render: () => `<div class="pad">${clockWheels(x.at, 'h', 'm')}</div>${repeatCard(x)}`, footer: done(kind, i != null), onMount: (el) => bindClock(el, x, 'at', 'h', 'm') }) };
    reopen();
  }
  function trigTime(i) { timeSheet('trig', i, i != null ? clone(s.when[i]) : { k: 'time', at: '07:30', days: [1, 2, 3, 4, 5] }, 'At a time'); }
  function trigSun(i) {
    const t = i != null ? clone(s.when[i]) : { k: 'sun', ev: 'sunset', off: 0 };
    sh = { kind: 'trig', i, x: t, open: () => showDetail({ title: 'Sunrise or sunset', render: () => `<div class="list">${Kit.radio('sun-ev', t.ev, [['sunrise', 'Sunrise', `Today ${SC.SUN.sunrise}`], ['sunset', 'Sunset', `Today ${SC.SUN.sunset}`]])}</div>
        <div class="list" style="margin-top:16px"><div class="cell"><span class="cell-main cell-title">${t.off ? `${Math.abs(t.off)} min ${t.off < 0 ? 'before' : 'after'}` : 'Exactly at it'}</span>${Kit.stepper('sun-off', 'off', t.off ? `${t.off > 0 ? '+' : '−'}${Math.abs(t.off)}` : '0', t.off <= -60, t.off >= 60)}</div></div>`, footer: done('trig', i != null) }) };
    reopen();
  }

  /* ---------- One thing a device reports — the same sheet for Trigger, Only if and Close the loop ----------
     The list already said WHICH thing (Temperature, Humidity, the buttons, a channel's on / off), so the sheet asks
     one short question with the app's own controls — no tabs (user, 2026-12-03; Apple Home / Google Home / HA):
     · a measured value: Rises above | Drops below as a radio card, the value on the Timer's wheel, “Now 23.4 °C”
     · buttons: one card per button (Apple Home / IKEA: Single, Double, Long press per button) — chunks of 3,
       never one long “Right · 1 click, Right · 2 clicks …” list
     · on / off and other events: a radio card */
  const OPPOSITE = { open: 'close', close: 'open', openFor: 'close', motion: 'clear', clear: 'motion', someone: 'empty', empty: 'someone', on: 'off', off: 'on', lock: 'unlock', unlock: 'lock', running: 'finished', finished: 'running', bad: 'good', good: 'bad' };
  const GAP_BACK = { t: 2, h: 10, kw: 1 };
  const partOf = (x) => (x.m ? 'm:' + x.m : x.ev === 'press' ? 'press' : 'ev');
  function blank(role, d, ch, key) {
    const c = SC.cap(d);
    if (key.startsWith('m:')) { const m = key.slice(2); return role === 'cond' ? { k: 'value', id: d.id, ch: 0, m, op: 'above', v: M(m).up } : { k: 'dev', id: d.id, ch: 0, m, ev: 'above', v: M(m).up }; }
    if (key === 'press') {   // start on the first press nothing uses yet (not on one another scenario already has)
      const P = SC.pressesOf(d); for (let k = 0; k < SC.keysOf(d).length; k++) for (const p of P) if (!SC.pressUsers(d.id, k, p[0], s.id).length) return { k: 'dev', id: d.id, ch: k, ev: 'press', v: p[0] };
      return { k: 'dev', id: d.id, ch: 0, ev: 'press', v: P[0][0] };
    }
    if (role === 'cond') return { k: 'state', id: d.id, ch, is: c.st[0].k };
    const e = c.ev[0]; return Object.assign({ k: 'dev', id: d.id, ch, ev: e.k }, e.num ? { v: e.num.def } : {});
  }
  /** the title of one button's card: “Left button · Main lights” (wall switch), “Button 2”, “Both buttons” (remote) */
  function keyTitle(d, k) {
    if (SC.isRemote(d)) return SC.keysOf(d).length > 1 ? SC.keyName(d.id, k) : '';
    return SC.keysOf(d).length > 1 ? `${keyPos(d.id, k)} button · ${SC.nameOf(d.id, k)}` : '';
  }
  /** role: 'trig' | 'cond' | 'cwhen'; x0 = an existing draft (edit) or null (new, then part says what) */
  function devSheet(role, id, ch, i, x0, part = 'ev') {
    const d = Store.device(id), list = role === 'cond' ? SC.cap(d, ch).st : SC.cap(d, ch).ev;
    const x1 = x0 || blank(role, d, ch, part), p0 = partOf(x1);
    const opKey = role === 'cond' ? 'op' : 'ev';
    const metrics = SC.metricsOf(d), tabs = p0.startsWith('m:') && metrics.length > 1;   // temperature AND humidity → one sheet, tabs on top
    const title = tabs ? SC.devName(id) : p0.startsWith('m:') ? M(x1.m).label : p0 === 'press' ? SC.devName(id) : SC.nameOf(id, ch);
    function body() {
      const x = sh.x, part = partOf(x);
      if (part.startsWith('m:')) {
        const m = x.m, mm = M(m), now = SC.sig(d, 0)[m], ops = role === 'cond' ? [['above', 'Is above'], ['below', 'Is below']] : [['above', 'Rises above'], ['below', 'Drops below']];
        // the value on a sideways ruler (user, 2026-12-03: the tall wheel took too much room) — scroll it left / right
        return `<div class="list">${Kit.radio('lg-op', x[opKey], ops.map(([v, l]) => [v, l, '']))}</div>${ruler(m, x.v)}
          <div class="list-footer lg-now">${now != null ? `Now ${esc(SC.valText(m, now))}${d.type === 'air' && Devices.air.level ? ` · ${esc(Devices.air.level(m, now))}` : ''}` : 'No reading yet'}</div>`;
      }
      if (part === 'press') {
        // a table (user's pick, 2026-12-04): rows = buttons, columns = presses — one tap picks the button AND the press.
        // Press a real button while it's open and its cell lights up and is chosen (Hue / IKEA “press to identify”).
        const K = SC.keysOf(d), P = SC.pressesOf(d), hit = sh.hit && Date.now() - sh.hit.t < 1600 ? sh.hit : null;
        // what to do is said ONCE, under the title (the sheet's sub line, Figma 6696:5310) — not as a footer after the table
        // a press another scenario already uses (user, 2026-12-04): said before you pick (under the button's name /
        // the press) and, if you pick it anyway, one line under the table — both will run
        const usedBy = (k, v) => SC.pressUsers(d.id, k, v, s.id);
        const doesWord = (x2) => { const r = x2.do.length === 1 && x2.do[0].k === 'run' && SC.get(x2.do[0].sid); return r ? r.name : x2.name; };
        const taken = usedBy(x.ch || 0, x.v);
        const warn = taken.length ? `<div class="banner warn lg-used">${icon('round-info')}<div>This press already starts “${esc(doesWord(taken[0]))}”. Both will run.</div></div>` : '';   // .sheet .banner has the gutter
        if (K.length < 2) return `<div class="list">${Kit.radio('lg-press', x.v, P.map((p) => { const u = usedBy(0, p[0]); return [p[0], PRESS_TITLE[p[0]], u.length ? `Starts “${doesWord(u[0])}”` : '']; }))}</div>${warn}`
          .replace(/(<button class="option)([^>]*data-v="([a-z]+)")/g, (m, a, b, v) => (hit && hit.v === v ? `${a} rm-hit${b}` : m));
        const used = (k) => P.map((p) => { const u = usedBy(k, p[0]); return u.length ? `${p[1]}: ${doesWord(u[0])}` : ''; }).filter(Boolean).join(' · ');
        const label = (k) => [SC.isRemote(d) ? K[k] : keyPos(d.id, k), [SC.isRemote(d) ? '' : SC.nameOf(d.id, k), used(k)].filter(Boolean).join(' · ')];
        return `<div class="list lg-grid" role="radiogroup" aria-label="Button and press" style="--cols:${P.length}">
          <div class="lg-grid-row lg-grid-head" aria-hidden="true"><span></span>${P.map((p) => `<span>${esc(p[1])}</span>`).join('')}</div>
          ${K.map((n, k) => { const [t, sub] = label(k);
            return `<div class="lg-grid-row ${hit && hit.ch === k ? 'hit' : ''}"><span class="lg-grid-key"><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${P.map((p) => { const on = (x.ch || 0) === k && x.v === p[0];
              return `<button class="lg-cell ${hit && hit.ch === k && hit.v === p[0] ? 'hit' : ''} ${usedBy(k, p[0]).length ? 'used' : ''}" role="radio" aria-checked="${on}" data-action="lg-pv" data-v="${k}|${p[0]}" aria-label="${esc(t)} · ${esc(p[1])}"><span class="radio">${icon('radio-on')}</span></button>`; }).join('')}</div>`; }).join('')}
        </div>${warn}`;
      }
      const k = role === 'cond' ? 'is' : 'ev', cur = x[k], e = SC.findIn(list, cur);
      return `<div class="list">${Kit.radio('lg-ev', cur, list.map((o) => [o.k, o.label + (o.num ? '…' : ''), '']))}</div>
        ${e && e.num ? `<div class="list" style="margin-top:16px"><div class="cell"><span class="cell-main"><span class="cell-title" style="display:block">${esc(e.label)}</span>${e.num.hint ? `<span class="cell-sub" style="display:block">${esc(e.num.hint)}</span>` : ''}</span>${Kit.stepper('ev-v', 'v', `${x.v} ${e.num.unit}`, x.v <= e.num.min, x.v >= e.num.max)}</div></div>` : ''}`;
    }
    // the ruler follows the finger (or the mouse) without a re-render; the big number follows the value
    const onMount = (el) => bindRuler(el, (v) => { sh.x.v = v; });
    sh = { kind: role, i, x: x1, d, role, list, opKey, ui: { open: '' }, seenT: ((d.events || [])[0] || {}).t, open: () => showDetail({ title, tabs: tabs ? () => seg('lg-part', 'm:' + sh.x.m, metrics.map((m) => ['m:' + m, metrics.length > 3 && M(m).short ? M(m).short : M(m).label]), 'lg-tabs') : undefined, sub: tabs ? '' : p0.startsWith('m:') ? esc(SC.devName(id)) : p0 === 'press' ? esc(pressSub(d)) : '', render: body, footer: () => done(role, i != null), onMount }) };
    reopen();
  }
  /* ---------- A sideways ruler for a measured value (like a scale's ruler: ticks scroll under a fixed needle) ----------
     px = space per step, major / label = every how many units a tick is long / numbered. Scroll snaps to a step. */
  const RULER = { t: { px: 10, major: 1, label: 2 }, h: { px: 14, major: 10, label: 10 }, kw: { px: 12, major: 1, label: 1 },
    co2: { px: 12, major: 100, label: 200 }, pm: { px: 12, major: 10, label: 20 }, voc: { px: 12, major: 50, label: 50 }, hcho: { px: 12, major: 0.05, label: 0.1 } };
  function ruler(m, v) {
    const mm = M(m), R = RULER[m], n = Math.round((mm.max - mm.min) / mm.step), on = (x, e) => Math.abs(x / e - Math.round(x / e)) < 1e-6;
    let ticks = '';
    for (let i = 0; i <= n; i++) { const x = +(mm.min + i * mm.step).toFixed(2); ticks += `<i class="${on(x, R.major) ? 'mj' : ''}" data-i="${i}">${on(x, R.label) ? `<b>${x}</b>` : ''}</i>`; }
    return `<div class="lg-ruler" style="--px:${R.px}px" data-min="${mm.min}" data-step="${mm.step}" data-n="${n}">
      <div class="lg-ruler-val"><b data-out="rv">${esc(mm.fmt(v))}</b><span>${esc(mm.unit)}</span></div>
      <div class="lg-ruler-win"><div class="lg-ruler-track" tabindex="0" role="slider" aria-label="${esc(mm.label)}" aria-valuemin="${mm.min}" aria-valuemax="${mm.max}" aria-valuenow="${v}"><span class="sp"></span>${ticks}<span class="sp"></span></div><i class="lg-ruler-needle"></i></div></div>`;
  }
  function bindRuler(el, onChange) {
    const r = el.querySelector('.lg-ruler'); if (!r) return;
    const tr = r.querySelector('.lg-ruler-track'), min = +r.dataset.min, step = +r.dataset.step, n = +r.dataset.n, px = parseFloat(getComputedStyle(r).getPropertyValue('--px'));
    // a re-render (Rises above ↔ Drops below, Temperature ↔ Humidity) keeps the same element: refresh its state
    // (incl. the scale) and attach the listeners once — they read everything from tr._lg
    tr._lg = { cur: Math.round((sh.x.v - min) / step), onChange, fmt: M(sh.x.m).fmt, out: r.querySelector('[data-out="rv"]'), min, step, n, px };
    tr.scrollLeft = tr._lg.cur * px;
    if (tr._bound) return; tr._bound = true;
    tr.addEventListener('scroll', () => {
      const st = tr._lg, i = Math.max(0, Math.min(st.n, Math.round(tr.scrollLeft / st.px))); if (i === st.cur) return;
      st.cur = i; const v = +(st.min + i * st.step).toFixed(2);
      st.out.textContent = st.fmt(v); tr.setAttribute('aria-valuenow', v); UI.haptic('selection'); st.onChange(v);
    }, { passive: true });
    // a mouse can't swipe a scroll strip: drag it (grab → follow → snap to the nearest step on release), or use the wheel
    let drag = null;
    tr.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button) return; e.preventDefault(); drag = { x: e.clientX, left: tr.scrollLeft, moved: false }; try { tr.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } tr.classList.add('dragging'); });
    tr.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 3) drag.moved = true; tr.scrollLeft = drag.left - dx; });
    const endDrag = () => { if (!drag) return; tr._moved = drag.moved; drag = null; tr.classList.remove('dragging'); tr.scrollTo({ left: tr._lg.cur * tr._lg.px, behavior: 'smooth' }); setTimeout(() => { tr._moved = false; }, 0); };
    tr.addEventListener('pointerup', endDrag); tr.addEventListener('pointercancel', endDrag);
    // the wheel moves in whole steps: one mouse notch (~100) = 2 steps; a trackpad's small deltas add up the same way
    // (goal: quick notches add up even before the ruler has caught up with the last one)
    let acc = 0, goal = null, at = 0;
    tr.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); acc += e.deltaY;
      const k = Math.trunc(acc / 50); if (!k) return; acc -= k * 50;
      if (goal === null || Date.now() - at > 400) goal = tr._lg.cur; at = Date.now();
      goal = Math.max(0, Math.min(tr._lg.n, goal + k)); tr.scrollTo({ left: goal * tr._lg.px }); }, { passive: false });
    tr.addEventListener('click', (e) => { if (tr._moved) return; const t = e.target.closest('i[data-i]'); if (t) tr.scrollTo({ left: +t.dataset.i * tr._lg.px, behavior: 'smooth' }); });
    tr.addEventListener('keydown', (e) => { const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!dir) return; e.preventDefault(); tr.scrollTo({ left: Math.max(0, Math.min(tr._lg.n, tr._lg.cur + dir)) * tr._lg.px }); });
  }
  /** the button sheet's one-line help under its title: what to tap — or just press the real thing */
  // the goal first (which press starts it), then the shortcut (press the real thing) — in the user's words, not the UI's
  const pressSub = (d) => `Choose which press starts it, or just press it on\u00a0the\u00a0${SC.isRemote(d) ? Devices[d.type].kindWord(d) : 'switch'}.`;
  const PRESS_TITLE = { single: 'Press once', double: 'Press twice', triple: 'Press 3 times', hold: 'Hold', shake: 'Shake', rotr: 'Turn right', rotl: 'Turn left' };
  function openTrig(i) { const t = s.when[i]; if (t.k === 'time') trigTime(i); else if (t.k === 'sun') trigSun(i); else devSheet('trig', t.id, t.ch || 0, i, clone(t)); }

  /* ---------- Only if ---------- */
  function condChooser() {
    showList(condChooser, { title: 'Add a condition', render: () => UI.group('', choice('c-days', 'clock', 'Days of the week', 'e.g. only on weekdays')) + deviceList('st', 'c-dev-pick') });
  }
  function condDays(i) {
    const c = i != null ? clone(s.only[i]) : { k: 'days', days: [1, 2, 3, 4, 5] };
    sh = { kind: 'cond', i, x: c, open: () => showDetail({ title: 'Days of the week', render: () => repeatCard(c, 'Only on').replace('<div class="list-header">Only on</div>', ''), footer: done('cond', i != null) }) };
    reopen();
  }
  function openCond(i) { const c = s.only[i]; if (c.k === 'days') condDays(i); else devSheet('cond', c.id, c.ch || 0, i, clone(c)); }

  /* ---------- Then do ---------- */
  function actChooser() {
    // a scene can't run another scene (doc: “A scene can’t run another scene”) — only an automation can
    const scenes = s.manual ? [] : SC.list().filter((x) => x.manual && x.id !== s.id && !x.sys);
    showList(actChooser, { title: 'Add an action', render: () => UI.group('',
      choice('a-notify', 'notification-bell', 'Send a notification', 'To your phone or the whole family') +
      (scenes.length ? choice('a-run', 'tab-scenarios', 'Run a scene', scenes.map((x) => x.name).slice(0, 3).join(', ')) : '')) + deviceList('act', 'a-dev-pick') });
  }
  const BACKS = [30, 60, 300, 900, 1800, 3600];
  const backLabel = (m) => SC.backWord(m);
  const hsHex = (h, sat) => { const l = 0.5, a = (sat / 100) * Math.min(l, 1 - l); const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
  const hexHS = (hex) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); if (!m) return { h: 0, s: 0 }; const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = !d ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; const l = (mx + mn) / 2; const sat = !d ? 0 : d / (1 - Math.abs(2 * l - 1)); return { h, s: Math.min(100, sat * 100) }; };
  const swHex = (n) => ((Devices.light.SWATCH.find((x) => x.n === n) || {}).hex || n);
  const kColour = (k, k0, k1) => { const t = (k - k0) / (k1 - k0 || 1); const warm = [255, 179, 102], cool = [214, 232, 255]; return `rgb(${warm.map((w, j) => Math.round(w + (cool[j] - w) * t)).join(',')})`; };

  /** Device action. target 'act' = Then do; 'cdo' = Close the loop (no “turn off by itself” there — it IS the putting back). */
  function actDeviceDo(id, ch, i, target = 'act', preset) {
    const d = Store.device(id), acts = SC.cap(d).act;
    const lc = d.type === 'light' ? Devices.light.sceneCaps(d) : null;
    const L = target === 'cdo' ? s.close.do : s.do;
    const a = i != null ? clone(L[i]) : Object.assign({ k: 'dev', id, ch, to: acts[0].k }, preset || {});
    if (a.col && !/^#/.test(a.col) && a.col !== 'white') a.col = swHex(a.col);
    if (a.col === 'white') { delete a.col; a.mode = 'ct'; }
    const ui = { open: '' };
    const isSet = () => a.set !== false && !!(a.br || a.col || a.mode || a.fx);
    const valueRow = (key, title, value) => `<button class="cell scn-disclose" data-action="do-sub" data-v="${key}"><span class="cell-main cell-title">${esc(title)}</span><span class="cell-value" data-out="${key}">${esc(value)}</span>${icon('chevron-right', 'chev')}</button>`;
    function lightCard() {
      const on = isSet(), mode = a.mode === 'ct' || !lc.color ? 'ct' : 'hs';
      const hs = hexHS(a.col || '#ff2563');
      // the main editor's switch (Jakob's law — same thing, same control): off = it comes on as it was last time (the doc's “Keep last setting”)
      let h = `<div class="list">${Kit.sw('do-set', 'set', 'Set brightness and colour', on ? '' : 'Comes on as it was last time', on)}`;
      let body = '';
      if (lc.br) { const br = a.br || 80; body += `<div class="cell slider-row scn-slider"><span class="scn-slider-head"><span class="cell-title">Brightness</span><span class="cell-value" data-out="br">${br} %</span></span><input class="range" type="range" min="1" max="100" value="${br}" data-r="br" style="--v:${(br - 1) / 99}" aria-label="Brightness"></div>`; }
      let look = lc.color && lc.ct ? `<div class="segmented"><button class="${mode === 'hs' ? 'on' : ''}" data-action="do-mode" data-v="hs">Colour</button><button class="${mode === 'ct' ? 'on' : ''}" data-action="do-mode" data-v="ct">White</button></div>` : '';
      if (mode === 'hs' && lc.color) {
        const R = 0.5 * Math.min(1, hs.s / 100), ang = (hs.h - 90) * Math.PI / 180;
        look += `<div class="scn-wheel" data-wheel role="slider" aria-label="Colour" tabindex="0"><i class="scn-knob" style="left:${50 + R * 100 * Math.cos(ang)}%;top:${50 + R * 100 * Math.sin(ang)}%;background:${a.col || '#ff2563'}"></i></div>
          <div class="scn-dots">${Devices.light.SWATCH.filter((x) => x.n !== 'white').map((x) => `<button class="scn-dot" data-action="do-col" data-v="${x.hex}" role="radio" aria-checked="${(a.col || '').toLowerCase() === x.hex}" aria-label="${x.n}" style="--dot:${x.hex}"></button>`).join('')}</div>`;
      } else if (lc.ct) {
        const [k0, k1] = lc.k, k = a.kel || 2700;
        look += `<div class="scn-tone"><span class="scn-slider-head"><span class="cell-title">Tone</span><span class="cell-value" data-out="kel">${k} K</span></span><input class="range scn-ct" type="range" min="${k0}" max="${k1}" step="100" value="${k}" data-r="kel" style="--v:${(k - k0) / (k1 - k0)};--warm:${kColour(k0, k0, k1)};--cool:${kColour(k1, k0, k1)};--cur:${kColour(k, k0, k1)}" aria-label="White tone"></div>`;
      }
      if (look) body += `<div class="cell scn-look">${look}</div>`;
      if (lc.fx.length) body += valueRow('fx', 'Effect', a.fx ? (lc.fx.find((x) => x[0] === a.fx) || [])[1] : 'None');
      return h + UI.collapse(on, body) + '</div>';
    }
    sh = { kind: target, i, x: a, open: () => showDetail({ title: SC.nameOf(id, ch), render: () => {
      const cur = SC.findIn(acts, a.to) || {};
      const blocked = acts.filter((x) => x.manualOnly && !s.manual);
      const shown = acts.filter((x) => !(x.manualOnly && !s.manual));
      let h = `<div class="list">${Kit.radio('do-pick', a.to, shown.map((x) => [x.k, x.label, '']))}</div>`;   // Turn on / Turn off: a radio list, like the main editor (not tabs)
      if (blocked.length) h += `<div class="list-footer">${esc(blocked.map((x) => x.label).join(', '))} is only for “I tap it” — a door should never open on its own.</div>`;
      if (cur.light && lc && (lc.br || lc.color || lc.ct || lc.fx.length)) h += `<div class="scn-gap"></div>` + lightCard();
      if (cur.pos) h += `<div class="scn-gap"></div><div class="list"><div class="cell"><span class="cell-main cell-title">Open</span>${Kit.stepper('do-pos', 'pos', `${a.pos} %`, a.pos <= 0, a.pos >= 100)}</div></div>`;
      if (cur.back && target === 'act') h += `<div class="scn-gap"></div><div class="list">${Kit.sw('do-back-on', 'b', cur.label === 'Open' ? 'Close by itself' : 'Turn off by itself', '', !!a.back)}${UI.collapse(!!a.back, valueRow('back', 'After', a.back ? backLabel(a.back) : ''))}</div>`;
      return h;
    }, footer: () => done(target, i != null), onMount: (el) => bindLook(el, a) }) };
    sh.ui = ui; sh.fxList = lc ? [['', 'None'], ...lc.fx] : []; sh.backTitle = (SC.findIn(acts, a.to) || {}).label === 'Open' ? 'Close after' : 'Turn off after';
    reopen();
  }
  function bindLook(el, a) {
    el.querySelectorAll('input[data-r]').forEach((r) => r.addEventListener('input', () => {
      const k = r.dataset.r, v = +r.value; a[k] = v;
      const out = el.querySelector(`[data-out="${k}"]`); if (out) out.textContent = k === 'kel' ? `${v} K` : `${v} %`;
      r.style.setProperty('--v', (v - +r.min) / (+r.max - +r.min));
      if (k === 'kel') r.style.setProperty('--cur', kColour(v, +r.min, +r.max));
    }));
    const wh = el.querySelector('.scn-wheel[data-wheel]'); if (!wh) return;
    const knob = wh.querySelector('.scn-knob');
    const pick = (e) => {
      const b = wh.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
      const r = Math.min(1, Math.hypot(x, y) / (b.width / 2)), h = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360;
      a.col = hsHex(h, Math.max(8, r * 100)); a.mode = 'hs';
      knob.style.left = `${50 + 50 * r * Math.sin(h * Math.PI / 180)}%`; knob.style.top = `${50 - 50 * r * Math.cos(h * Math.PI / 180)}%`; knob.style.background = a.col;
      el.querySelectorAll('.scn-dot').forEach((dd) => dd.setAttribute('aria-checked', 'false'));
    };
    wh.addEventListener('pointerdown', (e) => { wh.setPointerCapture(e.pointerId); wh.classList.add('dragging'); pick(e); });
    wh.addEventListener('pointermove', (e) => { if (wh.hasPointerCapture(e.pointerId)) pick(e); });
    wh.addEventListener('pointerup', () => wh.classList.remove('dragging'));
  }
  function actNotify(i) {
    const a = i != null ? clone(s.do[i]) : { k: 'notify', text: s.manual ? `${s.name} is done` : '', critical: false };
    sh = { kind: 'act', i, x: a, open: () => showDetail({ title: 'Send a notification', render: () => `<label class="field"><span class="field-label">Message</span><input data-f="text" value="${esc(a.text)}" maxlength="80" placeholder="e.g. The front door is open" autocomplete="off"></label>
      <div class="list" style="margin-top:16px">${Kit.sw('nt-crit', 'c', 'Urgent alert to everyone', 'Rings even on silent phones — for leaks, smoke, break-ins', a.critical)}</div>`, footer: done('act', i != null), onMount: (el) => { const inp = el.querySelector('[data-f="text"]'); inp.addEventListener('input', () => { a.text = inp.value; }); } }) };
    reopen();
  }
  function actRun(i) {
    const scenes = SC.list().filter((x) => x.manual && x.id !== s.id && !x.sys);
    const a = i != null ? clone(s.do[i]) : { k: 'run', sid: (scenes[0] || {}).id };
    sh = { kind: 'act', i, x: a, open: () => showDetail({ title: 'Run a scene', render: () => `<div class="list">${Kit.radio('run-pick', a.sid, scenes.map((x) => [x.id, x.name, `${x.do.length} actions`]))}</div>`, footer: done('act', i != null) }) };
    reopen();
  }
  function openAct(i) { const a = s.do[i]; if (a.k === 'dev') actDeviceDo(a.id, a.ch, i); else if (a.k === 'notify') actNotify(i); else actRun(i); }

  /* ---------- Close the loop: first WHEN, then WHAT goes back (only this scenario's own devices) ---------- */
  function closeAdd() {
    const devTrigs = s.manual ? [] : s.when.filter((t, k, L) => t.k === 'dev' && L.findIndex((q) => q.k === 'dev' && q.id === t.id) === k);
    const example = (t) => {
      if (t.m) return `e.g. ${M(t.m).noun} ${t.ev === 'above' ? 'drops below' : 'rises above'} ${SC.valText(t.m, Math.max(M(t.m).min, Math.min(M(t.m).max, t.v + (t.ev === 'above' ? -1 : 1) * GAP_BACK[t.m])))}`;
      if (t.ev === 'press') return 'e.g. the same button is pressed again';
      const o = SC.findIn(SC.cap(Store.device(t.id)).ev, OPPOSITE[t.ev]); return o ? `e.g. ${SC.nameOf(t.id, t.ch)} ${typeof o.s === 'function' ? o.s(5) : o.s}` : '';
    };
    showList(closeAdd, { title: 'Close the loop', render: () => UI.group('When does it go back?',
      devTrigs.map((t) => choice('cl-dev', t.m ? ({ t: 'temperature', h: 'dev-drop', kw: 'bolt' })[t.m] : SC.iconOf(t.id, t.ch), t.m ? `When ${M(t.m).noun} changes back` : `When ${SC.devName(t.id)} changes back`, example(t), `data-id="${t.id}" data-ch="${t.ch || 0}"`)).join('') +
      choice('cl-time', 'clock', 'At a time', 'e.g. on at 07:00 → off at 09:00') +
      choice('cl-after', 'hourglass', 'After a while', 'e.g. motion → light on → off 5 min later')) + '<div class="list-footer">Next you choose what goes back — only devices this scenario changes.</div>' });
  }
  function closeDev(id) {
    const t = s.when.find((q) => q.k === 'dev' && q.id === id), x = clone(t);
    if (x.m) { x.ev = x.ev === 'above' ? 'below' : 'above'; x.v = Math.max(M(x.m).min, Math.min(M(x.m).max, x.v + (x.ev === 'below' ? -1 : 1) * GAP_BACK[x.m])); }
    else if (x.ev !== 'press') { const o = OPPOSITE[x.ev]; if (o && SC.findIn(SC.cap(Store.device(id)).ev, o)) x.ev = o; delete x.v; const e = SC.evOf(x); if (e && e.num) x.v = e.num.def; }
    devSheet('cwhen', id, x.ch || 0, null, x);
  }
  function closeTime(i) { timeSheet('cwhen', i, i != null ? clone(s.close.when) : { k: 'time', at: '09:00', days: (s.when.find((t) => t.k === 'time') || {}).days ? [...s.when.find((t) => t.k === 'time').days] : [1, 2, 3, 4, 5, 6, 7] }, 'Go back at'); }
  const AFTERS = [1, 5, 15, 30, 60, 120];
  function closeAfter(i) {
    const x = i != null ? clone(s.close.when) : { k: 'after', min: 5 };
    sh = { kind: 'cwhen', i, x, open: () => showDetail({ title: 'Go back after', render: () => `<div class="pad scn-after"><div class="tw">${UI.wheelHTML('ah', 23, Math.floor(x.min / 60), 'h')}${UI.wheelHTML('am', 59, Math.round(x.min % 60), 'min')}</div>
        <div class="chips scn-after-chips">${AFTERS.map((b) => `<button class="chip" data-action="cl-after-v" data-v="${b}" aria-pressed="${b === x.min}">${SC.backWord(b)}</button>`).join('')}</div></div>
        <div class="list-footer">Counts again from every run — while there is motion, the light stays on.</div>`, footer: done('cwhen', i != null),
      onMount: (el) => UI.bindWheels(el.querySelector('.scn-after'), (k) => (k === 'ah' ? Math.floor(x.min / 60) : Math.round(x.min % 60)), (k, v) => {
        const hh = k === 'ah' ? v : Math.floor(x.min / 60), mm = k === 'am' ? v : Math.round(x.min % 60); x.min = Math.max(1, hh * 60 + mm);
        el.querySelectorAll('.scn-after-chips .chip').forEach((c) => c.setAttribute('aria-pressed', String(+c.dataset.v === x.min)));
      }) }) };
    reopen();
  }
  function openCloseWhen() { const w = s.close.when; if (w.k === 'time') closeTime('w'); else if (w.k === 'after') closeAfter('w'); else devSheet('cwhen', w.id, w.ch || 0, 'w', clone(w)); }
  function closeDevList() {
    const L = ownDevs().filter((a) => !s.close.do.some((x) => x.id === a.id && (x.ch || 0) === (a.ch || 0)));
    showList(closeDevList, { title: 'What goes back?', render: () => UI.group('This scenario’s devices', L.map((a) => choice('cdo-pick', SC.iconOf(a.id, a.ch), SC.nameOf(a.id, a.ch), `Now it does: ${SC.actionText(a)}`, `data-id="${a.id}" data-ch="${a.ch || 0}"`)).join('')) });
  }
  const backTo = (a) => (a.to === 'on' ? { to: 'off' } : a.to === 'off' ? { to: 'on' } : a.to === 'pos' ? { to: 'off' } : a.to === 'lock' ? { to: 'lock' } : {});

  const listOf = (kind) => (kind === 'trig' ? s.when : kind === 'cond' ? s.only : kind === 'cdo' ? s.close.do : s.do);
  function commit(kind) {
    if (kind === 'cwhen') {
      const first = !s.close; if (first) s.close = { when: sh.x, do: [] }; else s.close.when = sh.x;
      sh = null; closeAll(); touch();
      if (!s.close.do.length) setTimeout(closeDevList, 380);   // the second half of the step: what goes back
      return;
    }
    const L = listOf(kind);
    if (sh.i != null) L[sh.i] = sh.x; else L.push(sh.x);
    sh = null; closeAll(); touch();
  }
  function removeItem(kind) {
    if (kind === 'cwhen') delete s.close; else listOf(kind).splice(sh.i, 1);
    if (kind === 'act' && s.close) s.close.do = s.close.do.filter((x) => s.do.some((a) => a.k === 'dev' && a.id === x.id && (a.ch || 0) === (x.ch || 0)));
    sh = null; closeAll(); touch();
  }

  /* ---------- actions ---------- */
  const SCN_ICONS = [
    ['Scenarios', ['start-auto', 'tab-scenarios', 'moon-fill', 'sun', 'sunrise', 'sunset', 'tab-home', 'lock', 'notification-bell', 'clock', 'power', 'shield-check', 'temperature', 'dev-buttons', 'my-location']],
    ['Devices', ['dev-bulb', 'dev-lamp', 'dev-curtains', 'dev-door-02', 'dev-tv-1', 'dev-washing', 'dev-radiator', 'dev-drop', 'dev-motion', 'dev-fan', 'dev-ac', 'dev-kettle']],
  ];
  function leave() { UI.go(s.sys ? 'index.html' : P('from') === 'buttons' && P('dev') ? `buttons.html?id=${P('dev')}` : P('from') === 'device' && P('dev') ? `device.html?id=${P('dev')}` : 'scenarios.html'); }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  UI.on({
    cancel: () => (dirty ? UI.confirm({ title: 'Discard changes?', text: 'What you changed in this scenario will be lost.', ok: 'Discard', onOk: leave }) : leave()),
    save: () => {
      if (s.manual == null) { UI.toast('Choose how it starts'); return; }
      if (!s.manual && !s.when.length) { UI.toast('Add a trigger'); return; }
      if (!s.do.length) { UI.toast('Add at least one action'); return; }
      const out = clone(s);
      if (out.manual) { out.when = []; out.only = []; }
      if (out.close && !(out.close.do || []).length) delete out.close;
      if (out.sys) out.follow = false;
      const noUnlock = (a) => !(a.k === 'dev' && a.to === 'unlock' && !out.manual);
      out.do = out.do.filter(noUnlock); if (out.close) out.close.do = out.close.do.filter(noUnlock);
      SC.upsert(out);
      SafeStorage.session.setItem('samo-flash', isNew ? `“${out.name}” added` : 'Saved');
      leave();
    },
    delete: () => UI.confirm({ title: `Delete “${s.name}”?`, text: 'The devices stay as they are. This can’t be undone.', onOk: () => { SC.remove(s.id); SafeStorage.session.setItem('samo-flash', 'Scenario deleted'); leave(); } }),
    try: () => {
      const saved = !isNew && !dirty && SC.get(s.id);
      const r = SC.fire(saved || Object.assign(clone(s), { log: [] }), 'Try it now', { test: true });
      if (saved) s.log = clone(saved.log);
      render();
      UI.toast(r.problems && r.problems.length ? r.problems[0] : r.note ? `Done · normally it would skip now: ${r.note}` : 'Done — check your devices');
    },
    rename: () => UI.prompt({ title: 'Name', label: 'Scenario name', value: s.name, onOk: (v) => { s.name = v; touch(); } }),
    'pick-icon': () => {
      let tab = (s.icon || '').startsWith('emoji:') ? 'emoji' : 'icons';
      const emojiHTML = () => `<div class="ip-list">${SC.EMOJI.map(([g, list]) => `<section class="ip-group"><div class="ip-title">${esc(g)}</div><div class="ip-grid emoji-grid">${list.map((e) => `<button data-action="sc-icon" data-n="emoji:${e}" aria-pressed="${s.icon === 'emoji:' + e}" aria-label="${e}"><span class="emoji-ic">${e}</span></button>`).join('')}</div></section>`).join('')}</div>`;
      const sheet = UI.sheet({ title: 'Select an icon',
        tabs: () => `<div class="segmented"><button class="${tab === 'icons' ? 'on' : ''}" data-action="ip-tab" data-v="icons">Icons</button><button class="${tab === 'emoji' ? 'on' : ''}" data-action="ip-tab" data-v="emoji">Emoji</button></div>`,
        render: () => (tab === 'icons' ? iconPickerHTML(SCN_ICONS, s.icon, 'sc-icon') : emojiHTML()), footer: ICON_DONE });
      UI.on({ 'ip-tab': ({ v }) => { tab = v; sheet.refresh(); } });
    },
    'sc-icon': ({ n }) => { s.icon = n; dirty = true; UI.closeSheet(); render(); },
    'home-toggle': () => { s.home = s.home === false; touch(); },
    'on-toggle': () => { s.on = s.on === false; touch(); },
    history: () => openHistory(),
    'start-open': () => { startOpen = !startOpen; render(); },
    start: ({ v }) => {
      const m = v === 'tap'; startOpen = false; if (m === s.manual) { render(); return; }
      s.manual = m;
      if (m) s.do = s.do.filter((a) => a.k !== 'run');   // a scene can't run a scene
      touch();
    },

    'trig-add': trigChooser, trig: ({ i }) => openTrig(+i),
    't-time': () => trigTime(), 't-sun': () => trigSun(),
    't-dev-pick': ({ id, ch, part }) => devSheet('trig', id, +ch, null, null, part),
    'sun-ev': ({ v }) => { sh.x.ev = v; reopen(); },
    'sun-off': ({ d }) => { sh.x.off = Math.max(-60, Math.min(60, (+sh.x.off || 0) + 15 * +d)); reopen(); },
    'trig-done': () => commit('trig'), 'trig-remove': () => removeItem('trig'),

    // the device sheet (Trigger / Only if / Close the loop)
    'lg-op': ({ v }) => {
      const x = sh.x, mm = M(x.m); if (x[sh.opKey] === v) return; x[sh.opKey] = v;
      if (x.v === mm.up && v === 'below') x.v = mm.down; else if (x.v === mm.down && v === 'above') x.v = mm.up;   // untouched value → the usual one for that way
      reopen();
    },
    'pp-press': ({ id, ch, v }) => simPress(id, +ch, v),
    'lg-part': ({ v }) => { const x = sh.x; if ('m:' + x.m === v) return; const op = x[sh.opKey], nx = blank(sh.role, sh.d, 0, v), mm = M(nx.m);
      nx[sh.opKey] = op; nx.v = op === 'below' ? mm.down : mm.up; sh.x = nx; reopen(); },
    'lg-open': ({ v }) => { sh.ui.open = sh.ui.open === v ? '' : v; reopen(); },
    'lg-pv': ({ v }) => { const [k, p] = v.split('|'); sh.x.ch = +k; sh.x.v = p; sh.hit = null; reopen(); },
    'lg-key': ({ v }) => { sh.x.ch = +v; sh.ui.open = ''; reopen(); },
    'lg-press': ({ v }) => { sh.x.v = v; sh.ui.open = ''; reopen(); },
    'lg-ev': ({ v }) => {
      const x = sh.x;
      if (sh.role === 'cond') x.is = v;
      else { x.ev = v; const e = SC.findIn(sh.list, v); if (e && e.num) x.v = x.v != null && x.v >= e.num.min && x.v <= e.num.max ? x.v : e.num.def; else delete x.v; }
      reopen();
    },
    'ev-v': ({ d }) => { const n = SC.evOf(sh.x).num; sh.x.v = Math.round(clamp(sh.x.v + n.step * +d, n.min, n.max) * 10) / 10; reopen(); },

    'cond-add': condChooser, cond: ({ i }) => openCond(+i),
    'c-days': () => condDays(),
    'c-dev-pick': ({ id, ch, part }) => devSheet('cond', id, +ch, null, null, part),
    'cond-done': () => commit('cond'), 'cond-remove': () => removeItem('cond'),
    'rep-day': ({ d }) => { const L = sh.x.days, n = +d, i = L.indexOf(n); if (i >= 0) { if (L.length > 1) L.splice(i, 1); } else L.push(n); L.sort(); reopen(); },

    'act-add': actChooser, act: ({ i }) => openAct(+i),
    'a-notify': () => actNotify(), 'a-run': () => actRun(),
    'a-dev-pick': ({ id, ch }) => actDeviceDo(id, +ch),
    'do-pick': ({ v }) => {
      const x = sh.x; x.to = v; const c = SC.findIn(SC.cap(Store.device(x.id)).act, v) || {};
      if (!c.back) delete x.back; if (!c.light) { ['br', 'col', 'mode', 'kel', 'fx', 'set'].forEach((f) => delete x[f]); } if (c.pos) { if (x.pos == null) x.pos = 10; } else delete x.pos;
      reopen();
    },
    'do-set': () => { const x = sh.x; if (x.set === false || !(x.br || x.col || x.mode || x.fx)) { x.set = true; if (!x.br) x.br = 80; if (!x.col && !x.mode) { x.mode = 'ct'; x.kel = 2700; } } else x.set = false; reopen(); },
    'do-mode': ({ v }) => { const x = sh.x; x.mode = v; if (v === 'hs' && !x.col) x.col = '#ff2563'; if (v === 'ct' && !x.kel) x.kel = 2700; reopen(); },
    'do-col': ({ v }) => { sh.x.col = v; sh.x.mode = 'hs'; reopen(); },
    'do-sub': ({ v }) => {
      if (v === 'fx') { UI.subSheet({ title: 'Effect', footer: '', render: () => `<div class="list">${Kit.radio('do-fx', sh.x.fx || '', sh.fxList.map(([k, l]) => [k, l, '']))}</div>` }); return; }
      sh.backDraft = Math.round((sh.x.back || 5) * 60);
      sh.sub = UI.subSheet({ title: sh.backTitle,
        render: () => { const t = sh.backDraft; return `<div class="pad scn-after"><div class="tw">${UI.wheelHTML('ah', 23, Math.floor(t / 3600), 'h')}${UI.wheelHTML('am', 59, Math.floor((t % 3600) / 60), 'min')}${UI.wheelHTML('as', 59, t % 60, 's')}</div>
          <div class="chips scn-after-chips">${BACKS.map((b) => `<button class="chip" data-action="do-back" data-v="${b}" aria-pressed="${b === t}">${backLabel(b / 60)}</button>`).join('')}</div></div>`; },
        footer: () => `<button class="btn btn-primary btn-block" data-action="back-done" ${sh.backDraft ? '' : 'disabled'}>Done</button>`,
        onMount: (el) => UI.bindWheels(el.querySelector('.scn-after'), (k) => { const t = sh.backDraft; return k === 'ah' ? Math.floor(t / 3600) : k === 'am' ? Math.floor((t % 3600) / 60) : t % 60; }, (k, val) => {
          const t = sh.backDraft, h = k === 'ah' ? val : Math.floor(t / 3600), mm = k === 'am' ? val : Math.floor((t % 3600) / 60), ss = k === 'as' ? val : t % 60; sh.backDraft = h * 3600 + mm * 60 + ss;
          el.querySelectorAll('.scn-after .chip').forEach((c) => c.setAttribute('aria-pressed', String(+c.dataset.v === sh.backDraft)));
          const go = el.querySelector('[data-action="back-done"]'); if (go) go.disabled = !sh.backDraft;
        }),
        onClose: () => { sh.sub = null; } });
    },
    'do-fx': ({ v }) => { if (v) sh.x.fx = v; else delete sh.x.fx; UI.closeSubSheet(); reopen(); },
    'do-pos': ({ d }) => { sh.x.pos = Math.max(0, Math.min(100, (sh.x.pos || 0) + 10 * +d)); reopen(); },
    'do-back': ({ v }) => { sh.backDraft = +v; sh.sub && sh.sub.refresh(); },
    'back-done': () => { if (sh.backDraft) sh.x.back = sh.backDraft / 60; UI.closeSubSheet(); reopen(); },
    'do-back-on': () => { if (sh.x.back) delete sh.x.back; else sh.x.back = 5; reopen(); },
    'nt-crit': () => { sh.x.critical = !sh.x.critical; reopen(); },
    'run-pick': ({ v }) => { sh.x.sid = v; reopen(); },
    'act-done': () => { if (sh.x.k === 'notify' && !String(sh.x.text || '').trim()) { UI.toast('Write the message'); return; } commit('act'); },
    'act-remove': () => removeItem('act'),

    'close-add': closeAdd,
    'cl-dev': ({ id }) => closeDev(id),
    'cl-time': () => closeTime(), 'cl-after': () => closeAfter(),
    'cl-after-v': ({ v }) => { sh.x.min = +v; reopen(); },
    'cl-when': () => openCloseWhen(),
    'cwhen-done': () => commit('cwhen'), 'cwhen-remove': () => removeItem('cwhen'),
    'cdo-add': closeDevList,
    'cdo-pick': ({ id, ch }) => { const a = ownDevs().find((q) => q.id === id && (q.ch || 0) === +ch); actDeviceDo(id, +ch, null, 'cdo', backTo(a || {})); },
    cdo: ({ i }) => { const a = s.close.do[+i]; actDeviceDo(a.id, a.ch || 0, +i, 'cdo'); },
    'cdo-done': () => commit('cdo'), 'cdo-remove': () => removeItem('cdo'),
  });

  render();
  Store.subscribe(() => { if (!UI.sheetOpen) render(); });
  // a real press while a button sheet is open: choose that button + press and light its cell
  Store.subscribe(() => {
    if (!sh || !sh.d || !sh.x || sh.x.ev !== 'press' || !UI.sheetOpen) return;
    const e = (sh.d.events || [])[0];
    if (!e || e.t === sh.seenT) return; sh.seenT = e.t;   // only presses that come after the sheet opened
    if (!SC.pressesOf(sh.d).some((p) => p[0] === e.action)) return;
    sh.x.ch = e.ch || 0; sh.x.v = e.action; sh.hit = { ch: e.ch || 0, v: e.action, t: Date.now() }; UI.haptic('selection'); reopen();
  });
})();
