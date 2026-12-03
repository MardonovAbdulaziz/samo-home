/* ==========================================================================
   Variant "steppers" (dist/samo-home-steppers.html) — a control row under the name on Home tiles, like the
   Home Assistant tiles. Loaded only by tools/bundle.py --edition steppers; the main build never sees it.
   The row is always there, on or off (user, 2026-12-03: “big tiles must not change height when turned off”), so
   switching a device never shifts the grid. Off: the thermostat's row is dimmed and − / + are disabled (turn it on
   to change it, as on its page); the light's slider is hidden and the name + status slide down into its place
   (user: “off — no slider, move the text down”). Offline = the same, inert.
   - Thermostat (js/devices/thermostat.js): − 21.5 °C +. A set temperature is an exact number in 0.5 °C steps,
     so it gets buttons.  homeTiles() returns  step: { open, value, down, up, what }.
   - Dimmable light: a brightness SLIDER (user, 2026-12-03: “lamps need a slider, not plus / minus”). Brightness is
     a feel, not a number — you slide until the room looks right. homeTiles() returns  slider: { open, v, what }.
     The % stays in the status line (“On · 70%”) and rolls while you slide.
     Touch rules on a scrolling Home page:
       · the slider waits for the finger's intent: sideways (> 6 px, more sideways than up / down) = it slides;
         up / down = the page scrolls and the brightness is left alone (touch-action: pan-y)
       · a short tap on the bar jumps to that point (HA, iOS)
       · it follows the finger 1:1 (absolute: the fill edge sits under the finger), a haptic tick every 10 %
       · release = saved; a scroll that takes over mid-way (pointercancel) puts the old value back
       · keyboard: ← → 5 %
   Both send data-action="tile-cmd" (c = up / down / br:NN), which Home and Room already route to tileCmd().
   ========================================================================== */
