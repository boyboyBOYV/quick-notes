/* ---------- 8. 详情 ---------- */
function openDetail(id) {
  const n = db.notes.find(x => x.id === id);
  if (!n) return;
  const cat = catOf(n.catId);
  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head divided">
        <button class="sh-btn" id="dClose">关闭</button>
        <div class="sh-title">笔记</div>
        <button class="sh-btn strong" id="dEdit">编辑</button>
      </div>
      <div class="sh-body">
        <div class="sd">
          <div class="sd-meta">
            <button class="tag" id="dCat"><i style="background:${cat.c}"></i><span>${esc(cat.name)}</span></button>
            <span class="tm">${fullStamp(n.c)}</span>
          </div>
          ${(n.u && n.c && n.u - n.c > 60000) ? `<div class="sd-edited">修改于 ${fullStamp(n.u)}</div>` : ''}
          ${n.text ? `<div class="sd-text">${esc(n.text)}</div>` : ''}
          ${(n.imgs && n.imgs.length) ? `<div class="sd-imgs">${n.imgs.map((s, i) => `<img src="${s}" alt="" data-view="${i}">`).join('')}</div>` : ''}
          <div class="sd-acts">
            <button class="act" id="dMove">改分类</button>
            <button class="act danger" id="dDel">删除</button>
          </div>
        </div>
      </div>`
  });

  $('#dClose').addEventListener('click', closeSheet);
  $('#dEdit').addEventListener('click', () => { closeSheet(); setTimeout(() => openCompose(id), 220); });
  $('#dCat').addEventListener('click', () => openCatPicker(id));
  $('#dMove').addEventListener('click', () => openCatPicker(id));
  $('#dDel').addEventListener('click', () => {
    closeSheet();
    setTimeout(() => delNote(id), 200);
  });
  $$('#sheetBody [data-view]').forEach(img => img.addEventListener('click', () => viewImage(img.src)));
}

function delNote(id) {
  const n = db.notes.find(x => x.id === id);
  if (!n) return;
  n.del = true; n.u = Date.now();
  persist(); renderHome(); renderCats();
  toast('已删除');
  scheduleSync();
}

/* 快速改分类 */
function openCatPicker(id) {
  const n = db.notes.find(x => x.id === id);
  if (!n) return;
  const chips = db.cats.map(c => `<button class="chip${c.id === n.catId ? ' on' : ''}" data-pick="${c.id}"><i class="d" style="background:${c.c}"></i><span>${esc(c.name)}</span></button>`).join('');
  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head"><button class="sh-btn" id="pCancel">取消</button><div class="sh-title">归类到</div><button class="sh-btn" style="visibility:hidden">取消</button></div>
      <div class="sh-body">
        <div class="c-cats" id="pickWrap" style="flex-wrap:wrap;overflow:visible;padding:8px 18px 4px">${chips}</div>
      </div>`
  });
  $('#pCancel').addEventListener('click', closeSheet);
  $('#pickWrap').addEventListener('click', e => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    n.catId = b.dataset.pick; n.u = Date.now();
    persist(); renderHome(); renderCats();
    closeSheet();
    toast('已归到「' + catOf(n.catId).name + '」');
    scheduleSync();
  });
}

