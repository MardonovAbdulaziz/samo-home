/* Variant "steppers" (dist/samo-home-steppers.html): − value + on Home tiles once the device is on.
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
    return { open: t.classList.contains('step-open'), has: !!t.querySelector('.tile-step'), val: (t.querySelector('.ts-val') || {}).textContent, status: t.querySelector('.tile-status').textContent.trim(), h: Math.round(t.getBoundingClientRect().height), sh: Math.round((t.querySelector('.tile-step') || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect().height), on: t.classList.contains('on') }; }, name);
  const tap = (name, sel) => ev(([n, s]) => [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === n).querySelector(s).click(), [name, sel]);
  await shot('home');

  let t = await tile('Floor heating');
  ok('thermostat on → row open with the set temperature', t && t.open && t.val === '24.0 °C' && /^(Heating|On) · \d+\.\d °C$/.test(t.status), JSON.stringify(t));
  await tap('Floor heating', '[data-c="up"]'); await sl(400); t = await tile('Floor heating');
  ok('+ → 24.5 °C, page did not navigate', t.val === '24.5 °C' && (await ev(() => window.__ROUTE.page)) === 'index.html', JSON.stringify(t));
  await tap('Floor heating', '[data-c="down"]'); await tap('Floor heating', '[data-c="down"]'); await sl(400); t = await tile('Floor heating');
  ok('− − → 23.5 °C', t.val === '23.5 °C', t.val);

  t = await tile('Kitchen radiator');
  ok('thermostat off → row closed (in the DOM, 0 px high)', t.has && !t.open && t.sh === 0, JSON.stringify(t));
  const h0 = t.sh; await tap('Kitchen radiator', '.tile-power'); await sl(600); t = await tile('Kitchen radiator');
  ok('turn it on → row opens (46 px)', t.open && t.sh === 46 && t.val === '21.5 °C', JSON.stringify(t));
  await shot('home-kitchen-on');
  await tap('Kitchen radiator', '.tile-power'); await sl(600); t = await tile('Kitchen radiator');
  ok('turn it off → row closes again', !t.open && t.sh === 0, JSON.stringify(t));

  t = await tile('Living room lamp');
  ok('dimmable light on → − 70 % +, status just “On”', t.open && t.val === '70 %' && t.status === 'On', JSON.stringify(t));
  await tap('Living room lamp', '[data-c="down"]'); await sl(400); t = await tile('Living room lamp');
  ok('light − → 60 %', t.val === '60 %', t.val);
  t = await tile('Kitchen light');
  ok('light at 100 % → + is disabled', t.val === '100 %' && await ev(() => [...document.querySelectorAll('.tile')].find((x) => x.querySelector('.tile-name').textContent.trim() === 'Kitchen light').querySelector('[data-c="up"]').getAttribute('aria-disabled') === 'true'), JSON.stringify(t));
  t = await tile('Bedside lamp');
  ok('light off → row closed', t.has && !t.open && t.status === 'Off', JSON.stringify(t));
  await tap('Bedside lamp', '.tile-power'); await sl(500); t = await tile('Bedside lamp');
  ok('turn the light on → row opens', t.open && t.status === 'On', JSON.stringify(t));
  t = await tile('Hall light r');
  ok('plain relay light → no row', t && !t.has, JSON.stringify(t));
  t = await tile('Curtain');
  ok('curtain → no row', t && !t.has, JSON.stringify(t));
  const closedFocus = await ev(() => [...document.querySelectorAll('.tile:not(.step-open) .ts-btn')].every((x) => x.tabIndex === -1));
  ok('closed rows are not focusable', closedFocus);
  await shot('home-after');

  // device page, settings, room
  const id = await ev(() => Store.state.devices.find((d) => d.name === 'Bedroom radiator').id);
  await go(`device.html?id=${id}`); await shot('device');
  const dv = await ev(() => ({ label: document.querySelector('.power-toggle .label').textContent, temp: document.querySelector('.ir-temp b').textContent, modes: [...document.querySelectorAll('.segmented button')].map((x) => x.textContent).join(',') }));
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
