'use strict';
/* Статистика на телефоне. Работает без интернета: все данные берутся из справочника,
   который приложение на Mac выдаёт для телефона (вкладка «Данные» → «📱 Телефон»). */

const ST = { mode: 'fish', fish: '', cat: '', brand: '', lure: '', openYears: new Set(), openDays: new Set(),
             rows: null, src: null, byId: null, bound: false };

const fmtNum = n => Number(n).toLocaleString('ru-RU');
const dRu = iso => iso.split('-').reverse().join('.');
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const plural = (n, a, b, c) => { const k = n % 100, j = n % 10; return (k > 10 && k < 20) ? c : j === 1 ? a : (j > 1 && j < 5) ? b : c; };
const lt = r => r.brand + ' — ' + r.model;
const capCatch = r => dRu(r.date) + ' · ' + r.water + (r.spot ? ', ' + r.spot : '') + ' · ' + lt(r);
const capLure = r => lt(r) + (r.cat ? ' · ' + r.cat : '') + (r.type ? ' · ' + r.type : '');
const byWt = (a, b) => (b.wt || 0) - (a.wt || 0);
const dayLabel = iso => { const [y, m, d] = iso.split('-').map(Number); return d + ' ' + MONTHS_GEN[m - 1] + ', ' + WEEKDAYS[new Date(y, m - 1, d).getDay()]; };
const fishCount = list => list.reduce((s, r) => s + (r.qty || 1), 0);

function statsRows() {
  if (!catalog || !catalog.stats || !Array.isArray(catalog.stats.rows)) return null;
  if (ST.src === catalog && ST.rows) return ST.rows;
  const lm = new Map(catalog.lures.map(l => [lureKey(l), l]));
  const notes = catalog.stats.notes || {}, lth = catalog.lure_thumbs || {}, cth = catalog.catch_thumbs || {};
  ST.rows = catalog.stats.rows.map(a => {
    const key = a[6] + '|' + a[7], l = lm.get(key) || {};
    return { id: a[0], tid: a[1], date: a[2], water: a[3], spot: a[4], cond: a[5], brand: a[6], model: a[7], fish: a[8],
             qty: a[9], wt: a[10] || 0, cat: l.category || '', type: l.type || '', note: notes[a[1]] || '',
             cth: cth[a[0]] || '', lth: lth[key] || '' };
  });
  ST.src = catalog; ST.byId = new Map(ST.rows.map(r => [r.id, r]));
  return ST.rows;
}

/* ------------------------------ карточки ------------------------------ */
function kpiHtml(list) {
  const best = list.reduce((m, r) => Math.max(m, r.wt || 0), 0);
  const trips = new Set(list.map(r => r.tid)).size;
  return `<div class="kpis">
    <div><b>${fmtNum(fishCount(list))}</b><span>${plural(fishCount(list), 'рыба', 'рыбы', 'рыб')}</span></div>
    <div><b>${fmtNum(trips)}</b><span>${plural(trips, 'выезд', 'выезда', 'выездов')}</span></div>
    <div><b>${best ? fmtNum(best) + ' г' : '—'}</b><span>рекорд</span></div></div>`;
}
function topCard(title, list) {
  const weighed = list.filter(r => r.wt);
  const top = weighed.slice().sort((a, b) => b.wt - a.wt || b.date.localeCompare(a.date)).slice(0, 10);
  if (!top.length) return `<div class="card"><h3>🏆 ${esc(title)}</h3><p class="hint">Вес пока не указан ни у одной записи.</p></div>`;
  return `<div class="card"><h3>🏆 ${esc(title)}</h3><p class="hint">Вес указан у ${fmtNum(weighed.length)} из ${fmtNum(list.length)} записей</p>`
    + top.map((r, i) => `<button class="srow" data-cid="${r.id}"><span class="rk">${String(i + 1).padStart(2, '0')}</span>
        <span class="sr-tx"><span class="l1"><b>${fmtNum(r.wt)} г</b> · ${esc(r.fish)}</span><small>${esc(dRu(r.date))} · ${esc(r.water)}${r.spot ? ', ' + esc(r.spot) : ''} · ${esc(lt(r))}</small></span></button>`).join('')
    + '</div>';
}
function recordsCard(scopeText, list, showLure) {
  const by = new Map();
  list.forEach(r => { let s = by.get(r.fish); if (!s) by.set(r.fish, s = { name: r.fish, qty: 0, best: null }); s.qty += r.qty || 1; if (r.wt && (!s.best || r.wt > s.best.wt)) s.best = r; });
  const arr = [...by.values()].sort((a, b) => ((b.best ? b.best.wt : -1) - (a.best ? a.best.wt : -1)) || (b.qty - a.qty) || a.name.localeCompare(b.name, 'ru'));
  if (!arr.length) return '';
  return `<div class="card"><h3>🎣 Рекорды по видам рыбы</h3><p class="hint">Самая крупная рыба каждого вида, пойманная ${esc(scopeText)}</p>`
    + arr.map((s, i) => {
      const b = s.best;
      const where = b ? `${esc(dRu(b.date))}, ${esc(b.water)}${showLure ? ' · на ' + esc(lt(b)) : ''}` : '';
      return `<button class="srow" ${b ? `data-cid="${b.id}"` : 'disabled'}><span class="rk">${String(i + 1).padStart(2, '0')}</span>
        <span class="sr-tx"><span class="l1"><b>${esc(s.name)}</b> · поймано ${fmtNum(s.qty)} шт.</span><small>${b ? where : 'вес не указан'}</small></span>
        <span class="sr-val">${b ? fmtNum(b.wt) + ' г' : '—'}</span></button>`;
    }).join('') + '</div>';
}