/* ---------- 9. 分类管理 ---------- */
function openCatEditor(catId) {
  const isNew = !catId;
  let cat = isNew ? { id: '', name: '', c: COLORS[db.cats.length % COLORS.length] } : Object.assign({}, db.cats.find(c => c.id === catId));
  if (!cat.id && !isNew) return;
  let picked = cat.c;

  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head">
        <button class="sh-btn" id="kCancel">取消</button>
        <div class="sh-title">${isNew ? '新建分类' : '编辑分类'}</div>
        <button class="sh-btn strong" id="kSave">完成</button>
      </div>
      <div class="sh-body sheet-pad">
        <p class="field-label">名称</p>
        <input class="input" id="kName" maxlength="10" placeholder="比如：法律常识" value="${esc(cat.name)}">
        <p class="field-label" style="margin-top:20px">颜色</p>
        <div class="swatches" id="kColors">
          ${COLORS.map(c => `<button class="sw${c === picked ? ' on' : ''}" data-color="${c}" style="background:${c};color:${c}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="opacity:${c === picked ? 1 : 0}"><path d="M4.5 12.5l5 5 10-11"/></svg>
          </button>`).join('')}
        </div>
        ${isNew ? '' : `<button class="big danger" id="kDel" style="margin-top:24px">删除这个分类</button>`}
      </div>`
  });

  $('#kCancel').addEventListener('click', closeSheet);
  $('#kColors').addEventListener('click', e => {
    const b = e.target.closest('[data-color]');
    if (!b) return;
    picked = b.dataset.color;
    $$('#kColors .sw').forEach(s => {
      const on = s.dataset.color === picked;
      s.classList.toggle('on', on);
      s.querySelector('svg').style.opacity = on ? 1 : 0;
    });
  });
  $('#kSave').addEventListener('click', () => {
    const name = ($('#kName').value || '').trim();
    if (!name) { toast('给分类起个名字'); return; }
    const now = Date.now();
    if (isNew) {
      db.cats.push({ id: 'c_' + uid(), name, c: picked, u: now });
    } else {
      const c = db.cats.find(x => x.id === catId);
      c.name = name; c.c = picked; c.u = now;
    }
    closeSheet();
    persist(); renderCats(); renderHome();
    toast(isNew ? '分类已添加' : '已保存');
    scheduleSync();
  });
  const delBtn = $('#kDel');
  if (delBtn) delBtn.addEventListener('click', () => {
    if (db.cats.length <= 2) { toast('至少保留两个分类'); return; }
    db.cats = db.cats.filter(c => c.id !== catId);
    db.notes.forEach(n => { if (n.catId === catId && !n.del) { n.catId = ''; n.u = Date.now(); } });
    closeSheet();
    persist(); renderCats(); renderHome();
    toast('分类已删除');
    scheduleSync();
  });
  setTimeout(() => { const el = $('#kName'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 400);
}

/* ---------- 10. 同步 ---------- */
const SYNC_BASE = 'https://jsonblob.com/api/jsonBlob';

async function fetchT(url, opts, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 12000);
  try {
    const r = await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
    return r;
  } finally {
    clearTimeout(timer);
  }
}

async function cloudCreate(doc) {
  const r = await fetchT(SYNC_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(doc)
  }, 15000);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  let id = '';
  const loc = r.headers.get('Location') || r.headers.get('location');
  if (loc) id = loc.split('/').filter(Boolean).pop();
  if (!id) {
    try { const j = await r.clone().json(); id = j.id || j.blobId || j.key || ''; } catch (e) { }
  }
  return id;
}
async function cloudGet(id) {
  const r = await fetchT(SYNC_BASE + '/' + encodeURIComponent(id), { headers: { 'Accept': 'application/json' }, cache: 'no-store' }, 12000);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return await r.json();
}
async function cloudPut(id, doc) {
  const r = await fetchT(SYNC_BASE + '/' + encodeURIComponent(id), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(doc)
  }, 20000);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return true;
}

function snapshot() {
  return {
    v: 1,
    notes: JSON.parse(JSON.stringify(db.notes)),
    cats: JSON.parse(JSON.stringify(db.cats)),
    t: Date.now()
  };
}

function mergeDoc(a, b) {
  const map = new Map();
  const push = n => {
    const prev = map.get(n.id);
    if (!prev) { map.set(n.id, n); return; }
    const newer = (n.u || n.c || 0) >= (prev.u || prev.c || 0) ? n : prev;
    const older = newer === n ? prev : n;
    const imgs = (newer.imgs && newer.imgs.length) ? newer.imgs : (older.imgs || []);
    map.set(n.id, Object.assign({}, newer, { imgs }));
  };
  (a.notes || []).forEach(push);
  (b.notes || []).forEach(push);

  const cmap = new Map();
  (a.cats || []).forEach(c => cmap.set(c.id, c));
  (b.cats || []).forEach(c => {
    const p = cmap.get(c.id);
    if (!p || (c.u || 0) >= (p.u || 0)) cmap.set(c.id, c);
  });

  return { v: 1, notes: Array.from(map.values()), cats: Array.from(cmap.values()), t: Date.now() };
}

let syncTimer = null;
let syncing = false;
function scheduleSync() {
  if (!db.meta.auto || !db.meta.code) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncNow(true), 2200);
}

async function syncNow(silent) {
  if (!db.meta.code) { if (!silent) toast('先创建或输入同步码'); return; }
  if (syncing) return;
  syncing = true;
  syncState = 'busy'; updateSyncStatus();
  try {
    let remote = null;
    try { remote = await cloudGet(db.meta.code); } catch (e) { throw e; }
    const local = snapshot();
    const merged = remote ? mergeDoc(local, remote) : local;

    // 先在本地合并，界面立刻更新
    db.notes = merged.notes;
    db.cats = merged.cats.length ? merged.cats : db.cats;
    await doPersist();
    renderHome(); renderCats();

    await cloudPut(db.meta.code, merged);

    db.meta.last = Date.now();
    syncState = 'ok';
    await doPersist();
    updateSyncStatus();
    if (!silent) toast('已同步');
  } catch (e) {
    syncState = 'err';
    updateSyncStatus();
    if (!silent) toast('同步失败，笔记已保存在本机');
  } finally {
    syncing = false;
    renderSync();
  }
}

function bindSyncEvents() {
  const q = id => document.getElementById(id);

  if (q('btnCreate')) q('btnCreate').addEventListener('click', async () => {
    const btn = q('btnCreate');
    btn.textContent = '正在创建…'; btn.style.opacity = '.7';
    try {
      const doc = snapshot();
      const id = await cloudCreate(doc);
      if (!id) throw new Error('no id');
      db.meta.code = id;
      db.meta.last = Date.now();
      syncState = 'ok';
      await doPersist();
      renderSync();
      toast('同步码已创建');
    } catch (e) {
      btn.textContent = '创建同步码'; btn.style.opacity = '';
      toast('网络受限，暂时无法创建，请稍后再试');
    }
  });

  if (q('btnJoin')) q('btnJoin').addEventListener('click', openJoinSheet);

  if (q('btnCopy')) q('btnCopy').addEventListener('click', async () => {
    const text = db.meta.code;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text);
      else throw new Error('no clipboard');
      toast('同步码已复制');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('同步码已复制'); } catch (_) { toast('请长按复制'); }
      ta.remove();
    }
  });

  if (q('btnSync')) q('btnSync').addEventListener('click', () => syncNow(false));
  if (q('btnQR')) q('btnQR').addEventListener('click', openQR);
  if (q('btnLeave')) q('btnLeave').addEventListener('click', () => {
    db.meta.code = ''; db.meta.last = 0;
    persist(); renderSync();
    toast('已退出同步，笔记仍在本机');
  });

  const sw = q('swAuto');
  if (sw) sw.addEventListener('change', () => {
    db.meta.auto = sw.checked;
    persist();
    if (sw.checked) { toast('已开启自动同步'); scheduleSync(); }
    else toast('已关闭自动同步');
  });

  if (q('btnExport')) q('btnExport').addEventListener('click', exportData);
  if (q('btnImport')) q('btnImport').addEventListener('click', () => $('#fileImport').click());
  if (q('btnClear')) q('btnClear').addEventListener('click', confirmClear);
}

function openJoinSheet() {
  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head"><button class="sh-btn" id="jCancel">取消</button><div class="sh-title">输入同步码</div><button class="sh-btn" style="visibility:hidden">取消</button></div>
      <div class="sh-body sheet-pad">
        <p class="sheet-desc">在另一台设备「同步」页复制同步码，粘贴到这里，两端的笔记就会合并。</p>
        <input class="input code" id="jCode" placeholder="粘贴同步码" autocomplete="off" spellcheck="false">
        <button class="big primary" id="jOk" style="margin-top:16px">连接并合并</button>
      </div>`
  });
  const inp = $('#jCode');
  setTimeout(() => inp.focus(), 400);
  $('#jCancel').addEventListener('click', closeSheet);
  $('#jOk').addEventListener('click', async () => {
    const code = (inp.value || '').replace(/\s|-/g, '');
    if (!code) { toast('请输入同步码'); return; }
    const btn = $('#jOk');
    btn.textContent = '正在连接…'; btn.style.opacity = '.7';
    try {
      const remote = await cloudGet(code);
      if (!remote) { btn.textContent = '连接并合并'; btn.style.opacity = ''; toast('找不到这个同步码'); return; }
      const merged = mergeDoc(snapshot(), remote);
      db.notes = merged.notes; db.cats = merged.cats.length ? merged.cats : db.cats;
      db.meta.code = code; db.meta.last = Date.now();
      syncState = 'ok';
      await doPersist();
      await cloudPut(code, merged);
      closeSheet();
      renderHome(); renderCats(); renderSync();
      toast('已连接，笔记已合并');
    } catch (e) {
      btn.textContent = '连接并合并'; btn.style.opacity = '';
      toast('网络受限，连接失败');
    }
  });
}

