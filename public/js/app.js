/* Wiring: routing, rendering, clicks, swiping, uploads and schedule import. */
{
const s = W.state, V = W.views, $ = id => document.getElementById(id), view = $('view');
const calm = matchMedia('(prefers-reduced-motion:reduce)');

/* While a dialog is open only its own contents can be seen and tapped, so the toast moves in */
const placeToast = () => { const t = $('toast'); if (!t.hidden) (document.querySelector('dialog[open]') || document.body).append(t); };
const fillDialog = (id, html) => { const t = $('toast'); if ($(id).contains(t)) document.body.append(t); $(id).innerHTML = html; placeToast(); };
/* Toast, with optional undo. gone() runs once undo is no longer possible. */
let toastTimer, onGone;
const toast = (text, undo, gone) => {
  clearTimeout(toastTimer); onGone?.(); onGone = gone;
  const t = $('toast'); t.textContent = text; t.classList.toggle('undo', !!undo);
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { onGone = null; t.hidden = true; undo(); }; t.append(b); }
  t.hidden = false; placeToast();
  toastTimer = setTimeout(() => { t.hidden = true; onGone?.(); onGone = null; }, 5000);
};
W.onSaveError = e => toast(e?.code === 'quota_exceeded' ? 'Not saved: storage is full.' : e?.status ? `Not saved. ${e.message}` : 'Not saved. Check your connection and try again.');

/* Rendering */
const slide = (c, smooth) => {
  const r = view.querySelector(`[data-slot=${c}]`); if (!r) return;
  const i = [...r.children].findIndex(e => e.dataset.id === s.draft[c]);
  const wide = r.children[0].offsetWidth, left = Math.max(0, i) * wide, near = Math.abs(r.scrollLeft - left) < wide * 1.5;
  if (Math.abs(r.scrollLeft - left) < 2) return;
  r.moving = left; // until it arrives, or a finger takes over, what it passes on the way is not a choice
  r.scrollTo({ left, behavior: smooth && near && !calm.matches ? 'smooth' : 'instant' });
};
const paintDraft = () => {
  if (!$('hint')) return;
  const v = $('hint').contains(document.activeElement) && document.activeElement.dataset.v, html = V.hint();
  if ($('hint').innerHTML !== html) $('hint').innerHTML = html;
  if (v) $('hint').querySelector(`[data-v="${v}"]`)?.focus({ preventScroll: true });
  $('clash').textContent = V.clash();
  /* The piece on show switches to the original photo, so it stays sharp at full size */
  view.querySelectorAll('.rail>.cell').forEach(e => { if (s.draft[e.parentNode.dataset.slot] !== e.dataset.id) return; const i = e.querySelector('img'); if (i.dataset.full) { const big = new Image(), url = i.dataset.full; delete i.dataset.full; big.onload = () => { i.src = url; }; big.src = url; } });
  view.querySelector('[data-a=ask]')?.setAttribute('aria-pressed', s.turn?.occasion === 'ask');
  view.querySelectorAll('[data-a=occasion]').forEach(b => b.setAttribute('aria-pressed', s.turn?.occasion === b.dataset.v));
};
const paintSheet = () => { fillDialog('sheet', V.sheet()); W.showcase.mount(); };
const render = () => {
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + s.view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (!s.ready) { if (!$('pass')) view.innerHTML = '<p class="load">Loading…</p>'; return; }
  const f = document.activeElement, was = view.contains(f) && f.dataset.a && `[data-a="${f.dataset.a}"][data-v="${CSS.escape(f.dataset.v)}"]`;
  W.fixDraft();
  view.innerHTML = V[s.view]();
  paintDraft(); W.SLOTS.forEach(c => slide(c)); bindRails(); W.showcase.mount();
  if (was) view.querySelector(was)?.focus({ preventScroll: true });
};
let frame;
W.subscribe(keys => {
  if (keys.every(k => k === 'draft' || k === 'turn')) return paintDraft();
  cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { render(); if ($('sheet').open) paintSheet(); });
});

