import { store } from '../store.js';
import { $, icon, esc, fmtNumber, money, startOfDay, endOfDay } from '../utils.js';
import { activePlatforms, computeBalances, totalBalanceAt, periodStats, liveRecords, platformColor } from '../domain.js';
import { lineTrend } from '../charts.js';
import { recordRowHtml, bindRecClicks, emptyHtml } from './shared.js';

export function renderHome(el) {
  const s = store.state;
  const now = Date.now();
  const d = new Date(now);
  const mStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  const stats = periodStats(s, mStart, mEnd);
  const balances = computeBalances(s);
  const total = Object.values(balances).reduce((a, b) => a + b, 0);
  const plats = activePlatforms(s);
  const recent = liveRecords(s).slice().sort((a, b) => b.happenedAt - a.happenedAt).slice(0, 6);

  const labels = [], values = [];
  for (let i = 29; i >= 0; i--) {
    const day = startOfDay(now - i * 86400000);
    const dd = new Date(day);
    labels.push(`${dd.getMonth() + 1}/${dd.getDate()}`);
    values.push(totalBalanceAt(s, endOfDay(day)) / 100);
  }

  const budget = s.settings.monthlyBudget || 0;
  let budgetHtml = '';
  if (budget > 0) {
    const over = stats.expense > budget;
    const pct = Math.min(100, Math.round((stats.expense / budget) * 100));
    budgetHtml = `<div class="budget ${over ? 'over' : ''}">
      <div class="budget-top">
        <span>本月预算 ${money(budget)}</span>
        <span class="${over ? 'over' : ''}">${over ? '已超支 ' + money(stats.expense - budget) : '还剩 ' + money(budget - stats.expense)}</span>
      </div>
      <div class="bar"><i style="width:${pct}%"></i></div>
    </div>`;
  }

  const platHtml = plats.map(p => `
    <a class="card plat-card" href="#/platform/${encodeURIComponent(p.id)}">
      <div class="plat-name"><span class="dot" style="background:${p.color || platformColor(s, p.id)}"></span>${esc(p.name)}</div>
      <div class="plat-bal"><small>¥</small>${fmtNumber(balances[p.id] || 0)}</div>
    </a>`).join('');

  const recentHtml = recent.length
    ? recent.map(r => recordRowHtml(r, s)).join('')
    : emptyHtml('还没有记录，点「记一笔」开始吧');

  el.innerHTML = `
    <div class="page-head"><div class="page-title">总览</div></div>
    <div class="home-grid">
      <div>
        <section class="card hero">
          <div class="hero-top"><span class="hero-label">总余额</span></div>
          <div class="hero-balance">${money(total)}</div>
          <div class="hero-sub">
            <span>本月支出 <b>${money(stats.expense)}</b></span>
            <span>本月收入 <b>${money(stats.income)}</b></span>
          </div>
          ${budgetHtml}
          <div id="home-trend" class="chart"></div>
        </section>
      </div>
      <div>
        <div class="sec-head"><span class="t">我的平台</span><a href="#/me/platforms">管理 ${icon('right', 14)}</a></div>
        <div class="plat-grid">${platHtml || emptyHtml('还没有平台')}</div>
        <div class="sec-head"><span class="t">最近记录</span><a href="#/records">全部 ${icon('right', 14)}</a></div>
        <div class="card rec-list">${recentHtml}</div>
      </div>
    </div>`;

  lineTrend($('#home-trend', el), labels, values);
  bindRecClicks(el);
}
