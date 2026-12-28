/* Device type registry.
   Each device type implements the same interface so pages stay generic:

   Devices[type] = {
     label,                          // human name of the type
     icon(dev, ch)                   // icon name for tiles / settings avatar
     homeTiles(dev) -> [{ ch, name, icon, on, status, controllable, offline }]
     toggle(dev, ch)                 // quick power from the home tile
     page(dev, ctx) -> html          // device view (device.html)
     bindPage(dev, ctx)              // register UI.on() handlers for the page
     settings(dev, ctx) -> html      // type-specific sections on device-settings.html
     bindSettings(dev, ctx)
     about(dev) -> [[label, value, copyable]]   // extra rows on about-device.html
     tick(dev) -> boolean            // called every second, return true if state changed
     busy(dev) -> boolean            // something is in motion (home re-renders every second while true)
     protoPanel(dev, ctx) -> html    // desktop-only test panel (optional)
   }

   To add a new device type: create js/devices/<type>.js, assign Devices.<type> = {...},
   and include the script on each page before js/store.js. */
const Devices = {};

/* ---------- Generic: Hub ---------- */
Devices.hub = {
  label: 'Hub',
  icon: () => 'dev-hub',
  homeTiles: (d) => [{ ch: 0, name: d.name, icon: 'dev-hub', on: false, status: d.online ? 'Online' : 'Offline', controllable: false, offline: !d.online }],
  page: (d) => {
    const n = Store.state.devices.filter((x) => x.type !== 'hub').length;
    return `${d.online ? '' : `<div class="pad cw-gap" data-key="ban-off"><div class="banner danger">${icon('bolt-crossed')}<div><b>Offline</b> · Devices that work through the hub can’t be reached. Check its power and network cable.</div></div></div>`}<div class="hero"><div class="hero-icon">${icon('dev-hub', 'icon', 'style="width:64px;height:64px"')}</div>
      <h1>${UI.esc(d.name)}</h1><p>${d.online ? 'Online' : 'Offline'} · ${n} connected devices</p></div>
      <div class="list-header">Connection</div>
      <div class="list"><div class="cell"><div class="cell-main"><div class="cell-title">${UI.esc(d.protocol)}</div><div class="cell-sub">Connection method</div></div></div></div>`;
  },
  about: (d) => [['Connection', d.protocol]],
};

/* ---------- Generic: Sensor (read-only) ---------- */
Devices.sensor = {
  label: 'Sensor',
  icon: () => 'dev-drop',
  homeTiles: (d) => [{ ch: 0, name: d.name, icon: 'dev-drop', on: false, status: d.online ? d.status : 'Offline', controllable: false, offline: !d.online }],
  page: (d) => `<div class="hero"><div class="hero-icon">${icon('dev-drop', 'icon', 'style="width:64px;height:64px"')}</div>
      <h1>${UI.esc(d.status)}</h1><p>Last update 2 min ago</p></div>
      <div class="pad"><div class="banner info">${icon('round-info')}<div><b>Coming soon</b> · This device type is not built yet. Relay is the first device interface.</div></div></div>`,
  about: () => [],
};

/* ---------- Device icons — the "Select an icon" sheet, Figma 5303:19456 (icons from the Icons page, 5:60) ---------- */
const DEVICE_ICONS = [
  ['Hubs and Network', ['dev-hub', 'dev-router', 'dev-hub-2', 'dev-airdrop']],
  ['Lighting', ['dev-bulb', 'dev-round-led', 'dev-square-led', 'dev-chandelier-01', 'dev-chandelier-02', 'dev-lamp-02', 'dev-wall-lamp', 'dev-lamp', 'dev-study-lamp']],
  ['Sockets and Switches', ['dev-socket', 'dev-buttons']],
  ['Climate and Air', ['dev-ac', 'dev-fan', 'dev-thermostat', 'dev-radiator', 'dev-radiator-mini', 'dev-purifier', 'dev-air']],
  ['Windows and Doors', ['dev-door-open', 'dev-door-02', 'dev-window-2', 'dev-curtains', 'dev-gate', 'dev-garage', 'dev-garage-2', 'dev-barrier-2', 'dev-barrier']],
  ['Security', ['dev-lock-pin', 'dev-lock', 'dev-cctv']],
  ['Home Appliances', ['dev-fridge', 'dev-washing-2', 'dev-microwave', 'dev-oven', 'dev-dishwasher', 'dev-kettle', 'dev-blender', 'dev-vacuum', 'dev-robot', 'dev-iron']],
  ['Multimedia', ['dev-tv-1', 'dev-tv-2', 'dev-projector', 'dev-remote', 'dev-speaker', 'dev-gamepad', 'dev-speaker-2']],
  ['Sensors', ['dev-drop', 'dev-flame', 'dev-smoke', 'dev-temperature', 'dev-motion', 'dev-presence']],
];
/** The icon groups of a picker sheet (Figma 5303:19456): group title in label/secondary, 4 icon cards of 64 px,
    the chosen one in non-opaque blue with a color/blue border. Groups keep their order — nothing jumps when you pick. */