/* Swiping: whichever item rests in the centre of a row is the one chosen */
const bindRails = () => view.querySelectorAll('.rail').forEach(r => {
  let t; const c = r.dataset.slot;
  r.onscroll = () => { clearTimeout(t); t = setTimeout(() => {
    if (r.moving != null) { if (Math.abs(r.scrollLeft - r.moving) > 4) return r.scrollTo({ left: r.moving, behavior: 'instant' }); r.moving = null; return; }
    const e = r.isConnected && r.children[Math.round(r.scrollLeft / r.children[0].offsetWidth)];
    if (e && e.dataset.id !== s.draft[c]) W.set({ draft: { ...s.draft, [c]: e.dataset.id } });
  }, 110); };
  r.onpointerdown = r.ontouchstart = r.onwheel = () => { r.moving = null; };
  r.onkeydown = e => {
    const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!n) return; e.preventDefault();
    act.step(c + ':' + n);
  };
});
const choose = draft => { W.set({ draft }); W.SLOTS.forEach(c => slide(c, true)); };
addEventListener('resize', () => W.SLOTS.forEach(c => slide(c)));

const go = v => { if (location.hash === '#' + v) route(); else location.hash = v; };
const locked = k => { if (s.days[k]?.locked) toast('Unlock this day first'); return s.days[k]?.locked; };
let open = null;
const edit = patch => W.save('items', open, { ...s.items[open], ...patch });
const paintItem = () => { fillDialog('item', V.item(W.item(open))); };

/* Actions, named by data-a */
const act = {
  go, spin: () => W.showcase.toggle(), close: (_, e) => e.closest('dialog').close(),
  day: k => W.show(k),
  step(v) { const [c, n] = v.split(':'), l = W.items(c), i = l.findIndex(x => x.id === s.draft[c]); choose({ ...s.draft, [c]: l[(i + +n + l.length) % l.length].id }); },
  /* An occasion loads its first idea; the arrows step through up to six */
  occasion(v) {
    const t = { occasion: v, at: 0, ...W.options(v, s.day) };
    W.set({ turn: t }); if (t.options.length) choose(W.pick(t.options[0]));
  },
  ask() { $('ask-err').textContent = ''; $('ask').showModal(); $('look').select(); },
  look(v) { $('look').value = v; $('ask-form').requestSubmit(); },
  turn(n) {
    const t = s.turn, size = t.options.length, at = (t.at + +n + size) % size;
    W.set({ turn: { ...t, at } }); choose(W.pick(t.options[at]));
  },
  wear() {
    const k = s.day, old = s.days[k]; if (locked(k)) return;
    W.save('days', k, { ...W.record(s.draft), worn: false, locked: true });
    toast('Locked in for ' + W.dayName(k).replace(/^To/, 'to'), () => W.save('days', k, old || null));
  },
  unlock(k) { W.save('days', k, { ...s.days[k], locked: false }); W.show(k); },
  clear(k) { const d = s.days[k]; if (locked(k)) return; W.save('days', k, null); toast('Cleared', () => W.save('days', k, d)); },
  open(k) { W.show(k); paintSheet(); $('sheet').showModal(); },
  edit() { $('sheet').close(); go('today'); },
  month(n) { const [y, m] = s.month.split('-').map(Number); W.set({ month: W.key(new Date(y, m - 1 + +n, 1)).slice(0, 7) }); },
  item(id) { open = id; paintItem(); $('item').showModal(); $('item').focus(); },
  async move(v) { rename(); edit({ category: v }); paintItem(); },
  good(v) { rename(); const on = W.meta(W.item(open)).occasions, next = on.includes(v) ? on.filter(o => o !== v) : [...on, v]; if (next.length) { edit({ occasions: next }); paintItem(); } },
  delete(id) {
    const i = s.items[id]; open = null; $('item').close(); W.save('items', id, null);
    W.set({ turn: null }); // ideas may have included it
    const n = Object.entries(s.days).filter(([k, d]) => k >= W.today() && W.SLOTS.some(c => d[c] === id)).length;
    toast(n ? `Deleted. ${n} planned day${n === 1 ? '' : 's'} used it.` : 'Deleted', () => W.save('items', id, i), () => W.dropPhoto(i));
  },
  async backup() {
    const name = `wardrobe-backup-${W.today()}.json`;
    try {
      const file = await W.makeBackup((n, all) => toast(`Reading photo ${n} of ${all}…`));
      if (window.claude?.use) {
        const d = await claude.use('downloads'); if (!d) return toast('Backing up isn’t available here. Open the app in a browser.');
        await d.save({ filename: name, data: file });
      } else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
      toast('Backup saved');
    } catch (e) { toast(e?.code === 'declined' ? 'Backup cancelled' : e?.message || 'Backup failed. Try again.'); }
  },
  async install() { const p = W.installer; W.installer = null; p.prompt(); await p.userChoice; W.set({ view: s.view }); },
  import() { readPaste(); $('import').showModal(); },
  async brief() {
    const text = W.brief(s.month);
    try { await navigator.clipboard.writeText(text); toast('Copied'); }
    catch { $('brief-text').hidden = false; $('brief-text').value = text; $('brief-text').select(); }
  },
};
const rename = () => {
  const n = $('rename')?.value.trim(), i = s.items[open]; if (!i || !n || n === i.name) return;
  if (W.own(i.category).some(x => x.id !== open && W.plain(x.name) === W.plain(n))) return toast('Name not changed: another item already has it');
  edit({ name: n });
};
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', placeToast));
$('item').addEventListener('close', () => { rename(); open = null; });
addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b) return act[b.dataset.a](b.dataset.v, b);
  if (e.target.id === 'item' || e.target.id === 'sheet') e.target.close();
});

