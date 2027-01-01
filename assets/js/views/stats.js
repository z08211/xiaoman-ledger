import { store } from '../store.js';
import { $, icon, esc, money } from '../utils.js';
import { liveRecords, categoryName, categoryColor, activePlatforms } from '../domain.js';
import { donut, bars, hbars } from '../charts.js';

let mode = 'month';
let sy = null;
let sm = null;
let pieType = 'expense';

export function renderStats(el) {
  const s = store.state;
  const now = new Date();
  if (sy == null) { sy = now.getFullYear(); sm = now.getMonth(); }

  let start, end;
  if (mode === 'month') {
    start = new Date(sy, sm, 1).getTime();
    end = new Date(sy, sm + 1, 1).getTime();
  } else {
    start = new Date(sy, 0, 1).getTime();
    end = new Date(sy + 1, 0, 1).getTime();
  }
  const recs = liveRecords(s).filter(r => r.happenedAt >= start && r.happenedAt < end);

  let expTotal = 0, incTotal = 0;
  for (const r of recs) {
    if (r.type === 'expense') expTotal += r.amount;
    else if (r.type === 'income') incTotal += r.amount;
  }

  // 分类占比（按当前 pieType）
  const map = new Map();
  for (const r of recs) if (r.type === pieType) map.set(r.categoryId, (map.get(r.categoryId) || 0) + r.amount);
  const items = [...map.entries()].sort((a, b) => b[1] - a[1]).map(([cid, v]) => ({
    name: categoryName(s, pieType, cid),
    cents: v,
    value: v / 100,
    color: categoryColor(s, pieType, cid),
  }));
  const pieSum = items.reduce((a, b) => a + b.cents, 0);

  // 趋势
  let labels = [], expArr = [], incArr = [];
  if (mode === 'month') {
    const dim = new Date(sy, sm + 1, 0).getDate();
    expArr = new Array(dim).fill(0);
    incArr = new Array(dim).fill(0);
    labels = Array.from({ length: dim }, (_, i) => String(i + 1));
    for (const r of recs) {
      const day = new Date(r.happenedAt).getDate() - 1;
      if (r.type === 'expense') expArr[day] += r.amount;
      else if (r.type === 'income') incArr[day] += r.amount;
    }
  } else {
    expArr = new Array(12).fill(0);
    incArr = new Array(12).fill(0);
    labels = Array.from({ length: 12 }, (_, i) => `${i + 1}月`);
    for (const r of recs) {
      const mo = new Date(r.happenedAt).getMonth();
      if (r.type === 'expense') expArr[mo] += r.amount;
      else if (r.type === 'income') incArr[mo] += r.amount;
    }
  }
  expArr = expArr.map(v => v / 100);
  incArr = incArr.map(v => v / 100);

  // 平台收支
  const plats = activePlatforms(s);
  const pExp = plats.map(p => recs.filter(r => r.type === 'expense' && r.platformId === p.id).reduce((a, r) => a + r.amount, 0) / 100);
  const pInc = plats.map(p => recs.filter(r => r.type === 'income' && r.platformId === p.id).reduce((a, r) => a + r.amount, 0) / 100);

  const rankHtml = items.map(it => {
    const pct = pieSum > 0 ? Math.round((it.cents / pieSum) * 100) : 0;
    return `<div class="rank-row">
      <span class="dot" style="background:${it.color}"></span>
      <span class="rank-name">${esc(it.name)}</span>
      <span class="rank-bar"><i style="width:${pct}%;background:${it.color}"></i></span>
      <span class="rank-val">${money(it.cents)}</span>
    </div>`;
  }).join('');

  const title = mode === 'month' ? `${sy}年${sm + 1}月` : `${sy}年`;

  el.innerHTML = `
    <div class="page-head"><div class="page-title">统计</div></div>
    <div class="stats-toolbar">
      <div class="seg" id="s-mode">
        <button data-m="month" class="${mode === 'month' ? 'on' : ''}">按月</button>
        <button data-m="year" class="${mode === 'year' ? 'on' : ''}">按年</button>
      </div>
      <div class="period-nav">
        <button class="icon-btn" id="p-prev" aria-label="上一期">${icon('back')}</button>
        <div class="period-label">${title}</div>
        <button class="icon-btn" id="p-next" aria-label="下一期">${icon('right')}</button>
      </div>
    </div>
    <div class="stat-cards">
      <div class="card stat"><span>支出</span><b>${money(expTotal)}</b></div>
      <div class="card stat"><span>收入</span><b class="pos">${money(incTotal)}</b></div>
      <div class="card stat"><span>结余</span><b>${money(incTotal - expTotal)}</b></div>
    </div>
    <div class="stats-grid">
      <div class="card">
        <div class="card-head">
          <div class="card-title">分类占比</div>
          <div class="seg mini" id="pie-seg">
            <button data-t="expense" class="${pieType === 'expense' ? 'on' : ''}">支出</button>
            <button data-t="income" class="${pieType === 'income' ? 'on' : ''}">收入</button>
          </div>
        </div>
        ${items.length ? '<div id="s-pie" class="chart" style="height:200px"></div>' : '<div class="empty" style="padding:56px 10px"><p>这段时间没有' + (pieType === 'expense' ? '支出' : '收入') + '记录</p></div>'}
        <div class="rank-list">${rankHtml}</div>
      </div>
      <div class="card">
        <div class="card-title">${mode === 'month' ? '每日收支' : '每月收支'}</div>
        <div id="s-trend" class="chart"></div>
      </div>
      <div class="card span2">
        <div class="card-title">平台收支</div>
        ${plats.length ? `<div id="s-plat" class="chart" style="height:${Math.max(170, plats.length * 42 + 56)}px"></div>` : '<div class="empty"><p>还没有平台</p></div>'}
      </div>
    </div>`;

  $('#s-mode', el).querySelectorAll('button').forEach(b => {
    b.onclick = () => { if (mode !== b.dataset.m) { mode = b.dataset.m; renderStats(el); } };
  });
  $('#p-prev', el).onclick = () => {
    if (mode === 'month') { sm--; if (sm < 0) { sm = 11; sy--; } } else sy--;
    renderStats(el);
  };
  $('#p-next', el).onclick = () => {
    if (mode === 'month') { sm++; if (sm > 11) { sm = 0; sy++; } } else sy++;
    renderStats(el);
  };
  $('#pie-seg', el).querySelectorAll('button').forEach(b => {
    b.onclick = () => { if (pieType !== b.dataset.t) { pieType = b.dataset.t; renderStats(el); } };
  });

  if (items.length) {
    const totalStr = (pieSum / 100).toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    donut($('#s-pie', el), items, { total: totalStr });
  }
  bars($('#s-trend', el), labels, [
    { name: '支出', data: expArr, color: '#FF9F5A' },
    { name: '收入', data: incArr, color: '#7BC8A4' },
  ]);
  if (plats.length) {
    hbars($('#s-plat', el), plats.map(p => p.name), [
      { name: '支出', data: pExp, color: '#FFB47A' },
      { name: '收入', data: pInc, color: '#8ED0AE' },
    ]);
  }
}
