/* Variant "logic" (dist/samo-home-logic.html): the scenario builder from the Concept Logic Builder v2.
   Checks the step order, the one-metric-at-a-time sensor sheet, the drawn wall switch + Once | Twice | Hold,
   Only if, Close the loop (by a sensor value and by a timer), the Buttons page, and that the engine really runs them.
   python3 tools/bundle.py --edition logic && node tools/checks/logic.js   (SHOTS=dir saves screenshots) */
const p = require(process.env.PUPPETEER || 'puppeteer-core'); const sl = (ms) => new Promise(r => setTimeout(r, ms));
const path = require('path'); const results = []; const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
const SHOTS = process.env.SHOTS || '';
(async () => {
  const b = await p.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const F = 'file://' + path.resolve(__dirname, '../../dist/samo-home-logic.html'); const ev = (f, ...a) => pg.evaluate(f, ...a);
  const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'logic-' + n + '.png') }); };
  // the app reloads itself on a hash change, and we reload too — the two can race (“detached frame”, “navigation
  // canceled”): retry until the page we asked for is really open
  const go = async (route) => {
    for (let k = 0; k < 4; k++) {
      try { await pg.goto(F + '#/' + route); await sl(150); await pg.reload(); await sl(700);
        if (await pg.evaluate((r) => !!window.__ROUTE && window.__ROUTE.page + window.__ROUTE.search === r && document.readyState === 'complete', route)) return;
      } catch (e) { await sl(400); }
    }
    throw new Error('could not open ' + route);
  };
  const click = async (sel, wait = 350) => { const r = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sl(wait); return r; };
  const has = (sel) => ev((s) => !!document.querySelector(s), sel);
  const count = (sel) => ev((s) => document.querySelectorAll(s).length, sel);
  const txt = (sel) => ev((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const id = (name) => ev((n) => Store.state.devices.find((d) => d.name === n).id, name);
  await pg.goto(F); await ev(() => { localStorage.clear(); window.name = ''; }); await go('scenarios.html');

  // the Scenarios page: examples of every layer + a Buttons section
  ok('seeded: a scene, three automations', (await ev(() => Scenarios.list().filter((s) => !s.sys).map((s) => s.id).join(','))) === 's-movie,s-warm,s-hall,s-btn,s-rm1,s-rm4');
  ok('Buttons section: the 3-key switch + 4 remote buttons', (await count('[data-action="buttons"]')) === 5 && /3 buttons · 1 of 9 presses/.test(await txt('[data-action="buttons"]')) && /4 buttons · 2 of 12 presses/.test(await txt('[data-key^="sb-"]:nth-child(2)')), await txt('.scn-cards:last-of-type'));
  ok('card says Close the loop shortly', /back below 25\.0\s°C\.$/.test(await txt('[data-key="sa-s-warm"] .scn-sent')), await txt('[data-key="sa-s-warm"] .scn-sent'));
  await shot('list');
  await click('[data-action="plus"]', 900);
  ok('+ opens the builder at once', (await ev(() => window.__ROUTE.page)) === 'scenario.html');

  // 1 · How it starts — one row, open on a new scenario; nothing else until it is chosen
  ok('new: ONE card — “How it starts ⌄” row, open, its 2 choices inside it, no line under the row (icons, nothing chosen); nothing else yet', (await has('[data-action="start-open"][aria-expanded="true"]')) && (await count('.lg-kinds .option[data-action="start"] .radio')) === 2 && (await count('.lg-kinds .option[aria-checked="true"]')) === 0 && (await count('.lg-kinds .lg-kind-ic svg')) === 2 && (await count('[data-key="start"] .lg-kinds .option')) === 2 && (await ev(() => { const r = document.querySelector('[data-key="start"] .scn-disclose'), k = document.querySelector('.lg-kinds'); return getComputedStyle(r).borderBottomWidth === '0px' && getComputedStyle(k).borderTopWidth === '0px' && getComputedStyle(k).backgroundColor === 'rgba(0, 0, 0, 0)'; })) && !(await has('[data-key="h-when"]')) && !(await has('[data-key="h-do"]')) && !(await has('.footer-cta.shown')));
  ok('no hand (“stop”) icon on I tap it', !(await has('[data-key="start"] .icon[data-name="hand-stop"]')) && !(await ev(() => document.querySelector('[data-key="start"]').innerHTML.includes('hand'))));
  await shot('new');
  const h0 = await ev(() => document.querySelector('[data-key="start"]').getBoundingClientRect().height);
  await ev(() => document.querySelector('[data-action="start"][data-v="auto"]').click());
  const ys = []; for (let k = 0; k < 10; k++) { await sl(40); ys.push(await ev(() => { const w = document.querySelector('[data-key="h-when"]'); return w ? Math.round(w.getBoundingClientRect().top) : null; })); }
  ok('picking: the choices card folds away and Trigger rises with it — never jumps down', ys.every((y, k) => y !== null && (k === 0 || y <= ys[k - 1] + 1)), ys.join(','));
  ok('…then one row: “How it starts — Automatically”', (await txt('[data-action="start-open"] .cell-value')) === 'Automatically' && (await has('[data-action="start-open"][aria-expanded="false"]')));
  ok('Automatically → Trigger shows, Only if / Then do wait for a trigger', (await has('[data-key="h-when"]')) && !(await has('[data-key="h-only"]')) && !(await has('[data-key="h-do"]')));
  ok('create page: no “Turned on” switch (a new automation is simply on)', !(await has('[data-action="on-toggle"]')));
  ok('Trigger sits right under the How it starts card', await ev(() => { const c = document.querySelector('[data-key="start"]').getBoundingClientRect(), w = document.querySelector('[data-key="h-when"]').getBoundingClientRect(); return Math.abs(w.top - c.bottom) < 1; }));

  // the sensor: temperature and humidity are two ROWS in the list (Apple Home / Google Home / HA) — no tabs in the sheet
  const sensor = await id('Bedroom climate');
  const wheel = () => txt('.sheet [data-out="rv"]');   // the ruler's big number
  const wheelTo = (v) => ev((x) => { const r = document.querySelector('.sheet .lg-ruler'), t = r.querySelector('.lg-ruler-track'), px = parseFloat(getComputedStyle(r).getPropertyValue('--px')); t.scrollLeft = Math.round((x - +r.dataset.min) / +r.dataset.step) * px; t.dispatchEvent(new Event('scroll')); }, v);
  await click('[data-action="trig-add"]', 500);
  ok('trigger list: no sunrise / sunset; the sensor is ONE row (temperature and humidity, the reading now)', !(await has('[data-action="t-sun"]')) && (await count(`[data-action="t-dev-pick"][data-id="${sensor}"]`)) === 1 && /Temperature and humidity · now \d/.test(await txt(`[data-action="t-dev-pick"][data-id="${sensor}"]`)), await txt(`[data-action="t-dev-pick"][data-id="${sensor}"]`));
  await click(`[data-action="t-dev-pick"][data-id="${sensor}"]`, 600);
  ok('one sheet for the sensor: tabs Temperature | Humidity on top, Temperature first', (await txt('.sheet-title')) === 'Bedroom climate' && (await ev(() => [...document.querySelectorAll('.sheet .sheet-tabs [data-action="lg-part"]')].map((x) => x.textContent).join('|'))) === 'Temperature|Humidity' && (await has('.sheet .sheet-tabs [data-action="lg-part"][data-v="m:t"].on')));
  ok('Rises above / Drops below as a radio card', (await ev(() => [...document.querySelectorAll('.sheet .option[data-action="lg-op"]')].map((x) => x.textContent.trim()).join('|'))) === 'Rises above|Drops below');
  ok('value on a sideways ruler (27.0, needle + ticks), the reading now under it', (await wheel()) === '27.0' && (await has('.sheet .lg-ruler-needle')) && (await count('.sheet .lg-ruler-track i')) === 81 && /^Now \d/.test(await txt('.sheet .lg-now')) && !(await has('.sheet .tw-wheel')), await wheel());
  await shot('temp');
  await click('.sheet [data-action="lg-op"][data-v="below"]', 500);
  ok('Drops below → its own value (18.0)', (await wheel()) === '18.0' && !(await has('.sheet .lg-say')), await wheel());
  await wheelTo(17.5); await sl(200);
  if (!process.env.PUPPETEER) {   // a real mouse drag (Chrome): grab the ruler, pull it 40 px left → 2 °C up, snaps on release
    const r = await ev(() => { const e = document.querySelector('.sheet .lg-ruler-track').getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + 20 }; });
    await pg.mouse.move(r.x, r.y); await pg.mouse.down(); for (let k = 1; k <= 8; k++) { await pg.mouse.move(r.x - k * 5, r.y); await sl(16); } await pg.mouse.up(); await sl(700);
    ok('PC: the ruler drags with the mouse (17.5 → 19.5)', (await wheel()) === '19.5', await wheel());
    await pg.mouse.wheel({ deltaY: -100 }); await sl(700);
    ok('PC: the mouse wheel moves it in whole steps (19.5 → lower, on a 0.5 step)', +(await wheel()) < 19.5 && +(await wheel()) >= 18 && (+(await wheel()) * 2) % 1 === 0, await wheel());
    await wheelTo(17.5); await sl(300);
  }
  ok('slide the ruler → the number follows (17.5); no repeated sentence under it', (await wheel()) === '17.5' && !(await has('.sheet .lg-say')), await wheel());
  await click('.sheet .sheet-tabs [data-action="lg-part"][data-v="m:h"]', 500);
  ok('Humidity tab: same way (Drops below), its own value on the ruler (30 %)', (await wheel()) === '30' && (await has('.sheet .option[data-action="lg-op"][data-v="below"][aria-checked="true"]')), await wheel());
  await wheelTo(25); await sl(250);
  ok('…the ruler works after switching tabs (25 %)', (await wheel()) === '25', await wheel());
  await click('.sheet [data-action="lg-op"][data-v="above"]', 400);
  await wheelTo(70); await sl(250);
  await shot('hum');
  await click('[data-action="trig-done"]', 500);
  ok('trigger saved as one metric', (await txt('[data-key="l-when"] .scn-row .cell-title')) === 'Humidity rises above 70 %' && (await txt('[data-key="l-when"] .scn-row .cell-sub')) === 'Bedroom climate', await txt('[data-key="l-when"] .scn-row'));
  ok('now Only if and Then do show', (await has('[data-key="h-only"]')) && (await has('[data-key="h-do"]')));
  await click('[data-action="trig"][data-i="0"]', 500); await click('#sheet [data-action="sheet-close"]', 500);
  ok('editing a saved row: × just closes (it wasn’t opened from a list)', !(await ev(() => document.getElementById('sheet').classList.contains('open'))));

  // × on a sheet opened from a list goes BACK to that list (no close / reopen); Done closes everything
  const sheetState = () => ev(() => ({ open: document.getElementById('sheet').classList.contains('open'), title: (document.querySelector('#sheet .sheet-title') || {}).textContent }));
  await click('[data-action="trig-add"]', 500); await click(`[data-action="t-dev-pick"][data-id="${sensor}"]`, 500);
  await click('#sheet [data-action="sheet-close"]', 30);
  const bk1 = await sheetState(); await sl(400); const bk2 = await sheetState();
  ok('× on Temperature → back to “Add a trigger”, the sheet never closes in between', bk1.open && bk2.open && bk2.title === 'Add a trigger', JSON.stringify([bk1, bk2]));
  await click(`[data-action="t-dev-pick"][data-id="${sensor}"]`, 500);
  await click('#sheetBg', 400);
  ok('a tap outside does the same (back to the list)', (await sheetState()).title === 'Add a trigger' && (await sheetState()).open);
  await click('#sheet [data-action="sheet-close"]', 500);
  ok('× on the list itself closes it', !(await sheetState()).open);
  await click('[data-action="trig-add"]', 500); await click('[data-action="t-time"]', 500); await click('#sheet [data-action="sheet-close"]', 400);
  ok('…also from “At a time”', (await sheetState()).title === 'Add a trigger');
  await click('#sheet [data-action="sheet-close"]', 500);

  // the wall switch: one row for its buttons; the sheet = one card per button (Apple Home / IKEA), no drawing
  const sw = await id('Kitchen switch');
  await click('[data-action="trig-add"]', 500);
  ok('the switch: one “buttons” row + its lights as their own rows', (await count(`[data-action="t-dev-pick"][data-id="${sw}"][data-part="press"]`)) === 1 && /3 buttons/.test(await txt(`[data-action="t-dev-pick"][data-id="${sw}"][data-part="press"]`)) && (await count(`[data-action="t-dev-pick"][data-id="${sw}"][data-part="ev"]`)) === 3);
  await click(`[data-action="t-dev-pick"][data-id="${sw}"][data-part="press"]`, 600);
  const sel = () => ev(() => { const c = document.querySelector('.sheet .lg-cell[aria-checked="true"]'); return c ? c.dataset.v : null; });
  const heads = await ev(() => [...document.querySelectorAll('.sheet .lg-grid-head span')].map((x) => x.textContent).join('|'));
  ok('switch sheet: a table — rows Left / Middle / Right (+ their lights), columns Once | Twice | Hold', (await count('.sheet .lg-grid .lg-cell')) === 9 && heads === '|Once|Twice|Hold' && /Left\s*Main lights/.test(await txt('.sheet .lg-grid-row:nth-child(2) .lg-grid-key')) && !(await has('.sheet .scn-disclose')) && !(await has('.sheet .segmented')), heads);
  ok('no line under the Once / Twice / Hold header', (await ev(() => getComputedStyle(document.querySelector('.sheet .lg-grid-head')).borderBottomWidth)) === '0px');
  ok('…Left · Once chosen to start, with the app’s radio circles', (await sel()) === '0|single' && (await count('.sheet .lg-cell .radio')) === 9);
  ok('what to do is said once, under the title (no footer after the table)', (await txt('#sheet .sheet-sub')) === 'Choose which press starts it, or just press it on the switch.' && !(await has('.sheet .lg-hint')));
  await click('.sheet [data-action="lg-pv"][data-v="1|hold"]');
  ok('one tap picks the button AND the press (Middle · Hold)', (await sel()) === '1|hold' && (await count('.sheet .lg-cell[aria-checked="true"]')) === 1);
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Kitchen switch'); d.events.unshift({ action: 'double', ch: 2, t: Date.now() }); Store.save(); }); await sl(250);
  ok('press a real button while it’s open → its row lights up and that cell is chosen (Right · Twice)', (await sel()) === '2|double' && (await has('.sheet .lg-grid-row.hit')) && (await has('.sheet .lg-cell.hit[data-v="2|double"]')));
  await click('.sheet [data-action="lg-pv"][data-v="1|hold"]');
  await shot('switch');
  await click('[data-action="trig-done"]', 500);
  const rows = await ev(() => [...document.querySelectorAll('[data-key="l-when"] .scn-row .cell-title')].map((x) => x.textContent.replace(/\s+/g, ' ')).join('|'));
  ok('press trigger row: “Middle button pressed and held”', rows === 'Humidity rises above 70 %|Middle button pressed and held', rows);
  await click('[data-action="trig-add"]', 500); await click(`[data-action="t-dev-pick"][data-id="${sw}"][data-part="ev"][data-ch="0"]`, 600);
  ok('a switch light: Turns on / Turns off as a radio list', (await ev(() => [...document.querySelectorAll('.sheet .option[data-action="lg-ev"]')].map((x) => x.textContent.trim()).join('|'))) === 'Turns on|Turns off' && (await txt('.sheet-title')) === 'Main lights');
  await ev(() => UI.closeSheet()); await sl(400);

  // Only if: a measured value with Is above | Is below
  await click('[data-action="cond-add"]', 500); await click(`[data-action="c-dev-pick"][data-id="${sensor}"]`, 500);
  ok('Only if sheet: Is above / Is below (radio card)', (await ev(() => [...document.querySelectorAll('.sheet .option[data-action="lg-op"]')].map((x) => x.textContent.trim()).join('|'))) === 'Is above|Is below');
  await click('[data-action="cond-done"]', 500);

  // Then do: light → Keep last setting | Customize; then Close the loop
  const hall = await id('Hall light'), lamp = await id('Living room light');
  await click('[data-action="act-add"]', 500); await click(`[data-action="a-dev-pick"][data-id="${lamp}"]`, 500);
  await click('#sheet [data-action="sheet-close"]', 400);
  ok('× on a device action → back to “Add an action”', (await sheetState()).title === 'Add an action' && (await sheetState()).open);
  await click(`[data-action="a-dev-pick"][data-id="${lamp}"]`, 500);
  ok('light action: the main editor’s switch “Set brightness and colour” (off = as it was last time)', (await has('.sheet [data-action="do-set"][aria-checked="false"]')) && /as it was last time/.test(await txt('.sheet [data-action="do-set"]')) && !(await has('.sheet [data-action="do-keep"]')));
  await click('[data-action="act-done"]', 500);
  ok('Close the loop appears once a device is in Then do', await has('[data-action="close-add"]'));
  await click('[data-action="close-add"]', 500);
  ok('closing step: back by the trigger device, at a time, after a while', (await has(`[data-action="cl-dev"][data-id="${sensor}"]`)) && (await has('[data-action="cl-time"]')) && (await has('[data-action="cl-after"]')));
  await click(`[data-action="cl-dev"][data-id="${sensor}"]`, 500);
  ok('back by the sensor: the other way, a little lower (Drops below 60 %)', (await has('.sheet .option[data-action="lg-op"][data-v="below"][aria-checked="true"]')) && (await wheel()) === '60' && (await txt('.sheet-title')) === 'Bedroom climate' && (await has('.sheet .sheet-tabs [data-action="lg-part"][data-v="m:h"].on')), await wheel());
  await click('[data-action="cwhen-done"]', 900);
  ok('then: “What goes back?” lists only this scenario’s devices', (await txt('.sheet-title')) === 'What goes back?' && (await count('.sheet [data-action="cdo-pick"]')) === 1);
  await click('.sheet [data-action="cdo-pick"]', 500);
  ok('it suggests the opposite (Turn off), as a radio list', (await has('.sheet .option[data-action="do-pick"][data-v="off"][aria-checked="true"]')) && !(await has('.sheet .segmented [data-action="do-pick"]')));
  await click('[data-action="cdo-done"]', 500);
  ok('Close the loop row + what goes back', /Humidity drops below 60/.test(await txt('[data-key="l-close"]')) && /Turn off Living room light/.test(await txt('[data-key="l-close"]')), await txt('[data-key="l-close"]'));
  await shot('editor');
  await click('[data-action="save"]', 900);
  const saved = await ev(() => Scenarios.list().find((s) => s.name === 'New scenario'));
  ok('saved: 2 triggers, 1 condition, 1 action, close', saved && saved.when.length === 2 && saved.when[1].ev === 'press' && saved.when[1].ch === 1 && saved.when[1].v === 'hold' && saved.only[0].k === 'value' && saved.close.when.m === 'h' && saved.close.do[0].to === 'off', JSON.stringify(saved && { w: saved.when, o: saved.only, c: saved.close }));

  // the engine (Buttons page: no device clock there, so only our changes happen)
  await go(`buttons.html?id=${sw}`);
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Kitchen switch'); d.events.unshift({ action: 'double', ch: 2, t: Date.now() }); Store.save(); }); await sl(2400);
  const movie = await ev(() => { const S = (n) => Store.state.devices.find((d) => d.name === n); return { tv: S('TV').channels[0].on, lamp: S('Living room light').channels[0].on, log: (Scenarios.get('s-btn').log[0] || {}).ok }; });
  ok('press Right twice → runs “Movie time” (TV and the light on)', movie.tv && movie.lamp && movie.log, JSON.stringify(movie));
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Bedroom climate'); d.st.t = 28; Store.save(); }); await sl(300);
  const fanOn = await ev(() => Store.state.devices.find((d) => d.name === 'Fan').channels[0].on);
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Bedroom climate'); d.st.t = 24.5; Store.save(); }); await sl(300);
  const fanOff = await ev(() => ({ on: Store.state.devices.find((d) => d.name === 'Fan').channels[0].on, log: Scenarios.get('s-warm').log[0].cause }));
  ok('temperature 28 °C → Fan on; 24.5 °C → Close the loop turns it off', fanOn && !fanOff.on && /^Back/.test(fanOff.log), JSON.stringify([fanOn, fanOff]));
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Hall motion'); d.st.occ = true; Store.save(); }); await sl(300);
  const hallOn = await ev(() => ({ on: Store.state.devices.find((d) => d.name === 'Hall light').channels[0].on, wait: Math.round(((Store.state.scnPending || []).find((p) => p.close === 's-hall') || {}).at - Date.now()) / 60000 }));
  ok('motion → Hall light on, back in 5 min', hallOn.on && Math.abs(hallOn.wait - 5) < 0.2, JSON.stringify(hallOn));
  await ev(() => { Store.state.scnPending.find((p) => p.close === 's-hall').at = Date.now() - 1; Store.save(); }); await sl(5600);
  ok('…5 min later it goes off by itself', !(await ev(() => Store.state.devices.find((d) => d.name === 'Hall light').channels[0].on)));
  const nw = await ev(() => Scenarios.list().find((s) => s.name === 'New scenario').id);
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Kitchen switch'); d.events.unshift({ action: 'hold', ch: 1, t: Date.now() }); Store.save(); }); await sl(300);
  const sk = await ev((i) => Scenarios.get(i).log[0], nw);
  ok('Only if not met → skipped, the history says why', sk && !sk.ok && /^Skipped — the temperature at Bedroom climate is/.test(sk.text), JSON.stringify(sk));

  // the Buttons page: one row per button; its presses open in a sheet
  await go(`buttons.html?id=${sw}`); await shot('buttons');
  ok('Buttons page: one row per button (3), what they do under the name', (await count('[data-action="px-key"]')) === 3 && /Left button · Main lights/.test(await txt('[data-action="px-key"][data-ch="0"]')) && /Twice: Movie time/.test(await txt('[data-action="px-key"][data-ch="2"]')) && /Nothing yet/.test(await txt('[data-action="px-key"][data-ch="0"]')));
  await click('[data-action="px-key"][data-ch="2"]', 500);
  ok('Right button → its presses (Twice → Movie time, “Also switches Extractor fan”)', (await count('.sheet [data-action="px-press"]')) === 3 && (await txt('.sheet [data-action="px-press"][data-v="double"] .cell-value')) === 'Movie time' && /Also switches Extractor fan/.test(await txt('.sheet [data-action="px-press"][data-v="single"]')));
  await ev(() => UI.closeSheet()); await sl(400);
  await click('[data-action="px-key"][data-ch="0"]', 500); await click('.sheet [data-action="px-press"][data-v="hold"]', 500);
  await click('#sheet [data-action="sheet-close"]', 400);
  ok('Buttons page: × on “run a scene” → back to that button’s presses', (await sheetState()).open && (await sheetState()).title === 'Left button · Main lights');
  await click('.sheet [data-action="px-press"][data-v="hold"]', 500);
  ok('an empty press: run a scene, or something else', (await has('.sheet [data-action="px-run"][data-sid="s-movie"]')) && (await has('.sheet [data-action="px-other"]')));
  await click('.sheet [data-action="px-run"][data-sid="s-movie"]', 600);
  ok('Left · Hold → Movie time (saved as an automation)', /Hold: Movie time/.test(await txt('[data-action="px-key"][data-ch="0"]')) && (await ev(() => Scenarios.pressUsers(Store.state.devices.find((d) => d.name === 'Kitchen switch').id, 0, 'hold').length)) === 1);
  await click('[data-action="px-key"][data-ch="0"]', 500); await click('.sheet [data-action="px-press"][data-v="double"]', 500);
  await click('.sheet [data-action="px-other"]', 900);
  ok('Something else → the builder with that key and press filled in', (await ev(() => window.__ROUTE.page)) === 'scenario.html' && (await txt('[data-key="l-when"] .scn-row .cell-title')) === 'Left button pressed twice' && (await has('.lg-kinds .option[data-v="auto"][aria-checked="true"]')));

  // a scene: no Trigger, no “Run a scene” (a scene can't run a scene), Close the loop after a while
  await go('scenario.html?id=s-movie');
  ok('scene: I tap it, no Trigger / Only if', (await has('.lg-kinds .option[data-v="tap"][aria-checked="true"]')) && !(await has('[data-key="h-when"]')) && !(await has('[data-key="h-only"]')));
  await click('[data-action="act-add"]', 500);
  ok('a scene can’t run another scene', !(await has('.sheet [data-action="a-run"]')));
  await ev(() => UI.closeSheet()); await sl(400);
  await click('[data-action="close-add"]', 500);
  ok('scene closing step: no trigger device, time or after', !(await has('[data-action="cl-dev"]')) && (await has('[data-action="cl-after"]')));
  await click('[data-action="cl-after"]', 500); await click('.sheet [data-action="cl-after-v"][data-v="120"]'); await click('[data-action="cwhen-done"]', 900);
  ok('After 2 h → What goes back? (4 devices)', (await count('.sheet [data-action="cdo-pick"]')) === 4);
  // ---------- Remote buttons (Device_Catalog.html “Remote Button”): device page + edit page ----------
  const rid = (pr) => ev((x) => Store.state.devices.find((d) => d.type === 'remote' && d.preset === x).id, pr);
  const r4 = await rid('tuya4'), rk = await rid('knob'), rs = await rid('sos');
  await go(`device.html?id=${r4}`); await shot('remote');
  ok('remote page: the sensor mark, then one row per button (4) with what it does, no drawing', (await has('.lk-mark')) && (await count('[data-action="px-key"]')) === 4 && /Once: Movie time/.test(await txt('[data-action="px-key"][data-ch="0"]')) && /Hold: Everything off/.test(await txt('[data-action="px-key"][data-ch="3"]')) && !(await has('.rm-remote')));
  await click('[data-action="px-key"][data-ch="3"]', 500);
  ok('Button 4 → its 3 presses in a sheet (Hold → Everything off)', (await txt('.sheet-title')) === 'Button 4' && (await count('.sheet [data-action="px-press"]')) === 3 && (await txt('.sheet [data-action="px-press"][data-v="hold"] .cell-value')) === 'Everything off');
  await ev(() => UI.closeSheet()); await sl(400);
  await ev(() => { Store.state.devices.find((d) => d.name === 'TV').channels[0].on = false; Store.save(); }); await sl(300);
  await ev((i) => { Devices.remote.press(Store.device(i), 0, 'single'); Store.save(); }, r4); await sl(300);
  const pr1 = await ev(() => ({ tv: Store.state.devices.find((d) => d.name === 'TV').channels[0].on, hit: !!document.querySelector('.rm-hit[data-action="px-key"][data-ch="0"]'), mark: !!document.querySelector('.lk-mark.is-on'), word: document.querySelector('.ct-word').textContent }));
  ok('press Button 1 once → Movie time runs; its row lights up, the mark turns blue, “Pressed once”', pr1.tv && pr1.hit && pr1.mark && pr1.word === 'Pressed once', JSON.stringify(pr1));
  await go(`device.html?id=${rk}`);
  ok('knob (one button): its 5 kinds right on the page, incl. Turn right / Turn left', (await txt('.list-header[data-key="rm-h"]')) === 'When it is pressed' && (await count('[data-action="px-press"]')) === 5 && (await txt('[data-action="px-press"][data-v="rotr"] .cell-title')) === 'Turn right');
  await click('[data-action="px-press"][data-v="rotr"]', 500);
  ok('an empty press → run a scene, or something else', (await has('.sheet [data-action="px-run"][data-sid="s-movie"]')) && (await has('.sheet [data-action="px-other"]')));
  await click('.sheet [data-action="px-run"][data-sid="s-movie"]', 600);
  ok('Turn right → Movie time', (await txt('[data-action="px-press"][data-v="rotr"] .cell-value')) === 'Movie time');
  await ev(() => { Store.state.devices.find((d) => d.name === 'TV').channels[0].on = false; Store.save(); }); await sl(300);
  await ev((i) => { Devices.remote.press(Store.device(i), 0, 'rotr'); Store.save(); }, rk); await sl(500);
  ok('turning the knob right runs it', await ev(() => Store.state.devices.find((d) => d.name === 'TV').channels[0].on));
  await go(`device.html?id=${rs}`);
  await ev((i) => { Devices.remote.press(Store.device(i), 0, 'single'); Store.save(); }, rs); await sl(500); await shot('sos');
  ok('SOS: red mark, “SOS!” in red, It’s fine', (await has('.lk-mark.is-alarm')) && (await txt('.ct-word')) === 'SOS!' && (await has('.ct-word.alarm')) && (await has('[data-action="rm-ok"]')));
  await click('[data-action="rm-ok"]', 500);
  ok('It’s fine → Calm', (await txt('.ct-word')) === 'Calm');
  await go(`device-settings.html?id=${r4}`); await shot('remote-settings');
  ok('edit page: Button names, Battery low, Event History', (await has('[data-action="rm-names"]')) && /Battery low/.test(await txt('.screen') || await txt('body')) && (await has('[data-action="rs-history"]')));
  await click('[data-action="rm-names"]', 500);
  ok('Button names sheet lists the 4 buttons', (await count('.sheet [data-action="rm-rename"]')) === 4);
  await go(`device-settings.html?id=${rk}`);
  ok('knob edit page: What a press does, Turning sensitivity', /What a press does/.test(await txt('body')) && /Turning sensitivity/.test(await txt('body')));
  // a remote in the trigger sheet: a card per button, its own presses
  await go('scenario.html?new=auto');
  await click('[data-action="trig-add"]', 500);
  ok('remotes are one row each (“4 buttons”, “Press once, twice or hold”)', (await count(`[data-action="t-dev-pick"][data-id="${r4}"]`)) === 1 && /4 buttons/.test(await txt(`[data-action="t-dev-pick"][data-id="${r4}"]`)) && /Press once/.test(await txt(`[data-action="t-dev-pick"][data-id="${rk}"]`)));
  await click(`[data-action="t-dev-pick"][data-id="${r4}"]`, 500);
  ok('remote trigger sheet: a 4 × 3 table, starting on the first FREE press (Button 1 · Once is taken → Twice)', (await count('.sheet .lg-grid .lg-cell')) === 12 && (await sel()) === '0|double', await sel());
  ok('a press another scenario uses: said under the button (“Once: Movie time”), a grey dot in its circle', /Once: Movie time/.test(await txt('.sheet .lg-grid-row:nth-child(2) .lg-grid-key')) && /Hold: Everything off/.test(await txt('.sheet .lg-grid-row:nth-child(5) .lg-grid-key')) && (await has('.sheet .lg-cell.used[data-v="0|single"]')) && !(await has('.sheet .lg-used')));
  await click('.sheet [data-action="lg-pv"][data-v="0|single"]');
  ok('picking it anyway: one line under the table — both will run', /This press already starts “Movie time”\. Both will run\./.test(await txt('.sheet .lg-used')));
  await click('.sheet [data-action="lg-pv"][data-v="2|double"]');
  ok('…Button 3 · Twice', (await sel()) === '2|double'); await shot('remote-trigger');
  await ev((i) => { Devices.remote.press(Store.device(i), 3, 'hold'); Store.save(); }, r4); await sl(250);
  ok('a real press on the remote picks Button 4 · Hold and lights it', (await sel()) === '3|hold' && (await has('.sheet .lg-grid-row.hit')));
  ok('test panel on the right lists only this remote while its sheet is open', (await ev(() => [...document.querySelectorAll('#protoPanel h3')].map((x) => x.textContent).join('|'))) === 'Living room switch' && (await count('#protoPanel [data-action="pp-press"]')) === 12);
  await click(`#protoPanel [data-action="pp-press"][data-id="${r4}"][data-ch="1"][data-v="single"]`, 300);
  ok('a panel press → Button 2 · Once lights up and is chosen', (await sel()) === '1|single' && (await has('.sheet .lg-grid-row.hit')));
  await click('.sheet [data-action="lg-pv"][data-v="2|double"]');
  await click('[data-action="trig-done"]', 500);
  await click('[data-action="trig-add"]', 500); await click(`[data-action="t-dev-pick"][data-id="${rk}"]`, 500);
  ok('knob: one button → its 5 kinds as a radio list', (await count('.sheet .option[data-action="lg-press"]')) === 5 && !(await has('.sheet .lg-grid')));
  await ev((i) => { Devices.remote.press(Store.device(i), 0, 'rotr'); Store.save(); }, rk); await sl(250);
  ok('…turn the real knob right → “Turn right” is chosen and lights up', (await has('.sheet .option.rm-hit[data-v="rotr"][aria-checked="true"]')));
  await click('.sheet [data-action="lg-press"][data-v="rotl"]');
  ok('…Turn left chosen', await has('.sheet .option[data-action="lg-press"][data-v="rotl"][aria-checked="true"]'));
  await click('[data-action="trig-done"]', 500);
  const rows2 = await ev(() => [...document.querySelectorAll('[data-key="l-when"] .scn-row .cell-title')].map((x) => x.textContent).join('|'));
  ok('rows: “Button 3 pressed twice”, “Turned left”', rows2 === 'Button 3 pressed twice|Turned left', rows2);
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(results.join('\n')); console.log(results.some((r) => r.startsWith('FAIL')) ? 'SOME FAILED' : 'ALL PASS');
})();
