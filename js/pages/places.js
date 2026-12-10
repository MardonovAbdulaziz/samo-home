/* Zones and furniture (presence sensor) — its own pages, like Device Settings (Aqara FP2 study, 2026-12-07/09)
   places.html?id=…                the map + the zones; a bar at the bottom that is always there:
                                   Ready-made rooms · Furniture · New zone (user 2026-12-09: “Add zone was hidden”)
                                   On the map: drag across empty squares = a new zone, drag furniture = move it, tap = choose
   places.html?id=…&z=4            one zone: name (field + chips), its squares (drag over them), what it is, colour, Remove
   places.html?id=…&z=4&new=1      a new zone: same page, blue Add at the bottom
   places.html?id=…&guide=1&step=1 Set up the room (FP2 installation guide): 1 what to watch for · 2 where it is mounted ·
                                   3 check the direction · 4 the walls · 5 learn the empty room
   places.html?id=…&setup=1        Set up the room, once done: the five steps with what each is set to — tap one to change
                                   just that step (&one=1 → Done brings you back here), or set up everything again
   Everything is saved at once (like every settings page); a ready-made room asks first, because it replaces. */
(() => {
  UI.mount({ variant: 'elevated' });
  const d = Store.device(UI.param('id'));
  if (!d || d.type !== 'presence') { UI.go('index.html'); return; }
  const T = Devices.presence, RM = RoomMap, esc = UI.esc, has = Kit.has;
  const from = UI.param('from') === 'settings' ? 'settings' : 'device';
  const back = from === 'settings' ? `device-settings.html?id=${d.id}` : `device.html?id=${d.id}`;
  const listUrl = `places.html?id=${encodeURIComponent(d.id)}&from=${from}`;
  const zn = UI.param('z') == null ? null : +UI.param('z');
  const isNew = UI.param('new') === '1';
  const guide = UI.param('guide') === '1', step = +(UI.param('step') || 1), STEPS_N = 5;
  const learnOnly = UI.param('learn') === '1';
  const setupList = UI.param('setup') === '1', one = UI.param('one') === '1';   // the summary, and one step changed from it
  const setupUrl = `${listUrl}&setup=1`;   // Learn the empty room from Settings: its own page with the radar
  const full = has(d, 'areas');                       // FP2: doors, walls, things that move, furniture, ready-made rooms
  const MAX = full ? RM.MAX_ZONES : 10;
  const kinds = () => (full ? ['zone', 'door', 'noise', 'edge'].concat(d.settings.detectMode === 'fall' ? ['nofall'] : []) : ['zone']).map((k) => [k, RM.KINDS[k].name, RM.KINDS[k].short]);
  const KIND_NAME = (k) => RM.KINDS[k].name;
  let sel = null, info = null, g = null;
  const model = () => Object.assign(T.room(d), { zones: d.zones, stickers: d.stickers || (d.stickers = []) });
  const zone = () => (zn != null ? d.zones.find((z) => z.n === zn) : null);
  const kindOf = (z) => z.kind || 'zone';
  const save = () => { Store.save(); };
  // “Door or passage · 2 m²” — what it is (when not a place for people) and how big, so two zones are told apart
  const sizeText = (z) => [kindOf(z) === 'zone' ? '' : KIND_NAME(kindOf(z)), `${+(z.cells.length * 0.25).toFixed(2)} m²`, kindOf(z) === 'zone' && unseen(z) ? 'Partly not seen' : ''].filter(Boolean).join(' · ');
  const dotHTML = (z) => `<i class="pr-zdot lg" style="background:${kindOf(z) === 'zone' ? RM.rgba(z.color || 'blue', 1) : 'transparent'}" data-k="${kindOf(z)}"></i>`;

  // after the room got smaller: squares outside it go, furniture outside it moves to the edge
  function fit() {
    const m = model(), inRoom = (k) => { const [a, b] = RM.parse(k); return a <= m.cols && b <= m.rows; };
    d.zones.forEach((z) => { z.cells = z.cells.filter(inRoom); }); d.zones = d.zones.filter((z) => z.cells.length || z.draft);
    (d.stickers || []).forEach((st) => { const b = RM.stickerBox(m, st, 1); st.x = Math.max(b.bw / 2, Math.min(st.x, m.cols - b.bw / 2)); st.y = Math.max(b.bh / 2, Math.min(st.y, m.rows - b.bh / 2)); });
  }
  fit();

  // squares of a zone the sensor can't see (beside a wall sensor, past 8 m, outside a ceiling sensor's 2 m)
  const unseen = (z) => { const m = model(); return z.cells.filter((k) => { const [a, b2] = RM.parse(k); return !RM.sees(m, a - 0.5, b2 - 0.5); }).length; };

  /* ---------- pages ---------- */
  const mapHTML = (cls = '') => `<div class="pad pr-edit ${cls}"><canvas id="prMap" data-keep></canvas></div>`;
  function listPage() {
    d.zones = d.zones.filter((z) => !z.draft);
    let h = UI.toolbar({ title: 'Zones and furniture', back, plain: true });
    h += '<div style="height:12px"></div>' + mapHTML();
    // one quiet line that never changes — the controls on a chosen piece speak for themselves (user 2026-12-09)
    h += `<div class="list-footer" data-key="tools">Tap a zone to change it${full ? ', tap furniture to move it' : ''}.</div>`;
    const Z = d.zones.filter((z) => z.cells.length);
    if (Z.length) h += `<div class="list" style="margin-top:24px">${Z.map((z) => `<a class="cell has-icon" href="${listUrl}&z=${z.n}"><span class="cell-icon">${dotHTML(z)}</span><span class="cell-main"><span class="cell-title" style="display:block">${esc(z.name)}</span><span class="cell-sub" style="display:block">${esc(sizeText(z))}</span></span>${icon('chevron-right', 'chev')}</a>`).join('')}</div>
      ${Z.length >= MAX ? `<div class="list-footer">This sensor keeps up to ${MAX} zones.</div>` : ''}`;
    return h + '<div style="height:32px"></div>';
  }
  function zonePage(z) {
    const k = kindOf(z);
    let h = UI.toolbar({ title: isNew ? 'New zone' : z.name, back: listUrl, plain: true });
    h += `<div style="height:12px"></div>
      <label class="field"><span class="field-label">Zone name</span>
        <input id="plName" value="${esc(z.name)}" maxlength="24" autocomplete="off">
        <button class="field-clear" data-action="pl-clear" aria-label="Clear">${icon('close-circle', 'icon icon-sm')}</button></label>
      ${k === 'zone' || k === 'door' || k === 'nofall' ? `<div class="pad name-chips">${(k === 'door' ? ['Door', 'Hall', 'Balcony', 'Kitchen door'] : k === 'nofall' ? ['Sofa', 'Bed', 'Armchair'] : T.NAMES).map((n) => `<button class="name-chip" data-action="pl-name" data-n="${n}">${n}</button>`).join('')}</div>` : ''}
      <div style="height:32px"></div>${mapHTML()}
      <div class="list-footer">${unseen(z) ? `Part of ${esc(z.name)} is outside what the sensor sees — people there won’t be noticed. ` : ''}Drag over the squares to add them to ${esc(z.name)} or take them away.</div>`;
    if (full) h += `<div class="list" style="margin-top:32px"><button class="cell" data-action="pz-kinds"><span class="cell-main cell-title">What is it</span><span class="cell-value">${esc(KIND_NAME(k))}</span>${icon('chevron-right', 'chev')}</button></div>`;
    if (k === 'zone') h += `<div class="list-header" style="margin-top:32px">Colour</div><div class="list"><div class="swatches pr-swatches">${RM.ZONE_COLORS.map((c) => `<button class="swatch" style="background:${RM.rgba(c, 1)}" aria-pressed="${(z.color || 'blue') === c}" aria-label="${c}" data-action="pz-color" data-c="${c}"></button>`).join('')}</div></div>`;
    if (!isNew) h += '<div class="pad" style="margin-top:32px"><button class="btn btn-danger btn-block" data-action="pz-del">Remove zone</button></div>';
    return h + '<div style="height:32px"></div>';
  }

  /* ---------- Set up the room (the FP2 installation guide, in five short steps) ---------- */
  const STEP = {
    1: { title: 'What should it watch for?', sub: 'Each one needs the sensor in a different place' },
    2: { title: 'Where is it mounted?', sub: 'Stand facing the wall with the sensor' },
    3: { title: 'Check left and right', sub: 'Stand in front of the sensor and walk to your right. Did the dot go the same way?' },
    4: { title: 'How big is the room?', sub: 'The map becomes your room. Reflections from outside it won’t look like people' },
    5: { title: 'Learn the empty room', sub: 'Leave the room for half a minute. The sensor learns what moves by itself — a fan, a curtain' },
  };
  let walk = 0, learnT = 0;
  function guidePage() {
    const mode = d.settings.detectMode || 'zones';
    const S0 = step === 2 && mode === 'fall' ? { title: 'Put it on the ceiling', sub: 'In the middle of the room, above where people walk — it looks straight down' }
      : step === 2 && mode === 'sleep' ? { title: 'Put it by the bed', sub: 'Beside the bed, facing it — it watches one person sleeping' } : STEP[step];
    let h = UI.toolbar({ title: 'Set up the room', back: one ? setupUrl : step > 1 ? `${listUrl}&guide=1&step=${step - 1}` : back, plain: true });
    h += `<div class="pr-step">${one ? '' : `<span>Step ${step} of ${STEPS_N}</span>`}<h2>${esc(S0.title)}</h2><p>${esc(S0.sub)}</p></div>`;
    if (step === 1) h += `<div class="pad">${T.modeHTML(mode)}</div>`;
    if (step === 2) h += `<div class="pad">${T.mountHTML(d.settings.mount, T.mountsFor(d))}</div>`;
    if (step === 3) h += mapHTML();
    if (step === 4 && d.settings.roomSize) {
      const R = d.settings.roomSize, row = (n, label, v, lo, hi) => `<div class="cell"><span class="cell-main cell-title">${label}</span>${Kit.stepper('pz-rs', n, `${v} m`, v <= lo, v >= hi)}</div>`;
      h += `<div class="list">${row('w', 'Width', R.w, 2, 8)}${row('d', 'Depth', R.d, 2, 10)}</div><div style="height:24px"></div>${mapHTML()}`;   // the sizes first, the map shows the result
    }
    if (step === 5) h += learnView();
    return h + '<div style="height:32px"></div>';
  }
  // Set up the room, once it is done: each step with what it is set to; tap one to change only that step
  const FLIP = { auto: 'Automatic', off: 'As it is', on: 'Swapped' };
  function setupPage() {
    const mode = d.settings.detectMode || 'zones', R = d.settings.roomSize;
    const rows = [
      [1, 'What it watches for', T.MODES.find((m) => m[0] === mode)[1]],
      [2, 'Where it is mounted', Kit.summary(T.F, d, 'mount')],
      [3, 'Left and right', FLIP[d.settings.flip] || 'Automatic'],
      [4, 'Room size', R ? `${R.w} × ${R.d} m` : ''],
      [5, 'The empty room', d.st.learned ? 'Learnt' : 'Not yet'],
    ];
    let h = UI.toolbar({ title: 'Set up the room', back, plain: true });
    h += `<div style="height:12px"></div><div class="list">${rows.map(([n, t, v]) => `<a class="cell" href="${listUrl}&guide=1&step=${n}&one=1&m0=${mode}"><span class="cell-main cell-title">${esc(t)}</span><span class="cell-value">${esc(v)}</span>${icon('chevron-right', 'chev')}</a>`).join('')}</div>
      <div class="list-footer">Moved the sensor to another place? Set up everything again.</div>`;
    return h + '<div style="height:32px"></div>';
  }
  // Learn the empty room: a radar that sweeps while it learns, the seconds left in the middle, then a tick
  const LEARN_S = 30;
  function learnView() {
    const left = d.st.learnUntil ? Math.max(0, Math.ceil((d.st.learnUntil - Date.now()) / 1000)) : null, done = UI.param('learned') === '1';
    const msg = done ? (d.st.learnFound ? 'Found something moving by the window — it is ignored now' : 'Ready — nothing moves by itself here')
      : left == null ? 'Leave the room and close the door. Nobody should be inside for half a minute.' : 'Learning… keep the room empty';
    return `<div class="pad"><div class="pr-radar-wrap" data-key="learn"><canvas id="prRadar" data-keep></canvas>${done ? `<div class="pr-radar-v">${icon('radio-on', 'icon pr-ring-ok')}</div>` : ''}</div></div>
      ${done ? '' : `<div class="pr-radar-count" data-key="count"><b data-num>${left == null ? LEARN_S : left}</b> s</div>`}
      <p class="pr-learn-t">${esc(msg)}</p>`;
  }
  function learnPage() {
    let h = UI.toolbar({ title: 'Learn the empty room', back, plain: true });
    h += `<div class="pr-step"><p style="margin-top:0">The sensor learns what moves by itself — a fan, a curtain, a plant in the wind — so it never takes them for a person.</p></div>`;
    return h + learnView() + '<div style="height:32px"></div>';
  }

  /* ---------- render ---------- */
  function render() {
    const z = zone();
    if (zn != null && !z) { UI.go(listUrl); return; }
    UI.patch(UI.screen, learnOnly ? learnPage() : setupList ? setupPage() : guide ? guidePage() : z ? zonePage(z) : listPage());
    let f = UI.phone.querySelector('.footer-cta');
    let cta = '';
    const learning = !!d.st.learnUntil, learned = UI.param('learned') === '1';
    if (setupList) cta = '<button class="btn btn-primary btn-block" data-action="pz-again">Set up everything again</button>';
    else if (learnOnly) cta = learned ? '<button class="btn btn-primary btn-block" data-action="pz-back">Done</button>' : `<button class="btn btn-primary btn-block" data-action="pz-learn" ${learning ? 'disabled' : ''}>${learning ? 'Learning…' : 'Start learning'}</button>`;
    else if (guide && one) {
      // one step from the summary: Done goes back to it — but a new mode needs the sensor moved, so then the rest of the steps follow
      const modeChanged = step === 1 && (d.settings.detectMode || 'zones') !== UI.param('m0');
      cta = step === 3 ? `<div class="pr-two"><button class="btn btn-glass btn-block" data-action="pz-dir" data-v="on">The other way</button><button class="btn btn-primary btn-block" data-action="pz-dir" data-v="off">Same way</button></div>`
        : step === 5 && !learned ? `<button class="btn btn-primary btn-block" data-action="pz-learn" ${learning ? 'disabled' : ''}>${learning ? 'Learning…' : 'Start learning'}</button>`
          : modeChanged ? '<button class="btn btn-primary btn-block" data-action="pz-next">Next</button>' : '<button class="btn btn-primary btn-block" data-action="pz-done1">Done</button>';
    } else if (guide) {
      cta = step === 3 ? `<div class="pr-two"><button class="btn btn-glass btn-block" data-action="pz-dir" data-v="on">The other way</button><button class="btn btn-primary btn-block" data-action="pz-dir" data-v="off">Same way</button></div>`
        : step === 5 ? (learned ? '<button class="btn btn-primary btn-block" data-action="pz-finish">Done</button>' : `<button class="btn btn-primary btn-block" data-action="pz-learn" ${learning ? 'disabled' : ''}>${learning ? 'Learning…' : 'Start learning'}</button>`)
          : '<button class="btn btn-primary btn-block" data-action="pz-next">Next</button>';
    } else if (z && isNew) cta = `<button class="btn btn-primary btn-block" data-action="pl-addok" ${z.name.trim() && z.cells.length ? '' : 'disabled'}>Add</button>`;
    else if (!z) cta = `<div class="pr-bar">${full ? `<button data-action="pz-tpls">${icon('menu-room')}<span>Rooms</span></button><button data-action="pz-furn"><canvas data-stk="sofa" data-w="34" data-h="22"></canvas><span>Furniture</span></button>` : ''}<button data-action="pz-new" class="pr-bar-main">${icon('plus')}<span>New zone</span></button></div>`;
    if (cta) { UI.screen.classList.add('with-footer'); if (!f) { f = document.createElement('div'); f.className = 'footer-cta'; UI.phone.appendChild(f); } f.classList.toggle('pr-barwrap', !guide && !z && !learnOnly); UI.patch(f, cta); }
    else if (f) { f.remove(); UI.screen.classList.remove('with-footer'); }
    bindCanvas(); drawMinis(); draw(); if (!rr) rr = requestAnimationFrame(radar);
  }
  // the radar: rings, a sweep that turns while it learns, little echoes that light up as it passes and fade
  let rr = 0;
  const ECHO = [[0.32, 0.6], [0.55, 1.9], [0.78, 2.6], [0.45, 3.5], [0.68, 4.4], [0.25, 5.2], [0.86, 5.8], [0.6, 0.2]];
  function radar(nowMs) {
    rr = 0; const cv = document.getElementById('prRadar'); if (!cv) return;
    const W = cv.clientWidth, dpr = window.devicePixelRatio || 1; if (!W) { rr = requestAnimationFrame(radar); return; }
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(W * dpr); cv.style.height = W + 'px'; }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, W);
    const t = nowMs / 1000, cx = W / 2, cy = W / 2, R = W / 2 - 4, run = !!d.st.learnUntil, done = UI.param('learned') === '1', reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const blue = (a) => `rgba(10,132,255,${a})`;
    c.fillStyle = blue(0.05); c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    for (let i = 1; i <= 4; i++) { c.strokeStyle = `rgba(255,255,255,${i === 4 ? 0.14 : 0.07})`; c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, R * i / 4, 0, Math.PI * 2); c.stroke(); }
    c.strokeStyle = 'rgba(255,255,255,.06)'; c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
    if (run && !reduce) {
      const a = (t * Math.PI * 2 / 3) % (Math.PI * 2), span = 1.2;
      for (let k = 0; k < 24; k++) { const a0 = a - span * (k + 1) / 24, a1 = a - span * k / 24; c.fillStyle = blue(0.28 * (1 - k / 24)); c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, a0, a1 + 0.004); c.closePath(); c.fill(); }
      c.strokeStyle = blue(0.95); c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.stroke();
      ECHO.forEach(([r, ang]) => { let da = (a - ang) % (Math.PI * 2); if (da < 0) da += Math.PI * 2; const al = Math.exp(-da / 1.2);
        c.fillStyle = `rgba(255,255,255,${(0.85 * al).toFixed(3)})`; c.beginPath(); c.arc(cx + Math.cos(ang) * R * r, cy + Math.sin(ang) * R * r, 3, 0, Math.PI * 2); c.fill(); });
    } else if (!done) {   // waiting: one slow ring breathes out
      const e = reduce ? 0.5 : (t / 2.4) % 1; c.strokeStyle = blue(0.5 * (1 - e)); c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 10 + e * R, 0, Math.PI * 2); c.stroke();
    }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, 6, 0, Math.PI * 2); c.fill(); c.fillStyle = blue(1); c.beginPath(); c.arc(cx, cy, 2.5, 0, Math.PI * 2); c.fill();
    rr = requestAnimationFrame(radar);
  }

  /* ---------- the map ---------- */
  let rect = null, raf = 0;
  function draw() {
    const cv = document.getElementById('prMap'); if (!cv) return;
    const z = zone(), m = model(), zi = z ? d.zones.indexOf(z) : null, now = performance.now() / 1000;
    let people = [];
    if (guide && step === 3) {   // the direction check: someone walks from the middle to their right (or left, if the map is mirrored)
      const e = ((now - walk) % 4) / 4, dir = d.settings.flip === 'on' ? -1 : 1, [sx] = RM.sensorAt(m);
      people = [{ x: sx + dir * Math.min(1, e * 1.4) * 4, y: 6, a: e > 0.9 ? 1 - (e - 0.9) * 10 : 1, still: 0 }];
    }
    const shown = guide && step === 3 ? Object.assign({}, m, { zones: [], stickers: [] }) : m;   // the direction check: just the room and the walking dot
    info = RM.draw(cv, shown, { t: now, sel: { zone: zi, sticker: sel }, draft: rect, people, edit: !guide || step === 4 });
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
  }
  function drawMinis() {
    document.querySelectorAll('canvas[data-stk]').forEach((cv) => {
      const k = cv.dataset.stk, S = RM.STICKERS[k], W = +(cv.dataset.w || 64), H = +(cv.dataset.h || 46), dpr = window.devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, W / 2 * dpr, H / 2 * dpr);
      const sc = Math.min((W - 8) / S[1], (H - 8) / S[2], 40); RM.sticker(c, k, S[1] * sc, S[2] * sc, false);
    });
  }
  const pt = (e, cv) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function bindCanvas() {
    const cv = document.getElementById('prMap'); if (!cv || cv.dataset.bound) return; cv.dataset.bound = '1';
    if (guide) { cv.style.touchAction = 'auto'; return; }   // the guide's maps only show
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', (e) => {
      if (!info) return; const [x, y] = pt(e, cv), h = RM.hit(model(), info, x, y), z = zone();
      g = { x0: x, y0: y, h, moved: false }; cv.setPointerCapture(e.pointerId);
      const chosen = !z && sel && d.stickers.find((q) => q.id === sel), hd = chosen && RM.handleAt(model(), info, chosen, x, y);
      if (hd) { g.handle = hd; g.st0 = chosen; g.s0 = chosen.s || 1; const H = RM.handles(model(), chosen, info.px, info.r0); g.c = H.c; g.dist0 = Math.hypot(x - H.c[0], y - H.c[1]); return; }
      if (z) { g.paint = z.cells.includes(RM.cellKey(...h.cell)) ? 'erase' : 'add'; g.done = new Set(); }
      else if (h.sticker) { const s = d.stickers.find((q) => q.id === h.sticker); g.st = s; g.sx = s.x; g.sy = s.y; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!g || !info) return; const [x, y] = pt(e, cv);
      if (!g.moved && Math.hypot(x - g.x0, y - g.y0) > 6) g.moved = true;
      if (!g.moved) return;
      if (g.handle === 'size') { g.st0.s = Math.round(Math.max(0.5, Math.min(2, g.s0 * Math.hypot(x - g.c[0], y - g.c[1]) / Math.max(8, g.dist0))) * 20) / 20; return; }
      if (g.handle) return;
      const h = RM.hit(model(), info, x, y), z = zone();
      if (z) paintCell(z, h.cell);
      else if (g.st) { const m = model(); g.st.x = Math.max(0, Math.min(m.cols, g.sx + (x - g.x0) / info.px)); g.st.y = Math.max(0, Math.min(m.rows, g.sy + (y - g.y0) / info.px)); sel = g.st.id; }

    });
    const end = () => {
      if (!g) return; const G = g; g = null; const z = zone();
      if (G.handle === 'del') { d.stickers = d.stickers.filter((q) => q !== G.st0); sel = null; save(); render(); return; }
      if (G.handle === 'rot') { G.st0.rot = ((G.st0.rot || 0) + 1) % 4; save(); render(); return; }
      if (G.handle === 'size') { save(); render(); return; }
      if (z) { if (!G.moved) paintCell(z, G.h.cell, G); save(); render(); return; }
      if (G.st) { if (G.moved) save(); sel = G.st.id; render(); return; }
      if (!G.moved) {   // a tap
        const hz = G.h.zone != null ? d.zones[G.h.zone] : null;
        if (guide) { if (hz && hz.kind === 'edge') { d.zones.splice(d.zones.indexOf(hz), 1); save(); render(); } else UI.toast('Drag across the squares outside your room'); return; }
        if (sel) { sel = null; render(); return; }
        if (hz) UI.go(`${listUrl}&z=${hz.n}`); else UI.toast('To add a zone, tap New zone');
        return;
      }
      const r = rect; rect = null; if (!r) return;
      const owned = new Set(d.zones.flatMap((q) => q.cells)), cells = [];
      for (let a = Math.min(r.c0, r.c1); a <= Math.max(r.c0, r.c1); a++) for (let b = Math.min(r.r0, r.r1); b <= Math.max(r.r0, r.r1); b++) { const k = RM.cellKey(a + 1, b + 1); if (!owned.has(k)) cells.push(k); }
      if (!cells.length) { UI.toast('Those squares are already in a zone'); render(); return; }
      if (guide) { d.zones.push({ n: T.nextN(d), name: 'Beyond the wall', kind: 'edge', color: 'gray', cells }); save(); render(); return; }
      newZone('zone', cells);
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', () => { g = null; rect = null; });
  }
  function paintCell(z, cell, G = g) {
    const k = RM.cellKey(...cell); if (G.done && G.done.has(k)) return; if (G.done) G.done.add(k);
    const other = d.zones.find((q) => q !== z && q.cells.includes(k));
    if (other) { if (!G.warned) { UI.toast(`This square is ${other.name}`); G.warned = true; } return; }   // never take a square away from another zone silently
    if (G.paint === 'add' && !z.cells.includes(k)) z.cells.push(k);
    if (G.paint === 'erase' && z.cells.length > 1) z.cells = z.cells.filter((c) => c !== k);
  }
  // a new zone: the squares you drew, or (from the New zone button) 2 × 2 m on free floor the sensor can see
  function freeBlock() {
    const m = model(), owned = new Set(d.zones.flatMap((q) => q.cells)), [sx, sy] = RM.sensorAt(m), aim = m.mount === 'ceiling' ? sy : sy + 7;
    const find = (seen) => {
      const spots = [];
      for (let b = 1; b <= m.rows - 3; b++) for (let a = 1; a <= m.cols - 3; a++) {
        let ok = true; const cells = [];
        for (let i = 0; i < 4 && ok; i++) for (let j = 0; j < 4 && ok; j++) { const k = RM.cellKey(a + i, b + j); if (owned.has(k) || (seen && !RM.sees(m, a + i - 0.5, b + j - 0.5))) ok = false; cells.push(k); }
        if (ok) spots.push({ cells, dist: Math.hypot(a + 1.5 - sx, b + 1.5 - aim) });
      }
      spots.sort((p, q) => p.dist - q.dist);
      return spots.length ? spots[0].cells : null;
    };
    return find(true) || find(false);   // where the sensor sees first; a ceiling sensor sees only 2 m around it, so then anywhere free
  }
  function newZone(kind, cells) {
    if (d.zones.filter((q) => q.cells.length).length >= MAX) { UI.toast(`This sensor keeps up to ${MAX} zones`); render(); return; }
    cells = cells || freeBlock();
    if (!cells) { UI.toast('No free space left — draw the zone across the squares'); return; }
    const used = d.zones.map((q) => q.name.toLowerCase()), n = T.nextN(d);
    const name = kind === 'zone' ? T.NAMES.find((x) => !used.includes(x.toLowerCase())) || 'Zone' : kind === 'door' ? 'Door' : KIND_NAME(kind);
    d.zones.push({ n, name, kind, color: kind === 'zone' ? RM.ZONE_COLORS[d.zones.filter((q) => kindOf(q) === 'zone').length % RM.ZONE_COLORS.length] : 'gray', cells, draft: true });
    save(); UI.go(`${listUrl}&z=${n}&new=1`);
  }

  /* ---------- sheets: ready-made rooms, furniture, a new zone ---------- */
  function templates() {
    const ids = Object.keys(RM.TEMPLATES);
    UI.sheet({
      title: 'Ready-made rooms', sub: 'Start from a room like yours, then move things to where they really are',
      render: () => `<div class="pr-tpls">${ids.map((k) => `<button class="pr-tpl" data-action="pz-tpl" data-t="${k}"><canvas data-tpl="${k}"></canvas><span>${esc(RM.TEMPLATES[k].name)}</span></button>`).join('')}</div>`,
    });
    setTimeout(() => document.querySelectorAll('canvas[data-tpl]').forEach((cv) => { const m = model(), t = RM.template(cv.dataset.tpl, m); RM.draw(cv, Object.assign({}, m, t), { r1: 17, noNames: true, noScale: true, labels: false }); }), 30);
  }
  function furniture() {
    UI.sheet({
      title: 'Furniture', sub: 'Put what is in your room on the map — then you see at once where everyone is',
      render: () => `<div class="pr-stks">${Object.keys(RM.STICKERS).map((k) => `<button class="pr-stk" data-action="pz-add" data-k="${k}" aria-label="Add ${esc(RM.STICKERS[k][0])}"><canvas data-stk="${k}"></canvas><span>${esc(RM.STICKERS[k][0])}</span></button>`).join('')}</div>
        ${(d.stickers || []).length >= RM.MAX_STICKERS ? `<div class="list-footer">Up to ${RM.MAX_STICKERS} pieces of furniture.</div>` : ''}`,
    });
    setTimeout(drawMinis, 30);
  }
  function newZoneSheet() {
    if (!full) { newZone('zone'); return; }
    UI.sheet({ title: 'New zone', sub: 'What is this part of the room?', render: () => `<div class="list">${Kit.radio('pz-newkind', '', kinds())}</div>` });
  }

  /* ---------- actions ---------- */
  const setName = (v) => { const z = zone(); if (!z) return; const n = v.trim(); if (n) { z.name = n; save(); render(); } };
  const inp = () => document.getElementById('plName');
  UI.screen.addEventListener('input', (e) => { if (e.target.id === 'plName') setName(e.target.value); });
  UI.screen.addEventListener('focusout', (e) => { if (e.target.id === 'plName' && !e.target.value.trim()) e.target.value = zone().name; });
  UI.on({
    'pl-name': ({ n }) => { const i = inp(); if (i) i.value = n; setName(n); },
    'pl-clear': () => { const i = inp(); if (i) { i.value = ''; i.focus(); } },
    'pl-addok': () => { const z = zone(); if (!z || !z.cells.length) return; delete z.draft; save(); UI.go(listUrl); },
    'pz-new': newZoneSheet,
    'pz-newkind': ({ v }) => { UI.closeSheet(); newZone(v); },
    'pz-kinds': () => UI.sheet({ title: 'What is it', render: () => `<div class="list">${Kit.radio('pz-kind', kindOf(zone()), kinds())}</div>` }),
    'pz-kind': ({ v }) => { UI.closeSheet(); const z = zone(); const was = kindOf(z); z.kind = v; if (z.name === KIND_NAME(was) || (v !== 'zone' && T.NAMES.includes(z.name) && v !== 'nofall')) z.name = v === 'door' ? 'Door' : v === 'zone' ? 'Zone' : KIND_NAME(v); save(); render(); },
    'pz-color': ({ c }) => { zone().color = c; save(); render(); },
    'pz-del': () => {
      const z = zone(); if (!z) return;
      UI.confirm({ title: `Remove ${z.name}?`, text: kindOf(z) === 'zone' ? 'The sensor will stop telling when someone is there. Scenarios that use it will stop.' : 'The sensor will treat these squares like the rest of the room.', ok: 'Remove',
        onOk: () => { d.zones.splice(d.zones.indexOf(z), 1); delete d.st.zs[z.n]; save(); UI.go(listUrl); } });
    },
    'pz-furn': furniture,
    'pz-add': ({ k }) => {
      if ((d.stickers || []).length >= RM.MAX_STICKERS) { UI.toast(`Up to ${RM.MAX_STICKERS} pieces of furniture`); return; }
      const m = model(), id = 's' + Date.now().toString(36), n = d.stickers.length, [sx] = RM.sensorAt(m);
      d.stickers.push({ id, kind: k, x: sx + (n % 3 - 1) * 2, y: 8 + (n % 3), rot: 0, s: 1 }); sel = id; save(); UI.closeSheet(); render();
      UI.toast(`Drag the ${RM.STICKERS[k][0].toLowerCase()} to where it really is`);
    },
    'pz-rot': () => { const s = d.stickers.find((q) => q.id === sel); if (s) { s.rot = ((s.rot || 0) + 1) % 4; save(); render(); } },
    'pz-size': ({ v }) => { const s = d.stickers.find((q) => q.id === sel); if (s) { s.s = Math.round(Math.max(0.6, Math.min(1.6, (s.s || 1) + 0.2 * +v)) * 10) / 10; save(); render(); } },
    'pz-sdel': () => { d.stickers = d.stickers.filter((q) => q.id !== sel); sel = null; save(); render(); },
    'pz-tpls': templates,
    'pz-tpl': ({ t }) => {
      const go = () => { const tp = RM.template(t, model()); d.zones = tp.zones; d.stickers = tp.stickers; d.zones.forEach((z) => { z.n = T.nextN(d); }); d.st.zs = {}; save(); UI.closeSheet(); render(); UI.toast(`${RM.TEMPLATES[t].name} is ready — move things to where they really are`); };
      if (!d.zones.length && !(d.stickers || []).length) { go(); return; }
      UI.confirm({ title: `Use ${RM.TEMPLATES[t].name}?`, text: 'It replaces your zones and furniture. Scenarios that use a zone need to be checked.', ok: 'Replace', onOk: go });
    },
    // the guide
    'pr-mode': ({ v }) => { d.settings.detectMode = v; const m = d.settings.mount; if (v === 'fall') T.pickMount(m, 'ceiling'); else if (v === 'sleep') T.pickMount(m, 'bed'); else if (m.at === 'ceiling' || m.at === 'bed') T.pickMount(m, 'wall'); save(); render(); },
    'pr-mount': ({ v }) => { T.pickMount(d.settings.mount, v); save(); render(); },
    'pr-mh': ({ d: dir }) => { T.stepHeight(d.settings.mount, +dir); save(); render(); },
    'pz-dir': ({ v }) => { d.settings.flip = v; save(); UI.go(one ? setupUrl : `${listUrl}&guide=1&step=4`); },
    'pz-rs': ({ n, d: dir }) => { const R = d.settings.roomSize, lim = n === 'w' ? 8 : 10; R[n] = Math.max(2, Math.min(lim, R[n] + 0.5 * +dir)); fit(); save(); render(); },
    'pz-autoedge': () => {
      const m = model(), W = m.cols * m.cell, ox = Math.max(0, (W - 6) / 2), owned = new Set(d.zones.filter((z) => z.kind !== 'edge').flatMap((z) => z.cells)), cells = [];
      for (let a = 1; a <= m.cols; a++) for (let b = 1; b <= m.rows; b++) { const x = (a - 0.5) * m.cell, y = (b - 0.5) * m.cell; if ((x < ox || x > W - ox || y > 8) && !owned.has(RM.cellKey(a, b))) cells.push(RM.cellKey(a, b)); }
      d.zones = d.zones.filter((z) => z.kind !== 'edge');
      if (cells.length) d.zones.push({ n: T.nextN(d), name: 'Beyond the wall', kind: 'edge', color: 'gray', cells });
      save(); render(); UI.toast('Walls set — drag to change them');
    },
    'pz-learn': () => {
      if (d.st.learnUntil) return;
      d.st.learnUntil = Date.now() + LEARN_S * 1000; save(); render();
      clearInterval(learnT); learnT = setInterval(() => {
        if (Date.now() < d.st.learnUntil) { render(); return; }
        clearInterval(learnT); d.st.learnUntil = 0; d.st.learned = Date.now(); const before = d.zones.length; T.learnFan(d); d.st.learnFound = d.zones.length > before; save();
        history.replaceState(null, '', `${location.search}&learned=1`); render();
      }, 1000);
    },
    'pz-back': () => UI.go(back),
    'pz-next': () => { if (step < STEPS_N) UI.go(`${listUrl}&guide=1&step=${step + 1}`); },
    'pz-finish': () => { d.setupDone = true; save(); UI.go(listUrl); },
    'pz-done1': () => UI.go(setupUrl),
    'pz-again': () => UI.go(`${listUrl}&guide=1&step=1`),
  });
  walk = performance.now() / 1000;
  render();
})();
