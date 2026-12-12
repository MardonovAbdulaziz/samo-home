/* ==========================================================================
   PresenceArt — the pictures of the presence sensor's set-up (FP2), drawn as SVG in the app's dark style.
   Read from the real Aqara Home screens (user's recording, 2026-12-11) and redrawn for ordinary people
   (user: “a child must be able to do it”):
   · side views — a wall, the sensor, its 40° beam, people sitting and standing, a child, a cat, a robot vacuum
   · plans seen from above — the room, the sensor, how far it sees (wall 120° · 8 × 10 m, corner 90° · 7 × 7 m)
   · the sensor itself — level / upside down / turned; flat on the ceiling / tilted
   · the animated “walk to the right wall, the left wall, the back wall” guide
   Colours: the DS only — blue #0A84FF (what the sensor sees), green #30D158 (right), red #FF453A (wrong),
   greys for walls, floors, people and furniture. People are flat silhouettes in one solid grey (no see-through
   overlaps), the far leg / arm a step darker.
   ========================================================================== */
const PresenceArt = (() => {
  let uid = 0;
  const id = (p) => `pa${p}${++uid}`;
  const BLUE = '#0A84FF', GREEN = '#30D158', RED = '#FF453A';
  const W = (a) => `rgba(255,255,255,${a})`;
  const B = (a) => `rgba(10,132,255,${a})`;
  const R = (a) => `rgba(255,69,58,${a})`;
  // solid greys (Apple's dark system greys): a person, their far limbs, someone the sensor does NOT see, furniture
  const P = '#AEAEB2', P2 = '#8E8E93', D = '#636366', D2 = '#545458', CH = '#48484A', CH2 = '#3A3A3C';
  const n1 = (v) => (+v).toFixed(1);

  /* ---------- people and things, side view (feet / floor at y = 0; 1 m ≈ 56 px) ----------
     People are Google's Material Symbols pictograms (Apache License 2.0, fonts.google.com/icons) — clean figures anyone
     reads at a glance (user 2026-12-11: our own hand-drawn silhouettes looked wrong: “a hunchback”, “a broken leg”;
     then the blocky man / seat pictograms didn't fit — the figures with arms and legs, like “falling”, do).
     Each is one shape in one colour, drawn in the icon's 960-unit box (feet at y = −80) and scaled into the scene. */
  // all from ONE family — figures with arms and legs, like the falling sign the user liked (2026-12-11)
  const MS = {"walk": "M419-378 345-63q-2 11-10.33 17t-19.19 6Q301-40 291.5-51T285-76l109-550-101 43v103q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.82-8.91-9-8.92-9-22.09v-122q0-9.33 4.88-16.72 4.87-7.39 13.12-11.28l174.29-73.22Q438-710 453.5-711.5T484-710q17 3 29.5 10.87Q526-691.25 534-679l42 66q16 24 35.5 43t42.5 33q17 10 34.5 16t36.5 9q12.11 2.25 20.05 10.87 7.95 8.63 7.95 21.38 0 12.75-8.78 21.25T723-452q-59-7-105.5-35.5T533-568l-38 152 82 74q5 4.55 7.5 10.24T587-320v250q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Q527-57.25 527-70v-210l-108-98Zm121.08-376q-30.08 0-51.58-21.42t-21.5-51.5q0-30.08 21.42-51.58t51.5-21.5q30.08 0 51.58 21.42t21.5 51.5q0 30.08-21.42 51.58t-51.5 21.5Z", "seat": "M275-680q-32 0-55.5-23.5T196-759q0-33 23.5-57t55.5-24q33 0 57 24t24 57q0 32-24 55.5T275-680ZM762-20 644-225H330q-26 0-46.5-15T258-280l-48-250q-9-46 22.5-80.5T312-645q22 0 41.5 9t32.5 26l102 134 108-78-33-16q-5-3-7-9t0-11l47-99q3-6 8.5-8t11.5 1l53 26q5 3 7 9t0 11l-41 89 21 32-187 139-42-32 19 96h165q20 0 35 12t25 29L815-50l-53 30Z", "wave": "M368-110v-508q-88-18-144.5-77T159-832q-1-11 8-17.5t21-6.5q11 0 20.69 6.37 9.69 6.38 11.31 17.63 10 69 68 114.5T426-672h100q38 0 56 6.5t46 30.5l161 151q10 9 10 21.5t-9 21.5q-9 9-21 9t-21-8L584-594v484q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Q524-97.25 524-110v-225h-96v225q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Q368-97.25 368-110Zm108.08-624q-30.08 0-51.58-21.42t-21.5-51.5q0-30.08 21.42-51.58t51.5-21.5q30.08 0 51.58 21.42t21.5 51.5q0 30.08-21.42 51.58t-51.5 21.5Z", "falling": "m503-242-128-97q-8-7-14.5-15t-8.5-19l-50-219-105 90 25 118q2 13-4.5 23.5T198-348q-13 2-23.5-4.5T162-372l-24-117q-3-16 2-30.5t17-25.5l148-132q21-19 49-15t55 15q34 14 70 20.5t72 1.5q26-4 48-15t43-26q11-8 23.5-7t20.5 11q8 10 6.5 22T680-650q-22 16-44.5 28.5T587-601q-35 10-72 8t-72-11l33 150 129-25q12-2 23.5.5T650-469l151 107q11 8 12.5 20t-6.5 23q-8 10-19.5 12t-21.5-5L622-413l-170 34 91 67q14 11 20 26.5t3 32.5L537-92q-2 13-12.5 19.5T501-68q-13-2-19.5-12.5T477-104l26-138ZM320-760q-29 0-49.5-20.5T250-830q0-29 20.5-49.5T320-900q29 0 49.5 20.5T390-830q0 29-20.5 49.5T320-760Z"};
  // every figure from the ROUNDED set, its corners softened the same way (user 2026-12-12: one rounded, one sharp-edged)
  const glyph = (d, k, by, f, flip, extra = '') => `<g transform="scale(${flip ? -k : k} ${k}) translate(-480 ${-by})"><path fill="${f}" stroke="${f}" stroke-width="10" stroke-linejoin="round" d="${d}"/>${extra}</g>`;
  // the seated reader's chair, redrawn with legs (the icon's chair had none — user 2026-12-12), round ends like the figure;
  // and the shin gets a round end like every other limb
  const CHAIR = (f) => `<path d="M112 -628 L190 -168 L505 -168 M222 -168 L222 -50 M478 -168 L478 -50" stroke="${f}" stroke-width="62" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="788.5" cy="-35" r="31" fill="${f}"/>`;
  const FIG = {
    // an adult on their feet, 1.75 m, walking towards the sensor on the left wall
    stand: (f = P) => glyph(MS.walk, 0.116, -40, f, true),
    // an adult sitting in a chair, reading, facing the sensor
    sit: (f = P) => glyph(MS.seat, 0.092, -20, f, true, CHAIR(f)),
    // a child, ~1 m, waving
    child: (f = P) => glyph(MS.wave, 0.072, -80, f, true),
    // someone falling (the universal sign), feet on the floor
    lying: (f = P) => glyph(MS.falling, 0.075, -68, f),
    // a cat lying on the floor, its tail curled
    cat: (f = P) => `<g fill="${f}">
      <path d="M-15 -11.6 L-13.2 -19.6 L-9.6 -14.6 L-5.4 -15 L-2.4 -19.8 L-1.2 -11.4 C-0.6 -8.2 -1.4 -6.6 -3.4 -5.8 C3 -9.6 14 -10.4 19.4 -6.4 C22 -4.4 22.6 -1.4 21.6 0.6 L-14.4 0.6 C-17 0.6 -18 -2 -17.2 -4.6 C-16.6 -6.8 -15.4 -8.4 -15 -11.6 Z"/>
      <path d="M20.6 -2.4 C26 -2.6 29.6 -5.2 29 -9.6 C28.8 -11.2 30.8 -11.8 31.2 -10 C32.6 -4 27.8 0.6 21 0.6 Z"/>
    </g>`,
    // a robot vacuum, a little from above
    robot: (f = P2, top = P) => `<g>
      <path d="M-17 -7 L-17 -2.6 C-17 -0.6 -9.4 1 0 1 C9.4 1 17 -0.6 17 -2.6 L17 -7 Z" fill="${f}"/>
      <ellipse cx="0" cy="-7" rx="17" ry="4.4" fill="${top}"/>
      <ellipse cx="4" cy="-7.8" rx="4.4" ry="1.5" fill="${f}"/>
    </g>`,
  };
  const ok = (x, y, r = 11) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${GREEN}"/><path d="M${n1(-r * 0.42)} ${n1(r * 0.02)} L${n1(-r * 0.1)} ${n1(r * 0.34)} L${n1(r * 0.46)} ${n1(-r * 0.3)}" fill="none" stroke="#fff" stroke-width="${n1(r * 0.2)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const no = (x, y, r = 11) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${RED}"/><path d="M${n1(-r * 0.34)} ${n1(-r * 0.34)} L${n1(r * 0.34)} ${n1(r * 0.34)} M${n1(r * 0.34)} ${n1(-r * 0.34)} L${n1(-r * 0.34)} ${n1(r * 0.34)}" fill="none" stroke="#fff" stroke-width="${n1(r * 0.2)}" stroke-linecap="round"/></g>`;
  // Light theme (inner pages only): the grey ramp turns over — dark walls, floors and furniture become light greys,
  // light-grey people become dark grey — and white lines become a dark navy ink. Things that are white in real life
  // (the sensor, the white of the person icon, ticks) stay white (user 2026-12-12: “what about Light?”)
  const LIGHT = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
  const LMAP = { '1C1C1E': 'F2F2F7', '2C2C2E': 'E5E5EA', '3A3A3C': 'D1D1D6', '48484A': 'C7C7CC', '545458': 'AEAEB2', '636366': '8E8E93', '8E8E93': '636366', 'AEAEB2': '545458' };
  const toLight = (t) => t.replace(/#(1C1C1E|2C2C2E|3A3A3C|48484A|545458|636366|8E8E93|AEAEB2)\b/gi, (m, h) => '#' + LMAP[h.toUpperCase()])
    .replace(/rgba\(255,255,255,/g, 'rgba(0,16,36,').replace(/stop-color="#fff" stop-opacity/g, 'stop-color="#001024" stop-opacity');
  const svg = (w, h, inner, cls = '') => `<svg viewBox="0 0 ${w} ${h}" class="pa ${cls}" aria-hidden="true">${LIGHT() ? toLight(inner) : inner}</svg>`;
  // a plaster wall / ceiling slab and a floor that fades out
  const plaster = (pid) => `<pattern id="${pid}" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#2C2C2E"/><circle cx="1.6" cy="2" r=".7" fill="${W(0.05)}"/><circle cx="5" cy="5.2" r=".6" fill="${W(0.04)}"/><circle cx="4.6" cy="1" r=".4" fill="${W(0.035)}"/></pattern>`;
  const floorGrad = (gid) => `<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  // the sensor on a wall, side view: the bracket and the round head facing right
  const sideSensor = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="0" y="-3.6" width="4.4" height="7.2" rx="1.6" fill="#8E8E93"/><path d="M3.4 -12.4 C10.4 -12.4 12.6 -6.6 12.6 0 C12.6 6.6 10.4 12.4 3.4 12.4 Z" fill="#F2F2F7"/><path d="M10 -9 C11.8 -6 12.2 -3 12.2 0 C12.2 3 11.8 6 10 9" fill="none" stroke="#C7C7CC" stroke-width="1.2"/></g>`;
  // the sensor on the ceiling, side view: a flat disc hanging from a short stem
  const ceilSensor = (x, y, s = 1, tilt = 0) => `<g transform="translate(${x} ${y}) scale(${s}) rotate(${tilt})"><rect x="-3.6" y="0" width="7.2" height="4.4" rx="1.6" fill="#8E8E93"/><path d="M-14 3.4 C-14 8 -8 9.8 0 9.8 C8 9.8 14 8 14 3.4 Z" fill="#F2F2F7"/><path d="M-10 7.8 C-6 9 -3 9.3 0 9.3 C3 9.3 6 9 10 7.8" fill="none" stroke="#C7C7CC" stroke-width="1.1"/></g>`;
  // a beam from (x, y): middle at angle a (degrees, 0 = right, 90 = down), opening `open`, length L
  function beam(x, y, a, open, L) {
    const gid = id('b'), r = (d) => d * Math.PI / 180, p = (d) => [x + Math.cos(r(d)) * L, y + Math.sin(r(d)) * L];
    const [x1, y1] = p(a - open / 2), [x2, y2] = p(a + open / 2);
    return `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${x}" y1="${y}" x2="${n1(x + Math.cos(r(a)) * L)}" y2="${n1(y + Math.sin(r(a)) * L)}"><stop offset="0" stop-color="${BLUE}" stop-opacity=".5"/><stop offset=".65" stop-color="${BLUE}" stop-opacity=".16"/><stop offset="1" stop-color="${BLUE}" stop-opacity=".03"/></linearGradient></defs>
      <path d="M${x} ${y} L${n1(x1)} ${n1(y1)} A${L} ${L} 0 0 1 ${n1(x2)} ${n1(y2)} Z" fill="url(#${gid})"/>
      <path d="M${x} ${y} L${n1(x1)} ${n1(y1)} M${x} ${y} L${n1(x2)} ${n1(y2)}" stroke="${B(0.75)}" stroke-width="1" stroke-dasharray="3 3" fill="none"/>`;
  }
  const arc = (x, y, a0, a1, rad, txt, tr = rad + 15) => { const r = (d) => d * Math.PI / 180, m = (a0 + a1) / 2;
    return `<path d="M${n1(x + Math.cos(r(a0)) * rad)} ${n1(y + Math.sin(r(a0)) * rad)} A${rad} ${rad} 0 0 1 ${n1(x + Math.cos(r(a1)) * rad)} ${n1(y + Math.sin(r(a1)) * rad)}" stroke="${BLUE}" stroke-width="1.5" fill="none"/>
      <text x="${n1(x + Math.cos(r(m)) * tr)}" y="${n1(y + Math.sin(r(m)) * tr + 4)}" class="pa-t pa-blue" text-anchor="middle">${txt}</text>`; };
  // a measuring line with arrow ends and its length
  function dim(x1, y1, x2, y2, txt, side = 1) {
    const v = x1 === x2, hd = 4.5, a = v ? `M${x1 - hd} ${y1 + hd * 1.6} L${x1} ${y1} L${x1 + hd} ${y1 + hd * 1.6} M${x2 - hd} ${y2 - hd * 1.6} L${x2} ${y2} L${x2 + hd} ${y2 - hd * 1.6}` : `M${x1 + hd * 1.6} ${y1 - hd} L${x1} ${y1} L${x1 + hd * 1.6} ${y1 + hd} M${x2 - hd * 1.6} ${y2 - hd} L${x2} ${y2} L${x2 - hd * 1.6} ${y2 + hd}`;
    return `<path d="M${x1} ${y1} L${x2} ${y2} ${a}" stroke="${BLUE}" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="${n1(v ? x1 + side * 6 : (x1 + x2) / 2)}" y="${n1(v ? (y1 + y2) / 2 + 4 : y1 + (side > 0 ? 16 : -7))}" class="pa-t pa-blue pa-tb" text-anchor="${v ? (side > 0 ? 'start' : 'end') : 'middle'}">${txt}</text>`;
  }
  // a person seen from above: the app's blue user icon
  const me = (x, y, s = 1, extra = '') => `<g transform="translate(${n1(x)} ${n1(y)}) scale(${s})" ${extra}><circle r="12" fill="#000" fill-opacity=".28" cy="1"/><circle r="11.5" fill="#fff"/><circle r="9.8" fill="${BLUE}"/><circle cy="-2.6" r="3.2" fill="#fff"/><path d="M-5.8,6.4 C-5.8,2.6 -3.2,1.2 0,1.2 C3.2,1.2 5.8,2.6 5.8,6.4 C4.2,7.9 2.2,8.6 0,8.6 C-2.2,8.6 -4.2,7.9 -5.8,6.4Z" fill="#fff"/></g>`;
  // the sensor seen from above on a wall / in a corner: a white pill with a blue light
  const topSensor = (x, y, rot = 0, s = 1) => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${s})"><rect x="-11" y="-4.5" width="22" height="9" rx="4.5" fill="#F2F2F7"/><circle r="2" fill="${BLUE}"/></g>`;

  /* ---------- furniture from above: the map's Raised look (fill only, higher = lighter) ---------- */
  const Furn = (() => {
    const BOOST = 3;   // the pictures are small and sit on a lighter card than the map — furniture must read at a glance
    const f = (o) => `fill="#fff" fill-opacity="${(o * BOOST).toFixed(3)}"`;
    const rr = (x, y, w, h, r, a) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="${Math.min(r, w / 2, h / 2).toFixed(1)}" ${a}/>`;
    /* the sofa's back + arms as ONE shape (a ⊔), round on the outside, square inside */
    function uShape(w, d, aw, bh, r, a) {
      const x0 = -w / 2, y0 = -d / 2, x1 = w / 2, y1 = d / 2, n = (v) => v.toFixed(1);
      return `<path d="M${n(x0 + r)},${n(y0)}H${n(x1 - r)}Q${n(x1)},${n(y0)} ${n(x1)},${n(y0 + r)}V${n(y1 - r)}Q${n(x1)},${n(y1)} ${n(x1 - r)},${n(y1)}H${n(x1 - aw)}V${n(y0 + bh)}H${n(x0 + aw)}V${n(y1)}H${n(x0 + r)}Q${n(x0)},${n(y1)} ${n(x0)},${n(y1 - r)}V${n(y0 + r)}Q${n(x0)},${n(y0)} ${n(x0 + r)},${n(y0)}Z" ${a}/>`;
    }
    /* one piece in parts, with a gap g between them; t = the fill of each part, R = how round */
    function parts(kind, w, d, t, g, R = 1) {
      const x0 = -w / 2, y0 = -d / 2;
      if (kind === 'sofa' || kind === 'arm') {
        const n = kind === 'sofa' ? 3 : 1, aw = w * (kind === 'sofa' ? 0.1 : 0.19), bh = d * 0.3, r = Math.min(8, d * 0.2) * R;
        let out = t.frame === 'u' ? uShape(w, d, aw, bh, r, t.back)
          : rr(x0, y0, w, bh, r, t.back) + rr(x0, y0 + bh + g, aw, d - bh - g, r, t.back) + rr(-x0 - aw, y0 + bh + g, aw, d - bh - g, r, t.back);
        if (t.seat) { const cx0 = x0 + aw + g, cw = (w - 2 * aw - 2 * g - (n - 1) * g) / n;
          for (let i = 0; i < n; i++) out += rr(cx0 + i * (cw + g), y0 + bh + g, cw, d - bh - g - (t.frame === 'u' ? g : 0), 4 * R, t.seat); }
        return out;
      }
      if (kind === 'table') return R > 1.5 ? `<ellipse rx="${(w / 2).toFixed(1)}" ry="${(d / 2).toFixed(1)}" ${t.top}/>` : rr(x0, y0, w, d, 5 * R, t.top);
      if (kind === 'tv') return rr(x0, y0, w, d * 0.42, 2.5 * R, t.back) + (t.seat ? rr(-w * 0.16, y0 + d * 0.42 + g, w * 0.32, d * 0.36, 2 * R, t.seat) : '');
      if (kind === 'lamp') return `<circle r="${(w / 2).toFixed(1)}" ${t.shade}/>` + (t.bulb ? `<circle r="${(w / 5).toFixed(1)}" ${t.bulb}/>` : '');
      if (kind === 'plant') {
        if (!t.leaf) return `<circle r="${(w / 2).toFixed(1)}" ${t.pot}/>`;
        const k = R > 1.5 ? 5 : 7; let out = '';
        for (let i = 0; i < k; i++) out += R > 1.5
          ? `<circle cy="${(-w * 0.3).toFixed(1)}" r="${(w * 0.15).toFixed(1)}" transform="rotate(${i * 360 / k + 10})" ${t.leaf}/>`
          : `<ellipse cy="${(-w * 0.31).toFixed(1)}" rx="${(w * 0.1).toFixed(1)}" ry="${(w * 0.18).toFixed(1)}" transform="rotate(${i * 360 / k + 10})" ${t.leaf}/>`;
        return out + `<circle r="${(w * 0.11).toFixed(1)}" ${t.pot}/>`;
      }
      return '';
    }
    /* the looks: which fill each part gets, the gap between parts, how round */
    const LOOKS = {   // only Raised is left (user 2026-12-10)
      // C — what is higher is lighter: back and arms bright, the seat low and dark, a lamp that glows a little
      raised: (id) => ({ g: 1.5, R: 1, defs: `<radialGradient id="${id}-lg"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`,
        t: { frame: 'u', back: f(.13), seat: f(.045), top: f(.08), shade: `fill="url(#${id}-lg)"`, bulb: f(.18), pot: f(.05), leaf: f(.11) } }),
    };
    /* ---------- Raised: the app's 16 pieces (presence-map.js STICKERS), fill only ----------
       Seen from above, what is higher is lighter: HI = tall things (sofa back, wardrobe, fridge, TV screen, headboard),
       MID = table / desk tops, the duvet, LO = what is low (seats, the floor a door sweeps, the inside of a bath),
       TOP = small things lying on top (pillows, a monitor, burners). Details come from gaps or holes, never from a line. */
    const KIT = {   // label, width, depth (m) — the same list and sizes as the app
      sofa: ['Sofa', 2.0, 0.9], armchair: ['Armchair', 0.9, 0.85], chair: ['Chair', 0.5, 0.5], bed: ['Bed', 1.6, 2.0],
      desk: ['Desk', 1.4, 0.7], dining: ['Dining table', 1.4, 1.4], cabinet: ['Wardrobe', 1.2, 0.55], tv: ['TV', 1.6, 0.45],
      lamp: ['Floor lamp', 0.5, 0.5], plant: ['Plant', 0.7, 0.7], bathtub: ['Bathtub', 0.8, 1.7], toilet: ['Toilet', 0.45, 0.7],
      stove: ['Stove', 0.6, 0.6], fridge: ['Fridge', 0.7, 0.7], door: ['Door', 0.9, 0.9], curtain: ['Window', 1.8, 0.3],
    };
    const HI = f(.13), MID = f(.08), LO = f(.045), TOP = f(.17);
    const nf = (v) => v.toFixed(1);
    const rp = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); return `M${nf(x + r)},${nf(y)}H${nf(x + w - r)}A${nf(r)},${nf(r)} 0 0 1 ${nf(x + w)},${nf(y + r)}V${nf(y + h - r)}A${nf(r)},${nf(r)} 0 0 1 ${nf(x + w - r)},${nf(y + h)}H${nf(x + r)}A${nf(r)},${nf(r)} 0 0 1 ${nf(x)},${nf(y + h - r)}V${nf(y + r)}A${nf(r)},${nf(r)} 0 0 1 ${nf(x + r)},${nf(y)}Z`; };
    const ep = (cx, cy, rx, ry) => `M${nf(cx - rx)},${nf(cy)}a${nf(rx)},${nf(ry)} 0 1 0 ${nf(2 * rx)},0a${nf(rx)},${nf(ry)} 0 1 0 ${nf(-2 * rx)},0Z`;
    const hole = (outer, inner, a) => `<path d="${outer}${inner}" fill-rule="evenodd" ${a}/>`;   // a rim: the inside is cut out
    const dotf = (cx, cy, r, a) => `<circle cx="${nf(cx)}" cy="${nf(cy)}" r="${nf(r)}" ${a}/>`;
    const raisedDefs = (id) => `<radialGradient id="${id}-lg"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
    function raisedPiece(kind, w, d, id) {
      const x0 = -w / 2, y0 = -d / 2, x1 = w / 2, y1 = d / 2, m = Math.min(w, d), g = 1.5;
      const T = LOOKS.raised(id).t;
      switch (kind) {
        case 'sofa': return parts('sofa', w, d, T, g);
        case 'armchair': return parts('arm', w, d, T, g);
        case 'chair': return rr(x0, y0, w, d * 0.24, m * 0.12, HI) + rr(x0 + w * 0.06, y0 + d * 0.24 + g, w * 0.88, d * 0.76 - g, m * 0.2, LO);
        case 'bed': { const pw = (w - 3 * 4) / 2;
          return rr(x0, y0, w, d * 0.06, 2, HI)                                                    // headboard
            + rr(x0, y0 + d * 0.06 + g, w, d * 0.94 - g, m * 0.05, LO)                             // mattress
            + rr(x0 + 4, y0 + d * 0.1, pw, d * 0.14, m * 0.06, TOP) + rr(x0 + 8 + pw, y0 + d * 0.1, pw, d * 0.14, m * 0.06, TOP)   // pillows
            + rr(x0 + 2, y0 + d * 0.3, w - 4, d * 0.7 - 2, m * 0.05, MID)                           // duvet
            + rr(x0 + 2, y0 + d * 0.3, w - 4, d * 0.08, m * 0.04, f(.05)); }                       // its folded edge
        case 'desk': return rr(x0, y0, w, d, 3, MID) + rr(-w * 0.22, y0 + d * 0.1, w * 0.44, d * 0.09, 1.5, TOP)
            + rr(-w * 0.17, y0 + d * 0.5, w * 0.34, d * 0.15, 2, LO) + dotf(w * 0.26, y0 + d * 0.57, m * 0.05, LO);
        case 'dining': { const cw = m * 0.26, ch = m * 0.2; let out = '';
          [0, 90, 180, 270].forEach((a) => { const t = a * Math.PI / 180;
            out += `<g transform="translate(${nf(Math.cos(t) * m * 0.45)},${nf(Math.sin(t) * m * 0.45)}) rotate(${a + 90})">${rr(-cw / 2, -ch / 2, cw, ch * 0.3, ch * 0.15, HI)}${rr(-cw / 2, -ch / 2 + ch * 0.3 + 1, cw, ch * 0.7 - 1, ch * 0.3, LO)}</g>`; });
          return out + dotf(0, 0, m * 0.32, MID); }
        case 'cabinet': { const dw = (w - 2 * g) / 3; let out = '';
          for (let i = 0; i < 3; i++) out += rr(x0 + i * (dw + g), y0, dw, d, 2, HI);
          return out + [1, 2].map((i) => dotf(x0 + i * (dw + g) - g / 2 - 3.5, y0 + d * 0.8, 1.3, TOP) + dotf(x0 + i * (dw + g) - g / 2 + 3.5, y0 + d * 0.8, 1.3, TOP)).join(''); }
        case 'tv': return rr(x0 + w * 0.05, y0, w * 0.9, d * 0.24, 2, HI) + rr(x0, y0 + d * 0.24 + g, w, d * 0.76 - g, 3, LO);   // the thin screen, the low stand in front
        case 'lamp': return `<circle r="${nf(w * 0.9)}" fill="url(#${id}-lg)"/>` + dotf(0, 0, w * 0.2, TOP);
        case 'plant': return parts('plant', w, d, T, g);
        case 'bathtub': { const ix = x0 + w * 0.12, iy = y0 + d * 0.06, iw = w * 0.76, ih = d * 0.88;
          return hole(rp(x0, y0, w, d, m * 0.3), rp(ix, iy, iw, ih, m * 0.26), HI) + rr(ix, iy, iw, ih, m * 0.26, LO)
            + rr(-w * 0.08, y0 + 1.5, w * 0.16, d * 0.025, 1, TOP) + dotf(0, y0 + d * 0.86, m * 0.045, TOP); }
        case 'toilet': return rr(x0, y0, w, d * 0.27, 3, HI)
            + hole(ep(0, y0 + d * 0.65, w * 0.44, d * 0.33), ep(0, y0 + d * 0.67, w * 0.27, d * 0.22), MID) + `<path d="${ep(0, y0 + d * 0.67, w * 0.27, d * 0.22)}" ${LO}/>`;
        case 'stove': { let out = rr(x0, y0, w, d, 3, MID);
          [[-1, -1, 0.15], [1, -1, 0.12], [-1, 1, 0.12], [1, 1, 0.15]].forEach(([a, b, r]) => { const cx = a * w * 0.22, cy = b * d * 0.2 - d * 0.06; out += hole(ep(cx, cy, m * r, m * r), ep(cx, cy, m * r * 0.55, m * r * 0.55), TOP); });
          return out + [-0.3, -0.1, 0.1, 0.3].map((k) => dotf(k * w, y0 + d * 0.88, 1.4, TOP)).join(''); }
        case 'fridge': return rr(x0, y0, w, d * 0.78, 4, HI) + rr(x0, y0 + d * 0.78 + g, w, d * 0.22 - g, 3, MID) + rr(x0 + w * 0.2, y0 + d * 0.88, w * 0.6, 2.4, 1.2, TOP);
        case 'door': {   // the opening is the box's bottom edge (on the wall), hinged on the left; the floor it sweeps is a soft quarter disc
          const hx = x0, hy = y1;
          return `<path d="M${nf(hx)},${nf(hy)}V${nf(hy - w)}A${nf(w)},${nf(w)} 0 0 1 ${nf(hx + w)},${nf(hy)}Z" ${LO}/>`
            + rr(hx - 3, hy - 3, 5, 6, 1, MID) + rr(x1 - 2, hy - 3, 5, 6, 1, MID) + rr(hx - 1.5, hy - w, 3.5, w, 1.5, HI); }
        case 'curtain': { const pw = w * 0.24, k = 4, kw = (pw - (k - 1) * 1.2) / k; let out = rr(x0, -2, w, 4, 1, MID);   // the window, curtains pleated at both ends
          for (let i = 0; i < k; i++) out += rr(x0 + i * (kw + 1.2), y0, kw, d, kw / 2, HI) + rr(x1 - pw + i * (kw + 1.2), y0, kw, d, kw / 2, HI);
          return out; }
      }
      return '';
    }

    return { raisedPiece, raisedDefs, KIT };
  })();
  const piece = (kind, cx, cy, rot, S, fid, w, d) => `<g transform="translate(${n1(cx * S)} ${n1(cy * S)}) rotate(${rot * 90})">${Furn.raisedPiece(kind, (w || Furn.KIT[kind][1]) * S, (d || Furn.KIT[kind][2]) * S, fid)}</g>`;

  /* ---------- 1 · height on the wall: right (1.5–2 m), too high, too low ---------- */
  function height(kind) {
    const big = kind === 'ok', Wd = big ? 320 : 156, Hd = big ? 178 : 132, floor = Hd - 14, m = big ? 56 : 44;
    const sy = floor - (kind === 'high' ? 2.45 : kind === 'low' ? 0.42 : 1.75) * m, wallW = big ? 40 : 16;
    const a = kind === 'high' ? 9 : kind === 'low' ? 2 : 14, L = big ? 330 : 190, pid = id('p'), fid = id('f'), cid = id('c');
    return svg(Wd, Hd, `<defs>${plaster(pid)}${floorGrad(fid)}<clipPath id="${cid}"><rect x="${wallW}" y="0" width="${Wd - wallW}" height="${floor}"/></clipPath></defs>
      <rect x="0" y="0" width="${wallW}" height="${floor}" fill="url(#${pid})"/><rect x="${wallW - 1}" y="0" width="1" height="${floor}" fill="${W(0.08)}"/>
      <rect x="0" y="${floor}" width="${Wd}" height="${Hd - floor}" fill="url(#${fid})"/><rect x="0" y="${floor}" width="${Wd}" height="1" fill="${W(0.14)}"/>
      <g clip-path="url(#${cid})">${beam(wallW + 12, sy, a, 40, L)}</g>
      ${big ? `
        <g transform="translate(200 ${floor}) scale(1.1)">${FIG.sit()}</g>
        <g transform="translate(278 ${floor})">${FIG.stand()}</g>
        ${ok(216, floor - 102, 10)}${ok(292, floor - 120, 10)}`
      : kind === 'high' ? `
        <g transform="translate(78 ${floor}) scale(.8)">${FIG.sit(D)}</g>
        <g transform="translate(128 ${floor}) scale(.86)">${FIG.child(D)}</g>`
      : `
        <g transform="translate(82 ${floor}) scale(.95)">${FIG.cat(P)}</g>
        <g transform="translate(128 ${floor})">${FIG.robot()}</g>`}
      ${sideSensor(wallW, sy, big ? 1 : 0.82)}
      ${big ? arc(wallW + 12, sy, a - 20, a + 20, 26, '40°', 40) : ''}
      ${big ? `<path d="M${wallW + 22} ${sy + 18} V${floor - 3} M${wallW + 18} ${floor - 3} H${wallW + 26}" stroke="${W(0.4)}" stroke-width="1" fill="none" stroke-dasharray="2 2"/><text x="${wallW + 28}" y="${floor - 10}" class="pa-t">1.5–2 m</text>` : no(Wd - 16, 16, 10)}`);
  }

  /* ---------- 2 · where on the wall: what the sensor covers, seen from above ---------- */
  function coverage(mount, picked = true) {
    // like Aqara (user 2026-12-12): ONE room frame for all three choices — the same size, so nothing jumps; only the
    // sensor's spot and what it sees change. The measures sit inside the room, as plain blue text (no dark badge)
    const corner = picked && mount !== 'wall', RW = 9, RD = 10, S = 21;
    const Wd = RW * S + 28, w = RW * S, h = RD * S, x0 = 14, y0 = 14, Hd = h + y0 + 14;
    const spots = { left: [x0, y0], wall: [x0 + w / 2, y0], right: [x0 + w, y0] };
    const [sx, sy] = spots[mount] || spots.wall;
    let grid = ''; for (let i = 1; i < RW; i++) grid += `M${x0 + i * S} ${y0}V${y0 + h}`; for (let j = 1; j < RD; j++) grid += `M${x0} ${y0 + j * S}H${x0 + w}`;
    let seen = '', out = '', dims = '', ang = '';
    if (picked && !corner) {
      const yl = y0 + (w / 2) * Math.tan(30 * Math.PI / 180);   // the 120° edges meet the side walls here
      seen = `M${sx} ${sy} L${x0} ${n1(yl)} V${y0 + h} H${x0 + w} V${n1(yl)} Z`;
      out = `M${x0} ${y0} H${sx} L${x0} ${n1(yl)} Z M${x0 + w} ${y0} H${sx} L${x0 + w} ${n1(yl)} Z`;
      dims = dim(x0 + 6, y0 + h - 8, x0 + w - 6, y0 + h - 8, '8 m', -1) + dim(x0 + w - 8, y0 + 6, x0 + w - 8, y0 + h - 6, '10 m', -1);
      ang = arc(sx, sy, 30, 150, 22, '120°', 36) + `<path d="M${sx} ${sy} L${x0} ${n1(yl)} M${sx} ${sy} L${x0 + w} ${n1(yl)}" stroke="${B(0.8)}" stroke-dasharray="3 3" fill="none"/>`;
    } else if (picked) {
      const c = 7 * S, cx0 = mount === 'left' ? x0 : x0 + w - c;
      seen = `M${cx0} ${y0} h${c} v${c} h${-c} Z`;
      out = `M${x0} ${y0} h${w} v${h} h${-w} Z ${seen}`;
      const vx = mount === 'left' ? cx0 + c : cx0;   // on the seen square's own edges; the words outside it
      dims = dim(cx0 + (mount === 'left' ? 6 : 0), y0 + c, cx0 + c - (mount === 'left' ? 0 : 6), y0 + c, '7 m', 1) + dim(vx, y0 + 6, vx, y0 + c, '7 m', mount === 'left' ? 1 : -1);
      ang = mount === 'left' ? arc(sx, sy, 0, 90, 24, '90°', 40) : arc(sx, sy, 90, 180, 24, '90°', 40);
    }
    const px = !picked ? x0 + w / 2 : corner ? (mount === 'left' ? x0 + 3.5 * S : x0 + w - 3.5 * S) : sx, py = y0 + (corner ? 3.5 : 4.6) * S;
    // a place it could go: a grey ring; the chosen one: white with a blue light
    const spot = ([x, y]) => `<g transform="translate(${x} ${y})"><circle r="8" fill="#2C2C2E" stroke="#8E8E93" stroke-width="2"/></g>`;
    return svg(Wd, Hd, `
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="${W(0.03)}"/>
      ${out ? `<path d="${out}" fill="${R(0.16)}" fill-rule="evenodd"/>` : ''}${seen ? `<path d="${seen}" fill="${B(0.16)}"/>` : ''}
      <path d="${grid}" stroke="${W(0.06)}" stroke-width="1" fill="none"/>
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="none" stroke="#636366" stroke-width="3.5"/>
      ${ang}${dims}
      ${me(px, py, 1.05)}<path d="M${px} ${py - 17} l-5 6 h10 Z" fill="${BLUE}"/>
      ${Object.entries(spots).filter(([k]) => !picked || k !== mount).map(([, p]) => spot(p)).join('')}
      ${picked ? `<g transform="translate(${sx} ${sy})"><circle r="9" fill="#F2F2F7"/><circle r="9" fill="none" stroke="${BLUE}" stroke-width="2.4"/><circle r="2.6" fill="${BLUE}"/></g>` : ''}`, 'pa-plan');
  }

  /* ---------- 3 · the sensor itself: level, upside down, turned (wall); flat or tilted (ceiling) ---------- */
  function device(kind) {
    const gid = id('g'), turned = kind === 'turned', up = kind === 'upside';
    // the sensor seen from the front: a round white head on its bracket, the maker's name as a short line
    const head = `<defs><radialGradient id="${gid}" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".7" stop-color="#E5E5EA"/><stop offset="1" stop-color="#C7C7CC"/></radialGradient></defs>
      <g transform="translate(60 54) rotate(${turned ? 62 : up ? 180 : 0})">
        <path d="M-9 24 L-6 38 H6 L9 24 Z" fill="#AEAEB2"/><rect x="-16" y="37" width="32" height="7" rx="3.5" fill="#C7C7CC"/>
        <circle r="30" fill="url(#${gid})"/><circle r="30" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1"/>
        <rect x="-11" y="-2" width="22" height="4" rx="2" fill="#8E8E93"/><circle cy="10" r="1.6" fill="${BLUE}"/>
      </g>`;
    return svg(120, 112, `${head}${turned ? no(104, 16, 10) : ok(104, 16, 10)}`, 'pa-dev');
  }
  function ceilingDevice(tilted) {
    const pid = id('p');
    return svg(120, 92, `<defs>${plaster(pid)}</defs><rect x="0" y="0" width="120" height="16" fill="url(#${pid})"/><rect x="0" y="16" width="120" height="1" fill="${W(0.08)}"/>
      ${ceilSensor(60, 16, 2, tilted ? 18 : 0)}
      ${tilted ? `<path d="M22 74 H98" stroke="${W(0.2)}" stroke-dasharray="3 3"/>` : `<path d="M24 52 H96" stroke="${GREEN}" stroke-opacity=".7" stroke-dasharray="3 3"/>`}
      ${tilted ? no(104, 32, 10) : ok(104, 32, 10)}`, 'pa-dev');
  }

  /* ---------- falls: on the ceiling, in the middle, 2.5–2.8 m up; it sees a 2 m circle under it ---------- */
  function fallSide(kind) {   // 'where' = the cone and its 2 m circle · 'height' = how high
    const Wd = 320, Hd = 180, ceil = 16, floor = 164, cx = kind === 'where' ? 150 : 160, pid = id('p'), fid = id('f'), gid = id('g');
    const rx = 104, coneTop = ceil + 18;
    return svg(Wd, Hd, `<defs>${plaster(pid)}${floorGrad(fid)}<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BLUE}" stop-opacity=".42"/><stop offset="1" stop-color="${BLUE}" stop-opacity=".06"/></linearGradient></defs>
      <rect x="0" y="0" width="${Wd}" height="${ceil}" fill="url(#${pid})"/><rect x="0" y="${ceil}" width="${Wd}" height="1" fill="${W(0.08)}"/>
      <rect x="0" y="${floor}" width="${Wd}" height="${Hd - floor}" fill="url(#${fid})"/><rect x="0" y="${floor}" width="${Wd}" height="1" fill="${W(0.14)}"/>
      <path d="M${cx - 8} ${coneTop} L${cx - rx} ${floor} L${cx + rx} ${floor} L${cx + 8} ${coneTop} Z" fill="url(#${gid})"/>
      <path d="M${cx - 8} ${coneTop} L${cx - rx} ${floor} M${cx + 8} ${coneTop} L${cx + rx} ${floor}" stroke="${B(0.75)}" stroke-dasharray="3 3" fill="none"/>
      <ellipse cx="${cx}" cy="${floor}" rx="${rx}" ry="7" fill="${B(0.2)}" stroke="${B(0.7)}" stroke-width="1.2"/>
      ${kind === 'where' ? `<g transform="translate(${cx - 34} ${floor}) scale(.96)">${FIG.stand()}</g>
        ${dim(cx, floor - 14, cx + rx, floor - 14, '2 m', -1)}
        ${arc(cx, coneTop, 30, 150, 22, '120°', 36)}`
      : `<g transform="translate(${cx + 46} ${floor}) scale(.96)">${FIG.stand()}</g>
        <path d="M${cx - 56} ${ceil + 4} V${floor - 2}" stroke="${BLUE}" stroke-width="1.5"/><path d="M${cx - 60} ${ceil + 10} L${cx - 56} ${ceil + 4} L${cx - 52} ${ceil + 10} M${cx - 60} ${floor - 8} L${cx - 56} ${floor - 2} L${cx - 52} ${floor - 8}" stroke="${BLUE}" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="${cx - 63}" y="${(ceil + floor) / 2 + 4}" class="pa-t pa-blue pa-tb" text-anchor="end">2.5–2.8 m</text>`}
      ${ceilSensor(cx, ceil, 1.2)}`);
  }
  // falls, from above: the bedroom, the sensor on the ceiling over where the person usually is, its 2 m circle
  function fallPlan() {
    const S = 40, x0 = 14, y0 = 12, w = 7 * S, h = 5 * S, fid = id('r'), sx = x0 + 4.2 * S, sy = y0 + 2.9 * S;
    return svg(w + 2 * x0, h + 2 * y0, `<defs>${Furn.raisedDefs(fid)}</defs>
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="${W(0.03)}"/>
      <g transform="translate(${x0} ${y0})">${piece('bed', 1.3, 1.6, 0, S, fid)}${piece('lamp', 2.6, 0.4, 0, S, fid)}${piece('cabinet', 5.6, 0.32, 0, S, fid)}${piece('armchair', 6.4, 3.9, 3, S, fid)}${piece('plant', 0.45, 4.55, 0, S, fid)}${piece('door', 3.4, 4.55, 0, S, fid)}</g>
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="none" stroke="#636366" stroke-width="3.5"/>
      <circle cx="${sx}" cy="${sy}" r="${2 * S}" fill="${B(0.14)}" stroke="${B(0.75)}" stroke-width="1.4" stroke-dasharray="4 3"/>
      ${dim(sx, sy, sx + 2 * S, sy, '2 m', -1)}
      ${me(sx - 34, sy + 22, 0.95)}
      <g transform="translate(${sx} ${sy})"><circle r="10" fill="#F2F2F7"/><circle r="10" fill="none" stroke="${BLUE}" stroke-width="2.4"/><circle r="3" fill="${BLUE}"/></g>`, 'pa-plan');
  }

  /* ---------- falls: how high the bed and the sofa are (lying on them is not a fall) ---------- */
  function bedHeight(cm) {
    const Wd = 320, Hd = 132, floor = 116, top = 62, fid = id('f');
    return svg(Wd, Hd, `<defs>${floorGrad(fid)}</defs>
      <rect x="0" y="${floor}" width="${Wd}" height="${Hd - floor}" fill="url(#${fid})"/><rect x="0" y="${floor}" width="${Wd}" height="1" fill="${W(0.14)}"/>
      <rect x="30" y="${top - 40}" width="12" height="${floor - top + 40}" rx="3" fill="#48484A"/>
      <rect x="38" y="${top + 10}" width="206" height="16" rx="3" fill="#48484A"/>
      <rect x="48" y="${top + 26}" width="8" height="${floor - top - 26}" fill="#3A3A3C"/><rect x="228" y="${top + 26}" width="8" height="${floor - top - 26}" fill="#3A3A3C"/>
      <rect x="40" y="${top - 4}" width="202" height="16" rx="6" fill="#8E8E93"/>
      <rect x="50" y="${top - 16}" width="44" height="14" rx="7" fill="#D1D1D6"/>
      <path d="M100 ${top - 8} H236 C240 ${top - 8} 242 ${top - 5} 242 ${top - 1} V${top + 12} H100 Z" fill="#AEAEB2"/>
      <path d="M242 ${top - 4} H262" stroke="${B(0.7)}" stroke-dasharray="2 2"/>
      <path d="M256 ${top - 2} V${floor - 2}" stroke="${BLUE}" stroke-width="1.5"/><path d="M252 ${top + 4} L256 ${top - 2} L260 ${top + 4} M252 ${floor - 8} L256 ${floor - 2} L260 ${floor - 8}" stroke="${BLUE}" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="266" y="${(top + floor) / 2 + 4}" class="pa-t pa-blue pa-tb">${cm} cm</text>`);
  }

  /* ---------- What to watch for: the two modes ---------- */
  function modeZones() {
    const S = 15, fid = id('r');
    return svg(120, 90, `<defs>${Furn.raisedDefs(fid)}</defs>
      <rect x="4" y="4" width="112" height="82" rx="8" fill="${W(0.04)}" stroke="#636366" stroke-width="2"/>
      <path d="M60 8 L7 46 V85 H113 V46 Z" fill="${B(0.13)}"/>
      <g transform="translate(5 5)">${piece('sofa', 2.8, 4.4, 2, S, fid, 2.4, 0.95)}${piece('armchair', 6.3, 2.9, 1, S, fid, 1.05, 1)}${piece('plant', 0.6, 0.6, 0, S, fid)}</g>
      ${me(42, 63, 0.6)}${me(98, 48, 0.6)}
      ${topSensor(60, 6, 0, 0.75)}`, 'pa-mode');
  }
  function modeFall() {
    const pid = id('p'), gid = id('g');
    return svg(120, 90, `<defs>${plaster(pid)}<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BLUE}" stop-opacity=".45"/><stop offset="1" stop-color="${BLUE}" stop-opacity=".08"/></linearGradient></defs>
      <rect x="0" y="0" width="120" height="10" fill="url(#${pid})"/><rect x="0" y="84" width="120" height="1" fill="${W(0.16)}"/>
      <path d="M55 18 L18 84 H102 L65 18 Z" fill="url(#${gid})"/>
      ${ceilSensor(60, 10, 0.8)}
      <g transform="translate(64 84) scale(.82)">${FIG.lying()}</g>
      <g transform="translate(94 46)"><circle r="9" fill="${RED}"/><rect x="-1.3" y="-5.4" width="2.6" height="6.6" rx="1.3" fill="#fff"/><circle cy="4" r="1.5" fill="#fff"/></g>`, 'pa-mode');
  }

  /* ---------- Mark your room: someone walks to the right wall, the left wall and the back wall (animated) ---------- */
  function markRoom() {
    const S = 22, x0 = 14, y0 = 12, w = 7 * S, h = 8 * S, fid = id('r'), sx = x0 + 3.5 * S;
    const mark = (x, y, c) => `<g class="pa-mk pa-mk${c}" transform="translate(${x} ${y})">${ok(0, 0, 9)}</g>`;
    return svg(w + 2 * x0, h + y0 + 14, `<defs>${Furn.raisedDefs(fid)}</defs>
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="${W(0.03)}"/>
      <rect class="pa-fill" x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="${B(0.16)}"/>
      <g transform="translate(${x0} ${y0})">${piece('sofa', 3, 5.1, 2, S, fid)}${piece('armchair', 6.1, 3.3, 1, S, fid)}${piece('tv', 3.5, 0.45, 0, S, fid)}${piece('plant', 0.6, 0.6, 0, S, fid)}${piece('dining', 5.4, 7.1, 0, S, fid, 1.2, 1.2)}</g>
      <rect class="pa-wall pa-wR" x="${x0 + w - 5}" y="${y0}" width="5" height="${h}" fill="${GREEN}"/>
      <rect class="pa-wall pa-wL" x="${x0}" y="${y0}" width="5" height="${h}" fill="${GREEN}"/>
      <rect class="pa-wall pa-wB" x="${x0}" y="${y0 + h - 5}" width="${w}" height="5" fill="${GREEN}"/>
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="none" stroke="#636366" stroke-width="3.5"/>
      ${mark(x0 + w - 16, y0 + 3.2 * S, 1)}${mark(x0 + 16, y0 + 3.2 * S, 2)}${mark(x0 + 3.5 * S + 22, y0 + h - 16, 3)}
      <g class="pa-walker" style="--S:${S}px">${me(sx, y0 + 2.6 * S, 0.95)}</g>
      ${topSensor(sx, y0)}`, 'pa-plan pa-mark');
  }

  /* ---------- Learn the empty room: what moves by itself is ignored (a fan, a curtain, a robot vacuum, a cat) ---------- */
  function learnRoom() {
    const S = 22, x0 = 14, y0 = 12, w = 7 * S, h = 6 * S, fid = id('r'), sx = x0 + 3.5 * S;
    const tag = (x, y) => no(x, y, 7);
    // seen from above: a pedestal fan, a curtain by the window, a robot vacuum, a cat curled up — solid greys only
    // (user 2026-12-11: see-through parts showed a second colour where they overlapped)
    const fan = (x, y) => `<g transform="translate(${x} ${y})"><circle r="13" fill="#3A3A3C"/>${[0, 120, 240].map((r) => `<path d="M0 0 C4 -4 4 -11 0 -12 C-3 -11 -3 -5 0 0 Z" fill="#8E8E93" transform="rotate(${r})"/>`).join('')}<circle r="2.6" fill="#AEAEB2"/></g>`;
    const robot = (x, y) => `<g transform="translate(${x} ${y})"><circle r="11" fill="#636366"/><circle r="7" fill="#545458"/><path d="M-9 -6 A11 11 0 0 1 9 -6" stroke="#8E8E93" stroke-width="2" fill="none"/></g>`;
    const cat = (x, y) => `<g transform="translate(${x} ${y})" fill="#8E8E93"><path d="M-12 -6 L-12 -11 L-9 -7.4 Z M-6.4 -7.6 L-4.6 -11.6 L-3.6 -6.6 Z"/><ellipse cx="2" cy="1" rx="10" ry="7"/><circle cx="-8" cy="-3" r="5"/><path d="M11 3 C15 6 12 11 6 9" stroke="#8E8E93" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
    const curtain = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-2" y="0" width="4" height="44" rx="1.5" fill="#1F5A99"/>${[0, 1, 2, 3].map((i) => `<rect x="${3 + i * 4.4}" y="-2" width="3.4" height="18" rx="1.7" fill="#636366"/>`).join('')}</g>`;
    return svg(w + 2 * x0, h + 2 * y0, `<defs>${Furn.raisedDefs(fid)}</defs>
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6" fill="${W(0.03)}" stroke="#636366" stroke-width="3.5"/>
      <clipPath id="${fid}c"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="6"/></clipPath>
      <g clip-path="url(#${fid}c)"><circle class="pa-learn" cx="${sx}" cy="${y0}" r="${w}" fill="none" stroke="${B(0.5)}" stroke-width="1.5"/></g>
      <g transform="translate(${x0} ${y0})">${piece('sofa', 4.2, 4.9, 2, S, fid)}${piece('plant', 6.3, 0.7, 0, S, fid)}</g>
      ${curtain(x0 + 3, y0 + 20)}${fan(x0 + 1.6 * S, y0 + 1.4 * S)}${robot(x0 + 5.6 * S, y0 + 3.6 * S)}${cat(x0 + 1.5 * S, y0 + 4.4 * S)}
      ${tag(x0 + 2.2 * S, y0 + 0.8 * S)}${tag(x0 + 16, y0 + 18)}${tag(x0 + 6.1 * S, y0 + 3.1 * S)}${tag(x0 + 2.1 * S, y0 + 3.9 * S)}${tag(x0 + 6.7 * S, y0 + 0.4 * S)}
      ${topSensor(sx, y0)}`, 'pa-plan');
  }

  /* ---------- Map on the device page: the room only, or everything with the parts not watched ---------- */
  function layout(kind) {
    const fid = id('r'), S = 10;
    const room = `${piece('sofa', 3, 5.6, 2, S, fid, 2.4, 1)}${piece('armchair', 5.4, 3.4, 1, S, fid, 1.1, 1.1)}${piece('tv', 3, 0.5, 0, S, fid, 1.8, 0.4)}${piece('plant', 0.7, 0.7, 0, S, fid)}`;
    if (kind === 'adaptive') return svg(80, 96, `<defs>${Furn.raisedDefs(fid)}</defs>
      <rect x="4" y="4" width="72" height="88" rx="6" fill="${W(0.04)}" stroke="#636366" stroke-width="2"/>
      <g transform="translate(10 8)">${room}</g>${topSensor(40, 5, 0, 0.6)}${me(36, 60, 0.42)}`, 'pa-thumb');
    return svg(80, 96, `<defs>${Furn.raisedDefs(fid)}</defs>
      <rect x="4" y="4" width="72" height="88" rx="6" fill="#2C2C2E" stroke="#636366" stroke-width="2"/>
      <path d="M5 5 H75 V91 H5 Z M20 5 V66 H60 V5 Z" fill="${W(0.08)}" fill-rule="evenodd"/>
      <path d="M20 5 V66 H60 V5" fill="none" stroke="${W(0.2)}" stroke-dasharray="2 2"/>
      <text x="40" y="82" class="pa-t pa-ts" text-anchor="middle">Not watched</text>
      <g transform="translate(21 6) scale(.55)">${room}</g>${topSensor(40, 5, 0, 0.6)}${me(38, 39, 0.3)}`, 'pa-thumb');
  }

  /* ---------- the sensor on its own (falls: the device page shows the sensor, not a map) ---------- */
  function sensorPhoto() {
    const gid = id('g'), sid = id('s');
    return svg(220, 200, `<defs><radialGradient id="${gid}" cx=".42" cy=".36" r=".72"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".72" stop-color="#E9E9EE"/><stop offset="1" stop-color="#C7C7CC"/></radialGradient>
        <radialGradient id="${sid}"><stop offset="0" stop-color="${BLUE}" stop-opacity=".35"/><stop offset="1" stop-color="${BLUE}" stop-opacity="0"/></radialGradient></defs>
      <circle cx="110" cy="100" r="96" fill="url(#${sid})" class="pa-glow"/>
      <circle cx="110" cy="100" r="64" fill="url(#${gid})"/><circle cx="110" cy="100" r="64" fill="none" stroke="#fff" stroke-opacity=".7"/>
      <circle cx="110" cy="100" r="52" fill="none" stroke="#C7C7CC" stroke-opacity=".5"/>
      <rect x="96" y="97.5" width="28" height="5" rx="2.5" fill="#AEAEB2"/><circle cx="110" cy="118" r="2.2" fill="${BLUE}"/>`, 'pa-photo');
  }
  // all set — the app's success mark (Figma “Success”, Add Device 5825:19045): a green circle with a white tick
  const done = () => `<svg viewBox="0 0 80 80" class="pa pa-ok" aria-hidden="true"><circle cx="40" cy="40" r="40" fill="${GREEN}"/><path class="pa-tick" pathLength="1" d="M24.5 41 L35 51.5 L56 29.5" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  return { FIG, ok, no, me, height, coverage, bedHeight, device, ceilingDevice, fallSide, fallPlan, modeZones, modeFall, markRoom, learnRoom, layout, sensorPhoto, done, W, B, BLUE, GREEN, RED };
})();