function iconPickerHTML(groups, cur, action) {
  return `<div class="ip-list">${groups.map(([g, list]) => `<section class="ip-group"><div class="ip-title">${UI.esc(g)}</div><div class="ip-grid">${list.map((n) => `<button data-action="${action}" data-n="${n}" aria-pressed="${cur === n}" aria-label="${n.replace('dev-', '')}">${icon(n, 'icon', 'style="width:32px;height:32px"')}</button>`).join('')}</div></section>`).join('')}</div>`;
}
const ICON_DONE = '<button class="btn btn-glass btn-block" data-action="sheet-close">Done</button>';   // Figma: fills/tertiary
/** Icon picker for device types that don't manage icons themselves: saves d.userIcon (home tile, settings avatar,
    and the sensor mark on the device page). */
function openDeviceIconPicker(d, ctx) {
  UI.sheet({ title: 'Select an icon', render: () => iconPickerHTML(DEVICE_ICONS, DeviceAPI(d).icon(0), 'dv-icon-pick'), footer: ICON_DONE });
  UI.on({ 'dv-icon-pick': ({ n }) => { d.userIcon = n; Store.save(); UI.closeSheet(); ctx.render(); } });
}

/** Home prototype panel → “Sensor states”: show a sensor's tile in one of its states, so developers see every look.
    Only the tile is drawn from a copy in that state — the real device, its page and its clock stay as they are.
    [key, button label, put the copy in that state, (only when this is true for the device)] */
