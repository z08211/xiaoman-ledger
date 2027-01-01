import { store } from './store.js';
import { dayKey } from './utils.js';

export function activePlatforms(s = store.state) {
  return (s.platforms || []).filter(p => !p.deleted).sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function activeCategories(s = store.state, type) {
  return ((s.categories && s.categories[type]) || []).filter(c => !c.deleted);
}

export function liveRecords(s = store.state) {
  return (s.records || []).filter(r => !r.deleted);
}

export function platformName(s, id) {
  const p = (s.platforms || []).find(x => x.id === id);
  return p ? p.name : '已删除平台';
}

export function platformColor(s, id) {
  const p = (s.platforms || []).find(x => x.id === id);
  return (p && p.color) || '#C9C2BA';
}

export function categoryName(s, type, id) {
  if (type === 'transfer') return '转账';
  const c = ((s.categories && s.categories[type]) || []).find(x => x.id === id);
  return c ? c.name : '其他';
}

const CAT_PALETTE = ['#FF9F5A', '#F6C453', '#7BC8A4', '#6FA8EC', '#E58BB0', '#A48BE0', '#8FBF6A', '#58B8C9', '#D98E73', '#F08A5D', '#9AA5B1'];

export function categoryColor(s, type, id) {
  const list = (s.categories && s.categories[type]) || [];
  const idx = list.findIndex(c => c.id === id);
  return CAT_PALETTE[(idx >= 0 ? idx : Math.abs(hashCode(String(id))) % CAT_PALETTE.length) % CAT_PALETTE.length];
}

function hashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  return h;
}

/* 每个平台余额 = 初始余额 + 收入 + 转入 - 支出 - 转出（只统计未删除记录 & 未删除平台） */
export function balancesAt(s, endMs = Infinity) {
  const by = {};
  for (const p of activePlatforms(s)) by[p.id] = p.initial || 0;
  for (const r of liveRecords(s)) {
    if (r.happenedAt > endMs) continue;
    if (r.type === 'income') {
      if (r.platformId in by) by[r.platformId] += r.amount;
    } else if (r.type === 'expense') {
      if (r.platformId in by) by[r.platformId] -= r.amount;
    } else if (r.type === 'transfer') {
      if (r.platformId in by) by[r.platformId] -= r.amount;
      if (r.toPlatformId in by) by[r.toPlatformId] += r.amount;
    }
  }
  return by;
}

export function computeBalances(s = store.state) { return balancesAt(s, Infinity); }

export function totalBalance(s = store.state) {
  return totalBalanceAt(s, Infinity);
}

export function totalBalanceAt(s, endMs) {
  const by = balancesAt(s, endMs);
  return Object.values(by).reduce((a, b) => a + b, 0);
}

export function periodStats(s, startMs, endMs) {
  let expense = 0, income = 0, count = 0;
  for (const r of liveRecords(s)) {
    if (r.happenedAt >= startMs && r.happenedAt < endMs) {
      if (r.type === 'expense') expense += r.amount;
      else if (r.type === 'income') income += r.amount;
      count++;
    }
  }
  return { expense, income, count };
}

export function inRange(s, startMs, endMs) {
  return liveRecords(s).filter(r => r.happenedAt >= startMs && r.happenedAt < endMs);
}