function openQR() {
  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head"><button class="sh-btn" id="qClose">关闭</button><div class="sh-title">二维码配对</div><button class="sh-btn" style="visibility:hidden">关闭</button></div>
      <div class="sh-body">
        <div class="qr-wrap" id="qrBox"><span style="color:var(--text2);font-size:13px">正在生成…</span></div>
        <p class="foot" style="padding:4px 24px 24px">在另一台设备上扫这个码<br>也可以直接复制上面的同步码手动输入</p>
      </div>`
  });
  $('#qClose').addEventListener('click', closeSheet);
  drawQR(db.meta.code);
}

/* 极简二维码生成：优先用 jsDelivr 的 qrcode-generator，失败则提示 */
function drawQR(text) {
  const box = $('#qrBox');
  if (!box) return;
  const fail = () => { box.innerHTML = '<span style="color:var(--text2);font-size:13px;text-align:center;line-height:1.6">二维码加载失败<br>请直接复制同步码</span>'; };
  const done = () => {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      box.innerHTML = qr.createImgTag(6, 8);
      box.className = 'qr-wrap';
      const img = box.querySelector('img');
      if (img) { img.style.width = '188px'; img.style.height = '188px'; }
    } catch (e) { fail(); }
  };
  if (window.qrcode) { done(); return; }
  const timer = setTimeout(() => { if (!$('#qrBox img')) fail(); }, 5000);
  const load = (src, ok, bad) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => { clearTimeout(timer); ok(); }; s.onerror = bad;
    document.head.appendChild(s);
  };
  load('https://fastly.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', done, () => {
    load('https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js', done, () => { clearTimeout(timer); fail(); });
  });
}

/* 导出 / 导入 / 清空 */
async function exportData() {
  const doc = snapshot();
  const txt = JSON.stringify(doc);
  const name = '快速笔记备份_' + new Date().toISOString().slice(0, 10) + '.json';
  try {
    const file = new File([txt], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: '快速笔记备份' });
      toast('已发送备份');
      return;
    }
  } catch (e) { }
  try {
    const blob = new Blob([txt], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast('备份已导出');
  } catch (e) {
    toast('导出失败');
  }
}

$('#fileImport').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const txt = await f.text();
    const doc = JSON.parse(txt);
    if (!doc || !Array.isArray(doc.notes)) throw new Error('bad');
    const merged = mergeDoc(snapshot(), doc);
    db.notes = merged.notes;
    if (merged.cats && merged.cats.length) db.cats = merged.cats;
    await doPersist();
    renderHome(); renderCats();
    toast('已导入并合并 ' + (doc.notes || []).length + ' 条');
    scheduleSync();
  } catch (err) {
    toast('文件格式不对');
  }
});

function confirmClear() {
  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head"><button class="sh-btn" id="xCancel">取消</button><div class="sh-title">清空本机</div><button class="sh-btn" style="visibility:hidden">取消</button></div>
      <div class="sh-body sheet-pad">
        <p class="sheet-desc">会删除这台设备上的全部笔记，已同步到云端的记录在下次同步时会重新出现。确定吗？</p>
        <button class="big danger" id="xOk">清空本机笔记</button>
      </div>`
  });
  $('#xCancel').addEventListener('click', closeSheet);
  $('#xOk').addEventListener('click', async () => {
    const now = Date.now();
    db.notes.forEach(n => { n.del = true; n.u = now; });
    await doPersist();
    closeSheet();
    renderHome(); renderCats();
    toast('已清空');
    scheduleSync();
  });
}

