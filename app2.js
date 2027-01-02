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
        <div class="sd${n.done ? ' done' : ''}">
          <div class="sd-meta">
            <button class="tag" id="dCat"><i style="background:${esc(safeColor(cat.c))}"></i><span>${esc(cat.name)}</span></button>
            <span class="tm">${fullStamp(n.c)}</span>
          </div>
          ${n.done ? `<div class="sd-edited ok">已完成 · ${fullStamp(n.cd || n.u || n.c)}</div>` : ((n.u && n.c && n.u > n.c) ? `<div class="sd-edited">更新于 ${fullStamp(n.u)}</div>` : '')}
          ${n.text ? `<div class="sd-text md">${mdToHtml(n.text)}</div>` : ''}
          ${(n.imgs && n.imgs.length) ? `<div class="sd-imgs">${n.imgs.map((s, i) => {
            if (isSbImg(s) && sbImgPath(s)) {
              const cached = _sbObjUrls.get(sbImgPath(s)) || BLANK;
              return `<img src="${esc(cached)}" data-sb-src="${esc(s)}" alt="" data-view="${i}">`;
            }
            return `<img src="${esc(safeImgSrc(s))}" alt="" data-view="${i}">`;
          }).join('')}</div>` : ''}
          <div class="sd-acts">
            <button class="act${n.done ? '' : ' go'}" id="dDone">${n.done ? '取消完成' : '标记完成'}</button>
            <button class="act" id="dMove">改分类</button>
            <button class="act danger" id="dDel">删除</button>
          </div>
        </div>
      </div>`
  });

  $('#dClose').addEventListener('click', closeSheet);
  $('#dEdit').addEventListener('click', () => { closeSheet(); setTimeout(() => openCompose(id), 220); });
  $('#dCat').addEventListener('click', () => openCatPicker(id));
  $('#dDone').addEventListener('click', () => {
    closeSheet();
    setTimeout(() => toggleDone(id), 180);
  });
  $('#dMove').addEventListener('click', () => openCatPicker(id));
  $('#dDel').addEventListener('click', () => {
    closeSheet();
    setTimeout(() => delNote(id), 200);
  });
  $$('#sheetBody [data-view]').forEach(img => img.addEventListener('click', () => viewGallery(n.imgs || [], Number(img.dataset.view) || 0)));
  hydrateSbImages($('#sheetBody'));
}

let undoTimer = null;
let pendingDelFinalize = null;
function finalizeDeleteNote(n) {
  if (!n || !n.del) return;
  const oldImgs = Array.isArray(n.imgs) ? n.imgs.slice() : [];
  const oldSbRefs = oldImgs.filter(s => isSbImg(s) && sbImgPath(s));
  const oldSbPaths = oldSbRefs.map(sbImgPath).filter(Boolean);
  if (oldImgs.length) {
    n.imgs = [];
    n.u = Math.max(Date.now(), rowTime(n, false) + 1);
    persist();
  }
  oldSbRefs.forEach(ref => {
    imgCacheDel(ref);
    revokeSbUrl(sbImgPath(ref));
  });
  if (oldSbPaths.length && sb && navigator.onLine) {
    try {
      const r = sb.storage.from('qn-img').remove(oldSbPaths);
      if (r && r.catch) r.catch(() => { });
    } catch (_) { }
  }
  scheduleSync();
}

function delNote(id) {
  const n = db.notes.find(x => x.id === id);
  if (!n) return;
  if (undoTimer) {
    clearTimeout(undoTimer);
    undoTimer = null;
  }
  if (pendingDelFinalize) {
    const prevFn = pendingDelFinalize;
    pendingDelFinalize = null;
    prevFn();
  }
  const prevDel = !!n.del;
  n.del = true;
  n.u = Math.max(Date.now(), rowTime(n, false) + 1);
  let undone = false;
  persist(); renderHome(); renderCats();
  const finalize = () => {
    if (undone) return;
    pendingDelFinalize = null;
    finalizeDeleteNote(n);
  };
  pendingDelFinalize = finalize;
  const tEl = $('#toast');
  if (tEl) {
    clearTimeout(toastTimer);
    tEl.innerHTML = '已删除 <button type="button" class="toast-undo" id="toastUndoBtn">撤销</button>';
    tEl.style.pointerEvents = 'auto';
    tEl.classList.add('on');
    const ub = $('#toastUndoBtn');
    if (ub) ub.addEventListener('click', () => {
      if (undone) return;
      undone = true;
      if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; }
      pendingDelFinalize = null;
      n.del = prevDel;
      n.u = Math.max(Date.now(), rowTime(n, false) + 1);
      persist(); renderHome(); renderCats();
      tEl.classList.remove('on');
      tEl.style.pointerEvents = 'none';
      toast('已恢复笔记');
      scheduleSync();
    });
    undoTimer = setTimeout(() => {
      undoTimer = null;
      if (!undone) {
        tEl.classList.remove('on');
        tEl.style.pointerEvents = 'none';
        finalize();
      }
    }, 4000);
  } else {
    toast('已删除');
    finalize();
  }
}

/* 置顶 / 取消置顶（pin 存置顶那一刻的时间戳，0 表示未置顶；u 同步更新以便跨端合并） */
function togglePin(id) {
  const n = db.notes.find(x => x.id === id && !x.del);
  if (!n) return;
  const now = Math.max(Date.now(), (n.u || n.c || 0) + 1);
  n.pin = n.pin ? 0 : now;
  n.u = now;
  persist();
  renderHome();
  renderCats();
  toast(n.pin ? '已置顶' : '已取消置顶');
  scheduleSync();
}

/* 快速改分类 */
function openCatPicker(id) {
  const n = db.notes.find(x => x.id === id);
  if (!n) return;
  const chips = liveCats().map(c => `<button class="chip${c.id === n.catId ? ' on' : ''}" data-pick="${esc(c.id)}"><i class="d" style="background:${esc(safeColor(c.c))}"></i><span>${esc(c.name)}</span></button>`).join('');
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
    n.catId = b.dataset.pick;
    n.u = Math.max(Date.now(), rowTime(n, false) + 1);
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
          ${COLORS.map(c => { const sc = esc(safeColor(c)); return `<button class="sw${c === picked ? ' on' : ''}" data-color="${sc}" style="background:${sc};color:${sc}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="opacity:${c === picked ? 1 : 0}"><path d="M4.5 12.5l5 5 10-11"/></svg>
          </button>`; }).join('')}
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
      db.cats.push({ id: 'c_' + uid(), name, c: safeColor(picked), u: now });
    } else {
      const c = db.cats.find(x => x.id === catId);
      c.name = name; c.c = safeColor(picked); c.u = Math.max(now, rowTime(c, true) + 1);
    }
    closeSheet();
    persist(); renderCats(); renderHome();
    toast(isNew ? '分类已添加' : '已保存');
    scheduleSync();
  });
  const delBtn = $('#kDel');
  if (delBtn) delBtn.addEventListener('click', () => {
    if (liveCats().length <= 2) { toast('至少保留两个分类'); return; }
    const dead = db.cats.find(c => c.id === catId);
    if (dead) { dead.del = true; dead.u = Math.max(Date.now(), rowTime(dead, true) + 1); }
    db.notes.forEach(n => { if (n.catId === catId && !n.del) { n.catId = ''; n.u = Math.max(Date.now(), rowTime(n, false) + 1); } });
    closeSheet();
    persist(); renderCats(); renderHome();
    toast('分类已删除');
    scheduleSync();
  });
  setTimeout(() => { const el = $('#kName'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 400);
}

/* ---------- 10. 同步：Supabase 云端（实时） ---------- */
const SB_SDK_URLS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/dist/umd/supabase.js',
  'https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'
];
const T_NOTE = 'qn_notes';
const T_CAT = 'qn_cats';

let sb = null;
let sbCh = null;
let syncTimer = null;
let syncing = false;
let syncAgain = false;
let retryTimer = null;
let retryDelay = 3000;

function loadScriptOnce(src) {
  return new Promise((res, rej) => {
    const el = document.createElement('script');
    el.src = src; el.async = true;
    el.onload = () => res();
    el.onerror = () => rej(new Error('load fail'));
    document.head.appendChild(el);
  });
}
async function ensureSDK() {
  if (window.supabase && window.supabase.createClient) return true;
  for (const src of SB_SDK_URLS) {
    try { await loadScriptOnce(src); } catch (e) { }
    if (window.supabase && window.supabase.createClient) return true;
  }
  return false;
}

function snapshot() {
  return {
    v: 2,
    notes: JSON.parse(JSON.stringify(db.notes)),
    cats: JSON.parse(JSON.stringify(db.cats)),
    t: Date.now()
  };
}

function mergeDoc(a, b) {
  const map = new Map();
  const push = n => {
    if (!n || !n.id) return;
    const prev = map.get(n.id);
    if (!prev) { map.set(n.id, n); return; }
    const newer = rowTime(n, false) >= rowTime(prev, false) ? n : prev;
    const older = newer === n ? prev : n;
    const imgs = Array.isArray(newer.imgs) ? newer.imgs : (older.imgs || []);
    map.set(n.id, Object.assign({}, newer, { imgs }));
  };
  (a.notes || []).forEach(push);
  (b.notes || []).forEach(push);

  const cmap = new Map();
  (a.cats || []).forEach(c => { if (c && c.id) cmap.set(c.id, c); });
  (b.cats || []).forEach(c => {
    if (!c || !c.id) return;
    const p = cmap.get(c.id);
    if (!p || rowTime(c, true) >= rowTime(p, true)) cmap.set(c.id, c);
  });

  return { v: 2, notes: Array.from(map.values()), cats: Array.from(cmap.values()), t: Date.now() };
}

function isAuthRlsError(e) {
  if (!e) return false;
  const code = String(e.code || '');
  const status = Number(e.status || e.statusCode || 0);
  const msg = String(e.message || e.hint || e.details || '');
  return code === '42501' || status === 401 || status === 403 ||
    /row-level security|permission denied|unauthorized|invalid space|JWT|api key/i.test(msg);
}

/* ---- 连接 ---- */
async function probe() {
  const space = db.meta.code;
  const r = await sb.from(T_NOTE).select('id').eq('space', space).limit(1);
  if (r.error) throw r.error;
  return true;
}

async function connectCloud(silent) {
  if (!db.meta.code) return false;
  syncState = 'busy'; rtState = 'connecting'; updateSyncStatus();
  const ok = await ensureSDK();
  if (!ok) {
    syncState = 'err'; rtState = 'off'; updateSyncStatus();
    if (!silent) toast('云端组件加载失败，检查网络后重试');
    return false;
  }
  try {
    if (sbCh && sb) { try { sb.removeChannel(sbCh); } catch (e) { } sbCh = null; }
    sb = window.supabase.createClient(cloudUrl(), cloudKey(), {
      global: { headers: { 'x-space-code': db.meta.code } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  } catch (e) {
    sb = null; syncState = 'err'; rtState = 'off'; updateSyncStatus();
    if (!silent) toast('连接信息格式不对');
    return false;
  }

  try { await probe(); }
  catch (e) {
    sb = null; syncState = 'err'; rtState = 'off'; updateSyncStatus();
    const msg = String((e && (e.message || e.hint || e.details)) || '');
    if (/does not exist|schema cache|relation|找不到/i.test(msg)) { if (!silent) toast('云端还没建表，先跑一遍建表 SQL'); }
    else if (isAuthRlsError(e)) { if (!silent) toast('空间码无权限或 key 不对'); }
    else if (/fetch|network|Failed/i.test(msg)) { if (!silent) toast('连不上云端，检查网络'); }
    else if (!silent) toast('连接失败：' + msg.slice(0, 36));
    return false;
  }

  const syncRes = await syncNow(silent);
  if (!syncRes || !syncRes.ok) {
    const authErr = syncRes && isAuthRlsError(syncRes.error);
    if (!silent || authErr) {
      if (sbCh) { try { sb.removeChannel(sbCh); } catch (e) { } sbCh = null; }
      sb = null;
      syncState = 'err'; rtState = 'off'; updateSyncStatus();
      if (!silent && authErr) toast('空间码校验失败：无权读写该空间');
      return false;
    }
  }

  subscribeRealtime();
  retryDelay = 3000;
  return true;
}

function subscribeRealtime() {
  if (!sb) return;
  if (sbCh) { try { sb.removeChannel(sbCh); } catch (e) { } sbCh = null; }
  rtState = 'connecting'; updateSyncStatus();
  const space = db.meta.code;
  sbCh = sb.channel('qn-' + space)
    .on('broadcast', { event: 'sync' }, () => onSyncSignal())
    .subscribe(st => {
      if (st === 'SUBSCRIBED') {
        rtState = 'live'; if (syncState !== 'busy') syncState = 'ok';
        if (pingPending) { pingPending = false; sendSyncSignal(); }
      }
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { rtState = 'down'; scheduleRetry(); }
      else if (st === 'CONNECTING') { rtState = 'connecting'; }
      updateSyncStatus();
      if (ui.tab === 'sync') renderSync();
    });
}

/* 大笔记（带长图，整行超过 1MB）走不了 postgres_changes 实时推送，
   推完数据后在同一条实时通道发一个极小的 broadcast 信号，让其他设备主动拉一次 */
let pingPending = false;
let pingTimer = null;
function sendSyncSignal() {
  if (!sb || !sbCh) return;
  if (rtState !== 'live') { pingPending = true; return; }
  try {
    const r = sbCh.send({ type: 'broadcast', event: 'sync', payload: { t: Date.now() } });
    if (r && r.catch) r.catch(() => { });
  } catch (e) { }
}
function onSyncSignal() {
  if (!syncReady() || !db.meta.auto) return;
  clearTimeout(pingTimer);
  pingTimer = setTimeout(() => {
    if (syncReady() && navigator.onLine) syncNow(true);
  }, 250);
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    if (!syncReady()) return;
    if (!navigator.onLine) { scheduleRetry(); return; }
    connectCloud(true);
  }, retryDelay);
  retryDelay = Math.min(Math.round(retryDelay * 1.6), 30000);
}

/* ---- 收到别的设备的改动 ---- */
function applyRemote(kind, raw) {
  const isCat = kind === 'cat';
  const p = isCat ? sanitizeCat(raw) : sanitizeNote(raw);
  if (!p) return false;
  if (!isCat) {
    const cur = db.notes.find(n => n.id === p.id);
    if (!cur) { db.notes.push(p); return true; }
    if (rowTime(p, false) > rowTime(cur, false)) { Object.assign(cur, p); return true; }
    return false;
  }
  const cur = db.cats.find(c => c.id === p.id);
  if (!cur) { db.cats.push(p); return true; }
  if (rowTime(p, true) > rowTime(cur, true)) { Object.assign(cur, p); return true; }
  return false;
}

/* ---- 同步流程 ---- */
function scheduleSync() {
  if (!syncReady()) return;
  if (!db.meta.auto) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncNow(true), 700);
}

async function idMap(table, space) {
  const m = new Map();
  const PAGE = 1000;
  let from = 0;
  while (true) {
    const r = await sb.from(table).select('id,updated_at').eq('space', space).range(from, from + PAGE - 1);
    if (r.error) throw r.error;
    const rows = r.data || [];
    rows.forEach(row => m.set(row.id, Number(row.updated_at) || 0));
    if (rows.length < PAGE) break;
    from += PAGE;
  }
  return m;
}

async function uploadNoteDataImgs(space, note) {
  if (!note || note.del || !Array.isArray(note.imgs) || !note.imgs.length) return false;
  if (!sb || !navigator.onLine) return false;
  let changed = false;
  for (let idx = 0; idx < note.imgs.length; idx++) {
    const entry = note.imgs[idx];
    if (!isDataImg(entry)) continue;
    const conv = dataUrlToBlob(entry);
    if (!conv) continue;
    const hash = shortHash(entry);
    const remotePath = `${space}/${note.id}_${idx}_${hash}.${conv.ext}`;
    try {
      const up = await sb.storage.from('qn-img').upload(remotePath, conv.blob, {
        upsert: true,
        contentType: conv.mime
      });
      if (up && up.error) continue;
      const ref = 'sb:' + remotePath;
      await imgCachePut(ref, conv.blob);
      if (!_sbObjUrls.has(remotePath)) {
        try { _sbObjUrls.set(remotePath, URL.createObjectURL(conv.blob)); } catch (_) { }
      }
      note.imgs[idx] = ref;
      changed = true;
    } catch (e) {
      // keep data: intact if offline or upload fails
    }
  }
  return changed;
}

async function pushNewer(table, space, arr, remoteMap) {
  const isCat = table === T_CAT;
  const toPush = [];
  let imgMigrated = false;
  for (const x of arr) {
    const hasRem = remoteMap.has(x.id);
    const remTime = hasRem ? (remoteMap.get(x.id) || 0) : 0;
    const localTime = rowTime(x, isCat);
    const needPush = !hasRem || localTime > remTime;
    let migrated = false;
    if (!isCat && !x.del && (!hasRem || localTime >= remTime) && Array.isArray(x.imgs) && x.imgs.some(isDataImg)) {
      migrated = await uploadNoteDataImgs(space, x);
      if (migrated) imgMigrated = true;
    }
    if (needPush || migrated) toPush.push(x);
  }
  const rows = toPush.map(x => ({
    id: x.id,
    space: space,
    payload: x,
    updated_at: rowTime(x, isCat)
  }));
  if (!rows.length) return { count: 0, imgMigrated };
  for (let i = 0; i < rows.length; i += 30) {
    const chunk = rows.slice(i, i + 30);
    const r = await sb.from(table).upsert(chunk, { onConflict: 'space,id' });
    if (r.error) {
      if (isAuthRlsError(r.error)) throw r.error;
      for (const row of chunk) {
        const one = await sb.from(table).upsert(row, { onConflict: 'space,id' });
        if (one.error) throw one.error;
      }
    }
    chunk.forEach(row => remoteMap.set(row.id, Number(row.updated_at) || 0));
  }
  return { count: rows.length, imgMigrated };
}

async function pullNewer(table, space, remoteMap, kind) {
  const isCat = kind === 'cat';
  const localMap = new Map();
  (isCat ? db.cats : db.notes).forEach(x => localMap.set(x.id, rowTime(x, isCat)));
  const ids = [];
  remoteMap.forEach((ut, id) => {
    if (!localMap.has(id) || (Number(ut) || 0) > localMap.get(id)) ids.push(id);
  });
  if (!ids.length) return 0;
  let changed = 0;
  for (let i = 0; i < ids.length; i += 15) {
    const part = ids.slice(i, i + 15);
    const r = await sb.from(table).select('id,payload').eq('space', space).in('id', part);
    if (r.error) throw r.error;
    (r.data || []).forEach(row => { if (applyRemote(kind, row.payload)) changed++; });
  }
  return changed;
}

let _syncInFlight = null;

async function syncNow(silent) {
  if (!syncReady()) { if (!silent) toast('先在同步页填一个空间码'); return { ok: false, unlinked: true }; }
  if (!sb) { const ok = await connectCloud(silent); return { ok: !!(ok && syncState === 'ok') }; }
  if (!db.meta.code) { if (!silent) toast('缺少空间码'); return { ok: false }; }
  if (syncing) { syncAgain = true; return { ok: true, busy: true }; }

  syncing = true;
  let resolveFlight = null;
  _syncInFlight = new Promise(res => { resolveFlight = res; });
  if (!silent) { syncState = 'busy'; updateSyncStatus(); }
  try {
    const space = db.meta.code;
    const mN = await idMap(T_NOTE, space);
    const mC = await idMap(T_CAT, space);
    const pN = await pushNewer(T_NOTE, space, db.notes, mN);
    const pC = await pushNewer(T_CAT, space, db.cats, mC);
    const pushed = pN.count + pC.count;
    if (pushed > 0) sendSyncSignal();

    const c1 = await pullNewer(T_NOTE, space, mN, 'note');
    const c2 = await pullNewer(T_CAT, space, mC, 'cat');

    db.meta.last = Date.now();
    syncState = 'ok';
    await doPersist();
    if (c1 || c2 || pN.imgMigrated) { renderHome(); renderCats(); }
    updateSyncStatus();
    if (ui.tab === 'sync') renderSync();
    if (!silent) toast('已同步 · 云端 ' + mN.size + ' 条');
    return { ok: true, count: mN.size, pulled: c1 + c2, pushed };
  } catch (e) {
    syncState = 'err';
    updateSyncStatus();
    if (!silent) toast('同步失败：' + String((e && e.message) || '网络问题').slice(0, 36));
    return { ok: false, error: e };
  } finally {
    syncing = false;
    _syncInFlight = null;
    if (resolveFlight) resolveFlight();
    if (syncAgain) { syncAgain = false; setTimeout(() => syncNow(true), 300); }
  }
}

/* ---- 同步页交互 ---- */
function normCode(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/[\s\-_]/g, ''); }

async function joinWithCode() {
  const el = $('#fJoin');
  if (!el) return;
  const code = normCode(el.value);
  if (!/^[a-z0-9]{4,32}$/.test(code)) { toast('空间码是 4–32 位字母或数字'); return; }
  const prev = { code: db.meta.code || '', on: db.meta.on !== false };
  db.meta.code = code;
  db.meta.on = true;
  await doPersist();
  const btn = $('#btnJoin');
  if (btn) { btn.textContent = '连接中…'; btn.style.opacity = '.7'; }
  const ok = await connectCloud(false);
  if (ok) { renderSync(); toast('云端已连接'); }
  else {
    db.meta.code = prev.code;
    db.meta.on = prev.on;
    await doPersist();
    if (db.meta.code && db.meta.on !== false) {
      connectCloud(true);
    }
    const b = $('#btnJoin');
    if (b) { b.textContent = '连接'; b.style.opacity = ''; }
    updateSyncStatus();
  }
}

function bindSyncEvents() {
  const q = id => document.getElementById(id);

  if (q('btnCopy')) q('btnCopy').addEventListener('click', () => copyText(db.meta.code, '空间码已复制'));
  if (q('btnSync')) q('btnSync').addEventListener('click', () => syncNow(false));
  if (q('btnLeave')) q('btnLeave').addEventListener('click', confirmLeave);
  if (q('btnSetup')) q('btnSetup').addEventListener('click', openConnectSheet);
  if (q('btnJoin')) q('btnJoin').addEventListener('click', joinWithCode);
  if (q('fJoin')) q('fJoin').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); joinWithCode(); } });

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

async function copyText(text, okMsg) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
      return;
    }
    throw new Error('no clipboard');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { }
    ta.remove();
    toast(ok ? okMsg : '复制失败，请长按选择');
  }
}

function openConnectSheet() {
  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head">
        <button class="sh-btn" id="sbCancel">取消</button>
        <div class="sh-title">空间码</div>
        <button class="sh-btn" style="visibility:hidden">取消</button>
      </div>
      <div class="sh-body sheet-pad">
        <p class="sheet-desc">两台设备填同一串空间码，看到的就是同一份笔记。云端地址和 key 已经内置好了，不用再填。</p>
        <p class="field-label">空间码</p>
        <input class="input code" id="fCode" placeholder="${CLOUD_DEFAULT.space}" value="${esc(db.meta.code || '')}" autocapitalize="off" autocorrect="off" spellcheck="false">
        <button class="big primary" id="fOk" style="margin-top:16px">连接</button>
        <details class="adv">
          <summary>高级设置 · 换用自己的 Supabase 项目</summary>
          <p class="field-label">Project URL</p>
          <input class="input" id="fUrl" placeholder="https://xxxx.supabase.co" value="${esc(db.meta.sbUrl || '')}" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="url">
          <p class="field-label">anon public key</p>
          <textarea class="input key" id="fKey" rows="3" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6…" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(db.meta.sbKey || '')}</textarea>
          <button class="linkbtn" id="fSql">复制建表 SQL</button>
        </details>
      </div>`
  });

  $('#sbCancel').addEventListener('click', closeSheet);
  $('#fSql').addEventListener('click', () => copyText(SUPABASE_SQL, '建表 SQL 已复制'));
  $('#fOk').addEventListener('click', async () => {
    const code = normCode($('#fCode').value);
    const url = ($('#fUrl') ? $('#fUrl').value : '').trim().replace(/\/+$/, '');
    const key = ($('#fKey') ? $('#fKey').value : '').trim();
    if (!/^[a-z0-9]{4,32}$/.test(code)) { toast('空间码是 4–32 位字母或数字（可从另一台设备的同步页复制）'); return; }
    if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url)) { toast('Project URL 应该形如 https://xxx.supabase.co'); return; }
    if (url && key.length < 30) { toast('anon key 看起来不完整'); return; }

    const prev = { url: db.meta.sbUrl, key: db.meta.sbKey, code: db.meta.code, on: db.meta.on };
    db.meta.code = code;
    db.meta.sbUrl = url; db.meta.sbKey = url ? key : '';
    db.meta.on = true;
    await doPersist();

    const btn = $('#fOk');
    btn.textContent = '正在连接…'; btn.style.opacity = '.7';
    const ok = await connectCloud(false);
    if (ok) {
      closeSheet();
      renderSync();
      toast('云端已连接');
    } else {
      db.meta.sbUrl = prev.url || '';
      db.meta.sbKey = prev.key || '';
      db.meta.code = prev.code || '';
      db.meta.on = prev.on !== false;
      await doPersist();
      if (db.meta.code && db.meta.on !== false) {
        connectCloud(true);
      }
      btn.textContent = '连接'; btn.style.opacity = '';
      updateSyncStatus();
    }
  });
}

