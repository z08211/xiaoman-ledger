import { emit as busEmit } from './bus.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function uid(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function pad2(n) { return String(n).padStart(2, '0'); }

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---- money (all stored as integer cents) ---- */
export function fmtNumber(cents) {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const yuan = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fen = pad2(abs % 100);
  return (neg ? '-' : '') + yuan + '.' + fen;
}

export function money(cents) {
  const neg = cents < 0;
  return (neg ? '-¥' : '¥') + fmtNumber(Math.abs(cents));
}

export function parseAmount(str) {
  if (str == null) return null;
  let s = String(str).trim().replace(/,/g, '');
  if (!s) return null;
  if (!/^\d{1,9}(\.\d{0,2})?$|^\.\d{1,2}$/.test(s)) return null;
  if (s.startsWith('.')) s = '0' + s;
  const [i, f = ''] = s.split('.');
  return parseInt(i, 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
}

export function parseSignedAmount(str) {
  if (str == null) return 0;
  let s = String(str).trim().replace(/,/g, '');
  if (!s) return 0;
  let neg = false;
  if (s.startsWith('-')) { neg = true; s = s.slice(1); }
  const v = parseAmount(s);
  if (v == null) return NaN;
  return neg ? -v : v;
}

export function centsToInput(cents) {
  if (!cents) return '';
  return (cents / 100).toFixed(2);
}

/* ---- dates (local time) ---- */
export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export function startOfDay(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function endOfDay(ms) { const d = new Date(ms); d.setHours(23, 59, 59, 999); return d.getTime(); }
export const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export function fmtDateCN(ms, withWeek = true) {
  const d = new Date(ms);
  return `${d.getMonth() + 1}月${d.getDate()}日` + (withWeek ? ' ' + WEEK[d.getDay()] : '');
}
export function fmtTime(ms) {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function fmtDateTime(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function toLocalInput(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function fromLocalInput(v) {
  if (!v) return null;
  const t = new Date(v).getTime();
  return isNaN(t) ? null : t;
}

/* ---- passcode hash (deterministic JS impl, works on http/https/file alike) ---- */
function cyrb53(str, seed) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0, ch; i < str.length; i++) {
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
export function hashPass(pass) {
  const s = 'xm-ledger::' + String(pass);
  return cyrb53(s, 7).toString(16).padStart(14, '0') + cyrb53(s, 99).toString(16).padStart(14, '0');
}

/* ---- toast ---- */
export function toast(msg) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; }, 1700);
  setTimeout(() => el.remove(), 2000);
}

/* ---- modal helpers ---- */
export function openModal(innerHtml, { sheet = true, backdropClose = true } = {}) {
  const root = document.getElementById('modal-root');
  const ov = document.createElement('div');
  ov.className = 'modal sheet-modal';
  ov.innerHTML = innerHtml;
  root.appendChild(ov);
  requestAnimationFrame(() => ov.classList.add('show'));
  if (backdropClose) {
    ov.addEventListener('mousedown', e => { if (e.target === ov) closeModal(ov); });
  }
  return ov;
}

export function closeModal(ov) {
  if (!ov || !ov.parentNode) return;
  ov.classList.remove('show');
  setTimeout(() => ov.remove(), 160);
  busEmit('modal:closed');
}

export function confirmDialog(msg, { okText = '确定', danger = false } = {}) {
  return new Promise(resolve => {
    const ov = openModal(`<div class="sheet small">
      <div style="font-size:15px;line-height:1.7;padding:4px 2px 16px;white-space:pre-line">${esc(msg)}</div>
      <div style="display:flex;gap:10px">
        <button class="btn btn-ghost" style="flex:1" data-r="0">取消</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" style="flex:1" data-r="1">${esc(okText)}</button>
      </div>
    </div>`, { backdropClose: true });
    ov.querySelectorAll('[data-r]').forEach(btn => {
      btn.onclick = () => { closeModal(ov); resolve(btn.dataset.r === '1'); };
    });
  });
}

/* ---- download ---- */
export function downloadFile(name, content, mime = 'application/octet-stream') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 400);
}

/* ---- background (appearance, per-device) ---- */
export const BG_KEY = 'xm_bg';
export const BG_PRESETS = [
  { id: 'default', name: '默认', img: 'assets/img/bg-default.jpg' },
  { id: 'p1', name: '预设 1', img: 'assets/img/bg-preset-1.jpg' },
  { id: 'p2', name: '预设 2', img: 'assets/img/bg-preset-2.jpg' },
  { id: 'p3', name: '预设 3', img: 'assets/img/bg-preset-3.jpg' },
];

export function applyBackground() {
  const v = localStorage.getItem(BG_KEY) || 'default';
  let img = 'assets/img/bg-default.jpg';
  if (v === 'plain') img = '';
  else if (v.startsWith('data:')) img = v;
  else {
    const p = BG_PRESETS.find(x => x.id === v);
    if (p) img = p.img;
  }
  let abs = '';
  if (img) abs = img.startsWith('data:') ? img : new URL(img, location.href).href;
  let bg = 'none';
  if (abs) bg = `linear-gradient(rgba(255,249,242,0.6), rgba(255,249,242,0.6)), url("${abs}")`;
  document.body.style.setProperty('--bg-image', bg);
  document.body.classList.toggle('bg-plain', !img);
}

/* ---- icons ---- */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chart: '<path d="M3 20h18"/><path d="M6 20v-6M12 20V6M18 20V10"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  wallet: '<path d="M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Z"/><path d="M2 11h20M16 15h2"/>',
  tag: '<path d="M20.6 13.4 12 22 2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  calendar: '<path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/><path d="M3 10h18M8 2v4M16 2v4"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 17V5M7 10l5-5 5 5M4 21h16"/>',
  lock: '<path d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4"/>',
  image: '<path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5Z"/><path d="M3 17l4-4 3 3 3-4 5 5"/><path d="M8.5 8.5h.01"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15 8.5a6 6 0 1 1-6.5 6.5"/>',
  sliders: '<path d="M4 6h8M17 6h3M4 12h3M12 12h8M4 18h9M18 18h2"/><circle cx="15" cy="6" r="2"/><circle cx="9.5" cy="12" r="2"/><circle cx="15.5" cy="18" r="2"/>',
};

export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}