/* ------------------------------ экраны ------------------------------ */
function renderStats() {
  const root = $('#statsRoot'), R = statsRows();
  if (!R) {
    root.innerHTML = `<div class="card warn"><b>Статистики на телефоне пока нет</b>
      <p class="hint">Она приходит вместе со справочником. На Mac: «Добавить улов» → «Данные» → «📱 Телефон» → скопируй справочник, а здесь («Ещё») нажми «Вставить из буфера».</p></div>`;
    return;
  }
  root.innerHTML = `<div class="seg2" id="stMode">${[['fish', 'Рыба'], ['lure', 'Приманка'], ['log', 'Журнал']]
    .map(([k, t]) => `<button data-m="${k}" class="${ST.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div><div id="stBody"></div>`;
  if (ST.mode === 'fish') fishView(); else if (ST.mode === 'lure') lureView(); else logView();
}

function fishView() {
  const R = statsRows(), counts = new Map();
  R.forEach(r => counts.set(r.fish, (counts.get(r.fish) || 0) + (r.qty || 1)));
  const names = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  if (!ST.fish || !counts.has(ST.fish)) ST.fish = names[0] || '';
  const list = R.filter(r => r.fish === ST.fish);
  $('#stBody').innerHTML = `<div class="chips">${names.map(n => `<button class="chip${n === ST.fish ? ' on' : ''}" data-fish="${esc(n)}">${esc(n)}</button>`).join('')}</div>`
    + kpiHtml(list) + topCard('10 самых крупных · ' + ST.fish, list);
}