/* Stylist: describe a look, get outfits from your own clothes, step through them like any ideas */
$('ask-form').onsubmit = async e => {
  e.preventDefault();
  const look = $('look').value.trim(), go = $('ask-go'), day = s.day; if (!look || go.disabled) return;
  go.disabled = true; go.textContent = 'Choosing…'; $('ask-err').textContent = '';
  try {
    const r = await W.store.stylist(look), options = r.options.filter(o => W.SLOTS.every(c => s.items[o[c]]));
    if (!options.length) throw new Error('Your clothes changed meanwhile. Ask again.');
    if (!$('ask').open || s.day !== day) return; // closed while it was thinking
    $('ask').close(); W.set({ turn: { occasion: 'ask', at: 0, options, note: r.note } }); choose(W.pick(options[0]));
  } catch (err) { $('ask-err').textContent = err instanceof TypeError ? 'You need a connection to ask for a look.' : err.message; }
  finally { go.disabled = false; go.textContent = 'Find outfits'; }
};

/* Uploads: choosing the photos is the only step. File name = item name. */
const upload = async (cat, files) => {
  const used = new Set(W.own().map(i => W.plain(i.name))), failed = [];
  W.set({ upload: { cat, done: 0, total: files.length } });
  for (const [n, file] of files.entries()) {
    try {
      const base = file.name.replace(/\.\w+$/, '').replace(/_+/g, ' ').trim().slice(0, 54) || 'Photo';
      /* Items added before originals were kept have no preview: the same file name repairs them */
      const old = W.own(cat).find(i => !i.preview && W.plain(i.name) === W.plain(base));
      let name = base, k = 2; if (!old) while (used.has(W.plain(name))) name = `${base} ${k++}`;
      used.add(W.plain(name));
      const photo = await W.storePhoto(file);
      const ok = await W.save('items', old?.id || W.uid('i'), { added: Date.now(), ...(old ? s.items[old.id] : { category: cat, name }), ...photo });
      if (ok) W.dropPhoto(old);
      if (!ok) failed.push(file.name);
    } catch { failed.push(file.name); }
    W.set({ upload: { cat, done: n + 1, total: files.length } });
  }
  W.set({ upload: null });
  if (failed.length) toast(`${failed.length} not added: ${failed.slice(0, 2).join(', ')}${failed.length > 2 ? '…' : ''}`);
};
addEventListener('change', async e => {
  const t = e.target; if (t.type !== 'file' || !t.files.length) return;
  const files = [...t.files];
  if (t.dataset.cat) return upload(t.dataset.cat, files);
  if (t.id === 'restore') {
    try {
      const r = await W.restoreBackup(files[0], (n, all) => toast(`Restoring ${n} of ${all}…`));
      return toast(r.failed ? `${r.failed} not restored. ${r.reason || 'Choose the same file again to finish.'}` : r.items || r.days ? `Restored ${r.items} item${r.items === 1 ? '' : 's'} and ${r.days} planned day${r.days === 1 ? '' : 's'}` : 'Everything in that backup is already here');
    } catch (err) { return toast(err.message); }
  }
  const id = open, old = s.items[id];
  try {
    if (await W.save('items', id, { ...s.items[id], ...await W.storePhoto(files[0]) })) W.dropPhoto(old);
    if (open === id) paintItem();
  } catch { toast('That photo could not be added'); }
});

