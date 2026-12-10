/* ==========================================================================
   RoomMap — the presence sensor's room, drawn the same way on the device page and in Zones
   (Aqara FP2 study 2026-12-07; clearer map + real furniture 2026-12-09 after the user: “furniture doesn't look
   like furniture, the map and coordinates are hard to read”). One canvas, CSS px, DPR-sharp.
   One meaning per look:
   · the floor = one calm grey surface with a 1 m grid; a “1 m” scale bar in the corner says how big a square is
   · what the sensor SEES = the floor with a dashed blue edge and the words “Sensor sees here”;
     what it does NOT see = darker (outside its view, and zones marked “Beyond the wall”)
   · zones for people = their colour (brighter + “Sofa · 2” when someone is there); door = dashed green;
     “moves by itself” = grey dashed; “no fall alarms here” = orange dashed
   · furniture = top-down drawings you recognise at a glance: sofa with cushions, bed with pillows and a duvet,
     a table with its chairs, a plant with leaves… in a few solid tones, with a soft shadow so they lift off the floor
   · people = a blue dot with a white ring (red if they fell); the sensor = a white pill on the wall, labelled
   ========================================================================== */
const RoomMap = (() => {
  const TAU = Math.PI * 2;
  // the DS colours + 4 more ONLY for zones (user 2026-12-09: “only for zones, add 4 more”) — Apple's dark-mode system purple, pink, teal, indigo
  const C = { blue: [10, 132, 255], green: [48, 209, 88], orange: [255, 124, 10], yellow: [255, 214, 10], red: [255, 69, 58], gray: [142, 142, 147], white: [235, 235, 245],
    purple: [191, 90, 242], pink: [255, 55, 95], teal: [64, 203, 224], indigo: [94, 92, 230] };
  const rgba = (c, a) => `rgba(${C[c][0]},${C[c][1]},${C[c][2]},${a})`;
  const ZONE_COLORS = ['blue', 'green', 'orange', 'yellow', 'red', 'purple', 'pink', 'teal', 'indigo', 'gray'];
  let floorCache = '';
  const FLOOR = () => floorCache || (floorCache = (getComputedStyle(document.documentElement).getPropertyValue('--fill-tertiary') || '').trim() || 'rgba(118,118,128,.24)');
  const FONT = (w, s) => `${w} ${s}px -apple-system, "SF Pro Text", Inter, system-ui, sans-serif`;

  /* what a zone is — the FP2's attributes in everyday words */
  const KINDS = {
    zone: { name: 'A place for people', short: 'Tells who is there — use it in scenarios', fp2: 'Detection zone' },
    door: { name: 'Door or passage', short: 'Where people come in and leave', fp2: 'Entrances and exits' },
    noise: { name: 'Moves by itself', short: 'A fan, a curtain, a robot vacuum — ignored', fp2: 'Interference source' },
    edge: { name: 'Beyond the wall', short: 'Outside the room — reflections are ignored', fp2: 'Boundary' },
    nofall: { name: 'No fall alarms here', short: 'A sofa or a bed — lying down is not a fall', fp2: 'Fall detection exclusion zone' },
  };
  /* furniture: [label, width m, depth m, colour of its tile in the list] — 16 kinds, like the FP2's stickers */
  const STICKERS = {
    sofa: ['Sofa', 2.0, 0.9, 'gray'], armchair: ['Armchair', 0.9, 0.85, 'gray'], chair: ['Chair', 0.5, 0.5, 'gray'], bed: ['Bed', 1.6, 2.0, 'gray'],
    desk: ['Desk', 1.4, 0.7, 'orange'], dining: ['Dining table', 1.4, 1.4, 'orange'], cabinet: ['Wardrobe', 1.2, 0.55, 'orange'], tv: ['TV', 1.6, 0.45, 'orange'],
    lamp: ['Floor lamp', 0.5, 0.5, 'yellow'], plant: ['Plant', 0.7, 0.7, 'green'], bathtub: ['Bathtub', 0.8, 1.7, 'white'], toilet: ['Toilet', 0.45, 0.7, 'white'],
    stove: ['Stove', 0.6, 0.6, 'red'], fridge: ['Fridge', 0.7, 0.7, 'white'], door: ['Door', 0.9, 0.9, 'gray'], curtain: ['Window', 1.8, 0.3, 'gray'],
  };
  const MAX_STICKERS = 20, MAX_ZONES = 30;

  /* ---------- geometry ---------- */
  // a model: { cols, rows, cell (m), mount: 'wall' | 'left' | 'right' | 'ceiling', zones, stickers }
  function sensorAt(m) { return m.mount === 'left' ? [0, 0] : m.mount === 'right' ? [m.cols, 0] : m.mount === 'ceiling' ? [m.cols / 2, Math.min(m.rows / 2, 8)] : [m.cols / 2, 0]; }
  const VIEW = { wall: [30, 150], left: [0, 90], right: [90, 180] };
  // can the sensor see this point (cell units)? wall 120°, corners 90°, 8 m; ceiling: a circle of 2 m (falls)
  function sees(m, x, y) {
    const [sx, sy] = sensorAt(m), dx = (x - sx) * m.cell, dy = (y - sy) * m.cell, r = Math.hypot(dx, dy);
    if (m.mount === 'ceiling') return r <= 2.0;
    if (r > 8) return false;
    const a = Math.atan2(dy, dx) * 180 / Math.PI, v = VIEW[m.mount] || VIEW.wall;
    return a >= v[0] - 0.01 && a <= v[1] + 0.01;
  }
  const cellKey = (c, r) => `${c},${r}`;   // 1-based, like the stored zones
  const parse = (k) => k.split(',').map(Number);

  /* ---------- drawing helpers ---------- */
  function rr(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function pill(c, x, y, text, col, on, maxX) {
    c.font = FONT(600, 10.5);
    const w = c.measureText(text).width + 12, h = 18; if (maxX && x + w > maxX) x = Math.max(2, maxX - w);
    rr(c, x, y, w, h, 9); c.fillStyle = on ? rgba(col, 0.95) : 'rgba(28,28,30,.82)'; c.fill();
    c.fillStyle = on ? '#fff' : 'rgba(255,255,255,.88)'; c.textBaseline = 'middle'; c.fillText(text, x + 6, y + h / 2 + 0.5);
    return w;
  }
  // tones of one colour for furniture: dark frame, mid, light cushion
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const DARK = [44, 44, 46], WHITE = [255, 255, 255];
  const tone = (col, k) => { const c = C[col]; const t = k < 0 ? mix(c, DARK, -k) : mix(c, WHITE, k); return `rgb(${t[0]},${t[1]},${t[2]})`; };
  const WOOD = { frame: tone('orange', -0.55), mid: tone('orange', -0.3), top: tone('orange', -0.12), line: tone('orange', -0.7) };
  const CERAMIC = { out: '#c7c7cc', in: '#f2f2f7', line: '#8e8e93' };

  /* ---------- furniture, drawn top-down in a w × h box centred on 0,0 (the back / wall side is at the top) ---------- */
  function sticker(c, kind, w, h, sel) {
    if (!STICKERS[kind]) return;
    const x = -w / 2, y = -h / 2, m = Math.min(w, h);
    const box = (bx, by, bw, bh, r, f) => { rr(c, bx, by, bw, bh, r); c.fillStyle = f; c.fill(); };
    const dot = (dx, dy, r, f) => { c.beginPath(); c.arc(dx, dy, r, 0, TAU); c.fillStyle = f; c.fill(); };
    const line = (x0, y0, x1, y1, s, lw = 1) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = s; c.lineWidth = lw; c.stroke(); };
    const shadow = (on) => { c.shadowColor = on ? 'rgba(0,0,0,.45)' : 'transparent'; c.shadowBlur = on ? 6 : 0; c.shadowOffsetY = on ? 1.5 : 0; };
    // fabric = light warm greys (blue stays for people and zones, so a person on the sofa never disappears in it — user 2026-12-09)
    const B = { frame: '#636366', mid: '#8e8e93', seat: '#aeaeb2', pillow: '#d1d1d6' };
    switch (kind) {
      case 'sofa': case 'armchair': {
        const n = kind === 'sofa' ? 3 : 1, arm = w * (kind === 'sofa' ? 0.09 : 0.17);
        shadow(true); box(x, y, w, h, m * 0.18, B.frame); shadow(false);
        box(x + 1.5, y + 1.5, w - 3, h * 0.3, m * 0.14, B.mid);                                   // back
        box(x + 1.5, y + 1.5, arm, h - 3, m * 0.14, B.mid); box(x + w - 1.5 - arm, y + 1.5, arm, h - 3, m * 0.14, B.mid);   // arms
        const sx = x + arm + 3, sw = (w - 2 * arm - 6 - (n - 1) * 2) / n;
        for (let i = 0; i < n; i++) box(sx + i * (sw + 2), y + h * 0.32, sw, h * 0.66 - 3, m * 0.1, B.seat);   // seat cushions
        if (kind === 'sofa') { box(sx + 2, y + h * 0.18, m * 0.32, m * 0.26, m * 0.08, B.pillow); box(x + w - arm - 5 - m * 0.32, y + h * 0.18, m * 0.32, m * 0.26, m * 0.08, B.pillow); }
        break; }
      case 'chair': shadow(true); box(x, y, w, h, m * 0.22, B.mid); shadow(false); box(x + 2, y + h * 0.3, w - 4, h * 0.66, m * 0.18, B.seat); box(x + 1, y + 1, w - 2, h * 0.22, m * 0.12, B.frame); break;
      case 'bed': {
        shadow(true); box(x, y, w, h, m * 0.06, B.frame); shadow(false);
        box(x, y, w, h * 0.07, m * 0.04, WOOD.frame);                                              // headboard
        const pw = (w - 12) / 2; box(x + 4, y + h * 0.1, pw, h * 0.15, m * 0.06, '#e5e5ea'); box(x + 8 + pw, y + h * 0.1, pw, h * 0.15, m * 0.06, '#e5e5ea');   // pillows
        box(x + 2, y + h * 0.3, w - 4, h * 0.68, m * 0.05, B.mid);                                 // duvet
        box(x + 2, y + h * 0.3, w - 4, h * 0.09, m * 0.04, B.seat);                                // its folded edge
        break; }
      case 'desk': {
        shadow(true); box(x, y, w, h, 3, WOOD.top); shadow(false);
        box(-w * 0.2, y + h * 0.12, w * 0.4, h * 0.1, 1.5, '#1c1c1e'); box(-w * 0.04, y + h * 0.2, w * 0.08, h * 0.1, 1, '#3a3a3c');   // monitor on its stand
        box(-w * 0.16, y + h * 0.5, w * 0.32, h * 0.16, 2, '#d1d1d6'); dot(w * 0.24, y + h * 0.58, m * 0.05, '#d1d1d6');            // keyboard, mouse
        break; }
      case 'dining': {
        const R = m * 0.32, cw = m * 0.26, ch = m * 0.2;
        [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b]) => { c.save(); c.translate(a * m * 0.4, b * m * 0.4); c.rotate(Math.atan2(b, a) + Math.PI / 2);
          shadow(true); box(-cw / 2, -ch / 2, cw, ch, ch * 0.3, WOOD.mid); shadow(false); box(-cw / 2, ch / 2 - ch * 0.3, cw, ch * 0.3, ch * 0.15, WOOD.frame); c.restore(); });
        shadow(true); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fillStyle = WOOD.top; c.fill(); shadow(false);
        c.beginPath(); c.arc(0, 0, R * 0.72, 0, TAU); c.strokeStyle = WOOD.mid; c.lineWidth = 1; c.stroke();
        break; }
      case 'cabinet': {
        shadow(true); box(x, y, w, h, 2, WOOD.mid); shadow(false); box(x + 1.5, y + 1.5, w - 3, h - 3, 1.5, WOOD.top);
        for (let i = 1; i < 3; i++) line(x + w * i / 3, y + 2, x + w * i / 3, y + h - 2, WOOD.line, 1);
        [1, 2].forEach((i) => { dot(x + w * i / 3 - 3, y + h * 0.7, 1.4, WOOD.line); dot(x + w * i / 3 + 3, y + h * 0.7, 1.4, WOOD.line); });
        break; }
      case 'tv': {
        shadow(true); box(x, y + h * 0.42, w, h * 0.58, 2, WOOD.mid); shadow(false);                // the TV stand
        const g2 = c.createLinearGradient(0, y + h * 0.4, 0, y + h * 1.4); g2.addColorStop(0, rgba('blue', 0.28)); g2.addColorStop(1, rgba('blue', 0));
        c.fillStyle = g2; c.beginPath(); c.moveTo(x + w * 0.08, y + h * 0.4); c.lineTo(x + w * 0.92, y + h * 0.4); c.lineTo(x + w * 1.05, y + h * 1.5); c.lineTo(x - w * 0.05, y + h * 1.5); c.closePath(); c.fill();   // its light on the floor
        shadow(true); box(x + w * 0.04, y, w * 0.92, h * 0.42, 2.5, '#1c1c1e'); shadow(false);      // the screen (thin, seen from above)
        line(x + w * 0.08, y + h * 0.36, x + w * 0.92, y + h * 0.36, rgba('blue', 0.95), 1.5);
        break; }
      case 'lamp': {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, m * 1.1); g.addColorStop(0, rgba('yellow', 0.35)); g.addColorStop(1, rgba('yellow', 0));
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, m * 1.1, 0, TAU); c.fill();
        shadow(true); dot(0, 0, m * 0.42, tone('yellow', 0.35)); shadow(false);
        c.beginPath(); c.arc(0, 0, m * 0.42, 0, TAU); c.strokeStyle = tone('yellow', -0.3); c.lineWidth = 1.2; c.stroke(); dot(0, 0, m * 0.1, tone('yellow', -0.4));
        break; }
      case 'plant': {
        shadow(true); dot(0, 0, m * 0.27, WOOD.frame); shadow(false); dot(0, 0, m * 0.22, tone('orange', -0.75));   // pot with soil
        for (let i = 0; i < 7; i++) { c.save(); c.rotate(i * TAU / 7 + 0.3); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(m * 0.18, -m * 0.25, 0, -m * 0.5); c.quadraticCurveTo(-m * 0.18, -m * 0.25, 0, 0);
          c.fillStyle = i % 2 ? tone('green', -0.2) : tone('green', 0.1); c.fill(); line(0, -m * 0.05, 0, -m * 0.42, tone('green', -0.55), 0.8); c.restore(); }
        break; }
      case 'bathtub': {
        shadow(true); box(x, y, w, h, m * 0.3, CERAMIC.out); shadow(false);
        box(x + w * 0.12, y + h * 0.07, w * 0.76, h * 0.86, m * 0.28, CERAMIC.in); box(x + w * 0.12, y + h * 0.07, w * 0.76, h * 0.86, m * 0.28, rgba('blue', 0.18));
        dot(0, y + h * 0.82, m * 0.05, CERAMIC.line); box(-w * 0.08, y + 1, w * 0.16, h * 0.04, 1, CERAMIC.line);
        break; }
      case 'toilet': {
        shadow(true); box(x, y, w, h * 0.3, 3, CERAMIC.out); c.beginPath(); c.ellipse(0, y + h * 0.63, w * 0.44, h * 0.36, 0, 0, TAU); c.fillStyle = CERAMIC.out; c.fill(); shadow(false);
        c.beginPath(); c.ellipse(0, y + h * 0.65, w * 0.3, h * 0.26, 0, 0, TAU); c.fillStyle = CERAMIC.in; c.fill();
        break; }
      case 'stove': {
        shadow(true); box(x, y, w, h, 3, '#3a3a3c'); shadow(false);
        [[-1, -1, 0.15], [1, -1, 0.12], [-1, 1, 0.12], [1, 1, 0.15]].forEach(([a, b, r]) => { c.beginPath(); c.arc(a * w * 0.22, b * h * 0.2 - h * 0.04, m * r, 0, TAU); c.strokeStyle = rgba('red', 0.85); c.lineWidth = 1.6; c.stroke(); });
        [-0.3, -0.1, 0.1, 0.3].forEach((k) => dot(k * w, y + h * 0.88, 1.3, '#8e8e93'));
        break; }
      case 'fridge': {
        shadow(true); box(x, y, w, h, 4, CERAMIC.out); shadow(false); box(x + 1.5, y + 1.5, w - 3, h - 3, 3, '#e5e5ea');
        line(x + 2, y + h * 0.25, x + w - 2, y + h * 0.25, CERAMIC.line, 1); box(x + w * 0.2, y + h * 0.82, w * 0.6, 2.4, 1.2, CERAMIC.line);   // door edge, handle
        break; }
      case 'door': {   // the opening is the bottom edge of its box (on the wall); the leaf stands open from the left hinge
        const hx = x, hy = y + h;
        c.beginPath(); c.moveTo(hx, hy); c.arc(hx, hy, w, -Math.PI / 2, 0); c.closePath(); c.fillStyle = 'rgba(235,235,245,.08)'; c.fill();
        c.setLineDash([3, 3]); c.beginPath(); c.arc(hx, hy, w, -Math.PI / 2, 0); c.strokeStyle = 'rgba(235,235,245,.55)'; c.lineWidth = 1; c.stroke(); c.setLineDash([]);
        box(x - 3, hy - 3, 5, 6, 1, '#8e8e93'); box(x + w - 2, hy - 3, 5, 6, 1, '#8e8e93');         // the frame on both sides
        shadow(true); box(hx - 1.5, y, 3.5, h, 1.5, '#d1d1d6'); shadow(false);                      // the door leaf, open
        break; }
      case 'curtain': {
        box(x, -2, w, 4, 1, 'rgba(100,210,255,.55)'); line(x, -2, x + w, -2, '#d1d1d6', 1); line(x, 2, x + w, 2, '#d1d1d6', 1);   // the window
        [[x, 1], [x + w, -1]].forEach(([sx, dir]) => { c.beginPath(); c.moveTo(sx, -h / 2);
          for (let i = 0; i <= 8; i++) c.lineTo(sx + dir * (w * 0.24 * i / 8), -h / 2 + (i % 2 ? h : h * 0.6));
          c.lineTo(sx, h / 2); c.closePath(); c.fillStyle = '#8e8e93'; c.fill(); });
        break; }
      default: box(x, y, w, h, 4, '#8e8e93');
    }
    shadow(false);
    if (sel) { c.setLineDash([4, 3]); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 1.5; rr(c, x - 4, y - 4, w + 8, h + 8, 6); c.stroke(); c.setLineDash([]); }
  }
  // a sticker's box in px for a model (rot = quarter turns, s = size factor)
  function stickerBox(m, s, px) {
    const S = STICKERS[s.kind] || STICKERS.chair; const k = s.s || 1, rot = (s.rot || 0) % 2;
    const w = S[1] / m.cell * px * k, h = S[2] / m.cell * px * k;
    return { cx: s.x * px, cy: s.y * px, w, h, bw: rot ? h : w, bh: rot ? w : h };
  }

  /* ---------- the whole room ---------- */
  // o: { t, r0, r1 (rows shown), sel: { zone, sticker }, draft, people, occ: { zoneIndex: count }, distance, glow, off, noNames, edit, noScale }
  function draw(cv, m, o = {}) {
    const W = cv.clientWidth; if (!W) return null;
    const r0 = o.r0 || 0, r1 = o.r1 || m.rows, px = W / m.cols, H = Math.round((r1 - r0) * px);
    if (cv.style.height !== H + 'px') cv.style.height = H + 'px';
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const t = o.t || 0, Y = (y) => (y - r0) * px, X = (x) => x * px, M = 1 / m.cell * px;   // M = px per metre
    const [sx, sy] = sensorAt(m), SX = X(sx), SY = Y(sy), ceil = m.mount === 'ceiling';
    c.save(); rr(c, 0, 0, W, H, 14); c.clip();
    // 1 · the floor
    // the floor = the cards' own see-through fill (fills/tertiary), so the map sits in the page like the cards under it
    // (user 2026-12-09: a solid grey box didn't belong on the page)
    c.fillStyle = FLOOR(); c.fillRect(0, 0, W, H);
    // 2 · what the sensor sees: one smooth shape (no stair-steps); everything else a little darker
    const view = () => { c.beginPath(); if (ceil) c.arc(SX, SY, 2 * M, 0, TAU); else { const v = VIEW[m.mount] || VIEW.wall; c.moveTo(SX, SY); c.arc(SX, SY, 8 * M, v[0] * Math.PI / 180, v[1] * Math.PI / 180); c.closePath(); } };
    // user 2026-12-09: the grey “not seen” corners only confused — the room stays clean; a zone outside the view gets a note instead.
    // Only a ceiling sensor (falls) shows its 2 m circle: a fall outside it is not noticed.
    if (o.blind) { c.save(); c.beginPath(); c.rect(0, 0, W, H); view(); c.fillStyle = 'rgba(0,0,0,.42)'; c.fill('evenodd'); c.restore(); }
    // 3 · the grid: a line every 0.5 m (user 2026-12-09: the 1 m squares looked too big), every metre a little brighter.
    // Each line is exactly one device pixel on the pixel grid, so it stays sharp (no blurry 2-px lines).
    const hair = 1 / dpr, snap = (v) => (Math.round(v * dpr) + 0.5) / dpr, step = 1 / m.cell;
    for (let i = 1; i < m.cols; i++) { c.fillStyle = i % step === 0 ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.05)'; c.fillRect(snap(X(i)) - hair / 2, 0, hair, H); }
    for (let j = Math.ceil(r0) + 1; j < r1; j++) { c.fillStyle = j % step === 0 ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.05)'; c.fillRect(0, snap(Y(j)) - hair / 2, W, hair); }
    // 4 · the edge of what it sees: dashed blue, with words
    if (o.blind || ceil) {
      c.save(); c.setLineDash([5, 4]); c.strokeStyle = rgba('blue', 0.6); c.lineWidth = 1.25; c.beginPath();
      if (ceil) c.arc(SX, SY, 2 * M, 0, TAU); else { const v = VIEW[m.mount] || VIEW.wall; c.moveTo(SX, SY); c.arc(SX, SY, 8 * M, v[0] * Math.PI / 180, v[1] * Math.PI / 180); c.closePath(); }
      c.stroke(); c.restore();
      if (ceil && o.labels !== false) { c.font = FONT(600, 10); c.textBaseline = 'middle'; c.fillStyle = rgba('blue', 0.9); const tx = 'Falls are seen inside', tw = c.measureText(tx).width; c.fillText(tx, SX - tw / 2, Math.min(H - 10, SY + 2 * M + 10)); }
    }
    // 5 · zones
    const ZK = { door: 'green', noise: 'gray', nofall: 'orange' };
    (m.zones || []).forEach((z, zi) => {
      if (!z.cells.length) return;
      const kind = z.kind || 'zone', col = ZK[kind] || z.color || 'blue', set = new Set(z.cells), on = !!(o.occ && o.occ[zi]), selz = o.sel && o.sel.zone === zi;
      c.fillStyle = kind === 'edge' ? 'rgba(0,0,0,.5)' : rgba(col, kind === 'zone' ? (on ? 0.36 : 0.2) : 0.14);
      z.cells.forEach((k) => { const [a, b] = parse(k); if (b - 1 >= r1 || b <= r0) return; c.fillRect(X(a - 1), Y(b - 1), px, px); });
      c.strokeStyle = selz ? '#fff' : kind === 'edge' ? 'rgba(255,255,255,.16)' : rgba(col, kind === 'zone' ? (on ? 1 : 0.75) : 0.75);
      c.lineWidth = selz ? 2 : 1.4; if (kind !== 'zone' && !selz) c.setLineDash([4, 3]);
      c.beginPath();
      z.cells.forEach((k) => {
        const [a, b] = parse(k), x0 = X(a - 1), y0 = Y(b - 1);
        if (!set.has(cellKey(a, b - 1))) { c.moveTo(x0, y0); c.lineTo(x0 + px, y0); }
        if (!set.has(cellKey(a, b + 1))) { c.moveTo(x0, y0 + px); c.lineTo(x0 + px, y0 + px); }
        if (!set.has(cellKey(a - 1, b))) { c.moveTo(x0, y0); c.lineTo(x0, y0 + px); }
        if (!set.has(cellKey(a + 1, b))) { c.moveTo(x0 + px, y0); c.lineTo(x0 + px, y0 + px); }
      });
      c.stroke(); c.setLineDash([]);
    });
    // 6 · furniture
    (m.stickers || []).forEach((s) => {
      const b = stickerBox(m, s, px);
      c.save(); c.translate(b.cx, b.cy - r0 * px); c.rotate((s.rot || 0) * Math.PI / 2); sticker(c, s.kind, b.w, b.h, false); c.restore();
    });
    // the rectangle while drawing a new zone
    if (o.draft) { const d = o.draft, x0 = X(Math.min(d.c0, d.c1)), y0 = Y(Math.min(d.r0, d.r1)), w = (Math.abs(d.c1 - d.c0) + 1) * px, h = (Math.abs(d.r1 - d.r0) + 1) * px;
      c.fillStyle = rgba('blue', 0.28); c.fillRect(x0, y0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0 + 1, y0 + 1, w - 2, h - 2);
      c.font = FONT(600, 11); c.fillStyle = '#fff'; c.textBaseline = 'top'; c.fillText(`${+(w / M).toFixed(1)} × ${+(h / M).toFixed(1)} m`, x0 + 6, y0 + 6); }
    // 7 · distance-only sensors: a soft band at the distance it reports; presence-only: the view glows
    if (o.distance != null) { const R = o.distance * M; c.strokeStyle = rgba('blue', 0.4); c.lineWidth = Math.max(10, 0.5 * M); const v = VIEW[m.mount] || VIEW.wall;
      c.beginPath(); c.arc(SX, SY, R, v[0] * Math.PI / 180, v[1] * Math.PI / 180); c.stroke(); }
    if (o.glow) { c.save(); view(); c.clip(); const g = c.createRadialGradient(SX, SY, 0, SX, SY, ceil ? 2 * M : 8 * M); g.addColorStop(0, rgba('blue', 0.3 * o.glow)); g.addColorStop(1, rgba('blue', 0.04 * o.glow)); c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore(); }
    // 8 · zone names (after the furniture so they stay readable)
    if (!o.noNames) (m.zones || []).forEach((z, zi) => {
      if (!z.cells.length) return;
      const pts = z.cells.map(parse), a0 = Math.min(...pts.map((p) => p[0])), b0 = Math.min(...pts.map((p) => p[1]));
      if (b0 - 1 >= r1) return;
      const kind = z.kind || 'zone', n = o.occ && o.occ[zi];
      pill(c, X(a0 - 1) + 4, Math.max(4, Y(b0 - 1) + 4), n ? `${z.name} · ${n}` : z.name, ZK[kind] || z.color || 'blue', !!n, W - 4);
    });
    // 9 · people
    (o.people || []).forEach((p) => {
      if (p.a < 0.02) return; const x = X(p.x), y = Y(p.y), br = p.still ? (1 - Math.cos(t * TAU / 4.5)) / 2 : 0;
      const hr = 20 + 6 * br, g = c.createRadialGradient(x, y, 0, x, y, hr); g.addColorStop(0, rgba(p.fall ? 'red' : 'blue', 0.4 * p.a)); g.addColorStop(1, rgba('blue', 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, hr, 0, TAU); c.fill();
      // a person = a blue disc with a white person in it (user 2026-12-09: “a user icon, not a dot”); red when they fell
      const R = 11;
      c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 5; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fillStyle = `rgba(255,255,255,${0.97 * p.a})`; c.fill(); c.shadowColor = 'transparent'; c.shadowBlur = 0;
      c.beginPath(); c.arc(x, y, R - 1.8, 0, TAU); c.fillStyle = rgba(p.fall ? 'red' : 'blue', p.a); c.fill();
      c.save(); c.beginPath(); c.arc(x, y, R - 1.8, 0, TAU); c.clip(); c.fillStyle = `rgba(255,255,255,${p.a})`;
      c.beginPath(); c.arc(x, y - 2.6, 3.1, 0, TAU); c.fill();                       // head
      c.beginPath(); c.ellipse(x, y + 7.2, 6.2, 5, 0, Math.PI, 0); c.closePath(); c.fill();   // shoulders
      c.restore();
    });
    // 10 · the sensor: a white pill on the wall (in a corner turned 45°, on the ceiling round), a slow pulse, its name
    if (!o.noSensor) {
      const ang = m.mount === 'left' ? -Math.PI / 4 : m.mount === 'right' ? Math.PI / 4 : 0, px0 = Math.min(W - 12, Math.max(12, SX)), py0 = ceil ? SY : Math.max(7, SY + 7);
      if (!o.off) for (let i = 0; i < 2; i++) { const e = ((t / 3 + i / 2) % 1), R = 8 + e * 30; c.strokeStyle = rgba('blue', 0.4 * (1 - e)); c.lineWidth = 1.5; c.beginPath(); c.arc(px0, py0, R, 0, TAU); c.stroke(); }
      c.save(); c.translate(px0, py0); c.rotate(ang);
      c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 4; c.fillStyle = o.off ? 'rgba(255,255,255,.4)' : '#fff'; rr(c, ceil ? -9 : -12, ceil ? -9 : -4.5, ceil ? 18 : 24, ceil ? 18 : 9, ceil ? 9 : 4.5); c.fill(); c.shadowColor = 'transparent'; c.shadowBlur = 0;
      c.fillStyle = rgba('blue', o.off ? 0.3 : 1); c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); c.restore();
      if (o.labels !== false) {
        c.font = FONT(600, 10); c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,255,255,.6)';
        const lx = m.mount === 'right' ? px0 - 52 : m.mount === 'left' ? px0 + 14 : px0 + 18, ly = ceil ? py0 - 20 : py0 + (m.mount === 'wall' ? 0 : 10);
        c.fillText('Sensor', ceil ? px0 - c.measureText('Sensor').width / 2 : m.mount === 'right' ? lx + 8 : lx, ly);
      }
    }
    // the chosen piece of furniture: a dashed frame and its controls right on it (user 2026-12-09) —
    // × remove (top right) · ↻ turn (bottom left) · ⤡ drag to resize (bottom right)
    const chosen = o.sel && o.sel.sticker && (m.stickers || []).find((q) => q.id === o.sel.sticker);
    if (chosen) {
      const H2 = handles(m, chosen, px, r0), b = H2.box;
      c.setLineDash([4, 3]); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 1.5; rr(c, b.x, b.y, b.w, b.h, 6); c.stroke(); c.setLineDash([]);
      [['del', '#ff453a'], ['rot', '#fff'], ['size', '#fff']].forEach(([k, bg]) => {
        const [hx, hy] = H2[k];
        c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 6; c.beginPath(); c.arc(hx, hy, HANDLE, 0, TAU); c.fillStyle = bg; c.fill(); c.shadowColor = 'transparent'; c.shadowBlur = 0;
        c.strokeStyle = k === 'del' ? '#fff' : '#1c1c1e'; c.fillStyle = c.strokeStyle; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath();
        if (k === 'del') { c.moveTo(hx - 4, hy - 4); c.lineTo(hx + 4, hy + 4); c.moveTo(hx + 4, hy - 4); c.lineTo(hx - 4, hy + 4); c.stroke(); }
        if (k === 'rot') { c.arc(hx, hy, 5, -Math.PI * 0.9, Math.PI * 0.45); c.stroke(); c.beginPath(); const ax = hx + 5 * Math.cos(-Math.PI * 0.9), ay = hy + 5 * Math.sin(-Math.PI * 0.9); c.moveTo(ax - 3.2, ay - 0.6); c.lineTo(ax + 0.4, ay - 3.4); c.lineTo(ax + 1.6, ay + 1.2); c.closePath(); c.fill(); }
        if (k === 'size') { c.moveTo(hx - 4.5, hy - 4.5); c.lineTo(hx + 4.5, hy + 4.5); c.stroke(); c.beginPath(); c.moveTo(hx - 4.5, hy - 4.5); c.lineTo(hx - 4.5, hy - 0.5); c.moveTo(hx - 4.5, hy - 4.5); c.lineTo(hx - 0.5, hy - 4.5); c.moveTo(hx + 4.5, hy + 4.5); c.lineTo(hx + 4.5, hy + 0.5); c.moveTo(hx + 4.5, hy + 4.5); c.lineTo(hx + 0.5, hy + 4.5); c.stroke(); }
        c.lineCap = 'butt';
      });
    }
    // 11 · the scale: “1 m” — so a square has a size
    if (!o.noScale) {
      const L = M, bx = W - 14 - L, by = H - 14;
      c.font = FONT(600, 10); const tw = c.measureText('1 m').width;
      rr(c, bx - tw - 16, by - 11, L + tw + 24, 20, 10); c.fillStyle = 'rgba(28,28,30,.82)'; c.fill();
      c.fillStyle = 'rgba(255,255,255,.8)'; c.textBaseline = 'middle'; c.fillText('1 m', bx - tw - 8, by - 0.5);
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(bx, by - 4); c.lineTo(bx, by + 3); c.lineTo(bx + L, by + 3); c.lineTo(bx + L, by - 4); c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = hair; rr(c, hair / 2, hair / 2, W - hair, H - hair, 14); c.stroke();   // the room's edge: one device pixel too
    if (o.off) { c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, 0, 0, W, H, 14); c.fill(); }
    return { px, r0, W, H };
  }

  // the controls of a chosen piece of furniture (CSS px): × top right, ↻ bottom left, ⤡ bottom right
  const HANDLE = 11;
  function handles(m, s, px, r0 = 0) {
    const b = stickerBox(m, s, px), cy = b.cy - r0 * px, pad = 5, x0 = b.cx - b.bw / 2 - pad, y0 = cy - b.bh / 2 - pad, x1 = b.cx + b.bw / 2 + pad, y1 = cy + b.bh / 2 + pad;
    return { box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, del: [x1, y0], rot: [x0, y1], size: [x1, y1], c: [b.cx, cy] };
  }
  function handleAt(m, info, s, x, y) {
    const H = handles(m, s, info.px, info.r0);
    return ['del', 'rot', 'size'].find((k) => Math.hypot(x - H[k][0], y - H[k][1]) <= HANDLE + 6) || null;
  }
  /* what is under a point (CSS px inside the canvas) */
  function hit(m, info, x, y) {
    const px = info.px, gx = x / px, gy = y / px + info.r0;
    const st = (m.stickers || []).slice().reverse().find((s) => { const b = stickerBox(m, s, px); return Math.abs(x - b.cx) <= b.bw / 2 + 4 && Math.abs(gy * px - b.cy) <= b.bh / 2 + 4; });
    const cell = [Math.min(m.cols, Math.max(1, Math.floor(gx) + 1)), Math.min(m.rows, Math.max(1, Math.floor(gy) + 1))];
    const zi = (m.zones || []).findIndex((z) => z.cells.includes(cellKey(...cell)));
    return { cell, x: gx, y: gy, sticker: st ? st.id : null, zone: zi >= 0 ? zi : null };
  }

  /* ---------- ready-made rooms (metres from the sensor wall, 6 × 8 m, centred on a wider grid) ----------
     rot turns the back (the top of the drawing) to a wall or away from what you face: a sofa faces the TV, a chair its desk (2026-12-10) */
  const T = {
    living: { name: 'Living room', zones: [['Sofa', 'zone', 'blue', 1.5, 3.0, 4.0, 4.5], ['Armchair', 'zone', 'orange', 4.5, 2.5, 6.0, 4.0], ['Door', 'door', 'green', 0, 6.5, 1.5, 8.0]],
      stickers: [['sofa', 2.75, 4.0, 2], ['tv', 2.75, 0.5, 0], ['armchair', 5.25, 3.25, 1], ['lamp', 5.6, 2.3, 0], ['plant', 0.6, 0.7, 0], ['door', 0.75, 7.55, 0]] },
    bedroom: { name: 'Bedroom', zones: [['Bed', 'zone', 'blue', 1.8, 1.0, 4.2, 3.6], ['Desk', 'zone', 'orange', 4.6, 5.0, 6.0, 6.5], ['Curtain', 'noise', 'gray', 0, 0.5, 1.0, 3.0], ['Door', 'door', 'green', 4.5, 6.5, 6.0, 8.0]],
      stickers: [['bed', 3.0, 2.2, 0], ['desk', 5.5, 5.7, 1], ['chair', 4.9, 5.7, 3], ['curtain', 0.2, 1.7, 1], ['cabinet', 3.0, 7.6, 2], ['door', 5.25, 7.55, 0]] },
    office: { name: 'Office', zones: [['Desk 1', 'zone', 'blue', 0.6, 1.4, 2.6, 3.0], ['Desk 2', 'zone', 'orange', 3.4, 1.4, 5.4, 3.0], ['Meeting', 'zone', 'green', 1.6, 4.4, 4.4, 7.0], ['Fan', 'noise', 'gray', 5.4, 0.5, 6.0, 1.0]],
      stickers: [['desk', 1.6, 1.9, 0], ['chair', 1.6, 2.6, 2], ['desk', 4.4, 1.9, 0], ['chair', 4.4, 2.6, 2], ['dining', 3.0, 5.7, 0], ['plant', 5.5, 7.4, 0]] },
    kitchen: { name: 'Kitchen', zones: [['Cooking', 'zone', 'red', 0, 0, 3.0, 1.5], ['Table', 'zone', 'orange', 1.5, 3.5, 4.5, 6.0], ['Door', 'door', 'green', 4.5, 6.5, 6.0, 8.0]],
      stickers: [['stove', 1.0, 0.45, 0], ['fridge', 2.3, 0.5, 0], ['cabinet', 4.2, 0.4, 0], ['dining', 3.0, 4.75, 0], ['door', 5.25, 7.55, 0]] },
    hall: { name: 'Hall', zones: [['Entrance', 'door', 'green', 1.5, 6.0, 4.5, 8.0], ['Hall', 'zone', 'blue', 1.5, 1.0, 4.5, 6.0]],
      stickers: [['cabinet', 0.4, 3.0, 3], ['door', 3.0, 7.55, 0], ['plant', 5.5, 0.7, 0]] },
    blank: { name: 'Empty room', zones: [], stickers: [] },
  };
  function template(id, m) {
    const tp = T[id]; if (!tp) return null;
    const W = m.cols * m.cell, ox = Math.max(0, (W - 6) / 2);
    const toC = (v) => v / m.cell, cells = (x0, y0, x1, y1) => { const out = []; for (let a = Math.floor(toC(x0)) + 1; a <= Math.ceil(toC(x1)); a++) for (let b = Math.floor(toC(y0)) + 1; b <= Math.ceil(toC(y1)); b++) if (a >= 1 && a <= m.cols && b >= 1 && b <= m.rows) out.push(cellKey(a, b)); return out; };
    return {
      zones: tp.zones.map(([name, kind, color, x0, y0, x1, y1]) => ({ name, kind, color, cells: cells(x0 + ox, y0, x1 + ox, y1) })).filter((z) => z.cells.length),
      stickers: tp.stickers.map(([kind, x, y, rot], i) => ({ id: 's' + i + Date.now().toString(36), kind, x: toC(x + ox), y: toC(y), rot, s: 1 })),
    };
  }
  return { draw, hit, handles, handleAt, sees, sensorAt, template, sticker, stickerBox, TEMPLATES: T, STICKERS, KINDS, ZONE_COLORS, MAX_STICKERS, MAX_ZONES, rgba, cellKey, parse };
})();
