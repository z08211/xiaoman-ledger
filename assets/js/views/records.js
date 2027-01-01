import { store } from '../store.js';
import { $, icon, esc, money, fmtNumber, dayKey, WEEK } from '../utils.js';
import { liveRecords, periodStats, activePlatforms, platformName, categoryName, activeCategories } from '../domain.js';
import { recordRowHtml, bindRecClicks, emptyHtml } from './shared.js';
import { openRecordSheet } from './add.js';

let viewYear = null;
let viewMonth = null;
let fq = '', fType = '', fPlat = '', fCat = '';

export function renderRecords(el) {
  const s = store.state;
  const now = new Date();
  if (viewYear == null) { viewYear = now.getFullYear(); viewMonth = now.getMonth(); }
  const recs = liveRecords(s);
  const years = [...new Set(recs.map(r => new Date(r.happenedAt).getFullYear()))];
  if (!years.includes(now.getFullYear())) years.push(now.getFullYear());
  if (!years.includes(viewYear)) years.push(viewYear);

  const monthsWithData = new Set(
    recs.filter(r => new Date(r.happenedAt).getFullYear() === viewYear).map(r => new Date(r.happenedAt).getMonth())
  );

  const mStart = new Date(viewYear, viewMonth, 1).getTime();
  const mEnd = new Date(viewYear, viewMonth + 1, 1).getTime();
  const mStats = periodStats(s, mStart, mEnd);
  const dayMap = new Map();
  for (const r of recs) {
    if (r.happenedAt < mStart || r.happenedAt >= mEnd) continue;
    const k = dayKey(r.happenedAt);
    if (!dayMap.has(k)) dayMap.set(k, { exp: 0, inc: 0, count: 0 });
    const x = dayMap.get(k);
    if (r.type === 'expense') x.exp += r.amount;
    else if (r.type === 'income') x.inc += r.amount;
    x.count++;
  }
  const days = [...dayMap.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));

  const plats = activePlatforms(s);
  const opt = (v, label, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(label)}</option>`;
  const platOpts = opt('', '全部平台', fPlat) + plats.map(p => opt(p.id, p.name, fPlat)).join('');
  const catOpts = opt('', '全部分类', fCat)
    + `<optgroup label="支出">${activeCategories(s, 'expense').map(c => opt(c.id, c.name, fCat)).join('')}</optgroup>`
    + `<optgroup label="收入">${activeCategories(s, 'income').map(c => opt(c.id, c.name, fCat)).join('')}</optgroup>`;

  el.innerHTML = `
    <div class="page-head"><div class="page-title">明细</div></div>
    <div class="card rec-tools">
      <div class="search-box">${icon('search', 18)}<input id="q" placeholder="搜索备注 / 分类 / 平台" value="${esc(fq)}"></div>
      <div class="filter-row">
        <select id="f-type" class="input mini">
          ${opt('', '全部类型', fType)}${opt('expense', '支出', fType)}${opt('income', '收入', fType)}${opt('transfer', '转账', fType)}
        </select>
        <select id="f-plat" class="input mini">${platOpts}</select>
        <select id="f-cat" class="input mini">${catOpts}</select>
      </div>
    </div>
    <div id="rec-browse">
      <div class="card ym-card">
        <div class="year-row">
          <button class="icon-btn" id="y-prev" aria-label="上一年">${icon('back')}</button>
          <div class="year-label">${viewYear} 年</div>
          <button class="icon-btn" id="y-next" aria-label="下一年">${icon('right')}</button>
        </div>
        <div class="month-chips">
          ${[...Array(12)].map((_, i) => `<button class="m-chip ${i === viewMonth ? 'on' : ''}" data-m="${i}">${i + 1}月${monthsWithData.has(i) ? '<i class="mdot"></i>' : ''}</button>`).join('')}
        </div>
        <div class="ym-sum">
          <div><span>支出</span><b>${money(mStats.expense)}</b></div>
          <div><span>收入</span><b class="pos">${money(mStats.income)}</b></div>
          <div><span>结余</span><b>${money(mStats.income - mStats.expense)}</b></div>
        </div>
      </div>
      <div class="card day-list">
        ${days.length ? days.map(([k, v]) => {
          const [yy, mm, dd] = k.split('-').map(Number);
          const wd = WEEK[new Date(yy, mm - 1, dd).getDay()];
          return `<a class="day-row" href="#/day/${k}">
            <div class="day-left"><b>${mm}月${dd}日 ${wd}</b><span>${v.count} 笔</span></div>
            <div class="day-right">
              <span class="exp">支 ${fmtNumber(v.exp)}</span>
              ${v.inc ? `<span class="inc">收 ${fmtNumber(v.inc)}</span>` : ''}
              ${icon('right', 16)}
            </div>
          </a>`;
        }).join('') : emptyHtml('这个月还没有记录，点「记一笔」添加')}
      </div>
    </div>
    <div id="rec-results" hidden></div>`;

  const qEl = $('#q', el), typeEl = $('#f-type', el), platEl = $('#f-plat', el), catEl = $('#f-cat', el);
  const browse = $('#rec-browse', el), results = $('#rec-results', el);

  function applyFilter() {
    fq = qEl.value.trim(); fType = typeEl.value; fPlat = platEl.value; fCat = catEl.value;
    const active = !!(fq || fType || fPlat || fCat);
    browse.hidden = active;
    results.hidden = !active;
    if (!active) { results.innerHTML = ''; return; }
    let list = recs.slice();
    if (fType) list = list.filter(r => r.type === fType);
    if (fPlat) list = list.filter(r => r.platformId === fPlat || r.toPlatformId === fPlat);
    if (fCat) list = list.filter(r => r.categoryId === fCat);
    if (fq) {
      const q = fq.toLowerCase();
      list = list.filter(r => {
        const hay = [
          r.note || '', categoryName(s, r.type, r.categoryId), platformName(s, r.platformId),
          r.toPlatformId ? platformName(s, r.toPlatformId) : '', (r.amount / 100).toFixed(2),
        ].join(' ').toLowerCase();
        return hay.includes(q);
      });
    }
    list.sort((a, b) => b.happenedAt - a.happenedAt);
    const shown = list.slice(0, 300);
    results.innerHTML = `<div class="result-meta">共 ${list.length} 条${list.length > 300 ? '（仅显示最近 300 条）' : ''}</div>
      <div class="card rec-list">${shown.length ? shown.map(r => recordRowHtml(r, s, { showDate: true })).join('') : emptyHtml('没有匹配的记录')}</div>`;
    bindRecClicks(results);
  }

  qEl.addEventListener('input', applyFilter);
  [typeEl, platEl, catEl].forEach(x => x.addEventListener('change', applyFilter));
  applyFilter();

  $('#y-prev', el).onclick = () => { viewYear--; renderRecords(el); };
  $('#y-next', el).onclick = () => { viewYear++; renderRecords(el); };
  el.querySelectorAll('.m-chip').forEach(b => {
    b.onclick = () => { viewMonth = Number(b.dataset.m); renderRecords(el); };
  });
}

export function renderDay(el, dayStr) {
  const s = store.state;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr || '');
  if (!m) { el.innerHTML = emptyHtml('日期不正确'); return; }
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const start = new Date(y, mo - 1, d).getTime();
  const end = new Date(y, mo - 1, d + 1).getTime();
  const recs = liveRecords(s)
    .filter(r => r.happenedAt >= start && r.happenedAt < end)
    .sort((a, b) => b.happenedAt - a.happenedAt);
  const st = periodStats(s, start, end);

  el.innerHTML = `
    <div class="page-head">
      <a class="icon-btn" href="#/records">${icon('back')}</a>
      <div class="page-title">${mo}月${d}日 ${WEEK[new Date(start).getDay()]}</div>
      <span style="width:36px"></span>
    </div>
    <section class="card day-sum">
      <div><span>支出</span><b>${money(st.expense)}</b></div>
      <div><span>收入</span><b class="pos">${money(st.income)}</b></div>
    </section>
    <div class="card rec-list">${recs.length ? recs.map(r => recordRowHtml(r, s)).join('') : emptyHtml('这一天还没有记录')}</div>
    <div class="day-actions"><button class="btn btn-primary btn-block" id="day-add">${icon('plus', 18)} 记一笔</button></div>`;

  bindRecClicks(el);
  $('#day-add', el).addEventListener('click', () => {
    const n = new Date();
    const whenMs = new Date(y, mo - 1, d, n.getHours(), n.getMinutes()).getTime();
    openRecordSheet({ preset: { when: whenMs } });
  });
}