/* Schedule import: the report updates as you paste, one tap saves every day */
let parsed = null;
const readPaste = () => {
  const text = $('paste').value.trim(); parsed = text ? W.parseSchedule(text, $('relock').checked) : null;
  const n = Object.keys(parsed?.days || {}).length;
  $('report').innerHTML = parsed ? V.report(parsed, $('relock').checked) : '';
  $('relock-row').hidden = !parsed?.locked?.length;
  $('import-go').textContent = n ? `Import ${n} day${n === 1 ? '' : 's'}` : 'Import'; $('import-go').disabled = !n;
};
$('paste').oninput = $('relock').onchange = readPaste;
$('import-form').onsubmit = async e => {
  e.preventDefault(); if ($('import-go').disabled) return;
  const { days } = parsed, ks = Object.keys(days).sort(), old = Object.fromEntries(ks.map(k => [k, s.days[k] || null]));
  const jobs = ks.map(k => W.save('days', k, days[k]));
  $('import').close(); W.set({ month: ks[0].slice(0, 7) }); toast('Saving…');
  const done = (await Promise.all(jobs)).filter(Boolean).length;
  if (done < ks.length) return toast(`Saved ${done} of ${ks.length} days. Import again to finish.`);
  $('paste').value = ''; $('relock').checked = false;
  toast(`Imported ${done} day${done === 1 ? '' : 's'}`, () => ks.forEach(k => W.save('days', k, old[k])));
};

/* Passcode, asked only on your own site */
W.askPasscode = (isNew, error) => new Promise(ok => {
  view.innerHTML = V.passcode(isNew, error); $('passcode').focus();
  $('pass').onsubmit = e => { e.preventDefault(); const v = $('passcode').value; view.innerHTML = '<p class="load">Opening…</p>'; ok(v); };
});

/* Routing and start */
const route = () => { const v = location.hash.slice(1); W.set({ view: ['wardrobe', 'month'].includes(v) ? v : 'today' }); scrollTo(0, 0); };
addEventListener('hashchange', route);
document.querySelector('nav a[href="#today"]').addEventListener('click', () => W.show(W.today())); // the tab always opens on today
/* Left open overnight: move on to the new day */
let lastToday = W.today();
document.addEventListener('visibilitychange', () => {
  const t = W.today(); if (document.hidden || t === lastToday) return;
  if (s.month === lastToday.slice(0, 7)) W.set({ month: t.slice(0, 7) });
  if (s.day === lastToday) W.show(t); else W.set({ day: s.day });
  lastToday = t;
});
const note = t => { $('notice').textContent = t; $('notice').hidden = !t; };
W.onLost = () => note('Connection lost. Reload the page before making more changes.');
const start = kept => {
  if (kept?.draft) { Object.assign(s, { draft: kept.draft, day: kept.day, month: kept.month }); $('paste').value = kept.paste || ''; }
  route();
  const slow = setTimeout(() => { if (!$('pass')) note("Your clothes can't be reached yet. Still trying."); }, 10000);
  W.connect().then(() => { note(W.store.label); if (!kept?.draft) W.show(s.day); if (W.store.canUpload) W.measureOld(); }, () => note('Your clothes could not be opened. Reload the page to try again.')).finally(() => clearTimeout(slow));
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ draft: s.draft, day: s.day, month: s.month, paste: $('paste').value }));
hot?.ready ? hot.ready(start) : start(hot?.data);
}
