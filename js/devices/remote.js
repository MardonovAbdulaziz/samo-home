/* ==========================================================================
   Remote button — device interface (source: Device_Catalog.html → “Remote Button”, 409 zigbee2mqtt devices:
   Button Scene Switch 219 · Remote 145 · Knob Dimmer Remote 43 · Panic SOS Button 2).
   What the catalog says these devices are: a battery thing that only SENDS presses (z2m `action`, 407 of 409) —
   no state of its own. 277 have one button, then 4 (64), 2 (25), 3 (14); presses are mostly single / double / hold,
   some add triple, shake (cube) or turning (knob). Settings that exist: click_mode (fast | multi), operation_mode
   (event = to the hub | command = straight to paired lights), rotation sensitivity, identify; battery (311),
   battery_low, tamper / sos on panic buttons.
   So the device page is about the buttons: the remote drawn the way it looks (round puck, row, 2×2, rocker, knob,
   Hue dimmer, SOS), the key you tap is the one listed under it, and each of its presses says what it does —
   “Nothing”, a scene, or a scenario (VARIANT “logic”: uses Scenarios.pressUsers; loaded only by that edition).
   ========================================================================== */
Devices.remote = (() => {
  const { esc, has, when } = Kit;
  const S = (d, k) => d.settings[k];

  /* press kinds, in the words people use (z2m: single, double, triple, hold/long, shake, rotate_right/left) */
  const KIND = { single: 'Press once', double: 'Press twice', triple: 'Press 3 times', hold: 'Hold', shake: 'Shake', rotr: 'Turn right', rotl: 'Turn left' };
  const F = {
    events: { name: 'Button presses', grp: 'Device page', short: 'Every press is sent to the hub' },
    battery: { name: 'Battery', grp: 'Device page', short: 'Coin cell, about 2 years' },
    sos: { name: 'SOS alarm', grp: 'Device page', short: 'A press raises an alarm' },
    tamper: { name: 'Tamper', grp: 'Device page', short: 'Cover opened or pulled off the wall' },
    keyNames: { name: 'Button names', grp: 'General', app: true, short: 'Call each button what it does', row: (d) => (keys(d).length > 1 ? Kit.row('rm-names', 'n', 'Button names', '') : '') },
    clickMode: { name: 'Button response', grp: 'Setup', type: 'choice', def: 'multi', short: 'Fast, or more kinds of press',
      opts: [['fast', 'Fast', 'Only a single press — sent at once'], ['multi', 'Once, twice and hold', 'Waits a moment to tell them apart']] },
    operationMode: { name: 'What a press does', grp: 'Setup', type: 'choice', def: 'event', short: 'Scenarios, or lights paired with it',
      opts: [['event', 'Runs your scenarios', 'Every press goes to the hub'], ['command', 'Controls paired lights directly', 'Works without the hub — only the lights it is paired with']] },
    sensitivity: { name: 'Turning sensitivity', grp: 'Setup', type: 'choice', def: 'medium', short: 'How far to turn for one step',
      opts: [['low', 'Low', 'Turn more for a change'], ['medium', 'Medium'], ['high', 'High', 'A small turn is enough']] },
    sosAlert: { name: 'SOS alert', grp: 'Notifications', type: 'fields', app: true, def: { on: true, all: true }, short: 'Who hears it when someone presses SOS',
      fields: [{ id: 'on', kind: 'tog', label: 'Alert when pressed', noSum: true }, { id: 'all', kind: 'tog', label: 'Urgent alert to everyone', hint: 'Rings even on silent phones' }] },
    lowBattery: { name: 'Battery low', grp: 'Notifications', type: 'toggle', def: true, app: true, short: 'Tell me before it stops working' },
    identify: { name: 'Find this device', grp: 'Device', type: 'action', short: 'Blinks its light', done: 'It blinks for 10 seconds' },
    history: { name: 'Press history', grp: 'Log', app: true, short: 'Every press, with the time' },
  };
  const GROUPS = ['Device page', 'General', 'Setup', 'Notifications', 'Device', 'Log'];
  const BASE = ['events', 'battery', 'history', 'lowBattery'];
  /* real models from the catalog; shape = how it is drawn, keys = its buttons, press = what each button sends */
  const PRESETS = [
    { id: 'tuya4', name: 'Tuya wireless switch, 4 buttons', model: 'TS0044', manufacturer: 'Tuya', shape: 'grid', keys: ['Button 1', 'Button 2', 'Button 3', 'Button 4'], press: ['single', 'double', 'hold'], feats: [...BASE, 'keyNames'] },
    { id: 'tuya3', name: 'Tuya wireless switch, 3 buttons', model: 'TS0043', manufacturer: 'Tuya', shape: 'row', keys: ['Button 1', 'Button 2', 'Button 3'], press: ['single', 'double', 'hold'], feats: [...BASE, 'keyNames'] },
    { id: 'tuya2', name: 'Tuya wireless switch, 2 buttons', model: 'TS0042', manufacturer: 'Tuya', shape: 'row', keys: ['Button 1', 'Button 2'], press: ['single', 'double', 'hold'], feats: [...BASE, 'keyNames'] },
    { id: 'tuya1', name: 'Tuya wireless switch, 1 button', model: 'TS0041', manufacturer: 'Tuya', shape: 'round', keys: ['Button'], press: ['single', 'double', 'hold'], feats: BASE.slice() },
    { id: 'aqaramini', name: 'Aqara wireless mini switch', model: 'WXKG11LM', manufacturer: 'Aqara', shape: 'round', keys: ['Button'], press: ['single', 'double', 'triple', 'hold'], feats: [...BASE, 'identify'] },
    { id: 'aqarah1', name: 'Aqara wireless remote switch H1, double rocker', model: 'WXKG15LM', manufacturer: 'Aqara', shape: 'row', both: true, keys: ['Left', 'Right', 'Both'], press: ['single', 'double', 'triple', 'hold'], feats: [...BASE, 'keyNames', 'clickMode', 'operationMode', 'identify'] },
    { id: 'sonoff', name: 'SONOFF wireless button', model: 'SNZB-01P', manufacturer: 'SONOFF', shape: 'round', keys: ['Button'], press: ['single', 'double', 'hold'], feats: BASE.slice() },
    { id: 'knob', name: 'Aqara smart rotary knob H1', model: 'ZNXNKG02LM', manufacturer: 'Aqara', shape: 'knob', keys: ['Knob'], press: ['single', 'double', 'hold', 'rotr', 'rotl'], feats: [...BASE, 'operationMode', 'sensitivity'] },
    { id: 'hue', name: 'Philips Hue dimmer switch', model: '324131092621', manufacturer: 'Philips', shape: 'hue', keys: ['On', 'Brighter', 'Dimmer', 'Off'], press: ['single', 'hold'], feats: [...BASE, 'keyNames'] },
    { id: 'sos', name: 'Feibit SOS button', model: 'SEB01ZB', manufacturer: 'Feibit', shape: 'sos', keys: ['SOS'], press: ['single'], feats: [...BASE, 'sos', 'sosAlert', 'tamper'] },
    { id: 'all', name: 'All features (design)', model: 'every feature on', manufacturer: 'Samo', shape: 'grid', keys: ['Button 1', 'Button 2', 'Button 3', 'Button 4'], press: ['single', 'double', 'triple', 'hold'], feats: Object.keys(F) },
  ];
  const P = (d) => PRESETS.find((p) => p.id === d.preset) || PRESETS[0];
  /** the buttons' names (the user can rename them: “Movie”, “Lights off”) */
  const keys = (d) => P(d).keys.map((k, i) => ((d.keyNames || [])[i] || k));
  /** what one button can send — “Fast” leaves only a single press (and turning, on a knob) */
  const presses = (d) => { const L = P(d).press; return has(d, 'clickMode') && S(d, 'clickMode') === 'fast' ? L.filter((k) => k === 'single' || k === 'rotr' || k === 'rotl') : L.slice(); };
  /** “Button 2”, “the Left button”, “Both buttons”, “the knob” — for sentences */
  const noun = (d, ch) => { const n = keys(d)[ch] || 'Button'; return P(d).both && ch === keys(d).length - 1 ? 'Both buttons' : /button|knob|sos/i.test(n) ? n : `${n} button`; };

  function create(presetId, opts = {}) {
    const p = PRESETS.find((x) => x.id === presetId) || PRESETS[0], now = Date.now();
    const d = Kit.base('remote', p, Object.assign({ name: p.shape === 'sos' ? 'SOS button' : p.shape === 'knob' ? 'Knob' : 'Remote' }, opts), {
      battery: 86, keyNames: null, events: [], st: { lastSeen: now - 3600000, alarmAt: 0, tamper: false },
    });
    Kit.applyDefaults(F, d);
    return d;
  }
  const applyDefaults = (d) => { Kit.applyDefaults(F, d); if (!Array.isArray(d.events)) d.events = []; };

  /** A press on the real remote. Returns words for the test panel. */
  function press(d, ch, kind) {
    if (!d.online) return 'Out of reach — the hub didn’t hear it';
    if (!presses(d).includes(kind)) kind = 'single';
    const now = Date.now();
    d.events.unshift({ action: kind, ch, t: now }); d.events.length = Math.min(d.events.length, 30);
    d.st.lastSeen = now; Kit.logEv(d, 'press', { ch, kind });
    if (has(d, 'sos')) {
      d.st.alarmAt = now; Kit.logEv(d, 'sos');
      const a = S(d, 'sosAlert'); if (!a || a.on) Kit.push(`${d.name}: SOS`, `${Kit.room(d)} · someone needs help`, 'danger');
    }
    if (has(d, 'operationMode') && S(d, 'operationMode') === 'command') return `${noun(d, ch)} · ${KIND[kind].toLowerCase()} → sent straight to its paired lights`;
    return `${noun(d, ch)} · ${KIND[kind].toLowerCase()}`;
  }
  const last = (d) => (d.events || [])[0];
  const lit = (d, ch) => { const e = last(d); return !!e && e.ch === ch && Date.now() - e.t < 1200; };
  const recent = (d) => { const e = last(d); return !!e && Date.now() - e.t < 6000; };
  function tick(d) {
    let ch = recent(d);
    if (d.st.alarmAt && Date.now() - d.st.alarmAt > 120000) { d.st.alarmAt = 0; ch = true; }
    if (has(d, 'battery') && has(d, 'lowBattery') && S(d, 'lowBattery') && d.battery <= 20 && !d.st.lowTold) { d.st.lowTold = true; Kit.push(`${d.name}: battery low`, `${d.battery} % — change it soon`, 'warn'); ch = true; }
    return ch;
  }

  /* ---------- Text ---------- */
  const PAST = { single: 'Pressed once', double: 'Pressed twice', triple: 'Pressed 3 times', hold: 'Held', shake: 'Shaken', rotr: 'Turned right', rotl: 'Turned left' };
  function word(d) {
    if (!d.online) return 'Unknown';
    if (has(d, 'sos')) return d.st.alarmAt ? 'SOS!' : 'Calm';
    return recent(d) ? PAST[last(d).action] : 'Ready';
  }
  function subText(d) {
    const e = last(d);
    if (!d.online) return `Last heard ${when(d.st.lastSeen)}`;
    if (has(d, 'sos') && d.st.alarmAt) return `Pressed ${when(d.st.alarmAt)} · ${Kit.room(d)}`;
    if (!e) return 'No presses yet — press a button to try it';
    return `Last: ${keys(d).length > 1 ? noun(d, e.ch) + ' · ' : ''}${PAST[e.action].toLowerCase()} · ${when(e.t)}`;
  }
  function tileStatus(d) {
    if (!d.online) return { text: 'Offline', tone: 'danger' };
    if (d.st.alarmAt) return { text: 'SOS!', tone: 'danger' };
    if (d.st.tamper) return { text: 'Cover open', tone: 'warn' };
    if (has(d, 'battery') && d.battery <= 20) return { text: 'Battery low', tone: 'warn' };
    const e = last(d); return { text: recent(d) ? PAST[e.action] : e ? `Last press ${when(e.t)}` : 'Ready' };
  }
  const homeTiles = (d) => { const s = tileStatus(d); return [{ ch: 0, name: d.name, icon: d.userIcon || 'dev-remote', on: false, status: s.text, tone: s.tone, alert: d.online && !!d.st.alarmAt, controllable: false, offline: !d.online }]; };

  /* ---------- The remote, drawn (also used by the scenario builder and the Buttons page) ----------
     sel = the chosen button (ring), act = the tap action; the button just pressed flashes and the LED lights. */
  function drawing(d, sel = 0, act = 'rm-key', small = false) {
    const p = P(d), K = keys(d), real = p.both ? K.slice(0, -1) : K, on = recent(d) && Date.now() - last(d).t < 1200;
    const key = (k, ch) => `<button class="rm-key ${lit(d, ch) ? 'lit' : ''}" role="radio" aria-checked="${ch === sel}" data-action="${act}" data-ch="${ch}" aria-label="${esc(k)}"><span>${esc(p.shape === 'sos' ? 'SOS' : p.shape === 'round' || p.shape === 'knob' ? '' : k)}</span></button>`;
    const body = `<div class="rm-remote rm-${p.shape}${small ? ' rm-small' : ''}${real.length < 2 && !p.both ? ' rm-one' : ''}" style="--n:${real.length}" role="radiogroup" aria-label="Which button"><i class="rm-led ${on ? 'on' : ''}"></i>
      ${p.shape === 'knob' ? `<i class="rm-turn l">${icon('refresh', 'icon')}</i><i class="rm-turn r">${icon('refresh', 'icon')}</i>` : ''}${real.map(key).join('')}</div>`;
    const both = p.both ? `<button class="chip rm-both" data-action="${act}" data-ch="${K.length - 1}" aria-pressed="${sel === K.length - 1}">Both at once</button>` : '';
    return `${body}${both}`;
  }

  /* ---------- Device page ---------- */
  const selOf = {};   // the chosen button per remote (page state)
  const PRESS_ROW = (k) => KIND[k];
  function pressRows(d, ch) {
    const SC = typeof Scenarios !== 'undefined' && Scenarios.pressUsers ? Scenarios : null;
    const does = (x) => { const r = x.do.length === 1 && x.do[0].k === 'run' && SC.get(x.do[0].sid); return r ? r.name : x.name; };
    return presses(d).map((k) => {
      const u = SC ? SC.pressUsers(d.id, ch, k) : [];
      return `<button class="cell" data-action="rm-press" data-v="${k}"><span class="cell-main cell-title">${PRESS_ROW(k)}</span>
        <span class="cell-value ${u.length ? 'lg-set' : ''}">${esc(u.length ? does(u[0]) + (u.length > 1 ? ` +${u.length - 1}` : '') : 'Nothing')}</span>${icon('chevron-right', 'chev')}</button>`;
    }).join('');
  }
  function page(d) {
    const st = d.st, K = keys(d), sel = Math.min(K.length - 1, selOf[d.id] || 0);
    let h = '';
    if (!d.online) h += Kit.banner('ban-off', 'danger', 'bolt-crossed', `Offline · Not heard since ${when(st.lastSeen)} — the battery may be empty`);
    if (st.tamper) h += Kit.banner('ban-tamper', 'danger', 'banner-error', 'Cover opened · Someone opened it or pulled it off the wall');
    if (has(d, 'battery') && d.battery <= 20) h += Kit.banner('ban-batt', 'warn', 'battery', `Battery low · ${d.battery} %`);
    if (has(d, 'operationMode') && S(d, 'operationMode') === 'command') h += Kit.banner('ban-cmd', 'info', 'round-info', 'Controls its paired lights directly · Scenarios don’t hear its presses');
    h += `<div class="pad rm-hero" data-key="scene">${drawing(d, sel)}</div>`;
    h += Kit.readout(word(d), d.online && st.alarmAt ? 'alarm' : 'closed', subText(d), '');
    if (st.alarmAt) h += `<div class="pad sm-acts" data-key="acts"><button class="btn btn-opposite" data-action="rm-ok">${icon('check')}It’s fine</button></div>`;
    h += `<div class="list-header" data-key="rm-h">${esc(K.length > 1 ? noun(d, sel) : 'When it is pressed')}</div><div class="list" data-key="rm-l">${pressRows(d, sel)}</div>
      <div class="list-footer" data-key="rm-f">${K.length > 1 ? 'Tap a button on the picture to see what its presses do.' : 'A press can run a scene, or anything a scenario can do.'}</div>`;
    h += Kit.cards([has(d, 'battery') && ['Battery', `${d.battery} %`, { wide: true, icon: 'battery', count: true }]]);
    return h + '<div style="height:28px"></div>';
  }
  function live(d, root) { UI.setNum(root.querySelector('[data-live="sub"]'), subText(d)); }
  /** an empty press: run one of your scenes, or build something else (that button and press filled in) */
  function choose(d, ch, v, from) {
    const SC = Scenarios, u = SC.pressUsers(d.id, ch, v);
    if (u.length) { UI.go(`scenario.html?id=${u[0].id}&from=${from}&dev=${d.id}`); return; }
    const scenes = SC.list().filter((x) => x.manual && !x.sys);
    UI.sheet({ title: `${keys(d).length > 1 ? noun(d, ch) + ' · ' : ''}${KIND[v].toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()), render: () =>
      (scenes.length ? UI.group('Run a scene', scenes.map((x) => `<button class="cell" data-action="rm-run" data-sid="${x.id}" data-v="${v}"><span class="cell-icon">${SC.ic(x.icon, 'icon')}</span><span class="cell-main"><span class="cell-title" style="display:block">${esc(x.name)}</span><span class="cell-sub" style="display:block">${esc(SC.summary(x))}</span></span></button>`).join('')) : '')
      + UI.group('', `<button class="cell" data-action="rm-other" data-v="${v}"><span class="cell-icon">${icon('plus-small', 'icon')}</span><span class="cell-main cell-title">Something else…</span>${icon('chevron-right', 'chev')}</button>`) });
    return { run: (sid) => { const sc = SC.get(sid); SC.upsert({ id: Store.uid('s'), name: `${keys(d).length > 1 ? noun(d, ch) : d.name} · ${KIND[v].toLowerCase()}`, icon: 'hand-stop', manual: false, on: true, when: [{ k: 'dev', id: d.id, ch, ev: 'press', v }], only: [], do: [{ k: 'run', sid }], log: [] }); UI.closeSheet(); UI.toast(`${KIND[v]} → ${sc.name}`); UI.haptic('success'); },
      other: () => UI.go(`scenario.html?new=auto&press=${d.id}:${ch}:${v}&from=${from}&dev=${d.id}`) };
  }
  function bindPage(d, ctx) {
    let pick = null, seen = (last(d) || {}).t;
    // a press from the hub shows at once (the key flashes for ~1 s) — not on the next once-a-second tick
    Store.subscribe(() => { const t = (last(d) || {}).t; if (t !== seen) { seen = t; ctx.render(); } });
    UI.on({
      'rm-key': ({ ch }) => { selOf[d.id] = +ch; ctx.render(); },
      'rm-press': ({ v }) => { pick = choose(d, Math.min(keys(d).length - 1, selOf[d.id] || 0), v, 'device'); },
      'rm-run': ({ sid }) => { pick.run(sid); ctx.render(); },
      'rm-other': () => pick.other(),
      'rm-ok': () => { d.st.alarmAt = 0; Kit.logEv(d, 'ok'); Store.save(); ctx.render(); },
    });
  }

  /* ---------- Settings (the edit page) ---------- */
  const settings = (d) => Kit.settingsHTML(F, GROUPS, d, { foot: { Setup: has(d, 'operationMode') && S(d, 'operationMode') === 'command' ? 'With “Controls paired lights directly”, presses don’t reach your scenarios.' : '' } });
  const EV = { press: 'Pressed', sos: 'SOS pressed', ok: 'Marked as fine', tamper: 'Cover opened', offline: 'Stopped answering', battery: 'New battery' };
  function bindSettings(d, ctx) {
    Kit.bindSettings(F, d, ctx);
    const EVd = Object.assign({}, EV, { press: (e) => `${keys(d).length > 1 ? noun(d, e.ch) + ' · ' : ''}${(PAST[e.kind] || 'Pressed').toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()) });
    UI.on({
      'rs-history': () => Kit.historySheet(d, EVd, 'Every press'),
      'rm-names': () => {
        const s = UI.sheet({ title: 'Button names', render: () => `<div class="list">${keys(d).map((k, i) => `<button class="cell" data-action="rm-rename" data-ch="${i}"><span class="cell-main cell-title">${esc(k)}</span><span class="cell-value">${esc(P(d).keys[i] === k ? '' : P(d).keys[i])}</span>${icon('chevron-right', 'chev')}</button>`).join('')}</div>
          <div class="list-footer">Call each button what it does — “Movie”, “Lights off”. The names show on the picture and in your scenarios.</div>` });
        UI.on({ 'rm-rename': ({ ch }) => UI.prompt({ title: 'Button name', label: P(d).keys[+ch], value: keys(d)[+ch], onOk: (v) => {
          d.keyNames = keys(d).slice(); d.keyNames[+ch] = (v || '').trim() || P(d).keys[+ch]; Store.save(); s.refresh(); ctx.render();
        } }) });
      },
    });
  }
  const about = (d) => [['Buttons', String(P(d).both ? keys(d).length - 1 : keys(d).length)], ['Presses it sends', presses(d).map((k) => KIND[k].replace('Press ', '')).join(', ')]];

  /* ---------- Prototype panel ---------- */
  function protoPanel(d) {
    return Kit.protoHead('Remote button prototype', 'Device_Catalog.html', PRESETS, d, 'Choose the real model and press its buttons.') + `
      ${keys(d).map((k, ch) => `<h3>${esc(noun(d, ch))}</h3><div class="pp-row">${presses(d).map((v) => `<button class="pp-btn" data-action="pp-press" data-ch="${ch}" data-v="${v}">${KIND[v]}</button>`).join('')}</div>`).join('')}
      <div class="pp-row">${Kit.ppBtn('pp-tamper', d.st.tamper ? '📍 Close the cover' : '🪛 Open the cover', has(d, 'tamper'))}${Kit.ppBtn('pp-batt', d.battery <= 20 ? '🔋 New battery' : '🔋 Battery low', has(d, 'battery'))}${Kit.ppBtn('pp-online', d.online ? '📴 Out of reach' : '📶 In reach again')}</div>` + Kit.protoFeatures(F, GROUPS, d);
  }
  function bindProto(d, ctx) {
    Kit.bindProto(F, PRESETS, d, ctx, {
      'pp-press': ({ ch, v }) => press(d, +ch, v),
      'pp-tamper': () => { d.st.tamper = !d.st.tamper; if (d.st.tamper) { Kit.logEv(d, 'tamper'); Kit.push(`${d.name}: cover opened`, Kit.room(d), 'warn'); } },
      'pp-batt': () => { if (d.battery <= 20) { d.battery = 100; d.st.lowTold = false; Kit.logEv(d, 'battery'); } else d.battery = 12; },
      'pp-online': () => { d.online = !d.online; if (!d.online) Kit.logEv(d, 'offline'); else d.st.lastSeen = Date.now(); },
    }, (dd) => { dd.keyNames = null; dd.events = []; selOf[dd.id] = 0; });
  }

  return {
    label: 'Remote button', F, PRESETS, GROUPS, KIND, create, applyDefaults, defaultName: 'Remote',
    icon: (d) => (d && d.userIcon) || 'dev-remote', describe: (p) => `${p.manufacturer} · ${p.shape === 'sos' ? 'SOS button' : p.shape === 'knob' ? 'rotary knob' : `${p.both ? p.keys.length - 1 : p.keys.length}-button remote`}`,
    historyValue: (d) => (has(d, 'history') ? (last(d) ? when(last(d).t) : 'Nothing yet') : null),
    keys, presses, noun, drawing, press, choose,
    homeTiles, page, bindPage, live, settings, bindSettings, about, tick, busy: (d) => recent(d) || !!d.st.alarmAt,
    protoPanel, bindProto,
  };
})();