(() => {
  /* ---------- Light: brightness slider on the tile ---------- */
  const L = Devices.light, baseTiles = L.homeTiles;
  const dims = (d) => d.features.includes('brightness');
  L.homeTiles = (d) => baseTiles(d).map((t) => {
    const c = d.channels[t.ch], ok = d.online && c.pw !== false;
    if (!dims(d)) return t;
    return Object.assign({}, t, { slider: { open: ok && !!c.on, live: ok, v: c.br, what: 'Brightness' } });
  });
  L.tileCmd = (d, i, cmd) => {
    const c = d.channels[i], m = /^br:(\d+)$/.exec(cmd || '');
    if (!m || !d.online || c.pw === false || !dims(d)) return;
    c.br = Math.max(1, Math.min(100, +m[1])); c.on = true;
    if (c.fx && (c.fx.name === 'sunrise' || c.fx.name === 'sunset')) c.fx = null;   // you took over the fade
  };

  /* ---------- The tile ---------- */
  const base = homeTileHTML;
  const TS_IC = 'style="width:16px;height:16px"';   // icon() writes its own 24 px inline size — the tile's − / + are 16 (user: smaller)
  // live = it takes input; lit = it shows a value (an off light's slider is live but empty)
  const rowWrap = (live, lit, inner) => `<div class="tile-step${lit ? '' : ' is-off'}"${live ? '' : ' inert'}><div class="tile-step-in">${inner}</div></div>`;
  // eslint-disable-next-line no-global-assign
  homeTileHTML = function (d, t) {
    let h = base(d, t);
    const s = t.step, sl = t.slider; if (!s && !sl) return h;
    const live = !t.offline && !!(s || sl).open, lit = live, name = UI.esc(t.name), off = live ? '' : ' tabindex="-1"';
    h = h.replace('class="tile ', `class="tile has-step${lit ? ' step-open' : ''}${sl && !lit ? ' row-hidden' : ''} `);
    const row = s ? rowWrap(live, lit, `<div class="tile-step-bar">
      <button class="ts-btn" data-action="tile-cmd" data-id="${d.id}" data-ch="${t.ch}" data-c="down" aria-label="Lower ${s.what} of ${name}"${s.down && live ? '' : ' aria-disabled="true"'}${off}>${icon('minus', 'icon', TS_IC)}</button>
      <span class="ts-val" data-num>${UI.esc(s.value)}</span>
      <button class="ts-btn" data-action="tile-cmd" data-id="${d.id}" data-ch="${t.ch}" data-c="up" aria-label="Raise ${s.what} of ${name}"${s.up && live ? '' : ' aria-disabled="true"'}${off}>${icon('plus', 'icon', TS_IC)}</button>
    </div>`)
      : rowWrap(live, lit, `<div class="tile-slider" role="slider" tabindex="${live ? 0 : -1}" aria-label="${sl.what} of ${name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lit ? sl.v : 0}" aria-valuetext="${lit ? sl.v + '%' : 'Off'}"
        data-action="tile-cmd" data-id="${d.id}" data-ch="${t.ch}" data-c="br:${sl.v}" style="--v:${sl.v / 100}"><i class="tsl-fill"></i></div>`);
    const i = h.lastIndexOf('</div>');
    return h.slice(0, i) + row + h.slice(i);
  };

  /* ---------- Slider gesture (document level: Home and Room re-render the tiles, the listeners stay) ---------- */
  const clamp = (v) => Math.max(1, Math.min(100, v));
  const chOf = (el) => { const d = Store.device(el.dataset.id); return d && d.channels ? { d, c: d.channels[+el.dataset.ch] } : null; };
  // write the value without saving: a re-render during the drag (a heating thermostat re-renders Home every second)
  // draws the same value, so nothing jumps back
  // on = false only when a cancelled slide puts an off light back
  function show(el, v, x, on = true) {
    x.c.br = v; x.c.on = on;
    el.style.setProperty('--v', v / 100); el.setAttribute('aria-valuenow', on ? v : 0); el.setAttribute('aria-valuetext', on ? v + '%' : 'Off');
    const row = el.closest('.tile-step'); if (row) row.classList.toggle('is-off', !on);
    const tile = el.closest('.tile'), st = tile && tile.querySelector('.tile-status > [data-num]');
    if (st) UI.setNum(st, on ? `On · ${v}%` : 'Off');
  }
  // release: send it through tile-cmd (Home / Room save + render). A synthetic click is the only way in; real clicks
  // on the bar are swallowed below so a tap never also opens the device.
  function commit(el, v) { el.dataset.c = 'br:' + v; el.click(); }
  document.addEventListener('click', (e) => { if (e.isTrusted && e.target.closest && e.target.closest('.tile-slider')) { e.stopPropagation(); e.preventDefault(); } }, true);

  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest('.tile-slider'); if (!el || e.button > 0) return;
    const x = chOf(el); if (!x) return;
    const from = x.c.br, wasOn = !!x.c.on, x0 = e.clientX, y0 = e.clientY, t0 = performance.now(), id = e.pointerId;
    let mode = e.pointerType === 'mouse' ? 'drag' : 'wait', band = Math.floor(from / 10);
    const at = (ev) => { const r = el.getBoundingClientRect(); return clamp(Math.round(((ev.clientX - r.left - 16) / (r.width - 32)) * 100)); };   // the handle travels 16 px … width − 16 px (the fill is a pill)
    const tick = (v) => { const b = Math.floor(v / 10); if (b !== band) { band = b; UI.haptic(v <= 1 || v >= 100 ? 'light' : 'selection'); } };
    const start = () => { mode = 'drag'; el.classList.add('dragging'); try { el.setPointerCapture(id); } catch (err) { /* ignore */ } };
    if (mode === 'drag') { e.preventDefault(); start(); const v = at(e); show(el, v, x); tick(v); }   // mouse: no scroll to wait for — a click jumps, a drag follows
    const move = (ev) => {
      if (ev.pointerId !== id) return;
      if (mode === 'wait') {
        const dx = Math.abs(ev.clientX - x0), dy = Math.abs(ev.clientY - y0);
        if (dy > 6 && dy >= dx) return end(null, true);   // a scroll: leave it to the page
        if (dx > 6 && dx > dy) start(); else return;
      }
      const v = at(ev); show(el, v, x); tick(v);
    };
    const end = (ev, cancel) => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', cx);
      el.classList.remove('dragging');
      if (cancel) { if (mode === 'drag') show(el, from, x, wasOn); return; }
      if (mode === 'wait') { if (performance.now() - t0 > 500) return; const v = at(ev); el.classList.add('jump'); setTimeout(() => el.classList.remove('jump'), 260); show(el, v, x); UI.haptic('selection'); return commit(el, v); }   // a tap: jump there
      commit(el, x.c.br);
    };
    const up = (ev) => { if (ev.pointerId === id) end(ev, false); };
    const cx = (ev) => { if (ev.pointerId === id) end(ev, true); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', cx);
  });
  document.addEventListener('keydown', (e) => {
    const el = e.target.closest && e.target.closest('.tile-slider'); if (!el) return;
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!dir) return;
    e.preventDefault(); const x = chOf(el); if (!x) return;
    const v = clamp((x.c.on ? x.c.br : 0) + dir * 5); show(el, v, x); commit(el, v);
    requestAnimationFrame(() => { const n = document.querySelector(`.tile-slider[data-id="${el.dataset.id}"][data-ch="${el.dataset.ch}"]`); if (n) n.focus(); });
  });
})();
