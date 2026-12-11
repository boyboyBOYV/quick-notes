/* ============================================================
   快速笔记 · 单文件应用
   ============================================================ */

/* ---------- 0. 小工具 ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad2 = n => String(n).padStart(2, '0');
const DAY = 86400000;

const COLORS = ['#34C759', '#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#FF9F0A', '#64D2FF', '#FFD60A', '#AC8E68', '#8E8E93'];

function startOfDay(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
function groupOf(ts) {
  const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  if (diff <= 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff < 7) return '最近七天';
  return '更早';
}
function hhmm(ts) { const d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function fullDate(ts) {
  const d = new Date(ts);
  const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  const ym = d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  if (diff === 0) return '今天 ' + hhmm(ts);
  if (diff === 1) return '昨天 ' + hhmm(ts);
  return ym + ' ' + hhmm(ts);
}
function weekday(ts) { return '周' + '日一二三四五六'[new Date(ts).getDay()]; }
/* 完整时间戳：2026年12月11日 周四 21:20 */
function fullStamp(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + weekday(ts) + ' ' + hhmm(ts);
}
/* 列表用：今天只给时分，其余日期+时分都带上 */
function shortDate(ts) {
  const d = new Date(ts);
  const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  if (diff <= 0) return '今天 ' + hhmm(ts);
  if (diff === 1) return '昨天 ' + hhmm(ts);
  if (d.getFullYear() === new Date().getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hhmm(ts);
  return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hhmm(ts);
}

let toastTimer = null;
function toast(msg, ms) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms || 1900);
}

/* ---------- 1. 数据层 ---------- */
const DEFAULT_CATS = [
  { id: 'c_life', name: '生活', c: '#34C759' },
  { id: 'c_num', name: '数量资料', c: '#0A84FF' },
  { id: 'c_ver', name: '言语理解', c: '#5E5CE6' },
  { id: 'c_log', name: '判断推理', c: '#BF5AF2' },
  { id: 'c_kno', name: '常识积累', c: '#FF9F0A' },
  { id: 'c_ess', name: '申论素材', c: '#FF375F' }
];

let db = {
  notes: [],
  cats: DEFAULT_CATS.map(x => ({ ...x })),
  meta: { code: '', auto: true, last: 0, catLast: '' }
};

