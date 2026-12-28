/* Home top row: a sensor that measures several things (temperature + humidity, an air monitor …) shows each
   reading as its own chip, and the user picks which ones (Figma "Home · top row" 7496:76429, user 2026-12-28).
   + on such a sensor opens "what to show" (a stacked sheet, × goes back to the list), a tap on its row in
   "In the top row" opens it again to change the choice. Old saved rows ('dev:<id>') become its first reading.
   node tools/checks/top-row-readings.js */
const p = require(process.env.PUPPETEER || 'puppeteer-core'); const sl = (ms) => new Promise(r => setTimeout(r, ms));
const results = []; const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
(async () => {
  const b = await p.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844 });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const root = 'file://' + require('path').resolve(__dirname, '../..') + '/';
  const go = async (u) => { await pg.goto(root + u); await sl(700); };
  const ev = (f, ...a) => pg.evaluate(f, ...a);
  const click = async (sel) => { await ev((s) => document.querySelector(s).click(), sel); await sl(450); };
  const chips = () => ev(() => [...document.querySelectorAll('.chips-row .quick-chip:not(.row-edit) b')].map((x) => x.textContent));
  await go('index.html'); await ev(() => localStorage.clear()); await go('index.html');
  const cid = await ev(() => Store.state.devices.find((d) => d.type === 'climate').id);
  ok('old saved key dev:<id> → its first reading', (await ev(() => Store.state.topRow)).includes(`dev:${cid}:t`), JSON.stringify(await ev(() => Store.state.topRow)));
  ok('the row shows Temperature', (await chips()).includes('Temperature'), (await chips()).join(' | '));
  ok('the temperature chip uses the Figma icon', await ev((id) => !!document.querySelector(`[data-key="qc-${id}-t"] svg`), cid));
  await click('[data-action="row-edit"]');
  ok('In the top row: one row per reading, tap opens the picker', await ev((id) => !!document.querySelector(`.tr-row[data-k="dev:${id}:t"] .tr-open[data-action="tr-pick"]`), cid));
  ok('More: the sensor is not offered again while one reading is in', await ev((id) => !document.querySelector(`.tr-row[data-k="dev:${id}"]`), cid));
  // edit: tap the Temperature row → tick Humidity → Done
  await click(`.tr-row[data-k="dev:${cid}:t"] .tr-open`);
  ok('the picker opens stacked over the list', await ev(() => document.querySelectorAll('.sheet.open, .sheet2.open, [class*="sheet"].open').length >= 1 && !!document.querySelector('[data-action="trp-tick"]')));
  ok('picker lists Temperature (ticked) and Humidity', await ev(() => { const o = [...document.querySelectorAll('[data-action="trp-tick"]')]; return o.length >= 2 && o[0].getAttribute('aria-checked') === 'true' && o[1].getAttribute('aria-checked') === 'false'; }));
  ok('picker button says Done', await ev(() => document.querySelector('[data-action="trp-ok"]').textContent.trim() === 'Done'));
  await click('[data-action="trp-tick"][data-v="h"]'); await click('[data-action="trp-ok"]');
  ok('Humidity is its own chip, next to Temperature', JSON.stringify((await ev(() => Store.state.topRow)).filter((k) => k.startsWith(`dev:${cid}:`))) === JSON.stringify([`dev:${cid}:t`, `dev:${cid}:h`]), JSON.stringify(await ev(() => Store.state.topRow)));
  ok('…and on Home', (await chips()).includes('Humidity'), (await chips()).join(' | '));
  ok('the list sheet is still open after Done', await ev(() => !!document.querySelector('[data-tr="on"]')));
  // untick all → the button is off
  await click(`.tr-row[data-k="dev:${cid}:h"] .tr-open`);
  await click('[data-action="trp-tick"][data-v="t"]'); await click('[data-action="trp-tick"][data-v="h"]');
  ok('nothing ticked → Done is disabled', await ev(() => document.querySelector('[data-action="trp-ok"]').disabled));
  await click('[data-action="sub-close"]');
  ok('× goes back to the list and changes nothing', (await ev(() => Store.state.topRow)).filter((k) => k.startsWith(`dev:${cid}:`)).length === 2 && await ev(() => !!document.querySelector('[data-tr="on"]')));
  // remove both with − → the sensor is back in More as one row; + opens the picker with Add
  await click(`.tr-row[data-k="dev:${cid}:t"] [data-action="tr-remove"]`); await click(`.tr-row[data-k="dev:${cid}:h"] [data-action="tr-remove"]`);
  ok('More: the sensor is one row again', await ev((id) => !!document.querySelector(`.tr-row[data-k="dev:${id}"] [data-action="tr-pick"]`), cid));
  await click(`.tr-row[data-k="dev:${cid}"] .tr-btn`);
  ok('+ opens the picker: first reading ticked, button Add', await ev(() => document.querySelector('[data-action="trp-tick"]').getAttribute('aria-checked') === 'true' && document.querySelector('[data-action="trp-ok"]').textContent.trim() === 'Add'));
  await click('[data-action="trp-tick"][data-v="h"]'); await click('[data-action="trp-tick"][data-v="t"]'); await click('[data-action="trp-ok"]');
  ok('only Humidity added', JSON.stringify((await ev(() => Store.state.topRow)).filter((k) => k.startsWith(`dev:${cid}:`))) === JSON.stringify([`dev:${cid}:h`]));
  // an air monitor with several readings gets the same picker
  const aid = await ev(() => (Store.state.devices.find((d) => d.type === 'air') || {}).id);
  if (aid) ok('air monitor: + opens the picker too', await ev((id) => DeviceAPI(Store.device(id)).readings().length < 2 || !!document.querySelector(`.tr-row[data-k="dev:${id}"] [data-action="tr-pick"]`), aid));
  await click('[data-action="sheet-close"]');
  await pg.screenshot({ path: require('path').resolve(__dirname, '../../top-row-readings.png') });
  ok('no page errors', !errs.length, errs.join(' / '));
  console.log(results.join('\n')); console.log(`${results.filter((r) => r.startsWith('PASS')).length} PASS, ${results.filter((r) => r.startsWith('FAIL')).length} FAIL`);
  await b.close();
})();
