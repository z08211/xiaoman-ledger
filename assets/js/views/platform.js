import { store } from '../store.js';
import { $, icon, esc, money, fmtNumber } from '../utils.js';
import { computeBalances, liveRecords, categoryName, categoryColor } from '../domain.js';
import { bars, donut } from '../charts.js';
import { recordRowHtml, bindRecClicks, emptyHtml } from './shared.js';
import { openRecordSheet } from './add.js';

export function renderPlatform(el, id) {
  const s = store.state;
  const p = (s.platforms || []).find(x => x.id === id && !x.deleted);
  if (!p) {
    el.innerHTML = `<div class="page-head"><a class="icon-btn" href="#/home">${icon('back')}</a><div class="page-title">平台</div></div>${emptyHtml('这个平台不存在或已删除')}`;
    return;
  }
  const bal = computeBalances(s)[id] || 0;
  const now = new Date();
  const mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const mEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();

  const recs = liveRecords(s)
    .filter(r => r.platformId === id || (r.type === 'transfer' && r.toPlatformId === id))
    .sort((a, b) => b.happenedAt - a.happenedAt);

  let monthExp = 0, monthInc = 0;
  const catMap = new Map();
  for (const r of recs) {
    if (r.happenedAt < mStart || r.happenedAt >= mEnd) continue;
    if (r.platformId === id && r.type === 'expense') {
      monthExp += r.amount;
      catMap.set(r.categoryId, (catMap.get(r.categoryId) || 0) + r.amount);
    } else if (r.platformId === id && r.type === 'income') {
      monthInc += r.amount;
    }
  }

  const labels = [], expSeries = [], incSeries = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const start = d.getTime();
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    labels.push(`${d.getMonth() + 1}月`);
    let e = 0, inc = 0;
    for (const r of recs) {
      if (r.happenedAt < start || r.happenedAt >= end) continue;
      if (r.platformId === id && r.type === 'expense') e += r.amount;
      if (r.platformId === id && r.type === 'income') inc += r.amount;
    }
    expSeries.push(e / 100);
    incSeries.push(inc / 100);
  }

  const pieItems = [...catMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([cid, v]) => ({ name: categoryName(s, 'expense', cid), value: v / 100, color: categoryColor(s, 'expense', cid) }));

  el.innerHTML = `
    <div class="page-head">
      <a class="icon-btn" href="#/home">${icon('back')}</a>
      <div class="page-title">${esc(p.name)}</div>
      <a class="icon-btn" href="#/me/platforms" title="管理平台">${icon('edit')}</a>
    </div>
    <section class="card pad" style="margin-bottom:14px">
      <div class="plat-name"><span class="dot" style="background:${p.color || '#C9C2BA'}"></span>${esc(p.name)}</div>
      <div class="hero-balance" style="font-size:34px;margin:6px 0 2px">${money(bal)}</div>
      <div class="hero-sub" style="margin-bottom:12px">
        <span>本月支出 <b>${money(monthExp)}</b></span>
        <span>本月收入 <b>${money(monthInc)}</b></span>
      </div>
      <button class="btn btn-primary" id="p-add">${icon('plus', 18)} 在此平台记一笔</button>
    </section>
    <div class="stats-grid" style="margin-bottom:14px">
      <div class="card"><div class="card-title">近 6 个月收支</div><div id="p-bars" class="chart"></div></div>
      <div class="card"><div class="card-title">本月支出分类占比</div>${pieItems.length ? '<div id="p-pie" class="chart"></div>' : '<div class="empty" style="padding:60px 10px"><p>本月暂无支出</p></div>'}</div>
    </div>
    <div class="sec-head"><span class="t">交易记录（${recs.length}）</span></div>
    <div class="card rec-list">${recs.length ? recs.slice(0, 100).map(r => recordRowHtml(r, s, { showDate: true })).join('') : emptyHtml('这个平台还没有记录')}</div>`;

  $('#p-add', el).addEventListener('click', () => openRecordSheet({ preset: { platformId: id } }));
  bindRecClicks(el);

  bars($('#p-bars', el), labels, [
    { name: '支出', data: expSeries, color: '#FF9F5A' },
    { name: '收入', data: incSeries, color: '#7BC8A4' },
  ]);
  if (pieItems.length) {
    const total = (monthExp / 100).toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    donut($('#p-pie', el), pieItems, { total });
  }
}
