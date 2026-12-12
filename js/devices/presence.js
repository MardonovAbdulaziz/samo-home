/* ==========================================================================
   Presence sensor (mmWave radar) — device interface (spec: Device Interface 3 / 9. Presence_Sensor_Interface.html)
   Redone after the Aqara FP2 study (2026-12-07): every presence sensor shows its room as a MAP seen from above
   (js/presence-map.js) — a 0.5 m grid, the sensor on the wall, the part it can't see shaded, the user's zones in
   colour, furniture the user placed, and people as blue dots that glide when they walk and breathe when they sit.
   · FP2: up to 5 people at once, up to 30 zones, zones that are not for people (a door, beyond the wall, a fan),
     furniture, ready-made rooms, how it is mounted (wall / corner / ceiling) and falls (ceiling).
   No sleep mode (user 2026-12-10): it is not in the FP2 materials, and Aqara does not give its sleep data to other apps.
   · Zone sensors (FP1): one person, places only.
   · Distance sensors: a soft band at the distance the sensor reports. Presence-only: the whole view glows.
   Every zone of an FP2 is also its own “someone here / empty” in Scenarios (like Apple Home makes one occupancy
   sensor per zone).
   ========================================================================== */
Devices.presence = (() => {
  const { esc, has, when } = Kit;
  const S = (d, k) => d.settings[k];
  const M = () => RoomMap;

  const F = {
    presence: { name: 'Someone in the room', grp: 'Device page', short: 'Sees people even when they sit still or sleep' },
    people: { name: 'How many people', grp: 'Device page', short: 'Follows up to 5 people at once and shows where each one is' },
    motionState: { name: 'Moving or still', grp: 'Device page', short: 'Large movement, small movement, or still' },
    distance: { name: 'Distance to the person', grp: 'Device page', short: 'How far the nearest person is' },
    // On a sensor with Set up the room (FP2) these four are steps of it — not rows of their own (user 2026-12-10)
    mount: { name: 'How it is mounted', grp: 'Zones & areas', hideWhen: (d) => has(d, 'areas'), def: { at: 'wall', h: 1.8 }, short: 'On a wall, in a corner or on the ceiling — the map turns to match',
      long: (d) => (!has(d, 'detectMode') ? '' : S(d, 'detectMode') === 'fall' ? 'For falls it goes on the ceiling, in the middle of the room — it looks straight down' : ''),
      summary: (d, v) => MOUNTS.find((m) => m[0] === v.at)[1], sheet: (d, v) => mountHTML(v, mountsFor(d)) + (has(d, 'areas') ? `<div class="list" style="margin-top:24px"><button class="cell" data-action="pr-guide"><span class="cell-main"><span class="cell-title" style="display:block">Set up the room again</span><span class="cell-sub" style="display:block">5 short steps after you move the sensor</span></span>${icon('chevron-right', 'chev')}</button></div>` : ''),
      bindSheet: (d, commit) => bindMount(d, commit) },
    zones: { name: 'Zones and furniture', grp: 'Zones & areas', hideWhen: (d) => fallMode(d), short: 'Draw where the sofa, bed or desk is — the sensor then says who is where',
      row: (d) => Kit.row('pr-zones', 'z', 'Zones and furniture', zonesOf(d).length ? `${zonesOf(d).length} zone${zonesOf(d).length > 1 ? 's' : ''}` : 'None yet') },
    areas: { name: 'Doors, walls and things that move', grp: 'Zones & areas', hidden: true, short: 'Zones that are not for people: a door, the other side of a wall, a fan' },
    ignore: { name: 'Parts not to watch', grp: 'Zones & areas', short: 'Strips of the room the radar should ignore — where a fan or a curtain moves', row: (d) => Kit.row('pr-ignore', 'i', 'Parts not to watch', S(d, 'ignore').some(Boolean) ? `${S(d, 'ignore').filter(Boolean).length} of 7 strips` : 'None'), def: Array(7).fill(false) },
    // the sensor never asks for it — it is the app's version of the FP2's “edges” step, so it lives only in Set up the room
    // (step 4), not as a setting (user 2026-12-09: “why is Room size here, did the device ask for it?”)
    // Aqara's “Home Screen Layout”: Adaptive (the room only) / Full (all it covers, the rest marked “Not watched”).
    // A step of Set up the room, so not a row of its own (user 2026-12-10)
    homeView: { name: 'Map on the device page', grp: 'Device page', type: 'choice', hidden: true, def: 'adaptive', short: 'Only your room, or everything the sensor covers',
      opts: [['adaptive', 'Only the room', 'Bigger and easier to read'], ['full', 'Everything it covers', 'Shows the parts that are not watched too']] },
    roomSize: { name: 'Room size', grp: 'Zones & areas', type: 'fields', hidden: true, def: { w: 6, d: 8 }, short: 'The map is your room — the sensor ignores what is outside it',
      summary: (d, v) => `${v.w} × ${v.d} m`,
      fields: [{ id: 'w', label: 'Width', unit: 'm', min: 2, max: 8, step: 0.5, hint: 'Along the wall with the sensor' }, { id: 'd', label: 'Depth', unit: 'm', min: 2, max: 10, step: 0.5, hint: 'From the sensor to the opposite wall' }] },
    relay: { name: 'Built-in relay', grp: 'Device page', short: 'Switches the light itself: someone here + dark → on' },
    light: { name: 'Light level', grp: 'Device page', short: 'So “someone here + dark → light on” needs one device' },
    climate: { name: 'Temperature & humidity', grp: 'Device page', short: 'Some also measure these' },
    battery: { name: 'Battery', grp: 'Device page', short: 'Battery ones (PIR + radar) report charge' },
    detectMode: { name: 'What to watch for', grp: 'Detection', type: 'choice', hideWhen: (d) => has(d, 'areas'), def: 'zones', short: 'Where people are, or falls',
      opts: [['zones', 'Where people are', 'Who is in which zone'], ['fall', 'Falls', 'Tells you at once when someone falls · ceiling only']],
      sheet: (d, v) => modeHTML(v), bindSheet: (d) => UI.on({ 'pr-mode': ({ v }) => switchMode(d, v) }) },
    presSens: { name: 'Sensitivity', grp: 'Detection', type: 'choice', hideWhen: (d) => fallMode(d), def: 'medium', short: 'High notices the smallest breath; low ignores more',
      opts: [['high', 'High', 'For bedrooms and desks — people sit still there'], ['medium', 'Medium'], ['low', 'Low', 'For halls — fewer false alarms']] },
    approach: { name: '“Comes close” means', grp: 'Detection', type: 'choice', hideWhen: (d) => fallMode(d), def: 2, short: 'For scenarios like “someone comes close to the TV”',
      opts: [[1, 'Within 1 m'], [2, 'Within 2 m'], [3, 'Within 3 m']] },
    fallSens: { name: 'Fall sensitivity', grp: 'Detection', type: 'choice', def: 'medium', short: 'High catches more falls but may mistake sitting down slowly for one',
      opts: [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], row: (d) => (S(d, 'detectMode') === 'fall' ? Kit.row('kt-feature', 'fallSens', 'Fall sensitivity', ({ high: 'High', medium: 'Medium', low: 'Low' })[S(d, 'fallSens')]) : '') },
    fallDelay: { name: 'Wait before a fall alarm', grp: 'Detection', type: 'choice', def: 0, short: 'Gives the person a moment to get up by themselves',
      opts: [[0, 'At once'], [30, 'After 30 s'], [60, 'After 1 min'], [120, 'After 2 min']], row: (d) => (S(d, 'detectMode') === 'fall' ? Kit.row('kt-feature', 'fallDelay', 'Wait before a fall alarm', ({ 0: 'At once', 30: '30 s', 60: '1 min', 120: '2 min' })[S(d, 'fallDelay')]) : '') },
    bedHeight: { name: 'Bed and sofa height', grp: 'Detection', type: 'number', def: 40, min: 0, max: 100, step: 5, unit: 'cm', label: 'Height from the floor', pic: (d, v) => PresenceArt.bedHeight(v), short: 'So lying down on them is not taken for a fall. 0 if there are none',
      row: (d) => (S(d, 'detectMode') === 'fall' ? Kit.row('kt-feature', 'bedHeight', 'Bed and sofa height', `${S(d, 'bedHeight')} cm`) : '') },
    aiPerson: { name: 'Only people', grp: 'Detection', type: 'toggle', hideWhen: (d) => fallMode(d), def: false, short: 'A cat, a dog or a robot vacuum is not taken for someone' },
    flip: { name: 'Left and right', grp: 'Detection', type: 'choice', hideWhen: (d) => has(d, 'areas'), def: 'auto', short: 'If people move the wrong way on the map',
      opts: [['auto', 'Automatic', 'The sensor works it out from how it is mounted'], ['off', 'As it is'], ['on', 'Swapped', 'For a sensor mounted upside down']] },
    range: { name: 'Detection range', grp: 'Detection', type: 'fields', def: { min: 0.3, max: 4.5 }, short: 'Cut it short so it doesn’t see through a wall',
      fields: [{ id: 'min', label: 'Ignore closer than', unit: 'm', min: 0, max: 3, step: 0.5, hint: 'Shown on the map' }, { id: 'max', label: 'Watch up to', unit: 'm', min: 1, max: 7, step: 0.5, hint: 'Shown on the map' }] },
    sensitivity: { name: 'Sensitivity', grp: 'Detection', type: 'fields', def: { move: 7, still: 6 }, short: 'How small a movement counts',
      fields: [{ id: 'move', label: 'Movement', min: 0, max: 10 }, { id: 'still', label: 'Still person', min: 0, max: 10 }] },
    timing: { name: 'Enter & leave delays', grp: 'Detection', type: 'fields', def: { enter: 0, leave: 30 }, short: 'Wait before “someone is here”, longer before “empty”',
      fields: [{ id: 'enter', label: 'Say “someone here” after', unit: 's', min: 0, max: 10, step: 1 }, { id: 'leave', label: 'Say “empty” after', unit: 's', min: 5, max: 1800 }] },
    mode: { name: 'Radar / PIR mode', grp: 'Detection', type: 'choice', def: 'pir_and_radar', opts: [['pir_and_radar', 'PIR and radar', 'Both must agree — fewest false alarms'], ['pir_or_radar', 'PIR or radar', 'Either one — fastest'], ['only_radar', 'Only radar'], ['off', 'Radar off']], short: 'Use both sensors together, alone, or radar off' },
    roomType: { name: 'Room type', grp: 'Detection', type: 'choice', def: 'living_room', opts: [['living_room', 'Living room'], ['bedroom', 'Bedroom'], ['bathroom', 'Bathroom'], ['sleep', 'Sleep']], short: 'Ready-made settings tuned by the maker' },
    learn: { name: 'Learn the empty room', grp: 'Detection', type: 'action', hideWhen: (d) => has(d, 'areas'), short: 'Finds fans and curtains that move by themselves and ignores them' },
    clearAll: { name: 'Nobody is here', grp: 'Detection', type: 'action', hideWhen: (d) => fallMode(d), short: 'Use it when the map still shows someone who has left', done: 'The map is clear' },
    notify: { name: 'Presence notifications', grp: 'Notifications', type: 'fields', app: true, def: { away: true, zone: false }, short: 'Someone while nobody is home; someone at the door',
      fields: [{ id: 'away', kind: 'tog', label: 'Someone detected while nobody is home', hint: 'Uses the home’s Away mode' }, { id: 'zone', kind: 'tog', label: 'Someone at the door', hint: 'A zone called Door, or a door zone' }] },
    fallAlert: { name: 'Someone falls', grp: 'Notifications', type: 'toggle', app: true, def: true, short: 'Comes even when the phone is on silent' },
    indicator: { name: 'Light on the sensor', grp: 'Sensor', type: 'toggle', def: true, short: 'Turn off in bedrooms' },
    indicatorNight: { name: 'Light on the sensor', grp: 'Sensor', type: 'choice', def: 'night', short: 'So it doesn’t shine at night',
      opts: [['on', 'Always on'], ['night', 'Off at night', 'From 22:00 to 7:00'], ['off', 'Always off']] },
    identify: { name: 'Find this device', grp: 'Sensor', type: 'action', short: 'Blinks the sensor', done: 'The sensor is blinking' },
    history: { name: 'Presence history', grp: 'Log', app: true, short: 'When the room was occupied today' },
  };
  const GROUPS = ['Device page', 'Zones & areas', 'Detection', 'Sensor', 'Notifications', 'Log'];
  const PRESETS = [
    { id: 'fp2', name: 'Aqara presence sensor FP2', model: 'PS-S02D', manufacturer: 'Aqara', people: 5, tpl: 'living',
      feats: ['presence', 'people', 'motionState', 'zones', 'areas', 'roomSize', 'light', 'mount', 'detectMode', 'presSens', 'approach', 'fallSens', 'fallDelay', 'bedHeight', 'aiPerson', 'flip', 'homeView', 'learn', 'clearAll', 'notify', 'fallAlert', 'indicatorNight', 'identify', 'history'] },
    { id: 'fp1e', name: 'Aqara presence sensor FP1E', model: 'FP1E', manufacturer: 'Aqara', feats: ['presence', 'motionState', 'distance', 'range', 'sensitivity', 'learn', 'notify', 'history', 'identify'] },
    { id: 'fp1', name: 'Aqara presence sensor FP1 (zones)', model: 'RTCZCGQ11LM', manufacturer: 'Aqara', feats: ['presence', 'zones', 'sensitivity', 'learn', 'notify', 'history'] },
    { id: 'zy', name: 'Tuya ceiling radar', model: 'ZY-M100', manufacturer: 'Tuya', feats: ['presence', 'distance', 'light', 'range', 'sensitivity', 'timing', 'learn', 'notify', 'history'] },
    { id: 'zg', name: 'PIR + radar, battery', model: 'ZG-204ZM', manufacturer: 'HOBEIAN', feats: ['presence', 'motionState', 'light', 'battery', 'range', 'sensitivity', 'timing', 'mode', 'indicator', 'notify', 'history'] },
    { id: 'relay', name: 'Ceiling radar with relay', model: 'MTG075-ZB-RL', manufacturer: 'Tuya', feats: ['presence', 'distance', 'light', 'relay', 'range', 'sensitivity', 'timing', 'indicator', 'notify', 'history'] },
    { id: 'zf24', name: 'Wall radar with room types', model: 'ZF24', manufacturer: 'Tuya', feats: ['presence', 'distance', 'light', 'range', 'sensitivity', 'timing', 'mode', 'roomType', 'notify', 'history'], v: { mode: 'only_radar' } },
    { id: 'fp300', name: 'Aqara FP300 (battery, PIR + radar)', model: 'PS-S04D', manufacturer: 'Aqara', feats: ['presence', 'distance', 'light', 'climate', 'battery', 'ignore', 'range', 'timing', 'learn', 'indicator', 'notify', 'history'] },
    { id: 'all', name: 'All features (design)', model: 'every feature on', manufacturer: 'Samo', people: 5, tpl: 'living', feats: Object.keys(F).filter((k) => !['indicator', 'homeView'].includes(k)) },
  ];
  const presetOf = (d) => PRESETS.find((p) => p.id === d.preset) || PRESETS[0];
  const MOUNTS = [['wall', 'On a wall', 'Sees 120° and up to 8 m in front'], ['left', 'In the left corner', 'Sees the whole room from its corner'], ['right', 'In the right corner', 'Sees the whole room from its corner'], ['ceiling', 'On the ceiling', 'For falls · sees a circle of 2 m around it']];
  const NAMES = ['Sofa', 'Bed', 'Desk', 'Door', 'TV', 'Dining', 'Kitchen', 'Chair', 'Bath', 'Play'];
  const KIND_NAME = { noise: 'Moves by itself', edge: 'Beyond the wall' };

  /* ---------- The room model (metres from the sensor wall; zones are 0.5 m squares “col,row”) ---------- */
  const multi = (d) => has(d, 'people');
  // falls: the sensor is on the ceiling and watches one person — no map, no zones (Aqara: the device page shows only the sensor)
  const fallMode = (d) => has(d, 'detectMode') && S(d, 'detectMode') === 'fall';
  // what the sensor covers from where it is (Aqara's installation guide): a wall 120° · 8 m wide × 10 m deep,
  // a corner 90° · 7 × 7 m. x = where the sensor is along it (m). The room's edges are walked inside this.
  const COVER = { wall: { w: 8, d: 10, x: 4 }, left: { w: 7, d: 7, x: 0 }, right: { w: 7, d: 7, x: 7 } };
  const coverOf = (d) => COVER[has(d, 'mount') ? S(d, 'mount').at : 'wall'] || COVER.wall;
  // the prototype's REAL room, from the sensor (m): l / r = the left / right walls (left negative), b = the back wall
  const trueRoom = (d) => { const at = has(d, 'mount') ? S(d, 'mount').at : 'wall', c = COVER[at] || COVER.wall;
    return (d.phys.room && d.phys.room[at]) || (at === 'left' ? { l: 0, r: 6, b: c.d } : at === 'right' ? { l: -6, r: 0, b: c.d } : { l: -3, r: 3, b: 8 }); };
  const canFall = (d) => has(d, 'detectMode') && S(d, 'detectMode') === 'fall' && room(d).mount === 'ceiling';
  function room(d) {
    // the map IS the room (user 2026-12-09: “what is the extra space around it for?”) — FP2: the size you give it
    const g = has(d, 'roomSize') ? [Math.round(S(d, 'roomSize').w / 0.5), Math.round(S(d, 'roomSize').d / 0.5)] : presetOf(d).grid || [12, 16];
    const R0 = has(d, 'roomSize') ? S(d, 'roomSize') : null;
    const at = has(d, 'mount') ? S(d, 'mount').at : 'wall';   // a corner sensor IS the room's corner
    return { cols: g[0], rows: g[1], cell: 0.5, mount: at, sx: at === 'left' ? 0 : at === 'right' ? g[0] : R0 && R0.x != null ? R0.x / 0.5 : null, zones: d.zones || [], stickers: d.stickers || [] };
  }
  const zonesOf = (d) => (fallMode(d) ? [] : (d.zones || []).filter((z) => (z.kind || 'zone') === 'zone' && z.cells.length && !z.draft));
  const cellOf = (d, x, y) => { const m = room(d); return `${Math.min(m.cols, Math.max(1, Math.floor(x / m.cell) + 1))},${Math.min(m.rows, Math.max(1, Math.floor(y / m.cell) + 1))}`; };
  const zoneAt = (d, x, y, kind) => (d.zones || []).find((z) => (!kind || (z.kind || 'zone') === kind) && z.cells.includes(cellOf(d, x, y))) || null;
  function middleOf(d, z) {   // where a person stands for a zone: its middle (for an odd shape the square nearest the middle), in metres
    const m = room(d), pts = z.cells.map((c) => c.split(',').map(Number).map((n) => (n - 0.5) * m.cell));
    const mx = pts.reduce((q, p) => q + p[0], 0) / pts.length, my = pts.reduce((q, p) => q + p[1], 0) / pts.length;
    if (z.cells.includes(cellOf(d, mx, my))) return [mx, my];
    return pts.reduce((a, p) => (Math.hypot(p[0] - mx, p[1] - my) < Math.hypot(a[0] - mx, a[1] - my) ? p : a));
  }
  // a new zone number: scenarios keep a zone by this number, so renaming or redrawing never breaks them
  const nextN = (d) => { d.zn = Math.max(d.zn || 0, ...(d.zones || []).map((z) => z.n || 0)) + 1; return d.zn; };
  function seedRoom(d) {
    const p = presetOf(d), m = room(d);
    if (p.tpl) { const t = M().template(p.tpl, m); d.zones = t.zones; d.stickers = t.stickers; }
    else {   // the FP1's three places (old 4 × 7 room → 0.5 m squares)
      const old = [['Sofa', ['1,4', '1,5', '2,4', '2,5']], ['Desk', ['4,3', '4,4']], ['Door', ['2,7', '3,7']]];
      d.zones = old.map(([name, cells], i) => ({ name, kind: 'zone', color: M().ZONE_COLORS[i], cells: upscale(cells, m) }));
      d.stickers = [];
    }
    d.zones.forEach((z) => { z.n = nextN(d); });
  }
  function upscale(cells, m) {   // a square of the old 4 × 7 plan → the 0.5 m squares it covered
    const fx = m.cols / 4, fy = Math.min(m.rows, 14) / 7, out = new Set();
    cells.forEach((c) => { const [a, b] = c.split(',').map(Number);
      for (let x = Math.round((a - 1) * fx) + 1; x <= Math.round(a * fx); x++) for (let y = Math.round((b - 1) * fy) + 1; y <= Math.round(b * fy); y++) out.add(`${x},${y}`); });
    return [...out];
  }
  // spots in metres for the prototype: the sofa, the door, the middle…
  const spotOf = (d, re) => { const z = (d.zones || []).find((q) => q.cells.length && re.test(q.name)); return z ? middleOf(d, z) : null; };
  const middle = (d) => { const m = room(d); return [m.cols * m.cell / 2, Math.min(3.6, m.rows * m.cell * 0.45)]; };
  const entrance = (d) => { const z = (d.zones || []).find((q) => q.kind === 'door' || /door|entr/i.test(q.name)); const m = room(d); return z ? middleOf(d, z) : [m.cols * m.cell / 2, m.rows * m.cell * 0.8]; };
  const FAN = (d) => { const m = room(d); return [m.cols * m.cell * 0.12, 0.7]; };   // a pedestal fan near the window, top left

  function create(presetId, opts = {}) {
    const p = PRESETS.find((x) => x.id === presetId) || PRESETS[0], now = Date.now();
    const d = Kit.base('presence', p, Object.assign({ name: 'Presence sensor' }, opts), {
      battery: 78, zones: [], stickers: [], zn: 0, mapV: 4,
      st: { occ: false, targets: [], zs: {}, since: now, lastSeen: now - 20000, emptyAt: 0, lux: 42, t: 22.8, h: 44, relay: false, learnUntil: 0, learned: 0, fall: null,
        today: [[now - 9 * 3600000, now - 8.2 * 3600000], [now - 5 * 3600000, now - 3.9 * 3600000], [now - 47 * 60000, 0]] },
      phys: { people: [], fan: false },
    });
    Kit.applyDefaults(F, d); if (p.v) Object.assign(d.settings, Kit.clone(p.v));
    seedRoom(d);
    // someone on the sofa (and, for the FP2, someone at the desk) when the page first opens
    const sofa = spotOf(d, /sofa/i) || middle(d); d.phys.people.push({ id: 'p1', x: sofa[0], y: sofa[1], move: 'still' });
    if (p.people) { const chair = spotOf(d, /armchair|desk/i); if (chair) d.phys.people.push({ id: 'p2', x: chair[0], y: chair[1], move: 'small' }); }
    tick(d);
    d.st.since = now - 47 * 60000;
    return d;
  }
  function applyDefaults(d) {
    Kit.applyDefaults(F, d);
    if (!Array.isArray(d.settings.ignore) || d.settings.ignore.length !== 7) d.settings.ignore = Array(7).fill(false);
    // a demo opened again weeks later kept “sitting still · for 695.8 h” and an old “today” (user 2026-12-11, phone):
    // older than 12 h → the stay starts 47 min ago and today's strip starts again
    if (d.st) { const now = Date.now(), day0 = new Date(now).setHours(0, 0, 0, 0);
      if (d.st.since && now - d.st.since > 12 * 3600000) { d.st.since = now - 47 * 60000; Object.values(d.st.zs || {}).forEach((z) => { if (now - z.since > 12 * 3600000) z.since = now - 47 * 60000; }); }
      // the open stretch (still here) starts when this stay started, never before
      const fix = (T, since) => (Array.isArray(T) ? T.filter(([a, b]) => (b || now) >= day0).map(([a, b]) => [b ? Math.max(a, day0) : Math.max(a, day0, since || 0), b]) : T);
      d.st.today = fix(d.st.today, d.st.since); Object.values(d.st.zs || {}).forEach((z) => { z.today = fix(z.today, z.since); });
      if (d.st.occ && !(d.st.today || []).some(([, b]) => !b)) (d.st.today = d.st.today || []).push([d.st.since, 0]); }
    // sleep mode was removed (2026-12-10): a sensor saved in it goes back to Where people are, on a wall
    if (d.settings.detectMode === 'sleep') { d.settings.detectMode = 'zones'; d.setupDone = false; }
    if (d.settings.mount && d.settings.mount.at === 'bed') d.settings.mount.at = 'wall';
    if (d.settings.mount && !(d.settings.mount.h > 0)) d.settings.mount.h = d.settings.mount.at === 'ceiling' ? 2.8 : 1.8;
    // learning twice used to add a second “Fan” zone (user 2026-12-11) — keep one
    if (Array.isArray(d.zones)) { let seenFan = false; d.zones = d.zones.filter((z) => { if (z.kind !== 'noise' || z.name !== 'Fan') return true; if (seenFan) return false; seenFan = true; return true; }); }
    if (d.settings.roomSize && d.settings.roomSize.x == null) { const R0 = d.settings.roomSize, at = d.settings.mount ? d.settings.mount.at : 'wall'; R0.x = at === 'left' ? 0 : at === 'right' ? R0.w : R0.w / 2; }
    // data from before the map (2026-12-07): one person (phys.x/y in old units), zones on the 4 × 7 plan
    if (!d.mapV) {
      const m = room(d);
      if (d.zones && d.zones.length && d.zones.some((z) => !z.kind)) d.zones.forEach((z, i) => { z.cells = upscale(z.cells, m); z.kind = 'zone'; z.color = z.color || M().ZONE_COLORS[i % 6]; });
      if (!d.zones || !d.zones.length) seedRoom(d);
      d.zones.forEach((z) => { if (!z.n) z.n = nextN(d); });
      if (!Array.isArray(d.stickers)) d.stickers = [];
      const P = d.phys || {}; d.phys = { people: P.here ? [{ id: 'p1', x: (P.x || 2) * m.cols * m.cell / 4, y: (P.y || 3.5) * Math.min(m.rows, 14) * m.cell / 7, move: P.move || 'still' }] : [], fan: !!P.fan };
      Object.assign(d.st, { targets: [], zs: {}, fall: null });
      d.mapV = 1;
    }
    // 2026-12-09: ready-made rooms no longer add “Beyond the wall” around the room by themselves (the map was hard to read)
    if (d.mapV === 1) { d.zones = (d.zones || []).filter((z) => !(z.kind === 'edge' && z.name === 'Beyond the wall' && !d.setupEdges)); d.mapV = 2; }
    // 2026-12-09: the FP2 map was 8 × 10 m with the room in the middle; now the map is the room (6 × 8 m) — move things 1 m left
    if (d.mapV === 2) {
      if (has(d, 'roomSize')) {
        const m = room(d), inRoom = (k) => { const [a, b] = k.split(',').map(Number); return a >= 1 && a <= m.cols && b >= 1 && b <= m.rows; };
        (d.zones || []).forEach((z) => { z.cells = z.cells.map((k) => { const [a, b] = k.split(',').map(Number); return `${a - 2},${b}`; }).filter(inRoom); });
        d.zones = d.zones.filter((z) => z.cells.length && z.kind !== 'edge');
        (d.stickers || []).forEach((st) => { st.x -= 2; });
        d.stickers = (d.stickers || []).filter((st) => st.x > 0 && st.x < m.cols && st.y < m.rows);
        (d.phys.people || []).forEach((p) => { p.x = Math.max(0.3, Math.min(m.cols * m.cell - 0.3, p.x - 1)); });
        d.st.targets = []; d.st.tkey = '';
      }
      d.mapV = 3;
    }
    // 2026-12-09: the door sticker sits inside its door zone, on the wall (it was half outside)
    if (d.mapV === 3) {
      const dz = (d.zones || []).find((z) => z.kind === 'door');
      (d.stickers || []).filter((st) => st.kind === 'door').forEach((st) => { if (!dz) return; const pts = dz.cells.map((k) => k.split(',').map(Number)), a0 = Math.min(...pts.map((p) => p[0])), a1 = Math.max(...pts.map((p) => p[0])), b1 = Math.max(...pts.map((p) => p[1]));
        st.x = (a0 - 1 + a1) / 2; st.y = b1 - 0.9; st.rot = 0; st.s = 1; });
      d.mapV = 4;
    }
  }

  /* ---------- Behaviour: what the radar reports from the room ---------- */
  function sees(d, p) {
    const m = room(d);
    if (has(d, 'mode') && S(d, 'mode') === 'off') return false;
    if (!M().sees(m, p.x / m.cell, p.y / m.cell)) return false;
    if (has(d, 'range')) { const R = S(d, 'range'); if (p.y < R.min || p.y > R.max) return false; }
    if (has(d, 'ignore') && S(d, 'ignore')[Math.min(6, Math.floor(p.y))]) return false;
    if (zoneAt(d, p.x, p.y, 'edge')) return false;   // beyond the wall: no one is made there
    return true;
  }
  const leaveDelay = (d) => (has(d, 'timing') ? S(d, 'timing').leave : has(d, 'presSens') ? ({ high: 30, medium: 15, low: 8 })[S(d, 'presSens')] : 30);
  function tick(d) {
    if (!d.online) return false;
    const st = d.st, now = Date.now(); let ch = false;
    if (st.learnUntil && now >= st.learnUntil) { st.learnUntil = 0; st.learned = now; learnFan(d); Kit.logEv(d, 'learned'); ch = true; }
    let seen = d.phys.people.filter((p) => sees(d, p)).map((p) => ({ id: p.id, x: p.x, y: p.y, move: p.move, fall: !!p.fall && canFall(d) }));
    // a fan looks like a person — unless it sits in a “moves by itself” zone, an ignored strip, or the room was learned
    const fan = FAN(d);
    if (d.phys.fan && !st.learned && !zoneAt(d, fan[0], fan[1], 'noise') && sees(d, { x: fan[0], y: fan[1] })) seen.push({ id: 'ghost', x: fan[0], y: fan[1], move: 'small' });
    // a robot vacuum (or a pet) looks like a small person — unless “Only people” is on or it runs in a “moves by itself” zone
    if (d.phys.robot && !(has(d, 'aiPerson') && S(d, 'aiPerson'))) { const m = room(d), k = now / 1000, rx = m.cols * m.cell / 2 + Math.sin(k / 3) * 1.8, ry = 5.4 + Math.cos(k / 4) * 0.8;
      if (!zoneAt(d, rx, ry, 'noise') && sees(d, { x: rx, y: ry })) seen.push({ id: 'robot', x: rx, y: ry, move: 'large' }); }
    if (!multi(d)) seen = seen.slice(0, 1);
    if (seen.length) {
      st.emptyAt = 0;
      const z0 = fallMode(d) ? null : zoneAt(d, seen[0].x, seen[0].y, 'zone');   // falls: no zones
      if (!st.occ) { st.occ = true; st.since = now; d.blinkAt = now; st.today.push([now, 0]); Kit.logEv(d, 'in', { z: z0 && z0.name }); ch = true;
        const door = zoneAt(d, seen[0].x, seen[0].y); if (has(d, 'notify') && S(d, 'notify').zone && door && (door.kind === 'door' || /door/i.test(door.name))) Kit.push(`${d.name}: someone at the door`, Kit.room(d), '', d); }
      const key = JSON.stringify(seen.map((p) => [p.id, +p.x.toFixed(2), +p.y.toFixed(2), p.move, p.fall]));
      if (key !== st.tkey) { st.tkey = key; st.targets = seen; ch = true; }
      st.zone = z0 ? z0.name : null; st.move = seen[0].move;
      // falls (ceiling): the alarm stays until someone says “I'm OK”
      const fl = seen.find((p) => p.fall);
      if (fl && !st.fall) { const z = zoneAt(d, fl.x, fl.y, 'zone'); st.fall = { t: now, z: z && z.name }; Kit.logEv(d, 'fall', { z: z && z.name }); ch = true;
        if (S(d, 'fallAlert') !== false) Kit.push(`${d.name}: someone fell`, `${z ? 'At the ' + z.name.toLowerCase() + ' · ' : ''}${Kit.room(d)} · tap to see`, 'danger', d); }
      st.lastSeen = now;
    } else if (st.occ) {
      if (!st.emptyAt) { st.emptyAt = now + leaveDelay(d) * 1000; st.move = 'none'; ch = true; }
      else if (now >= st.emptyAt) { st.occ = false; st.emptyAt = 0; st.zone = null; st.targets = []; st.tkey = ''; const last = st.today[st.today.length - 1]; if (last && !last[1]) last[1] = now; Kit.logEv(d, 'out'); ch = true; }
    }
    if (zoneTick(d, now)) ch = true;
    const wantLight = st.occ && st.lux < 60;
    if (has(d, 'relay') && st.relay !== wantLight) { st.relay = wantLight; Kit.logEv(d, 'relay', { on: wantLight }); ch = true; }
    return ch;
  }
  // every zone keeps its own count, since-when and today's strip (zone history; zone scenarios)
  function zoneTick(d, now) {
    const st = d.st; let ch = false;
    zonesOf(d).forEach((z) => {
      const s = st.zs[z.n] || (st.zs[z.n] = { c: 0, since: now - 3 * 3600000, today: [] });
      const c = st.emptyAt ? s.c : st.targets.filter((p) => z.cells.includes(cellOf(d, p.x, p.y))).length;   // while “leaving…” the zone keeps its count
      if (c === s.c) return;
      if (!s.c && c) { s.since = now; s.today.push([now, 0]); Kit.logEv(d, 'zin', { z: z.name }); }
      if (s.c && !c) { s.since = now; const l = s.today[s.today.length - 1]; if (l && !l[1]) l[1] = now; Kit.logEv(d, 'zout', { z: z.name }); }
      s.c = c; ch = true;
    });
    return ch;
  }
  function learnFan(d) {   // the FP2 marks what moved while the room was empty as “moves by itself”
    if (!d.phys.fan || !has(d, 'areas')) return;
    d.zones = (d.zones || []).filter((z) => !(z.auto || (z.kind === 'noise' && z.name === 'Fan')));   // learning again replaces what it found before — never a second “Fan”
    const [x, y] = FAN(d), m = room(d), c0 = Math.floor(x / m.cell), r0 = Math.floor(y / m.cell), cells = [];
    for (let a = c0; a <= c0 + 2; a++) for (let b = r0; b <= r0 + 1; b++) { const k = `${a},${b}`; if (!(d.zones || []).some((z) => z.cells.includes(k))) cells.push(k); }
    if (cells.length) d.zones.push({ n: nextN(d), name: 'Fan', kind: 'noise', color: 'gray', cells, auto: true });
  }

  /* ---------- Text ---------- */
  const MOVE = { large: 'walking', small: 'moving a little', still: 'sitting still', none: '' };
  const count = (d) => (d.st.occ ? Math.max(1, d.st.targets.length) : 0);
  function word(d) {
    if (!d.online) return 'Unknown'; const st = d.st;
    if (st.fall) return 'Someone fell';
    if (st.learnUntil) return 'Learning…';
    if (!st.occ) return 'Empty';
    if (st.emptyAt) return 'Leaving…';
    return multi(d) && count(d) > 1 ? `${count(d)} people` : 'Someone here';
  }
  const tone = (d) => (d.online && d.st.fall ? 'alarm' : 'closed');   // “Someone here” stays white like every neutral state word (user, 2026-11-18)
  const where = (y) => (y < 2.4 ? 'near the sensor' : y < 4.8 ? 'in the middle of the room' : 'on the far side');
  function subText(d) {
    const st = d.st;
    if (!d.online) return `Last report ${when(st.lastSeen)}`;
    if (st.fall) return `${st.fall.z ? `At the ${st.fall.z.toLowerCase()} · ` : ''}${Kit.dur((Date.now() - st.fall.t) / 1000)} ago`;
    if (st.learnUntil) return `Keep the room empty · ${Math.ceil((st.learnUntil - Date.now()) / 1000)} s`;
    if (st.occ && st.emptyAt) return `Empty in ${Math.max(0, Math.ceil((st.emptyAt - Date.now()) / 1000))} s if nobody moves`;
    if (st.occ) {
      if (multi(d) && count(d) > 1) {
        const names = zonesOf(d).filter((z) => (st.zs[z.n] || {}).c).map((z) => z.name);
        const loose = st.targets.length - zonesOf(d).reduce((s, z) => s + ((st.zs[z.n] || {}).c || 0), 0);
        return [...names, loose > 0 && (names.length ? 'elsewhere' : 'in the room')].filter(Boolean).join(' · ');
      }
      const t = st.targets[0] || {}, place = has(d, 'zones') && st.zone ? `At the ${st.zone.toLowerCase()}` : has(d, 'distance') && t.y != null ? where(t.y).replace(/^./, (c) => c.toUpperCase()) : '';
      const b = [place, has(d, 'motionState') && MOVE[st.move]].filter(Boolean);
      return `${b.length ? b.join(' · ') + ' · ' : ''}for ${Kit.dur((Date.now() - st.since) / 1000)}`;
    }
    return `Empty since ${when(st.today.length ? st.today[st.today.length - 1][1] || st.lastSeen : st.lastSeen)}`;
  }
  function tileStatus(d) {
    if (!d.online) return { text: 'Offline', tone: 'danger' };
    if (d.st.fall) return { text: 'Someone fell', tone: 'danger' };
    if (has(d, 'battery') && d.battery <= 20) return { text: 'Battery low', tone: 'warn' };
    if (!d.st.occ) return { text: 'Empty' };
    if (multi(d) && count(d) > 1) return { text: `${count(d)} people` };
    return { text: has(d, 'zones') && d.st.zone ? `Someone · ${d.st.zone}` : 'Someone here' };
  }
  const homeTiles = (d) => { const s = tileStatus(d); return [{ ch: 0, name: d.name, icon: 'dev-presence', on: false, status: s.text, tone: s.tone, alert: d.online && !!d.st.fall, controllable: false, offline: !d.online }]; };   // a fall: the white alarm tile, red icon (like smoke / leak)
  // Scenarios: the room is channel 0; every people zone of a sensor that tracks people is its own channel (its number)
  const scnTiles = (d) => homeTiles(d).concat(has(d, 'zones') ? zonesOf(d).map((z) => ({ ch: z.n, name: `${z.name} zone`, icon: 'dev-presence', status: (d.st.zs[z.n] || {}).c ? 'Someone' : 'Empty', controllable: false, offline: !d.online })) : []);
  const zoneSig = (d, ch) => { const z = zonesOf(d).find((q) => q.n === ch); return { someone: d.online && !!(z && (d.st.zs[z.n] || {}).c) }; };

  /* ---------- The map on the device page (canvas, eased people) ---------- */
  const ANIM = new Map();   // device id → { people: Map(id → {x, y, a, still}) }
  let raf = 0, lastT = 0;
  const smooth = (cur, to, dt, tau) => cur + (to - cur) * (1 - Math.exp(-dt / tau));
  function viewRows(d) {   // “Fit to the room”: only the rows that hold something (+ one), at least 8 m² worth
    const m = room(d);
    if (!has(d, 'zones')) return Math.min(m.rows, has(d, 'range') ? Math.ceil(S(d, 'range').max / m.cell) + 1 : 12);   // no zones: as far as it sees
    if (has(d, 'roomSize') || !has(d, 'homeView') || S(d, 'homeView') === 'full') return m.rows;
    let r = 0;
    (d.zones || []).forEach((z) => { if (z.kind === 'edge') return; z.cells.forEach((c) => { r = Math.max(r, +c.split(',')[1]); }); });
    (d.stickers || []).forEach((s) => { r = Math.max(r, Math.ceil(s.y + 1)); });
    d.phys.people.forEach((p) => { r = Math.max(r, Math.ceil(p.y / m.cell) + 1); });
    return Math.min(m.rows, Math.max(8, r + 1));
  }
  // Everything it covers: the room inside the sensor's whole reach, the rest a “Not watched” edge (Aqara: Full View)
  function fullModel(d) {
    const m = room(d), c = coverOf(d), R0 = S(d, 'roomSize'), ox = Math.round((c.x - (R0.x != null ? R0.x : R0.w / 2)) / m.cell), cols = c.w / m.cell, rows = c.d / m.cell;
    const shift = (k) => { const [a, b] = k.split(',').map(Number); return `${a + ox},${b}`; }, inside = (a, b) => a > ox && a <= ox + m.cols && b <= m.rows;
    const out = []; for (let a = 1; a <= cols; a++) for (let b = 1; b <= rows; b++) if (!inside(a, b)) out.push(`${a},${b}`);
    return { ox, m: Object.assign({}, m, { cols, rows, sx: c.x / m.cell, zones: (d.zones || []).map((z) => Object.assign({}, z, { cells: z.cells.map(shift) })).concat(out.length ? [{ name: 'Not watched', kind: 'edge', color: 'gray', cells: out }] : []), stickers: (d.stickers || []).map((s) => Object.assign({}, s, { x: s.x + ox })) }) };
  }
  const isFull = (d) => has(d, 'homeView') && has(d, 'roomSize') && (ANIM.get(d.id) || {}).full != null ? ANIM.get(d.id).full : has(d, 'homeView') && has(d, 'roomSize') && S(d, 'homeView') === 'full';
  function drawMap(cv, d, t, dt) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, m = room(d), st = d.st, off = !d.online;
    const A = ANIM.get(d.id) || (ANIM.set(d.id, { people: new Map(), drawn: false, wave: t + 0.4, n: null }), ANIM.get(d.id));
    const shown = off ? [] : st.targets;
    const leaving = !!(st.occ && st.emptyAt);
    shown.forEach((p) => { if (!A.people.has(p.id)) A.people.set(p.id, { x: p.x, y: p.y, a: A.drawn ? 0 : 1, still: 0 }); });
    const people = [];
    A.people.forEach((q, id) => {
      const p = shown.find((x) => x.id === id), ta = p ? (leaving ? 0.4 : 1) : 0;
      if (p) { const k = reduce ? 1 : 1 - Math.exp(-dt / 0.6); q.x += (p.x - q.x) * k; q.y += (p.y - q.y) * k; q.fall = p.fall; }
      q.a = smooth(q.a, ta, dt, ta ? 0.3 : 0.6); q.still = p && p.move === 'still' && !reduce ? 1 : 0;
      if (!p && q.a < 0.02) { A.people.delete(id); return; }
      people.push({ x: q.x / m.cell, y: q.y / m.cell, a: q.a, still: q.still, fall: q.fall });
    });
    A.drawn = true;
    // zone counts (lit zones show “Sofa · 1”)
    const occ = {}; (d.zones || []).forEach((z, i) => { const c = (st.zs[z.n] || {}).c; if (c && !off && (z.kind || 'zone') === 'zone') occ[i] = c; });
    const dist = !has(d, 'zones') && has(d, 'distance') && st.occ && st.targets[0] ? st.targets[0].y : null;
    // the radar wave runs ONCE: when the page opens and when someone comes in / walks into a zone (never as a loop)
    const n = shown.length, zc = Object.values(occ).reduce((q, v) => q + v, 0);
    if (A.n != null && (n > A.n || zc > A.zc) && !(t - A.wave < 3.8)) A.wave = t;
    A.n = n; A.zc = zc;
    const wave = reduce || off ? null : (t - A.wave) / 3.8;
    const F2 = isFull(d) ? fullModel(d) : null;
    if (F2) people.forEach((p) => { p.x += F2.ox; });
    cv._info = M().draw(cv, F2 ? F2.m : Object.assign({}, m, has(d, 'zones') ? {} : { zones: [], stickers: [] }), {
      t: reduce ? 0 : t, r1: F2 ? F2.m.rows : viewRows(d), occ, off, wave, maxH: 380,   // never taller than this — the word and the cards under it stay in view
      people: has(d, 'zones') || has(d, 'people') ? people : [],
      distance: dist, glow: !has(d, 'zones') && !has(d, 'distance') && st.occ ? (leaving ? 0.4 : 1) : 0,
    });
    const s = `${st.occ ? (leaving ? 'leaving' : 'here') : 'none'}|${people.filter((p) => p.a > 0.5).length}|${Object.keys(occ).map((i) => d.zones[i].name).join(',')}`;
    if (cv.dataset.state !== s) cv.dataset.state = s;
  }
  function frame(now) {
    const t = now / 1000, dt = Math.min(0.05, lastT ? t - lastT : 0.016); lastT = t;
    const cvs = [...document.querySelectorAll('.pr-map canvas[data-id]')];
    if (!cvs.length) { raf = 0; lastT = 0; return; }
    cvs.forEach((cv) => { const d = Store.device(cv.dataset.id); if (d) drawMap(cv, d, t, dt); });
    raf = requestAnimationFrame(frame);
  }
  // touch and hold the map: the room only ⇄ everything it covers (Aqara: “Touch and hold the map to open Full View”)
  function afterRender() {
    if (!raf) raf = requestAnimationFrame(frame);
    document.querySelectorAll('.pr-map[data-action="pr-maptap"]').forEach((el) => {
      if (el.dataset.hold) return; el.dataset.hold = '1'; let t0 = 0;
      const stop = () => clearTimeout(t0);
      el.addEventListener('pointerdown', () => { stop(); t0 = setTimeout(() => {
        const d = Store.device(el.querySelector('canvas').dataset.id); if (!d || !has(d, 'homeView') || !has(d, 'roomSize')) return;
        const A = ANIM.get(d.id) || (ANIM.set(d.id, { people: new Map(), drawn: false, wave: 0, n: null }), ANIM.get(d.id));
        A.full = !isFull(d); el.dataset.held = '1'; UI.haptic('light');
        UI.toast(A.full ? 'Everything the sensor covers' : 'Only your room'); }, 520); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => el.addEventListener(ev, stop));
    });
  }

  /* ---------- Device page ---------- */
  const zoneWord = (d, z) => { const c = (d.st.zs[z.n] || {}).c || 0; return !d.online ? '—' : c > 1 ? `${c} people` : c ? 'Someone' : 'Empty'; };
  function page(d) {
    const st = d.st; let h = '';
    if (!d.online) h += Kit.banner('ban-off', 'danger', 'bolt-crossed', `<b>Offline</b> · No report since ${when(st.lastSeen)}`);
    if (d.online && st.fall) h += Kit.banner('ban-fall', 'danger', 'round-info', `<b>Someone fell${st.fall.z ? ' at the ' + esc(st.fall.z.toLowerCase()) : ''}</b> · ${when(st.fall.t)} · check on them`);
    if (has(d, 'battery') && d.battery <= 20) h += Kit.banner('ban-batt', 'warn', 'battery', `<b>Battery low · ${d.battery} %</b>`);
    if (has(d, 'mode') && S(d, 'mode') === 'off') h += Kit.banner('ban-mode', 'info', 'round-info', '<b>Radar is off</b> · Only movement is seen — a still person looks like an empty room');
    if (has(d, 'detectMode') && S(d, 'detectMode') === 'fall' && room(d).mount !== 'ceiling') h += Kit.banner('ban-fallmount', 'info', 'round-info', `<b>Falls are seen only from the ceiling</b> · ${has(d, 'areas') ? 'Set up the room again in Settings' : 'Change How it is mounted in Settings'}`);
    // no room map (Aqara: none in fall mode; sensors that only say “someone here”): EXACTLY the motion sensor's dots
    // picture, also on the ceiling (user 2026-12-12: no ring variant) —
    // blue when empty, warm when someone is here, red on a fall; while so, the motion wave runs every 3.6 s (user 2026-12-12)
    if (fallMode(d) || (!has(d, 'zones') && !has(d, 'distance'))) {
      const cls = ['ct-card', 'mo-card', 'pr-dots', st.occ ? 'is-occ' : '', st.fall ? 'is-fall' : '', !d.online ? 'is-off' : '', d.online && (st.occ || st.fall) ? 'breathing' : ''].join(' ');   // the wave runs again and again while someone is here / has fallen
      h += `<div class="pad" data-key="scene"><div class="${cls}" data-cl="scene" role="img" aria-label="${esc(word(d))}">${Devices.motion.dotsSvg()}</div></div>`;
    }
    else h += `<div class="pad" data-key="scene"><div class="pr-map" role="img" aria-label="${esc(word(d) + (subText(d) ? ' · ' + subText(d) : ''))}" data-action="pr-maptap"><canvas data-keep data-id="${esc(d.id)}"></canvas></div></div>`;
    h += Kit.readout(word(d), tone(d), subText(d), has(d, 'relay') && st.relay ? 'Light on' : '');
    if (d.online && st.fall) h += `<div class="pad" data-key="fallok" style="margin-top:20px"><button class="btn btn-opposite btn-block" data-action="pr-fallok">They are OK</button></div>`;
    // everything under the readout is ONE grid of cards, 10 px apart like every device page (user 2026-12-09: “why are the gaps so big”):
    // the zones (who is where; tap = that zone's day) · the readings · today's strip.
    // Set up the room, How it is mounted and Zones and furniture live in Device Settings → Room (user 2026-12-09)
    const Z = has(d, 'zones') ? zonesOf(d) : [], items = [];
    const group = (list) => list.forEach((html, i) => items.push(html.replace('%W%', list.length % 2 && i === list.length - 1 ? ' wide' : '')));
    group(Z.map((z) => `<button class="info-card pr-zcard%W%" data-key="z${z.n}" data-action="pr-zone" data-n="${z.n}"><span><i class="pr-zdot" style="background:${M().rgba(z.color || 'blue', 1)}"></i>${esc(z.name)}</span><b data-num>${esc(zoneWord(d, z))}</b></button>`));
    group([
      fallMode(d) && ['fall', 'Falls', !d.online ? '—' : st.fall ? 'Someone fell' : 'Normal'],
      fallMode(d) && ['pres', 'In the room', !d.online ? '—' : st.occ ? 'Someone' : 'Nobody'],
      has(d, 'light') && ['light', 'Light', st.lux < 30 ? 'Dark' : st.lux < 200 ? 'Dim' : 'Bright'],
      has(d, 'relay') && ['relay', 'Ceiling light', st.relay ? 'On' : 'Off'],
      has(d, 'climate') && ['t', 'Temperature', `${st.t.toFixed(1)} °C`, 'count'],
      has(d, 'climate') && ['h', 'Humidity', `${Math.round(st.h)} %`, 'count'],
    ].filter(Boolean).map(([k, l, v, n]) => `<div class="info-card%W%" data-key="c-${k}"><span>${esc(l)}</span><b data-num${n ? '="count"' : ''}>${esc(v)}</b></div>`));
    if (has(d, 'battery')) items.push(`<div class="info-card wide" data-key="c-batt"><span>Battery</span><b data-num="count">${d.battery} %</b>${icon('battery')}</div>`);
    if (has(d, 'history')) items.push(strip('strip', 'Occupied today', st.today, true));
    if (items.length) h += `<div class="pad info-grid" data-key="cards" style="margin-top:24px">${items.join('')}</div>`;
    return h + '<div style="height:28px"></div>';
  }
  function strip(key, label, ranges, bare) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0); const day = 86400000, now = Date.now(), pct = (t) => ((Math.max(t0.getTime(), t) - t0.getTime()) / day) * 100;
    const R = ranges.filter(([a, b]) => (b || now) > t0.getTime());
    return `${bare ? '' : `<div class="pad" data-key="${key}" style="margin-top:24px">`}<div class="info-card wide sm-level pr-strip-card"${bare ? ` data-key="${key}"` : ''}><span>${esc(label)} · ${Kit.dur(R.reduce((s, [a, b]) => s + ((b || now) - Math.max(a, t0.getTime())), 0) / 1000)}</span>
      ${dayBar(R)}</div>${bare ? '' : '</div>'}`;
  }
  function dayBar(R, legend) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0); const day = 86400000, now = Date.now(), pct = (t) => ((Math.max(t0.getTime(), t) - t0.getTime()) / day) * 100;
    return `<div class="ct-strip"><div class="bar">${R.filter(([a, b]) => (b || now) > t0.getTime()).map(([a, b]) => `<i style="left:${pct(a).toFixed(2)}%;width:max(3px,${(pct(b || now) - pct(a)).toFixed(2)}%)"></i>`).join('')}<b style="left:${pct(now).toFixed(2)}%"></b></div>
      <div class="axis"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>${legend ? Kit.stripLegend(legend) : ''}</div>`;
  }
  // Event History: today's strip on top, like the motion and door sensors (the room, then each zone that had someone)
  function historyChart(d) {
    const Z = has(d, 'zones') ? zonesOf(d).filter((z) => ((d.st.zs[z.n] || {}).today || []).length) : [];
    return UI.group('Today', `<div class="group-pad pr-hist">${dayBar(d.st.today, 'Someone here')}</div>`)
      + (Z.length ? UI.group('Zones today', `<div class="group-pad pr-hist">${Z.map((z) => `<div class="pr-hist-z"><span><i class="pr-zdot" style="background:${M().rgba(z.color || 'blue', 1)}"></i>${esc(z.name)}</span>${dayBar(d.st.zs[z.n].today)}</div>`).join('')}</div>`) : '');
  }
  function live(d, root) { UI.setNum(root.querySelector('[data-live="sub"]'), subText(d)); }

  // one zone's day (tap a zone card or the zone on the map)
  function zoneSheet(d, n) {
    const z = zonesOf(d).find((q) => q.n === +n); if (!z) return;
    UI.sheet({
      title: z.name,
      render: () => {
        const s = d.st.zs[z.n] || { c: 0, since: Date.now(), today: [] };
        return `<div class="pad info-grid">${[['Now', zoneWord(d, z)], [s.c ? 'For' : 'Empty for', Kit.dur((Date.now() - s.since) / 1000)]].map(([a, b]) => `<div class="info-card"><span>${a}</span><b>${esc(b)}</b></div>`).join('')}${strip('zstrip', 'Someone here today', s.today, true)}</div>`;
      },
      footer: `<button class="btn btn-secondary btn-block" data-action="pr-zedit" data-n="${z.n}">Edit zone</button>`,
    });
  }
  const openPlaces = (d, from, extra = '') => UI.go(`places.html?id=${encodeURIComponent(d.id)}&from=${from}${extra}`);
  function bindPage(d, ctx) {
    UI.on({
      'pr-zone': ({ n }) => zoneSheet(d, n),
      'pr-zedit': ({ n }) => { UI.closeSheet(); openPlaces(d, 'device', `&z=${n}`); },
      'pr-fallok': () => { d.st.fall = null; d.phys.people.forEach((p) => { p.fall = false; }); Kit.logEv(d, 'fallok'); Store.save(); ctx.render(); },
      'pr-maptap': (a, el, e) => {   // tap a zone on the map = its day
        if (!has(d, 'zones') || !e || el.dataset.held) { delete el.dataset.held; return; }
        const F2 = isFull(d) ? fullModel(d) : null, cv = el.querySelector('canvas'), r = cv.getBoundingClientRect(), I = cv._info || { px: r.width / room(d).cols, ox: 0 }, px = I.px;
        const k = `${Math.floor((e.clientX - r.left - I.ox) / px) + 1 - (F2 ? F2.ox : 0)},${Math.floor((e.clientY - r.top) / px) + 1}`, z = zonesOf(d).find((q) => q.cells.includes(k));
        if (z) zoneSheet(d, z.n);
      },
    });
  }

  /* ---------- Settings ---------- */
  // How it is mounted: four pictures of what it sees from there (the same wedge the map shades)
  function mountPic(at) {
    const W = 120, H = 84, cx = at === 'left' ? 6 : at === 'right' ? W - 6 : W / 2, cy = at === 'ceiling' ? H / 2 : 6;
    const R = at === 'ceiling' ? 28 : 74, a0 = at === 'left' ? 0 : at === 'right' ? 90 : 30, a1 = at === 'left' ? 90 : at === 'right' ? 180 : 150;
    const P = (a) => `${(cx + R * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(cy + R * Math.sin(a * Math.PI / 180)).toFixed(1)}`;
    const view = at === 'ceiling' ? `<circle cx="${cx}" cy="${cy}" r="${R}" class="pr-mp-view"/>` : `<path d="M${cx} ${cy} L${P(a0)} A${R} ${R} 0 0 1 ${P(a1)} Z" class="pr-mp-view"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="pr-mp" aria-hidden="true"><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="10" class="pr-mp-room"/>${view}<rect x="${cx - 6}" y="${cy - 3}" width="12" height="6" rx="3" class="pr-mp-dev"/></svg>`;
  }
  // falls are seen only from the ceiling; the other modes from a wall or a corner — the sheet offers only what fits
  // the FP2's modes each have their place: falls — ceiling, where people are — a wall or a corner
  const mountsFor = (d) => (!has(d, 'detectMode') ? null : S(d, 'detectMode') === 'fall' ? ['ceiling'] : ['wall', 'left', 'right']);
  // the height is the user's own (user 2026-12-09: “every home is different”) — − 1.8 m +, 10 cm steps, with the best range under the name
  const HEIGHT = { wall: [1, 2.5, '1.5–2 m'], ceiling: [2.2, 4, '2.5–2.8 m'] };
  const heightOf = (at) => HEIGHT[at === 'ceiling' ? 'ceiling' : 'wall'];
  // falls: the only place is the ceiling — no choice to make, so a side view explains it instead (user 2026-12-09):
  // the ceiling, the sensor, its cone down to a 2 m circle on the floor, a person inside it, and the height you set
  function ceilingPic(h) {
    const W = 311, H = 176, cx = W / 2, top = 18, floor = 150, r = 92;
    return `<svg viewBox="0 0 ${W} ${H}" class="pr-ceilpic" aria-hidden="true">
      <defs><linearGradient id="prCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".38"/><stop offset="1" stop-color="var(--primary)" stop-opacity=".06"/></linearGradient></defs>
      <rect x="0" y="${top - 6}" width="${W}" height="6" rx="2" class="pr-cp-wall"/>
      <rect x="0" y="${floor}" width="${W}" height="2" rx="1" class="pr-cp-wall"/>
      <path d="M${cx - 9} ${top + 9} L${cx - r} ${floor} L${cx + r} ${floor} L${cx + 9} ${top + 9} Z" fill="url(#prCone)"/>
      <ellipse cx="${cx}" cy="${floor}" rx="${r}" ry="9" class="pr-cp-ring"/>
      <rect x="${cx - 16}" y="${top}" width="32" height="10" rx="5" class="pr-cp-dev"/><circle cx="${cx}" cy="${top + 5}" r="2" class="pr-cp-dot"/>
      <g class="pr-cp-person" transform="translate(${cx + 34} ${floor - 58})"><circle cx="0" cy="7" r="7"/><path d="M-10 58 V30 a10 10 0 0 1 10 -10 a10 10 0 0 1 10 10 V58 Z"/></g>
      <line x1="24" y1="${top + 2}" x2="24" y2="${floor - 2}" class="pr-cp-dim"/>
      <path d="M20 ${top + 2} h8 M20 ${floor - 2} h8" class="pr-cp-dim"/>
      <text x="32" y="${(top + floor) / 2 + 4}" class="pr-cp-t">${(+h).toFixed(1)} m</text>
      <text x="${cx}" y="${floor + 24}" text-anchor="middle" class="pr-cp-s">Falls are seen inside this 2 m circle</text>
    </svg>`;
  }
  function mountHTML(v, only) {
    const [lo, hi, best] = heightOf(v.at);
    if (only && only.length === 1 && only[0] === 'ceiling') return `<div class="pr-ceil">${ceilingPic(v.h)}</div>
      <div class="list pr-height"><div class="cell"><span class="cell-main"><span class="cell-title" style="display:block">Ceiling height</span><span class="cell-sub" style="display:block">Works best at ${best}</span></span>${Kit.stepper('pr-mh', 'h', `${(+v.h).toFixed(1)} m`, v.h <= lo, v.h >= hi)}</div></div>`;
    return `<div class="pr-mounts">${MOUNTS.filter(([k]) => !only || only.includes(k)).map(([k, l, s]) => `<button class="pr-mount" data-action="pr-mount" data-v="${k}" aria-pressed="${v.at === k}">${mountPic(k)}<span class="pr-mount-t">${esc(l)}</span><span class="pr-mount-s">${esc(s)}</span></button>`).join('')}</div>
      <div class="list pr-height"><div class="cell"><span class="cell-main"><span class="cell-title" style="display:block">${v.at === 'ceiling' ? 'Ceiling height' : 'Height from the floor'}</span><span class="cell-sub" style="display:block">Works best at ${best}</span></span>${Kit.stepper('pr-mh', 'h', `${(+v.h).toFixed(1)} m`, v.h <= lo, v.h >= hi)}</div></div>`;
  }
  const stepHeight = (m, dir) => { const [lo, hi] = heightOf(m.at); if (!isFinite(m.h)) m.h = m.at === 'ceiling' ? 2.8 : 1.8; m.h = Math.round(Math.max(lo, Math.min(hi, m.h + 0.1 * dir)) * 10) / 10; };
  const pickMount = (m, v) => { m.at = v; const [lo, hi] = heightOf(v); if (m.h < lo || m.h > hi) m.h = v === 'ceiling' ? 2.8 : 1.8; };
  // What to watch for (the FP2's detection modes): a picture each — the sensor, what it sees, the person
  const MODES = [['zones', 'Where people are', 'Who is in which zone · up to 5 people', 'On a wall'], ['fall', 'Falls', 'Tells you at once when someone falls · one person', 'On the ceiling']];
  // the pictures: js/presence-art.js (Aqara shows the sensor in its place; ours shows what each mode is for)
  const modePic = (k) => `<span class="pr-mp pr-mp-art">${k === 'fall' ? PresenceArt.modeFall() : PresenceArt.modeZones()}</span>`;
  const modeHTML = (cur) => `<div class="pr-mounts pr-modes">${MODES.map(([k, l, s, where]) => `<button class="pr-mount" data-action="pr-mode" data-v="${k}" aria-pressed="${cur === k}">${modePic(k)}<span class="pr-mount-t">${esc(l)}</span><span class="pr-mount-s">${esc(s)}</span><span class="pr-mount-tag">${esc(where)}</span></button>`).join('')}</div>`;
  // another mode needs the sensor somewhere else (falls: ceiling) — like the FP2, switching starts the room set-up again
  function switchMode(d, v) {
    if (v === S(d, 'detectMode')) { UI.closeSheet(); return; }
    const name = MODES.find((x) => x[0] === v)[1], m = S(d, 'mount'), moves = (v === 'fall') !== (m.at === 'ceiling');
    UI.confirm({ title: `Switch to ${name}?`, ok: 'Switch', danger: false,
      text: v === 'fall' ? 'Falls are seen from the ceiling. Move the sensor there — then set up the room again in a few steps.' : moves ? 'This mode needs the sensor on a wall or in a corner. Move it — then set up the room again in a few steps.' : 'Set up the room again in a few steps so the sensor knows what to look for.',
      onOk: () => { d.settings.detectMode = v; if (v === 'fall') pickMount(m, 'ceiling'); else if (m.at === 'ceiling') pickMount(m, 'wall'); d.setupDone = false; Store.save(); UI.closeSheet();
        UI.go(`places.html?id=${encodeURIComponent(d.id)}&from=settings&guide=1&step=2`); } });
  }
  function bindMount(d, commit) {
    UI.on({
      'pr-mount': ({ v }) => { pickMount(S(d, 'mount'), v); commit(); },
      'pr-mh': ({ d: dir }) => { stepHeight(S(d, 'mount'), +dir); commit(); },
      'pr-guide': () => { UI.closeSheet(); UI.go(`places.html?id=${encodeURIComponent(d.id)}&from=settings&guide=1`); },
    });
  }
  function openIgnore(d, ctx) {
    const s = UI.sheet({
      title: 'Parts not to watch', sub: 'Tap a strip of the room where a fan or a curtain moves — the radar will ignore it (a person there won’t be seen either)',
      render: () => `<div class="pr-strips">${S(d, 'ignore').map((on, r) => { const R = has(d, 'range') ? S(d, 'range') : { min: 0, max: 7 }, out = r + 1 <= R.min || r >= R.max;
        return `<button class="pr-stripbtn ${out ? 'out' : on ? 'on' : ''}" ${out ? 'disabled' : `data-action="pr-band" data-i="${r}"`}><span>${r}–${r + 1} m</span><b>${out ? 'Out of range' : on ? 'Not watched' : 'Watched'}</b></button>`; }).join('')}</div>`,
    });
    UI.on({ 'pr-band': ({ i }) => { S(d, 'ignore')[+i] = !S(d, 'ignore')[+i]; Store.save(); ctx.render(); s.refresh(); } });
  }
  const setupRow = (d) => (has(d, 'areas') ? `<button class="cell" data-action="pr-setup"><span class="cell-main"><span class="cell-title" style="display:block">Set up the room</span><span class="cell-sub" style="display:block">${d.setupDone ? 'Change one step, or all of them after you move the sensor' : '5 short steps so it sees only real people'}</span></span>${icon('chevron-right', 'chev')}</button>` : '');
  const settings = (d) => Kit.settingsHTML(F, GROUPS, d, { head: { 'Zones & areas': setupRow(d) }, foot: { Detection: 'Stored in the sensor.' } });
  const EV = { in: (e) => `Someone came in${e.z ? ' · ' + e.z : ''}`, out: 'Room empty', zin: (e) => `Someone at the ${e.z.toLowerCase()}`, zout: (e) => `${e.z} empty`, fall: (e) => `Someone fell${e.z ? ' at the ' + e.z.toLowerCase() : ''}`, fallok: 'Marked as OK', relay: (e) => `Light ${e.on ? 'on' : 'off'}`, learned: 'Learned the empty room', offline: 'Stopped answering', cleared: 'Map cleared' };
  function bindSettings(d, ctx) {
    Kit.bindSettings(F, d, ctx, {
      learn: () => UI.go(`places.html?id=${encodeURIComponent(d.id)}&from=settings&learn=1`),   // its own page with the radar (user 2026-12-09)
      clearAll: () => { Object.assign(d.st, { targets: [], tkey: '', emptyAt: Date.now() - 1 }); d.phys.people = []; Kit.logEv(d, 'cleared'); tick(d); Store.save(); ctx.render(); UI.toast('The map is clear'); },
    });
    UI.on({ 'pr-zones': () => openPlaces(d, 'settings'), 'pr-setup': () => openPlaces(d, 'settings', d.setupDone ? '&setup=1' : '&guide=1'), 'pr-ignore': () => openIgnore(d, ctx), 'rs-history': () => Kit.historySheet(d, EV, 'When the room was occupied', () => historyChart(d)) });
  }
  const about = (d) => [['Room', word(d)], ...(has(d, 'zones') && d.st.zone ? [['Place', d.st.zone]] : [])];

  /* ---------- Prototype panel: the real room — people come and go, walk to a zone, fall; a fan fools the radar ---------- */
  let walkT = {};
  function protoPanel(d) {
    const P = d.phys.people, Z = (d.zones || []).filter((z) => z.cells.length && (z.kind || 'zone') !== 'edge');
    const MV = [['still', 'Still'], ['small', 'A little'], ['large', 'Walking']], max = presetOf(d).people || 1;
    const placeOf = (p) => { const z = zoneAt(d, p.x, p.y); return z ? z.name : 'the room'; };
    return Kit.protoHead('Presence sensor prototype', '9. Presence_Sensor_Interface.html', PRESETS, d) + `
      <h3>The room · <span style="font-weight:400">${P.length ? P.length + (P.length > 1 ? ' people' : ' person') : 'nobody'}${d.phys.fan ? ' · fan on' : ''}</span></h3>
      <div class="pp-row">${Kit.ppBtn('pp-in', '🚶 Someone comes in', P.length < max)}${Kit.ppBtn('pp-walk', '🔁 Everyone walks around', P.length > 0)}</div>
      ${P.map((p, i) => `<div class="pp-group">Person ${i + 1} · ${esc(placeOf(p))}${p.fall ? ' · fell' : ''}</div>
        <div class="pp-seg pp-wrap">${Z.map((z) => `<button class="${zoneAt(d, p.x, p.y) === z ? 'on' : ''}" data-action="pp-go" data-p="${p.id}" data-n="${z.n}">${esc(z.name)}</button>`).join('')}</div>
        <div class="pp-seg">${MV.map(([k, l]) => `<button class="${p.move === k ? 'on' : ''}" data-action="pp-move" data-p="${p.id}" data-m="${k}">${l}</button>`).join('')}</div>
        <div class="pp-row">${Kit.ppBtn('pp-leave', '👋 Leaves')}${Kit.ppBtn('pp-fall', '🆘 Falls down', has(d, 'detectMode') && !p.fall)}</div>`.replace(/data-action="pp-(leave|fall)"/g, `data-action="pp-$1" data-p="${p.id}"`)).join('')}
      <h3>How the sensor really hangs</h3>
      <div class="pp-row">${Kit.ppBtn('pp-upside', d.phys.upside ? '🔃 Mounted the right way up' : '🔃 Mounted upside down', has(d, 'flip'))}${Kit.ppBtn('pp-tilt', d.phys.tilted ? '📐 Straighten it' : '📐 Hang it crooked', has(d, 'mount'))}</div>
      <h3>Around the sensor</h3>
      <div class="pp-row">${Kit.ppBtn('pp-robot', d.phys.robot ? '🤖 Robot vacuum stops' : '🤖 Robot vacuum runs', has(d, 'aiPerson'))}</div>
      <div class="pp-row">${Kit.ppBtn('pp-fan', d.phys.fan ? '🌀 Fan off' : '🌀 Fan on (fools the radar)')}${Kit.ppBtn('pp-dark', d.st.lux < 30 ? '☀️ Daylight' : '🌙 Evening (dark)', has(d, 'light'))}</div>
      <div class="pp-row">${Kit.ppBtn('pp-batt', d.battery <= 20 ? '🔋 New battery' : '🔋 Battery low', has(d, 'battery'))}${Kit.ppBtn('pp-online', d.online ? '📴 Stops answering' : '📶 Answers again')}</div>` + Kit.protoFeatures(F, GROUPS, d);
  }
  function bindProto(d, ctx) {
    const P = () => d.phys.people, per = (id) => P().find((p) => p.id === id);
    const speed = 0.9;   // m/s
    // a little script of steps [x, y, move]; each person walks on their own
    const script = (p, steps, loop) => {
      clearTimeout(walkT[p.id]);
      const run = (i) => {
        if (!per(p.id)) return;
        const [x, y, move] = steps[i], ms = Math.round(Math.hypot(x - p.x, y - p.y) / speed * 1000);
        Object.assign(p, { x, y, move: ms > 200 ? 'large' : move }); tick(d); Store.save(); ctx.render();
        walkT[p.id] = setTimeout(() => { p.move = move; tick(d); Store.save(); ctx.render(); const n = i + 1 < steps.length ? i + 1 : loop ? 0 : -1; if (n >= 0) walkT[p.id] = setTimeout(() => run(n), loop ? 1500 : 0); }, ms + 200);
      };
      run(0);
    };
    const spots = () => (d.zones || []).filter((z) => z.cells.length && (z.kind || 'zone') === 'zone').map((z) => middleOf(d, z)).concat([middle(d)]);
    const jitter = (q, k) => [q[0] + (k % 2 ? 0.35 : -0.35) * (k > 0), q[1] + (k > 1 ? 0.35 : 0)];
    Kit.bindProto(F, PRESETS, d, ctx, {
      'pp-in': () => {
        const e = entrance(d), id = 'p' + Date.now().toString(36), p = { id, x: e[0], y: e[1], move: 'large' }; P().push(p);
        const free = spots().find((q) => !P().some((o) => o !== p && Math.hypot(o.x - q[0], o.y - q[1]) < 0.6)) || middle(d);
        script(p, [[e[0], e[1], 'large'], [free[0], free[1], 'still']]);
      },
      'pp-walk': () => { const sp = spots(); P().forEach((p, k) => script(p, sp.map((q, i) => { const r = sp[(i + k) % sp.length]; return [...jitter(r, k), 'small']; }), true)); },
      'pp-go': ({ p: id, n }) => { const p = per(id), z = (d.zones || []).find((q) => q.n === +n); if (!p || !z) return; const k = P().filter((o) => o !== p && zoneAt(d, o.x, o.y) === z).length, q = jitter(middleOf(d, z), k);
        script(p, [[q[0], q[1], z.kind === 'door' ? 'small' : 'still']]);
        if (z.kind === 'noise') return 'A person can walk into a “moves by itself” zone — the sensor keeps following them'; },
      'pp-move': ({ p: id, m }) => { clearTimeout(walkT[id]); const p = per(id); if (p) p.move = m; },
      'pp-leave': ({ p: id }) => { clearTimeout(walkT[id]); const p = per(id); if (!p) return; const e = entrance(d);
        script(p, [[e[0], e[1], 'large']]); setTimeout(() => { d.phys.people = P().filter((o) => o.id !== id); tick(d); Store.save(); ctx.render(); }, Math.hypot(e[0] - p.x, e[1] - p.y) / speed * 1000 + 600);
        if (P().length === 1) return `The sensor waits ${leaveDelay(d)} s before saying “empty”`; },
      'pp-fall': ({ p: id }) => { clearTimeout(walkT[id]); const p = per(id); if (!p) return; p.fall = true; p.move = 'still';
        if (!canFall(d)) return S(d, 'detectMode') !== 'fall' ? 'Turn on Falls in What to watch for to see falls' : 'Falls are seen only when the sensor is on the ceiling'; },
      'pp-fan': () => { d.phys.fan = !d.phys.fan; if (d.phys.fan && !d.st.learned) return 'A fan near the window: the radar may think someone is there — mark it as “Moves by itself” or Learn the empty room'; },
      'pp-robot': () => { d.phys.robot = !d.phys.robot; if (d.phys.robot && !S(d, 'aiPerson')) return 'The robot vacuum looks like a small person — turn on “Only people” in Settings'; },
      'pp-upside': () => { d.phys.upside = !d.phys.upside; return d.phys.upside ? 'Now people move the other way on the map — Set up the room checks it (Left and right)' : ''; },
      'pp-tilt': () => { d.phys.tilted = !d.phys.tilted; return d.phys.tilted ? 'Set up the room will say the sensor is not level' : ''; },
      'pp-dark': () => { d.st.lux = d.st.lux < 30 ? 320 : 12; },
      'pp-batt': () => { d.battery = d.battery <= 20 ? 100 : 12; },
      'pp-online': () => { d.online = !d.online; if (!d.online) Kit.logEv(d, 'offline'); else d.st.lastSeen = Date.now(); },
    }, (dd) => { dd.mapV = 0; dd.zones = []; applyDefaults(dd); }, tick);
  }

  return {
    label: 'Presence sensor', F, PRESETS, GROUPS, create, applyDefaults, defaultName: 'Presence sensor',
    icon: () => 'dev-presence', describe: (p) => `${p.manufacturer} · presence radar`,
    historyValue: (d) => (has(d, 'history') ? word(d) : null),
    homeTiles, scnTiles, zoneSig, page, bindPage, live, afterRender, settings, bindSettings, about, tick, busy: (d) => d.st.occ || !!d.st.learnUntil,
    protoPanel, bindProto,
    canFall, fallMode, COVER, coverOf, trueRoom, fullModel, room, zonesOf, nextN, presetOf, mountHTML, modeHTML, bindMount, pickMount, stepHeight, mountsFor, learnFan, NAMES, KIND_NAME, multi, MODES,
  };
})();
