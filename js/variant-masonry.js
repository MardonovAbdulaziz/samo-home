/* ==========================================================================
   Variant "steppers" — masonry tile grid (user, 2026-12-03: “masonry grid qilib ber”).
   Problem it solves: in a normal 2-column grid, a tile whose − °C + row / slider is open makes its row taller and
   the tile next to it stretches with an empty middle. Masonry: every tile keeps its own height and the next tile
   drops into whichever column is shorter.
   How: the grid gets 1 px rows (css/variant-steppers.css) and every child spans (its height + 10 px gap) rows.
   Row-major auto-placement then puts each tile at the first free spot = the top of the shorter column, in order.
   The spans live in ONE <style> keyed by data-key, not on the tiles: UI.patch re-syncs the tiles' attributes on every
   render (a heating thermostat re-renders Home every second) and would wipe an inline style.
   A ResizeObserver re-measures while a row opens / closes (grid-template-rows transition), so the tiles under it
   glide down frame by frame instead of jumping. Home, Room, edit mode (.ed-cell) and Scenarios use the same grid.
   ========================================================================== */
(() => {
  const GAP = 10;
  const sheet = document.createElement('style'); sheet.id = 'masonry-spans'; document.head.appendChild(sheet);
  const spans = new Map();
  const write = () => { sheet.textContent = [...spans].map(([k, s]) => `.tile-grid > [data-key="${CSS.escape(k)}"] { grid-row-end: span ${s}; }`).join('\n'); };
  const ro = new ResizeObserver((entries) => {
    let changed = false;
    for (const e of entries) {
      const el = e.target, k = el.getAttribute('data-key'); if (!k || !el.isConnected) continue;
      const s = Math.max(1, Math.ceil(el.offsetHeight) + GAP);   // offsetHeight ignores the :active scale
      if (spans.get(k) !== s) { spans.set(k, s); changed = true; }
    }
    if (changed) write();
  });
  const seen = new WeakSet();
  const scan = () => document.querySelectorAll('.tile-grid > [data-key]').forEach((el) => { if (!seen.has(el)) { seen.add(el); ro.observe(el); } });
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