function lureView() {
  const R = statsRows(), lures = catalog.lures;
  const cats = [...new Set(lures.map(l => l.category))].sort(byRu);
  const brandsAll = [...new Set(lures.filter(l => !ST.cat || l.category === ST.cat).map(l => l.brand))].sort(byRu);
  if (ST.brand && !brandsAll.includes(ST.brand)) { ST.brand = ''; ST.lure = ''; }
  const lureList = lures.filter(l => (!ST.cat || l.category === ST.cat) && (!ST.brand || l.brand === ST.brand)).sort((a, b) => byRu(lureLabel(a), lureLabel(b)));
  if (ST.lure && !lureList.some(l => lureKey(l) === ST.lure)) ST.lure = '';
  const opt = (v, t, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(t)}</option>`;
  let list, title, scope, showLure = true, head = '';
  if (ST.lure) {
    list = R.filter(r => r.brand + '|' + r.model === ST.lure);
    const l = lures.find(x => lureKey(x) === ST.lure), th = (catalog.lure_thumbs || {})[ST.lure];
    title = '10 самых крупных · ' + lureLabel(l); scope = 'на эту приманку'; showLure = false;
    head = `<div class="card lure-head">${th ? `<img src="${th}" alt="" data-cap="${esc(lureLabel(l) + ' · ' + l.category + ' · ' + l.type)}">` : '<span class="lh-ph">🎣</span>'}
      <div><b>${esc(l.brand)}</b><div>${esc(l.model)}</div><small>${esc(l.category)} · ${esc(l.type)}</small></div></div>`;
  } else if (ST.brand) { list = R.filter(r => r.brand === ST.brand && (!ST.cat || r.cat === ST.cat)); title = '10 самых крупных · бренд ' + ST.brand; scope = 'на приманки бренда «' + ST.brand + '»'; }
  else if (ST.cat) { list = R.filter(r => r.cat === ST.cat); title = '10 самых крупных · категория ' + ST.cat; scope = 'на приманки категории «' + ST.cat + '»'; }
  else { list = R; title = '10 самых крупных · все приманки'; scope = 'на любые приманки'; }
  $('#stBody').innerHTML = `<div class="card filters">
      <label>Категория<select id="stCat"><option value="">Все категории</option>${cats.map(c => opt(c, c, c === ST.cat)).join('')}</select></label>
      <label>Бренд<select id="stBrand"><option value="">Все бренды</option>${brandsAll.map(b => opt(b, b, b === ST.brand)).join('')}</select></label>
      <label>Приманка<select id="stLure"><option value="">Все приманки</option>${lureList.slice(0, 400).map(l => opt(lureKey(l), l.model, lureKey(l) === ST.lure)).join('')}</select></label></div>`
    + head + kpiHtml(list) + topCard(title, list) + recordsCard(scope, list, showLure);
}

function trip_html(listRows) {
  const t = listRows[0], fish = fishCount(listRows);
  return `<div class="trip"><div class="trip-head"><span>${esc(t.water)}${t.spot ? ', ' + esc(t.spot) : ''} · ${esc(t.cond)}</span><span class="tf">${fish} ${plural(fish, 'рыба', 'рыбы', 'рыб')}</span></div>
    ${t.note ? `<div class="trip-note">${esc(t.note)}</div>` : ''}
    ${listRows.slice().sort(byWt).map(r => `<button class="srow" data-cid="${r.id}"><span class="sr-th">${(r.cth || r.lth) ? `<img src="${r.cth || r.lth}" alt="">` : '🐟'}</span>
      <span class="sr-tx"><b>${esc(r.fish)} ×${r.qty}${r.wt ? ' · ' + fmtNum(r.wt) + ' г' : ''}</b><small>${esc(lt(r))}</small></span></button>`).join('')}</div>`;
}
function dayBody(dayRows) {
  const trips = new Map();
  dayRows.slice().sort((a, b) => a.id - b.id).forEach(r => { if (!trips.has(r.tid)) trips.set(r.tid, []); trips.get(r.tid).push(r); });
  return [...trips.values()].map(trip_html).join('');
}
function logView() {
  const R = statsRows(), byYear = new Map();
  R.forEach(r => {
    const y = r.date.slice(0, 4);
    if (!byYear.has(y)) byYear.set(y, new Map());
    const m = byYear.get(y); if (!m.has(r.date)) m.set(r.date, []); m.get(r.date).push(r);
  });
  ST.byYear = byYear;
  const years = [...byYear.keys()].sort().reverse();
  $('#stBody').innerHTML = `<p class="hint">${years.length} ${plural(years.length, 'год', 'года', 'лет')} · ${fmtNum(R.length)} записей. Нажми на год, затем на дату.</p><div class="log">` + years.map(y => {
    const dm = byYear.get(y), rr = [].concat(...dm.values());
    const fish = fishCount(rr), trips = new Set(rr.map(r => r.tid)).size;
    return `<details class="yr" data-y="${y}"${ST.openYears.has(y) ? ' open' : ''}><summary><span class="yn">${y}</span>
      <span class="ym">${dm.size} ${plural(dm.size, 'день', 'дня', 'дней')} · ${trips} ${plural(trips, 'выезд', 'выезда', 'выездов')} · ${fmtNum(fish)} ${plural(fish, 'рыба', 'рыбы', 'рыб')}</span></summary>
      <div class="yb">${ST.openYears.has(y) ? yearBody(y) : ''}</div></details>`;
  }).join('') + '</div>';
}
function yearBody(y) {
  const dm = ST.byYear.get(y);
  return [...dm.keys()].sort().reverse().map(dk => {
    const rows = dm.get(dk), waters = [...new Set(rows.map(r => r.water))];
    const flags = (rows.some(r => r.note) ? ' · 📝' : '') + (rows.some(r => r.cth) ? ' · 📷' : '');
    return `<details class="dy" data-day="${dk}"${ST.openDays.has(dk) ? ' open' : ''}><summary><span class="dn">${dayLabel(dk)}</span>
      <span class="dm">${esc(waters.slice(0, 2).join(', '))}${waters.length > 2 ? ' +' + (waters.length - 2) : ''} · ${fishCount(rows)} ${plural(fishCount(rows), 'рыба', 'рыбы', 'рыб')}${flags}</span></summary>
      <div class="db">${ST.openDays.has(dk) ? dayBody(rows) : ''}</div></details>`;
  }).join('');
}

/* ------------------------------ страница улова и просмотр фото ------------------------------ */
function openCatch(id) {
  const R = statsRows(); if (!R) return;
  const r = ST.byId.get(Number(id)); if (!r) return;
  const trip = R.filter(x => x.tid === r.tid).sort(byWt);
  const others = R.filter(x => x.date === r.date && x.tid !== r.tid).sort(byWt);
  const row = (k, v) => `<div class="irow"><span>${k}</span><b>${v}</b></div>`;
  const item = x => `<button class="srow${x.id === r.id ? ' cur' : ''}" data-cid="${x.id}"><span class="sr-th">${(x.cth || x.lth) ? `<img src="${x.cth || x.lth}" alt="">` : '🐟'}</span>
      <span class="sr-tx"><b>${esc(x.fish)} ×${x.qty}${x.wt ? ' · ' + fmtNum(x.wt) + ' г' : ''}</b><small>${esc(lt(x))}</small></span></button>`;
  $('#sheetBody').innerHTML = `
    <h2 class="sh-title">${esc(r.fish)}${r.wt ? ' · ' + fmtNum(r.wt) + ' г' : ''}</h2>
    <div class="sh-sub">${esc(dRu(r.date))} · ${esc(r.water)}${r.spot ? ', ' + esc(r.spot) : ''} · ${esc(r.cond)}</div>
    ${r.note ? `<div class="trip-note">${esc(r.note)}</div>` : ''}
    ${r.cth ? `<img class="sh-photo" src="${r.cth}" alt="" data-cap="${esc(capCatch(r))}">` : '<div class="sh-nophoto">Фото этого улова нет</div>'}
    ${r.lth ? `<div class="sh-lure"><img src="${r.lth}" alt="" data-cap="${esc(capLure(r))}"><span>${esc(lt(r))}</span></div>` : ''}
    <div class="irows">${row('Рыба', esc(r.fish))}${row('Вес', r.wt ? fmtNum(r.wt) + ' г' : 'не записан')}${row('Количество', r.qty + ' шт.')}
      ${row('Приманка', esc(lt(r)))}${row('Категория · тип', esc(r.cat) + ' · ' + esc(r.type))}${row('Водоём', esc(r.water))}${row('Место', r.spot ? esc(r.spot) : '—')}${row('Условия', esc(r.cond))}</div>
    <h3 class="sh-h">Что поймано в этом выезде · ${trip.length} ${plural(trip.length, 'запись', 'записи', 'записей')}, ${fishCount(trip)} шт.</h3>${trip.map(item).join('')}
    ${others.length ? `<h3 class="sh-h">В этот же день в других выездах · ${others.length}</h3>${others.map(item).join('')}` : ''}`;
  $('#sheet').classList.remove('hidden'); document.body.classList.add('noscroll');
  $('#sheet').scrollTop = 0;
}
function closeSheet() { $('#sheet').classList.add('hidden'); document.body.classList.remove('noscroll'); }
function openViewer(src, cap) { $('#vImg').src = src; $('#vCap').textContent = cap || ''; $('#viewer').classList.remove('hidden'); }
function closeViewer() { $('#viewer').classList.add('hidden'); }

/* ------------------------------ события ------------------------------ */
function bindStats() {
  if (ST.bound) return; ST.bound = true;
  document.addEventListener('click', e => {
    const img = e.target.closest('img[data-cap]');
    if (img) { openViewer(img.getAttribute('src'), img.dataset.cap); return; }
    if (e.target.closest('#viewer')) { closeViewer(); return; }
    if (e.target.closest('#sheetClose')) { closeSheet(); return; }
    const m = e.target.closest('#stMode button'); if (m) { ST.mode = m.dataset.m; renderStats(); return; }
    const f = e.target.closest('[data-fish]'); if (f) { ST.fish = f.dataset.fish; fishView(); return; }
    const c = e.target.closest('[data-cid]'); if (c) openCatch(c.dataset.cid);
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'stCat') { ST.cat = e.target.value; ST.brand = ''; ST.lure = ''; lureView(); }
    else if (e.target.id === 'stBrand') { ST.brand = e.target.value; ST.lure = ''; lureView(); }
    else if (e.target.id === 'stLure') { ST.lure = e.target.value; lureView(); }
  });
  // раскрытие года / даты (событие toggle не всплывает — ловим на стадии перехвата)
  $('#view-stats').addEventListener('toggle', e => {
    const d = e.target; if (!(d instanceof HTMLDetailsElement)) return;
    if (d.classList.contains('yr')) {
      const y = d.dataset.y;
      if (d.open) { ST.openYears.add(y); const b = d.querySelector('.yb'); if (!b.innerHTML.trim()) b.innerHTML = yearBody(y); } else ST.openYears.delete(y);
    } else if (d.classList.contains('dy')) {
      const dk = d.dataset.day;
      if (d.open) { ST.openDays.add(dk); const b = d.querySelector('.db'); if (!b.innerHTML.trim()) b.innerHTML = dayBody(ST.byYear.get(dk.slice(0, 4)).get(dk)); } else ST.openDays.delete(dk);
    }
  }, true);
}
bindStats();
