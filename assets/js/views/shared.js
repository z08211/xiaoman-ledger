import { esc, fmtNumber, fmtTime, fmtDateCN } from '../utils.js';
import { categoryName, categoryColor, platformName } from '../domain.js';
import { openRecordSheet } from './add.js';

export function emptyHtml(text) {
  return `<div class="empty"><img src="assets/img/empty.png" alt=""><p>${esc(text)}</p></div>`;
}

export function recordRowHtml(r, s, opts = {}) {
  let title, sub, amt, cls, icoStyle, icoChar;
  const time = fmtTime(r.happenedAt);
  const datePart = opts.showDate ? ` · ${fmtDateCN(r.happenedAt, false)}` : '';
  if (r.type === 'transfer') {
    title = '转账';
    sub = `${platformName(s, r.platformId)} → ${platformName(s, r.toPlatformId)} · ${time}${datePart}`;
    amt = fmtNumber(r.amount);
    cls = 'xfer';
    icoStyle = 'background:#EEF1F6;color:#7C8698';
    icoChar = '转';
  } else {
    const cat = categoryName(s, r.type, r.categoryId);
    const color = categoryColor(s, r.type, r.categoryId);
    title = cat;
    sub = `${platformName(s, r.platformId)} · ${time}${datePart}`;
    amt = (r.type === 'income' ? '+' : '-') + fmtNumber(r.amount);
    cls = r.type === 'income' ? 'in' : '';
    icoStyle = `background:${color}1f;color:${color}`;
    icoChar = cat.slice(0, 1);
  }
  return `<div class="rec" data-rec="${esc(r.id)}">
    <div class="rec-ico" style="${icoStyle}">${esc(icoChar)}</div>
    <div class="rec-main">
      <div class="rec-top"><span class="rec-cat">${esc(title)}</span>${r.note ? `<span class="rec-note">${esc(r.note)}</span>` : ''}</div>
      <div class="rec-sub">${esc(sub)}</div>
    </div>
    <div class="rec-amt ${cls}">${amt}</div>
  </div>`;
}

export function bindRecClicks(root) {
  root.querySelectorAll('[data-rec]').forEach(el => {
    el.addEventListener('click', () => openRecordSheet({ id: el.dataset.rec }));
  });
}
