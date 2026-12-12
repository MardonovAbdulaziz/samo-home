/* ==========================================================================
   RoomMap — the presence sensor's room, drawn the same way on the device page and in Zones
   (Aqara FP2 study 2026-12-07; clearer map + real furniture 2026-12-09 after the user: “furniture doesn't look
   like furniture, the map and coordinates are hard to read”). One canvas, CSS px, DPR-sharp.
   The look is the design lab's “Crosshair” + “Raised” furniture (design/presence-map-styles.html, the user's pick 2026-12-10):
   · no floor: the room is a hairline wall on the page's own background
   · the grid = the same tiny + every 0.5 m, a hairline whose arms fade out at the tips, very faint
   · a zone = its squares in a soft tint of its colour, NO edge — only a short L on each corner of its outline
     (on the + marks); the tint and the corners get brighter when someone is there; its name in plain text
   · furniture = fill only, never a line: what is higher is lighter (sofa back, wardrobe) — details are gaps and holes
   · a person = the blue user icon; the sensor = a white pill on the wall
   · a radar wave (a gradient band, 0 % behind) runs ONCE from the sensor: when the page opens and when someone comes in
   · editing one zone: it gets a white edge, the other zones step back
   ========================================================================== */
const RoomMap = (() => {
  const TAU = Math.PI * 2;
  // the DS colours + 4 more ONLY for zones (user 2026-12-09: “only for zones, add 4 more”) — Apple's dark-mode system purple, pink, teal, indigo
  const C = { blue: [10, 132, 255], green: [48, 209, 88], orange: [255, 124, 10], yellow: [255, 214, 10], red: [255, 69, 58], gray: [142, 142, 147], white: [235, 235, 245],
    purple: [191, 90, 242], pink: [255, 55, 95], teal: [64, 203, 224], indigo: [94, 92, 230] };
  const rgba = (c, a) => `rgba(${C[c][0]},${C[c][1]},${C[c][2]},${a})`;
  const ZONE_COLORS = ['blue', 'green', 'orange', 'yellow', 'red', 'purple', 'pink', 'teal', 'indigo', 'gray'];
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
  // where the sensor is: on the wall at m.sx (the room's edges were walked from it — 2026-12-11), else the middle / its corner
  function sensorAt(m) { if (m.mount === 'ceiling') return [m.cols / 2, Math.min(m.rows / 2, 8)]; if (m.sx != null) return [m.sx, 0]; return m.mount === 'left' ? [0, 0] : m.mount === 'right' ? [m.cols, 0] : [m.cols / 2, 0]; }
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
  function rr(c, x, y, w, h, r) { c.beginPath(); rrSub(c, x, y, w, h, r); }
  function rrSub(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  // Light theme (inner pages only — the device page and Home stay dark): every white line, word and tone becomes a dark
  // navy ink; the objects that are white in real life (the sensor, a person's disc, the handles) stay white
  const LIGHT = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
  const INK = (a) => (LIGHT() ? `rgba(0,16,36,${a})` : `rgba(255,255,255,${a})`);
  function pill(c, x, y, text, col, on, maxX) {
    c.font = FONT(600, 10.5);
    const w = c.measureText(text).width + 12, h = 18; if (maxX && x + w > maxX) x = Math.max(2, maxX - w);
    rr(c, x, y, w, h, 9); c.fillStyle = on ? rgba(col, 0.95) : LIGHT() ? 'rgba(255,255,255,.9)' : 'rgba(28,28,30,.82)'; c.fill();
    c.fillStyle = on ? '#fff' : INK(0.88); c.textBaseline = 'middle'; c.fillText(text, x + 6, y + h / 2 + 0.5);
    return w;
  }
  /* ---------- furniture, drawn top-down in a w × h box centred on 0,0 (the back / wall side is at the top) ----------
     The Raised look (user's pick 2026-12-10): white at a low fill-opacity, fill only — never a line. Seen from above,
     what is higher is lighter: HI tall things (sofa back and arms, wardrobe, fridge, TV screen, headboard),
     MID tops (table, desk, duvet), LO what is low (seats, the floor a door sweeps, inside a bath), TOP small things lying
     on top (pillows, monitor, burners). boost > 1 for the small pictures in lists, on a lighter background. */
  function sticker(c, kind, w, h, sel, boost = 1, solid = 0) {
    if (!STICKERS[kind]) return;
    const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2, m = Math.min(w, h), g = 1.5;
    const lt = LIGHT(), A = solid ? (a) => { let v = Math.round(255 * Math.min(1, a / solid)); if (lt) v = Math.round(255 - v * 0.86); return `rgb(${v},${v},${v})`; } : (a) => INK(Math.min(1, a * boost * (lt ? 1.3 : 1)).toFixed(3)), HI = A(0.13), MID = A(0.08), LO = A(0.045), TOP = A(0.17);
    const box = (bx, by, bw, bh, r, f) => { if (bw <= 0 || bh <= 0) return; rr(c, bx, by, bw, bh, r); c.fillStyle = f; c.fill(); };
    const dot = (dx, dy, r, f) => { c.beginPath(); c.arc(dx, dy, r, 0, TAU); c.fillStyle = f; c.fill(); };
    const oval = (cx, cy, rx, ry) => { c.moveTo(cx + rx, cy); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); };
    switch (kind) {
      case 'sofa': case 'armchair': {   // back + arms as one ⊔ (bright), the seat cushions low and dark
        const n = kind === 'sofa' ? 3 : 1, aw = w * (kind === 'sofa' ? 0.1 : 0.19), bh = h * 0.3, r = Math.min(8, h * 0.2);
        c.beginPath(); c.moveTo(x0 + r, y0); c.lineTo(x1 - r, y0); c.quadraticCurveTo(x1, y0, x1, y0 + r); c.lineTo(x1, y1 - r); c.quadraticCurveTo(x1, y1, x1 - r, y1);
        c.lineTo(x1 - aw, y1); c.lineTo(x1 - aw, y0 + bh); c.lineTo(x0 + aw, y0 + bh); c.lineTo(x0 + aw, y1); c.lineTo(x0 + r, y1); c.quadraticCurveTo(x0, y1, x0, y1 - r); c.lineTo(x0, y0 + r); c.quadraticCurveTo(x0, y0, x0 + r, y0);
        c.closePath(); c.fillStyle = HI; c.fill();
        const cx0 = x0 + aw + g, cw = (w - 2 * aw - 2 * g - (n - 1) * g) / n;
        for (let i = 0; i < n; i++) box(cx0 + i * (cw + g), y0 + bh + g, cw, h - bh - 2 * g, 4, LO);
        break; }
      case 'chair': box(x0, y0, w, h * 0.24, m * 0.12, HI); box(x0 + w * 0.06, y0 + h * 0.24 + g, w * 0.88, h * 0.76 - g, m * 0.2, LO); break;
      case 'bed': { const pw = (w - 12) / 2;
        box(x0, y0, w, h * 0.06, 2, HI);                                                              // headboard
        box(x0, y0 + h * 0.06 + g, w, h * 0.94 - g, m * 0.05, LO);                                    // mattress
        box(x0 + 4, y0 + h * 0.1, pw, h * 0.14, m * 0.06, TOP); box(x0 + 8 + pw, y0 + h * 0.1, pw, h * 0.14, m * 0.06, TOP);   // pillows
        box(x0 + 2, y0 + h * 0.3, w - 4, h * 0.7 - 2, m * 0.05, MID);                                 // duvet
        box(x0 + 2, y0 + h * 0.3, w - 4, h * 0.08, m * 0.04, A(0.05));                               // its folded edge
        break; }
      case 'desk': box(x0, y0, w, h, 3, MID); box(-w * 0.22, y0 + h * 0.1, w * 0.44, h * 0.09, 1.5, TOP); box(-w * 0.17, y0 + h * 0.5, w * 0.34, h * 0.15, 2, LO); dot(w * 0.26, y0 + h * 0.57, m * 0.05, LO); break;
      case 'dining': { const cw = m * 0.26, ch = m * 0.2;
        [0, 1, 2, 3].forEach((q) => { const a = q * Math.PI / 2; c.save(); c.translate(Math.cos(a) * m * 0.45, Math.sin(a) * m * 0.45); c.rotate(a + Math.PI / 2);
          box(-cw / 2, -ch / 2, cw, ch * 0.3, ch * 0.15, HI); box(-cw / 2, -ch / 2 + ch * 0.3 + 1, cw, ch * 0.7 - 1, ch * 0.3, LO); c.restore(); });
        dot(0, 0, m * 0.32, MID); break; }
      case 'cabinet': { const dw = (w - 2 * g) / 3;
        for (let i = 0; i < 3; i++) box(x0 + i * (dw + g), y0, dw, h, 2, HI);
        [1, 2].forEach((i) => { const gx = x0 + i * (dw + g) - g / 2; dot(gx - 3.5, y0 + h * 0.8, 1.3, TOP); dot(gx + 3.5, y0 + h * 0.8, 1.3, TOP); });
        break; }
      case 'tv': box(x0 + w * 0.05, y0, w * 0.9, h * 0.24, 2, HI); box(x0, y0 + h * 0.24 + g, w, h * 0.76 - g, 3, LO); break;   // the thin screen, the low stand
      case 'lamp': { const G = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.9); G.addColorStop(0, A(0.22)); G.addColorStop(1, INK(0));
        c.fillStyle = G; c.beginPath(); c.arc(0, 0, w * 0.9, 0, TAU); c.fill(); dot(0, 0, w * 0.2, TOP); break; }
      case 'plant': {
        for (let i = 0; i < 7; i++) { c.save(); c.rotate((i * 360 / 7 + 10) * Math.PI / 180); c.beginPath(); c.ellipse(0, -m * 0.31, m * 0.1, m * 0.18, 0, 0, TAU); c.fillStyle = A(0.11); c.fill(); c.restore(); }
        dot(0, 0, m * 0.11, LO); break; }
      case 'bathtub': { const ix = x0 + w * 0.12, iy = y0 + h * 0.06, iw = w * 0.76, ih = h * 0.88;
        c.beginPath(); rrSub(c, x0, y0, w, h, m * 0.3); rrSub(c, ix, iy, iw, ih, m * 0.26); c.fillStyle = HI; c.fill('evenodd');   // the rim
        box(ix, iy, iw, ih, m * 0.26, LO); box(-w * 0.08, y0 + 1.5, w * 0.16, h * 0.025, 1, TOP); dot(0, y0 + h * 0.86, m * 0.045, TOP); break; }
      case 'toilet':
        box(x0, y0, w, h * 0.27, 3, HI);
        c.beginPath(); oval(0, y0 + h * 0.65, w * 0.44, h * 0.33); oval(0, y0 + h * 0.67, w * 0.27, h * 0.22); c.fillStyle = MID; c.fill('evenodd');
        c.beginPath(); oval(0, y0 + h * 0.67, w * 0.27, h * 0.22); c.fillStyle = LO; c.fill(); break;
      case 'stove':
        box(x0, y0, w, h, 3, MID);
        [[-1, -1, 0.15], [1, -1, 0.12], [-1, 1, 0.12], [1, 1, 0.15]].forEach(([a, b, r]) => { const cx = a * w * 0.22, cy = b * h * 0.2 - h * 0.06;
          c.beginPath(); oval(cx, cy, m * r, m * r); oval(cx, cy, m * r * 0.55, m * r * 0.55); c.fillStyle = TOP; c.fill('evenodd'); });
        [-0.3, -0.1, 0.1, 0.3].forEach((k) => dot(k * w, y0 + h * 0.88, 1.4, TOP)); break;
      case 'fridge': box(x0, y0, w, h * 0.78, 4, HI); box(x0, y0 + h * 0.78 + g, w, h * 0.22 - g, 3, MID); box(x0 + w * 0.2, y0 + h * 0.88, w * 0.6, 2.4, 1.2, TOP); break;
      case 'door': {   // the opening is the bottom edge of its box (on the wall), hinged on the left; the floor it sweeps is a soft quarter disc
        c.beginPath(); c.moveTo(x0, y1); c.lineTo(x0, y1 - w); c.arc(x0, y1, w, -Math.PI / 2, 0); c.closePath(); c.fillStyle = LO; c.fill();
        box(x0 - 3, y1 - 3, 5, 6, 1, MID); box(x1 - 2, y1 - 3, 5, 6, 1, MID); box(x0 - 1.5, y1 - w, 3.5, w, 1.5, HI); break; }
      case 'curtain': { const pw = w * 0.24, k = 4, kw = (pw - (k - 1) * 1.2) / k;   // the window, the curtains pleated at both ends
        box(x0, -2, w, 4, 1, MID);
        for (let i = 0; i < k; i++) { box(x0 + i * (kw + 1.2), y0, kw, h, kw / 2, HI); box(x1 - pw + i * (kw + 1.2), y0, kw, h, kw / 2, HI); }
        break; }
      default: box(x0, y0, w, h, 4, MID);
    }
    if (sel) { c.setLineDash([4, 3]); c.strokeStyle = INK(0.95); c.lineWidth = 1.5; rr(c, x0 - 4, y0 - 4, w + 8, h + 8, 6); c.stroke(); c.setLineDash([]); }
  }
  // the furniture, solid, on a canvas of its own (the map lays it on at one opacity — overlapping pieces cover each other)
  function buildFurniture(cv, m, px, r0, dpr, ox, FA) {
    if (!layerCv) layerCv = document.createElement('canvas');
    if (layerCv.width !== cv.width || layerCv.height !== cv.height) { layerCv.width = cv.width; layerCv.height = cv.height; }
    const L = layerCv.getContext('2d'); L.setTransform(1, 0, 0, 1, 0, 0); L.clearRect(0, 0, layerCv.width, layerCv.height); L.setTransform(dpr, 0, 0, dpr, ox * dpr, 0);
    m.stickers.forEach((s) => { const b = stickerBox(m, s, px); L.save(); L.translate(b.cx, b.cy - r0 * px); L.rotate((s.rot || 0) * Math.PI / 2); sticker(L, s.kind, b.w, b.h, false, 1, FA); L.restore(); });
    return layerCv;
  }
  // the grid: the same tiny + every 0.5 m — a hairline whose arms fade to nothing at the tips. Drawn once into a
  // canvas of its own and reused every frame.
  const gridCache = {}; let layerCv = null;
  function crossGrid(W, H, dpr, xs, ys, slot = 'i') {
    const key = [W, H, dpr, xs.join(','), ys.join(','), LIGHT()].join('|');
    if (gridCache[slot] && gridCache[slot].key === key) return gridCache[slot].cv;
    const cv = document.createElement('canvas'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const c = cv.getContext('2d'), a = 9, t = 0.6, ink = INK(LIGHT() ? 0.14 : 0.07), none = INK(0);
    const gh = c.createLinearGradient(-a, 0, a, 0), gv = c.createLinearGradient(0, -a, 0, a);
    [gh, gv].forEach((G) => { G.addColorStop(0, none); G.addColorStop(0.5, ink); G.addColorStop(1, none); });
    xs.forEach((x) => ys.forEach((y) => { c.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr); c.fillStyle = gh; c.fillRect(-a, -t / 2, 2 * a, t); c.fillStyle = gv; c.fillRect(-t / 2, -a, t, 2 * a); }));
    gridCache[slot] = { key, cv };
    return cv;
  }
  // a sticker's box in px for a model (rot = quarter turns, s = size factor)
  function stickerBox(m, s, px) {
    const S = STICKERS[s.kind] || STICKERS.chair; const k = s.s || 1, rot = (s.rot || 0) % 2;
    const w = S[1] / m.cell * px * k, h = S[2] / m.cell * px * k;
    return { cx: s.x * px, cy: s.y * px, w, h, bw: rot ? h : w, bh: rot ? w : h };
  }

  /* ---------- the whole room ---------- */
  // o: { t, r0, r1 (rows shown), sel: { zone, sticker }, focus (zone index), draft, people, occ: { zoneIndex: count }, distance, glow, off, noNames, edit, noScale, wave (0–1) }
  function draw(cv, m, o = {}) {
    const CW = cv.clientWidth; if (!CW) return null;
    // o.maxH: a deep room is scaled down to fit this height and centred (user 2026-12-11: a 10 m room filled the
    // whole device page and nothing under it showed)
    const r0 = o.r0 || 0, r1 = o.r1 || m.rows;
    let px = CW / m.cols; if (o.maxH && (r1 - r0) * px > o.maxH) px = o.maxH / (r1 - r0);
    const W = Math.round(m.cols * px), ox = Math.round((CW - W) / 2), H = Math.round((r1 - r0) * px);
    if (cv.style.height !== H + 'px') cv.style.height = H + 'px';
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(CW * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(CW * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, CW, H);
    if (ox > 0) {   // the card around a scaled room: the same + grid, a faint tint (outside the room), a hairline edge
      const sn = (v) => (Math.round(v * dpr) + 0.5) / dpr, oxs = [], oys = [];
      for (let x = ox % px; x < CW; x += px) if (x > 0.5) oxs.push(sn(x));
      for (let j = Math.ceil(r0) + 1; j < r1; j++) oys.push(sn((j - r0) * px));
      c.save(); rr(c, 0, 0, CW, H, 16); c.clip(); c.fillStyle = 'rgba(118,118,128,.05)'; c.fillRect(0, 0, CW, H);
      c.drawImage(crossGrid(CW, H, dpr, oxs, oys, 'o'), 0, 0, CW, H); c.restore();
      c.save(); rr(c, ox, 0, W, H, 0); c.clip(); c.clearRect(ox, 0, W, H); c.restore();   // the room itself is clear again
    }
    c.setTransform(dpr, 0, 0, dpr, ox * dpr, 0);
    const t = o.t || 0, Y = (y) => (y - r0) * px, X = (x) => x * px, M = 1 / m.cell * px;   // M = px per metre
    const [sx, sy] = sensorAt(m), SX = X(sx), SY = Y(sy), ceil = m.mount === 'ceiling';
    const RR = ox > 0 ? 0 : 16;   // the room's corner radius: none when it sits inside the wider card
    c.save(); rr(c, 0, 0, W, H, RR); c.clip();
    // 1 · no floor (Crosshair): the page's own background shows through; one position for everything on the grid, so a
    //     zone's corner lands exactly on the + under it (user 2026-12-10: “zones are drawn on the grid”)
    const snap = (v) => (Math.round(v * dpr) + 0.5) / dpr, GX = (i) => snap(X(i)), GY = (j) => snap(Y(j)), hair = 1 / dpr;
    // the radar wave: a gradient band from the sensor, 0 % behind, app blue at the front — barely there
    if (o.wave != null && o.wave >= 0 && o.wave < 1) {
      const k = o.wave, e = k * (1.35 - 0.35 * k), fade = Math.min(1, k / 0.08) * Math.min(1, (1 - k) / 0.3);
      const R = Math.max(Math.hypot(SX, SY), Math.hypot(W - SX, SY), Math.hypot(SX, H - SY), Math.hypot(W - SX, H - SY)), r = Math.max(0.1, e * R);
      const G = c.createRadialGradient(SX, SY, 0, SX, SY, r); G.addColorStop(0, rgba('blue', 0)); G.addColorStop(Math.max(0, 1 - 80 / r), rgba('blue', 0)); G.addColorStop(1, rgba('blue', 0.035 * fade));
      c.fillStyle = G; c.beginPath(); c.arc(SX, SY, r, 0, TAU); c.fill();
    }
    // 2 · what the sensor sees: one smooth shape (no stair-steps); everything else a little darker
    const view = () => { c.beginPath(); if (ceil) c.arc(SX, SY, 2 * M, 0, TAU); else { const v = VIEW[m.mount] || VIEW.wall; c.moveTo(SX, SY); c.arc(SX, SY, 8 * M, v[0] * Math.PI / 180, v[1] * Math.PI / 180); c.closePath(); } };
    // user 2026-12-09: the grey “not seen” corners only confused — the room stays clean; a zone outside the view gets a note instead.
    // Only a ceiling sensor (falls) shows its 2 m circle: a fall outside it is not noticed.
    if (o.blind) { c.save(); c.beginPath(); c.rect(0, 0, W, H); view(); c.fillStyle = 'rgba(0,0,0,.42)'; c.fill('evenodd'); c.restore(); }
    // 3 · the grid: a tiny + on every 0.5 m crossing
    const xs = [], ys = []; for (let i = 1; i < m.cols; i++) xs.push(GX(i)); for (let j = Math.ceil(r0) + 1; j < r1; j++) ys.push(GY(j));
    c.drawImage(crossGrid(W, H, dpr, xs, ys), 0, 0, W, H);
    const FA = 0.18;   // furniture: the brightest tone's opacity on the map (drawn solid on a layer, see 6)
    const furnLayer = (m.stickers || []).length ? buildFurniture(cv, m, px, r0, dpr, ox, FA) : null;
    c.save(); c.globalCompositeOperation = 'destination-out';
    c.fillStyle = 'rgba(0,0,0,.6)';
    (m.zones || []).forEach((z) => { if ((z.kind || 'zone') === 'edge') return; z.cells.forEach((k) => { const [a, b] = parse(k); if (b - 1 >= r1 || b <= r0) return; const x0 = GX(a - 1), y0 = GY(b - 1); c.fillRect(x0, y0, GX(a) - x0, GY(b) - y0); }); });
    if (furnLayer) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.8; c.drawImage(furnLayer, 0, 0); }
    c.restore();
    // 4 · the edge of what it sees: dashed blue, with words
    if (o.blind || ceil) {
      c.save(); c.setLineDash([5, 4]); c.strokeStyle = rgba('blue', 0.6); c.lineWidth = 1.25; c.beginPath();
      if (ceil) c.arc(SX, SY, 2 * M, 0, TAU); else { const v = VIEW[m.mount] || VIEW.wall; c.moveTo(SX, SY); c.arc(SX, SY, 8 * M, v[0] * Math.PI / 180, v[1] * Math.PI / 180); c.closePath(); }
      c.stroke(); c.restore();
      if (ceil && o.labels !== false) { c.font = FONT(600, 10); c.textBaseline = 'middle'; c.fillStyle = rgba('blue', 0.9); const tx = 'Falls are seen inside', tw = c.measureText(tx).width; c.fillText(tx, SX - tw / 2, Math.min(H - 10, SY + 2 * M + 10)); }
    }
    // 5 · zones: a soft tint of their squares and an L on each corner of the outline — no edge.
    //     Editing one zone (o.focus): it gets a white edge, the others step back.
    const ZK = { door: 'green', noise: 'gray', nofall: 'orange' }, CL = 7;
    (m.zones || []).forEach((z, zi) => {
      if (!z.cells.length) return;
      const kind = z.kind || 'zone', col = ZK[kind] || z.color || 'blue', set = new Set(z.cells), on = !!(o.occ && o.occ[zi]), selz = o.sel && o.sel.zone === zi;
      c.globalAlpha = o.focus != null && o.focus !== zi ? 0.4 : 1;
      c.fillStyle = kind === 'edge' ? 'rgba(118,118,128,.09)' : rgba(col, kind === 'zone' ? (on ? 0.16 : selz ? 0.2 : o.edit ? 0.1 : 0.05) : selz ? 0.14 : 0.06);
      z.cells.forEach((k) => { const [a, b] = parse(k); if (b - 1 >= r1 || b <= r0) return; const x0 = GX(a - 1), y0 = GY(b - 1); c.fillRect(x0, y0, GX(a) - x0, GY(b) - y0); });
      if (selz) {   // the zone being changed: its whole outline in white
        // On the room's own edge the line moves 1 px in (else half of it is cut off), and in a rounded corner of the
        // room it follows the corner instead of being cut square (user 2026-12-11)
        const RC = RR, hw = 1, segs = [];
        z.cells.forEach((k) => { const [a, b] = parse(k), x0 = GX(a - 1), y0 = GY(b - 1), x1 = GX(a), y1 = GY(b);
          if (!set.has(cellKey(a, b - 1))) segs.push([x0, y0, x1, y0]);
          if (!set.has(cellKey(a, b + 1))) segs.push([x0, y1, x1, y1]);
          if (!set.has(cellKey(a - 1, b))) segs.push([x0, y0, x0, y1]);
          if (!set.has(cellKey(a + 1, b))) segs.push([x1, y0, x1, y1]); });
        const ex = [GX(0), GX(m.cols)], ey = [GY(r0), GY(r1)], near = (v, t) => Math.abs(v - t) < 0.75;
        const inX = (x) => (near(x, ex[0]) ? x + hw : near(x, ex[1]) ? x - hw : x), inY = (y) => (near(y, ey[0]) ? y + hw : near(y, ey[1]) ? y - hw : y);
        const corners = [[ex[0], ey[0], 1, 1], [ex[1], ey[0], -1, 1], [ex[0], ey[1], 1, -1], [ex[1], ey[1], -1, -1]];
        const arcs = [];
        corners.forEach(([cx, cy, sx2, sy2]) => {   // both edges of the room's corner belong to the zone → round it
          const hz = segs.find((q) => q[1] === q[3] && near(q[1], cy) && (near(q[0], cx) || near(q[2], cx)));
          const vt = segs.find((q) => q[0] === q[2] && near(q[0], cx) && (near(q[1], cy) || near(q[3], cy)));
          if (!RC || !hz || !vt) return;   // a square room has no corner to round
          const cut = (q, isH) => { if (isH) { if (near(q[0], cx)) q[0] += sx2 * RC; else q[2] += sx2 * RC; } else { if (near(q[1], cy)) q[1] += sy2 * RC; else q[3] += sy2 * RC; } };
          cut(hz, true); cut(vt, false); arcs.push([cx + sx2 * RC, cy + sy2 * RC, sx2, sy2]);
        });
        c.strokeStyle = INK(1); c.lineWidth = 2; c.lineCap = 'round'; c.beginPath();
        segs.forEach(([x1, y1, x2, y2]) => { if (Math.abs(x2 - x1) + Math.abs(y2 - y1) < 0.5) return; c.moveTo(inX(x1), inY(y1)); c.lineTo(inX(x2), inY(y2)); });
        arcs.forEach(([ax, ay, sx2, sy2]) => { const a0 = Math.atan2(-sy2, 0), a1 = Math.atan2(0, -sx2), r = RC - hw;
          c.moveTo(ax + Math.cos(a0) * r, ay + Math.sin(a0) * r); c.arc(ax, ay, r, a0, a1, sx2 * sy2 > 0 ? true : false); });
        c.stroke(); c.lineCap = 'butt';
      } else if (kind !== 'edge') {   // where the outline turns, a short L along both edges
        const V = new Map(), add = (x, y, dx, dy) => { const key = x + ',' + y; if (!V.has(key)) V.set(key, []); V.get(key).push([dx, dy]); };
        z.cells.forEach((k) => { const [a, b] = parse(k), x = a - 1, y = b - 1;
          if (!set.has(cellKey(a, b - 1))) { add(x, y, 1, 0); add(x + 1, y, -1, 0); }
          if (!set.has(cellKey(a, b + 1))) { add(x, y + 1, 1, 0); add(x + 1, y + 1, -1, 0); }
          if (!set.has(cellKey(a - 1, b))) { add(x, y, 0, 1); add(x, y + 1, 0, -1); }
          if (!set.has(cellKey(a + 1, b))) { add(x + 1, y, 0, 1); add(x + 1, y + 1, 0, -1); } });
        c.strokeStyle = rgba(col, on ? 0.5 : 0.25); c.lineWidth = 1.5; c.lineCap = 'square'; c.beginPath();
        V.forEach((dirs, key) => {
          if (!dirs.some(([dx, dy]) => dirs.some(([ex, ey]) => dx * ex + dy * ey === 0))) return;   // a straight run, not a corner
          const [x, y] = key.split(',').map(Number), vx = GX(x), vy = GY(y);
          dirs.forEach(([dx, dy]) => { c.moveTo(vx, vy); c.lineTo(vx + dx * CL, vy + dy * CL); });
        });
        c.stroke(); c.lineCap = 'butt';
      }
      c.globalAlpha = 1;
    });
    // 6 · furniture
    //     drawn solid on a layer of their own, then laid on the map at one opacity: where two pieces overlap the top one
    //     covers the other (user 2026-12-11: overlapping see-through pieces made a third colour)
    if (furnLayer) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = FA * (o.focus != null ? 0.6 : 1); c.drawImage(furnLayer, 0, 0); c.restore(); }
    // the rectangle while drawing a new zone
    if (o.draft) { const d = o.draft, x0 = X(Math.min(d.c0, d.c1)), y0 = Y(Math.min(d.r0, d.r1)), w = (Math.abs(d.c1 - d.c0) + 1) * px, h = (Math.abs(d.r1 - d.r0) + 1) * px;
      c.fillStyle = rgba('blue', 0.28); c.fillRect(x0, y0, w, h); c.strokeStyle = INK(1); c.lineWidth = 2; c.strokeRect(x0 + 1, y0 + 1, w - 2, h - 2);
      c.font = FONT(600, 11); c.fillStyle = INK(1); c.textBaseline = 'top'; c.fillText(`${+(w / M).toFixed(1)} × ${+(h / M).toFixed(1)} m`, x0 + 6, y0 + 6); }
    // 7 · distance-only sensors: a soft band at the distance it reports; presence-only: the view glows
    // 7 · distance-only sensors (FP1E…): the person, and how far they are from the sensor. The sensor knows only the
    //     distance, so a faint dashed arc says “somewhere on this line”; the person sits on it straight ahead, a dotted
    //     ruler runs from the sensor to them with “4 m” beside it (user 2026-12-11: a hard band, a blurred glow and a
    //     flat band were all rejected — say it the way a child reads it: a person, this far away)
    if (o.distance != null) {
      const R = o.distance * M, v = VIEW[m.mount] || VIEW.wall, a0 = v[0] * Math.PI / 180, a1 = v[1] * Math.PI / 180;
      const mid = ceil ? Math.PI / 2 : (a0 + a1) / 2, px1 = SX + Math.cos(mid) * R, py1 = SY + Math.sin(mid) * R, sy0 = ceil ? SY : Math.max(7, SY + 7);
      c.save(); view(); c.clip();
      c.lineCap = 'round'; c.lineWidth = 1.5;
      const span = ceil ? Math.PI : (a1 - a0) / 2, step = 7 / Math.max(R, 1);   // one dot every 7 px
      for (let da = 0; da <= span; da += step) [mid + da, mid - da].forEach((ang, q) => { if (q && !da) return;
        const al = 0.45 * Math.pow(1 - da / span, 1.6); if (al < 0.02) return;
        c.strokeStyle = rgba('blue', al); c.beginPath(); c.arc(SX, SY, R, ang - step * 0.18, ang + step * 0.18); c.stroke(); });
      c.restore();
      // the ruler: sensor → person, with a short tick at each end
      const ux = Math.cos(mid), uy = Math.sin(mid), nx = -uy, ny = ux, sx0 = SX + ux * (sy0 - SY + 10), syy = sy0 + 10 * uy, ex = px1 - ux * 18, ey = py1 - uy * 18;
      // the line breaks around “4 m”, which sits on it in the middle
      const txt = `${+o.distance.toFixed(1)} m`; c.font = FONT(600, 13); const L = Math.hypot(ex - sx0, ey - syy), gap = 14;
      const mx = (sx0 + ex) / 2, my = (syy + ey) / 2;
      // user 2026-12-11: white, and each piece (above and below “4 m”) faint at both ends, a little brighter in its middle
      const seg = (x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, INK(0.09)); g.addColorStop(0.5, INK(0.12)); g.addColorStop(1, INK(0.09));   // ends close to the middle — no sharp jump (user 2026-12-11)
        c.strokeStyle = g; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
      c.setLineDash([]); c.lineWidth = 1;
      if (L > 2 * gap + 16) { seg(sx0, syy, mx - ux * gap, my - uy * gap); seg(mx + ux * gap, my + uy * gap, ex, ey); } else seg(sx0, syy, ex, ey);
      c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = INK(0.9);
      if (L > 2 * gap + 16) c.fillText(txt, mx, my + 0.5); else c.fillText(txt, mx + nx * 22, my + ny * 22);
      c.textAlign = 'left';
      // the person: the same blue disc as on the room map, with one slow ring going out from it
      const k = o.t ? (o.t % 2.4) / 2.4 : 1;
      if (k < 1) { const e = 1 - Math.pow(1 - k, 2); c.strokeStyle = rgba('blue', 0.6 * (1 - e)); c.lineWidth = Math.max(0.4, 2.2 * (1 - e)); c.beginPath(); c.arc(px1, py1, 14 + 18 * e, 0, TAU); c.stroke(); }
      o.people = [{ x: px1, y: py1, a: 1, raw: true }].concat(o.people || []);
    }
    if (o.glow) { c.save(); view(); c.clip(); const g = c.createRadialGradient(SX, SY, 0, SX, SY, ceil ? 2 * M : 8 * M); g.addColorStop(0, rgba('blue', 0.3 * o.glow)); g.addColorStop(1, rgba('blue', 0.04 * o.glow)); c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore(); }
    // 8 · zone names, in plain text 8 px in from the zone's top-left corner (after the furniture so they stay readable)
    if (!o.noNames) (m.zones || []).forEach((z, zi) => {
      if (!z.cells.length || !z.name) return;
      const pts = z.cells.map(parse), b0 = Math.min(...pts.map((p) => p[1])), a0 = Math.min(...pts.filter((p) => p[1] === b0).map((p) => p[0]));
      if (b0 - 1 >= r1) return;
      const kind = z.kind || 'zone', n = o.occ && o.occ[zi], dim = o.focus != null && o.focus !== zi ? 0.4 : 1;
      c.font = FONT(600, 12); c.textBaseline = 'alphabetic';
      c.fillStyle = INK(((n || (o.sel && o.sel.zone === zi) ? 1 : kind === 'zone' ? 0.64 : 0.5) * dim).toFixed(2));
      // a name never sits under the sensor (a zone in the sensor's corner): it moves below it
      const lx = GX(a0 - 1) + 8; let ly = Math.max(16, GY(b0 - 1) + 18);
      const spx = Math.min(W - 12, Math.max(12, SX)), spy = ceil ? SY : Math.max(7, SY + 7);
      if (!o.noSensor && Math.abs(ly - 5 - spy) < 16 && lx < spx + 20 && lx + c.measureText(z.name).width > spx - 20) ly = spy + 26;
      c.fillText(n > 1 ? `${z.name} · ${n}` : z.name, lx, ly, Math.max(20, W - GX(a0 - 1) - 12));
    });
    // 9 · people
    (o.people || []).forEach((p) => {
      if (p.a < 0.02) return; const x = p.raw ? p.x : X(p.x), y = p.raw ? p.y : Y(p.y);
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
      c.save(); c.translate(px0, py0); c.rotate(ang);
      c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 4; c.fillStyle = o.off ? 'rgba(255,255,255,.4)' : '#fff'; rr(c, ceil ? -9 : -12, ceil ? -9 : -4.5, ceil ? 18 : 24, ceil ? 18 : 9, ceil ? 9 : 4.5); c.fill(); c.shadowColor = 'transparent'; c.shadowBlur = 0;
      c.fillStyle = rgba('blue', o.off ? 0.3 : 1); c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); c.restore();
      if (o.edit && o.labels !== false) {
        c.font = FONT(600, 10); c.textBaseline = 'middle'; c.fillStyle = INK(0.6);
        const lx = m.mount === 'right' ? px0 - 52 : m.mount === 'left' ? px0 + 14 : px0 + 18, ly = ceil ? py0 - 20 : py0 + (m.mount === 'wall' ? 0 : 10);
        c.fillText('Sensor', ceil ? px0 - c.measureText('Sensor').width / 2 : m.mount === 'right' ? lx + 8 : lx, ly);
      }
    }
    // the chosen piece of furniture: a dashed frame and its controls right on it (user 2026-12-09) —
    // × remove (top right) · ↻ turn (bottom left) · ⤡ drag to resize (bottom right)
    const chosen = o.sel && o.sel.sticker && (m.stickers || []).find((q) => q.id === o.sel.sticker);
    if (chosen) {
      const H2 = handles(m, chosen, px, r0), b = H2.box;
      c.setLineDash([4, 3]); c.strokeStyle = INK(0.95); c.lineWidth = 1.5; rr(c, b.x, b.y, b.w, b.h, 6); c.stroke(); c.setLineDash([]);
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
    // the marked room (Set up the room): a handle on the right, left and back edge — drag to move it
    if (o.edges && m.sx != null) {
      const E = o.edges, ex = (v) => X(m.sx + v / m.cell), ey = (v) => Y(v / m.cell);
      const handle = (x, y, vert) => { c.save(); c.translate(x, y); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 6; rr(c, vert ? -5 : -16, vert ? -16 : -5, vert ? 10 : 32, vert ? 32 : 10, 5); c.fillStyle = '#fff'; c.fill(); c.shadowColor = 'transparent'; c.restore(); };
      c.strokeStyle = INK(1); c.lineWidth = 2; c.beginPath();
      const L0 = E.l != null ? ex(E.l) : 0, R1 = E.r != null ? ex(E.r) : W, B1 = E.b != null ? ey(E.b) : H;
      if (E.r != null) { c.moveTo(R1, 0); c.lineTo(R1, B1); } if (E.l != null) { c.moveTo(L0, 0); c.lineTo(L0, B1); } if (E.b != null) { c.moveTo(L0, B1); c.lineTo(R1, B1); }
      c.stroke();
      if (E.r != null) handle(R1, B1 / 2, true); if (E.l != null) handle(L0, B1 / 2, true); if (E.b != null) handle((L0 + R1) / 2, B1, false);
    }
    c.restore();
    c.strokeStyle = INK(LIGHT() ? 0.1 : 0.06); c.lineWidth = hair;   // the room's edge: a hairline wall (in the wider card only its left and right walls)
    if (RR) { rr(c, hair / 2, hair / 2, W - hair, H - hair, RR); c.stroke(); } else { c.beginPath(); c.moveTo(hair / 2, 0); c.lineTo(hair / 2, H); c.moveTo(W - hair / 2, 0); c.lineTo(W - hair / 2, H); c.stroke(); }
    if (o.off) { c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, 0, 0, W, H, RR); c.fill(); }
    // the card's own edge, drawn last — the room is cleared over the card earlier, which used to wipe its top and
    // bottom line (user 2026-12-11)
    if (ox > 0) { c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.strokeStyle = INK(LIGHT() ? 0.1 : 0.06); c.lineWidth = 1 / dpr; rr(c, 0.5 / dpr, 0.5 / dpr, CW - 1 / dpr, H - 1 / dpr, 16); c.stroke(); c.restore(); }
    return { px, r0, W, H, ox };
  }

  // the controls of a chosen piece of furniture (CSS px): × top right, ↻ bottom left, ⤡ bottom right
  const HANDLE = 11;
  function handles(m, s, px, r0 = 0) {
    const b = stickerBox(m, s, px), cy = b.cy - r0 * px, pad = 5, x0 = b.cx - b.bw / 2 - pad, y0 = cy - b.bh / 2 - pad, x1 = b.cx + b.bw / 2 + pad, y1 = cy + b.bh / 2 + pad;
    return { box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, del: [x1, y0], rot: [x0, y1], size: [x1, y1], c: [b.cx, cy] };
  }
  function handleAt(m, info, s, x, y) {
    x -= info.ox || 0;
    const H = handles(m, s, info.px, info.r0);
    return ['del', 'rot', 'size'].find((k) => Math.hypot(x - H[k][0], y - H[k][1]) <= HANDLE + 6) || null;
  }
  /* what is under a point (CSS px inside the canvas) */
  function hit(m, info, x, y) {
    x -= info.ox || 0;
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
