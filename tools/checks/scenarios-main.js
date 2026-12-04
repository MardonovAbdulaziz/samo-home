/* Main build (multi-file pages): the scenario builder + smart buttons moved in from the “logic” variant (2026-12-04).
   Checks the pages open without errors, an existing home gets the wireless switch once, old saved scenarios
   (one word per direction: above / humid / warm …) are rewritten to the one-metric form and still read right.
   node tools/checks/scenarios-main.js */
const p = require(process.env.PUPPETEER || 'puppeteer-core'); const sl = (ms) => new Promise(r => setTimeout(r, ms));
const results = []; const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
(async () => {
  const b = await p.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844 });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const root = 'file://' + require('path').resolve(__dirname, '../..') + '/';
  const go = async (u) => { await pg.goto(root + u); await sl(700); };
  const ev = (f, ...a) => pg.evaluate(f, ...a);
  await go('index.html'); await ev(() => localStorage.clear()); await go('index.html');
  ok('a fresh home has the wireless switch', await ev(() => !!Store.state.devices.find((d) => d.type === 'remote' && d.name === 'Living room switch')));
  // an existing home from before: no remote, old-format scenarios
  await ev(() => {
    const st = Store.state; st.devices = st.devices.filter((d) => d.type !== 'remote'); delete st.wave2.remote;
    const cl = st.devices.find((d) => d.type === 'climate');
    st.scenarios = [{ id: 's-old', name: 'Too warm', icon: 'temperature', manual: false, on: true, when: [{ k: 'dev', id: cl.id, ch: 0, ev: 'above', v: 27 }, { k: 'dev', id: cl.id, ch: 0, ev: 'humid', v: 70 }],
      only: [{ k: 'state', id: cl.id, ch: 0, is: 'cold' }], do: [{ k: 'notify', text: 'Hot' }], log: [] }];
    delete st.scnV3; Store.save();
  });
  await go('scenarios.html');
  const old = await ev(() => Scenarios.get('s-old'));
  ok('existing home: the wireless switch is added once', await ev(() => Store.state.devices.filter((d) => d.type === 'remote').length) === 1);
  ok('old “above / humid” triggers → one metric each', old.when[0].m === 't' && old.when[0].ev === 'above' && old.when[1].m === 'h' && old.when[1].ev === 'above', JSON.stringify(old.when));
  ok('old “cold” condition → temperature is below 18', old.only[0].k === 'value' && old.only[0].m === 't' && old.only[0].op === 'below' && old.only[0].v === 18, JSON.stringify(old.only));
  ok('…and it reads right', /^When the temperature at .+ rises above 27\.0\s°C or when the humidity at .+ rises above 70\s%, only if the temperature at .+ is below 18\.0\s°C/.test(await ev(() => Scenarios.sentence(Scenarios.get('s-old')))), await ev(() => Scenarios.sentence(Scenarios.get('s-old'))));
  ok('Scenarios page: the Buttons section (switch + relay with buttons)', (await ev(() => document.querySelectorAll('[data-action="buttons"]').length)) >= 1);
  const rid = await ev(() => Store.state.devices.find((d) => d.type === 'remote').id);
  await go('scenario.html?new=1');
  ok('the builder opens: How it starts, rocket icon', (await ev(() => !!document.querySelector('[data-action="start-open"]'))) && (await ev(() => !!document.querySelector('.edit-avatar svg'))));
  await go(`device.html?id=${rid}`);
  ok('wireless switch page: one row per button', (await ev(() => document.querySelectorAll('[data-action="px-key"]').length)) === 4);
  await go(`device-settings.html?id=${rid}`);
  ok('its settings page: the button names in General, one row each', (await ev(() => document.querySelectorAll('[data-action="rm-rename"]').length)) === 4);
  await ev(() => document.querySelector('[data-action="rm-rename"][data-ch="0"]').click()); await sl(500);
  await ev(() => { const i = document.querySelector('.sheet input, .prompt input, input'); i.value = 'Movie'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await ev(() => { const b = [...document.querySelectorAll('button')].find((x) => /^(OK|Save|Done)$/.test(x.textContent.trim())); b && b.click(); }); await sl(600);
  ok('renaming: “Movie” + “Button 1” on the same row', /Movie\s*Button 1/.test(await ev(() => document.querySelector('[data-action="rm-rename"][data-ch="0"]').innerText)), await ev(() => document.querySelector('[data-action="rm-rename"][data-ch="0"]').innerText));
  const sw = await ev(() => (Store.state.devices.find((d) => d.type === 'relay' && Scenarios.hasButtons(d) && Scenarios.keysOf(d).length > 1) || {}).id);
  if (sw) { await go(`buttons.html?id=${sw}`); ok('Buttons page of a wall switch opens', (await ev(() => document.querySelectorAll('[data-action="px-key"]').length)) > 1); }
  // air monitor (user, 2026-12-04): no “gets worse / good again” words — one measurement at a time, with a value
  await ev(() => { const st = Store.state; st.scenarios.push({ id: 's-air', name: 'Air', icon: 'dev-air', manual: false, on: true, when: [{ k: 'dev', id: 'd-air', ch: 0, ev: 'bad' }], only: [], do: [{ k: 'notify', text: 'x' }], log: [] }); delete st.scnV3; Store.save(); });
  await go('scenarios.html');
  ok('old “air gets worse” → CO2 rises above 1000 ppm', /^When CO2 at Bedroom air rises above 1000\sppm/.test(await ev(() => Scenarios.sentence(Scenarios.get('s-air')))), await ev(() => Scenarios.sentence(Scenarios.get('s-air'))));
  await go('scenario.html?new=auto');
  await ev(() => document.querySelector('[data-action="trig-add"]').click()); await sl(500);
  ok('air monitor row says what it measures', /CO2, PM2\.5 and VOC · now \d+\sppm/.test(await ev(() => document.querySelector('[data-action="t-dev-pick"][data-id="d-air"]').innerText)));
  await ev(() => document.querySelector('[data-action="t-dev-pick"][data-id="d-air"]').click()); await sl(700);
  ok('its sheet: CO2 | PM2.5 | VOC tabs, a ruler, “Now … · Excellent”', (await ev(() => [...document.querySelectorAll('#sheet .sheet-tabs button')].map((x) => x.textContent).join('|'))) === 'CO2|PM2.5|VOC'
    && (await ev(() => !!document.querySelector('#sheet .lg-ruler'))) && /^Now \d+\sppm · [A-Z]/.test(await ev(() => document.querySelector('#sheet .lg-now').textContent)));
  await go('add-device.html'); await sl(400);
  ok('Add device page opens', await ev(() => !!document.querySelector('.screen')));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(results.join('\n')); console.log(results.some((r) => r.startsWith('FAIL')) ? 'SOME FAILED' : 'ALL PASS');
})();
