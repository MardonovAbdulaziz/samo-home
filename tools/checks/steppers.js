/* Variant "steppers" (dist/samo-home-steppers.html): − value + / brightness slider on Home tiles, shown on and off (one tile height).
   Thermostat: 0.5 °C steps; dimmable light: 10 % steps; plain relays / curtains: no row. Also opens the thermostat
   device page, its settings and a room page, and saves screenshots next to this file's scratch dir (SHOTS=dir).
   python3 tools/bundle.py --edition steppers && node tools/checks/steppers.js */
const p = require(process.env.PUPPETEER || 'puppeteer-core'); const sl = (ms) => new Promise(r => setTimeout(r, ms));
const path = require('path'); const results = []; const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
const SHOTS = process.env.SHOTS || '';
(async () => {
  const b = await p.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const F = 'file://' + path.resolve(__dirname, '../../dist/samo-home-steppers.html'); const ev = (f, ...a) => pg.evaluate(f, ...a);
  const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const go = async (route) => { await pg.goto(F + '#/' + route); await pg.reload(); await sl(700); };
  await pg.goto(F); await ev(() => { localStorage.clear(); window.name = ''; }); await go('index.html');
  const tile = (name) => ev((n) => { const t = [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === n); if (!t) return null;
    return { open: t.classList.contains('step-open'), has: !!t.querySelector('.tile-step'), val: (t.querySelector('.ts-val') || {}).textContent, status: t.querySelector('.tile-status').textContent.trim(), h: Math.round(t.getBoundingClientRect().height), sh: Math.round((t.querySelector('.tile-step') || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect().height), on: t.classList.contains('on'), dim: !!t.querySelector('.tile-step.is-off'), hid: t.classList.contains('row-hidden'), vis: getComputedStyle(t.querySelector('.tile-step') || t).visibility, ny: Math.round(t.querySelector('.tile-status').getBoundingClientRect().bottom - t.getBoundingClientRect().bottom) }; }, name);
  const tap = (name, sel) => ev(([n, s]) => [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === n).querySelector(s).click(), [name, sel]);
  await shot('home');

  // masonry: every tile keeps its own height, 10 px between tiles in a column, no overlaps, all kinds in one group
  const mz = () => ev(() => {
    const g = document.querySelector('.tile-grid[data-key="rg-r-living"]'), T = [...g.children].map((e) => { const r = e.getBoundingClientRect(); return { n: (e.querySelector('.tile-name') || e).textContent.trim(), x: Math.round(r.left), y: r.top, b: r.bottom, h: r.height, nat: e.scrollHeight }; });
    const cols = {}; T.forEach((t) => (cols[t.x] = cols[t.x] || []).push(t));
    const gaps = Object.values(cols).flatMap((c) => c.sort((a, b) => a.y - b.y).slice(1).map((t, i) => Math.round(t.y - c[i].b)));
    const over = T.some((a, i) => T.some((b, j) => i < j && a.x === b.x && a.y < b.b - 1 && b.y < a.b - 1));
    return { n: T.length, cols: Object.keys(cols).length, gaps: [...new Set(gaps)], over, kinds: new Set(Store.state.devices.filter((d) => d.roomId === 'r-living').map((d) => d.type)).size, hall: Math.round(T.find((t) => t.n === 'Hall light').h) };
  });
  let m = await mz();
  ok('one group with every kind (≥ 7 device types)', m.kinds >= 7 && m.n >= 15, JSON.stringify(m));
  ok('masonry: 2 columns, 10 px between tiles, no overlaps', m.cols === 2 && m.gaps.length === 1 && m.gaps[0] === 10 && !m.over, JSON.stringify(m));
  ok('masonry: a tile without a row is not stretched next to a tall one', m.hall < 115, JSON.stringify(m));

  let t = await tile('Floor heating');
  ok('thermostat on → row open with the set temperature', t && t.open && t.val === '24.0 °C' && /^(Heating|On) · \d+\.\d °C$/.test(t.status), JSON.stringify(t));
  await tap('Floor heating', '[data-c="up"]'); await sl(400); t = await tile('Floor heating');
  ok('+ → 24.5 °C, page did not navigate', t.val === '24.5 °C' && (await ev(() => window.__ROUTE.page)) === 'index.html', JSON.stringify(t));
  await tap('Floor heating', '[data-c="down"]'); await tap('Floor heating', '[data-c="down"]'); await sl(400); t = await tile('Floor heating');
  ok('− − → 23.5 °C', t.val === '23.5 °C', t.val);

  t = await tile('Kitchen radiator');
  ok('thermostat off → row still shown (42 px), dimmed, − / + disabled', t.has && !t.open && t.dim && t.sh === 42 && t.val === '21.5 °C' && (await ev(() => [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === 'Kitchen radiator').querySelectorAll('.ts-btn[aria-disabled="true"]').length)) === 2, JSON.stringify(t));
  const h0 = t.h; await tap('Kitchen radiator', '.tile-power'); await sl(600); t = await tile('Kitchen radiator');
  m = await mz(); ok('masonry after a row opened: still 10 px gaps, no overlaps', m.gaps.length === 1 && m.gaps[0] === 10 && !m.over, JSON.stringify(m));
  ok('turn it on → same tile height, row live', t.open && !t.dim && t.h === h0 && t.val === '21.5 °C', JSON.stringify([h0, t]));
  await shot('home-kitchen-on');
  await tap('Kitchen radiator', '.tile-power'); await sl(600); t = await tile('Kitchen radiator');
  ok('turn it off → same height again, row dimmed', !t.open && t.dim && t.h === h0, JSON.stringify([h0, t]));

  // lights: a brightness slider, not − / +
  const br = (n) => ev((nm) => { const d = Store.state.devices.find((x) => x.type === 'light' && x.channels.some((c, i) => (x.channels.length > 1 ? c.name : x.name) === nm)); const c = d.channels.find((c) => (d.channels.length > 1 ? c.name : d.name) === nm); return { br: c.on ? c.br : 0, saved: JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('samo-home:')))).devices.find((x) => x.id === d.id).channels.find((q) => q.name === c.name).br }; }, n);
  const box = (n) => ev((nm) => { const t = [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === nm); const r = t.querySelector('.tile-slider').getBoundingClientRect(); return { x: r.left + 16, y: r.top, w: r.width - 32, h: r.height }; }, n);   // the handle's track
  const sinfo = (n) => ev((nm) => { const t = [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === nm); const s = t.querySelector('.tile-slider'); return s && { now: s.getAttribute('aria-valuenow'), fill: Math.round((s.querySelector('.tsl-fill').getBoundingClientRect().width - 32) / (s.getBoundingClientRect().width - 32) * 100), steppers: t.querySelectorAll('.ts-btn').length }; }, n);
  ok('slider is styled (32 px pill)', await ev(() => { const e = document.querySelector('.tile.step-open .tile-slider'); return !!e && Math.round(e.getBoundingClientRect().height) === 32; }));
  t = await tile('Living room lamp');
  let si = await sinfo('Living room lamp');
  ok('dimmable light on → a slider (no − / +), fill 70 %, status “On · 70%”', t.open && si && si.now === '70' && Math.abs(si.fill - 70) <= 1 && !si.steppers && t.status === 'On · 70%', JSON.stringify([t, si]));
  await ev(() => scrollTo(0, 0));
  let bx = await box('Living room lamp');
  await pg.mouse.move(bx.x + bx.w * 0.7, bx.y + bx.h / 2); await pg.mouse.down();
  for (let k = 1; k <= 8; k++) { await pg.mouse.move(bx.x + bx.w * (0.7 - k * 0.05), bx.y + bx.h / 2); await sl(16); }
  await pg.mouse.up(); await sl(500);
  let b1 = await br('Living room lamp');
  ok('mouse drag 70 % → 30 %: follows, saved, stays on Home', Math.abs(b1.br - 30) <= 2 && b1.saved === b1.br && (await ev(() => window.__ROUTE.page)) === 'index.html', JSON.stringify(b1));
  bx = await box('Living room lamp');
  await pg.mouse.click(bx.x + bx.w * 0.9, bx.y + bx.h / 2); await sl(500);
  b1 = await br('Living room lamp');
  ok('a click on the bar jumps to 90 %, does not open the device', Math.abs(b1.br - 90) <= 2 && b1.saved === b1.br && (await ev(() => window.__ROUTE.page)) === 'index.html', JSON.stringify(b1));
  if (pg.touchscreen && pg.touchscreen.touchStart) {   // Chrome only (the WebKit shim has no touch moves)
    const tp = await b.newPage(); await tp.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    tp.on('pageerror', (e) => errs.push(e.message));
    await tp.goto(F + '#/index.html'); await tp.reload(); await sl(700);
    const B = (n) => tp.evaluate((nm) => { const t = [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === nm); const r = t.querySelector('.tile-slider').getBoundingClientRect(); return { x: r.left + 16, y: r.top, w: r.width - 32, h: r.height }; }, n);
    const BR = (n) => tp.evaluate((nm) => Store.state.devices.find((x) => x.name === nm).channels[0].br, n);
    let q = await B('Living room lamp'); const before = await BR('Living room lamp');
    // a vertical swipe that starts on the slider = scroll, brightness untouched
    await tp.touchscreen.touchStart(q.x + q.w * 0.5, q.y + q.h / 2);
    for (let k = 1; k <= 8; k++) { await tp.touchscreen.touchMove(q.x + q.w * 0.5 + k, q.y + q.h / 2 - k * 14); await sl(16); }
    await tp.touchscreen.touchEnd(); await sl(500);
    ok('touch: up / down swipe on the slider leaves brightness alone', (await BR('Living room lamp')) === before, `${before} → ${await BR('Living room lamp')}`);
    await tp.evaluate(() => scrollTo(0, 0)); await sl(200); q = await B('Living room lamp');
    await tp.touchscreen.touchStart(q.x + q.w * 0.9, q.y + q.h / 2);
    for (let k = 1; k <= 10; k++) { await tp.touchscreen.touchMove(q.x + q.w * (0.9 - k * 0.05), q.y + q.h / 2 + (k % 2)); await sl(16); }
    await tp.touchscreen.touchEnd(); await sl(500);
    const after = await BR('Living room lamp');
    ok('touch: sideways drag 90 % → 40 %', Math.abs(after - 40) <= 3 && (await tp.evaluate(() => window.__ROUTE.page)) === 'index.html', `${before} → ${after}`);
    q = await B('Wall lights'); await tp.touchscreen.tap(q.x + q.w * 0.25, q.y + q.h / 2); await sl(500);
    ok('touch: a tap jumps (Wall lights → 25 %), does not open the device', Math.abs((await tp.evaluate(() => Store.state.devices.find((x) => x.name === 'Ceiling').channels[1].br)) - 25) <= 2 && (await tp.evaluate(() => window.__ROUTE.page)) === 'index.html');
    await tp.close(); await go('index.html');
  }
  si = await sinfo('Kitchen light');
  ok('light at 100 % → full fill', si.now === '100' && si.fill >= 99, JSON.stringify(si));
  t = await tile('Bedside lamp');
  ok('light off → no slider (hidden, inert), text moved down to the bottom', t.has && t.hid && t.vis === 'hidden' && t.status === 'Off' && t.ny >= -24 && (await ev(() => [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === 'Bedside lamp').querySelector('.tile-step').inert)), JSON.stringify(t));
  const hb = t.h;
  await tap('Bedside lamp', '.tile-power'); await sl(600); t = await tile('Bedside lamp');
  ok('turn the light on → slider shows, same height', t.on && !t.hid && t.vis === 'visible' && t.h === hb && /^On · \d+%$/.test(t.status), JSON.stringify([hb, t]));
  await tap('Bedside lamp', '.tile-power'); await sl(600); t = await tile('Bedside lamp');
  ok('turn it off → slider hidden again, same height', !t.on && t.hid && t.h === hb, JSON.stringify([hb, t]));
  t = await tile('Hall light');
  ok('plain relay light → no row', t && !t.has, JSON.stringify(t));
  t = await tile('Curtain');
  ok('curtain → no row', t && !t.has, JSON.stringify(t));
  const closedFocus = await ev(() => [...document.querySelectorAll('.tile-step[inert] .ts-btn, .tile-step[inert] .tile-slider')].every((x) => x.tabIndex === -1));
  ok('hidden / off rows are not focusable', closedFocus);
  await shot('home-after');

  // device page, settings, room
  const id = await ev(() => Store.state.devices.find((d) => d.name === 'Bedroom radiator').id);
  await go(`device.html?id=${id}`); await shot('device');
  const dv = await ev(() => ({ label: document.querySelector('.power-toggle .label').textContent, temp: document.querySelector('.ir-temp b').textContent, modes: [...document.querySelectorAll('.segmented button')].map((x) => x.textContent).join(',') }));
  ok('device page: the knob is the power icon (as relay / light)', await ev(() => !!document.querySelector('.power-toggle .knob img.pwr') && !document.querySelector('.power-toggle .knob svg')));
  ok('device page: toggle, 21.0°, modes', /^(Heating|On)$/.test(dv.label) && dv.temp === '21.0°' && dv.modes === 'Manual,Schedule,Eco,Away', JSON.stringify(dv));
  await ev(() => document.querySelector('[data-action="th-t"][data-v="1"]').click()); await sl(300);
  const tgt = () => ev((i) => { const d = Store.device(i); return d.mode + ' ' + (d.mode === 'eco' ? d.settings.temps.eco : d.target); }, id);
  ok('device page + → manual 21.5', (await tgt()) === 'manual 21.5', await tgt());
  await ev(() => document.querySelector('[data-action="th-mode"][data-v="eco"]').click()); await sl(300);
  ok('Eco → 18', (await tgt()) === 'eco 18', await tgt());
  await ev(() => document.querySelector('[data-action="th-sched"]').click()); await sl(500); await shot('schedule');
  ok('schedule sheet opens', await ev(() => !!document.querySelector('.sheet.open')));
  await go(`device-settings.html?id=${id}`); await shot('settings');
  ok('settings page has the thermostat groups', await ev(() => ['Temperatures', 'Thermostat', 'Notifications'].every((g) => [...document.querySelectorAll('.list-header')].some((x) => x.textContent.trim() === g))));
  await go('room.html?id=r-living'); await shot('room');
  ok('room page shows the rows', await ev(() => document.querySelectorAll('.tile.step-open').length >= 2));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(results.join('\n')); console.log(results.some((r) => r.startsWith('FAIL')) ? 'SOME FAILED' : 'ALL PASS');
})();
