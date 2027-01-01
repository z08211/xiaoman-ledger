import { store, initStore, mutate, stamp } from './store.js';
import { $, hashPass, icon, applyBackground, closeModal } from './utils.js';
import { on as busOn } from './bus.js';
import { disposeCharts } from './charts.js';
import { openRecordSheet } from './views/add.js';
import { renderHome } from './views/home.js';
import { renderPlatform } from './views/platform.js';
import { renderRecords, renderDay } from './views/records.js';
import { renderStats } from './views/stats.js';
import { renderMe, renderPlatformsManage, renderCategoriesManage, renderBudget } from './views/me.js';

const UNLOCK_KEY = 'xm_unlock';
let pendingExternal = false;

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function boot() {
  registerSW();
  applyBackground();
  try {
    await initStore();
  } catch (e) {
    console.error(e);
  }
  const hash = store.state.settings.passcodeHash;
  if (!hash) { showGate('setup'); return; }
  let unlocked = false;
  try { unlocked = localStorage.getItem(UNLOCK_KEY) === hash; } catch (e) { /* */ }
  if (!unlocked) { showGate('unlock'); return; }
  mountShell();
}

/* ================= 口令门 ================= */
function showGate(mode) {
  const app = document.getElementById('app');
  app.innerHTML = `<div class="gate"><div class="gate-card">
    <img class="gate-logo" src="assets/img/icon-192.png" alt="">
    <div class="gate-title">小满账本</div>
    <div class="gate-sub">${mode === 'setup' ? '第一次使用，先设置一个访问口令吧' : '请输入访问口令'}</div>
    <div class="gate-form">
      <input class="input" id="g-pass" type="password" placeholder="${mode === 'setup' ? '设置口令（4-12位）' : '访问口令'}" autocomplete="off">
      ${mode === 'setup' ? '<input class="input" id="g-pass2" type="password" placeholder="再输一次口令" autocomplete="off">' : ''}
      <div class="gate-err" id="g-err"></div>
      <button class="btn btn-primary btn-block" id="g-ok">${mode === 'setup' ? '进入账本' : '解锁'}</button>
    </div>
    <div class="gate-note">${mode === 'setup'
      ? '口令用于保护你的账本，在电脑和手机上输入同一个口令就能看到同一份数据。'
      : '在任意设备输入同一个口令即可同步查看同一份账本。'}</div>
  </div></div>`;
  const pass = $('#g-pass');
  const pass2 = $('#g-pass2');
  const err = $('#g-err');
  const ok = $('#g-ok');

  const submit = () => {
    err.textContent = '';
    if (mode === 'setup') {
      const p1 = pass.value, p2 = pass2.value;
      if (p1.length < 4 || p1.length > 12) { err.textContent = '口令长度需为 4-12 位'; return; }
      if (p1 !== p2) { err.textContent = '两次输入的口令不一致'; return; }
      const h = hashPass(p1);
      mutate(st => { st.settings.passcodeHash = h; st.settings.updatedAt = stamp(); });
      try { localStorage.setItem(UNLOCK_KEY, h); } catch (e) { /* */ }
      mountShell();
    } else {
      const h = hashPass(pass.value);
      if (h !== store.state.settings.passcodeHash) {
        err.textContent = '口令不正确，请重试';
        pass.select();
        return;
      }
      try { localStorage.setItem(UNLOCK_KEY, h); } catch (e) { /* */ }
      mountShell();
    }
  };
  ok.onclick = submit;
  [pass, pass2].forEach(i => { if (i) i.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); }); });
  setTimeout(() => { pass && pass.focus(); }, 60);
}

