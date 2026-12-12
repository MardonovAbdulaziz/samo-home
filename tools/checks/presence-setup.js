/* Presence sensor FP2 — Set up the room, the real Aqara Home flow (user's recording, 2026-12-11):
   where people are: mode · where on the wall · height · put it on straight (live check) · mark your room · left and right ·
   walk to the right / left / back wall → the room · the map on the device page · learn (30 s ring) → back where you came from.
   Falls: mode · ceiling · height · flat · learn; the device page then shows the sensor, not a map.
     node tools/checks/presence-setup.js */
const p = require(process.env.PUPPETEER || 'puppeteer-core'); const sl = (ms) => new Promise(r => setTimeout(r, ms));
const results = []; const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
(async () => {
  const b = await p.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844 });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const root = 'file://' + require('path').resolve(__dirname, '../..') + '/';
  const ev = (f, a) => pg.evaluate(f, a);
  const click = (sel) => ev((s) => { const e = document.querySelector(s); if (!e) throw new Error('missing ' + s); e.click(); }, sel);
  const has = (sel) => ev((s) => !!document.querySelector(s), sel);
  await pg.goto(root + 'index.html'); await ev(() => localStorage.clear()); await pg.goto(root + 'index.html'); await sl(300);
  const G = root + 'places.html?id=d-fp2&from=settings&guide=1&step=';
  await pg.goto(G + 1); await sl(500);
  ok('Step 1 of 9: the two modes with their pictures', await ev(() => /Step 1 of 9/.test(document.querySelector('.pr-step').textContent) && document.querySelectorAll('.pr-modes .pa-mode').length === 2));
  await pg.goto(G + 2); await sl(400);
  ok('Where on the wall: Left corner / On the wall / Right corner + what it covers (120° · 8 m · 10 m)', await ev(() => document.querySelectorAll('.pr-chips [data-action="pr-mount"]').length === 3 && /120°/.test(document.querySelector('.pa-plan').textContent) && /10 m/.test(document.querySelector('.pa-plan').textContent)));
  await click('[data-action="pr-mount"][data-v="left"]'); await sl(300);
  ok('A corner: 90° · 7 × 7 m', await ev(() => /90°/.test(document.querySelector('.pa-plan').textContent) && /7 m/.test(document.querySelector('.pa-plan').textContent)));
  await click('[data-action="pr-mount"][data-v="wall"]'); await sl(200);
  await pg.goto(G + 3); await sl(400);
  ok('Height: right (1.5–2 m) + too high + too low', await ev(() => document.querySelectorAll('.pr-gd .pa').length === 3 && /1\.5–2 m/.test(document.querySelector('.pr-gd').textContent)));
  await ev(() => { Store.device('d-fp2').phys.tilted = true; Store.save(); });
  await pg.goto(G + 4); await sl(300);
  ok('Put it on straight: checking first, Next waits', await ev(() => document.querySelector('.pr-check').dataset.st === 'wait' && document.querySelector('[data-action="pz-next"]').disabled));
  await sl(1800);
  ok('Crooked → “not level”, Next stays off', await ev(() => document.querySelector('.pr-check').dataset.st === 'bad' && document.querySelector('[data-action="pz-next"]').disabled));
  await ev(() => { Store.device('d-fp2').phys.tilted = false; Store.save(); }); await sl(1800);
  ok('Straight → “level — well done”, Next on', await ev(() => document.querySelector('.pr-check').dataset.st === 'ok' && !document.querySelector('[data-action="pz-next"]').disabled));
  await pg.goto(G + 5); await sl(400);
  ok('Mark your room: the animated plan, Skip and Start', await has('.pa-mark .pa-walker') && await has('[data-action="pz-skipmark"]'));
  await click('[data-action="pz-next"]'); await sl(1500);
  ok('Left and right: the live map, “Your left / Your right”, No, opposite / Yes, same way', await has('#prMap') && await has('.pr-side-l') && await ev(() => /opposite/.test(document.querySelector('.footer-cta').textContent)));
  await click('[data-action="pz-dir"][data-v="off"]'); await sl(700);
  for (const [e, w] of [[1, 'right'], [2, 'left'], [3, 'back']]) {
    ok(`Wall ${e} of 3: walk to the ${w} wall (arrows + the wall glows)`, await ev(([e, w]) => document.querySelector('.pr-walk').dataset.e === String(e) && !!document.querySelector(`.pr-chev-${w}`) && new RegExp(`${w} wall`).test(document.querySelector('.footer-cta').textContent), [e, w]));
    await sl(4200); await click('[data-action="pz-edge"]'); await sl(500);
  }
  const E = await ev(() => Store.device('d-fp2').st.edge);
  ok('The walls are where the person stood: right 3 m, left −3 m, back 8 m', E.r === 3 && E.l === -3 && E.b === 8, JSON.stringify(E));
  ok('Your room is marked: Again / Next', await ev(() => /Your room is marked/.test(document.querySelector('.pr-step').textContent)) && await has('[data-action="pz-edgeagain"]'));
  await click('[data-action="pz-edgeok"]'); await sl(700);
  const R = await ev(() => Store.device('d-fp2').settings.roomSize);
  ok('The room becomes 6 × 8 m with the sensor 3 m from the left wall', R.w === 6 && R.d === 8 && R.x === 3, JSON.stringify(R));
  ok('Map on the device page: Only the room / Everything it covers', await ev(() => document.querySelectorAll('[data-action="pz-view"]').length === 2));
  await click('[data-action="pz-view"][data-v="full"]'); await sl(200); await click('[data-action="pz-next"]'); await sl(600);
  ok('Learn: the picture of what is ignored, Start learning', await has('.pr-gd .pa-plan') && await has('[data-action="pz-learn"]'));
  await click('[data-action="pz-learn"]'); await sl(500);
  ok('Start asks “Is the room empty?” first', await ev(() => /Is the room empty/.test(document.querySelector('.sheet.open, #sheet').textContent)));
  await click('[data-action="confirm-ok"]'); await sl(1300);
  const ringN = await ev(() => ({ ring: !!document.querySelector('.pr-ring .pr-ring-fg'), left: Math.ceil((Store.device('d-fp2').st.learnUntil - Date.now()) / 1000) }));
  ok('A 30 s ring counts down', ringN.ring && ringN.left >= 26 && ringN.left <= 30, JSON.stringify(ringN));
  await ev(() => { Store.device('d-fp2').st.learnUntil = Date.now() + 300; }); await sl(2200);
  ok('Then the success screen (Figma “Success”): the green mark, “The room is set up”, don’t move the sensor, a grey Done', await ev(() => !!document.querySelector('.pr-success .pa-ok') && /The room is set up/.test(document.querySelector('.pr-success').textContent) && /move the sensor/.test(document.querySelector('.pr-success').textContent) && document.querySelector('[data-action="pz-finish"]').classList.contains('btn-glass')));
  await click('[data-action="pz-finish"]'); await sl(800);
  ok('Done goes back to Device Settings', await ev(() => /device-settings\.html/.test(location.href)));
  await pg.goto(root + 'device.html?id=d-fp2'); await sl(1200);
  ok('The device page shows everything it covers (“Not watched” around the room)', await ev(() => { const d = Store.device('d-fp2'); return Devices.presence.fullModel(d).m.zones.some((z) => z.name === 'Not watched'); }));
  // falls
  await ev(() => { const d = Store.device('d-fp2'); d.settings.detectMode = 'fall'; d.settings.mount = { at: 'ceiling', h: 2.8 }; Store.save(); });
  await pg.goto(G + 1); await sl(400);
  ok('Falls: 5 steps', await ev(() => /Step 1 of 5/.test(document.querySelector('.pr-step').textContent)));
  await pg.goto(G + 2); await sl(400);
  ok('Falls · where: the ceiling over where the person walks, a 2 m circle', await ev(() => /ceiling/.test(document.querySelector('.pr-step h2').textContent) && /2 m/.test(document.querySelector('.pr-gd').textContent)));
  await pg.goto(G + 3); await sl(400);
  ok('Falls · height 2.5–2.8 m with the ceiling height', await ev(() => /2\.5–2\.8 m/.test(document.querySelector('.pr-step h2').textContent) && !!document.querySelector('[data-action="pr-mh"]')));
  await pg.goto(root + 'device.html?id=d-fp2'); await sl(1000);
  ok('Falls: the device page shows the dots picture (sensor on the ceiling) and Falls · Normal, no map', await has('.pr-dots .mo-svg') && !(await has('.pr-map canvas')) && await ev(() => /Falls/.test(document.querySelector('.info-grid').textContent)));
  ok('No console errors', !errs.length, errs.join(' | '));
  console.log(results.join('\n')); console.log(results.some((r) => r.startsWith('FAIL')) ? `${results.filter((r) => r.startsWith('FAIL')).length} FAILED` : 'ALL PASS');
  await b.close();
})();
