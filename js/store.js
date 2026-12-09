/* Samo-home data store (localStorage). One source of truth for every page.
   Shape:
   { home: { name }, rooms: [{ id, name }], devices: [Device], notes: [{ id, t, title, body, tone, dev | kind, read }] }
   Device (common): { id, type, name, roomId, model, manufacturer, protocol, online, showOnHome, isNew, createdAt, ... }
   Type-specific fields are owned by the device module (see js/devices/*.js). */
const Store = (() => {
  // Edition (single-file builds for one device type, see tools/bundle.py --edition): own data + seed
  const ED = window.SAMO_EDITION || null;
  const KEY = ED ? 'samo-home:' + ED.id + (ED.v > 1 ? ':v' + ED.v : '') : 'samo-home:v1';   // a new edition seed (v) starts fresh
  const uid = (p = 'id') => p + '-' + Math.random().toString(36).slice(2, 9);
  let state = null;
  const listeners = new Set();

  function seed() {
    if (ED && ED.seed) return ED.seed();
    const rooms = [
      { id: 'r-living', name: 'Living Room' },
      { id: 'r-kitchen', name: 'Kitchen' },
      { id: 'r-bedroom', name: 'Bedroom' },
    ];
    const devices = [
      { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: true },
      Devices.relay.create('tuya2', { name: 'Living room lights', roomId: 'r-living', channelNames: ['Ceiling', 'Hall'] }),
      Devices.relay.create('aqara', { name: 'Kitchen relay', roomId: 'r-kitchen', channelNames: ['Light', 'Boiler'] }),
      Devices.relay.create('din', { name: 'Water heater', roomId: 'r-bedroom' }),
      curtainSeed(),
      contactSeed(),
      lightSeed(),
      climateSeed(),
      motionSeed(),
      plugSeed(),
      leakSeed(),
      smokeSeed(),
      ...WAVE2.filter((t) => Devices[t[0]]).map(wave2Seed),
      ...(Devices.presence ? [fp2Seed()] : []),
    ];
    devices.forEach((d) => { d.isNew = false; });
    return { home: { name: 'My Home' }, rooms, devices, notifications: 8, fp2Added: true, curtainAdded: true, contactAdded: true, lightAdded: true, climateAdded: true, motionAdded: true, plugAdded: true, leakAdded: true, smokeAdded: true, wave2: Object.fromEntries(WAVE2.filter((t) => Devices[t[0]]).map((t) => [t[0], true])) };
  }
  /** Example curtain: a track motor that is paired but not set up yet (shows the setup flow). */
  function curtainSeed() {
    const c = Devices.curtain.create('aqc3', { name: 'Bedroom curtain', roomId: 'r-bedroom' });
    c.id = 'd-curtain'; c.features = Object.keys(Devices.curtain.F).filter((k) => !['tilt', 'switchType', 'childLock', 'indicator', 'motorMode', 'step'].includes(k));
    Devices.curtain.applyDefaults(c);
    return c;
  }
  /** Example door sensor on the front door (all features of a common Aqara sensor + tamper). */
  function contactSeed() {
    const c = Devices.contact.create('aqara', { name: 'Front door', roomId: 'r-living' });
    c.id = 'd-contact'; c.features.push('tamper'); Devices.contact.applyDefaults(c);
    return c;
  }
  /** Example colour bulb in the living room. */
  function lightSeed() { const l = Devices.light.create('hue', { name: 'Living room lamp', roomId: 'r-living' }); l.id = 'd-light'; return l; }
  /** Example temperature & humidity sensor with a screen in the bedroom. */
  function climateSeed() { const c = Devices.climate.create('sonoffd', { name: 'Bedroom climate', roomId: 'r-bedroom' }); c.id = 'd-climate'; return c; }
  /** Example motion sensor in the living room; "Lights on motion" switches the living room lamp. */
  function motionSeed() { const m = Devices.motion.create('hue', { name: 'Living room motion', roomId: 'r-living' }); m.id = 'd-motion'; return m; }
  /** Example smart plug in the kitchen with a washing machine on it. */
  function plugSeed() { const p = Devices.plug.create('third', { name: 'Washing machine', roomId: 'r-kitchen' }); p.id = 'd-plug'; p.channels[0].display = 'switch'; p.channels[0].icon = 'dev-washing'; return p; }
  /** Water leak sensor under the kitchen sink (replaces the old placeholder "Water Leak Sensor"). */
  function leakSeed() { const l = Devices.leak.create('aqara', { name: 'Kitchen sink', roomId: 'r-kitchen' }); l.id = 'd-leak'; return l; }
  /** Smoke detector in the kitchen (Heiman: pre-alarm, heat, silence, cooking pause). */
  function smokeSeed() { const s = Devices.smoke.create('heiman', { name: 'Kitchen smoke', roomId: 'r-kitchen' }); s.id = 'd-smoke'; return s; }
  /** Wave 2 (Device Interface 3: 9, 13, 15–19, 21): one example of each, added once to existing homes too. */
  const WAVE2 = [
    ['lock', 'idlock', 'Front door lock', 'r-living', 'd-lock'],
    ['valve', 'frank', 'Main water', 'r-kitchen', 'd-valve'],
    ['gas', 'aqara', 'Kitchen gas', 'r-kitchen', 'd-gas'],
    ['air', 'efekta', 'Bedroom air', 'r-bedroom', 'd-air'],
    ['presence', 'fp1e', 'Living room presence', 'r-living', 'd-presence'],
    ['vibration', 'aqara', 'Dryer', 'r-kitchen', 'd-vibration'],
    ['meter', 'd5z', 'Home meter', 'r-living', 'd-meter'],
    ['ir', 'zs06', 'Bedroom remote', 'r-bedroom', 'd-ir'],
    ['remote', 'tuya4', 'Living room switch', 'r-living', 'd-remote'],   // wireless switch: presses start scenarios (2026-12-04)
  ];
  /** The Aqara FP2 (2026-12-07): the living room as a map — zones, furniture, two people. */
  function fp2Seed() { const d = Devices.presence.create('fp2', { name: 'Living room FP2', roomId: 'r-living' }); d.id = 'd-fp2'; d.setupDone = true; return d; }
  function wave2Seed([type, preset, name, roomId, id]) { const d = Devices[type].create(preset, { name, roomId }); d.id = id; return d; }
  /** Existing data from before curtains existed: add the example curtain once (stays deleted if removed). */
  function ensureCurtain() {
    if (ED || state.curtainAdded) return;
    const c = curtainSeed(); c.isNew = true;
    if (!state.rooms.some((r) => r.id === c.roomId)) c.roomId = (state.rooms[0] || {}).id || null;
    state.devices.push(c); state.curtainAdded = true; save();
  }
  /** Same for the contact sensor (added once; stays deleted if the user removes it). */
  function ensureContact() {
    if (ED || state.contactAdded) return;
    const c = contactSeed(); c.isNew = true;
    if (!state.rooms.some((r) => r.id === c.roomId)) c.roomId = (state.rooms[0] || {}).id || null;
    state.devices.push(c); state.contactAdded = true; save();
  }

  function load() {
    try { state = JSON.parse(SafeStorage.local.getItem(KEY)); } catch { state = null; }
    if (!state || !state.devices) { state = seed(); save(); }
    ensureCurtain();
    ensureContact();
    if (!ED && !state.lightAdded) { const l = lightSeed(); l.isNew = true; if (!state.rooms.some((r) => r.id === l.roomId)) l.roomId = (state.rooms[0] || {}).id || null; state.devices.push(l); state.lightAdded = true; save(); }
    if (!ED && !state.climateAdded) { const c = climateSeed(); c.isNew = true; if (!state.rooms.some((r) => r.id === c.roomId)) c.roomId = (state.rooms[0] || {}).id || null; state.devices.push(c); state.climateAdded = true; save(); }
    if (!ED && !state.motionAdded) { const m = motionSeed(); m.isNew = true; if (!state.rooms.some((r) => r.id === m.roomId)) m.roomId = (state.rooms[0] || {}).id || null; state.devices.push(m); state.motionAdded = true; save(); }
    if (!ED && !state.plugAdded) { const p = plugSeed(); p.isNew = true; if (!state.rooms.some((r) => r.id === p.roomId)) p.roomId = (state.rooms[0] || {}).id || null; state.devices.push(p); state.plugAdded = true; save(); }
    if (!ED && !state.leakAdded) {   // the old placeholder sensor becomes a real leak sensor
      const i = state.devices.findIndex((x) => x.id === 'd-leak' && x.type === 'sensor'), l = leakSeed();
      if (i >= 0) { l.roomId = state.devices[i].roomId; l.isNew = false; state.devices[i] = l; } else { l.isNew = true; if (!state.rooms.some((r) => r.id === l.roomId)) l.roomId = (state.rooms[0] || {}).id || null; state.devices.push(l); }
      state.leakAdded = true; save();
    }
    if (!ED && !state.smokeAdded) { const s = smokeSeed(); s.isNew = true; if (!state.rooms.some((r) => r.id === s.roomId)) s.roomId = (state.rooms[0] || {}).id || null; state.devices.push(s); state.smokeAdded = true; save(); }
    if (!ED) WAVE2.forEach((t) => {
      if (!Devices[t[0]] || (state.wave2 || {})[t[0]]) return;
      const d = wave2Seed(t); d.isNew = true; if (!state.rooms.some((r) => r.id === d.roomId)) d.roomId = (state.rooms[0] || {}).id || null;
      state.devices.push(d); state.wave2 = Object.assign({}, state.wave2, { [t[0]]: true }); save();
    });
    if (!ED && !state.fp2Added && Devices.presence) { if (!state.devices.some((x) => x.id === 'd-fp2')) { const d = fp2Seed(); d.isNew = true; if (!state.rooms.some((r) => r.id === d.roomId)) d.roomId = (state.rooms[0] || {}).id || null; state.devices.push(d); } state.fp2Added = true; save(); }
    // notifications: a real list (was only a count) — seeded once with a few everyday examples (Figma "Уведомления" 5412:21693)
    if (!Array.isArray(state.notes)) { state.notes = noteSeed(); save(); }
    // bring saved devices up to the current model (new settings get defaults, renamed values are mapped)
    state.devices.forEach((d) => { const T = Devices[d.type]; if (T && T.applyDefaults && d.settings) T.applyDefaults(d); });
    return state;
  }
  function noteSeed() {
    const now = Date.now(), H = 3600000, D = 24 * H, has = (id) => state.devices.some((d) => d.id === id);
    const n = (min, o) => Object.assign({ id: uid('n'), t: now - min * 60000, read: false, tone: '' }, o);
    return [
      has('d-hub') && n(20, { dev: 'd-hub', title: 'T-HUB 320 went offline', body: 'Devices in this home can’t be controlled until the hub is back online.', tone: 'warn' }),
      has('d-air') && n(45, { dev: 'd-air', title: 'Bedroom air: clean the particle sensor', body: 'Dust has built up — readings may be off. Blow it out gently, then tap Clean the particle sensor.' }),
      has('d-leak') && n(90, { dev: 'd-leak', title: 'Kitchen sink: water detected!', body: 'The sensor felt water at 12:04. The main water valve was closed by your hub.', tone: 'danger', read: true }),
      has('d-gas') && n(180, { dev: 'd-gas', title: 'Kitchen gas: battery low (5 %)', body: 'Replace the battery soon so the detector keeps protecting you.', tone: 'warn', read: true }),
      n(5 * 60, { kind: 'home', title: 'Access granted', body: 'You joined the home “Apartment”.', read: true }),
      n(D / 60000 + 120, { kind: 'scene', title: 'Scenario “Left home” ran', body: 'Lights off, curtains closed, the front door locked.', read: true }),
      n(D / 60000 + 300, { kind: 'news', title: 'Happy Youth Day', body: 'Youth Day is a celebration of the country’s young people, observed every year on June 30 in Uzbekistan.', read: true }),
      n(2 * D / 60000, { kind: 'home', title: 'Join request', body: 'Azizbek wants to join the home “My Home”.', read: true }),
    ].filter(Boolean);
  }
  function save() {
    SafeStorage.local.setItem(KEY, JSON.stringify(state));
    listeners.forEach((fn) => fn(state));
  }
  window.addEventListener('storage', (e) => { if (e.key === KEY) { load(); listeners.forEach((fn) => fn(state)); } });

  return {
    uid,
    get state() { return state || load(); },
    save,
    subscribe: (fn) => listeners.add(fn),
    reset() { SafeStorage.local.removeItem(KEY); state = null; load(); },

    device: (id) => (state || load()).devices.find((d) => d.id === id),
    room: (id) => (state || load()).rooms.find((r) => r.id === id),
    roomName: (id) => ((state || load()).rooms.find((r) => r.id === id) || {}).name || 'No room',

    /* ---------- Notifications ----------
       notify({ title, body, tone: '' | 'warn' | 'danger', dev: deviceId, kind: 'scene' | 'home' | 'news' }) — stores it,
       shows the banner (UI.push) and the bell counts what's unread */
    notify(o) { const st = this.state; st.notes = st.notes || []; st.notifications = (st.notifications || 0) + 1;   // the old running count stays for the checks; the bell shows unread notes
      st.notes.unshift(Object.assign({ id: uid('n'), t: Date.now(), read: false, tone: '' }, o)); st.notes.length = Math.min(st.notes.length, 100); save(); if (typeof UI !== 'undefined' && UI.push) UI.push({ title: o.title, body: o.body || '', tone: o.tone || '' }); },
    get unread() { return ((state || load()).notes || []).filter((n) => !n.read).length; },
    readNote(id) { const n = (this.state.notes || []).find((x) => x.id === id); if (n && !n.read) { n.read = true; save(); } },
    readAll() { (this.state.notes || []).forEach((n) => { n.read = true; }); save(); },
    removeNote(id) { this.state.notes = (this.state.notes || []).filter((n) => n.id !== id); save(); },
    clearNotes() { this.state.notes = []; save(); },
    removeRoom(id) { const st = this.state; st.devices.forEach((d) => { if (d.roomId === id) d.roomId = null; }); st.rooms = st.rooms.filter((r) => r.id !== id); save(); },

    addRoom(name) { const r = { id: uid('r'), name }; this.state.rooms.push(r); save(); return r; },
    addDevice(d) { this.state.devices.push(d); save(); return d; },
    removeDevice(id) { state.devices = state.devices.filter((d) => d.id !== id); save(); },
    updateDevice(id, fn) { const d = this.device(id); if (d) { fn(d); save(); } return d; },
  };
})();
