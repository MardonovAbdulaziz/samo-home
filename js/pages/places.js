/* Zones and furniture (presence sensor) — its own pages, like Device Settings (Aqara FP2 study, 2026-12-07/09)
   places.html?id=…                the map + the zones; a bar at the bottom that is always there:
                                   Furniture · New zone (user 2026-12-09: “Add zone was hidden”; ready-made rooms gone 2026-12-10)
                                   On the map: drag across empty squares = a new zone, drag furniture = move it, tap = choose
   places.html?id=…&z=4            one zone: name (field + chips), its squares (drag over them), what it is, colour, Remove
   places.html?id=…&z=4&new=1      a new zone: same page, no name and no squares yet — you draw it; blue Add at the bottom.
                                   The first time, a sheet says how to draw (OK + “Don't show this again”)
   places.html?id=…&guide=1&step=1 Set up the room — the real Aqara Home flow (the user's recording, 2026-12-11):
                                   where people are: 1 what to watch for · 2 where on the wall (what it covers) · 3 how high
                                   (1.5–2 m) · 4 put it on straight · 5 mark your room · 6 left and right · 7 walk to the right,
                                   the left and the back wall (&e=1..3, &e=4 the result) · 8 the map on the device page · 9 learn
                                   the empty room (30 s). Falls: 1 · 2 the middle of the ceiling · 3 how high (2.5–2.8 m) ·
                                   4 flat on the ceiling · 5 learn. Done goes back where you came from.
   places.html?id=…&setup=1        Set up the room, once done: each step with what it is set to — tap one to change
                                   just that step (&one=1 → Done brings you back here), or set up everything again
   Everything is saved at once (like every settings page). */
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
  let sub = +(UI.param('e') || 1);   // walking the edges: 1 right · 2 left · 3 back · 4 the result
  const learnOnly = UI.param('learn') === '1';
  const setupList = UI.param('setup') === '1', one = UI.param('one') === '1';   // the summary, and one step changed from it
  const setupUrl = `${listUrl}&setup=1`;
  const full = has(d, 'areas');                       // FP2: doors, walls, things that move, furniture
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
  // the zone page: the map in a window you can zoom (pinch, or + / −) and move (two fingers) — one finger still draws
  const zoomMapHTML = () => `<div class="pad pr-edit"><div class="pr-zoomwrap"><div class="pr-zoomvp" data-keep><canvas id="prMap" data-keep></canvas></div>
    <div class="pr-zoombtns"><button class="glass-btn pr-zbtn" data-action="pz-zoom" data-d="1" aria-label="Zoom in">${icon('plus')}</button><button class="glass-btn pr-zbtn" data-action="pz-zoom" data-d="-1" aria-label="Zoom out"><svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><rect x="5" y="11" width="14" height="2" rx="1" fill="currentColor"/></svg></button></div></div></div>`;
  let zoom = 1, baseH = 0;
  function setZoom(next, cx, cy) {
    const vp = document.querySelector('.pr-zoomvp'), cv = document.getElementById('prMap'); if (!vp || !cv) return;
    next = Math.max(1, Math.min(3, next)); if (Math.abs(next - zoom) < 0.001) return;
    const r = vp.getBoundingClientRect(), fx = cx == null ? r.width / 2 : cx - r.left, fy = cy == null ? r.height / 2 : cy - r.top;
    const mx = (vp.scrollLeft + fx) / zoom, my = (vp.scrollTop + fy) / zoom;   // the point under the fingers stays put
    zoom = next; cv.style.width = `${zoom * 100}%`; draw();
    vp.scrollLeft = mx * zoom - fx; vp.scrollTop = my * zoom - fy;
  }
  function listPage() {
    d.zones = d.zones.filter((z) => !z.draft);
    let h = UI.toolbar({ title: 'Zones and furniture', back, plain: true });
    h += '<div style="height:12px"></div>' + mapHTML();
    // one quiet line that never changes — the controls on a chosen piece speak for themselves (user 2026-12-09)
    const anyZone = d.zones.some((z) => z.cells.length && !z.draft), chosen = sel && (d.stickers || []).some((q) => q.id === sel);
    const tip = chosen ? '' : !anyZone ? 'Tap New zone, then draw where people sit, sleep or work.' : `Touch and hold a zone to change it.${full ? ' Drag furniture to move it.' : ''}`;
    if (tip) h += `<div class="list-footer" data-key="tools">${tip}</div>`;
    const Z = d.zones.filter((z) => z.cells.length);
    if (Z.length) h += `<div class="list" style="margin-top:24px">${Z.map((z) => `<a class="cell has-icon" href="${listUrl}&z=${z.n}"><span class="cell-icon">${dotHTML(z)}</span><span class="cell-main"><span class="cell-title" style="display:block">${esc(z.name)}</span><span class="cell-sub" style="display:block">${esc(sizeText(z))}</span></span>${icon('chevron-right', 'chev')}</a>`).join('')}</div>
      ${Z.length >= MAX ? `<div class="list-footer">This sensor keeps up to ${MAX} zones.</div>` : ''}`;
    return h + '<div style="height:32px"></div>';
  }
  function zonePage(z) {
    const k = kindOf(z);
    let h = UI.toolbar({ title: isNew ? 'New zone' : z.name, back: listUrl, plain: true });
    // the map first — drawing the zone is the job here; then its name (the tips say the same order: draw, then name)
    // (user 2026-12-11)
    h += `<div style="height:12px"></div>${zoomMapHTML()}
      <div class="list-footer">${unseen(z) ? `Part of ${esc(z.name || 'this zone')} is outside what the sensor sees — people there won’t be noticed. ` : ''}${z.cells.length ? `Drag over the squares to add them to ${esc(z.name || 'the zone')} or take them away.` : 'Drag your finger across the squares where it is.'}</div>
      <div style="height:24px"></div>
      <label class="field float"><span class="field-label">Zone name</span>
        <input id="plName" value="${esc(z.name)}" maxlength="24" autocomplete="off" placeholder=" ">
        <button class="field-clear" data-action="pl-clear" aria-label="Clear">${icon('close-circle', 'icon icon-sm')}</button></label>
      ${k === 'zone' || k === 'door' || k === 'nofall' ? `<div class="pad name-chips">${(k === 'door' ? ['Door', 'Hall', 'Balcony', 'Kitchen door'] : k === 'nofall' ? ['Sofa', 'Bed', 'Armchair'] : T.NAMES).map((n) => `<button class="name-chip" data-action="pl-name" data-n="${n}">${n}</button>`).join('')}</div>` : ''}`;
    // the colour first (it is what you see on the map), then what kind of place it is — 24 px apart (user 2026-12-11)
    if (k === 'zone') h += `<div class="list-header" style="margin-top:24px">Colour</div><div class="list"><div class="swatches pr-swatches">${RM.ZONE_COLORS.map((c) => `<button class="swatch" style="background:${RM.rgba(c, 1)}" aria-pressed="${(z.color || 'blue') === c}" aria-label="${c}" data-action="pz-color" data-c="${c}"></button>`).join('')}</div></div>`;
    if (full) h += `<div class="list" style="margin-top:24px"><button class="cell" data-action="pz-kinds"><span class="cell-main cell-title">What is it</span><span class="cell-value">${esc(KIND_NAME(k))}</span>${icon('chevron-right', 'chev')}</button></div>`;
    if (!isNew) h += '<div class="pad" style="margin-top:32px"><button class="btn btn-danger btn-block" data-action="pz-del">Remove zone</button></div>';
    return h + '<div style="height:32px"></div>';
  }

  /* ---------- Set up the room (the FP2 installation guide — the real Aqara Home flow) ---------- */
  const A = PresenceArt;
  const modeOf = () => d.settings.detectMode || 'zones';
  const STEPS = () => (modeOf() === 'fall' ? ['mode', 'where', 'height', 'mount', 'learn'] : ['mode', 'where', 'height', 'mount', 'mark', 'dir', 'edges', 'layout', 'learn']);
  const stepName = () => STEPS()[step - 1] || 'mode';
  const stepUrl = (name, extra = '') => `${listUrl}&guide=1&step=${STEPS().indexOf(name) + 1}${extra}${one ? `&one=1&m0=${UI.param('m0') || ''}` : ''}`;
  const EDGE = { 1: ['right', 'Walk to the right wall', 'I’m at the right wall'], 2: ['left', 'Walk to the left wall', 'I’m at the left wall'], 3: ['back', 'Walk to the back wall', 'I’m at the back wall'] };
  const TXT = {
    mode: ['What should it watch for?', 'Each one needs the sensor in a different place'],
    where: ['Where is it on the wall?', 'Stand facing the wall with the sensor, then choose'],
    whereFall: ['Put it on the ceiling', 'In the middle of the room, over where the person usually walks — it looks straight down'],
    height: ['Hang it 1.5–2 m up', 'At this height it sees people sitting and standing — and not the floor'],
    heightFall: ['Hang it 2.5–2.8 m up', 'On an ordinary ceiling. Tell us how high it is, so falls are measured right'],
    mount: ['Put it on straight', 'The logo on the front must be level. It can hang the right way up or upside down'],
    mountFall: ['Put it on flat', 'Flat against the ceiling, facing straight down'],
    mark: ['Mark your room', 'Walk to its walls — the sensor learns where your room ends, so reflections from outside never look like people'],
    dir: ['Left and right', 'Stand facing the sensor. Walk a few steps to your left, then to your right'],
    layout: ['How should the map look?', 'On the device page'],
    learn: ['Learn the empty room', 'The sensor learns what moves by itself — a fan, a curtain, a robot vacuum — so it never takes them for a person'],
  };
  let learnT = 0, chk = null, chkT = 0;
  // has the place on the wall been chosen in this set-up? (Aqara starts with none, Next waits)
  const picked = () => one || d.st.pickedMount === true || (d.setupDone && d.st.pickedMount !== false);
  function guidePage() {
    const name = stepName(), fall = modeOf() === 'fall', N = STEPS().length;
    const key = name === 'where' && fall ? 'whereFall' : name === 'height' && fall ? 'heightFall' : name === 'mount' && fall ? 'mountFall' : name;
    let [title, subT] = TXT[key] || ['', ''];
    if (name === 'edges' && sub <= 3) { title = EDGE[sub][1]; subT = `Stand where your room ends on your ${EDGE[sub][0] === 'back' ? 'far side' : EDGE[sub][0]}. Keep others out of the room while you walk.`; }
    if (name === 'edges' && sub === 4) { title = 'Your room is marked'; subT = 'The grey part is outside your room — it is not watched. Drag an edge to move it.'; }
    if (name === 'learn' && UI.param('learned') === '1') subT = '';
    const prev = name === 'edges' && sub > 1 && sub <= 3 ? `${listUrl}&guide=1&step=${step}&e=${sub - 1}` : step > 1 ? `${listUrl}&guide=1&step=${step - 1}` : back;
    let h = UI.toolbar({ title: 'Set up the room', back: one ? setupUrl : prev, plain: true });
    const doneNow = name === 'learn' && UI.param('learned') === '1';
    if (!doneNow) h += `<div class="pr-step">${one ? '' : `<span>Step ${step} of ${N}${name === 'edges' && sub <= 3 ? ` · wall ${sub} of 3` : ''}</span>`}<h2>${esc(title)}</h2>${subT ? `<p>${esc(subT)}</p>` : ''}</div>`;
    h += `<div class="pad pr-gd">${stepBody(name, fall)}</div>`;
    return h + '<div style="height:32px"></div>';
  }
  const CHEV = (left) => `<svg viewBox="0 0 14 14" class="icon" aria-hidden="true"><path d="${left ? 'M9 2.5 L4.5 7 L9 11.5' : 'M5 2.5 L9.5 7 L5 11.5'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const card = (art, cap, cls = '') => `<figure class="pr-art ${cls}">${art}${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
  function stepBody(name, fall) {
    const mt = d.settings.mount;
    if (name === 'mode') return T.modeHTML(modeOf());
    if (name === 'where' && fall) return card(A.fallPlan(), 'Seen from above: the sensor over where the person usually walks') + card(A.fallSide('where'), 'It sees a circle of 2 m around the spot under it · one person');
    if (name === 'where') {
      const at = mt.at === 'ceiling' ? 'wall' : mt.at, pk = picked();
      return `<div class="pr-chips" role="radiogroup">${[['left', 'Left corner'], ['wall', 'On the wall'], ['right', 'Right corner']].map(([k, l]) => `<button class="name-chip" role="radio" data-action="pr-mount" data-v="${k}" aria-pressed="${pk && at === k}">${l}</button>`).join('')}</div>`
        + card(A.coverage(at, pk), !pk ? 'The grey rings are where it can go. Choose the one that is yours.' : at === 'wall' ? 'From the middle of a wall it sees 120° — up to 8 m across and 10 m ahead. The red corners are not seen.' : 'From a corner it sees 90° — up to 7 × 7 m. The red part is not seen.');
    }
    if (name === 'height' && fall) return card(A.fallSide('height'))
      + `<div class="list pr-height"><div class="cell"><span class="cell-main"><span class="cell-title" style="display:block">Ceiling height</span><span class="cell-sub" style="display:block">Measure from the floor to the sensor</span></span>${Kit.stepper('pr-mh', 'h', `${(+mt.h).toFixed(1)} m`, mt.h <= 2.2, mt.h >= 4)}</div></div>`;
    if (name === 'height') return card(A.height('ok'), 'It sees people sitting and standing')
      + `<div class="pr-art2">${card(A.height('high'), 'Too high — it misses people sitting, and children')}${card(A.height('low'), 'Too low — a cat or a robot vacuum looks like a person')}</div>`
      + '<p class="pr-note">Can’t hang it at this height? Tilt the sensor up or down on its stand.</p>';
    if (name === 'mount') {
      const pics = fall ? card(A.ceilingDevice(false), 'Flat') + card(A.ceilingDevice(true), 'Tilted') : card(A.device('level'), 'Level') + card(A.device('upside'), 'Upside down') + card(A.device('turned'), 'Turned');
      return `<div class="pr-art${fall ? '2' : '3'}">${pics}</div>${checkHTML(fall)}`;
    }
    if (name === 'mark') return card(A.markRoom(), 'Walk to the right wall, the left wall and the back wall. The sensor shows you where to go.');
    if (name === 'dir') return `<div class="pr-walk pr-lr">${mapHTML('pr-live')}<span class="pr-side pr-side-l">${CHEV(true)}Your left</span><span class="pr-side pr-side-r">Your right${CHEV(false)}</span></div><p class="pr-ask">Does the person on the map move the same way as you?</p>`;
    if (name === 'edges') return `<div class="pr-walk" data-e="${sub}">${mapHTML('pr-live')}${sub <= 3 ? `<div class="pr-chev pr-chev-${EDGE[sub][0]}" aria-hidden="true">${'<i></i>'.repeat(3)}</div>` : ''}</div>`;
    if (name === 'layout') {
      const v = d.settings.homeView || 'adaptive';
      return `<div class="pr-mounts pr-modes">${[['adaptive', 'Only the room', 'Bigger and easier to read'], ['full', 'Everything it covers', 'Shows the parts that are not watched too']].map(([k, l, s2]) => `<button class="pr-mount" data-action="pz-view" data-v="${k}" aria-pressed="${v === k}"><span class="pr-mp pr-mp-art">${A.layout(k)}</span><span class="pr-mount-t">${l}</span><span class="pr-mount-s">${s2}</span></button>`).join('')}</div>
        <p class="pr-note">Touch and hold the map on the device page to switch any time.</p>`;
    }
    if (name === 'learn') return learnView();
    return '';
  }
  // put it on straight: the sensor tells whether it is level (the prototype: “Hang it crooked” in the panel)
  function checkHTML(fall) {
    const st = chk || 'wait';
    const txt = st === 'ok' ? (fall ? 'It is flat — well done' : 'It is level — well done') : st === 'bad' ? (fall ? 'It is tilted. Turn it until it faces straight down' : 'It is not level. Turn it until the logo is level') : 'Checking how it hangs…';
    return `<div class="pr-check" data-st="${st}" data-key="chk">${st === 'ok' ? icon('radio-on', 'icon') : st === 'bad' ? icon('round-info', 'icon') : '<i class="pr-spin"></i>'}<span>${txt}</span></div>`;
  }
  function runCheck() {
    clearTimeout(chkT);
    if (!(guide && stepName() === 'mount')) return;
    chkT = setTimeout(() => { const v = d.phys.tilted ? 'bad' : 'ok'; if (v !== chk) { chk = v; render(); } runCheck(); }, chk ? 1500 : 1400);
  }
  // Set up the room, once it is done: each step with what it is set to; tap one to change only that step
  const FLIP = { auto: 'Not checked', off: 'Same way', on: 'Swapped' };
  function setupPage() {
    const mode = modeOf(), R = d.settings.roomSize, fall = mode === 'fall', st = STEPS();
    const rows = (fall ? [
      ['mode', 'What it watches for'], ['where', 'Where it is', 'On the ceiling'], ['height', 'Height', `${(+d.settings.mount.h).toFixed(1)} m`], ['learn', 'The empty room'],
    ] : [
      ['mode', 'What it watches for'], ['where', 'Where it is', Kit.summary(T.F, d, 'mount')], ['dir', 'Left and right', FLIP[d.settings.flip] || 'Not checked'],
      ['edges', 'Your room', R ? `${R.w} × ${R.d} m` : ''], ['layout', 'Map on the device page', (d.settings.homeView || 'adaptive') === 'full' ? 'Everything' : 'Only the room'], ['learn', 'The empty room'],
    ]).map(([k, t, v]) => [st.indexOf(k) + 1, t, k === 'mode' ? T.MODES.find((m) => m[0] === mode)[1] : k === 'learn' ? (d.st.learned ? 'Learnt' : 'Not yet') : v]);
    let h = UI.toolbar({ title: 'Set up the room', back, plain: true });
    h += `<div style="height:12px"></div><div class="list">${rows.map(([n, t, v]) => `<a class="cell" href="${listUrl}&guide=1&step=${n}&one=1&m0=${mode}"><span class="cell-main cell-title">${esc(t)}</span><span class="cell-value">${esc(v)}</span>${icon('chevron-right', 'chev')}</a>`).join('')}</div>
      <div class="list-footer">Moved the sensor to another place? Set up everything again.</div>`;
    return h + '<div style="height:32px"></div>';
  }
  // Learn the empty room (Aqara: a 30 s ring counting down, then “all set”)
  const LEARN_S = 30;
  function learnView() {
    const left = d.st.learnUntil ? Math.max(0, Math.ceil((d.st.learnUntil - Date.now()) / 1000)) : null, done = UI.param('learned') === '1';
    if (done) return `<div class="pr-success">${A.done()}<b>The room is set up</b><p>${esc(d.st.learnFound ? 'It found a fan by the window and will not take it for a person. ' : '')}Don\u2019t move the sensor now. If you move it, set up the room again.</p></div>`;
    if (left == null) return card(A.learnRoom(), 'Leave the room and close the door. Nobody — no pets, nothing moving — for half a minute.');
    const L = 2 * Math.PI * 52, gone = Math.max(0, LEARN_S - (d.st.learnUntil - Date.now()) / 1000);
    // the blue ring empties smoothly and evenly (user 2026-12-11: it jumped once a second) — one linear CSS animation
    // started where it is now; the page re-renders every second but leaves it alone (data-keep)
    return `<div class="pr-ring" data-key="ring"><div class="pr-ring-svg" data-keep><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="pr-ring-bg"/><circle cx="60" cy="60" r="52" class="pr-ring-fg" style="--L:${L.toFixed(1)};stroke-dasharray:${L.toFixed(1)};animation-duration:${LEARN_S}s;animation-delay:-${gone.toFixed(2)}s"/></svg></div><div class="pr-ring-n"><div><b data-num>${left}</b><span>s</span></div></div></div>
      <p class="pr-learn-t">Learning… keep the room empty</p>`;
  }
  function learnPage() {
    const done = UI.param('learned') === '1';
    let h = UI.toolbar({ title: 'Learn the empty room', back, plain: true });
    if (!done) h += '<div class="pr-step"><h2>Learn the empty room</h2><p>The sensor learns what moves by itself — a fan, a curtain, a robot vacuum — so it never takes them for a person.</p></div>';
    return h + `<div class="pad pr-gd">${learnView()}</div><div style="height:32px"></div>`;
  }

  /* ---------- walking the room's edges (and checking left and right): the live map of all the sensor covers ---------- */
  // the prototype plays the person: they walk to where they are asked, at walking speed
  const wk = { x: 0, y: 2.5, t: 0 };
  const edgeOf = () => d.st.edge || (d.st.edge = {});
  function walkTarget() {
    const R = T.trueRoom(d), c = T.coverOf(d), n = stepName();
    if (n === 'dir') return null;
    if (sub === 1) return { x: Math.min(R.r, c.w - c.x) - 0.4, y: 2.5 };
    if (sub === 2) return { x: Math.max(R.l, -c.x) + 0.4, y: 2.5 };
    if (sub === 3) return { x: (Math.max(R.l, -c.x) + Math.min(R.r, c.w - c.x)) / 2, y: Math.min(R.b, c.d) - 0.4 };
    return null;
  }
  function stepWalk(now) {
    const dt = Math.min(0.05, wk.t ? now - wk.t : 0); wk.t = now;
    if (stepName() === 'dir') { wk.x = Math.sin(now * 2 * Math.PI / 5) * 1.6; wk.y = 2.4; return; }
    const tg = walkTarget(); if (!tg) return;
    const dx = tg.x - wk.x, dy = tg.y - wk.y, dist = Math.hypot(dx, dy), v = 1.5 * dt;
    if (dist > v) { wk.x += dx / dist * v; wk.y += dy / dist * v; } else { wk.x = tg.x; wk.y = tg.y; }
  }
  // the coverage as a map: cols × rows of 0.5 m; what is outside the marked edges is “Not watched”
  function coverModel() {
    const c = T.coverOf(d), cell = 0.5, cols = c.w / cell, rows = c.d / cell, E = edgeOf(), out = [];
    const isOut = (a, b) => { const x0 = (a - 1) * cell - c.x, x1 = a * cell - c.x, y0 = (b - 1) * cell;
      return (E.r != null && x0 >= E.r - 1e-6) || (E.l != null && x1 <= E.l + 1e-6) || (E.b != null && y0 >= E.b - 1e-6); };
    for (let a = 1; a <= cols; a++) for (let b = 1; b <= rows; b++) if (isOut(a, b)) out.push(RM.cellKey(a, b));
    return { cols, rows, cell, mount: d.settings.mount.at, sx: c.x / cell, zones: out.length ? [{ name: '', kind: 'edge', color: 'gray', cells: out }] : [], stickers: [], cover: c };
  }
  const roundHalf = (v) => Math.round(v * 2) / 2;
  // the edges become the room: its size, and where the sensor is in it; zones and furniture move with it
  function applyEdges() {
    const E = edgeOf(), c = T.coverOf(d), R0 = d.settings.roomSize;
    const l = E.l != null ? E.l : -c.x, r = E.r != null ? E.r : c.w - c.x, b = E.b != null ? E.b : c.d;
    const x = -l, dx = Math.round((x - (R0.x != null ? R0.x : R0.w / 2)) / 0.5);
    if (dx) { d.zones.forEach((z) => { z.cells = z.cells.map((k) => { const [a, bb] = RM.parse(k); return RM.cellKey(a + dx, bb); }).filter((k) => RM.parse(k)[0] >= 1); }); (d.stickers || []).forEach((st) => { st.x += dx; }); }
    d.settings.roomSize = { w: Math.max(1, r - l), d: Math.max(1, b), x };
    d.zones = d.zones.filter((z) => z.kind !== 'edge' || z.name !== 'Beyond the wall');
    fit();
  }

  /* ---------- render ---------- */  /* ---------- render ---------- */
  function render() {
    const z = zone();
    if (zn != null && !z) { UI.go(listUrl); return; }
    UI.patch(UI.screen, learnOnly ? learnPage() : setupList ? setupPage() : guide ? guidePage() : z ? zonePage(z) : listPage());
    let f = UI.phone.querySelector('.footer-cta');
    let cta = '';
    const learning = !!d.st.learnUntil, learned = UI.param('learned') === '1';
    const btn = (act, text, dis, cls = 'btn-primary') => `<button class="btn ${cls} btn-block" data-action="${act}" ${dis ? 'disabled' : ''}>${text}</button>`;
    const learnCta = () => (learned ? btn(one || learnOnly ? 'pz-learndone' : 'pz-finish', 'Done', false, 'btn-glass') : btn('pz-learn', learning ? 'Learning…' : 'Start learning', learning));
    if (setupList) cta = btn('pz-again', 'Set up everything again');
    else if (learnOnly) cta = learnCta();
    else if (guide) {
      const n = stepName(), last = step === STEPS().length, modeChanged = one && n === 'mode' && modeOf() !== UI.param('m0');
      const next = one && !modeChanged ? btn('pz-done1', 'Done') : btn('pz-next', 'Next');
      cta = n === 'where' && modeOf() !== 'fall' && !picked() ? btn('pz-next', 'Next', true)
        : n === 'mount' ? (one && !modeChanged ? btn('pz-done1', 'Done', chk !== 'ok') : btn('pz-next', 'Next', chk !== 'ok'))
        : n === 'mark' ? `<div class="pr-two">${btn('pz-skipmark', 'Skip', false, 'btn-glass')}${btn('pz-next', 'Start')}</div>`
        : n === 'dir' ? `<div class="pr-two">${btn('pz-dir" data-v="on', 'No, opposite', false, 'btn-glass')}${btn('pz-dir" data-v="off', 'Yes, same way')}</div>`
        : n === 'edges' ? (sub <= 3 ? btn('pz-edge', EDGE[sub][2]) : `<div class="pr-two">${btn('pz-edgeagain', 'Again', false, 'btn-glass')}${btn('pz-edgeok', one ? 'Done' : 'Next')}</div>`)
        : n === 'learn' ? learnCta()
        : last ? btn('pz-finish', 'Done') : next;
        } else if (z && isNew) cta = `<button class="btn btn-primary btn-block" data-action="pl-addok" ${z.name.trim() && z.cells.length ? '' : 'disabled'}>Add</button>`;
    else if (!z) cta = `<div class="pr-bar">${full ? `<button data-action="pz-furn"><canvas data-stk="sofa" data-w="34" data-h="22"></canvas><span>Furniture</span></button>` : ''}<button data-action="pz-new" class="pr-bar-main">${icon('plus')}<span>New zone</span></button></div>`;
    if (cta) { UI.screen.classList.add('with-footer'); if (!f) { f = document.createElement('div'); f.className = 'footer-cta'; UI.phone.appendChild(f); } f.classList.toggle('pr-barwrap', !guide && !z && !learnOnly); UI.patch(f, cta); }
    else if (f) { f.remove(); UI.screen.classList.remove('with-footer'); }
    bindCanvas(); drawMinis(); draw();
    if (guide && stepName() === 'mount' && !chkT) runCheck();
    if (z && isNew && !Store.state.zoneTipsOff && !tipShown) { tipShown = true; setTimeout(zoneTips, 250); }
  }
  /* ---------- the map ---------- */
  let rect = null, raf = 0;
  function draw() {
    const cv = document.getElementById('prMap'); if (!cv) return;
    const z = zone(), m = model(), zi = z ? d.zones.indexOf(z) : null, now = performance.now() / 1000;
    if (guide && (stepName() === 'dir' || stepName() === 'edges')) {
      stepWalk(now);
      const cm = coverModel(), flipped = d.phys.upside && d.settings.flip !== 'on' || !d.phys.upside && d.settings.flip === 'on';
      const px = cm.cover.x + (stepName() === 'dir' && flipped ? -wk.x : wk.x);
      info = RM.draw(cv, cm, { t: now, edit: true, people: sub === 4 && stepName() === 'edges' ? [] : [{ x: px / cm.cell, y: wk.y / cm.cell, a: 1 }], edges: stepName() === 'edges' && sub === 4 ? edgeOf() : null });
    } else info = RM.draw(cv, m, { t: now, sel: { zone: zi, sticker: sel }, focus: z ? zi : null, draft: rect, edit: true, labels: false });
    const vp = cv.parentElement && cv.parentElement.classList.contains('pr-zoomvp') ? cv.parentElement : null;
    if (vp) { if (zoom === 1) baseH = cv.offsetHeight; if (baseH && vp.style.height !== baseH + 'px') vp.style.height = baseH + 'px'; }
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
  }
  function drawMinis() {
    document.querySelectorAll('canvas[data-stk]').forEach((cv) => {
      const k = cv.dataset.stk, S = RM.STICKERS[k], W = +(cv.dataset.w || 64), H = +(cv.dataset.h || 46), dpr = window.devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, W / 2 * dpr, H / 2 * dpr);
      const sc = Math.min((W - 8) / S[1], (H - 8) / S[2], 40); RM.sticker(c, k, S[1] * sc, S[2] * sc, false, 2.6);   // brighter on a list background
    });
  }
  const pt = (e, cv) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function bindCanvas() {
    const cv = document.getElementById('prMap'); if (!cv || cv.dataset.bound) return; cv.dataset.bound = '1';
    if (guide && stepName() === 'edges' && sub === 4) { bindEdgeDrag(cv); return; }
    if (guide) { cv.style.touchAction = 'auto'; return; }   // the guide's other maps only show
    cv.style.touchAction = 'none';
    const vp = cv.closest('.pr-zoomvp'), fingers = new Map(); let two = null, holdT = 0;
    if (vp) vp.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey) setZoom(zoom * Math.exp(-e.deltaY / 200), e.clientX, e.clientY); else { vp.scrollLeft += e.deltaX; vp.scrollTop += e.deltaY; } }, { passive: false });
    cv.addEventListener('pointerdown', (e) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (vp && fingers.size === 2) {   // a second finger: stop drawing, move / pinch instead
        g = null; const [a, b] = [...fingers.values()];
        two = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, z: zoom }; return;
      }
      if (!info) return; const [x, y] = pt(e, cv), h = RM.hit(model(), info, x, y), z = zone();
      g = { x0: x, y0: y, h, moved: false }; cv.setPointerCapture(e.pointerId);
      // the list map: touch and hold a zone to change it (Aqara); a quick tap only says so
      clearTimeout(holdT);
      if (!z && !guide && h.zone != null && !(sel && d.stickers.find((q) => q.id === sel))) {
        const hz = d.zones[h.zone];
        holdT = setTimeout(() => { if (g && !g.moved) { g = null; UI.haptic('medium'); UI.go(`${listUrl}&z=${hz.n}`); } }, 480);
      }
      const chosen = !z && sel && d.stickers.find((q) => q.id === sel), hd = chosen && RM.handleAt(model(), info, chosen, x, y);
      if (hd) { g.handle = hd; g.st0 = chosen; g.s0 = chosen.s || 1; const H = RM.handles(model(), chosen, info.px, info.r0); g.c = H.c; g.dist0 = Math.hypot(x - H.c[0], y - H.c[1]); return; }
      if (z) { g.paint = z.cells.includes(RM.cellKey(...h.cell)) ? 'erase' : 'add'; g.done = new Set(); }
      else if (h.sticker) { const s = d.stickers.find((q) => q.id === h.sticker); g.st = s; g.sx = s.x; g.sy = s.y; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (two && fingers.size === 2) {
        const [a, b] = [...fingers.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        setZoom(two.z * dd / two.d, mx, my); vp.scrollLeft -= mx - two.mx; vp.scrollTop -= my - two.my; two.mx = mx; two.my = my; return;
      }
      if (!g || !info) return; const [x, y] = pt(e, cv);
      if (!g.moved && Math.hypot(x - g.x0, y - g.y0) > 6) g.moved = true;
      if (!g.moved) return;
      if (g.handle === 'size') { g.st0.s = Math.round(Math.max(0.5, Math.min(2, g.s0 * Math.hypot(x - g.c[0], y - g.c[1]) / Math.max(8, g.dist0))) * 20) / 20; return; }
      if (g.handle) return;
      const h = RM.hit(model(), info, x, y), z = zone();
      if (z) paintCell(z, h.cell);
      else if (g.st) { const m = model(); g.st.x = Math.max(0, Math.min(m.cols, g.sx + (x - g.x0) / info.px)); g.st.y = Math.max(0, Math.min(m.rows, g.sy + (y - g.y0) / info.px)); sel = g.st.id; }

    });
    const end = (e) => {
      clearTimeout(holdT);
      if (e) fingers.delete(e.pointerId); if (fingers.size < 2) two = null;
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
        if (hz) UI.toast(`Touch and hold ${hz.name || 'the zone'} to change it`); else UI.toast('To add a zone, tap New zone');
        return;
      }
      const r = rect; rect = null; if (!r) return;
      const owned = new Set(d.zones.flatMap((q) => q.cells)), cells = [];
      for (let a = Math.min(r.c0, r.c1); a <= Math.max(r.c0, r.c1); a++) for (let b = Math.min(r.r0, r.r1); b <= Math.max(r.r0, r.r1); b++) { const k = RM.cellKey(a + 1, b + 1); if (!owned.has(k)) cells.push(k); }
      if (!cells.length) { UI.toast('Those squares are already in a zone'); render(); return; }
      if (guide) { d.zones.push({ n: T.nextN(d), name: 'Beyond the wall', kind: 'edge', color: 'gray', cells }); save(); render(); return; }
      newZone('zone', cells);
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', (e) => { clearTimeout(holdT); fingers.delete(e.pointerId); two = null; g = null; rect = null; });
  }
  // the marked room: drag the right, left or back edge (0.5 m steps) — Aqara: “adjust the edge by sliding the grid”
  function bindEdgeDrag(cv) {
    cv.style.touchAction = 'none'; let drag = null;
    const at = (e) => { const [x, y] = pt(e, cv), c = T.coverOf(d), px = info.px / 0.5, E = edgeOf(), mx = x / px - c.x, my = y / px;
      const cand = [['r', Math.abs(mx - (E.r != null ? E.r : 99))], ['l', Math.abs(mx - (E.l != null ? E.l : -99))], ['b', Math.abs(my - (E.b != null ? E.b : 99))]].sort((p, q) => p[1] - q[1])[0];
      return { k: cand[1] < 0.6 ? cand[0] : null, mx, my }; };
    cv.addEventListener('pointerdown', (e) => { if (!info) return; const h = at(e); if (!h.k) return; drag = h.k; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!drag || !info) return; const h = at(e), c = T.coverOf(d), E = edgeOf();
      if (drag === 'r') E.r = Math.max((E.l != null ? E.l : -c.x) + 1, Math.min(c.w - c.x, roundHalf(h.mx)));
      if (drag === 'l') E.l = Math.min((E.r != null ? E.r : c.w - c.x) - 1, Math.max(-c.x, roundHalf(h.mx)));
      if (drag === 'b') E.b = Math.max(1, Math.min(c.d, roundHalf(h.my)));
    });
    const end = () => { if (drag) { drag = null; save(); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }
  function paintCell(z, cell, G = g) {
    const k = RM.cellKey(...cell); if (G.done && G.done.has(k)) return; if (G.done) G.done.add(k);
    const other = d.zones.find((q) => q !== z && q.cells.includes(k));
    if (other) { if (!G.warned) { UI.toast(`This square is ${other.name}`); G.warned = true; } return; }   // never take a square away from another zone silently
    if (G.paint === 'add' && !z.cells.includes(k)) z.cells.push(k);
    if (G.paint === 'erase' && z.cells.length > 1) z.cells = z.cells.filter((c) => c !== k);
  }
  // a new zone: the squares you drew on the list map, or none — you draw it on its page. No name until you give one
  // (user 2026-12-10: “the title must be empty, don't draw a bed for me”)
  function newZone(kind, cells = []) {
    if (d.zones.filter((q) => q.cells.length).length >= MAX) { UI.toast(`This sensor keeps up to ${MAX} zones`); render(); return; }
    const n = T.nextN(d);
    const base = kind === 'zone' ? 'Zone' : kind === 'door' ? 'Door' : KIND_NAME(kind), used = new Set(d.zones.map((q) => q.name));
    let k = 1; while (used.has(`${base} ${k}`)) k++;
    d.zones.push({ n, name: `${base} ${k}`, kind, color: kind === 'zone' ? RM.ZONE_COLORS[d.zones.filter((q) => kindOf(q) === 'zone').length % RM.ZONE_COLORS.length] : 'gray', cells, draft: true });
    save(); UI.go(`${listUrl}&z=${n}&new=1`);
  }
  // how to draw a zone — the first time only, unless they want it again
  let tipShown = false, tipOff = false;
  function zoneTips() {
    const s2 = UI.sheet({
      title: 'How to draw a zone', closeBtn: false,
      render: () => `<div class="list pr-tips">${[
        ['1', 'Drag your finger across the squares', 'Where the sofa, the bed or the desk is'],
        ['2', 'Drag over a coloured square to take it away', 'The zone can be any shape'],
        ['3', 'Give it a name', 'Then you see who is there, and use it in scenarios'],
      ].map(([n, t, sub]) => `<div class="cell has-icon"><span class="cell-icon"><b class="pr-tipn">${n}</b></span><span class="cell-main"><span class="cell-title" style="display:block">${t}</span><span class="cell-sub" style="display:block">${sub}</span></span></div>`).join('')}</div>
        <button class="chk-row" role="checkbox" aria-checked="${tipOff}" data-action="pz-tipoff"><span class="chk" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.4 L6.6 11.4 L12.6 4.8" pathLength="1"/></svg></span>Don't show this again</button>`,
      footer: '<button class="btn btn-primary btn-block" data-action="pz-tipok">OK</button>',
    });
    UI.on({ 'pz-tipoff': () => { tipOff = !tipOff; s2.refresh(); }, 'pz-tipok': () => { if (tipOff) { Store.state.zoneTipsOff = true; Store.save(); } UI.closeSheet(); } });
  }

  /* ---------- sheets: ready-made rooms, furniture, a new zone ---------- */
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
  const setName = (v) => { const z = zone(); if (!z) return; const n = v.trim(); if (n || isNew) { z.name = n; save(); render(); } };
  const inp = () => document.getElementById('plName');
  UI.screen.addEventListener('input', (e) => { if (e.target.id === 'plName') setName(e.target.value); });
  UI.screen.addEventListener('focusout', (e) => { if (e.target.id === 'plName' && !e.target.value.trim() && !isNew) e.target.value = zone().name; });
  UI.on({
    'pl-name': ({ n }) => { const i = inp(); if (i) i.value = n; setName(n); },
    'pl-clear': () => { const i = inp(); if (i) { i.value = ''; i.focus(); if (isNew) setName(''); } },
    'pl-addok': () => { const z = zone(); if (!z || !z.cells.length) return; delete z.draft; save(); UI.go(listUrl); },
    'pz-new': newZoneSheet,
    'pz-newkind': ({ v }) => { UI.closeSheet(); newZone(v); },
    'pz-kinds': () => UI.sheet({ title: 'What is it', render: () => `<div class="list">${Kit.radio('pz-kind', kindOf(zone()), kinds())}</div>` }),
    'pz-kind': ({ v }) => { UI.closeSheet(); const z = zone(); const was = kindOf(z); z.kind = v; if (z.name === KIND_NAME(was) || (v !== 'zone' && T.NAMES.includes(z.name) && v !== 'nofall')) z.name = v === 'door' ? 'Door' : v === 'zone' ? 'Zone' : KIND_NAME(v); save(); render(); },
    'pz-zoom': ({ d: dir }) => setZoom(zoom + 0.5 * +dir),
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
    // the guide
    'pr-mode': ({ v }) => { d.settings.detectMode = v; const m = d.settings.mount; if (v === 'fall') T.pickMount(m, 'ceiling'); else if (m.at === 'ceiling') T.pickMount(m, 'wall'); save(); render(); },
    'pr-mount': ({ v }) => { d.st.pickedMount = true; T.pickMount(d.settings.mount, v); const R0 = d.settings.roomSize; if (R0) R0.x = v === 'left' ? 0 : v === 'right' ? R0.w : R0.w / 2; d.st.edge = {}; save(); render(); },
    'pr-mh': ({ d: dir }) => { T.stepHeight(d.settings.mount, +dir); save(); render(); },
    // left and right: “the other way” = the sensor hangs upside down — the map swaps them from now on
    'pz-dir': ({ v }) => { d.settings.flip = v; save(); UI.go(one ? setupUrl : `${listUrl}&guide=1&step=${step + 1}&e=1`); },
    'pz-skipmark': () => UI.go(`${listUrl}&guide=1&step=${STEPS().indexOf('layout') + 1}`),
    'pz-edge': () => {
      const E = edgeOf(), c = T.coverOf(d);
      if (sub === 1) { d.st.edge = { r: Math.min(c.w - c.x, roundHalf(wk.x + 0.4)) }; }
      if (sub === 2) E.l = Math.max(-c.x, roundHalf(wk.x - 0.4));
      if (sub === 3) E.b = Math.min(c.d, roundHalf(wk.y + 0.4));
      save(); UI.haptic('success'); sub += 1; history.replaceState(null, '', location.search.replace(/&e=\d/, '') + `&e=${sub}`); render();
    },
    'pz-edgeagain': () => { d.st.edge = {}; wk.x = 0; wk.y = 2.5; save(); UI.go(`${listUrl}&guide=1&step=${step}&e=1${one ? `&one=1&m0=${UI.param('m0') || ''}` : ''}`); },
    'pz-edgeok': () => { applyEdges(); d.st.edge = {}; save(); UI.go(one ? setupUrl : `${listUrl}&guide=1&step=${step + 1}`); },
    'pz-view': ({ v }) => { d.settings.homeView = v; save(); render(); },
    'pz-learn': () => {
      if (d.st.learnUntil) return;
      UI.confirm({ title: 'Is the room empty?', text: 'Nobody inside, no pets, nothing moving — for half a minute.', ok: 'Start', danger: false, onOk: () => {
        d.st.learnUntil = Date.now() + LEARN_S * 1000; save(); render();
        clearInterval(learnT); learnT = setInterval(() => {
          if (Date.now() < d.st.learnUntil) { render(); return; }
          clearInterval(learnT); d.st.learnUntil = 0; d.st.learned = Date.now(); const before = d.zones.length; T.learnFan(d); d.st.learnFound = d.zones.length > before; save();
          UI.haptic('success'); history.replaceState(null, '', `${location.search}&learned=1`); render();
        }, 1000);
      } });
    },
    'pz-learndone': () => UI.go(one ? setupUrl : back),
    'pz-back': () => UI.go(back),
    'pz-next': () => { if (step < STEPS().length) UI.go(`${listUrl}&guide=1&step=${step + 1}${STEPS()[step] === 'edges' ? '&e=1' : ''}`); },
    'pz-finish': () => { d.setupDone = true; save(); UI.go(back); UI.toast('The room is set up'); },
    'pz-done1': () => UI.go(setupUrl),
    'pz-again': () => { d.st.pickedMount = false; save(); UI.go(`${listUrl}&guide=1&step=1`); },
  });
  render();
})();
