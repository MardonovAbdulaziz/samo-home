/* Wave 2 devices (Device Interface 3: 9, 13, 15–19, 21) — the key behaviour of each, in one run:
   door lock (tap to lock, hold to unlock, code by Mum, auto-lock, forced door), valve (open for 15 min ring, leak sensor
   closes it), gas (a little → gas! → Call 104 + steps, gas valve closed), air (stuffy → Moderate + tip), presence (sofa
   zone, leaving → empty), vibration (dryer running → finished; window shaken), meter (overload trips the main switch,
   top up), IR remote (TV OK sends, AC on 24°, brand setup adds a remote). Plus home tiles and no console errors.
   node tools/checks/wave2.js            (Chrome)
   PUPPETEER=tools/checks/webkit-shim.js NODE_PATH=… node tools/checks/wave2.js   (Safari engine) */
const p = require(process.env.PUPPETEER || 'puppeteer-core'); const sl = (ms) => new Promise(r => setTimeout(r, ms));
const results = []; const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
(async () => {
  const b = await p.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => (m.type() === 'error' || m.type() === 'warning') && errs.push(m.text()));
  const root = 'file://' + require('path').resolve(__dirname, '../..') + '/';
  const ev = (f, a) => pg.evaluate(f, a);
  const click = (sel) => ev((s) => { const e = document.querySelector(s); if (!e) throw new Error('missing ' + s); e.click(); }, sel);
  const word = () => ev(() => (document.querySelector('[data-cl="word"]') || {}).textContent);
  const sub = () => ev(() => (document.querySelector('[data-live="sub"]') || {}).textContent);
  const go = async (u) => { await pg.goto(root + u); await sl(350); };
  const dev = (id) => ev((id) => JSON.parse(JSON.stringify(Store.device(id))), id);
  await go('index.html'); await ev(() => localStorage.clear()); await go('index.html');

  // home: all eight are seeded, no console errors
  let s = await ev(() => ['d-lock', 'd-valve', 'd-gas', 'd-air', 'd-presence', 'd-vibration', 'd-meter', 'd-ir'].map((id) => !!document.querySelector(`.tile[data-id="${id}"]`)).join(','));
  ok('Home: lock, valve, gas, air, presence, vibration, meter and IR tiles', s === 'true,true,true,true,true,true,true,true', s);

  // ---- door lock
  await go('device.html?id=d-lock');
  ok('Lock: “Locked”, white', (await word()) === 'Locked' && (await ev(() => getComputedStyle(document.querySelector('[data-cl="word"]')).color)) === 'rgb(255, 255, 255)');
  await click('[data-action="lo-tap"]'); await sl(250);
  ok('Lock: a tap does not unlock (hold to unlock)', (await word()) === 'Locked' && /hold/i.test(await ev(() => (document.querySelector('.toast') || {}).textContent || '')));
  await ev(() => { const e = document.querySelector('.lo-ctl'); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await sl(800); await ev(() => document.querySelector('.lo-ctl').dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
  await sl(2300);
  ok('Lock: press and hold 0.7 s → Unlocked (orange) by You', (await word()) === 'Unlocked' && /Unlocked by You/.test(await sub()), await sub());
  await click('[data-action="lo-tap"]'); await sl(2300);
  ok('Lock: tap → Locking… → Locked', (await word()) === 'Locked');
  await click('[data-action="pp-code"]'); await sl(2300);
  ok('Lock: Mum types her code → “Unlocked by Mum with a code”', /Unlocked by Mum with a code/.test(await sub()), await sub());
  await ev(() => { const d = Store.device('d-lock'); d.st.lockAt = Date.now() - 1; Store.save(); }); await sl(3600);
  ok('Lock: auto-lock locks it again', (await dev('d-lock')).st.bolt === 'locked');
  await click('[data-action="pp-force"]'); await sl(300);
  ok('Lock: forced door → red banner', await ev(() => !!document.querySelector('[data-key="ban-forced"]')));

  // ---- valve + leak sensor
  await go('device.html?id=d-valve');
  const vt = () => ev(() => { const t = document.querySelector('.va-toggle'); return { label: t.querySelector('.label').textContent, on: t.getAttribute('aria-pressed') }; });
  ok('Valve: toggle says “Closed”', (await vt()).label === 'Closed' && (await vt()).on === 'false');
  await click('[data-action="va-timer"]'); await sl(300); await click('[data-action="pk-go"]'); await sl(400);
  s = await ev(() => { const t = document.querySelector('.va-toggle'); return { w: t.querySelector('.label').textContent, on: t.getAttribute('aria-pressed'), row: document.querySelector('[data-live="va-left"]').textContent, left: Math.round((Store.device('d-valve').ch[0].end - Date.now()) / 60000) }; });
  ok('Valve: Open for 15 min → toggle “Open”, the row counts down, 15 min left', /^(Open|Watering)$/.test(s.w) && s.on === 'true' && /left$/.test(s.row) && s.left === 15, JSON.stringify(s));
  await go('device.html?id=d-leak'); await click('[data-action="pp-wet"]'); await sl(300);
  s = await dev('d-valve');
  ok('Leak sensor wet → our hub closes the main water valve', !s.ch[0].open && /leak/.test((s.st.closedBy || {}).why || ''), JSON.stringify(s.st.closedBy));
  await click('[data-action="pp-wet"]'); await sl(200);

  // ---- gas
  await go('device.html?id=d-gas');
  await click('[data-action="pp-little"]'); await sl(300);
  ok('Gas: burner a moment → “A little gas” (orange)', (await word()) === 'A little gas');
  await click('[data-action="pp-leak"]'); await sl(300);
  s = await ev(() => ({ w: document.querySelector('[data-cl="word"]').textContent, call: !!document.querySelector('a[href="tel:104"]'), steps: document.querySelectorAll('.gs-steps > div').length, ban: !!document.querySelector('[data-key="ban-alarm"]') }));
  ok('Gas: pipe leaks → “Gas!”, Call 104, three steps, no duplicate banner', s.w === 'Gas!' && s.call && s.steps === 3 && !s.ban, JSON.stringify(s));
  await click('[data-action="pp-air"]'); await sl(200);

  // ---- air quality
  await go('device.html?id=d-air');
  ok('Air: “Excellent”', (await word()) === 'Excellent');
  await ev(() => { const d = Store.device('d-air'); Object.assign(d.phys, { co2: 1600 }); Object.assign(d.v, { co2: 1600 }); Store.save(); });
  await go('device.html?id=d-air');
  ok('Air: CO2 1600 → “Poor” + “open a window for 10 minutes”', (await word()) === 'Poor' && /open a window/.test(await sub()), await sub());

  // ---- presence: every sensor draws its room as a map (Aqara FP2 study, 2026-12-07)
  const mapState = () => ev(() => (document.querySelector('.pr-map canvas') || {}).dataset?.state || '');
  await go('device.html?id=d-presence'); await sl(600);
  ok('Presence: “Someone here”, the map is drawn', (await word()) === 'Someone here' && /^here\|/.test(await mapState()), await mapState());
  await click('[data-action="pp-leave"]'); await sl(4500);
  ok('Presence: leaves → “Leaving…” with a countdown', (await word()) === 'Leaving…' && /Empty in \d+ s/.test(await sub()), await sub());
  await ev(() => { const d = Store.device('d-presence'); d.st.emptyAt = Date.now() - 1; Store.save(); }); await sl(2200);
  ok('Presence: then “Empty”', (await word()) === 'Empty' && /^none\|/.test(await mapState()), await mapState());
  s = await ev(() => document.querySelector('.screen').textContent);
  ok('Presence: no metres on the page (words instead)', !/\d\s?m\b/.test(s.replace(/\d+ min/g, '')), (s.match(/\d\s?m\b/) || [''])[0]);
  await ev(() => { const sel = document.querySelector('[data-pp="preset"]'); sel.value = 'fp1'; sel.dispatchEvent(new Event('change', { bubbles: true })); }); await sl(300);
  await click('[data-action="pp-in"]'); await sl(4000);
  s = await ev(() => [...document.querySelectorAll('[data-action="pp-go"]')].map((b) => b.textContent));
  ok('Presence prototype (FP1): one “goes to” button per zone', s.join() === 'Sofa,Desk,Door', s.join());
  await click('[data-action="pp-go"]'); await sl(6000);
  s = { sub: await sub(), st: await mapState() };
  ok('Presence (FP1): on the sofa → “At the sofa”, the Sofa zone lights up', /^At the sofa/.test(s.sub) && /\|Sofa$/.test(s.st), JSON.stringify(s));

  // FP2: two people, zone cards, a third comes in, a fall from the ceiling
  await go('device.html?id=d-fp2'); await sl(500);
  s = await ev(() => ({ cards: [...document.querySelectorAll('[data-action="pr-zone"]')].map((c) => [...c.children].map((x) => x.textContent.trim()).join(' ')), st: document.querySelector('.pr-map canvas').dataset.state }));
  ok('FP2: “2 people”, one on the sofa and one in the armchair', (await word()) === '2 people' && s.cards.join('|') === 'Sofa Someone|Armchair Someone' && /^here\|2\|/.test(s.st), JSON.stringify(s));
  await click('[data-action="pp-in"]'); await sl(9000);
  ok('FP2: a third person comes in through the door and sits down → “3 people”', (await word()) === '3 people', await word());
  await click('[data-action="pr-zone"][data-n="1"]'); await sl(600);
  s = await ev(() => ({ title: document.querySelector('.sheet.open .sheet-title, .sheet.open .sheet-big-title')?.textContent, strip: !!document.querySelector('.sheet.open .ct-strip') }));
  ok('FP2: tapping a zone card shows that zone’s day', s.title === 'Sofa' && s.strip, JSON.stringify(s));
  await click('[data-action="sheet-close"]'); await sl(500);
  await ev(() => { const d = Store.device('d-fp2'); d.settings.detectMode = 'fall'; Store.save(); });
  await go('device.html?id=d-fp2');
  await click('[data-action="pp-fall"]'); await sl(700);
  ok('FP2: a fall on a wall sensor is not reported (only from the ceiling) and the page says so', (await word()) !== 'Someone fell' && await ev(() => !!document.querySelector('[data-key="ban-fallmount"]')));
  await ev(() => { const d = Store.device('d-fp2'); d.settings.mount = { at: 'ceiling', h: 2.8 }; d.phys.people.forEach((p) => { p.fall = false; }); d.phys.people[0].fall = true; Store.save(); });
  await go('device.html?id=d-fp2'); await sl(1300);
  s = await ev(() => ({ banner: !!document.querySelector('[data-key="ban-fall"]'), ok: !!document.querySelector('[data-action="pr-fallok"]'), note: Store.state.notes[0].title }));
  ok('FP2 on the ceiling: someone falls → red “Someone fell”, a banner, “They are OK” and a notification', (await word()) === 'Someone fell' && s.banner && s.ok && /someone fell/.test(s.note), JSON.stringify(s));
  await click('[data-action="pr-fallok"]'); await sl(1500);
  ok('FP2: “They are OK” clears the alarm', (await word()) !== 'Someone fell', await word());
  ok('FP2 in fall mode: the device page shows the dots picture, not a map, and no zone cards (like Aqara)', await ev(() => !!document.querySelector('.pr-dots .mo-svg') && !document.querySelector('.pr-map canvas') && !document.querySelector('.pr-zcard')));
  await ev(() => { const d = Store.device('d-fp2'); d.settings.detectMode = 'zones'; d.settings.mount = { at: 'wall', h: 1.8 }; Store.save(); });   // back to zones for the rest

  // Zones and furniture: drag across the map → a new zone page; name chip; Add; Remove
  await go('places.html?id=d-fp2&from=device'); await sl(500);
  s = await ev(() => ({ rows: document.querySelectorAll('.screen .list a.cell').length, tpl: !!document.querySelector('[data-action="pz-tpls"]') }));
  ok('Zones: the list has Sofa, Armchair, Door; the bar at the bottom has Furniture · New zone (no ready-made rooms)', s.rows === 3 && !s.tpl && await ev(() => !!document.querySelector('.footer-cta [data-action="pz-new"]') && !!document.querySelector('.footer-cta [data-action="pz-furn"]')), JSON.stringify(s));
  await click('.footer-cta [data-action="pz-new"]'); await sl(600);
  await click('[data-action="pz-newkind"][data-v="zone"]'); await sl(900);
  s = await ev(() => ({ url: location.href.split('/').pop(), z: Store.device('d-fp2').zones.slice(-1)[0], tips: !!document.querySelector('[data-action="pz-tipok"]') }));
  ok('Zones: New zone → “A place for people” → a new zone page named “Zone 1” (like Aqara), no squares yet + how-to-draw tips the first time', /&new=1/.test(s.url) && s.z.cells.length === 0 && /^Zone \d+$/.test(s.z.name) && s.z.draft && s.tips, JSON.stringify({ url: s.url, n: s.z.cells.length, name: s.z.name, tips: s.tips }));
  await click('[data-action="pz-tipoff"]'); await sl(150); await click('[data-action="pz-tipok"]'); await sl(400);
  ok('Zones: “Don\'t show this again” + OK keeps the tips away', await ev(() => Store.state.zoneTipsOff === true));
  await go('places.html?id=d-fp2&from=device'); await sl(300);
  const box = await ev(() => { const r = document.getElementById('prMap').getBoundingClientRect(); return { x: r.left, y: r.top, px: r.width / Devices.presence.room(Store.device('d-fp2')).cols }; });
  const nz = (await dev('d-fp2')).zones.length;
  await pg.mouse.move(box.x + box.px * 3.5, box.y + box.px * 10.5); await pg.mouse.down();
  await pg.mouse.move(box.x + box.px * 6.5, box.y + box.px * 12.5, { steps: 6 }); await pg.mouse.up(); await sl(700);
  s = await ev(() => ({ url: location.href.split('/').pop(), n: Store.device('d-fp2').zones.length }));
  ok('Zones: dragging on the map of the list draws nothing (zones are drawn only in New zone or a zone page)', s.n === nz && !/&z=/.test(s.url), JSON.stringify(s));
  await click('.footer-cta [data-action="pz-new"]'); await sl(600); await click('[data-action="pz-newkind"][data-v="zone"]'); await sl(900);
  ok('Zones: the tips do not come back', await ev(() => !document.querySelector('[data-action="pz-tipok"]')));
  ok('Zones: Add waits for squares', await ev(() => document.querySelector('[data-action="pl-addok"]').disabled));
  const zb = await ev(() => { const c = document.getElementById('prMap'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, px: r.width / Devices.presence.room(Store.device('d-fp2')).cols }; });
  await pg.mouse.move(zb.x + zb.px * 7.5, zb.y + zb.px * 12.5); await pg.mouse.down();
  await pg.mouse.move(zb.x + zb.px * 9.5, zb.y + zb.px * 13.5, { steps: 6 }); await pg.mouse.up(); await sl(400);
  await click('[data-action="pl-name"][data-n="Desk"]'); await sl(200); await click('[data-action="pl-addok"]'); await sl(700);
  s = await dev('d-fp2');
  ok('Zones: name chip + Add keeps “Desk” and goes back to the list', s.zones.some((z) => z.name === 'Desk' && !z.draft) && /^places\.html\?id=d-fp2&from=device$/.test(await ev(() => location.href.split('/').pop())), s.zones.map((z) => z.name).join());
  s = await ev(() => Scenarios.pickable('ev').filter((r) => r.id === 'd-fp2').map((r) => r.name).join('|'));
  ok('Scenarios: every FP2 zone for people is its own “someone here / empty”', /Sofa zone/.test(s) && /Desk zone/.test(s) && !/Door zone|Beyond/.test(s), s);
  const deskN = (await dev('d-fp2')).zones.find((z) => z.name === 'Desk').n;
  await go(`places.html?id=d-fp2&from=device&z=${deskN}`);
  await click('[data-action="pz-del"]'); await sl(400); await click('[data-action="confirm-ok"]'); await sl(700);
  s = await dev('d-fp2');
  ok('Zones: Remove zone asks, then removes it', !s.zones.some((z) => z.name === 'Desk'), s.zones.map((z) => z.name).join());
  await go('places.html?id=d-fp2&from=device');
  await click('.footer-cta [data-action="pz-furn"]'); await sl(500);
  await click('[data-action="pz-add"][data-k="bed"]'); await sl(500);
  s = await ev(() => ({ n: Store.device('d-fp2').stickers.length, hint: (document.querySelector('[data-key="tools"]') || {}).textContent || '' }));
  ok('Furniture: tapping Bed puts it on the map; the hint under the map steps aside while a piece is chosen', s.n === 7 && !s.hint, JSON.stringify(s));
  // the controls sit on the piece itself: ↻ (bottom left) turns it, × (top right) removes it
  const hb = await ev(() => { const d = Store.device('d-fp2'), st = d.stickers[d.stickers.length - 1], cv = document.getElementById('prMap'), r = cv.getBoundingClientRect(), m = Object.assign(Devices.presence.room(d), { stickers: d.stickers }), H = RoomMap.handles(m, st, r.width / m.cols, 0);
    return { rot: [r.left + H.rot[0], r.top + H.rot[1]], del: [r.left + H.del[0], r.top + H.del[1]] }; });
  await pg.mouse.click(...hb.rot); await sl(400);
  s = await ev(() => Store.device('d-fp2').stickers.slice(-1)[0].rot);
  ok('Furniture: ↻ next to the piece turns it a quarter', s === 1, s);
  await pg.mouse.click(...(await ev(() => { const d = Store.device('d-fp2'), st = d.stickers[d.stickers.length - 1], cv = document.getElementById('prMap'), r = cv.getBoundingClientRect(), m = Object.assign(Devices.presence.room(d), { stickers: d.stickers }), H = RoomMap.handles(m, st, r.width / m.cols, 0); return [r.left + H.del[0], r.top + H.del[1]]; }))); await sl(400);
  s = await ev(() => Store.device('d-fp2').stickers.length);
  ok('Furniture: × next to the piece removes it', s === 6, s);

  // ---- vibration
  await go('device.html?id=d-vibration');
  await click('[data-action="pp-run"]'); await sl(1300);
  ok('Vibration: dryer starts → “Running”', (await word()) === 'Running');
  await click('[data-action="pp-run"]'); await sl(6800);
  ok('Vibration: calm for 5 “min” → “Finished”', (await word()) === 'Finished');

  // ---- meter
  await go('device.html?id=d-meter');
  await click('[data-action="pp-heavy"]'); await sl(1500);
  s = await dev('d-meter');
  ok('Meter: 14 kW over the 13 kW limit → main switch cut for safety', !s.st.relay && /Power too high/.test(s.st.trip || ''), s.st.trip);
  ok('Meter: home tile is the alert card', await (async () => { await go('index.html'); return ev(() => document.querySelector('.tile[data-id="d-meter"]').classList.contains('alert')); })());

  // ---- IR remote (Figma: Device list, TV remote, Add device → Choose brand → Set up → Check)
  await go('device.html?id=d-ir');
  s = await ev(() => [...document.querySelectorAll('.ir-tile .nm')].map((x) => x.textContent).join(','));
  ok('IR: the blaster shows its remotes as tiles (TV, Air conditioner, Ceiling fan)', s === 'TV,Air conditioner,Ceiling fan', s);
  s = await ev(() => { const b = document.querySelector('.ir-addbar').getBoundingClientRect(), sc = document.querySelector('.screen').getBoundingClientRect(); return Math.round(sc.bottom - b.bottom); });
  ok("IR: “Add a device” sits at the bottom of the screen (above the home indicator)", s >= 0 && s <= 48, String(s));
  await go('device.html?id=d-ir&r=0');
  s = await ev(() => ({ title: document.querySelector('.toolbar .title').textContent, edit: !!document.querySelector('[data-action="ir-edit"]'), wedges: document.querySelectorAll('.ir-dpad button.u,.ir-dpad button.d,.ir-dpad button.l,.ir-dpad button.r').length, clip: getComputedStyle(document.querySelector('.ir-dpad button.u')).clipPath !== 'none', shades: document.querySelectorAll('.ir-dpad .sh').length, rows: document.querySelectorAll('.ir-keys .ir-r').length }));
  ok('IR: TV — title, Edit, D-pad cut into four wedges with four soft press shades, three key rows', s.title === 'TV' && s.edit && s.wedges === 4 && s.clip && s.shades === 4 && s.rows === 3, JSON.stringify(s));
  await click('[data-action="ir-send"][data-l="OK"]'); await sl(200);
  ok('IR: OK → “Sent “OK” · …”, the light blinks', /Sent “OK”/.test(await sub()) && await ev(() => document.querySelector('.ir-led').classList.contains('on')), await sub());
  await go('device.html?id=d-ir&r=1');
  s = await ev(() => ({ temp: !!document.querySelector('.ir-temp'), rows: document.querySelectorAll('.ir-keys .ir-r').length, pw: document.querySelector('.ir-r .pw') === document.querySelector('.ir-r').lastElementChild }));
  ok('IR: old AC = universal button remote (no state), power top-right, 4 rows', !s.temp && s.rows === 4 && s.pw, JSON.stringify(s));
  await click('[data-action="ir-send"][data-l="Swing"]'); await sl(200);
  ok('IR: Swing → “Sent “Swing””', /Sent “Swing”/.test(await sub()));
  await go('device.html?id=d-ir&r=2');
  s = await ev(() => { const sc = document.querySelector('.screen'); return { sx: sc.scrollLeft, over: sc.scrollWidth > sc.clientWidth, pw: !!document.querySelector('.ir-k.pw') }; });
  ok('IR: the fan remote stays in place (no sideways slide), has its power key', s.sx === 0 && !s.over && s.pw, JSON.stringify(s));
  await go('device.html?id=d-ir'); await click('[data-action="ir-add"]'); await sl(300); await click('[data-action="ir-k"][data-k="ac"]'); await sl(300);
  s = await ev(() => ({ t: document.querySelector('.sheet.open .sheet-title, #sheet.open .sheet-title').textContent, logos: document.querySelectorAll('.ir-brands .ir-logo img').length }));
  ok('IR: Choose brand — title and brand logos', s.t === 'Choose brand' && s.logos >= 6, JSON.stringify(s));
  await click('[data-action="ir-brand"][data-b="Midea"]'); await sl(400); await click('[data-action="ir-start"]'); await sl(800);
  ok('IR: Set up → Start opens the new remote in teaching mode (✓ in the toolbar)', /check=1/.test(pg.url()) && await ev(() => !!document.querySelector('[data-action="ir-done"]')), pg.url());
  await click('[data-action="ir-send"][data-l="Power"]'); await sl(300);
  ok('IR: tapping a key starts “Reading…”', (await sub()) === 'Reading…');
  await sl(2300); await click('[data-action="ir-send"][data-l="Power"]'); await sl(300);
  ok('IR: a trained key → “This button has already been trained” + Retrain', await ev(() => /already been trained/.test(document.querySelector('.ir-trained').textContent)));
  await click('[data-action="ir-done"]'); await sl(700);
  ok('IR: ✓ saves and leaves teaching mode', !/check=1/.test(pg.url()) && (await dev('d-ir')).remotes.length === 4, pg.url());

  // settings + about of every new device open without errors
  for (const id of ['d-lock', 'd-valve', 'd-gas', 'd-air', 'd-presence', 'd-vibration', 'd-meter', 'd-ir']) { await go('device-settings.html?id=' + id); await go('about-device.html?id=' + id); }
  await go('add-device.html?via=zigbee'); await sl(400);
  // Chrome blocks navigator.vibrate (web-haptics) on the first synthetic pointer input — not an app error
  const real = errs.filter((e) => !/navigator\.vibrate/.test(e));
  ok('No console errors', real.length === 0, real.join(' | '));
  console.log(results.join('\n'));
  const fails = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await b.close();
})();