function confirmLeave() {
  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head"><button class="sh-btn" id="lvCancel">取消</button><div class="sh-title">断开云端</div><button class="sh-btn" style="visibility:hidden">取消</button></div>
      <div class="sh-body sheet-pad">
        <p class="sheet-desc">断开只是这台设备不再连云端，笔记仍在本机，云端的数据也不会被删除。空间码还留着，随时连回来。</p>
        <button class="big danger" id="lvOk">断开连接</button>
      </div>`
  });
  $('#lvCancel').addEventListener('click', closeSheet);
  $('#lvOk').addEventListener('click', async () => {
    db.meta.on = false;
    db.meta.last = 0;
    rtState = 'off'; syncState = 'idle';
    if (sbCh) { try { sb.removeChannel(sbCh); } catch (e) { } sbCh = null; }
    sb = null;
    await doPersist();
    closeSheet();
    renderSync();
    updateRail();
    toast('已断开，笔记还在本机');
  });
}

/* 导出 / 导入 / 清空 */
async function resolveSbToDataUrl(ref) {
  const path = sbImgPath(ref);
  if (!path) return ref;
  try {
    const cached = await imgCacheGet(ref);
    if (cached) {
      if (typeof Blob !== 'undefined' && cached instanceof Blob) return await blobToDataUrl(cached);
      if (typeof cached === 'string' && isDataImg(cached)) return cached;
    }
    if (sb && navigator.onLine) {
      const res = await sb.storage.from('qn-img').download(path);
      if (res && !res.error && res.data) {
        await imgCachePut(ref, res.data);
        return await blobToDataUrl(res.data);
      }
    }
  } catch (e) { }
  return ref;
}

async function exportData() {
  const doc = snapshot();
  const hasSb = (doc.notes || []).some(n => Array.isArray(n.imgs) && n.imgs.some(isSbImg));
  if (hasSb) {
    toast('正在打包图片…', 3000);
    for (const n of doc.notes) {
      if (!Array.isArray(n.imgs) || !n.imgs.length) continue;
      for (let i = 0; i < n.imgs.length; i++) {
        if (isSbImg(n.imgs[i])) n.imgs[i] = await resolveSbToDataUrl(n.imgs[i]);
      }
    }
  }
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
    const cleanDoc = {
      v: doc.v || 2,
      notes: doc.notes.map(sanitizeNote).filter(Boolean),
      cats: Array.isArray(doc.cats) ? doc.cats.map(sanitizeCat).filter(Boolean) : []
    };
    const merged = mergeDoc(snapshot(), cleanDoc);
    db.notes = merged.notes;
    if (merged.cats && merged.cats.length) db.cats = merged.cats;
    await doPersist();
    renderHome(); renderCats();
    toast('已导入并合并 ' + cleanDoc.notes.length + ' 条');
    if (syncReady()) syncNow(true);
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
    db.notes = [];
    await doPersist();
    closeSheet();
    renderHome(); renderCats();
    toast('已清空本机笔记（云端数据不受影响）');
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
// canvas 编码：长截图/文字图优先 WebP（清晰度相同体积更小），浏览器不支持时回落 JPEG 高质量
function canvasToDataURL(cv, longPic) {
  if (longPic) {
    try {
      const u = cv.toDataURL('image/webp', 0.92);
      if (u.indexOf('data:image/webp') === 0) return u;
    } catch (_) { }
    return cv.toDataURL('image/jpeg', 0.9);
  }
  return cv.toDataURL('image/jpeg', 0.86);
}
async function compressImage(file) {
  const img = await loadImageFile(file);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('bad image');
  // 竖向长截图（高 ≥ 宽×1.6）只按「宽度」和总像素封顶，不按最长边等比缩放：
  // 旧逻辑 MAX=1400 会把 1206×9000 的长截图压成 183×1400，字全糊
  const longPic = h >= w * 1.6;
  let s = 1;
  if (longPic) {
    const MAX_W = 1400;      // 宽度上限：原宽不超过 1400 就保持 1:1 原始像素
    const MAX_AREA = 14e6;   // 总像素上限约 1400 万
    const MAX_H = 16000;     // 高度上限
    s = Math.min(1, MAX_W / w, Math.sqrt(MAX_AREA / (w * h)), MAX_H / h);
  } else {
    s = Math.min(1, 1600 / Math.max(w, h));
  }
  w = Math.max(1, Math.round(w * s));
  h = Math.max(1, Math.round(h * s));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  try {
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvasToDataURL(cv, longPic);
  } finally {
    cv.width = 0; cv.height = 0;
  }
}

/* ---------- 11.5 长按菜单：置顶 / 编辑 / 删除 ---------- */
let ctxOpen = false;
let ctxNoteId = null;
let ctxRow = null;
let ctxUI = null;

/* iPadOS 的原生文字选择 / 取字手势（UIKit 手势）可能比 460ms 的长按判定更晚启动，
   单靠 CSS 并不能在所有系统版本上拦住它。菜单打开期间持续清空原生选区，
   系统「拷贝 / 查询 / 翻译 / 搜索网页 / 学习…」菜单就没有附着对象。 */
function clearNativeSelection() {
  try {
    const s = window.getSelection();
    if (s && s.rangeCount) s.removeAllRanges();
  } catch (_) { }
}
let ctxSelGuard = null;
function startSelGuard() {
  clearNativeSelection();
  if (ctxSelGuard) return;
  let ticks = 0;
  ctxSelGuard = setInterval(() => {
    if (!ctxOpen || ++ticks > 45) { clearInterval(ctxSelGuard); ctxSelGuard = null; return; }
    clearNativeSelection();
  }, 80);
}
function stopSelGuard() {
  if (ctxSelGuard) { clearInterval(ctxSelGuard); ctxSelGuard = null; }
}

function closeCtx() {
  if (!ctxOpen) return;
  ctxOpen = false;
  ctxNoteId = null;
  stopSelGuard();
  clearNativeSelection();
  if (ctxUI) {
    ctxUI.scrimEl.classList.remove('on');
    ctxUI.menu.classList.remove('on');
  }
  if (ctxRow) ctxRow.classList.remove('ctx-src');
  ctxRow = null;
}

function openCtx(row, id, px, py) {
  const n = db.notes.find(x => x.id === id && !x.del);
  if (!n || !ctxUI) return;
  if (ctxRow && ctxRow !== row) ctxRow.classList.remove('ctx-src');
  // 菜单弹出前先收起滑开的删除按钮
  $$('.row[data-x="-84"]').forEach(r => {
    r.dataset.x = '0';
    const nt = r.querySelector('.note');
    if (nt) nt.style.transform = 'translateX(0px)';
    const act = r.querySelector('.row-act');
    if (act) act.style.opacity = '';
  });
  ctxRow = row;
  ctxNoteId = id;
  ctxOpen = true;
  startSelGuard();
  const pinTxt = ctxUI.menu.querySelector('#ctxPinTxt');
  if (pinTxt) pinTxt.textContent = n.pin ? '取消置顶' : '置顶';
  row.classList.add('ctx-src');

  const app = $('#app');
  const ar = app.getBoundingClientRect();
  const rr = row.getBoundingClientRect();
  const mw = ctxUI.menu.offsetWidth || 208;
  const mh = ctxUI.menu.offsetHeight || 148;
  const pad = 10;
  const visTop = Math.max(rr.top, ar.top);
  const visBot = Math.min(rr.bottom, ar.bottom);
  let left, top;
  if (px != null && py != null) {
    left = px - ar.left - mw / 2;
    top = py - ar.top + 10;
    if (top + mh > ar.height - pad) top = py - ar.top - mh - 10;
  } else {
    left = rr.left - ar.left + rr.width / 2 - mw / 2;
    const below = ar.bottom - visBot;
    const above = visTop - ar.top;
    if (below >= mh + 12) top = visBot - ar.top + 6;
    else if (above >= mh + 12) top = visTop - ar.top - mh - 6;
    else top = (ar.height - mh) / 2;
  }
  left = Math.max(pad, Math.min(ar.width - mw - pad, left));
  top = Math.max(pad, Math.min(ar.height - mh - pad, top));
  ctxUI.menu.style.left = Math.round(left) + 'px';
  ctxUI.menu.style.top = Math.round(top) + 'px';
  void ctxUI.menu.offsetWidth;
  ctxUI.scrimEl.classList.add('on');
  ctxUI.menu.classList.add('on');
}

(function buildCtxMenu() {
  const app = $('#app');
  if (!app) return;
  const scrimEl = document.createElement('div');
  scrimEl.className = 'ctx-scrim';
  const menu = document.createElement('div');
  menu.className = 'ctx-menu';
  menu.id = 'ctxMenu';
  menu.setAttribute('role', 'menu');
  const IC = {
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>',
    del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>'
  };
  menu.innerHTML =
    `<button class="ctx-item" data-ctx="pin" role="menuitem">${IC.pin}<span id="ctxPinTxt">置顶</span></button>` +
    `<button class="ctx-item" data-ctx="edit" role="menuitem">${IC.edit}<span>编辑</span></button>` +
    `<div class="ctx-sep"></div>` +
    `<button class="ctx-item danger" data-ctx="del" role="menuitem">${IC.del}<span>删除</span></button>`;
  app.appendChild(scrimEl);
  app.appendChild(menu);
  ctxUI = { scrimEl, menu };

  scrimEl.addEventListener('click', closeCtx);
  menu.addEventListener('click', e => {
    const b = e.target.closest('[data-ctx]');
    if (!b) return;
    const id = ctxNoteId;
    const act = b.dataset.ctx;
    closeCtx();
    if (!id) return;
    if (act === 'pin') togglePin(id);
    else if (act === 'edit') setTimeout(() => openCompose(id), 80);
    else if (act === 'del') setTimeout(() => delNote(id), 80);
  });
})();

/* ---------- 12. 手势：滑动删除 ---------- */
(function bindSwipe() {
  const views = $('#views');
  const OPEN = -84;
  let st = null;

  views.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (ctxOpen) return;
    const row = e.target.closest('.row');
    if (!row) return;
    if (e.target.closest('.row-act')) return;
    const note = row.querySelector('.note');
    const cur = row.dataset.x ? parseFloat(row.dataset.x) : 0;
    st = { row, note, x0: e.clientX, y0: e.clientY, base: cur, axis: null, moved: false, pid: e.pointerId };
  });

  views.addEventListener('pointermove', e => {
    if (ctxOpen) return;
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
    if (ctxOpen) { st.row.classList.remove('dragging'); st = null; return; }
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

/* ---------- 12.5 长按呼出菜单（触摸 / 触控笔 / 鼠标按住） ---------- */
(function bindLongPress() {
  const views = $('#views');
  const HOLD = 460;
  let lp = null;
  let ptrType = '';
  const cancel = () => {
    if (!lp) return;
    clearTimeout(lp.timer);
    lp.row.classList.remove('pressing');
    lp = null;
  };

  views.addEventListener('pointerdown', e => {
    ptrType = e.pointerType || 'mouse';
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (ctxOpen || lp) return;
    if (e.target.closest('.row-act, button, input, textarea')) return;
    const row = e.target.closest('.row');
    if (!row) return;
    if (row.dataset.x === '-84') return;
    const id = row.dataset.id;
    if (!id) return;
    lp = { row, id, x: e.clientX, y: e.clientY, pid: e.pointerId };
    row.classList.add('pressing');
    lp.timer = setTimeout(() => {
      if (!lp) return;
      const cur = lp;
      lp = null;
      cur.row.classList.remove('pressing');
      if (ctxOpen) return;
      // 清掉 iOS 在长按判定期间可能已经开始的文字选区，避免系统原生菜单叠上来
      clearNativeSelection();
      const ae = document.activeElement;
      if (ae && ae !== document.body && ae.blur) { try { ae.blur(); } catch (_) { } }
      suppressClick = true;
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (_) { } }
      openCtx(cur.row, cur.id);
      // 抬手后再放开 click 抑制，防止松手瞬间误触打开详情
      const release = () => setTimeout(() => { suppressClick = false; clearNativeSelection(); }, 180);
      window.addEventListener('pointerup', release, { once: true, capture: true });
      window.addEventListener('pointercancel', release, { once: true, capture: true });
    }, HOLD);
  });

  views.addEventListener('pointermove', e => {
    if (!lp || e.pointerId !== lp.pid) return;
    if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) cancel();
  });
  views.addEventListener('pointerup', e => { if (lp && e.pointerId === lp.pid) cancel(); });
  views.addEventListener('pointercancel', e => { if (lp && e.pointerId === lp.pid) cancel(); });

  // 鼠标右键（桌面）：在同一位置呼出菜单；触摸设备只走上面的长按定时器
  views.addEventListener('contextmenu', e => {
    const row = e.target.closest('.row');
    if (!row) return;
    e.preventDefault(); // 卡片任意位置都拦掉系统右键/长按菜单（含标签、勾选按钮）
    if (e.target.closest('.row-act, button, input, textarea')) return;
    if (ptrType !== 'mouse' || ctxOpen) return;
    cancel();
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 260);
    openCtx(row, row.dataset.id, e.clientX, e.clientY);
  });

  // 兜底：禁止在卡片上开始原生文字选择/拖拽（输入框、编辑弹层不受影响）
  ['selectstart', 'dragstart'].forEach(ev => {
    document.addEventListener(ev, e => {
      const t = e.target;
      if (t && t.closest && t.closest('#list .row')) e.preventDefault();
    }, true);
  });
  // iPadOS 系统原生选择/取字可能绕过上面的 CSS 与事件：只要选区一出现在长按菜单打开期间，立刻清掉
  document.addEventListener('selectionchange', () => {
    if (ctxOpen) clearNativeSelection();
  });
})();

/* ---------- 12.6 主界面下拉刷新 ---------- */
(function bindPullRefresh() {
  const views = $('#views');
  const home = $('#view-home');
  const ptr = $('#ptr');
  const ptrTx = $('#ptrTx');
  if (!views || !home || !ptr || !ptrTx) return;

  const THRESHOLD = 54;
  const HOLD_Y = 48;
  const MAX_Y = 92;
  const DEADZONE = 10;

  let st = null;
  let busy = false;
  let settleTimer = null;
  let clearTimer = null;

  const setPtr = (state, text, opacity) => {
    ptr.dataset.state = state;
    if (text != null) ptrTx.textContent = text;
    if (state === 'idle') {
      ptr.classList.remove('show');
      ptr.setAttribute('aria-hidden', 'true');
      ptr.style.opacity = '0';
    } else {
      ptr.classList.add('show');
      ptr.setAttribute('aria-hidden', 'false');
      if (opacity != null) ptr.style.opacity = String(opacity);
    }
  };

  const canStart = target => {
    if (ui.tab !== 'home' || busy) return false;
    if (ctxOpen) return false;
    if (sheetEl.classList.contains('on') || viewerEl.classList.contains('on')) return false;
    if (typeof cropUI !== 'undefined' && cropUI) return false;
    if (target && target.closest && target.closest('.chips, .row-act')) return false;
    if ($('.row[data-x="-84"]')) return false;
    return views.scrollTop <= 1;
  };

  const collapse = () => {
    clearTimeout(settleTimer);
    settleTimer = null;
    clearTimeout(clearTimer);
    home.classList.add('ptr-anim');
    home.style.transform = 'translateY(0px)';
    ptr.style.opacity = '0';
    clearTimer = setTimeout(() => {
      clearTimer = null;
      home.classList.remove('ptr-anim');
      home.style.transform = '';
      setPtr('idle', '下拉刷新', 0);
      busy = false;
    }, 290);
  };

  const triggerRefresh = async () => {
    clearTimeout(settleTimer);
    settleTimer = null;
    clearTimeout(clearTimer);
    clearTimer = null;
    busy = true;
    home.classList.add('ptr-anim');
    home.style.transform = 'translateY(' + HOLD_Y + 'px)';
    setPtr('loading', '正在同步…', 1);

    if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(r => { if (r) r.update().catch(() => {}); }).catch(() => {});
    }

    const t0 = Date.now();
    try {
      if (syncing && _syncInFlight) await _syncInFlight;
      if (!syncReady()) {
        renderHome();
        renderCats();
        const wait = Math.max(0, 350 - (Date.now() - t0));
        if (wait) await new Promise(r => setTimeout(r, wait));
        setPtr('done', '已刷新（未连云端）', 1);
        settleTimer = setTimeout(collapse, 650);
        return;
      }

      const res = await syncNow(true);
      if (res && res.ok) {
        renderHome();
        renderCats();
      }
      const wait = Math.max(0, 380 - (Date.now() - t0));
      if (wait) await new Promise(r => setTimeout(r, wait));

      if (res && res.ok) {
        const msg = res.pulled > 0
          ? ('已更新 ' + res.pulled + ' 条')
          : (typeof res.count === 'number' ? ('已是最新 · 云端 ' + res.count + ' 条') : '已是最新');
        setPtr('done', msg, 1);
        settleTimer = setTimeout(collapse, 620);
      } else {
        setPtr('err', '同步失败，请检查网络', 1);
        settleTimer = setTimeout(collapse, 950);
      }
    } catch (_) {
      const wait = Math.max(0, 380 - (Date.now() - t0));
      if (wait) await new Promise(r => setTimeout(r, wait));
      setPtr('err', '同步失败，请检查网络', 1);
      settleTimer = setTimeout(collapse, 950);
    }
  };

  views.addEventListener('touchstart', e => {
    if (!e.touches || e.touches.length !== 1) return;
    if (!canStart(e.target)) { st = null; return; }
    const t = e.touches[0];
    st = { x0: t.clientX, y0: t.clientY, pulling: false, cancelled: false, ready: false, pullY: 0 };
  }, { passive: true });

  views.addEventListener('touchmove', e => {
    if (!st || st.cancelled || busy) return;
    if (!e.touches || e.touches.length !== 1) {
      if (st.pulling) collapse();
      st = null;
      return;
    }
    const t = e.touches[0];
    const dx = t.clientX - st.x0;
    const dy = t.clientY - st.y0;
    if (!st.pulling) {
      if (Math.abs(dx) < DEADZONE && Math.abs(dy) < DEADZONE) return;
      if (dy <= 0 || Math.abs(dx) >= Math.abs(dy) || views.scrollTop > 1 || ctxOpen) {
        st.cancelled = true;
        return;
      }
      st.pulling = true;
      clearTimeout(clearTimer);
      clearTimer = null;
      home.classList.remove('ptr-anim');
    }
    if (e.cancelable) e.preventDefault();
    const pullY = Math.round(MAX_Y * (1 - Math.exp(-Math.max(0, dy - DEADZONE) / 120)));
    st.pullY = pullY;
    home.style.transform = 'translateY(' + pullY + 'px)';
    const ready = pullY >= THRESHOLD;
    if (ready && !st.ready && navigator.vibrate) {
      try { navigator.vibrate(6); } catch (_) {}
    }
    st.ready = ready;
    setPtr(ready ? 'ready' : 'pull', ready ? '松开立即刷新' : '下拉刷新', Math.min(1, pullY / 32));
  }, { passive: false });

  const end = e => {
    if (!st) return;
    const cur = st;
    st = null;
    if (!cur.pulling) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 120);
    if (e.type === 'touchend' && cur.ready) triggerRefresh();
    else collapse();
  };
  views.addEventListener('touchend', end, { passive: true });
  views.addEventListener('touchcancel', end, { passive: true });
})();

window.addEventListener('resize', () => { if (ctxOpen) closeCtx(); });

/* ---------- 13. 事件绑定 ---------- */
$('#views').addEventListener('click', e => {
  if (suppressClick) return;
  if (ctxOpen) { closeCtx(); return; }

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

  const ck = e.target.closest('[data-done]');
  if (ck) {
    e.preventDefault();
    if (ck.dataset.busy) return;
    ck.dataset.busy = '1';
    ck.classList.toggle('on');
    const note = ck.closest('.note');
    if (note) note.classList.toggle('done', ck.classList.contains('on'));
    setTimeout(() => toggleDone(ck.dataset.done), 170);
    return;
  }

  if (e.target.closest('#doneToggle')) {
    ui.showDone = !ui.showDone;
    animateNext = true;
    renderHome();
    return;
  }

  const chip = e.target.closest('[data-chip]');
  if (chip) {
    ui.cat = chip.dataset.chip;
    ui.tag = '';
    animateNext = true;
    renderHome();
    $('#views').scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (e.target.closest('[data-tag-filter]')) return;
  if (e.target.closest('a[href]')) return;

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
    const ih = e.target.closest('.ni .imh');
    if (ih) {
      const box = ih.parentNode;
      const rowEl = ih.closest('.row');
      const note = rowEl && db.notes.find(x => x.id === rowEl.dataset.id);
      const idx = parseInt((box && box.dataset.i) || '0', 10) || 0;
      if (note && note.imgs && note.imgs.length) { viewGallery(note.imgs, idx); return; }
    }
    openDetail(row.dataset.id);
  }
});

$('#views').addEventListener('scroll', () => {
  if (ctxOpen) closeCtx();
  const top = $('#views').scrollTop;
  $('#nav').classList.toggle('solid', top > 34);
  if (ui.tab === 'home') scrollPos.home = top;
  if (ui.tab === 'cats') scrollPos.cats = top;
  if (ui.tab === 'sync') scrollPos.sync = top;
}, { passive: true });

let _qTimer = null;
$('#q').addEventListener('input', e => {
  const val = e.target.value;
  clearTimeout(_qTimer);
  _qTimer = setTimeout(() => { ui.q = val; renderHome(); }, 160);
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-clear-tag]')) {
    e.stopPropagation();
    ui.tag = '';
    renderHome();
    return;
  }
  const tp = e.target.closest('[data-tag-filter]');
  if (tp) {
    e.stopPropagation();
    const tag = tp.dataset.tagFilter;
    ui.tag = ui.tag === tag ? '' : tag;
    renderHome();
    if (ui.tag) toast('筛选标签 #' + ui.tag);
    return;
  }
  if (e.target.id === 'viewerClose') { e.stopPropagation(); closeViewer(); return; }
  if (e.target.id === 'viewerPrev') { e.stopPropagation(); if (_vList.length > 1) showViewerAt((_vIdx - 1 + _vList.length) % _vList.length); return; }
  if (e.target.id === 'viewerNext') { e.stopPropagation(); if (_vList.length > 1) showViewerAt((_vIdx + 1) % _vList.length); return; }
});
document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey;
  const tag = (e.target && e.target.tagName) || '';
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable);
  if (mod && e.key.toLowerCase() === 'n') {
    e.preventDefault();
    if (compose) {
      if (isComposeDirty()) { toast('当前编辑未保存，请先保存或取消'); return; }
      const ta = $('#cText'); if (ta) ta.focus();
      return;
    }
    openCompose();
    return;
  }
  if (mod && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (ui.tab !== 'home') switchTab('home');
    const qEl = $('#q'); if (qEl) qEl.focus();
    return;
  }
  if (e.key === '/' && !typing && !document.querySelector('.sheet.on') && !viewerEl.classList.contains('on') && !cropUI) {
    e.preventDefault();
    if (ui.tab !== 'home') switchTab('home');
    const qEl = $('#q'); if (qEl) qEl.focus();
    return;
  }
  if (mod && e.key === 'Enter' && $('#cSave') && document.querySelector('#cText')) { e.preventDefault(); $('#cSave').click(); return; }
  if (e.key === 'ArrowLeft' && viewerEl.classList.contains('on') && _vList.length > 1) { showViewerAt((_vIdx - 1 + _vList.length) % _vList.length); return; }
  if (e.key === 'ArrowRight' && viewerEl.classList.contains('on') && _vList.length > 1) { showViewerAt((_vIdx + 1) % _vList.length); return; }
});

$('#fab').addEventListener('click', () => openCompose());

$$('.tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

function switchTab(tab) {
  if (ctxOpen) closeCtx();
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
    db.meta = Object.assign({ code: '', auto: true, on: true, last: 0, catLast: '' }, saved.meta || {});
  }
  // 老版本只存了 sbUrl/sbKey，这里顺手把「云端开关」补上，空间码沿用
  if (db.meta.on === undefined) db.meta.on = true;
  if (!db.meta.code && (db.meta.sbUrl || db.meta.sbKey)) db.meta.on = false;

  renderHome();
  renderCats();
  renderSync();
  updateRail();

  if (syncReady()) {
    setTimeout(() => connectCloud(true), 600);
  }

  // 回到前台、网络恢复时补一次同步
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && syncReady()) {
      if (Date.now() - (db.meta.last || 0) > 20000) syncNow(true);
    }
  });
  window.addEventListener('online', () => {
    if (syncReady()) syncNow(true);
  });
  window.addEventListener('offline', () => {
    if (rtState === 'live') { rtState = 'down'; updateSyncStatus(); }
  });
}

boot();
