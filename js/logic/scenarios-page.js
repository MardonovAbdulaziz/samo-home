/* VARIANT "logic" — Scenarios page (fork of js/pages/scenarios.js). Differences: “+” opens the builder at once
   (How it starts is its first step), and a Buttons section: every wall switch that reports presses gets one card
   that opens buttons.html — one key at a time, three presses, instead of a long list.
   Original notes — Scenarios page, the second tab:
   1. Tap to run — tiles like device tiles: tap opens the scene, the round ▶ runs it.
   2. Automatic — cards that say in one short sentence what happens (first start + 'or N more', two actions + 'and N more'), with a switch and what happened last time.
   Nothing yet → the app's empty state (Figma "No devices yet", IR remote). "Turn off all" lives on Home. */
(() => {
  UI.mount({ variant: 'ambient', panel: true });
  const esc = UI.esc;
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    const d = new Date(t), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
    return new Date().toDateString() === d.toDateString() ? `today ${hm}` : `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}, ${hm}`;
  };
  function lastLine(s) {
    const l = (s.log || [])[0];
    if (s.on === false) return '<span class="scn-last">Paused</span>';
    if (!l) return '';   // nothing to say before the first run
    if (!l.ok) return `<span class="scn-last warn">${icon('round-info', 'icon')}${esc(l.text || 'Didn’t finish')} · ${ago(l.at)}</span>`;
    return `<span class="scn-last">Ran ${ago(l.at)}${l.cause ? ` · ${esc(l.cause)}` : ''}</span>`;
  }
  function autoCard(s) {
    return `<div class="scn-card ${s.on === false ? 'paused' : ''}" data-key="sa-${s.id}">
      <button class="scn-card-main" data-action="scn-open" data-id="${s.id}">
        <span class="scn-ic">${Scenarios.ic(s.icon, 'icon')}</span>
        <span class="scn-txt"><b>${esc(s.name)}</b><span class="scn-sent">${esc(Scenarios.summary(s))}</span>${lastLine(s)}</span>
      </button>
      <button class="switch" role="switch" aria-checked="${s.on !== false}" data-action="toggle" data-id="${s.id}" aria-label="${s.on === false ? 'Turn on' : 'Pause'} ${esc(s.name)}"></button>
    </div>`;
  }

  /** a wall switch: its keys drawn small, and how many of its presses do something */
  function buttonCard(d) {
    const keys = Scenarios.keysOf(d), pr = Scenarios.pressesOf(d), total = keys.length * pr.length, remote = Scenarios.isRemote(d);
    const set = keys.reduce((n, t, ch) => n + pr.filter((p) => Scenarios.pressUsers(d.id, ch, p[0]).length).length, 0);
    const drawn = remote ? Devices[d.type].PRESETS.find((p) => p.id === d.preset) : null, nk = drawn && drawn.both ? keys.length - 1 : keys.length;
    return `<div class="scn-card" data-key="sb-${d.id}"><button class="scn-card-main" data-action="buttons" data-id="${d.id}">
        <span class="lg-plate lg-plate-mini ${drawn && /round|knob|sos/.test(drawn.shape) ? 'is-round' : ''} ${drawn && drawn.shape === 'grid' ? 'is-grid' : ''}" style="--n:${drawn && drawn.shape === 'grid' ? 2 : nk}" aria-hidden="true">${Array.from({ length: nk }, () => '<i class="lg-key"></i>').join('')}</span>
        <span class="scn-txt"><b>${esc(d.name.replace(/ [rs]$/, ''))}</b><span class="scn-sent">${nk > 1 ? `${nk} buttons · ` : ''}${set ? `${set} of ${total} presses do something` : 'Choose what each press does'}</span></span>
      </button>${icon('chevron-right', 'chev')}</div>`;
  }
  function render() {
    const L = Scenarios.list().filter((s) => !s.sys), scenes = L.filter((s) => s.manual), autos = L.filter((s) => !s.manual);
    let h = `<header class="home-header"><h1 class="scn-h1">Scenarios</h1>
        <button class="icon-btn" data-action="plus" aria-label="New scenario">${icon('plus')}</button></header>`;
    if (!L.length) h += `<div class="ir-empty scn-empty-state" data-key="empty"><h2>No scenarios yet</h2><p>Make several devices work together — with one tap, or by themselves at a time or when a sensor notices something.</p>
      <button class="btn btn-opposite btn-block" data-action="new">${icon('plus')}New scenario</button></div>`;
    if (scenes.length) h += `<div class="section-title">Tap to run</div><div class="tile-grid">${scenes.map(Scenarios.tileHTML).join('')}</div>`;
    if (autos.length) h += `<div class="section-title">Automatic</div><div class="scn-cards">${autos.map(autoCard).join('')}</div>`;
    const sw = Store.state.devices.filter((d) => Scenarios.hasButtons(d));
    if (sw.length) h += `<div class="section-title">Buttons</div><div class="scn-cards">${sw.map(buttonCard).join('')}</div>`;
    UI.patch(UI.screen, h);
    UI.screen.classList.add('with-tabbar');
    const panel = document.getElementById('protoPanel');
    if (panel) UI.patch(panel, protoPanel());
  }

  /* Desktop test panel */
  function protoPanel() {
    const sw = Store.state.devices.filter((d) => Scenarios.hasButtons(d));
    return `<div class="pp-title">Scenarios prototype</div>
      <p class="pp-note">Not part of the app. Sensor events (door opens, motion, leak…) are on each device page’s test panel — automations run there too. Sunrise ${Scenarios.SUN.sunrise} · sunset ${Scenarios.SUN.sunset} (Tashkent).</p>
      ${sw.map((d) => Scenarios.keysOf(d).map((t, ch) => `<div class="pp-group">${esc(d.name)} · ${esc(t)}</div><div class="pp-row">${Scenarios.pressesOf(d).map((p) => `<button class="pp-btn" data-action="pp-press" data-id="${d.id}" data-ch="${ch}" data-v="${p[0]}">${p[1]}</button>`).join('')}</div>`).join('')).join('')}`;
  }

  // Tab bar (same as home)
  const tb = document.createElement('nav');
  tb.className = 'tabbar';
  tb.innerHTML = `<button class="ai" data-action="soon" aria-label="Assistant">${icon('ai-stars')}</button>
    <div class="tabs"><a class="tab" href="index.html">${icon('tab-home')}My Home</a>
    <a class="tab on" href="scenarios.html" aria-current="page">${icon('tab-scenarios')}Scenarios</a>
    <button class="tab" data-action="soon">${icon('tab-more')}More</button></div>`;
  UI.phone.appendChild(tb);

  UI.on({
    'scene-run': ({ id }) => { const s = Scenarios.get(id); if (!s) return; if (!s.do.length) { UI.go(`scenario.html?id=${id}`); return; } Scenarios.tapScene(id, render); },
    'scn-open': ({ id }) => UI.go(`scenario.html?id=${id}`),
    new: () => UI.go('scenario.html?new=1'),
    plus: () => UI.go('scenario.html?new=1'),   // doc: tap + — How it starts is the builder's first step
    buttons: ({ id }) => UI.go(Scenarios.isRemote(Store.device(id)) ? `device.html?id=${id}` : `buttons.html?id=${id}`),   // a remote's own page IS its buttons page
    'pp-press': ({ id, ch, v }) => { const d = Store.device(id); if (Devices[d.type].press) { UI.toast(Devices[d.type].press(d, +ch, v)); Store.save(); return; } d.events.unshift({ action: v, ch: +ch, t: Date.now() }); d.events.length = Math.min(d.events.length, 20); Store.save(); UI.toast(`${d.channels[+ch].name}: ${v}`); },
    toggle: ({ id }) => { const s = Scenarios.get(id); if (!s) return; s.on = s.on === false; Store.save(); render(); UI.toast(s.on ? `${s.name} is on` : `${s.name} is paused`); },
    soon: () => UI.toast('Coming soon'),
  });

  render();
  Store.subscribe(() => render());
  startDeviceClock(() => {});
  setInterval(render, 30000);   // "5 min ago" stays true
})();
