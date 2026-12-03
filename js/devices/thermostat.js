/* ==========================================================================
   Thermostat — radiator valves (TRV) and wall thermostats for floor heating / a boiler.
   VARIANT ONLY (dist/samo-home-steppers.html, tools/bundle.py --edition steppers): the main build does not load it.
   Features from zigbee2mqtt thermostats (Aqara E1, SONOFF TRVZB, Danfoss Ally, Tuya TV02, Moes BHT-002).
   Rule: show a control only if the paired thermostat has it.
   Page (relay / valve layout): the power toggle (label = Heating / On / Off) → the set temperature with − + (the AC
   panel's stepper) → mode → boost / schedule rows → info cards. Home tile: − 21.5 °C + under the name while it is on.
   ========================================================================== */
Devices.thermostat = (() => {
  const { esc, has, when } = Kit;
  const S = (d, k) => d.settings[k];

  const F = {
    heat: { name: 'Heating on / off', grp: 'Device page', short: 'Turns the heating on or off' },
    target: { name: 'Set temperature', grp: 'Device page', short: 'The temperature it keeps, in 0.5 °C steps' },
    modes: { name: 'Eco & Away', grp: 'Device page', short: 'One tap to a lower temperature at night or when nobody is home' },
    schedule: { name: 'Schedule', grp: 'Device page', short: 'Warm in the morning and evening, cooler at night — every day' },
    boost: { name: 'Boost', grp: 'Device page', short: 'Opens fully for 5 minutes — quick warmth' },
    valve: { name: 'Valve opening', grp: 'Device page', short: 'How far the radiator valve is open' },
    humidity: { name: 'Humidity', grp: 'Device page', short: 'Relative humidity in the room' },
    floor: { name: 'Floor temperature', grp: 'Device page', short: 'A probe under the floor' },
    battery: { name: 'Battery', grp: 'Device page', short: 'Radiator valves run on 2 × AA, about a year' },

    temps: { name: 'Eco & Away temperatures', grp: 'Temperatures', type: 'fields', def: { eco: 18, away: 16 }, short: 'What Eco and Away keep',
      fields: [{ id: 'eco', label: 'Eco', unit: '°C', min: 5, max: 30, step: 0.5 }, { id: 'away', label: 'Away', unit: '°C', min: 5, max: 30, step: 0.5 }] },
    limits: { name: 'Lowest & highest', grp: 'Temperatures', type: 'fields', def: { min: 5, max: 30 }, short: 'The range anyone can set — on the device and in the app',
      fields: [{ id: 'min', label: 'Lowest', unit: '°C', min: 5, max: 20, step: 0.5 }, { id: 'max', label: 'Highest', unit: '°C', min: 20, max: 35, step: 0.5 }] },
    frost: { name: 'Frost protection', grp: 'Temperatures', type: 'toggle', def: true, short: 'Even when off, it heats if the room drops to 5 °C' },
    window: { name: 'Open window', grp: 'Thermostat', type: 'toggle', def: true, short: 'Stops heating when the room suddenly gets colder — someone opened a window' },
    calibration: { name: 'Correction', grp: 'Thermostat', type: 'number', def: 0, min: -5, max: 5, step: 0.5, unit: '°C', label: 'Add to the reading',
      short: 'If it reads a little high or low next to a trusted thermometer, correct it here', summary: (d, v) => (v ? `${v > 0 ? '+' : ''}${v} °C` : 'Off') },
    sensor: { name: 'Which sensor it follows', grp: 'Thermostat', type: 'choice', def: 'room', opts: [['room', 'Room', 'The sensor inside the thermostat'], ['floor', 'Floor', 'The probe under the floor'], ['both', 'Room, floor not above 27 °C', 'Comfortable air, a floor that stays safe for wood']],
      short: 'Room air or the floor probe' },
    childLock: { name: 'Child lock', grp: 'Thermostat', type: 'toggle', def: false, short: 'The buttons on the thermostat do nothing' },
    identify: { name: 'Find this device', grp: 'Thermostat', type: 'action', short: 'Blinks its screen', done: 'The thermostat is blinking' },
    notify: { name: 'Heating notifications', grp: 'Notifications', type: 'fields', def: { window: true, cold: true, battery: true }, short: 'Which events send a push message',
      fields: [{ id: 'window', kind: 'tog', label: 'Window open — heating paused' }, { id: 'cold', kind: 'tog', label: 'Room below 12 °C' }, { id: 'battery', kind: 'tog', label: 'Battery low' }] },
    awayAll: { name: 'Away when everyone leaves', grp: 'Automation', type: 'toggle', app: true, def: false, short: 'Our hub switches to Away when the last phone leaves home' },
    history: { name: 'Temperature history', grp: 'Log', app: true, short: 'Room temperature and every change' },
  };
  const GROUPS = ['Device page', 'Temperatures', 'Thermostat', 'Notifications', 'Automation', 'Log'];
  const PRESETS = [
    { id: 'aqarae1', name: 'Aqara radiator thermostat E1', model: 'SRTS-A01', manufacturer: 'Aqara', kind: 'radiator', feats: ['heat', 'target', 'modes', 'schedule', 'valve', 'battery', 'temps', 'limits', 'window', 'calibration', 'childLock', 'notify', 'awayAll', 'history'] },
    { id: 'trvzb', name: 'SONOFF radiator valve', model: 'TRVZB', manufacturer: 'SONOFF', kind: 'radiator', feats: ['heat', 'target', 'schedule', 'valve', 'battery', 'limits', 'frost', 'window', 'calibration', 'childLock', 'notify', 'history'] },
    { id: 'tv02', name: 'Tuya radiator valve with Boost', model: 'TV02-Zigbee', manufacturer: 'Tuya', kind: 'radiator', feats: ['heat', 'target', 'modes', 'boost', 'valve', 'battery', 'temps', 'frost', 'window', 'childLock', 'notify', 'history'] },
    { id: 'bht', name: 'Moes floor heating thermostat', model: 'BHT-002-GCLZB', manufacturer: 'Moes', kind: 'floor', feats: ['heat', 'target', 'modes', 'schedule', 'floor', 'temps', 'limits', 'calibration', 'sensor', 'childLock', 'notify', 'awayAll', 'history'] },
    { id: 'boiler', name: 'Wall thermostat for a boiler', model: 'ZWT198', manufacturer: 'Tuya', kind: 'boiler', feats: ['heat', 'target', 'modes', 'humidity', 'temps', 'limits', 'calibration', 'childLock', 'notify', 'awayAll', 'history'] },
    { id: 'all', name: 'All features (design)', model: 'every feature on', manufacturer: 'Samo', kind: 'radiator', feats: Object.keys(F) },
  ];
  const ICON = { radiator: 'dev-radiator', floor: 'dev-thermostat', boiler: 'dev-thermostat' };
  const kindOf = (d) => (PRESETS.find((p) => p.id === d.preset) || PRESETS[0]).kind;
  const MODE = [['manual', 'Manual'], ['schedule', 'Schedule'], ['eco', 'Eco'], ['away', 'Away']];
  const STEP = 0.5, BOOST = 300;

  function create(presetId, opts = {}) {
    const p = PRESETS.find((x) => x.id === presetId) || PRESETS[0], now = Date.now();
    const d = Kit.base('thermostat', p, opts, {
      battery: 76, on: true, target: 21.5, mode: 'manual',
      plan: [{ at: '06:30', t: 21.5 }, { at: '09:00', t: 18 }, { at: '17:30', t: 21.5 }, { at: '23:00', t: 18 }],
      st: { t: 20.4, h: 44, floor: 25.5, heating: true, valve: 40, window: false, boostEnd: 0, lastSeen: now - 60000 },
      phys: { t: 20.4, out: 15, window: false },
    });
    if (kindOf(d) !== 'radiator') d.protocol = 'Zigbee 3.0 · mains';
    Kit.applyDefaults(F, d);
    return d;
  }
  const applyDefaults = (d) => { Kit.applyDefaults(F, d); d.plan = d.plan || []; };
  const lim = (d) => (has(d, 'limits') ? S(d, 'limits') : { min: 5, max: 30 });
  const fmt = (v) => `${(+v).toFixed(1)} °C`;
  const room = (d) => d.st.t + (has(d, 'calibration') ? S(d, 'calibration') : 0);
  const battLow = (d) => has(d, 'battery') && d.battery <= 20;
  const boosting = (d) => d.st.boostEnd > Date.now();
  const paused = (d) => has(d, 'window') && S(d, 'window') && d.st.window;
  const isOn = (d) => d.online && d.on;
  /** The schedule's period right now: the last one that has started (before the first → yesterday's last). */
  function period(d) {
    const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), mins = (p) => +p.at.slice(0, 2) * 60 + +p.at.slice(3);
    const done = d.plan.filter((p) => mins(p) <= m);
    return done.length ? done[done.length - 1] : d.plan[d.plan.length - 1];
  }
  /** The temperature it is keeping now (mode decides). */
  function goal(d) {
    if (d.mode === 'eco' && has(d, 'modes')) return S(d, 'temps').eco;
    if (d.mode === 'away' && has(d, 'modes')) return S(d, 'temps').away;
    if (d.mode === 'schedule' && has(d, 'schedule') && d.plan.length) return period(d).t;
    return d.target;
  }
  const modeName = (d) => (MODE.find((m) => m[0] === d.mode) || MODE[0])[1];

  /* ---------- Behaviour ---------- */
  function setOn(d, on, by = 'app') {
    if (!d.online || d.on === on) return;
    d.on = on; if (!on) d.st.boostEnd = 0;
    Kit.logEv(d, on ? 'on' : 'off', { by });
  }
  /** − / +: one 0.5 °C step from the temperature it keeps now. Eco / Away / Schedule hand over to Manual
      (that is what the real thermostats do when you turn the knob). */
  function nudge(d, dir) {
    if (!isOn(d) || !has(d, 'target')) return false;
    const L = lim(d), v = Math.max(L.min, Math.min(L.max, Math.round((goal(d) + STEP * dir) / STEP) * STEP));
    if (v === goal(d) && d.mode === 'manual') return false;
    d.target = v; d.mode = 'manual';
    Kit.logEv(d, 'set', { v });
    return true;
  }
  const canNudge = (d, dir) => isOn(d) && (dir > 0 ? goal(d) < lim(d).max : goal(d) > lim(d).min);

  function tick(d) {
    if (!d.online) return false;
    const st = d.st, ph = d.phys, before = `${st.t.toFixed(1)}|${st.heating}|${st.valve}|${st.window}|${Math.round(st.floor)}`;
    // the window: the room cools fast; with "Open window" on, the thermostat notices and stops
    if (ph.window && has(d, 'window') && S(d, 'window') && !st.window) { st.window = true; Kit.logEv(d, 'window'); if (has(d, 'notify') && S(d, 'notify').window) Kit.push(`${d.name}: window open`, 'Heating paused until the room warms again', 'warn', d); }
    if (!ph.window && st.window) { st.window = false; Kit.logEv(d, 'windowClosed'); }
    const want = goal(d), frost = !d.on && has(d, 'frost') && S(d, 'frost') && ph.t < 5;
    let heat = (isOn(d) || frost) && !paused(d) && (boosting(d) || (st.heating ? ph.t < want + 0.2 : ph.t < want - 0.3));
    if (frost) heat = ph.t < 6;
    st.heating = !!heat;
    st.valve = !has(d, 'valve') ? 0 : boosting(d) ? 100 : heat ? Math.max(15, Math.min(100, Math.round((want - ph.t + 0.5) * 50 / 5) * 5)) : 0;
    // the room (demo speed: about a degree a minute)
    ph.t += heat ? 0.018 : (ph.out - ph.t) * 0.0015;
    if (ph.window) ph.t -= 0.03;
    st.t = Math.round(ph.t * 10) / 10;
    if (has(d, 'floor')) st.floor += heat ? 0.03 : (ph.t - st.floor) * 0.01;
    if (st.boostEnd && !boosting(d)) { st.boostEnd = 0; Kit.logEv(d, 'boostDone'); }
    if (st.t < 12 && !st.coldSent && has(d, 'notify') && S(d, 'notify').cold) { st.coldSent = true; Kit.push(`${d.name}: room is cold`, `${fmt(room(d))} — is the heating working?`, 'warn', d); }
    if (st.t >= 13) st.coldSent = false;
    st.lastSeen = Date.now();
    return before !== `${st.t.toFixed(1)}|${st.heating}|${st.valve}|${st.window}|${Math.round(st.floor)}` || boosting(d);
  }

  /* ---------- Text ---------- */
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function label(d) {
    if (!d.online) return 'Offline';
    if (!d.on) return 'Off';
    if (paused(d)) return 'Paused';
    return d.st.heating ? 'Heating' : 'On';
  }
  function subText(d) {
    if (!d.online) return `Last report ${when(d.st.lastSeen)}`;
    if (paused(d)) return 'Window open — heating paused';
    if (boosting(d)) return `Boost · ${mmss((d.st.boostEnd - Date.now()) / 1000)} left`;
    if (!d.on) return `Room ${fmt(room(d))}`;
    return `Room ${fmt(room(d))} · ${d.st.heating ? 'heating to' : 'keeps'} ${fmt(goal(d))}`;
  }
  function tileStatus(d) {
    if (!d.online) return { text: 'Offline', tone: 'danger' };
    if (paused(d)) return { text: 'Window open', tone: 'warn' };
    if (battLow(d)) return { text: 'Battery low', tone: 'warn' };
    if (!d.on) return { text: `Off · ${fmt(room(d))}` };
    return { text: `${boosting(d) ? 'Boost' : d.st.heating ? 'Heating' : 'On'} · ${fmt(room(d))}` };
  }
  const homeTiles = (d) => {
    const s = tileStatus(d);
    return [{ ch: 0, name: d.name, icon: ICON[kindOf(d)], on: isOn(d), accent: 'var(--primary)', status: s.text, tone: s.tone,
      controllable: has(d, 'heat') && d.online, offline: !d.online,
      // the variant tile stepper (js/variant-steppers.js): always under the name (the tile keeps one height); live while on
      step: has(d, 'target') ? { open: d.on && d.online, value: fmt(goal(d)), down: canNudge(d, -1), up: canNudge(d, 1), what: 'temperature' } : null }];
  };
  const toggle = (d) => setOn(d, !d.on);
  const tileCmd = (d, i, c) => nudge(d, c === 'up' ? 1 : -1);

  /* ---------- Device page ---------- */
  function page(d) {
    const st = d.st, on = isOn(d), k = kindOf(d);
    let h = '';
    if (!d.online) h += Kit.banner('ban-off', 'danger', 'bolt-crossed', `<b>Offline</b> · No report since ${when(st.lastSeen)}`);
    if (paused(d)) h += Kit.banner('ban-win', 'warn', 'banner-error', '<b>Window open</b> · Heating paused. It starts again when the window is closed.');
    if (battLow(d)) h += Kit.banner('ban-batt', 'warn', 'battery', `<b>Battery low · ${d.battery} %</b> · Replace the 2 AA batteries`);
    // 1. on / off — the same big toggle as relay, light and valve; its label is the state
    if (has(d, 'heat')) h += `<div class="power-area" data-key="toggle"><button class="power-toggle" aria-pressed="${on}" data-action="th-tap" ${d.online ? '' : 'disabled'} aria-label="Turn ${d.on ? 'off' : 'on'} ${esc(d.name)}">
        <span class="label">${label(d)}</span><span class="knob"><img class="pwr" src="assets/icons/power.svg" width="36" height="36" alt=""></span></button>
        <div class="t-sm c-secondary power-sub" data-num data-live="sub">${esc(subText(d))}</div></div>`;
    // 2. the set temperature: the AC panel's − 24° + (grey and locked while off)
    if (has(d, 'target')) h += `<div class="pad ir-ac ${on ? 'on' : ''}" data-key="target" style="margin-top:24px"><div class="ir-ac-top" style="margin-bottom:0">
        <button class="ir-step" data-action="th-t" data-v="-1" ${canNudge(d, -1) ? '' : 'disabled'} aria-label="Cooler">−</button>
        <div class="ir-temp"><b data-num>${(+goal(d)).toFixed(1)}°</b><span>${on ? (d.mode === 'schedule' ? `Schedule · until ${nextAt(d)}` : 'Set temperature') : 'Turn on to change'}</span></div>
        <button class="ir-step" data-action="th-t" data-v="1" ${canNudge(d, 1) ? '' : 'disabled'} aria-label="Warmer">+</button></div></div>`;
    // 3. mode
    const modes = MODE.filter(([m]) => m === 'manual' || (m === 'schedule' ? has(d, 'schedule') : has(d, 'modes')));
    if (modes.length > 1) h += `<div class="pad" data-key="mode" style="margin-top:24px"><div class="segmented">${modes.map(([m, l]) => `<button class="${d.mode === m ? 'on' : ''}" data-action="th-mode" data-v="${m}" ${on ? '' : 'disabled'}>${l}</button>`).join('')}</div></div>`;
    // 4. boost / schedule
    const dis = on ? '' : 'aria-disabled="true"', rows = [];
    if (has(d, 'boost')) rows.push(`<button class="cell has-icon" data-action="th-boost" ${dis}><span class="cell-icon">${icon('dev-flame')}</span><span class="cell-main cell-title">${boosting(d) ? 'Stop boost' : 'Boost for 5 min'}</span><span class="cell-value" data-num data-live="th-boost">${boosting(d) ? `${mmss((st.boostEnd - Date.now()) / 1000)} left` : ''}</span>${icon('chevron-right', 'chev')}</button>`);
    if (has(d, 'schedule')) rows.push(`<button class="cell has-icon" data-action="th-sched"><span class="cell-icon">${icon('clock')}</span><span class="cell-main cell-title">Schedule</span><span class="cell-value">${d.plan.length} times a day</span>${icon('chevron-right', 'chev')}</button>`);
    if (rows.length) h += `<div class="list" data-key="rows" style="margin-top:24px">${rows.join('')}</div>`;
    h += Kit.cards([
      ['Room', fmt(room(d)), { count: true }],
      has(d, 'humidity') && ['Humidity', `${st.h} %`, { count: true }],
      has(d, 'floor') && ['Floor', fmt(st.floor), { count: true }],
      has(d, 'valve') && ['Valve open', `${st.valve} %`, { count: true }],
      has(d, 'battery') && [battLow(d) ? 'Battery · replace soon' : 'Battery', `${d.battery} %`, { wide: true, icon: 'battery', count: true }],
    ]);
    return h + '<div style="height:28px"></div>';
  }
  function nextAt(d) { const p = period(d), i = d.plan.indexOf(p); return d.plan[(i + 1) % d.plan.length].at; }
  function live(d, root) {
    UI.setNum(root.querySelector('[data-live="sub"]'), subText(d));
    const b = root.querySelector('[data-live="th-boost"]'); if (b) UI.setNum(b, boosting(d) ? `${mmss((d.st.boostEnd - Date.now()) / 1000)} left` : '');
  }
  function openSchedule(d, ctx) {
    const s = UI.sheet({
      title: 'Schedule', sub: 'The same every day. Stored in the thermostat — works without our hub.',
      render: () => `<div class="list">${d.plan.map((p, i) => `<div class="cell"><span class="cell-main cell-title">From ${p.at}</span>${Kit.stepper('th-p', i, fmt(p.t), p.t <= lim(d).min, p.t >= lim(d).max)}</div>`).join('')}</div>
        <div class="list-footer">${d.mode === 'schedule' ? 'Schedule is on.' : 'Choose Schedule on the device page to follow it.'}</div>`,
      footer: '<button class="btn btn-glass btn-block" data-action="sheet-close">Done</button>',
    });
    UI.on({ 'th-p': ({ n, d: dir }) => { const p = d.plan[+n]; p.t = Math.max(lim(d).min, Math.min(lim(d).max, p.t + STEP * +dir)); Store.save(); ctx.render(); s.refresh(); } });
  }
  function bindPage(d, ctx) {
    const commit = () => { Store.save(); ctx.render(); };
    UI.on({
      'th-tap': () => { setOn(d, !d.on); commit(); },
      'th-t': ({ v }) => { if (nudge(d, +v)) commit(); },
      'th-mode': ({ v }) => { if (!isOn(d)) return; d.mode = v; Kit.logEv(d, 'mode', { v }); commit(); },
      'th-boost': () => { if (!isOn(d)) return; d.st.boostEnd = boosting(d) ? 0 : Date.now() + BOOST * 1000; Kit.logEv(d, d.st.boostEnd ? 'boost' : 'boostDone'); commit(); },
      'th-sched': () => openSchedule(d, ctx),
    });
  }

  /* ---------- Settings ---------- */
  const FK = (d) => (kindOf(d) === 'floor' ? F : Object.assign({}, F, { sensor: Object.assign({}, F.sensor, { hidden: true }) }));
  function settings(d) { return Kit.settingsHTML(FK(d), GROUPS, d, { foot: { Temperatures: 'Stored in the thermostat — it keeps them without our hub.', Automation: 'Our hub runs this, even without internet.' } }); }
  const EV = {
    on: (e) => `Turned on${e.by && e.by !== 'app' ? ' · ' + e.by : ''}`, off: (e) => `Turned off${e.by && e.by !== 'app' ? ' · ' + e.by : ''}`,
    set: (e) => `Set to ${fmt(e.v)}`, mode: (e) => `${(MODE.find((m) => m[0] === e.v) || MODE[0])[1]} mode`,
    boost: 'Boost started', boostDone: 'Boost finished', window: 'Window open — heating paused', windowClosed: 'Window closed — heating again', offline: 'Stopped answering',
  };
  function bindSettings(d, ctx) {
    Kit.bindSettings(FK(d), d, ctx);
    UI.on({ 'rs-history': () => Kit.historySheet(d, EV, 'Every change') });
  }
  const about = (d) => [['State', label(d)], ['Room', fmt(room(d))], ...(has(d, 'battery') ? [['Battery', `${d.battery} %`]] : [])];

  /* ---------- Prototype ---------- */
  function protoPanel(d) {
    return Kit.protoHead('Thermostat prototype', 'Thermostat (variant, no spec file yet)', PRESETS, d, 'Change what this thermostat supports and play the room.') + `
      <h3>The room · <span style="font-weight:400">${d.phys.t.toFixed(1)} °C${d.phys.window ? ' · window open' : ''}</span></h3>
      <div class="pp-row">${Kit.ppBtn('pp-window', d.phys.window ? '🪟 Close the window' : '🪟 Open the window')}${Kit.ppBtn('pp-cold', '❄️ Room 3° colder')}${Kit.ppBtn('pp-warm', '☀️ Room 2° warmer')}</div>
      <h3>The thermostat</h3>
      <div class="pp-row">${Kit.ppBtn('pp-knob', '👆 + on the thermostat')}${Kit.ppBtn('pp-batt', battLow(d) ? '🔋 New batteries' : '🔋 Battery low', has(d, 'battery'))}${Kit.ppBtn('pp-online', d.online ? '📴 Stops answering' : '📶 Answers again')}</div>` + Kit.protoFeatures(F, GROUPS, d);
  }
  function bindProto(d, ctx) {
    Kit.bindProto(F, PRESETS, d, ctx, {
      'pp-window': () => { d.phys.window = !d.phys.window; },
      'pp-cold': () => { d.phys.t -= 3; d.st.t = Math.round(d.phys.t * 10) / 10; },
      'pp-warm': () => { d.phys.t += 2; d.st.t = Math.round(d.phys.t * 10) / 10; },
      'pp-knob': () => { if (has(d, 'childLock') && S(d, 'childLock')) return 'Child lock — the buttons do nothing'; if (!d.on) setOn(d, true, 'on the thermostat'); nudge(d, 1); },
      'pp-batt': () => { d.battery = battLow(d) ? 100 : 12; },
      'pp-online': () => { d.online = !d.online; if (!d.online) Kit.logEv(d, 'offline'); else d.st.lastSeen = Date.now(); },
    }, (dd) => { dd.protocol = kindOf(dd) === 'radiator' ? 'Zigbee 3.0' : 'Zigbee 3.0 · mains'; });
  }

  return {
    label: 'Thermostat', F, PRESETS, GROUPS, create, applyDefaults, defaultName: 'Thermostat',
    icon: (d) => ICON[kindOf(d)] || 'dev-thermostat', describe: (p) => `${p.manufacturer} · ${p.kind === 'radiator' ? 'radiator valve' : p.kind === 'floor' ? 'floor heating' : 'boiler thermostat'}`,
    historyValue: (d) => (has(d, 'history') ? fmt(room(d)) : null),
    homeTiles, toggle, tileCmd, page, bindPage, live, settings, bindSettings, about, tick, busy: (d) => d.online && (d.st.heating || boosting(d) || d.phys.window),
    protoPanel, bindProto, kindOf,
  };
})();
