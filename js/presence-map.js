/* ==========================================================================
   RoomMap — the presence sensor's room, drawn the same way on the device page and in Zone management
   (Aqara FP2 study, 2026-12-07). One canvas, CSS px, DPR-sharp.
   · the room: a 0.5 m grid (FP2 16 × 20 = 320 cells; FP1 4 × 7 metre cells) with a hairline wall
   · the sensor: a small pill on the wall (or a corner / the ceiling) with a soft pulse; outside its view is shaded
   · zones: a coloured fill + outline; Interference = hatched, Door / passage = dashed, Beyond the wall = dark
   · furniture: filled silhouettes in a category colour (seating blue, wood orange, light yellow, plants green…)
     so the shape AND the colour say what it is — calm, no clip-art detail
   · people: a blue dot with a white ring and a soft halo; several at once (FP2 tracks up to 5)
   Colours: the app's palette only (tokens.css: blue, green, orange, yellow, red, gray, white).
   ========================================================================== */
const RoomMap = (() => {
  const TAU = Math.PI * 2;
  const C = { blue: [10, 132, 255], green: [48, 209, 88], orange: [255, 124, 10], yellow: [255, 214, 10], red: [255, 69, 58], gray: [142, 142, 147], white: [235, 235, 245] };
  const rgba = (c, a) => `rgba(${C[c][0]},${C[c][1]},${C[c][2]},${a})`;
  const ZONE_COLORS = ['blue', 'green', 'orange', 'yellow', 'red', 'gray'];

  /* what a zone is — the FP2's attributes in everyday words */
  const KINDS = {
    zone: { name: 'A place for people', short: 'Tells when someone is here — use it in scenarios', fp2: 'Detection zone' },
    noise: { name: 'Moves by itself', short: 'A fan, a curtain, a plant in the wind — ignored', fp2: 'Interference source' },
    door: { name: 'Door or passage', short: 'Where people come in and leave — seen faster', fp2: 'Entrances and exits' },
    edge: { name: 'Beyond the wall', short: 'Outside the room — reflections are ignored', fp2: 'Edge' },
  };
  /* furniture: [label, width m, depth m, colour] — 16 kinds, like the FP2's stickers */
  const STICKERS = {
    sofa: ['Sofa', 2.0, 0.9, 'blue'], armchair: ['Armchair', 0.9, 0.9, 'blue'], chair: ['Chair', 0.5, 0.5, 'blue'], bed: ['Bed', 1.6, 2.0, 'blue'],
    desk: ['Desk', 1.4, 0.7, 'orange'], dining: ['Dining table', 1.2, 1.2, 'orange'], cabinet: ['Cabinet', 1.2, 0.5, 'orange'],
    tv: ['TV', 1.6, 0.3, 'yellow'], lamp: ['Floor lamp', 0.5, 0.5, 'yellow'], plant: ['Plant', 0.6, 0.6, 'green'],
    bathtub: ['Bathtub', 0.8, 1.7, 'white'], toilet: ['Toilet', 0.45, 0.7, 'white'], stove: ['Stove', 0.6, 0.6, 'red'], fridge: ['Fridge', 0.7, 0.7, 'white'],
    door: ['Door', 0.9, 0.9, 'gray'], curtain: ['Curtain', 1.8, 0.25, 'gray'],
  };
  const MAX_STICKERS = 20, MAX_ZONES = 30;

  /* ---------- geometry ---------- */
  // a model: { cols, rows, cell (m), mount: 'wall' | 'left' | 'right' | 'ceiling', zones, stickers, people, ... }
  function sensorAt(m) { return m.mount === 'left' ? [0, 0] : m.mount === 'right' ? [m.cols, 0] : m.mount === 'ceiling' ? [m.cols / 2, m.rows * 0.45] : [m.cols / 2, 0]; }
  // which cells the sensor can see: wall 120°, corners 90°, 8 m; ceiling: a circle of 2 m (fall detection)
  function sees(m, x, y) {
    const [sx, sy] = sensorAt(m), dx = (x - sx) * m.cell, dy = (y - sy) * m.cell, r = Math.hypot(dx, dy);
    if (m.mount === 'ceiling') return r <= 2.0;
    if (r > 8) return false;
    const a = Math.atan2(dy, dx) * 180 / Math.PI;   // 0° = right, 90° = straight out of the wall
    if (m.mount === 'left') return a >= 0 && a <= 90;
    if (m.mount === 'right') return a >= 90 && a <= 180;
    return a >= 30 && a <= 150;
  }
  const cellKey = (c, r) => `${c},${r}`;   // 1-based, like the stored zones
  const parse = (k) => k.split(',').map(Number);

  /* ---------- drawing helpers ---------- */
  function rr(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function pill(c, x, y, text, col, on) {
    c.font = '600 10.5px -apple-system, "SF Pro Text", Inter, system-ui, sans-serif';
    const w = c.measureText(text).width + 12, h = 18;
    rr(c, x, y, w, h, 9); c.fillStyle = on ? rgba(col, 0.95) : 'rgba(20,20,22,.78)'; c.fill();
    c.fillStyle = on ? '#fff' : 'rgba(255,255,255,.86)'; c.textBaseline = 'middle'; c.fillText(text, x + 6, y + h / 2 + 0.5);
    return w;
  }

  /* furniture silhouettes in a local box (w × h px, centred at 0,0) */
  function sticker(c, kind, w, h, sel) {
    const S = STICKERS[kind]; if (!S) return; const col = S[3];
    const body = rgba(col, 0.28), part = rgba(col, 0.52), line = rgba(col, 0.75);
    const x = -w / 2, y = -h / 2, m = Math.min(w, h);
    c.lineWidth = 1.2; c.strokeStyle = line;
    const box = (bx, by, bw, bh, r, f) => { rr(c, bx, by, bw, bh, r); c.fillStyle = f; c.fill(); };
    const dot = (dx, dy, r, f) => { c.beginPath(); c.arc(dx, dy, r, 0, TAU); c.fillStyle = f; c.fill(); };
    switch (kind) {
      case 'sofa': case 'armchair': {
        box(x, y, w, h, m * 0.18, body); box(x, y, w, h * 0.3, m * 0.14, part);
        box(x, y, w * (kind === 'sofa' ? 0.11 : 0.18), h, m * 0.12, part); box(x + w * (kind === 'sofa' ? 0.89 : 0.82), y, w * (kind === 'sofa' ? 0.11 : 0.18), h, m * 0.12, part);
        if (kind === 'sofa') { c.beginPath(); c.moveTo(0, y + h * 0.34); c.lineTo(0, y + h * 0.94); c.stroke(); }
        break; }
      case 'chair': box(x, y, w, h, m * 0.25, body); box(x, y, w, h * 0.3, m * 0.2, part); break;
      case 'bed': {
        box(x, y, w, h, m * 0.08, body);
        box(x + w * 0.08, y + h * 0.05, w * 0.38, h * 0.16, m * 0.06, part); box(x + w * 0.54, y + h * 0.05, w * 0.38, h * 0.16, m * 0.06, part);
        box(x + w * 0.03, y + h * 0.36, w * 0.94, h * 0.6, m * 0.06, part);
        c.beginPath(); c.moveTo(x + w * 0.03, y + h * 0.46); c.lineTo(x + w * 0.97, y + h * 0.46); c.stroke(); break; }
      case 'desk': box(x, y, w, h, m * 0.1, body); box(x + w * 0.3, y + h * 0.1, w * 0.4, h * 0.16, 2, part); break;
      case 'dining': {
        const R = m * 0.33; [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b]) => dot(a * m * 0.4, b * m * 0.4, m * 0.11, part));
        c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fillStyle = body; c.fill(); c.stroke(); break; }
      case 'cabinet': box(x, y, w, h, 3, body); [1, 2].forEach((i) => { c.beginPath(); c.moveTo(x + w * i / 3, y + 3); c.lineTo(x + w * i / 3, y + h - 3); c.stroke(); }); break;
      case 'tv': box(x, y, w, h, h / 2, part); break;
      case 'lamp': {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, m * 0.9); g.addColorStop(0, rgba(col, 0.28)); g.addColorStop(1, rgba(col, 0));
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, m * 0.9, 0, TAU); c.fill(); dot(0, 0, m * 0.32, part); break; }
      case 'plant': {
        for (let i = 0; i < 6; i++) { c.save(); c.rotate(i * TAU / 6); c.beginPath(); c.ellipse(0, -m * 0.26, m * 0.14, m * 0.26, 0, 0, TAU); c.fillStyle = body; c.fill(); c.restore(); }
        dot(0, 0, m * 0.16, part); break; }
      case 'bathtub': box(x, y, w, h, m * 0.4, body); box(x + w * 0.14, y + h * 0.08, w * 0.72, h * 0.84, m * 0.32, part); break;
      case 'toilet': box(x, y, w, h * 0.3, 3, part); c.beginPath(); c.ellipse(0, y + h * 0.64, w * 0.42, h * 0.34, 0, 0, TAU); c.fillStyle = body; c.fill(); c.stroke(); break;
      case 'stove': box(x, y, w, h, 4, body); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { c.beginPath(); c.arc(a * w * 0.22, b * h * 0.22, m * 0.13, 0, TAU); c.stroke(); }); break;
      case 'fridge': box(x, y, w, h, 4, body); c.beginPath(); c.moveTo(x + 3, y + h * 0.42); c.lineTo(x + w - 3, y + h * 0.42); c.stroke(); box(x + w * 0.78, y + h * 0.12, 2.4, h * 0.2, 1.2, line); break;
      case 'door': {
        c.beginPath(); c.moveTo(x, y); c.arc(x, y, w, 0, Math.PI / 2); c.closePath(); c.fillStyle = rgba(col, 0.12); c.fill();
        c.setLineDash([3, 3]); c.beginPath(); c.arc(x, y, w, 0, Math.PI / 2); c.stroke(); c.setLineDash([]);
        c.lineWidth = 3; c.strokeStyle = part; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + h); c.stroke(); c.lineWidth = 1.2; break; }
      case 'curtain': {
        c.lineWidth = 2.4; c.strokeStyle = part; c.beginPath();
        for (let i = 0; i <= 24; i++) { const px = x + (w * i) / 24, py = Math.sin(i * Math.PI / 2) * h * 0.3; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
        c.stroke(); c.lineWidth = 1.2; break; }
      default: box(x, y, w, h, 4, body);
    }
    if (sel) { c.setLineDash([4, 3]); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.5; rr(c, x - 4, y - 4, w + 8, h + 8, 6); c.stroke(); c.setLineDash([]); }
  }
  // a sticker's box in px for a model (rot = quarter turns, s = size factor)
  function stickerBox(m, s, px) {
    const S = STICKERS[s.kind]; const k = s.s || 1, rot = (s.rot || 0) % 2;
    const w = S[1] / m.cell * px * k, h = S[2] / m.cell * px * k;
    return { cx: s.x * px, cy: s.y * px, w, h, bw: rot ? h : w, bh: rot ? w : h };
  }

  /* ---------- the whole room ---------- */
  // view: rows [r0, r1) are drawn (Adaptive view crops empty rows at the far end); opts: { t, sel, draft, people, ring, glow, distance }
  function draw(cv, m, o = {}) {
    const W = cv.clientWidth; if (!W) return null;
    const r0 = o.r0 || 0, r1 = o.r1 || m.rows, px = W / m.cols, H = Math.round((r1 - r0) * px);
    if (cv.style.height !== H + 'px') cv.style.height = H + 'px';
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const t = o.t || 0, Y = (y) => (y - r0) * px, X = (x) => x * px;
    c.save(); rr(c, 0.5, 0.5, W - 1, H - 1, 14); c.clip();
    // ground + 0.5 m grid (every metre a little brighter)
    c.fillStyle = 'rgba(118,118,128,.10)'; c.fillRect(0, 0, W, H);
    for (let i = 1; i < m.cols; i++) { c.fillStyle = (i * m.cell) % 1 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.035)'; c.fillRect(Math.round(X(i)), 0, 1, H); }
    for (let j = Math.ceil(r0) + 1; j < r1; j++) { c.fillStyle = (j * m.cell) % 1 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.035)'; c.fillRect(0, Math.round(Y(j)), W, 1); }
    // what the sensor can't see is shaded (cell by cell, so it follows the grid)
    for (let cx = 0; cx < m.cols; cx++) for (let cy = Math.floor(r0); cy < r1; cy++) if (!sees(m, cx + 0.5, cy + 0.5)) { c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(X(cx), Y(cy), px, px); }
    // zones
    (m.zones || []).forEach((z, zi) => {
      if (!z.cells.length) return;
      const kind = z.kind || 'zone', col = z.color || 'blue', set = new Set(z.cells), on = !!(o.occ && o.occ[zi]), selz = o.sel && o.sel.zone === zi;
      z.cells.forEach((k) => {
        const [a, b] = parse(k); if (b - 1 >= r1 || b <= r0) return;
        const x0 = X(a - 1), y0 = Y(b - 1);
        c.fillStyle = kind === 'edge' ? 'rgba(0,0,0,.42)' : kind === 'noise' ? 'rgba(142,142,147,.14)' : rgba(kind === 'door' ? 'green' : col, on ? 0.34 : kind === 'door' ? 0.12 : 0.18);
        c.fillRect(x0, y0, px, px);
        if (kind === 'noise' || kind === 'edge') {   // hatching
          c.save(); c.beginPath(); c.rect(x0, y0, px, px); c.clip(); c.strokeStyle = kind === 'edge' ? 'rgba(255,255,255,.08)' : 'rgba(142,142,147,.45)'; c.lineWidth = 1;
          for (let s = -px; s < px * 2; s += 6) { c.beginPath(); c.moveTo(x0 + s, y0); c.lineTo(x0 + s - px, y0 + px); c.stroke(); } c.restore();
        }
      });
      // the outline: only the sides that face outside the zone
      c.strokeStyle = selz ? '#fff' : kind === 'door' ? rgba('green', 0.8) : kind === 'noise' ? 'rgba(142,142,147,.7)' : kind === 'edge' ? 'rgba(255,255,255,.12)' : rgba(col, on ? 1 : 0.7);
      c.lineWidth = selz ? 2 : 1.4; if (kind === 'door') c.setLineDash([4, 3]);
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
    // furniture
    (m.stickers || []).forEach((s) => {
      const b = stickerBox(m, s, px); if (b.cy + b.bh / 2 < Y(r0) + r0 * px - 1 && r0) { /* above the view */ }
      c.save(); c.translate(b.cx, Y(s.y)); c.rotate((s.rot || 0) * Math.PI / 2); sticker(c, s.kind, b.w, b.h, o.sel && o.sel.sticker === s.id); c.restore();
    });
    // the draft rectangle while painting a new zone
    if (o.draft) { const d = o.draft, x0 = X(Math.min(d.c0, d.c1)), y0 = Y(Math.min(d.r0, d.r1)), w = (Math.abs(d.c1 - d.c0) + 1) * px, h = (Math.abs(d.r1 - d.r0) + 1) * px;
      c.fillStyle = rgba('blue', 0.28); c.fillRect(x0, y0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0 + 1, y0 + 1, w - 2, h - 2); }
    // zone names (after furniture so they stay readable)
    (m.zones || []).forEach((z, zi) => {
      if (!z.cells.length || o.noNames) return; const kind = z.kind || 'zone';
      const pts = z.cells.map(parse), a0 = Math.min(...pts.map((p) => p[0])), b0 = Math.min(...pts.map((p) => p[1]));
      if (b0 - 1 >= r1) return;
      const n = o.occ && o.occ[zi], label = kind === 'edge' ? '' : n ? `${z.name} · ${n}` : z.name;
      if (label) pill(c, X(a0 - 1) + 4, Math.max(2, Y(b0 - 1) + 4), label, kind === 'door' ? 'green' : z.color || 'blue', !!n);
    });
    // distance-only sensors: a soft band at the reported distance
    const [sx, sy] = sensorAt(m), SX = X(sx), SY = Y(sy);
    if (o.distance != null) { const R = o.distance / m.cell * px; c.strokeStyle = rgba('blue', 0.35); c.lineWidth = Math.max(8, 0.5 / m.cell * px);
      c.beginPath(); c.arc(SX, SY, R, m.mount === 'left' ? 0 : m.mount === 'right' ? Math.PI / 2 : Math.PI / 6, m.mount === 'left' ? Math.PI / 2 : m.mount === 'right' ? Math.PI : Math.PI * 5 / 6); c.stroke(); }
    // presence-only: the whole view glows softly
    if (o.glow) { const g = c.createRadialGradient(SX, SY, 0, SX, SY, H * 0.9); g.addColorStop(0, rgba('blue', 0.22 * o.glow)); g.addColorStop(1, rgba('blue', 0)); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    // people
    (o.people || []).forEach((p) => {
      if (p.a < 0.02) return; const x = X(p.x), y = Y(p.y), br = p.still ? (1 - Math.cos(t * TAU / 4.5)) / 2 : 0;
      const hr = 20 + 6 * br, g = c.createRadialGradient(x, y, 0, x, y, hr); g.addColorStop(0, rgba('blue', 0.32 * p.a)); g.addColorStop(1, rgba('blue', 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, hr, 0, TAU); c.fill();
      c.beginPath(); c.arc(x, y, 8, 0, TAU); c.fillStyle = `rgba(255,255,255,${0.95 * p.a})`; c.fill();
      c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fillStyle = rgba(p.fall ? 'red' : 'blue', p.a); c.fill();
    });
    // the sensor: a pill on the wall with a slow pulse
    if (!o.noSensor) {
      if (!o.off) for (let i = 0; i < 2; i++) { const e = ((t / 3 + i / 2) % 1), R = 8 + e * 34; c.strokeStyle = rgba('blue', 0.35 * (1 - e)); c.lineWidth = 1.5; c.beginPath(); c.arc(SX, SY, R, 0, TAU); c.stroke(); }
      // the device sits on the wall line (inside the room, so it is never cut by the canvas edge); in a corner it turns 45°
      const ceil = m.mount === 'ceiling', ang = m.mount === 'left' ? Math.PI / 4 : m.mount === 'right' ? -Math.PI / 4 : 0;
      c.save(); c.translate(Math.min(W - 12, Math.max(12, SX)), ceil ? SY : Math.max(6, SY + 6)); c.rotate(ang);
      c.fillStyle = o.off ? 'rgba(255,255,255,.4)' : '#fff'; rr(c, ceil ? -9 : -11, ceil ? -9 : -4, ceil ? 18 : 22, ceil ? 18 : 8, ceil ? 9 : 4); c.fill();
      c.fillStyle = rgba('blue', o.off ? 0.3 : 1); c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); c.restore();
    }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; rr(c, 0.5, 0.5, W - 1, H - 1, 14); c.stroke();
    if (o.off) { c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, 0, 0, W, H, 14); c.fill(); }
    return { px, r0, W, H };
  }

  /* what is under a point (CSS px inside the canvas) */
  function hit(m, info, x, y) {
    const px = info.px, gx = x / px, gy = y / px + info.r0;
    const st = (m.stickers || []).slice().reverse().find((s) => { const b = stickerBox(m, s, px); return Math.abs(x - b.cx) <= b.bw / 2 + 4 && Math.abs(gy * px - b.cy) <= b.bh / 2 + 4; });
    const cell = [Math.min(m.cols, Math.max(1, Math.floor(gx) + 1)), Math.min(m.rows, Math.max(1, Math.floor(gy) + 1))];
    const zi = (m.zones || []).findIndex((z) => z.cells.includes(cellKey(...cell)));
    return { cell, x: gx, y: gy, sticker: st ? st.id : null, zone: zi >= 0 ? zi : null };
  }

  /* ---------- templates (metres from the sensor wall; converted to cells for the model) ---------- */
  const T = {
    living: { name: 'Living room', zones: [['Sofa', 'zone', 'blue', 1.5, 3.0, 4.0, 4.5], ['Armchair', 'zone', 'orange', 4.5, 2.5, 6.0, 4.0], ['Door', 'door', 'green', 0, 6.5, 1.5, 8.0]],
      stickers: [['sofa', 2.75, 4.0, 0], ['tv', 2.75, 0.4, 0], ['armchair', 5.25, 3.25, 3], ['lamp', 5.6, 2.3, 0], ['plant', 0.6, 0.6, 0], ['door', 0.2, 7.3, 3]] },
    bedroom: { name: 'Bedroom', zones: [['Bed', 'zone', 'blue', 1.8, 1.0, 4.2, 3.6], ['Desk', 'zone', 'orange', 4.6, 5.0, 6.0, 6.5], ['Curtain', 'noise', 'gray', 0, 0, 1.0, 3.0]],
      stickers: [['bed', 3.0, 2.2, 0], ['desk', 5.3, 5.6, 1], ['chair', 4.6, 5.6, 1], ['curtain', 0.2, 1.5, 1], ['cabinet', 3.0, 7.4, 0], ['door', 0.2, 7.3, 3]] },
    office: { name: 'Office', zones: [['Desk 1', 'zone', 'blue', 0.6, 1.4, 2.6, 3.0], ['Desk 2', 'zone', 'orange', 3.4, 1.4, 5.4, 3.0], ['Meeting', 'zone', 'green', 1.6, 4.6, 4.4, 7.0], ['Fan', 'noise', 'gray', 5.4, 0, 6.0, 0.8]],
      stickers: [['desk', 1.6, 1.9, 0], ['chair', 1.6, 2.6, 0], ['desk', 4.4, 1.9, 0], ['chair', 4.4, 2.6, 0], ['dining', 3.0, 5.8, 0], ['plant', 5.6, 7.4, 0]] },
    kitchen: { name: 'Kitchen', zones: [['Cooking', 'zone', 'red', 0, 0, 3.0, 1.4], ['Table', 'zone', 'orange', 1.6, 3.4, 4.6, 6.0]],
      stickers: [['stove', 1.0, 0.4, 0], ['fridge', 2.4, 0.45, 0], ['cabinet', 4.2, 0.35, 0], ['dining', 3.1, 4.7, 0], ['door', 5.8, 7.3, 2]] },
    hall: { name: 'Hall', zones: [['Entrance', 'door', 'green', 1.5, 6.0, 4.5, 8.0], ['Hall', 'zone', 'blue', 1.5, 1.0, 4.5, 6.0]],
      stickers: [['cabinet', 0.3, 3.0, 1], ['door', 3.0, 7.6, 3], ['plant', 5.5, 0.6, 0]] },
    blank: { name: 'Blank', zones: [], stickers: [] },
  };
  function template(id, m) {
    const tp = T[id]; if (!tp) return null;
    // the ready-made rooms are 6 × 8 m; on a wider grid they sit in the middle, and the rest becomes “beyond the wall”
    const W = m.cols * m.cell, D = m.rows * m.cell, ox = Math.max(0, (W - 6) / 2);
    const toC = (v) => v / m.cell, cells = (x0, y0, x1, y1) => { const out = []; for (let a = Math.floor(toC(x0)) + 1; a <= Math.ceil(toC(x1)); a++) for (let b = Math.floor(toC(y0)) + 1; b <= Math.ceil(toC(y1)); b++) if (a >= 1 && a <= m.cols && b >= 1 && b <= m.rows) out.push(cellKey(a, b)); return out; };
    const zones = tp.zones.map(([name, kind, color, x0, y0, x1, y1]) => ({ name, kind, color, cells: cells(x0 + ox, y0, x1 + ox, y1) }));
    if (id !== 'blank' && (ox > 0 || D > 8)) {
      const edge = new Set([...(ox > 0 ? cells(0, 0, ox, D).concat(cells(W - ox, 0, W, D)) : []), ...(D > 8 ? cells(0, 8, W, D) : [])]);
      zones.push({ name: 'Beyond the wall', kind: 'edge', color: 'gray', cells: [...edge] });
    }
    return {
      zones: zones.filter((z) => z.cells.length),
      stickers: tp.stickers.map(([kind, x, y, rot], i) => ({ id: 's' + i + Date.now().toString(36), kind, x: toC(x + ox), y: toC(y), rot, s: 1 })),
    };
  }
  return { draw, hit, sees, sensorAt, template, sticker, stickerBox, TEMPLATES: T, STICKERS, KINDS, ZONE_COLORS, MAX_STICKERS, MAX_ZONES, rgba, cellKey, parse };
})();