/* ---------- 11. 图片压缩 ---------- */
function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('load fail')); };
    img.src = url;
  });
}
async function compressImage(file) {
  const img = await loadImageFile(file);
  const MAX = 1400;
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  const s = Math.min(1, MAX / Math.max(w, h));
  w = Math.max(1, Math.round(w * s));
  h = Math.max(1, Math.round(h * s));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return cv.toDataURL('image/jpeg', 0.82);
}

/* ---------- 12. 手势：滑动删除 ---------- */
(function bindSwipe() {
  const views = $('#views');
  const OPEN = -84;
  let st = null;

  views.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const row = e.target.closest('.row');
    if (!row) return;
    if (e.target.closest('.row-act')) return;
    const note = row.querySelector('.note');
    const cur = row.dataset.x ? parseFloat(row.dataset.x) : 0;
    st = { row, note, x0: e.clientX, y0: e.clientY, base: cur, axis: null, moved: false, pid: e.pointerId };
  });

  views.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.pid) return;
    const dx = e.clientX - st.x0;
    const dy = e.clientY - st.y0;
    if (!st.axis) {
      if (Math.abs(dx) > 9 || Math.abs(dy) > 9) st.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      else return;
    }
    if (st.axis !== 'x') return;
    st.moved = true;
    st.row.classList.add('dragging');
    let nx = st.base + dx;
    if (nx > 0) nx = 0;
    if (nx < OPEN - 26) nx = OPEN - 26 + (nx - (OPEN - 26)) * 0.3;
    st.note.style.transform = 'translateX(' + nx + 'px)';
    const act = st.row.querySelector('.row-act');
    if (act) act.style.opacity = String(Math.min(1, Math.abs(nx) / 46));
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  const finish = e => {
    if (!st) return;
    const row = st.row, note = st.note, moved = st.moved;
    st = null;
    row.classList.remove('dragging');
    if (!moved) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 60);
    const m = new DOMMatrixReadOnly(getComputedStyle(note).transform);
    const cur = m.m41;
    const open = cur < OPEN / 2;
    $$('.row[data-x="-84"]').forEach(r => {
      if (r !== row) { r.dataset.x = '0'; const n = r.querySelector('.note'); if (n) n.style.transform = 'translateX(0px)'; }
    });
    row.dataset.x = open ? String(OPEN) : '0';
    note.style.transform = 'translateX(' + (open ? OPEN : 0) + 'px)';
    const act = row.querySelector('.row-act');
    if (act) act.style.opacity = '';
  };
  views.addEventListener('pointerup', finish);
  views.addEventListener('pointercancel', finish);
})();

