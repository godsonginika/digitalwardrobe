/* Each view is a function from state to HTML. Clicks are handled in app.js by data-a. */
{
const s = W.state;
const esc = W.esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const fmt = (k, o) => W.date(k).toLocaleDateString('en-GB', o);
const dayName = W.dayName = k => k === W.today() ? 'Today' : k === W.shift(W.today(), 1) ? 'Tomorrow' : fmt(k, { weekday: 'short', day: 'numeric', month: 'short' });
const btn = (a, label, cls = '', v = '', more = '') => `<button type="button" class="${cls}" data-a="${a}" data-v="${esc(v)}" ${more}>${label}</button>`;
const ONE = { top: 'top', bottom: 'bottom', shoes: 'shoes' };
const gone = (o, c) => `<span class="gone">${o.names?.[c] ? esc(o.names[c]) + ' isn’t in your clothes' : 'Deleted'}</span>`;

const cell = (i, inner) => `<div class="cell" style="background:${W.tone(i)}">${W.behind(i)}${inner || ''}</div>`;
const flat = o => `<div class="stage"><div class="fit">${W.SLOTS.map(c => { const i = W.piece(o, c); return i ? cell(i, `<img src="${esc(W.src(i, true))}" alt="${esc(i.name)}" style="${W.closeUp(i)}">`) : `<div class="cell">${gone(o, c)}</div>`; }).join('')}</div></div>`;
/* Locked: each piece is a shadow, darker slices for thickness, the photo, then the same behind */
const card = o => `<div class="stage show" tabindex="0" role="group" aria-label="Locked outfit in 3D. Drag or use the arrow keys to turn it.">
  <div class="card3d"><div class="fit bands">${W.SLOTS.map(c => `<div class="cell" style="background:${W.panel(W.piece(o, c))}"></div>`).join('')}</div><div class="fit">${W.SLOTS.map(c => { const i = W.piece(o, c); if (!i) return gone(o, c);
    const img = (cls, alt = '', full) => `<img class="${cls}" src="${esc(W.src(i, full))}" alt="${alt}" style="${W.closeUp(i, true)}" draggable="false">`;
    return `<div class="lay">${img('cast')}${img('s1')}${img('s2')}${img('s3')}${img('face', esc(i.name), true)}${img('cast b0')}${img('b1')}${img('b2')}</div>`; }).join('')}</div></div></div>`;
const spin = () => btn('spin', 'Spin', '', '', `aria-pressed="${W.showcase.spinning()}"`);
/* One full-size slide per item, so a swipe turns the page. Slides load as they come near. */
const rails = () => `<div class="stage"><div class="fit">${W.SLOTS.map(c => `<div class="row"><div class="rail" data-slot="${c}" tabindex="0" role="group" aria-label="${W.CATS[c]}, swipe to change">${W.items(c).map(i => `<div class="cell" data-id="${esc(i.id)}" style="background:${W.tone(i)}">${W.behind(i)}<img src="${esc(W.src(i))}" data-full="${esc(W.src(i, true))}" alt="${esc(i.name)}" style="${W.closeUp(i)}" loading="lazy" draggable="false"></div>`).join('')}</div>${[-1, 1].map(n => btn('step', n < 0 ? '‹' : '›', 'round edge', c + ':' + n, `aria-label="${n < 0 ? 'Previous' : 'Next'} ${ONE[c]}"`)).join('')}</div>`).join('')}</div></div>`;

const V = W.views = {
  passcode: (isNew, error) => `<form class="pass" id="pass"><h2>${isNew ? 'Choose a passcode' : 'Enter your passcode'}</h2>
    <p class="note">${isNew ? 'You’ll use it on each device. At least 6 characters.' : 'It’s the one you chose when you set this up.'}</p>
    <input id="passcode" type="password" minlength="6" maxlength="100" required aria-label="Passcode" autocomplete="${isNew ? 'new' : 'current'}-password">
    ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}<button class="main">${isNew ? 'Save passcode' : 'Open'}</button></form>`,
  today() {
    const k = s.day, p = s.days[k], head = `<div class="bar">${btn('day', '‹', 'round', W.shift(k, -1), 'aria-label="Previous day"')}<h2>${dayName(k)}</h2>${btn('day', '›', 'round', W.shift(k, 1), 'aria-label="Next day"')}</div>`;
    const page = (stage, controls) => `<div class="today">${head}${stage}<div class="controls">${controls}</div></div>`;
    if (p?.locked) return page(card(p), `<div class="acts">${spin()}${btn('unlock', 'Unlock', '', k)}</div>`);
    if (!W.complete()) { const need = W.SLOTS.filter(c => !W.items(c).length).map(c => W.CATS[c].toLowerCase());
      return page(`<div class="stage"><p class="empty">Add ${need.length > 1 ? need.slice(0, -1).join(', ') + ' and ' + need.at(-1) : need[0]} to start</p></div>`, `<div class="acts">${btn('go', 'Add photos', 'main', 'wardrobe')}</div>`); }
    return page(rails(), `<p class="note lead" id="lead">Get ideas for</p>
      <div class="seg" role="group" aria-labelledby="lead">${Object.entries(W.OCCASIONS).map(([v, l]) => btn('occasion', l, '', v, `aria-pressed="${s.turn?.occasion === v}"`)).join('')}${W.store?.stylist ? btn('ask', 'Ask', '', '', 'aria-haspopup="dialog"') : ''}</div>
      <div class="acts"><div id="hint" aria-live="polite"></div>${btn('wear', `Wear ${{ Today: 'today', Tomorrow: 'tomorrow' }[dayName(k)] || dayName(k)}`, 'main')}${p ? btn('clear', 'Clear', '', k) : ''}</div>
      <p class="note" id="clash" role="status"></p>`);
  },
  hint() {
    const t = s.turn; if (!t?.options.length) return '';
    return `<div class="bar">${btn('turn', '‹', 'round', -1, 'aria-label="Previous idea"')}<b>Idea ${t.at + 1} of ${t.options.length}</b>${btn('turn', '›', 'round', 1, 'aria-label="Next idea"')}</div>`;
  },
  clash() {
    const c = W.check(s.draft), t = s.turn, o = t?.occasion === 'ask' && t.options[t.at];
    if (o && W.same(o, s.draft)) return [o.why, !t.at && t.note].filter(Boolean).join(' ');
    return s.turn?.reason || (c.length ? 'Clash: ' + c.map(x => x.text).join('; ') : '');
  },

  wardrobe() {
    const up = s.upload;
    return W.SLOTS.map(c => `<section class="shelf"><h2>${W.CATS[c]}</h2><div class="grid">
      ${!W.store?.canUpload ? '' : up ? `<span class="plus busy">${up.cat === c ? `${up.done} of ${up.total}` : ''}</span>` : `<label class="plus" for="up-${c}"><input id="up-${c}" type="file" accept="image/*" multiple data-cat="${c}" aria-label="Add ${ONE[c]} photos">+</label>`}
      ${W.items(c).map(i => btn('item', `<img src="${esc(W.src(i))}" alt="" loading="lazy">`, 'tile', i.id, `style="background:${W.backdrop(i)}" aria-label="${esc(i.name)}"`)).join('')}</div></section>`).join('')
      + `<div class="acts foot">${W.installer ? btn('install', 'Install app', 'main') : ''}${W.own().length ? btn('backup', 'Back up') : ''}${W.store?.canUpload ? '<label class="btn" for="restore"><input id="restore" type="file" accept=".json,application/json">Restore a backup</label>' : ''}</div><p class="note" style="text-align:center">Version 6</p>`;
  },
  item(i) {
    const on = W.meta(i).occasions, seg = (label, list) => `<div class="seg" role="group" aria-label="${label}">${list}</div>`;
    return `<div class="bar"><input id="rename" type="text" maxlength="60" aria-label="Name" value="${esc(i.name)}">${btn('close', '×', 'round', '', 'aria-label="Close"')}</div>
      <img class="big" style="background:${W.backdrop(i)}" src="${esc(W.src(i, true))}" alt="">
      ${seg('Kind', Object.entries(W.CATS).map(([v, l]) => btn('move', l, '', v, `aria-pressed="${i.category === v}"`)).join(''))}
      ${seg('Good for', Object.entries(W.OCCASIONS).map(([v, l]) => btn('good', l, '', v, `aria-pressed="${on.includes(v)}"`)).join(''))}
      <div class="acts">${W.store?.canUpload ? '<label class="btn" for="swap"><input id="swap" type="file" accept="image/*">Replace photo</label>' : ''}${btn('delete', 'Delete', '', i.id)}</div>`;
  },

  month() {
    const ks = W.monthDays(s.month), now = W.today(), lead = (W.date(ks[0]).getDay() + 6) % 7, part = k => s.days[k] && W.SLOTS.some(c => !W.piece(s.days[k], c));
    return `<div class="one"><div class="bar">${btn('month', '‹', 'round', -1, 'aria-label="Previous month"')}<h2>${fmt(ks[0], { month: 'long', year: 'numeric' })}</h2>${btn('month', '›', 'round', 1, 'aria-label="Next month"')}</div>
      <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}${'<i></i>'.repeat(lead)}${ks.map(k => btn('open', `${W.date(k).getDate()}<i></i>`, `${s.days[k] ? 'has' : ''} ${part(k) ? 'part' : ''} ${k === now ? 'now' : ''}`, k,
        `aria-label="${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}, ${s.days[k] ? 'planned' : 'nothing planned'}"`)).join('')}</div>
      ${ks.some(part) ? '<p class="note">Hollow dots have a piece that isn’t in your clothes.</p>' : ''}
      <div class="acts">${btn('import', 'Import schedule')}</div></div>`;
  },
  sheet() {
    const k = s.day, p = s.days[k];
    return `<div class="bar"><h2>${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>${btn('close', '×', 'round', '', 'aria-label="Close"')}</div>
      ${p ? (p.locked ? card(p) : flat(p)) : ''}
      <div class="acts">${!p ? btn('edit', 'Choose outfit', 'main') : p.locked ? spin() + btn('unlock', 'Unlock', '', k) : btn('edit', 'Change', 'main') + btn('clear', 'Clear', '', k)}</div>`;
  },
  report(r, replace) {
    if (r.error) return `<p class="err">${esc(r.error)}</p>`;
    const over = Object.keys(r.days).filter(k => s.days[k]).length, list = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, days = n => `${n} day${n === 1 ? '' : 's'}`;
    return (over ? `<p class="note">Replaces ${days(over)} you already planned.</p>` : '')
      + (r.locked.length && !replace ? `<p class="note">Keeps ${days(r.locked.length)} you locked.</p>` : '')
      + (r.missing.length ? `<div><b>Not in your clothes yet</b>${list(r.missing.map(m => m.name))}<p class="note">You can import anyway. They fill in once an item has that name.</p></div>` : '')
      + (r.skipped.length ? `<div><b>Skipped</b>${list(r.skipped)}</div>` : '');
  },
};
}
