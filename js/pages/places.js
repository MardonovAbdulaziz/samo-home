/* Zones and furniture (presence sensor) — its own pages, like Device Settings (Aqara FP2 study, 2026-12-07)
   places.html?id=…                the map: draw a zone by dragging across it, tap a zone to change it;
                                   Furniture tab: add a piece, drag it, turn / resize / remove it; Ready-made rooms
   places.html?id=…&z=4            one zone: name (field + chips), its squares (drag over them), what it is, colour, Remove
   places.html?id=…&z=4&new=1      a zone just drawn: same page, blue Add at the bottom
   places.html?id=…&guide=1&step=1 Set up the room: 1 how it is mounted · 2 beyond the walls · 3 what moves by itself
   Everything is saved at once (like every settings page); only a ready-made room asks first, because it replaces. */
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
  const guide = UI.param('guide') === '1', step = +(UI.param('step') || 1);
  const full = has(d, 'areas');                       // FP2: doors, walls, things that move, furniture, ready-made rooms
  const MAX = full ? RM.MAX_ZONES : 10;
  const KINDS = [['zone', 'A place for people', 'Tells who is there — use it in scenarios'], ['door', 'Door or passage', 'Where people come in and leave'], ['noise', 'Moves by itself', 'A fan, a curtain, a plant in the wind — ignored'], ['edge', 'Beyond the wall', 'Outside the room — reflections are ignored']];
  const STEPS = [
    { title: 'How is it mounted?', sub: 'So the map turns the right way' },
    { title: 'Where are the walls?', sub: 'Drag over the squares outside your room. Reflections from there won’t look like people.', kind: 'edge' },
    { title: 'What moves by itself?', sub: 'Drag over a fan, a curtain or a plant. The sensor will ignore them.', kind: 'noise' },
  ];
  let tab = UI.param('tab') === 'furniture' ? 'furniture' : 'zones', sel = null, info = null, g = null;
  const model = () => Object.assign(T.room(d), { zones: d.zones, stickers: d.stickers || (d.stickers = []) });
  const zone = () => (zn != null ? d.zones.find((z) => z.n === zn) : null);
  const kindOf = (z) => z.kind || 'zone';
  const save = () => { Store.save(); };
  // “Door or passage · 2 m²” — what it is (when not a place for people) and how big, so two zones are told apart
  const sizeText = (z) => [kindOf(z) === 'zone' || kindOf(z) === 'edge' ? '' : KINDS.find((k) => k[0] === kindOf(z))[1], `${+(z.cells.length * 0.25).toFixed(2)} m²`].filter(Boolean).join(' · ');

  /* ---------- pages ---------- */
  const mapHTML = (cls = '') => `<div class="pad pr-edit ${cls}"><canvas id="prMap" data-keep></canvas></div>`;
  function listPage() {
    d.zones = d.zones.filter((z) => !z.draft);
    let h = UI.toolbar({ title: 'Zones and furniture', back, plain: true });
    h += '<div style="height:12px"></div>';
    if (full) h += `<div class="pad"><div class="segmented" role="tablist">${[['zones', 'Zones'], ['furniture', 'Furniture']].map(([k, l]) => `<button role="tab" class="${tab === k ? 'on' : ''}" aria-selected="${tab === k}" data-action="pz-tab" data-t="${k}">${l}</button>`).join('')}</div></div><div style="height:20px"></div>`;
    h += mapHTML(tab);
    if (tab === 'zones') {
      const Z = d.zones.filter((z) => z.cells.length);
      h += `<div class="list-footer">Drag across the map to draw a zone — where the sofa, the bed or the desk is.</div>
        <div class="list" style="margin-top:24px">${Z.map((z) => `<a class="cell has-icon" href="${listUrl}&z=${z.n}"><span class="cell-icon"><i class="pr-zdot lg" style="background:${kindOf(z) === 'zone' ? RM.rgba(z.color || 'blue', 1) : kindOf(z) === 'door' ? RM.rgba('green', 1) : 'transparent'}" data-k="${kindOf(z)}"></i></span><span class="cell-main"><span class="cell-title" style="display:block">${esc(z.name)}</span><span class="cell-sub" style="display:block">${esc(sizeText(z))}</span></span>${icon('chevron-right', 'chev')}</a>`).join('')}
        ${full ? `<button class="cell" data-action="pz-tpls"><span class="cell-main"><span class="cell-title" style="display:block">Ready-made rooms</span><span class="cell-sub" style="display:block">Living room, bedroom, office, kitchen, hall</span></span>${icon('chevron-right', 'chev')}</button>` : ''}</div>
        ${Z.length >= MAX ? `<div class="list-footer">This sensor keeps up to ${MAX} zones.</div>` : ''}`;
    } else {
      const s = (d.stickers || []).find((x) => x.id === sel);
      h += s ? `<div class="pad pr-tools" data-key="tools"><span class="pr-tools-name">${esc(RM.STICKERS[s.kind][0])}</span>
          <button data-action="pz-rot">Turn</button><button data-action="pz-size" data-v="-1" ${(s.s || 1) <= 0.6 ? 'disabled' : ''}>Smaller</button><button data-action="pz-size" data-v="1" ${(s.s || 1) >= 1.6 ? 'disabled' : ''}>Bigger</button><button class="danger" data-action="pz-sdel">Remove</button></div>`
        : `<div class="list-footer" data-key="tools">Tap a piece below to put it on the map, then drag it into place.</div>`;
      h += `<div class="pad pr-stks" style="margin-top:24px">${Object.keys(RM.STICKERS).map((k) => `<button class="pr-stk" data-action="pz-add" data-k="${k}" aria-label="Add ${esc(RM.STICKERS[k][0])}"><canvas data-stk="${k}"></canvas><span>${esc(RM.STICKERS[k][0])}</span></button>`).join('')}</div>
        ${(d.stickers || []).length >= RM.MAX_STICKERS ? `<div class="list-footer">Up to ${RM.MAX_STICKERS} pieces of furniture.</div>` : ''}`;
    }
    return h + '<div style="height:32px"></div>';
  }
  function zonePage(z) {
    const k = kindOf(z);
    let h = UI.toolbar({ title: isNew ? 'New zone' : z.name, back: listUrl, plain: true });
    h += `<div style="height:12px"></div>
      <label class="field"><span class="field-label">Zone name</span>
        <input id="plName" value="${esc(z.name)}" maxlength="24" autocomplete="off">
        <button class="field-clear" data-action="pl-clear" aria-label="Clear">${icon('close-circle', 'icon icon-sm')}</button></label>
      ${k === 'zone' || k === 'door' ? `<div class="pad name-chips">${(k === 'door' ? ['Door', 'Hall', 'Balcony', 'Kitchen door'] : T.NAMES).map((n) => `<button class="name-chip" data-action="pl-name" data-n="${n}">${n}</button>`).join('')}</div>` : ''}
      <div style="height:32px"></div>${mapHTML()}
      <div class="list-footer">Drag over the squares to add them to ${esc(z.name)} or take them away.</div>`;
    if (full) h += `<div class="list" style="margin-top:32px"><button class="cell" data-action="pz-kinds"><span class="cell-main cell-title">What is it</span><span class="cell-value">${esc(KINDS.find((x) => x[0] === k)[1])}</span>${icon('chevron-right', 'chev')}</button></div>`;
    if (k === 'zone') h += `<div class="list-header" style="margin-top:32px">Colour</div><div class="list"><div class="swatches group-pad sw-card">${RM.ZONE_COLORS.map((c) => `<button class="swatch" style="background:${RM.rgba(c, 1)}" aria-pressed="${(z.color || 'blue') === c}" aria-label="${c}" data-action="pz-color" data-c="${c}"></button>`).join('')}</div></div>`;
    if (!isNew) h += '<div class="pad" style="margin-top:32px"><button class="btn btn-danger btn-block" data-action="pz-del">Remove zone</button></div>';
    return h + '<div style="height:32px"></div>';
  }
  function guidePage() {
    const S0 = STEPS[step - 1];
    let h = UI.toolbar({ title: 'Set up the room', back: step > 1 ? `${listUrl}&guide=1&step=${step - 1}` : back, plain: true });
    h += `<div class="pr-step"><span>Step ${step} of 3</span><h2>${esc(S0.title)}</h2><p>${esc(S0.sub)}</p></div>`;
    if (step === 1) h += T.mountHTML(d.settings.mount).replace('<div class="pr-mounts">', '<div class="pad pr-mounts">').replace('<div class="list-header"', '<div class="list-header pr-gap"').replace('<div class="segmented"', '<div class="pad"><div class="segmented"') + '</div>';
    else {
      h += mapHTML();
      const mine = d.zones.filter((z) => z.kind === S0.kind);
      if (step === 3) h += `<div class="list" style="margin-top:24px"><button class="cell" data-action="pz-learn" ${d.st.learnUntil ? 'aria-disabled="true"' : ''}><span class="cell-main"><span class="cell-title" style="display:block">${d.st.learnUntil ? 'Learning…' : 'Find them for me'}</span><span class="cell-sub" style="display:block">Leave the room for a minute — the sensor marks what still moves</span></span></button></div>`;
      if (mine.length) h += `<div class="list-footer">${mine.length} marked · tap one on the map to remove it.</div>`;
    }
    return h + '<div style="height:32px"></div>';
  }

  /* ---------- render ---------- */
  function render() {
    const z = zone();
    if (zn != null && !z) { UI.go(listUrl); return; }
    UI.patch(UI.screen, guide ? guidePage() : z ? zonePage(z) : listPage());
    let f = UI.phone.querySelector('.footer-cta');
    const cta = guide ? `<button class="btn btn-primary btn-block" data-action="pz-next">${step < 3 ? 'Next' : 'Done'}</button>`
      : z && isNew ? `<button class="btn btn-primary btn-block" data-action="pl-addok" ${z.name.trim() && z.cells.length ? '' : 'disabled'}>Add</button>` : '';
    if (cta) { UI.screen.classList.add('with-footer'); if (!f) { f = document.createElement('div'); f.className = 'footer-cta'; UI.phone.appendChild(f); } UI.patch(f, cta); }
    else if (f) { f.remove(); UI.screen.classList.remove('with-footer'); }
    bindCanvas(); drawMinis(); draw();
  }

  /* ---------- the map ---------- */
  let rect = null, raf = 0;
  function draw() {
    const cv = document.getElementById('prMap'); if (!cv) return;
    const z = zone(), m = model(), zi = z ? d.zones.indexOf(z) : null;
    info = RM.draw(cv, m, { t: performance.now() / 1000, sel: { zone: zi, sticker: sel }, draft: rect, noSensor: false,
      people: [], dim: z ? zi : null });
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
  }
  function drawMinis() {
    document.querySelectorAll('canvas[data-stk]').forEach((cv) => {
      const k = cv.dataset.stk, S = RM.STICKERS[k], W = 56, H = 40, dpr = window.devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, W / 2 * dpr, H / 2 * dpr);
      const sc = Math.min((W - 10) / S[1], (H - 10) / S[2], 30); RM.sticker(c, k, S[1] * sc, S[2] * sc, false);
    });
  }
  const pt = (e, cv) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function bindCanvas() {
    const cv = document.getElementById('prMap'); if (!cv || cv.dataset.bound) return; cv.dataset.bound = '1';
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', (e) => {
      if (!info) return; const [x, y] = pt(e, cv), h = RM.hit(model(), info, x, y), z = zone();
      g = { x0: x, y0: y, h, moved: false }; cv.setPointerCapture(e.pointerId);
      if (z) { g.paint = z.cells.includes(RM.cellKey(...h.cell)) ? 'erase' : 'add'; g.done = new Set(); }
      else if (!guide && tab === 'furniture' && h.sticker) { const s = d.stickers.find((q) => q.id === h.sticker); g.st = s; g.sx = s.x; g.sy = s.y; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!g || !info) return; const [x, y] = pt(e, cv);
      if (!g.moved && Math.hypot(x - g.x0, y - g.y0) > 6) g.moved = true;
      if (!g.moved) return;
      const h = RM.hit(model(), info, x, y), z = zone();
      if (z) paintCell(z, h.cell);
      else if (g.st) { const m = model(); g.st.x = Math.max(0, Math.min(m.cols, g.sx + (x - g.x0) / info.px)); g.st.y = Math.max(0, Math.min(m.rows, g.sy + (y - g.y0) / info.px)); sel = g.st.id; }
      else if (guide || tab === 'zones') rect = { c0: g.h.cell[0] - 1, r0: g.h.cell[1] - 1, c1: h.cell[0] - 1, r1: h.cell[1] - 1 };
    });
    const end = () => {
      if (!g) return; const G = g; g = null; const z = zone();
      if (z) { if (!G.moved) paintCell(z, G.h.cell, G); save(); render(); return; }
      if (G.st) { if (G.moved) { save(); } sel = G.st.id; render(); return; }
      if (!guide && tab === 'furniture') { if (!G.moved) { sel = G.h.sticker; render(); } return; }
      if (!G.moved) {   // a tap
        const hz = G.h.zone != null ? d.zones[G.h.zone] : null;
        if (guide) { if (hz && hz.kind === STEPS[step - 1].kind) { d.zones.splice(d.zones.indexOf(hz), 1); save(); render(); } else UI.toast('Drag across the squares to mark them'); return; }
        if (hz) UI.go(`${listUrl}&z=${hz.n}`); else UI.toast('Drag across the map to draw a zone');
        return;
      }
      const r = rect; rect = null; if (!r) return;
      const owned = new Set(d.zones.flatMap((q) => q.cells)), cells = [];
      for (let a = Math.min(r.c0, r.c1); a <= Math.max(r.c0, r.c1); a++) for (let b = Math.min(r.r0, r.r1); b <= Math.max(r.r0, r.r1); b++) { const k = RM.cellKey(a + 1, b + 1); if (!owned.has(k)) cells.push(k); }
      if (!cells.length) { UI.toast('Those squares are already in a zone'); render(); return; }
      if (d.zones.filter((q) => q.cells.length).length >= MAX) { UI.toast(`This sensor keeps up to ${MAX} zones`); render(); return; }
      if (guide) { const kind = STEPS[step - 1].kind; d.zones.push({ n: T.nextN(d), name: kind === 'edge' ? 'Beyond the wall' : 'Moves by itself', kind, color: 'gray', cells }); save(); render(); return; }
      const used = d.zones.map((q) => q.name.toLowerCase()), n = T.nextN(d);
      d.zones.push({ n, name: T.NAMES.find((x) => !used.includes(x.toLowerCase())) || 'Zone', kind: 'zone', color: RM.ZONE_COLORS[d.zones.filter((q) => kindOf(q) === 'zone').length % RM.ZONE_COLORS.length], cells, draft: true });
      save(); UI.go(`${listUrl}&z=${n}&new=1`);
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

  /* ---------- ready-made rooms ---------- */
  function templates() {
    const ids = Object.keys(RM.TEMPLATES);
    UI.sheet({
      title: 'Ready-made rooms', sub: 'Start from a room like yours, then move things to where they really are',
      render: () => `<div class="pr-tpls">${ids.map((k) => `<button class="pr-tpl" data-action="pz-tpl" data-t="${k}"><canvas data-tpl="${k}"></canvas><span>${esc(RM.TEMPLATES[k].name)}</span></button>`).join('')}</div>`,
    });
    setTimeout(() => document.querySelectorAll('canvas[data-tpl]').forEach((cv) => { const m = model(), t = RM.template(cv.dataset.tpl, m); RM.draw(cv, Object.assign({}, m, t), { r1: 16, noNames: true, noSensor: false }); }), 30);
  }

  /* ---------- actions ---------- */
  const setName = (v) => { const z = zone(); if (!z) return; const n = v.trim(); if (n) { z.name = n; save(); render(); } };
  const inp = () => document.getElementById('plName');
  UI.screen.addEventListener('input', (e) => { if (e.target.id === 'plName') setName(e.target.value); });
  UI.screen.addEventListener('focusout', (e) => { if (e.target.id === 'plName' && !e.target.value.trim()) e.target.value = zone().name; });
  UI.on({
    'pz-tab': ({ t }) => { tab = t; sel = null; history.replaceState(null, '', `${listUrl}${t === 'furniture' ? '&tab=furniture' : ''}`); render(); },
    'pl-name': ({ n }) => { const i = inp(); if (i) i.value = n; setName(n); },
    'pl-clear': () => { const i = inp(); if (i) { i.value = ''; i.focus(); } },
    'pl-addok': () => { const z = zone(); if (!z || !z.cells.length) return; delete z.draft; save(); UI.go(listUrl); },
    'pz-kinds': () => UI.sheet({ title: 'What is it', render: () => `<div class="list">${Kit.radio('pz-kind', kindOf(zone()), KINDS)}</div>` }),
    'pz-kind': ({ v }) => { UI.closeSheet(); const z = zone(); z.kind = v; if (v !== 'zone' && T.NAMES.includes(z.name)) z.name = v === 'door' ? 'Door' : RoomMap.KINDS[v].name; save(); render(); },
    'pz-color': ({ c }) => { zone().color = c; save(); render(); },
    'pz-del': () => {
      const z = zone(); if (!z) return;
      UI.confirm({ title: `Remove ${z.name}?`, text: kindOf(z) === 'zone' ? 'The sensor will stop telling when someone is there. Scenarios that use it will stop.' : 'The sensor will watch these squares again.', ok: 'Remove',
        onOk: () => { d.zones.splice(d.zones.indexOf(z), 1); delete d.st.zs[z.n]; save(); UI.go(listUrl); } });
    },
    'pz-add': ({ k }) => {
      if ((d.stickers || []).length >= RM.MAX_STICKERS) { UI.toast(`Up to ${RM.MAX_STICKERS} pieces of furniture`); return; }
      const m = model(), id = 's' + Date.now().toString(36), n = d.stickers.length;
      d.stickers.push({ id, kind: k, x: m.cols / 2 + (n % 3 - 1) * 1.5, y: Math.min(m.rows - 2, 6 + (n % 4)), rot: 0, s: 1 }); sel = id; save(); render();
      document.getElementById('prMap')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
    'pz-learn': () => {
      if (d.st.learnUntil) return;
      d.st.learnUntil = Date.now() + 6000; save(); render();
      setTimeout(() => { d.st.learnUntil = 0; d.st.learned = Date.now(); const before = d.zones.length; T.learnFan(d); save(); render();
        UI.toast(d.zones.length > before ? 'Found a fan near the window — marked' : 'Nothing moves by itself here'); }, 6000);
    },
    'pz-next': () => {
      if (step < 3) { UI.go(`${listUrl}&guide=1&step=${step + 1}`); return; }
      d.setupDone = true; save(); UI.go(listUrl);
    },
    'pr-mount': ({ v }) => { const m = d.settings.mount; m.at = v; m.h = v === 'ceiling' ? 2.8 : 1.8; save(); render(); },
    'pr-mh': ({ v }) => { d.settings.mount.h = +v; save(); render(); },
  });
  render();
})();