/* ---------- 13. 事件绑定 ---------- */
$('#views').addEventListener('click', e => {
  if (suppressClick) return;

  // 点列表空白处收起已滑开的行
  $$('.row[data-x="-84"]').forEach(r => {
    if (!r.contains(e.target)) {
      r.dataset.x = '0';
      const nt = r.querySelector('.note');
      if (nt) nt.style.transform = 'translateX(0px)';
    }
  });

  const delBtn = e.target.closest('[data-del]');
  if (delBtn) { delNote(delBtn.dataset.del); return; }

  const chip = e.target.closest('[data-chip]');
  if (chip) {
    ui.cat = chip.dataset.chip;
    animateNext = true;
    renderHome();
    $('#views').scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  const tag = e.target.closest('[data-tag]');
  if (tag) { openCatPicker(tag.dataset.tag); return; }

  const catCell = e.target.closest('[data-cat]');
  if (catCell) { openCatEditor(catCell.dataset.cat); return; }

  if (e.target.closest('#addCat')) { openCatEditor(null); return; }

  const go = e.target.closest('#emptyGo');
  if (go) { openCompose(); return; }

  const row = e.target.closest('.row');
  if (row) {
    if (row.dataset.x === '-84') {
      row.dataset.x = '0';
      const n = row.querySelector('.note');
      if (n) n.style.transform = 'translateX(0px)';
      return;
    }
    const img = e.target.closest('.ni img');
    if (img) { viewImage(img.src); return; }
    openDetail(row.dataset.id);
  }
});

$('#views').addEventListener('scroll', () => {
  const top = $('#views').scrollTop;
  $('#nav').classList.toggle('solid', top > 34);
  if (ui.tab === 'home') scrollPos.home = top;
  if (ui.tab === 'cats') scrollPos.cats = top;
  if (ui.tab === 'sync') scrollPos.sync = top;
}, { passive: true });

$('#q').addEventListener('input', e => {
  ui.q = e.target.value;
  renderHome();
});

$('#fab').addEventListener('click', () => openCompose());

$$('.tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

function switchTab(tab) {
  if (ui.tab === tab) {
    $('#views').scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  ui.tab = tab;
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + tab));
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#fab').classList.toggle('hide', tab !== 'home');
  $('#navT').textContent = tab === 'home' ? '快速笔记' : tab === 'cats' ? '分类' : '同步';

  animateNext = true;
  if (tab === 'home') renderHome();
  if (tab === 'cats') renderCats();
  if (tab === 'sync') renderSync();

  requestAnimationFrame(() => {
    $('#views').scrollTop = scrollPos[tab] || 0;
    $('#nav').classList.toggle('solid', ($('#views').scrollTop || 0) > 34);
  });
}

/* ---------- 13.5 键盘弹出适配 ---------- */
(function bindKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  const app = $('#app');
  let raf = 0;

  const apply = () => {
    raf = 0;
    const kb = Math.round(window.innerHeight - vv.height - (vv.offsetTop || 0));
    const needApp = sheetEl.classList.contains('on') && kb > 140;
    if (needApp) {
      app.style.height = Math.round(vv.height) + 'px';
      app.style.transform = 'translateY(' + Math.round(vv.offsetTop || 0) + 'px)';
      document.body.classList.add('kb');
    } else if (app.style.height) {
      app.style.height = '';
      app.style.transform = '';
      document.body.classList.remove('kb');
    }
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(apply); };
  vv.addEventListener('resize', queue);
  vv.addEventListener('scroll', queue);
})();

/* ---------- 14. 启动 ---------- */
async function boot() {
  const saved = await loadLocal();
  if (saved) {
    db.notes = Array.isArray(saved.notes) ? saved.notes : [];
    db.cats = (Array.isArray(saved.cats) && saved.cats.length) ? saved.cats : DEFAULT_CATS.map(x => ({ ...x }));
    db.meta = Object.assign({ code: '', auto: true, last: 0, catLast: '' }, saved.meta || {});
  }
  renderHome();
  renderCats();
  renderSync();

  if (db.meta.code && db.meta.auto) {
    setTimeout(() => syncNow(true), 900);
  }

  // 回到前台时静默同步
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && db.meta.code && db.meta.auto) {
      if (Date.now() - (db.meta.last || 0) > 30000) syncNow(true);
    }
  });
  window.addEventListener('focus', () => {
    if (db.meta.code && db.meta.auto && Date.now() - (db.meta.last || 0) > 60000) syncNow(true);
  });
}

boot();