const TILE_DEMOS = {
  contact: [['closed', 'Closed', (c) => { c.st.open = false; c.st.tamper = false; }], ['open', 'Open', (c, n) => { c.st.open = true; c.st.at = n - 3 * 60e3; c.st.tamper = false; }], ['tamper', 'Cover off', (c) => { c.st.tamper = true; }]],
  motion: [['idle', 'No motion', (c, n) => { c.st.occ = false; c.st.at = n - 12 * 60e3; c.st.since = n - 12 * 60e3; c.st.tamper = false; }], ['motion', 'Motion', (c, n) => { c.st.occ = true; c.st.at = n; c.st.tamper = false; }], ['tamper', 'Cover off', (c) => { c.st.tamper = true; }]],
  presence: [['empty', 'Empty', (c) => { c.st.occ = false; c.st.fall = null; c.st.targets = []; }], ['someone', 'Someone', (c) => { c.st.occ = true; c.st.fall = null; c.st.zone = null; c.st.targets = (c.st.targets || []).slice(0, 1); }], ['fall', 'Fell', (c, n) => { c.st.occ = true; c.st.fall = { t: n }; }]],
  leak: [['dry', 'Dry', (c) => { c.st.wet = false; c.st.tamper = false; c.st.testUntil = 0; }], ['leak', 'Leak', (c) => { c.st.wet = true; c.st.testUntil = 0; }], ['tamper', 'Moved', (c) => { c.st.wet = false; c.st.tamper = true; }]],
  smoke: [['clear', 'Clear', (c) => { Object.assign(c.st, { state: 'clear', tamper: false, fault: '' }); }], ['pre', 'A little', (c) => { c.st.state = 'pre'; }], ['smoke', 'Smoke', (c) => { c.st.state = 'smoke'; }], ['fault', 'Dirty', (c) => { Object.assign(c.st, { state: 'clear', fault: 'dust' }); }], ['tamper', 'Taken down', (c) => { Object.assign(c.st, { state: 'clear', tamper: true }); }]],
  gas: [['clear', 'Clear', (c) => { Object.assign(c.st, { state: 'clear', fault: false, eol: false, heatUntil: 0 }); }], ['pre', 'Early', (c) => { c.st.state = 'pre'; }], ['gas', 'Gas', (c) => { c.st.state = 'gas'; }], ['fault', 'Fault', (c) => { Object.assign(c.st, { state: 'clear', fault: true }); }], ['eol', 'Old', (c) => { Object.assign(c.st, { state: 'clear', eol: true }); }]],
  climate: [['normal', 'Normal', (c) => { c.st.alarm = ''; }], ['alarm', 'Alarm', (c) => { c.st.alarm = 'high'; c.st.t = 31.6; }]],
  air: [['good', 'Good', (c) => { c.v.co2 = 690; if ('pm' in c.v) c.v.pm = 6; if ('voc' in c.v) c.v.voc = 60; if ('hcho' in c.v) c.v.hcho = 0.01; }], ['poor', 'Poor', (c) => { c.v.co2 = 1600; }], ['bad', 'Unhealthy', (c) => { c.v.co2 = 2400; }]],
  vibration: [['calm', 'Calm', (c) => { Object.assign(c.st, { shaking: false, alarmAt: 0, tamper: false, finishedAt: 0, ev: null }); }], ['shake', 'Shaken', (c, n) => { Object.assign(c.st, { alarmAt: n, ev: { kind: 'vibration', t: n } }); }, (d) => !Devices.vibration.appliance(d)], ['run', 'Running', (c, n) => { Object.assign(c.st, { shaking: true, runStart: n - 25 * 60e3, alarmAt: 0 }); }, (d) => Devices.vibration.appliance(d)], ['tamper', 'Cover off', (c) => { Object.assign(c.st, { alarmAt: 0, tamper: true }); }]],
  lock: [['locked', 'Locked', (c) => { Object.assign(c.st, { bolt: 'locked', door: 'closed', forced: false, moveUntil: 0 }); }], ['unlocked', 'Unlocked', (c) => { Object.assign(c.st, { bolt: 'unlocked', door: 'closed', forced: false, moveUntil: 0 }); }], ['door', 'Door open', (c) => { Object.assign(c.st, { bolt: 'unlocked', door: 'open', forced: false, moveUntil: 0 }); }], ['jammed', 'Jammed', (c) => { Object.assign(c.st, { bolt: 'jammed', forced: false, moveUntil: 0 }); }], ['forced', 'Forced', (c) => { Object.assign(c.st, { forced: true, moveUntil: 0 }); }]],
  valve: [['closed', 'Closed', (c) => { c.ch.forEach((x) => { x.open = false; }); Object.assign(c.st, { fault: false, leaking: false, dry: false }); }], ['open', 'Open', (c) => { c.ch.forEach((x, i) => { x.open = i === 0; }); Object.assign(c.st, { fault: false, leaking: false, dry: false }); }], ['leak', 'Leaking', (c) => { c.st.leaking = true; }], ['stuck', 'Stuck', (c) => { c.st.fault = true; }], ['dry', 'No water', (c) => { Object.assign(c.st, { fault: false, leaking: false, dry: true }); }]],
  remote: [['ready', 'Ready', (c) => { c.st.alarmAt = 0; c.st.tamper = false; c.events = []; }], ['sos', 'SOS', (c, n) => { c.st.alarmAt = n; }], ['tamper', 'Cover off', (c) => { c.st.alarmAt = 0; c.st.tamper = true; }]],
  meter: [['normal', 'Normal', (c) => { Object.assign(c.st, { grid: true, trip: null, relay: true }); }], ['trip', 'Above limit', (c, n) => { Object.assign(c.st, { grid: true, trip: 'power', tripAt: n }); }], ['nopower', 'No power', (c) => { c.st.grid = false; }]],
};
const tileDemos = (d) => (TILE_DEMOS[d.type] || []).filter((x) => !x[3] || x[3](d));
function tileDemoOf(d) {
  const k = typeof Store !== 'undefined' && Store.state && (Store.state.tileDemo || {})[d.id], s = k && tileDemos(d).find((x) => x[0] === k);
  if (!s) return d;
  const c = JSON.parse(JSON.stringify(d)); s[2](c, Date.now()); return c;
}

/** Battery on the Home tile, the same for every battery device (some types did it, some didn't):
    low (≤ 20 %) and nothing more urgent to say → “Battery low” in orange. Alarms, open doors and lit lamps keep their
    own words. A flat battery is just “Offline”: the device goes silent, the app can't tell why. */
