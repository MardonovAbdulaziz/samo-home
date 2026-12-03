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
  const go = async (route) => { await pg.goto(F + '#/' + route); await pg.reload(); await sl(700); };
  const click = async (sel, wait = 350) => { const r = await ev((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sl(wait); return r; };
  const has = (sel) => ev((s) => !!document.querySelector(s), sel);
  const count = (sel) => ev((s) => document.querySelectorAll(s).length, sel);
  const txt = (sel) => ev((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const id = (name) => ev((n) => Store.state.devices.find((d) => d.name === n).id, name);
  await pg.goto(F); await ev(() => { localStorage.clear(); window.name = ''; }); await go('scenarios.html');

  // the Scenarios page: examples of every layer + a Buttons section
  ok('seeded: a scene, three automations', (await ev(() => Scenarios.list().filter((s) => !s.sys).map((s) => s.id).join(','))) === 's-movie,s-warm,s-hall,s-btn');
  ok('Buttons section: one card for the 3-key switch', (await count('[data-action="buttons"]')) === 1 && /3 buttons · 1 of 9 presses/.test(await txt('[data-action="buttons"]')), await txt('[data-action="buttons"]'));
  ok('card says Close the loop shortly', /back below 25\.0\s°C\.$/.test(await txt('[data-key="sa-s-warm"] .scn-sent')), await txt('[data-key="sa-s-warm"] .scn-sent'));
  await shot('list');
  await click('[data-action="plus"]', 900);
  ok('+ opens the builder at once', (await ev(() => window.__ROUTE.page)) === 'scenario.html');

  // 1 · How it starts — nothing else until it is chosen
  ok('new: only How it starts is shown', (await count('.lg-start-card')) === 2 && !(await has('[data-key="h-when"]')) && !(await has('[data-key="h-do"]')) && !(await has('.footer-cta.shown')));
  await shot('new');
  await click('[data-action="start"][data-v="auto"]');
  ok('Automatically → Trigger shows, Only if / Then do wait for a trigger', (await has('[data-key="h-when"]')) && !(await has('[data-key="h-only"]')) && !(await has('[data-key="h-do"]')));

  // the sensor sheet: one metric at a time
  const sensor = await id('Bedroom sensor');
  await click('[data-action="trig-add"]', 500); await click(`[data-action="t-dev-pick"][data-id="${sensor}"]`, 500);
  const tabs = await ev(() => [...document.querySelectorAll('.sheet-tabs [data-action="lg-part"]')].map((x) => x.textContent).join('|'));
  ok('sensor sheet: tabs Temperature | Humidity, no mixed four-row list', tabs === 'Temperature|Humidity' && !(await has('.sheet [role="radio"].option')), tabs);
  ok('two ways only: Rises above | Drops below', (await ev(() => [...document.querySelectorAll('.sheet [data-action="lg-op"]')].map((x) => x.textContent).join('|'))) === 'Rises above|Drops below');
  ok('value 27.0 °C with the reading now', /^27\.0\s°C$/.test(await txt('.sheet .ir-temp b')) && /^Now \d/.test(await txt('.sheet .ir-temp span')), await txt('.sheet .ir-temp'));
  await shot('temp');
  await click('.sheet [data-action="lg-op"][data-v="below"]'); await click('.sheet [data-action="lg-v"][data-d="-1"]');
  ok('Drops below → its own value (18 → 17.5)', /^17\.5\s°C$/.test(await txt('.sheet .ir-temp b')) && /drops below 17\.5/.test(await txt('.lg-say')), await txt('.lg-say'));
  await click('.sheet-tabs [data-action="lg-part"][data-v="m:h"]');
  ok('Humidity tab: % and its own value', /^70\s%$/.test(await txt('.sheet .ir-temp b')) && /humidity/.test(await txt('.lg-say')), await txt('.sheet .ir-temp b'));
  await shot('hum');
  await click('[data-action="trig-done"]', 500);
  ok('trigger saved as one metric', (await txt('[data-key="l-when"] .scn-row .cell-title')) === 'Humidity rises above 70 %' && (await txt('[data-key="l-when"] .scn-row .cell-sub')) === 'Bedroom sensor', await txt('[data-key="l-when"] .scn-row'));
  ok('now Only if and Then do show', (await has('[data-key="h-only"]')) && (await has('[data-key="h-do"]')));

  // the wall switch: drawing + Once | Twice | Hold (not nine rows)
  const sw = await id('Kitchen switch');
  await click('[data-action="trig-add"]', 500);
  ok('the switch is ONE entry in the trigger list', (await count(`[data-action="t-dev-pick"][data-id="${sw}"]`)) === 1 && /3 buttons/.test(await txt(`[data-action="t-dev-pick"][data-id="${sw}"]`)));
  await click(`[data-action="t-dev-pick"][data-id="${sw}"]`, 500);
  ok('switch sheet: 3 keys drawn + 3 presses, no long list', (await count('.sheet .lg-plate .lg-key')) === 3 && (await count('.sheet [data-action="lg-press"]')) === 3 && !(await has('.sheet .option')));
  await click('.sheet [data-action="lg-key"][data-ch="1"]'); await click('.sheet [data-action="lg-press"][data-v="hold"]');
  ok('pick Middle + Hold', (await ev(() => document.querySelector('.sheet .lg-key[aria-checked="true"]').dataset.ch)) === '1' && /Middle \(Under-cabinet\) button on Kitchen switch is held/.test(await txt('.lg-say')), await txt('.lg-say'));
  await shot('switch');
  await click('.sheet-tabs [data-action="lg-part"][data-v="ev"]');
  ok('Light on / off tab: same drawing, Turns on | Turns off', (await count('.sheet .lg-plate .lg-key')) === 3 && (await ev(() => [...document.querySelectorAll('.sheet [data-action="lg-ev"]')].map((x) => x.textContent).join('|'))) === 'Turns on|Turns off');
  await click('.sheet-tabs [data-action="lg-part"][data-v="press"]'); await click('.sheet [data-action="lg-key"][data-ch="1"]'); await click('.sheet [data-action="lg-press"][data-v="hold"]');
  await click('[data-action="trig-done"]', 500);
  const rows = await ev(() => [...document.querySelectorAll('[data-key="l-when"] .scn-row .cell-title')].map((x) => x.textContent.replace(/\s+/g, ' ')).join('|'));
  ok('press trigger row: “Middle button pressed and held”', rows === 'Humidity rises above 70 %|Middle button pressed and held', rows);

  // Only if: a measured value with Is above | Is below
  await click('[data-action="cond-add"]', 500); await click(`[data-action="c-dev-pick"][data-id="${sensor}"]`, 500);
  ok('Only if sheet: Is above | Is below', (await ev(() => [...document.querySelectorAll('.sheet [data-action="lg-op"]')].map((x) => x.textContent).join('|'))) === 'Is above|Is below' && /^Runs only if the temperature/.test(await txt('.lg-say')));
  await click('[data-action="cond-done"]', 500);

  // Then do: light → Keep last setting | Customize; then Close the loop
  const hall = await id('Hall light'), lamp = await id('Living room light');
  await click('[data-action="act-add"]', 500); await click(`[data-action="a-dev-pick"][data-id="${lamp}"]`, 500);
  ok('light action: Keep last setting | Customize', (await ev(() => [...document.querySelectorAll('.sheet [data-action="do-keep"]')].map((x) => x.textContent).join('|'))) === 'Keep last setting|Customize' && (await has('.sheet [data-action="do-keep"][data-v="keep"].on')));
  await click('[data-action="act-done"]', 500);
  ok('Close the loop appears once a device is in Then do', await has('[data-action="close-add"]'));
  await click('[data-action="close-add"]', 500);
  ok('closing step: back by the trigger device, at a time, after a while', (await has(`[data-action="cl-dev"][data-id="${sensor}"]`)) && (await has('[data-action="cl-time"]')) && (await has('[data-action="cl-after"]')));
  await click(`[data-action="cl-dev"][data-id="${sensor}"]`, 500);
  ok('back by the sensor: the other way, a little lower (Drops below 60 %)', (await has('.sheet [data-action="lg-op"][data-v="below"].on')) && /^60\s%$/.test(await txt('.sheet .ir-temp b')) && /^Puts things back when/.test(await txt('.lg-say')), await txt('.sheet .ir-temp b'));
  await click('[data-action="cwhen-done"]', 900);
  ok('then: “What goes back?” lists only this scenario’s devices', (await txt('.sheet-title')) === 'What goes back?' && (await count('.sheet [data-action="cdo-pick"]')) === 1);
  await click('.sheet [data-action="cdo-pick"]', 500);
  ok('it suggests the opposite (Turn off)', await has('.sheet [data-action="do-pick"][data-v="off"].on'));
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
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Bedroom sensor'); d.st.t = 28; Store.save(); }); await sl(300);
  const fanOn = await ev(() => Store.state.devices.find((d) => d.name === 'Fan').channels[0].on);
  await ev(() => { const d = Store.state.devices.find((x) => x.name === 'Bedroom sensor'); d.st.t = 24.5; Store.save(); }); await sl(300);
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
  ok('Only if not met → skipped, the history says why', sk && !sk.ok && /^Skipped — the temperature at Bedroom sensor is/.test(sk.text), JSON.stringify(sk));

  // the Buttons page: one key at a time, three presses
  await go(`buttons.html?id=${sw}`); await shot('buttons');
  ok('Buttons page: the switch drawn, 3 rows for the chosen key', (await count('.lg-plate-big .lg-key')) === 3 && (await count('[data-action="press"]')) === 3 && (await txt('[data-key="h"]')) === 'Left button · Main lights');
  await click('[data-action="key"][data-ch="2"]');
  ok('Right key: “Press twice” → Movie time (what it does, not the rule’s name)', (await txt('[data-action="press"][data-v="double"] .cell-value')) === 'Movie time' && /Also switches Extractor fan/.test(await txt('[data-action="press"][data-v="single"]')));
  await click('[data-action="key"][data-ch="0"]'); await click('[data-action="press"][data-v="hold"]', 500);
  ok('an empty press: run a scene, or something else', (await has('.sheet [data-action="run"][data-sid="s-movie"]')) && (await has('.sheet [data-action="other"]')));
  await click('.sheet [data-action="run"][data-sid="s-movie"]', 500);
  ok('Left · Hold → Movie time (saved as an automation)', (await txt('[data-action="press"][data-v="hold"] .cell-value')) === 'Movie time' && (await ev(() => Scenarios.pressUsers(Store.state.devices.find((d) => d.name === 'Kitchen switch').id, 0, 'hold').length)) === 1);
  await click('[data-action="press"][data-v="double"]', 500);
  await click('.sheet [data-action="other"]', 900);
  ok('Something else → the builder with that key and press filled in', (await ev(() => window.__ROUTE.page)) === 'scenario.html' && (await txt('[data-key="l-when"] .scn-row .cell-title')) === 'Left button pressed twice' && (await has('.lg-start-card[data-v="auto"][aria-checked="true"]')));

  // a scene: no Trigger, no “Run a scene” (a scene can't run a scene), Close the loop after a while
  await go('scenario.html?id=s-movie');
  ok('scene: I tap it, no Trigger / Only if', (await has('.lg-start-card[data-v="tap"][aria-checked="true"]')) && !(await has('[data-key="h-when"]')) && !(await has('[data-key="h-only"]')));
  await click('[data-action="act-add"]', 500);
  ok('a scene can’t run another scene', !(await has('.sheet [data-action="a-run"]')));
  await ev(() => UI.closeSheet()); await sl(400);
  await click('[data-action="close-add"]', 500);
  ok('scene closing step: no trigger device, time or after', !(await has('[data-action="cl-dev"]')) && (await has('[data-action="cl-after"]')));
  await click('[data-action="cl-after"]', 500); await click('.sheet [data-action="cl-after-v"][data-v="120"]'); await click('[data-action="cwhen-done"]', 900);
  ok('After 2 h → What goes back? (4 devices)', (await count('.sheet [data-action="cdo-pick"]')) === 4);
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(results.join('\n')); console.log(results.some((r) => r.startsWith('FAIL')) ? 'SOME FAILED' : 'ALL PASS');
})();
