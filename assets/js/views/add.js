import { store, mutate, stamp } from '../store.js';
import { openModal, closeModal, uid, icon, esc, parseAmount, toLocalInput, fromLocalInput, toast, confirmDialog } from '../utils.js';
import { activePlatforms, activeCategories } from '../domain.js';
import { emit as busEmit } from '../bus.js';

const LAST_KEY = 'xm_last';
function getLast() { try { return JSON.parse(localStorage.getItem(LAST_KEY) || '{}'); } catch (e) { return {}; } }
function setLast(v) { try { localStorage.setItem(LAST_KEY, JSON.stringify(v)); } catch (e) { /* */ } }

export function openRecordSheet(opts = {}) {
  const s = store.state;
  const plats = activePlatforms(s);
  if (!plats.length) { toast('请先在「我的 → 平台管理」里添加平台'); return; }
  const editing = opts.id ? (s.records || []).find(r => r.id === opts.id) : null;
  const last = getLast();

  let type = 'expense';
  if (editing) type = editing.type;
  else if (opts.preset && opts.preset.type) type = opts.preset.type;

  let categoryId = editing ? editing.categoryId : null;
  if (!categoryId && type !== 'transfer') {
    const cats = activeCategories(s, type);
    const wanted = last[type] && last[type].categoryId;
    categoryId = (cats.find(c => c.id === wanted) || cats[0] || {}).id || null;
  }
  let platformId = editing ? editing.platformId : (opts.preset && opts.preset.platformId);
  if (!platformId || !plats.find(p => p.id === platformId)) {
    const wanted = last[type] && last[type].platformId;
    platformId = (plats.find(p => p.id === wanted) || plats[0]).id;
  }
  let toPlatformId = editing ? editing.toPlatformId : (opts.preset && opts.preset.toPlatformId);
  if (!toPlatformId || !plats.find(p => p.id === toPlatformId)) {
    toPlatformId = (plats.find(p => p.id !== platformId) || plats[0]).id;
  }
  const when = editing ? editing.happenedAt : ((opts.preset && opts.preset.when) || Date.now());

  const ov = openModal(`
    <div class="sheet">
      <div class="sheet-head">
        <button class="icon-btn" data-act="close" aria-label="关闭">${icon('close')}</button>
        <div class="seg" id="seg">
          <button data-type="expense">支出</button>
          <button data-type="income">收入</button>
          <button data-type="transfer">转账</button>
        </div>
        ${editing ? `<button class="icon-btn danger" data-act="del" aria-label="删除">${icon('trash')}</button>` : `<span style="width:36px"></span>`}
      </div>
      <div class="amount-row">
        <span class="cur">¥</span>
        <input id="amt" class="amt-input" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${editing ? (editing.amount / 100).toFixed(2) : ''}">
      </div>
      <div class="sheet-body">
        <div class="fld" id="fld-cat">
          <div class="fld-label">分类</div>
          <div class="chips" id="cats"></div>
        </div>
        <div class="fld">
          <div class="fld-label" id="plat-label">平台</div>
          <div class="chips" id="plats"></div>
        </div>
        <div class="fld" id="fld-to" hidden>
          <div class="fld-label">转到</div>
          <div class="chips" id="plats2"></div>
        </div>
        <div class="fld">
          <div class="fld-label">备注</div>
          <input id="note" class="input" placeholder="写点什么（选填）" value="${esc(editing ? (editing.note || '') : '')}">
        </div>
        <div class="fld">
          <div class="fld-label">时间</div>
          <input id="when" class="input" type="datetime-local" value="${toLocalInput(when)}">
        </div>
      </div>
      <div class="sheet-foot">
        <button class="btn btn-primary btn-block" id="save-btn">保存</button>
      </div>
    </div>`, { backdropClose: false });

  const q = sel => ov.querySelector(sel);
  const amtEl = q('#amt'), noteEl = q('#note'), whenEl = q('#when');
  const catsEl = q('#cats'), platsEl = q('#plats'), plats2El = q('#plats2');

  const chip = (p, attr, sel) =>
    `<button class="chip ${p.id === sel ? 'on' : ''}" ${attr}="${esc(p.id)}"><span class="dot" style="background:${p.color || '#C9C2BA'}"></span>${esc(p.name)}</button>`;

  function refresh() {
    ov.querySelectorAll('#seg button').forEach(b => b.classList.toggle('on', b.dataset.type === type));
    q('#fld-cat').hidden = type === 'transfer';
    q('#fld-to').hidden = type !== 'transfer';
    q('#plat-label').textContent = type === 'transfer' ? '从哪个平台转出' : '平台';
    catsEl.innerHTML = type === 'transfer' ? ''
      : activeCategories(s, type).map(c => `<button class="chip ${c.id === categoryId ? 'on' : ''}" data-cat="${esc(c.id)}">${esc(c.name)}</button>`).join('');
    platsEl.innerHTML = plats.map(p => chip(p, 'data-plat', platformId)).join('');
    plats2El.innerHTML = plats.map(p => chip(p, 'data-plat2', toPlatformId)).join('');
  }
  refresh();

  function save() {
    const amt = parseAmount(amtEl.value);
    if (!amt || amt <= 0) { toast('请输入正确的金额'); amtEl.focus(); return; }
    if (type === 'transfer' && platformId === toPlatformId) { toast('转出和转入不能是同一个平台'); return; }
    if (type !== 'transfer' && !categoryId) { toast('请选择分类'); return; }
    const whenMs = fromLocalInput(whenEl.value) || Date.now();
    const data = {
      type, amount: amt,
      categoryId: type === 'transfer' ? null : categoryId,
      platformId,
      toPlatformId: type === 'transfer' ? toPlatformId : null,
      note: noteEl.value.trim(),
      happenedAt: whenMs,
      updatedAt: stamp(),
    };
    if (editing) {
      mutate(st => { const r = st.records.find(x => x.id === editing.id); if (r) Object.assign(r, data); });
    } else {
      const rec = { id: uid('r_'), ...data, createdAt: Date.now() };
      mutate(st => { st.records.push(rec); });
      const l = getLast();
      l[type] = { categoryId: type === 'transfer' ? null : categoryId, platformId };
      setLast(l);
    }
    closeModal(ov);
    toast(editing ? '已更新' : '已记录');
    busEmit('rerender');
  }

  function del() {
    confirmDialog('删除这条记录？', { okText: '删除', danger: true }).then(ok => {
      if (!ok) return;
      mutate(st => { const r = st.records.find(x => x.id === editing.id); if (r) { r.deleted = true; r.updatedAt = stamp(); } });
      closeModal(ov);
      toast('已删除');
      busEmit('rerender');
    });
  }

  ov.addEventListener('click', e => {
    const seg = e.target.closest('#seg button');
    if (seg) {
      const t = seg.dataset.type;
      if (t === type) return;
      type = t;
      if (type !== 'transfer') {
        const cats = activeCategories(s, type);
        if (!cats.find(c => c.id === categoryId)) categoryId = (cats[0] || {}).id || null;
      } else if (platformId === toPlatformId) {
        toPlatformId = (plats.find(p => p.id !== platformId) || plats[0]).id;
      }
      refresh();
      return;
    }
    const c = e.target.closest('[data-cat]');
    if (c) { categoryId = c.dataset.cat; refresh(); return; }
    const p = e.target.closest('[data-plat]');
    if (p) { platformId = p.dataset.plat; refresh(); return; }
    const p2 = e.target.closest('[data-plat2]');
    if (p2) { toPlatformId = p2.dataset.plat2; refresh(); return; }
    if (e.target.closest('[data-act="close"]')) { closeModal(ov); return; }
    if (e.target.closest('[data-act="del"]')) { del(); return; }
    if (e.target.closest('#save-btn')) { save(); }
  });

  amtEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  noteEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  setTimeout(() => { if (!editing) amtEl.focus(); }, 80);
}
