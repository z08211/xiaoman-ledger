import { store, mutate, stamp, syncNow } from '../store.js';
import {
  $, openModal, closeModal, confirmDialog, toast, icon, esc, money, fmtNumber, fmtTime,
  fmtDateTime, dayKey, downloadFile, parseAmount, parseSignedAmount, centsToInput, uid, hashPass,
  BG_KEY, BG_PRESETS, applyBackground,
} from '../utils.js';
import { activePlatforms, activeCategories, liveRecords, computeBalances, platformName, categoryName, categoryColor } from '../domain.js';
import { emit as busEmit } from '../bus.js';

/* ================= 我的 ================= */
export function renderMe(el) {
  const s = store.state;
  const cloud = store.mode === 'cloud';
  let syncText, dotCls = '';
  if (!cloud) { syncText = '本地模式（仅本机保存）'; }
  else if (store.syncError) { syncText = '云同步异常，已存本机'; dotCls = 'err'; }
  else { syncText = '云同步已连接' + (store.lastSyncAt ? ' · 同步于 ' + fmtTime(store.lastSyncAt) : ''); dotCls = 'ok'; }

  const menuItem = (ic, label, o = {}) => {
    const inner = `<span class="mrow-ico ${o.danger ? 'danger' : ''}">${icon(ic)}</span><span class="mrow-title ${o.danger ? 'danger' : ''}">${esc(label)}</span>${icon('right', 16)}`;
    return o.href ? `<a class="mrow" href="${o.href}">${inner}</a>` : `<button class="mrow" data-act="${o.act}">${inner}</button>`;
  };

  el.innerHTML = `
    <div class="page-head"><div class="page-title">我的</div></div>
    <div class="card me-head">
      <img class="me-logo" src="assets/img/icon-192.png" alt="">
      <div style="min-width:0">
        <div class="me-name">小满账本</div>
        <div class="me-sub"><span class="sync-dot ${dotCls}" style="display:inline-block;vertical-align:middle;margin-right:5px"></span>${syncText}</div>
      </div>
      ${cloud ? `<button class="btn btn-ghost mini" id="sync-now">${icon('refresh', 15)} 同步</button>` : ''}
    </div>
    <div class="card menu">
      ${menuItem('image', '外观背景', { act: 'appearance' })}
      ${menuItem('lock', '修改访问口令', { act: 'passcode' })}
      ${menuItem('wallet', '平台管理', { href: '#/me/platforms' })}
      ${menuItem('tag', '分类管理', { href: '#/me/categories' })}
      ${menuItem('sliders', '预算设置', { href: '#/me/budget' })}
    </div>
    <div class="card menu">
      ${menuItem('download', '导出明细 CSV', { act: 'export-csv' })}
      ${menuItem('download', '导出 JSON 备份', { act: 'export-json' })}
      ${menuItem('sparkle', '填入示例数据', { act: 'sample-fill' })}
      ${menuItem('trash', '清空示例数据', { act: 'sample-clear' })}
      ${menuItem('trash', '清空全部记录', { act: 'wipe', danger: true })}
    </div>
    <div class="about">小满账本 v1.0.0 · 小得盈满，记好每一笔</div>`;

  el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => handleAct(b.dataset.act, el)));
  const syncBtn = $('#sync-now', el);
  if (syncBtn) syncBtn.addEventListener('click', async () => {
    toast('正在同步…');
    await syncNow();
    toast(store.syncError ? '同步失败，已存本机' : '已同步');
    renderMe(el);
  });
}

function handleAct(act, el) {
  if (act === 'appearance') openAppearanceModal();
  else if (act === 'passcode') openPasscodeModal();
  else if (act === 'export-csv') exportCsv();
  else if (act === 'export-json') exportJson();
  else if (act === 'sample-fill') fillSample();
  else if (act === 'sample-clear') clearSample();
  else if (act === 'wipe') wipeAll();
}

