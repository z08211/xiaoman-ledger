import { CONFIG } from './config.js';
import { emit as busEmit } from './bus.js';

const LOCAL_KEY = 'xm_state_v1';

export const store = {
  state: null,
  mode: 'local',      // 'local' | 'cloud'
  lastSyncAt: 0,
  syncError: null,
  syncing: false,
};

let sb = null;
let saveTimer = null;
let saving = false;
let again = false;
let pollTimer = null;
let lastStamp = 0;

export function stamp() {
  const t = Date.now();
  lastStamp = t > lastStamp ? t : lastStamp + 1;
  return lastStamp;
}

export function defaultState() {
  const t = 1;
  const cat = (id, name) => ({ id, name, updatedAt: t });
  const plats = [
    ['p_wechat', '微信', '#2FB45A'],
    ['p_alipay', '支付宝', '#3A8BFF'],
    ['p_cash', '现金', '#F0B429'],
    ['p_bank', '银行卡', '#7C6BEA'],
    ['p_campus', '校园卡', '#FF7B54'],
    ['p_water', '水卡', '#38B2C4'],
  ].map(([id, name, color], i) => ({ id, name, color, initial: 0, order: i + 1, updatedAt: t }));

  const expense = [
    ['c_food', '餐饮'], ['c_transport', '交通'], ['c_shop', '购物'], ['c_daily', '日用'],
    ['c_snack', '零食饮品'], ['c_fun', '娱乐'], ['c_study', '学习'], ['c_live', '水电居住'],
    ['c_med', '医疗'], ['c_social', '人情往来'], ['c_other', '其他'],
  ].map(([id, name]) => cat(id, name));

  const income = [
    ['ci_life', '生活费'], ['ci_salary', '工资'], ['ci_parttime', '兼职'],
    ['ci_red', '红包'], ['ci_invest', '理财'], ['ci_other', '其他'],
  ].map(([id, name]) => cat(id, name));

  return {
    meta: { app: 'xiaoman-ledger', v: 1 },
    settings: { passcodeHash: null, monthlyBudget: 0, categoryBudget: {}, updatedAt: t },
    platforms: plats,
    categories: { expense, income },
    records: [],
    updatedAt: t,
  };
}

/* ---------- merge (last-write-wins per entity) ---------- */
function pickNewer(a, b) {
  if (!a) return b;
  if (!b) return a;
  return (b.updatedAt || 0) > (a.updatedAt || 0) ? b : a;
}

function mergeList(a = [], b = []) {
  const m = new Map();
  for (const x of a || []) m.set(x.id, x);
  for (const x of b || []) {
    const y = m.get(x.id);
    m.set(x.id, !y || (x.updatedAt || 0) > (y.updatedAt || 0) ? x : y);
  }
  return [...m.values()];
}

export function mergeStates(a, b) {
  if (!a) return JSON.parse(JSON.stringify(b));
  if (!b) return JSON.parse(JSON.stringify(a));
  return {
    meta: { app: 'xiaoman-ledger', v: 1 },
    settings: pickNewer(a.settings, b.settings),
    platforms: mergeList(a.platforms, b.platforms).sort((x, y) => (x.order || 0) - (y.order || 0)),
    categories: {
      expense: mergeList(a.categories?.expense, b.categories?.expense),
      income: mergeList(a.categories?.income, b.categories?.income),
    },
    records: mergeList(a.records, b.records),
    updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
  };
}

function strip(obj) {
  return JSON.stringify(obj, (k, v) => (k === 'updatedAt' ? undefined : v));
}

/* ---------- local persistence ---------- */
function loadLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return null;
}

export function persistLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(store.state)); } catch (e) { /* quota */ }
}

/* ---------- cloud persistence ---------- */
async function fetchRemote() {
  const { data, error } = await sb.from('ledger_state').select('data').eq('id', CONFIG.room).maybeSingle();
  if (error) throw error;
  return data ? data.data : null;
}

async function pushState(s) {
  const { error } = await sb.from('ledger_state').upsert({ id: CONFIG.room, data: s, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function initStore() {
  if (CONFIG.supabaseUrl && CONFIG.supabaseKey && window.supabase && window.supabase.createClient) {
    sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
    store.mode = 'cloud';
    const local = loadLocal();
    try {
      const remote = await fetchRemote();
      if (remote) {
        const merged = mergeStates(local, remote);
        store.state = merged;
        if (strip(merged) !== strip(remote)) await pushState(merged);
      } else {
        store.state = local || defaultState();
        await pushState(store.state);
      }
      store.lastSyncAt = Date.now();
      store.syncError = null;
      persistLocal();
    } catch (e) {
      console.warn('云同步初始化失败，暂用本机存储', e);
      store.syncError = String(e.message || e);
      store.state = local || defaultState();
      persistLocal();
    }
    startPolling();
  } else {
    store.mode = 'local';
    store.state = loadLocal() || defaultState();
    persistLocal();
  }
  return store.state;
}

export function mutate(fn) {
  if (!store.state) return;
  fn(store.state);
  store.state.updatedAt = stamp();
  persistLocal();
  scheduleSave();
  busEmit('sync');
}

function scheduleSave() {
  if (store.mode !== 'cloud' || !sb) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { doSave().catch(() => {}); }, 450);
}

async function doSave() {
  if (store.mode !== 'cloud' || !sb) return;
  if (saving) { again = true; return; }
  saving = true;
  store.syncing = true;
  try {
    const before = store.state;
    const remote = await fetchRemote();
    let s = before;
    if (remote) s = mergeStates(before, remote);
    s.updatedAt = stamp();
    await pushState(s);
    store.state = s;
    persistLocal();
    store.lastSyncAt = Date.now();
    store.syncError = null;
    if (strip(s) !== strip(before)) busEmit('state:external');
  } catch (e) {
    store.syncError = String(e.message || e);
  }
  saving = false;
  store.syncing = false;
  busEmit('sync');
  if (again) { again = false; scheduleSave(); }
}

async function poll() {
  if (store.mode !== 'cloud' || !sb || saving) return;
  if (document.visibilityState === 'hidden') return;
  try {
    const remote = await fetchRemote();
    if (!remote) return;
    const local = store.state;
    const merged = mergeStates(local, remote);
    if (strip(merged) !== strip(local)) {
      store.state = merged;
      persistLocal();
      busEmit('state:external');
    }
    if (strip(merged) !== strip(remote)) scheduleSave();
    store.lastSyncAt = Date.now();
    store.syncError = null;
    busEmit('sync');
  } catch (e) {
    store.syncError = String(e.message || e);
    busEmit('sync');
  }
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(poll, 8000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
  window.addEventListener('focus', () => poll());
}

export async function syncNow() {
  if (store.mode !== 'cloud' || !sb) return;
  await doSave();
  await poll();
  busEmit('sync');
}
