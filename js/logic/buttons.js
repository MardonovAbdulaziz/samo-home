/* VARIANT "logic" — Buttons page (buttons.html?id=…): what each press of a wall switch does.
   User, 2026-12-03: giving actions to a 3-key switch became one long list — “Right · 1 click, Right · 2 clicks, …”.
   One row per button (“Left button · Main lights — Twice: Movie time”); tapping it opens that button's presses
   (Press once / twice / Hold) with what each does or “Nothing”. (Tried first: a drawn switch — “strange”; a card per
   button with every press — “far too long”, user, 2026-12-03.)
   An empty press opens a short choice: run one of your scenes, or build something else in the editor (that key and
   press already filled in). A press that does something opens its scenario. */
(() => {
  UI.mount({ variant: 'elevated' });
  const esc = UI.esc, SC = Scenarios;
  const d = Store.device(UI.param('id'));
  if (!d || !SC.hasButtons(d)) { UI.go('scenarios.html'); return; }
  if (SC.isRemote(d)) { UI.go(`device.html?id=${d.id}`); return; }   // a remote's own page lists its buttons
  const keys = SC.tilesOf(d), n = keys.length;
  const pos = (ch) => (n === 2 ? ['Left', 'Right'][ch] : n === 3 ? ['Left', 'Middle', 'Right'][ch] : n > 3 ? `Button ${ch + 1}` : '');
  const decoupled = (ch) => d.features.includes('decoupled') && ((d.settings.decoupled || [])[ch] === 'decoupled' || d.settings.decoupled === 'decoupled');

  const title = (ch) => (n > 1 ? `${pos(ch)} button · ${keys[ch].name}` : keys[ch].name);
  // a page of rows, one per button (“Left button · Main lights — Twice: Movie time”); its presses open in a sheet
  function render() {
    let h = UI.toolbar({ title: d.name.replace(/ [rs]$/, ''), back: 'scenarios.html', plain: true });
    h += `<div class="list-header" data-key="h">Buttons</div><div class="list" data-key="l">${keys.map((t, ch) => `<button class="cell" data-action="px-key" data-ch="${ch}"><span class="cell-main"><span class="cell-title" style="display:block">${esc(title(ch))}</span><span class="cell-sub" style="display:block">${esc(SC.pressSummary(d, ch))}</span></span>${icon('chevron-right', 'chev')}</button>`).join('')}</div>
      <div class="list-footer" data-key="f">A press can run a scene, or anything a scenario can do. A single press also switches that button's own light.</div>`;
    UI.patch(UI.screen, h);
  }
  SC.bindPresses({ d, from: 'buttons', title, redraw: render, note: (ch, v) => (v === 'single' && !decoupled(ch) ? `Also switches ${keys[ch].name}` : '') });
  render();
  Store.subscribe(() => { if (!UI.sheetOpen) render(); });
})();