let _idbPromise = null;
function openIDB() {
  if (_idbPromise) return _idbPromise;
  _idbPromise = new Promise((resolve) => {
    if (!window.indexedDB) return resolve(null);
    let req;
    try { req = indexedDB.open('quicknote', 1); } catch (e) { return resolve(null); }
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return _idbPromise;
}

async function loadLocal() {
  try {
    const idb = await openIDB();
    if (idb) {
      const val = await new Promise((res, rej) => {
        const tx = idb.transaction('kv', 'readonly');
        const r = tx.objectStore('kv').get('db');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      if (val) return val;
    }
  } catch (e) { }
  try {
    const raw = localStorage.getItem('qn.db');
    if (raw) return JSON.parse(raw);
  } catch (e) { }
  return null;
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(doPersist, 120);
}
async function doPersist() {
  const plain = JSON.parse(JSON.stringify(db));
  try {
    const idb = await openIDB();
    if (idb) {
      await new Promise((res, rej) => {
        const tx = idb.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(plain, 'db');
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
      return;
    }
  } catch (e) { }
  try { localStorage.setItem('qn.db', JSON.stringify(plain)); } catch (e) { }
}

/* ---------- 2. 状态 ---------- */
let ui = { tab: 'home', q: '', cat: 'all' };
let scrollPos = { home: 0, cats: 0, sync: 0 };
let animateNext = true;
let suppressClick = false;

function catOf(id) {
  return db.cats.find(c => c.id === id) || { id: '', name: '未归类', c: '#8E8E93' };
}
function liveNotes() { return db.notes.filter(n => !n.del); }

/* ---------- 3. 渲染：首页 ---------- */
function chipHTML(id, name, color, on) {
  const n = id === 'all' ? liveNotes().length : liveNotes().filter(x => x.catId === id).length;
  const dot = color ? `<i class="d" style="background:${color}"></i>` : '';
  return `<button class="chip${on ? ' on' : ''}" data-chip="${id}">${dot}<span>${esc(name)}</span><span class="n">${n}</span></button>`;
}

function noteHTML(n, i) {
  const cat = catOf(n.catId);
  const imgs = (n.imgs || []).slice(0, 3);
  const rest = (n.imgs || []).length - imgs.length;
  let imgHTML = '';
  if (imgs.length) {
    imgHTML = `<div class="ni ${imgs.length === 1 ? 'one' : ''}">` +
      imgs.map(src => `<img src="${src}" alt="" loading="lazy">`).join('') +
      (rest > 0 ? `<div class="more">+${rest}</div>` : '') + `</div>`;
  }
  const cls = ['note'];
  if (imgs.length) cls.push('hasimg');
  return `<div class="row${animateNext ? ' a' : ''}" data-id="${n.id}" style="--i:${i}">
    <div class="row-act"><button class="del" data-del="${n.id}">删除</button></div>
    <article class="${cls.join(' ')}">
      <div class="nh">
        <button class="tag" data-tag="${n.id}"><i style="background:${cat.c}"></i><span>${esc(cat.name)}</span></button>
        <span class="tm">${shortDate(n.c)}</span>
      </div>
      ${n.text ? `<div class="nt">${esc(n.text)}</div>` : ''}
      ${imgHTML}
    </article>
  </div>`;
}

function renderHome() {
  const total = liveNotes().length;
  const today = liveNotes().filter(n => groupOf(n.c) === '今天').length;
  $('#hSub').innerHTML = total
    ? `共 <b>${total}</b> 条 · 今天 <b>${today}</b> 条`
    : '还没有记录，随手记一条试试';

  $('#hChips').innerHTML = chipHTML('all', '全部', null, ui.cat === 'all') +
    db.cats.map(c => chipHTML(c.id, c.name, c.c, ui.cat === c.id)).join('');

  let list = liveNotes();
  if (ui.cat !== 'all') list = list.filter(n => n.catId === ui.cat);
  if (ui.q.trim()) {
    const q = ui.q.trim().toLowerCase();
    list = list.filter(n => (n.text || '').toLowerCase().includes(q));
  }
  list.sort((a, b) => (b.c || 0) - (a.c || 0));

  const box = $('#list');
  if (!list.length) {
    box.innerHTML = `<div class="empty">
      <div class="eic">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="3.2" width="16" height="17.6" rx="4.2"/><path d="M8.2 8.6h7.6M8.2 12.2h5.4"/>
        </svg>
      </div>
      <h3>${ui.q ? '没有找到相关笔记' : (ui.cat === 'all' ? '还没有笔记' : '这个分类还是空的')}</h3>
      <p>${ui.q ? '换个关键词试试' : '点右下角的 ＋，随手记一个知识点，拍照也行'}</p>
      ${ui.q ? '' : '<button class="go" id="emptyGo">开始记录</button>'}
    </div>`;
  } else {
    const groups = new Map();
    list.forEach(n => {
      const g = groupOf(n.c);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(n);
    });
    let html = '';
    let idx = 0;
    ['今天', '昨天', '最近七天', '更早'].forEach(g => {
      const arr = groups.get(g);
      if (!arr || !arr.length) return;
      html += `<div class="group-h">${g}</div>`;
      arr.forEach(n => { html += noteHTML(n, idx++); });
    });
    box.innerHTML = html;
  }
  animateNext = false;
}

/* ---------- 4. 渲染：分类 ---------- */
function renderCats() {
  const rows = db.cats.map(c => {
    const n = liveNotes().filter(x => x.catId === c.id).length;
    return `<button class="cell" data-cat="${c.id}">
      <i class="dot" style="background:${c.c}"></i>
      <span class="cname">${esc(c.name)}</span>
      <span class="cnt">${n}</span>
      <span class="chev">›</span>
    </button>`;
  }).join('');
  $('#catList').innerHTML = rows + `<button class="cell" id="addCat">
      <span class="addic" style="font-size:19px;line-height:1;margin-right:1px">＋</span>
      <span class="cname" style="color:var(--blue)">新建分类</span>
    </button>`;
}

/* ---------- 5. 渲染：同步 ---------- */
let syncState = 'idle'; // idle | busy | ok | err

function syncDotClass() { return syncState === 'busy' ? 'busy' : syncState === 'ok' ? 'ok' : syncState === 'err' ? 'err' : ''; }
function syncText() {
  if (syncState === 'busy') return '正在同步…';
  if (syncState === 'err') return '同步失败 · 已保存在本机';
  const last = db.meta.last;
  if (!last) return db.meta.code ? '等待首次同步' : '未开启';
  const diff = Date.now() - last;
  if (diff < 60000) return '已同步 · 刚刚';
  if (diff < 3600000) return '已同步 · ' + Math.floor(diff / 60000) + ' 分钟前';
  if (diff < DAY) return '已同步 · ' + Math.floor(diff / 3600000) + ' 小时前';
  return '已同步 · ' + fullDate(last);
}
function fmtCode(code) { return (code || '').replace(/(.{4})/g, '$1 ').trim(); }

function renderSync() {
  const has = !!db.meta.code;
  const box = $('#syncBox');
  box.innerHTML = has ? `
    <div class="card">
      <div class="sync-top">
        <div class="sync-ic">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.2A8 8 0 0 0 6.3 5.6L4 7.8"/><path d="M4 4.2v3.6h3.6"/><path d="M4 12.8a8 8 0 0 0 13.7 5.6L20 16.2"/><path d="M20 19.8v-3.6h-3.6"/></svg>
        </div>
        <div class="sync-txt">
          <h3>我的同步码</h3>
          <p>在另一台设备输入这串码即可合并</p>
        </div>
      </div>
      <div class="code-box">
        <code id="codeTxt">${esc(fmtCode(db.meta.code))}</code>
        <button class="copy" id="btnCopy">复制</button>
      </div>
      <button class="big primary" id="btnSync">立即同步</button>
      <div class="row2">
        <button class="big ghost" id="btnQR">二维码配对</button>
        <button class="big ghost" id="btnLeave" style="color:var(--red)">退出</button>
      </div>
      <div class="status"><i class="sd2 ${syncDotClass()}"></i><span id="syncStatusTxt">${esc(syncText())}</span></div>
    </div>` : `
    <div class="card">
      <div class="sync-top">
        <div class="sync-ic">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 17.5A4 4 0 0 1 6 9.6a5.6 5.6 0 0 1 10.8-1.3A4.2 4.2 0 0 1 18 17.5"/><path d="M12 11.5v6"/><path d="M9.6 15.2 12 17.6l2.4-2.4"/></svg>
        </div>
        <div class="sync-txt">
          <h3>开启双端同步</h3>
          <p>一台设备创建同步码，另一台输入</p>
        </div>
      </div>
      <button class="big primary" id="btnCreate">创建同步码</button>
      <div class="row2">
        <button class="big ghost" id="btnJoin">已有同步码</button>
      </div>
    </div>`;

  const extra = $('#syncExtra');
  extra.innerHTML = `
    <div class="group-h">同步设置</div>
    <div class="card list">
      <div class="cell">
        <span class="cname">自动同步</span>
        <label class="switch"><input type="checkbox" id="swAuto" ${db.meta.auto ? 'checked' : ''}><i></i></label>
      </div>
    </div>
    <div class="group-h">数据</div>
    <div class="card list">
      <button class="cell" id="btnExport"><span class="cname">导出备份文件</span><span class="chev">›</span></button>
      <button class="cell" id="btnImport"><span class="cname">导入备份合并</span><span class="chev">›</span></button>
      <button class="cell danger" id="btnClear"><span class="cname">清空本机笔记</span><span class="chev">›</span></button>
    </div>
    <p class="foot">笔记先存在本机，随时可离线使用；<br>设置同步码后，两端按时间自动合并，不会互相覆盖。</p>`;

  bindSyncEvents();
}

function updateSyncStatus() {
  const el = $('#syncStatusTxt');
  if (el) el.textContent = syncText();
  const dot = $('#syncBox .status .sd2');
  if (dot) dot.className = 'sd2 ' + syncDotClass();
}

/* ---------- 6. 面板（Sheet） ---------- */
const sheetEl = $('#sheet');
const sheetBody = $('#sheetBody');
const scrim = $('#scrim');
let sheetClosing = false;

function openSheet(opts) {
  const { html, cls = '', onClose } = opts || {};
  sheetBody.innerHTML = html || '';
  sheetEl.className = 'sheet' + (cls ? ' ' + cls : '');
  sheetEl.dataset.onClose = '1';
  sheetEl._onClose = onClose || null;
  scrim.classList.add('on');
  requestAnimationFrame(() => requestAnimationFrame(() => sheetEl.classList.add('on')));
}
function closeSheet() {
  if (!sheetEl.classList.contains('on')) return;
  sheetEl.classList.remove('on');
  scrim.classList.remove('on');
  const cb = sheetEl._onClose;
  sheetEl._onClose = null;
  setTimeout(() => {
    if (!sheetEl.classList.contains('on')) {
      sheetBody.innerHTML = '';
      sheetEl.className = 'sheet';
    }
  }, 460);
  if (cb) cb();
}
scrim.addEventListener('click', closeSheet);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeSheet(); $('#viewer').classList.remove('on'); return; }
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && compose) { e.preventDefault(); saveCompose(); }
});

/* 下拉关闭 */
(function bindGrab() {
  const grab = $('#grab');
  let st = null;
  grab.addEventListener('pointerdown', e => {
    st = { y0: e.clientY, dy: 0 };
    grab.setPointerCapture(e.pointerId);
    sheetEl.style.transition = 'none';
  });
  grab.addEventListener('pointermove', e => {
    if (!st) return;
    const dy = Math.max(0, e.clientY - st.y0);
    st.dy = dy;
    sheetEl.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (!st) return;
    const dy = st.dy; st = null;
    sheetEl.style.transition = '';
    sheetEl.style.transform = '';
    if (dy > 90) closeSheet();
  };
  grab.addEventListener('pointerup', end);
  grab.addEventListener('pointercancel', end);
})();

/* 图片查看 */
function viewImage(src) {
  $('#viewerImg').src = src;
  const v = $('#viewer');
  v.classList.add('on');
}
$('#viewer').addEventListener('click', () => {
  $('#viewer').classList.remove('on');
  setTimeout(() => { $('#viewerImg').src = ''; }, 300);
});

/* ---------- 7. 速记面板 ---------- */
let compose = null;

function openCompose(editId) {
  const editing = editId ? db.notes.find(n => n.id === editId) : null;
  const startCat = editing ? editing.catId : (db.meta.catLast || (db.cats[0] && db.cats[0].id) || '');
  compose = {
    id: editing ? editing.id : null,
    catId: startCat,
    imgs: editing ? (editing.imgs || []).slice() : [],
    startedAt: editing ? editing.c : Date.now()
  };

  const chips = db.cats.map(c => `<button class="chip${c.id === compose.catId ? ' on' : ''}" data-ccat="${c.id}"><i class="d" style="background:${c.c}"></i><span>${esc(c.name)}</span></button>`).join('');

  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head">
        <button class="sh-btn" id="cCancel">取消</button>
        <div class="sh-title">${editing ? '编辑' : '速记'}</div>
        <button class="sh-btn strong" id="cSave">保存</button>
      </div>
      <div class="sh-body" style="display:flex;flex-direction:column">
        <p class="c-time">${(editing ? '记录于 ' + fullStamp(editing.c) : '记录于 ' + fullStamp(compose.startedAt))}</p>
        <textarea class="ta" id="cText" placeholder="记下这个知识点…" spellcheck="false">${editing ? esc(editing.text) : ''}</textarea>
        <div class="c-imgs" id="cImgs"></div>
        <div class="c-tools">
          <button class="tool" id="cCam">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5h3l1.6-2.3h7.8l1.6 2.3h3v10.2a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3z"/><circle cx="12" cy="13.6" r="3.4"/></svg>
            <span>拍照</span>
          </button>
          <button class="tool" id="cLib">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.6" y="4.6" width="16.8" height="14.8" rx="3"/><circle cx="8.8" cy="9.6" r="1.7"/><path d="M4.4 17.2 9.6 12l3.6 3.4 2.8-2.4 3.6 4"/></svg>
            <span>相册</span>
          </button>
        </div>
        <p class="c-hint">归类到</p>
        <div class="c-cats" id="cCats">${chips}</div>
      </div>`,
    onClose: () => { compose = null; }
  });

  const ta = $('#cText');
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, window.innerHeight * 0.38) + 'px'; };
  ta.addEventListener('input', grow);
  ta.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    const files = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.type && it.type.indexOf('image') === 0) {
        const f = it.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length) { e.preventDefault(); addImages(files); }
  });
  // 打开面板时不主动聚焦，避免输入法随面板一起弹出把面板顶起来；
  // 用户点一下输入框再唤起键盘。
  setTimeout(grow, 60);

  $('#cCancel').addEventListener('click', closeSheet);
  $('#cSave').addEventListener('click', saveCompose);
  $('#cCam').addEventListener('click', () => $('#fileCam').click());
  $('#cLib').addEventListener('click', () => $('#fileLib').click());

  // 点分类不抢走输入框焦点（避免手机键盘收起）
  $('#cCats').addEventListener('pointerdown', e => { if (e.target.closest('.chip')) e.preventDefault(); });
  $('#cCats').addEventListener('click', e => {
    const b = e.target.closest('[data-ccat]');
    if (!b) return;
    compose.catId = b.dataset.ccat;
    $$('#cCats .chip').forEach(c => c.classList.toggle('on', c.dataset.ccat === compose.catId));
  });

  renderComposeImgs();
}

function renderComposeImgs() {
  const box = $('#cImgs');
  if (!box || !compose) return;
  box.innerHTML = compose.imgs.map((src, i) => `<div class="thumb"><img src="${src}" alt=""><button class="x" data-rimg="${i}">×</button></div>`).join('');
  $$('#cImgs .x').forEach(b => b.addEventListener('click', () => {
    compose.imgs.splice(+b.dataset.rimg, 1);
    renderComposeImgs();
  }));
}

async function addImages(files) {
  if (!compose) return;
  const arr = Array.from(files).slice(0, 6);
  for (const f of arr) {
    if (!/^image\//.test(f.type)) continue;
    try {
      const data = await compressImage(f);
      compose.imgs.push(data);
      renderComposeImgs();
    } catch (e) { }
  }
}

$('#fileCam').addEventListener('change', async e => { await addImages(e.target.files); e.target.value = ''; });
$('#fileLib').addEventListener('change', async e => { await addImages(e.target.files); e.target.value = ''; });

function saveCompose() {
  if (!compose) return;
  const text = ($('#cText').value || '').trim();
  if (!text && !compose.imgs.length) { toast('写点什么，或加张图'); return; }
  const now = Date.now();
  const savedCat = compose.catId;
  const isEdit = !!compose.id;
  const catName = catOf(savedCat).name;

  if (isEdit) {
    const n = db.notes.find(x => x.id === compose.id);
    if (n) { n.text = text; n.catId = savedCat; n.imgs = compose.imgs.slice(); n.u = now; }
  } else {
    const t0 = compose.startedAt || now;
    db.notes.push({ id: uid(), text, catId: savedCat, imgs: compose.imgs.slice(), c: t0, u: t0, del: false });
  }
  db.meta.catLast = savedCat;
  persist();
  closeSheet();
  if (ui.cat !== 'all' && ui.cat !== savedCat) ui.cat = 'all';
  renderHome();
  renderCats();
  toast(isEdit ? '已更新' : '已记到「' + catName + '」');
  scheduleSync();
}