const onBattery = (d) => (d.features || []).includes('battery') && d.battery != null;
function batteryTile(d, t) {
  if (!onBattery(d)) return t;
  if (d.online === false) return t;
  if (d.battery <= 20 && !t.tone && !t.alert && !t.on) return Object.assign({}, t, { status: 'Battery low', tone: 'warn' });
  return t;
}

/* Fallbacks so pages can call any method safely */
const DeviceAPI = (d) => {
  const t = Devices[d.type] || Devices.sensor;
  // types with their own icon picker (light, relay/plug, contact) keep d.icon; all others use the generic d.userIcon
  // (read on every call: pages keep one DeviceAPI for their whole life while the icon can change)
  const own = () => (d.userIcon && !t.avatarIcon ? d.userIcon : null);
  return {
    label: t.label,
    icon: (ch) => own() || (t.icon ? t.icon(d, ch) : 'info'),
    homeTiles: () => { const src = tileDemoOf(d), ts = t.homeTiles ? t.homeTiles(src) : [], o = own(); return ts.map((x) => batteryTile(src, o ? Object.assign({}, x, { icon: o }) : x)); },
    /** a sensor that measures several things: [{ k, name, icon, text, tone }] — each can be its own top-row chip */
    readings: () => (t.readings ? t.readings(tileDemoOf(d)) : []),
    toggle: (ch) => t.toggle && t.toggle(d, ch),
    tileCmd: (ch, c) => t.tileCmd && t.tileCmd(d, ch, c),
    page: (ctx) => (t.page ? t.page(d, ctx) : ''),
    bindPage: (ctx) => t.bindPage && t.bindPage(d, ctx),
    settings: (ctx) => (t.settings ? t.settings(d, ctx) : ''),
    bindSettings: (ctx) => t.bindSettings && t.bindSettings(d, ctx),
    about: () => (t.about ? t.about(d) : []),
    tick: () => (t.tick ? t.tick(d) : false),
    busy: () => (t.busy ? t.busy(d) : false),
    protoPanel: (ctx) => (t.protoPanel ? t.protoPanel(d, ctx) : ''),
    bindProto: (ctx) => t.bindProto && t.bindProto(d, ctx),
  };
};

/** A Home tile (Figma "Device card"): icon, name, status, and its control — power, or open + close for curtains.
    Used by the Home page. */
function homeTileHTML(d, t) {
  const cls = ['tile', t.on ? 'on' : '', t.offline ? 'offline' : '', t.alert ? 'alert' : ''].join(' ');   // alert: Figma 5429:45566
  const newTag = d.isNew ? ' <span class="tag-new">NEW</span>' : '';
  return `<div class="${cls}" role="button" tabindex="0" data-key="t-${d.id}-${t.ch}" data-action="open" data-id="${d.id}" data-ch="${t.ch}">
    <span class="tile-icon" style="${t.on ? 'color:' + (t.accent || 'var(--primary)') : ''}">${icon(t.icon, 'icon', 'style="width:28px;height:28px"')}</span>
    ${t.pair ? `<span class="tile-pair">${t.pair.map((b) => (t.offline ? `<span class="tile-power" aria-hidden="true">${b.html}</span>` : `<button class="tile-power ${b.active ? 'active' : ''}" data-action="tile-cmd" data-id="${d.id}" data-ch="${t.ch}" data-c="${b.c}" aria-label="${UI.esc(b.label)}">${b.html}</button>`)).join('')}</span>`
      : t.controllable && t.offline ? `<span class="tile-power" aria-hidden="true">${icon('power', 'icon icon-sm')}</span>`   // offline (Figma 5439:56926): the control stays, dimmed; a tap opens the device
      : t.controllable ? `<button class="tile-power" data-action="tile-power" data-id="${d.id}" data-ch="${t.ch}" aria-label="Turn ${t.on ? 'off' : 'on'} ${UI.esc(t.name)}">${icon('power', 'icon icon-sm')}</button>` : ''}
    <span class="tile-name">${UI.esc(t.name)}</span>
    <span class="tile-status${t.tone ? ' tone-' + t.tone : ''}"><span data-num>${UI.esc(t.status)}</span>${newTag}</span>
  </div>`;
}


/** Run every device's tick() once per second; save + callback if anything changed. */
function startDeviceClock(onChange) {
  UI.tick(() => {
    let changed = false;
    for (const d of Store.state.devices) if (DeviceAPI(d).tick()) changed = true;
    if (changed) Store.save();
    onChange && onChange(changed);
  });
}
