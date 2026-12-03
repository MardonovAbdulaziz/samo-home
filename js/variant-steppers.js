/* ==========================================================================
   Variant "steppers" (dist/samo-home-steppers.html) — Home tiles with − value + under the name, like the
   Home Assistant climate tiles. Loaded only by tools/bundle.py --edition steppers; the main build never sees it.
   - A tile gets the row when its device returns  step: { open, value, down, up, what }  from homeTiles().
     open = the device is on: the row slides open under the name after you turn it on and closes when you turn it off.
   - Thermostat (js/devices/thermostat.js): − 21.5 °C +, 0.5 °C steps.
   - Light: − 70 % +, 10 % steps, for lights that dim. The status line then says just “On” (the % is in the row).
   The buttons are data-action="tile-cmd" (c = up / down), which Home and Room already send to the device's tileCmd().
   ========================================================================== */
(() => {
  /* ---------- Light: brightness on the tile ---------- */
  const L = Devices.light, baseTiles = L.homeTiles;
  const dims = (d) => d.features.includes('brightness');
  const down = (b) => (b <= 10 ? 1 : Math.ceil(b / 10) * 10 - 10), up = (b) => Math.min(100, Math.floor(b / 10) * 10 + 10);
  L.homeTiles = (d) => baseTiles(d).map((t) => {
    const c = d.channels[t.ch], ok = d.online && c.pw !== false;
    if (!dims(d) || !ok) return t;
    const open = !!c.on;
    return Object.assign({}, t, {
      status: open && /^On · \d+%$/.test(t.status) ? 'On' : t.status,
      step: { open, value: `${c.br} %`, down: c.br > 1, up: c.br < 100, what: 'brightness' },
    });
  });
  L.tileCmd = (d, i, cmd) => {
    const c = d.channels[i];
    if (!d.online || c.pw === false || !c.on || !dims(d)) return;
    c.br = cmd === 'up' ? up(c.br) : down(c.br);
    if (c.fx && (c.fx.name === 'sunrise' || c.fx.name === 'sunset')) c.fx = null;   // you took over the fade
  };

  /* ---------- The tile ---------- */
  const base = homeTileHTML;
  // eslint-disable-next-line no-global-assign
  homeTileHTML = function (d, t) {
    let h = base(d, t);
    const s = t.step; if (!s) return h;
    const open = !!(s.open && !t.offline), name = UI.esc(t.name), off = open ? '' : ' tabindex="-1"';
    h = h.replace('class="tile ', `class="tile has-step${open ? ' step-open' : ''} `);
    const row = `<div class="tile-step"${open ? '' : ' aria-hidden="true" inert'}><div class="tile-step-in"><div class="tile-step-bar">
      <button class="ts-btn" data-action="tile-cmd" data-id="${d.id}" data-ch="${t.ch}" data-c="down" aria-label="Lower ${s.what} of ${name}"${s.down ? '' : ' aria-disabled="true"'}${off}>${icon('minus', 'icon')}</button>
      <span class="ts-val" data-num>${UI.esc(s.value)}</span>
      <button class="ts-btn" data-action="tile-cmd" data-id="${d.id}" data-ch="${t.ch}" data-c="up" aria-label="Raise ${s.what} of ${name}"${s.up ? '' : ' aria-disabled="true"'}${off}>${icon('plus', 'icon')}</button>
    </div></div></div>`;
    const i = h.lastIndexOf('</div>');
    return h.slice(0, i) + row + h.slice(i);
  };
})();