/* ================= 主框架 ================= */
function mountShell() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand">
          <img src="assets/img/icon-192.png" alt="">
          <div><div class="brand-name">小满账本</div><div class="brand-sub">小得盈满 · 记好每一笔</div></div>
        </div>
        <a class="nav-item" data-nav="home" href="#/home">${icon('home')} 总览</a>
        <a class="nav-item" data-nav="records" href="#/records">${icon('list')} 明细</a>
        <div class="side-add"><button class="btn btn-primary btn-block" data-act="add">${icon('plus', 18)} 记一笔</button></div>
        <a class="nav-item" data-nav="stats" href="#/stats">${icon('chart')} 统计</a>
        <a class="nav-item" data-nav="me" href="#/me">${icon('user')} 我的</a>
        <div class="side-foot"><span class="sync-dot" id="sync-dot"></span><span id="sync-text">…</span></div>
      </aside>
      <main class="main"><div id="view"></div></main>
      <nav class="bottom-nav">
        <a class="bn-item" data-nav="home" href="#/home">${icon('home', 22)}<span>总览</span></a>
        <a class="bn-item" data-nav="records" href="#/records">${icon('list', 22)}<span>明细</span></a>
        <div class="bn-add"><button data-act="add" aria-label="记一笔">${icon('plus', 26)}</button></div>
        <a class="bn-item" data-nav="stats" href="#/stats">${icon('chart', 22)}<span>统计</span></a>
        <a class="bn-item" data-nav="me" href="#/me">${icon('user', 22)}<span>我的</span></a>
      </nav>
    </div>`;

  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-act="add"]');
    if (t) { e.preventDefault(); openRecordSheet(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const mods = document.querySelectorAll('#modal-root .modal.show');
      if (mods.length) closeModal(mods[mods.length - 1]);
    }
  });

  busOn('rerender', renderRoute);
  busOn('sync', updateSyncUI);
  busOn('state:external', () => {
    if (isBusy()) { pendingExternal = true; return; }
    renderRoute();
  });
  busOn('modal:closed', () => {
    if (!pendingExternal) return;
    setTimeout(() => {
      if (isBusy()) return;
      pendingExternal = false;
      renderRoute();
    }, 200);
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (pendingExternal && !isBusy()) { pendingExternal = false; renderRoute(); }
    }, 0);
  });
  window.addEventListener('hashchange', renderRoute);
  updateSyncUI();
  renderRoute();
}

function isBusy() {
  if (document.querySelector('#modal-root .modal.show')) return true;
  const ae = document.activeElement;
  return !!(ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName));
}

function updateSyncUI() {
  const dot = document.getElementById('sync-dot');
  const text = document.getElementById('sync-text');
  if (!dot || !text) return;
  dot.classList.remove('ok', 'err');
  if (store.mode !== 'cloud') {
    text.textContent = '本地模式';
  } else if (store.syncError) {
    dot.classList.add('err');
    text.textContent = '同步异常';
  } else {
    dot.classList.add('ok');
    text.textContent = store.syncing ? '同步中…' : '已同步';
  }
}

/* ================= 路由 ================= */
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  const [p0, p1] = parts;
  switch (p0) {
    case 'home':
    case undefined:
    case '': return { name: 'home', nav: 'home' };
    case 'platform': return { name: 'platform', id: p1 || '', nav: 'home' };
    case 'records': return { name: 'records', nav: 'records' };
    case 'day': return { name: 'day', day: p1 || '', nav: 'records' };
    case 'stats': return { name: 'stats', nav: 'stats' };
    case 'me':
      if (p1 === 'platforms') return { name: 'me-platforms', nav: 'me' };
      if (p1 === 'categories') return { name: 'me-categories', nav: 'me' };
      if (p1 === 'budget') return { name: 'me-budget', nav: 'me' };
      return { name: 'me', nav: 'me' };
    default: return { name: 'home', nav: 'home' };
  }
}

function renderRoute() {
  const view = document.getElementById('view');
  if (!view) return;
  const r = parseRoute();
  disposeCharts();
  document.querySelectorAll('[data-nav]').forEach(n => n.classList.toggle('on', n.dataset.nav === r.nav));
  window.scrollTo(0, 0);
  switch (r.name) {
    case 'home': renderHome(view); break;
    case 'platform': renderPlatform(view, r.id); break;
    case 'records': renderRecords(view); break;
    case 'day': renderDay(view, r.day); break;
    case 'stats': renderStats(view); break;
    case 'me': renderMe(view); break;
    case 'me-platforms': renderPlatformsManage(view); break;
    case 'me-categories': renderCategoriesManage(view); break;
    case 'me-budget': renderBudget(view); break;
  }
  updateSyncUI();
}

boot();