/* ================= 导出 ================= */
function csvCell(v) {
  v = String(v ?? '');
  return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

function exportCsv() {
  const s = store.state;
  const typeName = { expense: '支出', income: '收入', transfer: '转账' };
  const rows = liveRecords(s).slice().sort((a, b) => a.happenedAt - b.happenedAt);
  const lines = ['时间,类型,金额(元),分类,平台,转入平台,备注'];
  for (const r of rows) {
    lines.push([
      fmtDateTime(r.happenedAt), typeName[r.type] || r.type, (r.amount / 100).toFixed(2),
      r.type === 'transfer' ? '' : categoryName(s, r.type, r.categoryId),
      platformName(s, r.platformId), r.toPlatformId ? platformName(s, r.toPlatformId) : '',
      r.note || '',
    ].map(csvCell).join(','));
  }
  downloadFile(`小满账本_明细_${dayKey(Date.now())}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  toast('已导出 CSV');
}

function exportJson() {
  downloadFile(`小满账本_备份_${dayKey(Date.now())}.json`, JSON.stringify(store.state, null, 2), 'application/json');
  toast('已导出备份');
}

/* ================= 外观背景 ================= */
function openAppearanceModal() {
  const cur = localStorage.getItem(BG_KEY) || 'default';
  const presetHtml = BG_PRESETS.map(p => `<button class="bg-opt ${cur === p.id ? 'on' : ''}" data-bg="${p.id}"><img src="${p.img}" alt=""><span>${p.name}</span></button>`).join('');
  const customOn = cur.startsWith('data:');
  const customHtml = customOn ? `<img src="${cur}" alt="">` : `<span class="up">${icon('upload', 20)}</span>`;
  const ov = openModal(`<div class="sheet small">
    <div class="sheet-head" style="margin-bottom:10px">
      <div class="card-title" style="font-size:17px;margin:0">外观背景</div>
      <button class="icon-btn" data-close>${icon('close')}</button>
    </div>
    <div class="bg-opts" style="max-height:56vh;overflow-y:auto">
      ${presetHtml}
      <button class="bg-opt ${cur === 'plain' ? 'on' : ''}" data-bg="plain"><span class="sw"></span><span>纯色（无背景图）</span></button>
      <label class="bg-opt ${customOn ? 'on' : ''}" style="cursor:pointer">${customHtml}<span>上传自定义图片</span><input type="file" accept="image/*" id="bg-file" hidden></label>
    </div>
    <div class="gate-note" style="text-align:left">背景图只保存在当前设备，不影响账本数据。</div>
  </div>`);
  ov.querySelector('[data-close]').onclick = () => closeModal(ov);
  ov.querySelectorAll('[data-bg]').forEach(b => {
    b.onclick = () => {
      localStorage.setItem(BG_KEY, b.dataset.bg);
      applyBackground(); closeModal(ov); toast('背景已更换'); busEmit('rerender');
    };
  });
  ov.querySelector('#bg-file').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1600;
        const scale = Math.min(1, maxW / img.width);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let dataUrl;
        try { dataUrl = c.toDataURL('image/jpeg', 0.82); } catch (err) { toast('图片处理失败'); return; }
        try { localStorage.setItem(BG_KEY, dataUrl); } catch (err) { toast('图片太大，换一张小一点的'); return; }
        applyBackground(); closeModal(ov); toast('背景已更换'); busEmit('rerender');
      };
      img.onerror = () => toast('无法读取这张图片');
      img.src = reader.result;
    };
    reader.readAsDataURL(f);
  });
}

/* ================= 修改口令 ================= */
function openPasscodeModal() {
  const s = store.state;
  const hasOld = !!s.settings.passcodeHash;
  const ov = openModal(`<div class="sheet small">
    <div class="sheet-head" style="margin-bottom:12px">
      <div class="card-title" style="font-size:17px;margin:0">修改访问口令</div>
      <button class="icon-btn" data-close>${icon('close')}</button>
    </div>
    <div class="gate-form">
      ${hasOld ? '<input class="input" id="pc-old" type="password" placeholder="当前口令" autocomplete="off">' : ''}
      <input class="input" id="pc-new" type="password" placeholder="新口令（4-12位）" autocomplete="off">
      <input class="input" id="pc-new2" type="password" placeholder="再输一次新口令" autocomplete="off">
      <div class="gate-err" id="pc-err"></div>
      <button class="btn btn-primary btn-block" id="pc-save">保存</button>
    </div>
    <div class="gate-note" style="text-align:left">修改后，其他已记住口令的设备需要输入新口令才能进入。</div>
  </div>`);
  ov.querySelector('[data-close]').onclick = () => closeModal(ov);
  ov.querySelector('#pc-save').onclick = () => {
    const errEl = ov.querySelector('#pc-err');
    errEl.textContent = '';
    if (hasOld) {
      const old = ov.querySelector('#pc-old').value;
      if (hashPass(old) !== s.settings.passcodeHash) { errEl.textContent = '当前口令不正确'; return; }
    }
    const n1 = ov.querySelector('#pc-new').value;
    const n2 = ov.querySelector('#pc-new2').value;
    if (n1.length < 4 || n1.length > 12) { errEl.textContent = '新口令长度需为 4-12 位'; return; }
    if (n1 !== n2) { errEl.textContent = '两次输入的新口令不一致'; return; }
    const h = hashPass(n1);
    mutate(st => { st.settings.passcodeHash = h; st.settings.updatedAt = stamp(); });
    try { localStorage.setItem('xm_unlock', h); } catch (e) { /* */ }
    closeModal(ov);
    toast('口令已修改');
  };
  setTimeout(() => { const i = ov.querySelector('#pc-old') || ov.querySelector('#pc-new'); i && i.focus(); }, 80);
}

/* ================= 平台管理 ================= */
const PLAT_COLORS = ['#2FB45A', '#3A8BFF', '#F0B429', '#7C6BEA', '#FF7B54', '#38B2C4', '#E85D8A', '#7F8A99', '#4CAF93', '#B46CD9'];

export function renderPlatformsManage(el) {
  const s = store.state;
  const plats = activePlatforms(s);
  const balances = computeBalances(s);
  el.innerHTML = `
    <div class="page-head"><a class="icon-btn" href="#/me">${icon('back')}</a><div class="page-title">平台管理</div><span style="width:36px"></span></div>
    <div class="card menu">
      ${plats.map(p => `<div class="mrow" style="cursor:default">
        <span class="dot" style="background:${p.color || '#C9C2BA'};width:11px;height:11px"></span>
        <div class="mrow-main">
          <div class="mrow-title">${esc(p.name)}</div>
          <div class="mrow-sub">余额 ${money(balances[p.id] || 0)} · 初始 ${money(p.initial || 0)}</div>
        </div>
        <button class="icon-btn" data-edit="${esc(p.id)}" aria-label="编辑">${icon('edit', 18)}</button>
        <button class="icon-btn danger" data-del="${esc(p.id)}" aria-label="删除">${icon('trash', 18)}</button>
      </div>`).join('') || '<div class="empty"><p>还没有平台</p></div>'}
    </div>
    <button class="btn btn-primary btn-block" id="plat-add">${icon('plus', 18)} 新增平台</button>`;

  $('#plat-add', el).onclick = () => openPlatformForm(null);
  el.querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => openPlatformForm(b.dataset.edit); });
  el.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => deletePlatform(b.dataset.del); });
}

function openPlatformForm(id) {
  const s = store.state;
  const editing = id ? s.platforms.find(p => p.id === id) : null;
  let color = editing ? editing.color : PLAT_COLORS[Math.floor(Math.random() * PLAT_COLORS.length)];
  const ov = openModal(`<div class="sheet small">
    <div class="sheet-head" style="margin-bottom:10px">
      <div class="card-title" style="font-size:17px;margin:0">${editing ? '编辑平台' : '新增平台'}</div>
      <button class="icon-btn" data-close>${icon('close')}</button>
    </div>
    <div class="gate-form">
      <input class="input" id="pf-name" placeholder="平台名称（如：微信、花呗）" maxlength="12" value="${esc(editing ? editing.name : '')}">
      <input class="input" id="pf-init" inputmode="decimal" placeholder="初始余额（元，可留空；欠款可填负数）" value="${editing ? centsToInput(editing.initial) : ''}">
      <div>
        <div class="fld-label">颜色</div>
        <div class="swatches" id="pf-colors">${PLAT_COLORS.map(c => `<button class="swatch ${c === color ? 'on' : ''}" data-c="${c}" style="background:${c}" type="button"></button>`).join('')}</div>
      </div>
      <div class="gate-err" id="pf-err"></div>
      <button class="btn btn-primary btn-block" id="pf-save">保存</button>
    </div>
  </div>`);
  ov.querySelector('[data-close]').onclick = () => closeModal(ov);
  ov.querySelectorAll('[data-c]').forEach(b => {
    b.onclick = () => {
      color = b.dataset.c;
      ov.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b));
    };
  });
  ov.querySelector('#pf-save').onclick = () => {
    const errEl = ov.querySelector('#pf-err');
    errEl.textContent = '';
    const name = ov.querySelector('#pf-name').value.trim();
    if (!name) { errEl.textContent = '请输入平台名称'; return; }
    const dup = s.platforms.find(p => !p.deleted && p.name === name && (!editing || p.id !== editing.id));
    if (dup) { errEl.textContent = '已有同名平台'; return; }
    let initial = 0;
    const initRaw = ov.querySelector('#pf-init').value.trim();
    if (initRaw) {
      const v = parseSignedAmount(initRaw);
      if (isNaN(v)) { errEl.textContent = '初始余额格式不对'; return; }
      initial = v;
    }
    const t = stamp();
    if (editing) {
      mutate(st => { const p = st.platforms.find(x => x.id === editing.id); if (p) Object.assign(p, { name, initial, color, updatedAt: t }); });
    } else {
      const maxOrder = Math.max(0, ...s.platforms.map(p => p.order || 0));
      mutate(st => { st.platforms.push({ id: uid('p_'), name, initial, color, order: maxOrder + 1, updatedAt: t }); });
    }
    closeModal(ov);
    toast(editing ? '已保存' : '已添加');
    busEmit('rerender');
  };
}

function deletePlatform(id) {
  const s = store.state;
  const p = s.platforms.find(x => x.id === id);
  if (!p) return;
  confirmDialog(`删除平台「${p.name}」？\n删除后该平台的历史记录仍保留在明细中，但不再计入余额和平台统计。`, { okText: '删除', danger: true }).then(ok => {
    if (!ok) return;
    mutate(st => { const x = st.platforms.find(y => y.id === id); if (x) { x.deleted = true; x.updatedAt = stamp(); } });
    toast('已删除');
    busEmit('rerender');
  });
}

/* ================= 分类管理 ================= */
let catTab = 'expense';

export function renderCategoriesManage(el) {
  const s = store.state;
  const cats = activeCategories(s, catTab);
  el.innerHTML = `
    <div class="page-head"><a class="icon-btn" href="#/me">${icon('back')}</a><div class="page-title">分类管理</div><span style="width:36px"></span></div>
    <div style="margin-bottom:12px;text-align:center">
      <div class="seg" id="ct-seg">
        <button data-t="expense" class="${catTab === 'expense' ? 'on' : ''}">支出分类</button>
        <button data-t="income" class="${catTab === 'income' ? 'on' : ''}">收入分类</button>
      </div>
    </div>
    <div class="card menu">
      ${cats.map(c => `<div class="mrow" style="cursor:default">
        <span class="dot" style="background:${categoryColor(s, catTab, c.id)};width:11px;height:11px"></span>
        <span class="mrow-title">${esc(c.name)}</span>
        <button class="icon-btn" data-ren="${esc(c.id)}" aria-label="重命名">${icon('edit', 18)}</button>
        <button class="icon-btn danger" data-del="${esc(c.id)}" aria-label="删除">${icon('trash', 18)}</button>
      </div>`).join('') || '<div class="empty"><p>还没有分类</p></div>'}
    </div>
    <div class="card pad" style="display:flex;gap:8px;align-items:center">
      <input class="input" id="ct-new" placeholder="新增${catTab === 'expense' ? '支出' : '收入'}分类" maxlength="10">
      <button class="btn btn-primary" id="ct-add" style="flex:none">${icon('plus', 18)} 添加</button>
    </div>`;

  el.querySelectorAll('#ct-seg button').forEach(b => {
    b.onclick = () => { if (catTab !== b.dataset.t) { catTab = b.dataset.t; renderCategoriesManage(el); } };
  });
  $('#ct-add', el).onclick = () => {
    const inp = $('#ct-new', el);
    const name = inp.value.trim();
    if (!name) { toast('请输入分类名称'); return; }
    if (activeCategories(s, catTab).some(c => c.name === name)) { toast('已有同名分类'); return; }
    const t = stamp();
    mutate(st => { st.categories[catTab].push({ id: uid('c_'), name, updatedAt: t }); });
    toast('已添加');
    busEmit('rerender');
  };
  $('#ct-new', el).addEventListener('keydown', e => { if (e.key === 'Enter') $('#ct-add', el).click(); });
  el.querySelectorAll('[data-ren]').forEach(b => { b.onclick = () => renameCategory(b.dataset.ren); });
  el.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => deleteCategory(b.dataset.del); });
}

function renameCategory(id) {
  const s = store.state;
  const c = (s.categories[catTab] || []).find(x => x.id === id);
  if (!c) return;
  const ov = openModal(`<div class="sheet small">
    <div class="sheet-head" style="margin-bottom:10px">
      <div class="card-title" style="font-size:17px;margin:0">重命名分类</div>
      <button class="icon-btn" data-close>${icon('close')}</button>
    </div>
    <div class="gate-form">
      <input class="input" id="rn-name" maxlength="10" value="${esc(c.name)}">
      <div class="gate-err" id="rn-err"></div>
      <button class="btn btn-primary btn-block" id="rn-save">保存</button>
    </div>
  </div>`);
  ov.querySelector('[data-close]').onclick = () => closeModal(ov);
  ov.querySelector('#rn-save').onclick = () => {
    const name = ov.querySelector('#rn-name').value.trim();
    const errEl = ov.querySelector('#rn-err');
    if (!name) { errEl.textContent = '请输入名称'; return; }
    if ((s.categories[catTab] || []).some(x => !x.deleted && x.id !== id && x.name === name)) { errEl.textContent = '已有同名分类'; return; }
    mutate(st => { const x = st.categories[catTab].find(y => y.id === id); if (x) { x.name = name; x.updatedAt = stamp(); } });
    closeModal(ov);
    toast('已修改');
    busEmit('rerender');
  };
}

function deleteCategory(id) {
  const s = store.state;
  const c = (s.categories[catTab] || []).find(x => x.id === id);
  if (!c) return;
  const used = liveRecords(s).filter(r => r.categoryId === id).length;
  const tip = used ? `该分类下有 ${used} 条记录，删除后记录仍保留，分类显示为「其他」。` : '';
  confirmDialog(`删除分类「${c.name}」？${tip ? '\n' + tip : ''}`, { okText: '删除', danger: true }).then(ok => {
    if (!ok) return;
    mutate(st => { const x = st.categories[catTab].find(y => y.id === id); if (x) { x.deleted = true; x.updatedAt = stamp(); } });
    toast('已删除');
    busEmit('rerender');
  });
}

/* ================= 预算 ================= */
export function renderBudget(el) {
  const s = store.state;
  const now = new Date();
  const mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const mEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const cats = activeCategories(s, 'expense');
  const cb = s.settings.categoryBudget || {};
  const spent = new Map();
  for (const r of liveRecords(s)) {
    if (r.type === 'expense' && r.happenedAt >= mStart && r.happenedAt < mEnd) {
      spent.set(r.categoryId, (spent.get(r.categoryId) || 0) + r.amount);
    }
  }
  const spentTotal = [...spent.values()].reduce((a, b) => a + b, 0);

  el.innerHTML = `
    <div class="page-head"><a class="icon-btn" href="#/me">${icon('back')}</a><div class="page-title">预算设置</div><span style="width:36px"></span></div>
    <section class="card pad" style="margin-bottom:14px">
      <div class="card-title">每月总预算</div>
      <input class="input" id="b-total" inputmode="decimal" placeholder="留空表示不设预算" value="${centsToInput(s.settings.monthlyBudget || 0)}">
      <div class="bud-hint">本月已支出 ${money(spentTotal)}</div>
    </section>
    <section class="card pad" style="margin-bottom:14px">
      <div class="card-title">分类预算（选填）</div>
      ${cats.map(c => `<div class="bud-row">
        <span>${esc(c.name)}</span>
        <input class="input mini" data-b="${esc(c.id)}" inputmode="decimal" placeholder="不限" value="${centsToInput(cb[c.id] || 0)}">
        <small style="width:92px;text-align:right;color:var(--muted);font-size:12px;flex:none">已用 ${money(spent.get(c.id) || 0)}</small>
      </div>`).join('')}
    </section>
    <button class="btn btn-primary btn-block" id="b-save">保存预算</button>`;

  $('#b-save', el).onclick = () => {
    const totalRaw = $('#b-total', el).value.trim();
    let total = 0;
    if (totalRaw) {
      const v = parseAmount(totalRaw);
      if (v == null) { toast('总预算金额格式不对'); return; }
      total = v;
    }
    const newCb = {};
    let bad = false;
    el.querySelectorAll('[data-b]').forEach(inp => {
      const raw = inp.value.trim();
      if (!raw) return;
      const v = parseAmount(raw);
      if (v == null) { bad = true; return; }
      if (v > 0) newCb[inp.dataset.b] = v;
    });
    if (bad) { toast('分类预算金额格式不对'); return; }
    mutate(st => { st.settings.monthlyBudget = total; st.settings.categoryBudget = newCb; st.settings.updatedAt = stamp(); });
    toast('预算已保存');
    busEmit('rerender');
  };
}

/* ================= 示例数据 ================= */
const SAMPLE_BACKUP_KEY = 'xm_sample_initials';
const SAMPLE_INITIALS = { p_wechat: 52000, p_alipay: 128050, p_cash: 20000, p_bank: 300000, p_campus: 18000, p_water: 5000 };

function fillSample() {
  const s = store.state;
  if (liveRecords(s).some(r => r.sample)) { toast('已经填过示例数据了'); return; }
  confirmDialog('将填入一批示例记录和示例余额，方便查看统计效果。\n随时可以在「我的 → 清空示例数据」里一键清掉。').then(ok => {
    if (!ok) return;
    const backup = {};
    for (const p of s.platforms) backup[p.id] = p.initial || 0;
    try { localStorage.setItem(SAMPLE_BACKUP_KEY, JSON.stringify(backup)); } catch (e) { /* */ }

    const now = new Date();
    let seed = 20270101;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const t = stamp();
    const at = (daysAgo, hh, mm) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hh, mm, 0, 0).getTime();
    const recs = [];
    const add = (happenedAt, type, yuan, categoryId, platformId, note, extra = {}) => recs.push({
      id: uid('s_'), type, amount: Math.round(yuan * 100), categoryId, platformId, toPlatformId: null,
      note, happenedAt, createdAt: happenedAt, updatedAt: t, sample: true, ...extra,
    });

    for (let d = 1; d <= 35; d++) {
      if (rnd() < 0.7) add(at(d, 7 + Math.floor(rnd() * 2), Math.floor(rnd() * 60)), 'expense', 4 + Math.floor(rnd() * 8) + 0.5, 'c_snack', rnd() < 0.5 ? 'p_alipay' : 'p_wechat', pick(['早餐 包子豆浆', '早餐 手抓饼', '早餐 粥和鸡蛋']));
      if (rnd() < 0.8) add(at(d, 11 + Math.floor(rnd() * 2), Math.floor(rnd() * 60)), 'expense', 10 + Math.floor(rnd() * 15) + 0.5, 'c_food', rnd() < 0.5 ? 'p_campus' : 'p_wechat', pick(['午饭 食堂', '午饭 黄焖鸡', '午饭 盖浇饭', '午饭 麻辣烫']));
      if (rnd() < 0.7) add(at(d, 17 + Math.floor(rnd() * 3), Math.floor(rnd() * 60)), 'expense', 12 + Math.floor(rnd() * 20) + 0.5, 'c_food', rnd() < 0.5 ? 'p_wechat' : 'p_alipay', pick(['晚饭 外卖', '晚饭 食堂', '晚饭 米线', '晚饭 蛋炒饭']));
      if (rnd() < 0.3) add(at(d, 15 + Math.floor(rnd() * 4), Math.floor(rnd() * 60)), 'expense', 8 + Math.floor(rnd() * 12), 'c_snack', 'p_wechat', pick(['奶茶', '咖啡', '水果捞', '冰淇淋']));
      if (rnd() < 0.25) add(at(d, 8 + Math.floor(rnd() * 10), Math.floor(rnd() * 60)), 'expense', 2 + Math.floor(rnd() * 5), 'c_transport', 'p_alipay', pick(['公交', '地铁', '共享单车']));
      if (rnd() < 0.12) add(at(d, 14 + Math.floor(rnd() * 6), Math.floor(rnd() * 60)), 'expense', 26 + Math.floor(rnd() * 100) + 0.9, 'c_shop', rnd() < 0.5 ? 'p_wechat' : 'p_alipay', pick(['日用品 淘宝', '洗发水', '袜子', '手机壳', '超市采购']));
      if (rnd() < 0.08) add(at(d, 19 + Math.floor(rnd() * 3), Math.floor(rnd() * 60)), 'expense', 15 + Math.floor(rnd() * 45), 'c_fun', 'p_alipay', pick(['电影票', '游戏充值', 'KTV', '桌游']));
      if (rnd() < 0.05) add(at(d, 10, Math.floor(rnd() * 60)), 'expense', 10 + Math.floor(rnd() * 40), 'c_study', 'p_alipay', pick(['笔记本', '打印资料', '网课', '文具']));
    }

    // 生活费 / 兼职 / 红包
    const thisMonth1 = new Date(now.getFullYear(), now.getMonth(), 1, 9, 30).getTime();
    const prevMonth1 = new Date(now.getFullYear(), now.getMonth() - 1, 1, 9, 30).getTime();
    add(thisMonth1, 'income', 1500, 'ci_life', 'p_wechat', '生活费');
    add(prevMonth1, 'income', 1500, 'ci_life', 'p_wechat', '生活费');
    add(prevMonth1 + 9 * 86400000, 'income', 200, 'ci_parttime', 'p_alipay', '兼职 发传单');
    add(prevMonth1 + 14 * 86400000, 'income', 66.6, 'ci_red', 'p_wechat', '红包');

    // 转账
    recs.push({ id: uid('s_'), type: 'transfer', amount: 10000, categoryId: null, platformId: 'p_wechat', toPlatformId: 'p_campus', note: '校园卡充值', happenedAt: at(3, 12, 20), createdAt: Date.now(), updatedAt: t, sample: true });
    recs.push({ id: uid('s_'), type: 'transfer', amount: 3000, categoryId: null, platformId: 'p_wechat', toPlatformId: 'p_water', note: '水卡充值', happenedAt: at(6, 9, 10), createdAt: Date.now(), updatedAt: t, sample: true });

    // 其他类别
    add(at(8, 20, 15), 'expense', 50, 'c_live', 'p_alipay', '话费充值');
    add(at(11, 16, 40), 'expense', 28.5, 'c_med', 'p_wechat', '感冒药');
    add(at(13, 18, 0), 'expense', 88, 'c_social', 'p_wechat', '同学聚餐 AA');
    add(at(5, 13, 30), 'expense', 9.9, 'c_daily', 'p_wechat', '洗衣液');

    mutate(st => {
      for (const p of st.platforms) {
        if (SAMPLE_INITIALS[p.id] != null) { p.initial = SAMPLE_INITIALS[p.id]; p.updatedAt = t; }
      }
      st.records.push(...recs);
    });
    toast('示例数据已填入');
    busEmit('rerender');
  });
}

function clearSample() {
  const s = store.state;
  const count = (s.records || []).filter(r => r.sample && !r.deleted).length;
  if (!count) { toast('没有示例数据'); return; }
  confirmDialog(`将删除 ${count} 条示例记录并恢复平台初始余额，继续？`, { okText: '清空示例', danger: true }).then(ok => {
    if (!ok) return;
    let backup = null;
    try { backup = JSON.parse(localStorage.getItem(SAMPLE_BACKUP_KEY) || 'null'); } catch (e) { /* */ }
    mutate(st => {
      const t = stamp();
      for (const r of st.records) if (r.sample && !r.deleted) { r.deleted = true; r.updatedAt = t; }
      if (backup) for (const p of st.platforms) if (backup[p.id] != null) { p.initial = backup[p.id]; p.updatedAt = t; }
    });
    try { localStorage.removeItem(SAMPLE_BACKUP_KEY); } catch (e) { /* */ }
    toast('示例数据已清空');
    busEmit('rerender');
  });
}

function wipeAll() {
  const count = liveRecords(store.state).length;
  if (!count) { toast('本来就没有记录'); return; }
  confirmDialog(`确定清空全部 ${count} 条记录吗？\n清空后无法恢复（建议先导出备份）。`, { okText: '全部清空', danger: true }).then(ok => {
    if (!ok) return;
    mutate(st => {
      const t = stamp();
      for (const r of st.records) if (!r.deleted) { r.deleted = true; r.updatedAt = t; }
    });
    toast('已清空全部记录');
    busEmit('rerender');
  });
}
