/* VARIANT "logic" — Buttons page (buttons.html?id=…): what each press of a wall switch does.
   User, 2026-12-03: giving actions to a 3-key switch became one long list — “Right · 1 click, Right · 2 clicks, …”.
   Like Apple Home and IKEA Home smart: one card per button (“Left button · Main lights”), its presses inside
   (Press once / twice / Hold) with what each does or “Nothing”. The button is said once, in the card's title, not
   in every row — chunks of three instead of one 9-row list. (A drawn switch to tap was tried first; the user found
   it strange, 2026-12-03.)
   An empty press opens a short choice: run one of your scenes, or build something else in the editor (that key and
   press already filled in). A press that does something opens its scenario. */
(() => {
  UI.mount({ variant: 'elevated' });
  const esc = UI.esc, SC = Scenarios;
  const d = Store.device(UI.param('id'));
  if (!d || !SC.hasButtons(d)) { UI.go('scenarios.html'); return; }
  if (SC.isRemote(d)) { UI.go(`device.html?id=${d.id}`); return; }   // a remote's own page lists its buttons
  const keys = SC.tilesOf(d), n = keys.length;
  let key = Math.min(n - 1, +(UI.param('key') || 0));
  const pos = (ch) => (n === 2 ? ['Left', 'Right'][ch] : n === 3 ? ['Left', 'Middle', 'Right'][ch] : n > 3 ? `Button ${ch + 1}` : '');
  const pressTitle = (p) => (p[0] === 'hold' ? 'Hold' : `Press ${p[1].toLowerCase()}`);
  const decoupled = (ch) => d.features.includes('decoupled') && ((d.settings.decoupled || [])[ch] === 'decoupled' || d.settings.decoupled === 'decoupled');

  /** what a press does, in the fewest words: the scene it runs, else the scenario's name */
  const does = (x) => { const r = x.do.length === 1 && x.do[0].k === 'run' && SC.get(x.do[0].sid); return r ? r.name : x.name; };
  function render() {
    let h = UI.toolbar({ title: d.name.replace(/ [rs]$/, ''), back: 'scenarios.html', plain: true });
    h += keys.map((t, ch) => `<div class="list-header" data-key="h${ch}">${esc(n > 1 ? `${pos(ch)} button · ${t.name}` : t.name)}</div><div class="list" data-key="l${ch}">${SC.pressesOf(d).map((p) => {
      const u = SC.pressUsers(d.id, ch, p[0]);
      const sub = p[0] === 'single' && !decoupled(ch) ? `Also switches ${t.name}` : '';
      return `<button class="cell" data-action="press" data-ch="${ch}" data-v="${p[0]}"><span class="cell-main"><span class="cell-title" style="display:block">${pressTitle(p)}</span>${sub ? `<span class="cell-sub" style="display:block">${esc(sub)}</span>` : ''}</span>
        <span class="cell-value ${u.length ? 'lg-set' : ''}">${esc(u.length ? does(u[0]) + (u.length > 1 ? ` +${u.length - 1}` : '') : 'Nothing')}</span>${icon('chevron-right', 'chev')}</button>`;
    }).join('')}</div>`).join('') + '<div class="list-footer" data-key="f">A press can run a scene, or anything a scenario can do.</div><div style="height:24px"></div>';
    UI.patch(UI.screen, h);
  }

  function choose(v) {
    const u = SC.pressUsers(d.id, key, v);
    if (u.length) { UI.go(`scenario.html?id=${u[0].id}&from=buttons&dev=${d.id}`); return; }
    const p = SC.PRESS.find((x) => x[0] === v), scenes = SC.list().filter((x) => x.manual && !x.sys);
    UI.sheet({ title: `${n > 1 ? pos(key) + ' button · ' : ''}${pressTitle(p).toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()), render: () =>
      (scenes.length ? UI.group('Run a scene', scenes.map((x) => `<button class="cell" data-action="run" data-sid="${x.id}" data-v="${v}"><span class="cell-icon">${SC.ic(x.icon, 'icon')}</span><span class="cell-main"><span class="cell-title" style="display:block">${esc(x.name)}</span><span class="cell-sub" style="display:block">${esc(SC.summary(x))}</span></span></button>`).join('')) : '')
      + UI.group('', `<button class="cell" data-action="other" data-v="${v}"><span class="cell-icon">${icon('plus-small', 'icon')}</span><span class="cell-main cell-title">Something else…</span>${icon('chevron-right', 'chev')}</button>`) });
  }

  UI.on({
    press: ({ ch, v }) => { key = +ch; choose(v); },
    run: ({ sid, v }) => {
      const sc = SC.get(sid), p = SC.PRESS.find((x) => x[0] === v);
      SC.upsert({ id: Store.uid('s'), name: `${n > 1 ? pos(key) + ' button' : 'Button'} · ${p[1].toLowerCase()}`, icon: 'hand-stop', manual: false, on: true,
        when: [{ k: 'dev', id: d.id, ch: key, ev: 'press', v }], only: [], do: [{ k: 'run', sid }], log: [] });
      UI.closeSheet(); render(); UI.toast(`${pressTitle(p)} → ${sc.name}`); UI.haptic('success');
    },
    other: ({ v }) => UI.go(`scenario.html?new=auto&press=${d.id}:${key}:${v}&from=buttons&dev=${d.id}`),
  });
  render();
  Store.subscribe(() => { if (!UI.sheetOpen) render(); });
})();
