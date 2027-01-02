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

/* ---------- 0.5 Markdown 渲染（先整段转义，再排版，防注入） ---------- */
const MD_M = '\u0001';
function mdInline(raw) {
  let s = esc(raw);
  const hold = [];
  const keep = html => MD_M + (hold.push(html) - 1) + MD_M;
  // 行内代码
  s = s.replace(/`([^`\n]+)`/g, (m, t) => keep('<code>' + t + '</code>'));
  // [文字](链接)
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, t, u) =>
    keep('<a href="' + u.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener noreferrer">' + t + '</a>'));
  // 裸链接
  s = s.replace(/https?:\/\/[A-Za-z0-9\-._~:\/?#\[\]@!$&'()*+,;=%]+/g, u =>
    keep('<a href="' + u.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener noreferrer">' + u + '</a>'));
  // 加粗 / 斜体 / 删除线
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, (m, t) => '<strong>' + t + '</strong>');
  s = s.replace(/__([^_\n]+?)__/g, (m, t) => '<strong>' + t + '</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, (m, p, t) => p + '<em>' + t + '</em>');
  s = s.replace(/~~([^~\n]+?)~~/g, (m, t) => '<del>' + t + '</del>');
  return s.replace(new RegExp(MD_M + '(\\d+)' + MD_M, 'g'), (m, n) => hold[+n] || '');
}

function safeColor(c) {
  const s = String(c || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : '#8E8E93';
}
function rowTime(x, isCat) {
  if (!x) return 0;
  return isCat ? (Number(x.u) || 0) : (Number(x.u) || Number(x.c) || 0);
}
function isDataImg(s) {
  return typeof s === 'string' && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(s.trim());
}
function isSbImg(s) {
  return typeof s === 'string' && s.startsWith('sb:');
}
function sbImgPath(s) {
  if (!isSbImg(s)) return '';
  const p = s.slice(3).trim();
  if (!p || p.includes('..') || p.startsWith('/')) return '';
  return /^[a-z0-9]{4,32}\/[A-Za-z0-9._-]+$/i.test(p) ? p : '';
}
function cssEscUrl(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '%22').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/[\r\n]/g, '');
}
function shortHash(str) {
  let h = 0x811c9dc5;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
function dataUrlToBlob(dataUrl) {
  const m = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([\s\S]+)$/i);
  if (!m) return null;
  let mime = m[1].toLowerCase();
  if (mime === 'image/jpg') mime = 'image/jpeg';
  const b64 = m[2].replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
  return { blob: new Blob([bytes], { type: mime }), mime, ext: extMap[mime] || 'jpg' };
}
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error || new Error('read fail'));
    fr.readAsDataURL(blob);
  });
}
function safeImgSrc(s) {
  const str = String(s || '').trim();
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(str)) return str;
  if (/^https?:\/\/[^\s"'<>()]+$/i.test(str)) return str;
  if (/^blob:[^\s"'<>()]+$/i.test(str)) return str;
  return '';
}
function sanitizeCat(c) {
  if (!c || typeof c !== 'object') return null;
  const id = typeof c.id === 'string' ? c.id.trim() : '';
  if (!id || id.length > 80 || /[<>"'\s]/.test(id)) return null;
  return Object.assign({}, c, {
    id,
    name: String(c.name || '').slice(0, 40),
    c: safeColor(c.c),
    u: Number(c.u) || 0,
    del: !!c.del
  });
}
function sanitizeNote(n) {
  if (!n || typeof n !== 'object') return null;
  const id = typeof n.id === 'string' ? n.id.trim() : '';
  if (!id || id.length > 80 || /[<>"'\s]/.test(id)) return null;
  const imgs = Array.isArray(n.imgs)
    ? n.imgs.filter(s => typeof s === 'string' && (isSbImg(s) ? !!sbImgPath(s) : !!safeImgSrc(s)))
    : [];
  return Object.assign({}, n, {
    id,
    catId: typeof n.catId === 'string' ? n.catId.trim() : '',
    imgs,
    c: Number(n.c) || 0,
    u: Number(n.u) || 0,
    pin: Number(n.pin) || 0,
    cd: Number(n.cd) || 0,
    del: !!n.del,
    done: !!n.done
  });
}
function extractTags(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const kept = [];
  let fence = '';
  for (const line of lines) {
    const fm = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fm) {
      if (!fence) fence = fm[1].charAt(0).repeat(fm[1].length);
      else if (line.trim().startsWith(fence)) fence = '';
      continue;
    }
    if (!fence) kept.push(line);
  }
  const stripInline = line => {
    let out = '';
    for (let i = 0; i < line.length; ) {
      if (line[i] !== '`') { out += line[i++]; continue; }
      let j = i;
      while (j < line.length && line[j] === '`') j++;
      const ticks = j - i;
      let k = j, found = -1;
      while (k < line.length) {
        if (line[k] !== '`') { k++; continue; }
        let m = k;
        while (m < line.length && line[m] === '`') m++;
        if (m - k === ticks) { found = m; break; }
        k = m;
      }
      if (found > 0) { out += ' '; i = found; }
      else { out += line.slice(i, j); i = j; }
    }
    return out;
  };
  const stripped = kept.map(stripInline).join('\n');
  const out = [];
  const seen = new Set();
  const re = /(?:^|[^A-Za-z0-9_/:\-?&#])#([\u4e00-\u9fa5A-Za-z0-9_]{1,20})/g;
  let m;
  while ((m = re.exec(stripped))) {
    const t = m[1];
    if (!seen.has(t)) { seen.add(t); out.push(t); }
  }
  return out;
}
const _mdCache = new Map();
function mdToHtmlCached(note) {
  if (!note || !note.text) return '';
  const key = (note.id || '') + '|' + (note.u || note.c || 0) + '|' + note.text.length;
  if (_mdCache.has(key)) return _mdCache.get(key);
  const html = mdToHtml(note.text);
  if (_mdCache.size > 400) _mdCache.clear();
  _mdCache.set(key, html);
  return html;
}
function mdToHtml(src) {
  const text = String(src == null ? '' : src).replace(/\r\n?/g, '\n').replace(/\u0001/g, '');
  const lines = text.split('\n');
  const out = [];
  const isFence = l => /^\s{0,3}(```|~~~)/.test(l);
  const isHead = l => /^\s{0,3}#{1,6}\s+/.test(l);
  const isHr = l => /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l);
  const isQuote = l => /^\s{0,3}>/.test(l);
  const isUL = l => /^\s{0,3}[-+*]\s+/.test(l);
  const isOL = l => /^\s{0,3}\d{1,3}[.)]\s+/.test(l);
  const isTblSep = l => {
    const t = String(l || '').trim();
    return t.indexOf('|') >= 0 && /^\|?[\s:|-]+\|?$/.test(t) && /:?-{2,}/.test(t);
  };
  const isTable = i => lines[i].indexOf('|') >= 0 && i + 1 < lines.length && isTblSep(lines[i + 1]);
  const startsBlock = i => isFence(lines[i]) || isHead(lines[i]) || isHr(lines[i]) ||
    isQuote(lines[i]) || isUL(lines[i]) || isOL(lines[i]) || isTable(i);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    /* 代码块 */
    if (isFence(line)) {
      const mark = line.trim().slice(0, 3);
      const buf = [];
      i++;
      while (i < lines.length && lines[i].trim().indexOf(mark) !== 0) { buf.push(lines[i]); i++; }
      i++;
      out.push('<pre>' + (buf.length ? '<code>' + esc(buf.join('\n')) + '</code>' : '') + '</pre>');
      continue;
    }

    /* 标题 */
    let m;
    if ((m = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/))) {
      const lv = Math.min(m[1].length, 4);
      out.push('<h' + lv + '>' + mdInline(m[2].replace(/\s+#+\s*$/, '').trim()) + '</h' + lv + '>');
      i++; continue;
    }

    /* 分割线 */
    if (isHr(line)) { out.push('<hr>'); i++; continue; }

    /* 表格 */
    if (isTable(i)) {
      const cut = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const seps = cut(lines[i + 1]);
      const al = seps.map(c => {
        const l = c.charAt(0) === ':', r = c.charAt(c.length - 1) === ':';
        return l && r ? 'center' : (r ? 'right' : (l ? 'left' : ''));
      });
      const sty = k => al[k] ? ' style="text-align:' + al[k] + '"' : '';
      const head = cut(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') >= 0) { rows.push(cut(lines[i])); i++; }
      let t = '<div class="md-tbl"><table><thead><tr>' +
        head.map((c, k) => '<th' + sty(k) + '>' + mdInline(c) + '</th>').join('') + '</tr></thead><tbody>';
      rows.forEach(r => {
        t += '<tr>' + head.map((_, k) => '<td' + sty(k) + '>' + mdInline(r[k] || '') + '</td>').join('') + '</tr>';
      });
      out.push(t + '</tbody></table></div>');
      continue;
    }

    /* 引用 */
    if (isQuote(line)) {
      const buf = [];
      while (i < lines.length && isQuote(lines[i])) { buf.push(lines[i].replace(/^\s{0,3}>\s?/, '')); i++; }
      out.push('<blockquote>' + mdToHtml(buf.join('\n')) + '</blockquote>');
      continue;
    }

    /* 列表 */
    if (isUL(line) || isOL(line)) {
      const ordered = isOL(line);
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const hit = ordered ? l.match(/^\s{0,3}\d{1,3}[.)]\s+(.*)$/) : l.match(/^\s{0,3}[-+*]\s+(.*)$/);
        if (!hit) {
          if (!l.trim()) break;
          if (/^\s{2,}/.test(l) && items.length) { items[items.length - 1] += '<br>' + mdInline(l.trim()); i++; continue; }
          break;
        }
        items.push(mdInline(hit[1]));
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push('<' + tag + '>' + items.map(x => '<li>' + x + '</li>').join('') + '</' + tag + '>');
      continue;
    }

    /* 段落 */
    const buf = [];
    while (i < lines.length && lines[i].trim() && !(buf.length && startsBlock(i))) {
      buf.push(mdInline(lines[i]));
      i++;
    }
    if (!buf.length) { i++; continue; }
    out.push('<p>' + buf.join('<br>') + '</p>');
  }
  return out.join('');
}

let toastTimer = null;
function toast(msg, ms) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.style.pointerEvents = 'none';
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('on');
    t.style.pointerEvents = 'none';
  }, ms || 1900);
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
  meta: { code: '', auto: true, on: true, last: 0, catLast: '', sbUrl: '', sbKey: '' }
};

let _idbPromise = null;
function openIDB() {
  if (_idbPromise) return _idbPromise;
  _idbPromise = new Promise((resolve) => {
    if (!window.indexedDB) return resolve(null);
    let req;
    try { req = indexedDB.open('quicknote', 2); } catch (e) { return resolve(null); }
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains('kv')) idb.createObjectStore('kv');
      if (!idb.objectStoreNames.contains('imgcache')) idb.createObjectStore('imgcache');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return _idbPromise;
}

async function imgCacheGet(key) {
  try {
    const idb = await openIDB();
    if (!idb || !idb.objectStoreNames.contains('imgcache')) return null;
    return await new Promise((res, rej) => {
      const tx = idb.transaction('imgcache', 'readonly');
      const r = tx.objectStore('imgcache').get(key);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  } catch (e) { return null; }
}
async function imgCachePut(key, val) {
  try {
    const idb = await openIDB();
    if (!idb || !idb.objectStoreNames.contains('imgcache')) return;
    await new Promise((res, rej) => {
      const tx = idb.transaction('imgcache', 'readwrite');
      tx.objectStore('imgcache').put(val, key);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) { }
}
async function imgCacheDel(key) {
  try {
    const idb = await openIDB();
    if (!idb || !idb.objectStoreNames.contains('imgcache')) return;
    await new Promise((res, rej) => {
      const tx = idb.transaction('imgcache', 'readwrite');
      tx.objectStore('imgcache').delete(key);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) { }
}

const _sbObjUrls = new Map();
const _sbInflight = new Map();
function revokeSbUrl(path) {
  const u = _sbObjUrls.get(path);
  if (u) {
    try { URL.revokeObjectURL(u); } catch (_) { }
    _sbObjUrls.delete(path);
  }
}
async function resolveSbImg(ref) {
  if (!isSbImg(ref)) return safeImgSrc(ref);
  const path = sbImgPath(ref);
  if (!path) return '';
  if (_sbObjUrls.has(path)) return _sbObjUrls.get(path);
  if (_sbInflight.has(path)) return _sbInflight.get(path);
  const p = (async () => {
    try {
      const cached = await imgCacheGet(ref);
      if (cached) {
        if (typeof Blob !== 'undefined' && cached instanceof Blob) {
          const u = URL.createObjectURL(cached);
          _sbObjUrls.set(path, u);
          return u;
        }
        if (typeof cached === 'string') {
          const ok = safeImgSrc(cached);
          if (ok) return ok;
        }
      }
      if (typeof sb !== 'undefined' && sb && navigator.onLine) {
        const res = await sb.storage.from('qn-img').download(path);
        if (res && !res.error && res.data) {
          await imgCachePut(ref, res.data);
          const u = URL.createObjectURL(res.data);
          _sbObjUrls.set(path, u);
          return u;
        }
      }
    } catch (e) { }
    return '';
  })().finally(() => { _sbInflight.delete(path); });
  _sbInflight.set(path, p);
  return p;
}
function hydrateSbImages(root) {
  const scope = root || document;
  scope.querySelectorAll('[data-sb-src]').forEach(el => {
    const ref = el.getAttribute('data-sb-src');
    if (!ref) return;
    resolveSbImg(ref).then(url => {
      if (!url || el.getAttribute('data-sb-src') !== ref) return;
      if (el.tagName === 'IMG') {
        if (el.src !== url) el.src = url;
      } else {
        el.style.backgroundImage = `url('${cssEscUrl(url)}')`;
      }
    });
  });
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
let _persistWarned = false;
async function doPersist() {
  const plain = {
    v: db.v,
    meta: Object.assign({}, db.meta),
    cats: (db.cats || []).map(c => Object.assign({}, c)),
    notes: (db.notes || []).map(n => Object.assign({}, n, { imgs: Array.isArray(n.imgs) ? n.imgs.slice() : [] }))
  };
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
  } catch (e) {
    console.warn('IDB persist error:', e);
  }
  try {
    localStorage.setItem('qn.db', JSON.stringify(plain));
  } catch (e) {
    if (!_persistWarned) {
      _persistWarned = true;
      toast('本地存储空间不足，请清理或导出备份');
    }
  }
}
window.addEventListener('pagehide', () => {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; doPersist(); }
});

/* ---------- 2. 状态 ---------- */
let ui = { tab: 'home', q: '', cat: 'all', tag: '', showDone: false };
let scrollPos = { home: 0, cats: 0, sync: 0 };
let animateNext = true;
let suppressClick = false;

function catOf(id) {
  return db.cats.find(c => c.id === id && !c.del) || { id: '', name: '未归类', c: '#8E8E93' };
}
function liveNotes() { return db.notes.filter(n => !n.del); }
function liveCats() { return db.cats.filter(c => !c.del); }
function todoNotes() { return liveNotes().filter(n => !n.done); }
function doneNotes() { return liveNotes().filter(n => n.done); }

/* 排序：置顶排最前（后置顶的更靠上），其余按最新更新时间倒序 */
function noteCmp(a, b) {
  const pa = a.pin ? 1 : 0, pb = b.pin ? 1 : 0;
  if (pa !== pb) return pb - pa;
  if (pa && pb) return (Number(b.pin) || 0) - (Number(a.pin) || 0);
  const ta = rowTime(a, false), tb = rowTime(b, false);
  if (tb !== ta) return tb - ta;
  return (Number(b.c) || 0) - (Number(a.c) || 0);
}

/* ---------- 3. 渲染：首页 ---------- */
function chipHTML(id, name, color, on) {
  const n = id === 'all' ? liveNotes().length : liveNotes().filter(x => x.catId === id).length;
  const dot = color ? `<i class="d" style="background:${esc(safeColor(color))}"></i>` : '';
  return `<button class="chip${on ? ' on' : ''}" data-chip="${esc(id)}">${dot}<span>${esc(name)}</span><span class="n">${n}</span></button>`;
}

/* 文本里带 Markdown 表格（含分隔行）的卡片，预览时完整展示，不做高度截断 */
const TBL_RE = /^\s*\|?[\s:|-]*:?-{2,}[\s:|-]*\|?\s*$/m;

/* 被截断的卡片加一层底部渐隐，避免文字被硬边切掉 */
function markClamps(root) {
  (root || document).querySelectorAll('#list .nt').forEach(el => {
    el.classList.remove('clamp');
    if (el.scrollHeight - el.clientHeight > 4) el.classList.add('clamp');
  });
}

function noteHTML(n, i) {
  const cat = catOf(n.catId);
  const imgs = (n.imgs || []).slice(0, 3);
  const rest = (n.imgs || []).length - imgs.length;
  let imgHTML = '';
  if (imgs.length) {
    // 列表缩略图故意不用 <img>：改为 CSS 背景图。<img> 会被 iPadOS 的「实况文本 / Live Text」
    // 识别出图片里的文字并在长按时弹系统「拷贝/查询/翻译…」菜单；背景图不会成为取字目标。
    imgHTML = `<div class="ni ${imgs.length === 1 ? 'one' : ''}">` +
      imgs.map((src, idx) => {
        if (isSbImg(src) && sbImgPath(src)) {
          const cached = _sbObjUrls.get(sbImgPath(src)) || '';
          const sty = cached ? ` style="background-image:url('${cssEscUrl(cached)}')"` : '';
          return `<span class="nii" role="img" aria-label="笔记图片" data-i="${idx}" data-sb-src="${esc(src)}"${sty}><i class="imh" aria-hidden="true"></i></span>`;
        }
        const ok = safeImgSrc(src);
        return `<span class="nii" role="img" aria-label="笔记图片" data-i="${idx}" style="background-image:url('${cssEscUrl(ok)}')"><i class="imh" aria-hidden="true"></i></span>`;
      }).join('') +
      (rest > 0 ? `<div class="more">+${rest}</div>` : '') + `</div>`;
  }
  const cls = ['note'];
  if (imgs.length) cls.push('hasimg');
  if (n.done) cls.push('done');
  if (n.pin) cls.push('pinned');
  const nid = esc(n.id);
  return `<div class="row${animateNext ? ' a' : ''}" data-id="${nid}" style="--i:${i}">
    <div class="row-act"><button class="del" data-del="${nid}">删除</button></div>
    <article class="${cls.join(' ')}">
      <div class="nh">
        <button class="tag" data-tag="${nid}"><i style="background:${esc(safeColor(cat.c))}"></i><span>${esc(cat.name)}</span></button>
        <div class="nh-r">
          ${n.pin ? `<span class="pin-badge" title="已置顶"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg><span>置顶</span></span>` : ''}
          <span class="tm">${shortDate(rowTime(n, false))}</span>
          <button class="ck${n.done ? ' on' : ''}" data-done="${nid}" aria-label="${n.done ? '取消完成' : '标记完成'}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 12.6l4.4 4.4L18.9 7.4"/></svg>
          </button>
        </div>
      </div>
      ${n.text ? `<div class="nt md${TBL_RE.test(n.text) ? ' md-t' : ''}">${mdToHtmlCached(n)}</div>` : ''}
      ${(() => { const ts = extractTags(n.text); return ts.length ? `<div class="note-tags">${ts.map(t => `<button type="button" class="tag-pill${ui.tag === t ? ' on' : ''}" data-tag-filter="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''; })()}
      ${imgHTML}
    </article>
  </div>`;
}

function listCols() {
  if (window.matchMedia('(min-width:1520px)').matches) return 3;
  if (window.matchMedia('(min-width:1200px)').matches) return 2;
  return 1;
}
let _lastCols = 1;
let _lastListW = 0;

function renderHome() {
  if (typeof ctxOpen !== 'undefined' && ctxOpen) closeCtx();
  const total = liveNotes().length;
  const today = liveNotes().filter(n => groupOf(rowTime(n, false)) === '今天').length;
  const rest = todoNotes().length;
  $('#hSub').innerHTML = total
    ? `共 <b>${total}</b> 条 · 今天 <b>${today}</b> 条${doneNotes().length ? ' · 待完成 <b>' + rest + '</b>' : ''}`
    : '还没有记录，随手记一条试试';

  $('#hChips').innerHTML = chipHTML('all', '全部', null, ui.cat === 'all') +
    liveCats().map(c => chipHTML(c.id, c.name, c.c, ui.cat === c.id)).join('');

  const tagBar = $('#hTagBar');
  if (tagBar) {
    if (ui.tag) {
      tagBar.hidden = false;
      tagBar.innerHTML = `<button type="button" class="active-tag-chip" data-clear-tag><span>#${esc(ui.tag)}</span><i aria-hidden="true">×</i></button>`;
    } else {
      tagBar.hidden = true;
      tagBar.innerHTML = '';
    }
  }

  let list = liveNotes();
  if (ui.cat !== 'all') list = list.filter(n => n.catId === ui.cat);
  if (ui.tag) list = list.filter(n => extractTags(n.text).indexOf(ui.tag) >= 0);
  if (ui.q.trim()) {
    const q = ui.q.trim().toLowerCase();
    list = list.filter(n => (n.text || '').toLowerCase().includes(q));
  }
  list.sort(noteCmp);

  const todo = list.filter(n => !n.done);
  const done = list.filter(n => n.done);

  const box = $('#list');
  const cols = listCols();
  _lastCols = cols;
  if (!list.length) {
    box.innerHTML = `<div class="empty">
      <div class="eic">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="3.2" width="16" height="17.6" rx="4.2"/><path d="M8.2 8.6h7.6M8.2 12.2h5.4"/>
        </svg>
      </div>
      <h3>${ui.q ? '没有找到相关笔记' : (ui.tag ? `没有包含 #${esc(ui.tag)} 的笔记` : (ui.cat === 'all' ? '还没有笔记' : '这个分类还是空的'))}</h3>
      <p>${ui.q ? '换个关键词试试' : (ui.tag ? '点上面的标签 × 清除筛选' : '点右下角的 ＋，随手记一个知识点，拍照也行')}</p>
      ${(ui.q || ui.tag) ? '' : '<button class="go" id="emptyGo">开始记录</button>'}
    </div>`;
  } else if (cols === 1) {
    /* 置顶的单独放最上面一组，其余仍按「今天 / 昨天 / …」分组 */
    const pinTodo = todo.filter(n => n.pin);
    const restTodo = todo.filter(n => !n.pin);
    const groups = new Map();
    restTodo.forEach(n => {
      const g = groupOf(rowTime(n, false));
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(n);
    });
    let html = '';
    let idx = 0;
    if (pinTodo.length) {
      html += `<div class="group-h pin-h">置顶</div>`;
      pinTodo.forEach(n => { html += noteHTML(n, idx++); });
    }
    ['今天', '昨天', '最近七天', '更早'].forEach(g => {
      const arr = groups.get(g);
      if (!arr || !arr.length) return;
      html += `<div class="group-h">${g}</div>`;
      arr.forEach(n => { html += noteHTML(n, idx++); });
    });
    if (!todo.length) {
      html += `<div class="empty small">
        <div class="eic" style="width:56px;height:56px;border-radius:18px;margin-bottom:14px">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 12.6l4.4 4.4L18.9 7.4"/></svg>
        </div>
        <h3>都标记完成了</h3>
        <p>${ui.q ? '这些关键词下的笔记都已完成' : '下面的「已完成」里可以点开翻看'}</p>
      </div>`;
    }
    if (done.length) {
      html += `<button class="group-h done-h${ui.showDone ? ' on' : ''}" id="doneToggle">
        <span>已完成</span><span class="cn">${done.length}</span>
        <svg class="cv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.5l6 6 6-6"/></svg>
      </button>`;
      if (ui.showDone) done.forEach(n => { html += noteHTML(n, idx++); });
    }
    box.innerHTML = html;
    markClamps(box);
    hydrateSbImages(box);
  } else {
    /* 桌面多列：不用 CSS column-count（Safari / iPadOS 多列会把列排歪或溢出屏幕），
       改用 flex 列 + 按高度手动分列 */
    let idx = 0;
    const blocks = [];
    if (todo.length) blocks.push({ cols: true, items: todo.map(n => noteHTML(n, idx++)) });
    else blocks.push({ html: `<div class="empty small">
        <div class="eic" style="width:56px;height:56px;border-radius:18px;margin-bottom:14px">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 12.6l4.4 4.4L18.9 7.4"/></svg>
        </div>
        <h3>都标记完成了</h3>
        <p>${ui.q ? '这些关键词下的笔记都已完成' : '下面的「已完成」里可以点开翻看'}</p>
      </div>` });
    if (done.length) {
      blocks.push({ html: `<button class="group-h done-h${ui.showDone ? ' on' : ''}" id="doneToggle">
        <span>已完成</span><span class="cn">${done.length}</span>
        <svg class="cv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.5l6 6 6-6"/></svg>
      </button>` });
      if (ui.showDone) blocks.push({ cols: true, items: done.map(n => noteHTML(n, idx++)) });
    }
    box.innerHTML = '';
    const gap = 16;
    const fullW = box.clientWidth || 1026;
    _lastListW = fullW;
    const colW = Math.max(200, Math.floor((fullW - gap * (cols - 1)) / cols));
    blocks.forEach(b => {
      if (!b.cols) {
        const tmp = document.createElement('div');
        tmp.innerHTML = b.html;
        while (tmp.firstChild) box.appendChild(tmp.firstChild);
        return;
      }
      const stage = document.createElement('div');
      stage.className = 'col col-stage';
      stage.style.width = colW + 'px';
      stage.innerHTML = b.items.join('');
      document.body.appendChild(stage);
      const rows = Array.from(stage.children);
      const hs = rows.map(r => r.getBoundingClientRect().height + 14);
      const totalH = hs.reduce((x, y) => x + y, 0);
      // 保持从上到下、从左到右的时间顺序，在累计高度最接近 i/cols 的位置切列
      const pre = [0];
      hs.forEach(h => pre.push(pre[pre.length - 1] + h));
      const cuts = [0];
      let prev = 0;
      for (let k = 1; k < cols; k++) {
        const target = k * totalH / cols;
        let best = prev + 1, bd = Infinity;
        const maxC = rows.length - (cols - k);
        for (let c = prev + 1; c <= maxC; c++) {
          const d = Math.abs(pre[c] - target);
          if (d < bd) { bd = d; best = c; }
        }
        cuts.push(best); prev = best;
      }
      cuts.push(rows.length);
      const buckets = Array.from({ length: cols }, () => []);
      for (let k = 0; k < cols; k++) for (let i = cuts[k]; i < cuts[k + 1]; i++) buckets[k].push(rows[i]);
      const wrap = document.createElement('div');
      wrap.className = 'cols';
      wrap.innerHTML = '<div class="col"></div>'.repeat(cols);
      const colEls = Array.from(wrap.children);
      buckets.forEach((arr, k) => arr.forEach(r => colEls[k].appendChild(r)));
      box.appendChild(wrap);
      stage.remove();
    });
    markClamps(box);
    hydrateSbImages(box);
  }
  animateNext = false;
}

/* ---------- 4. 渲染：分类 ---------- */
function renderCats() {
  const rows = liveCats().map(c => {
    const n = liveNotes().filter(x => x.catId === c.id).length;
    const d = liveNotes().filter(x => x.catId === c.id && x.done).length;
    return `<button class="cell" data-cat="${esc(c.id)}">
      <i class="dot" style="background:${esc(safeColor(c.c))}"></i>
      <span class="cname">${esc(c.name)}</span>
      <span class="cnt">${n}${d ? `<em>${d} 已完成</em>` : ''}</span>
      <span class="chev">›</span>
    </button>`;
  }).join('');
  $('#catList').innerHTML = rows + `<button class="cell" id="addCat">
      <span class="addic" style="font-size:19px;line-height:1;margin-right:1px">＋</span>
      <span class="cname" style="color:var(--blue)">新建分类</span>
    </button>`;
}

/* ---------- 5. 渲染：同步（Supabase 云端） ---------- */
let syncState = 'idle';   // idle | busy | ok | err
let rtState = 'off';      // off | connecting | live | down

/* 云端默认项目：填好一次，其他设备只需要一串空间码 */
const CLOUD_DEFAULT = {
  url: 'https://aqvcjdhyowpycmmlxfqd.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFxdmNqZGh5b3dweWNtbWx4ZnFkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNjY3ODQsImV4cCI6MjExMjY0Mjc4NH0.9zUWEMPOw9S9vgIJQ8EA6duXrYGvAsWXfPUiOU6Cxzk',
  space: ''
};
function cloudUrl() { return db.meta.sbUrl || CLOUD_DEFAULT.url; }
function cloudKey() { return db.meta.sbKey || CLOUD_DEFAULT.key; }

const SUPABASE_SQL = `-- 快速笔记 · 云端表结构（在 Supabase 的 SQL Editor 里整体运行一次）
create table if not exists public.qn_notes (
  space text not null,
  id text not null,
  payload jsonb not null,
  updated_at bigint not null default 0,
  primary key (space, id)
);
create table if not exists public.qn_cats (
  space text not null,
  id text not null,
  payload jsonb not null,
  updated_at bigint not null default 0,
  primary key (space, id)
);
create index if not exists qn_notes_space_idx on public.qn_notes (space);
create index if not exists qn_cats_space_idx  on public.qn_cats  (space);

alter table public.qn_notes enable row level security;
alter table public.qn_cats  enable row level security;
drop policy if exists qn_notes_all on public.qn_notes;
drop policy if exists qn_cats_all  on public.qn_cats;
drop policy if exists qn_notes_space on public.qn_notes;
drop policy if exists qn_cats_space  on public.qn_cats;

create policy qn_notes_space on public.qn_notes for all to anon
  using (space = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')))
  with check (space = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')));

create policy qn_cats_space on public.qn_cats for all to anon
  using (space = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')))
  with check (space = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')));

-- 私有图片桶 qn-img（5MB，仅允许 jpeg/png/webp）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qn-img', 'qn-img', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists qn_img_space_select on storage.objects;
drop policy if exists qn_img_space_insert on storage.objects;
drop policy if exists qn_img_space_update on storage.objects;
drop policy if exists qn_img_space_delete on storage.objects;

create policy qn_img_space_select on storage.objects for select to anon
  using (bucket_id = 'qn-img' and (storage.foldername(name))[1] = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')));
create policy qn_img_space_insert on storage.objects for insert to anon
  with check (bucket_id = 'qn-img' and (storage.foldername(name))[1] = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')));
create policy qn_img_space_update on storage.objects for update to anon
  using (bucket_id = 'qn-img' and (storage.foldername(name))[1] = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')))
  with check (bucket_id = 'qn-img' and (storage.foldername(name))[1] = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')));
create policy qn_img_space_delete on storage.objects for delete to anon
  using (bucket_id = 'qn-img' and (storage.foldername(name))[1] = (select nullif((current_setting('request.headers', true)::jsonb ->> 'x-space-code'), '')));`;

function syncReady() { return !!(cloudUrl() && cloudKey() && db.meta.code && db.meta.on !== false); }

function rtDotClass() {
  if (rtState === 'live') return 'ok';
  if (rtState === 'connecting' || syncState === 'busy') return 'busy';
  if (syncState === 'err' || rtState === 'down') return 'err';
  return '';
}
function rtLabel() {
  if (rtState === 'live') return '实时';
  if (rtState === 'connecting') return '连接中';
  if (rtState === 'down') return '重连中';
  return '未连接';
}
function syncTitle() {
  if (rtState === 'live') return '云端已连接';
  if (rtState === 'connecting' || syncState === 'busy') return '正在连接云端';
  if (rtState === 'down') return '云端连接中断';
  if (syncState === 'err') return '云端同步异常';
  if (db.meta.last) return '云端已配置';
  return '等待连接云端';
}
function fmtCode(code) { return (code || '').replace(/(.{4})/g, '$1 ').trim(); }
function agoText(ts) {
  const d = Date.now() - ts;
  if (d < 60000) return '刚刚';
  if (d < 3600000) return Math.floor(d / 60000) + ' 分钟前';
  if (d < DAY) return Math.floor(d / 3600000) + ' 小时前';
  return fullDate(ts);
}
function syncText() {
  if (syncState === 'busy') return '正在同步…';
  if (rtState === 'live') return db.meta.last ? '实时同步中 · 上次 ' + agoText(db.meta.last) : '实时同步中';
  if (rtState === 'connecting') return '正在连接云端…';
  if (rtState === 'down') return '连接断开了，正在自动重连 · 笔记已存本机';
  if (syncState === 'err') return '同步失败 · 笔记已存本机，稍后自动重试';
  if (!db.meta.last) return '等待首次同步';
  return '上次同步 ' + agoText(db.meta.last);
}
function hostOf(u) {
  try { return new URL(u).host; } catch (e) { return u || ''; }
}

const IC_CLOUD_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 17.5A4 4 0 0 1 6 9.6a5.6 5.6 0 0 1 10.8-1.3A4.2 4.2 0 0 1 18 17.5"/><path d="M12 17.5v-6"/><path d="M9.6 14.4 12 12l2.4 2.4"/></svg>';
const IC_CLOUD_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 17.5A4 4 0 0 1 6 9.6a5.6 5.6 0 0 1 10.8-1.3A4.2 4.2 0 0 1 18 17.5"/><path d="M9.4 12.8l1.9 1.9 3.4-3.6"/></svg>';

function renderSync() {
  const on = syncReady();
  const buildVer = (document.querySelector('meta[name="qn-build"]') || {}).content || '';
  const box = $('#syncBox');
  box.innerHTML = on ? `
    <div class="card sync-card">
      <div class="sync-top">
        <div class="sync-ic">${IC_CLOUD_OK}</div>
        <div class="sync-txt">
          <h3 id="syncTitleTxt">${esc(syncTitle())}</h3>
          <p>${esc(hostOf(cloudUrl()))}</p>
        </div>
        <span class="pill ${rtDotClass()}" id="rtPill">${rtLabel()}</span>
      </div>
      <p class="field-label">空间码</p>
      <div class="code-box">
        <code id="codeTxt">${esc(fmtCode(db.meta.code))}</code>
        <button class="copy" id="btnCopy">复制</button>
      </div>
      <p class="sync-note">另一台设备打开同一网址，进「同步」把这串空间码填进去就行——云端地址已经内置，不用再填 Project URL 和 key。</p>
      <button class="big primary" id="btnSync">立即同步</button>
      <div class="row2">
        <button class="big ghost" id="btnSetup">换空间码</button>
        <button class="big ghost" id="btnLeave" style="color:var(--red)">断开</button>
      </div>
      <div class="status"><i class="sd2 ${rtDotClass()}"></i><span id="syncStatusTxt">${esc(syncText())}</span></div>
    </div>` : `
    <div class="card sync-card">
      <div class="sync-top">
        <div class="sync-ic">${IC_CLOUD_UP}</div>
        <div class="sync-txt">
          <h3>填个空间码就能连</h3>
          <p>云端已内置 · 手机电脑实时互通</p>
        </div>
      </div>
      <p class="field-label">空间码</p>
      <div class="join-row">
        <input class="input code" id="fJoin" placeholder="输入你的空间码" value="${esc(db.meta.code || '')}" autocapitalize="off" autocorrect="off" spellcheck="false">
        <button class="big primary join-btn" id="btnJoin">连接</button>
      </div>
      <p class="sync-note">同一串空间码 = 同一份笔记，两台设备都填这串就会自动合并。</p>
      <button class="big ghost" id="btnSetup" style="margin-top:10px">高级设置（用自己的 Supabase）</button>
    </div>`;

  const extra = $('#syncExtra');
  extra.innerHTML = `
    <div class="group-h">同步设置</div>
    <div class="card list">
      <div class="cell">
        <span class="cname">自动同步</span>
        <label class="switch"><input type="checkbox" id="swAuto" ${db.meta.auto ? 'checked' : ''}><i></i></label>
      </div>
      <div class="cell">
        <span class="cname">离线记录</span>
        <span class="cnt" style="font-size:13px">始终开启</span>
      </div>
    </div>
    <div class="group-h">数据</div>
    <div class="card list">
      <button class="cell" id="btnExport"><span class="cname">导出备份文件</span><span class="chev">›</span></button>
      <button class="cell" id="btnImport"><span class="cname">导入备份合并</span><span class="chev">›</span></button>
      <button class="cell danger" id="btnClear"><span class="cname">清空本机笔记</span><span class="chev">›</span></button>
    </div>
    <p class="foot">笔记先写进本机数据库，联网后自动推到云端；<br>两台设备按修改时间合并，不会互相覆盖。${buildVer ? `<br>当前版本 ${esc(buildVer)}` : ''}</p>`;

  bindSyncEvents();
  updateRail();
}

function updateRail() {
  const t = $('#railTxt'), d = $('#railDot');
  if (!t) return;
  if (!syncReady()) {
    t.textContent = '未连云端';
    if (d) d.className = 'rf-dot';
    return;
  }
  t.textContent = syncState === 'busy' ? '同步中…' : rtState === 'live' ? '云端实时同步' : rtLabel();
  if (d) d.className = 'rf-dot ' + rtDotClass();
}


function updateSyncStatus() {
  const el = $('#syncStatusTxt');
  if (el) el.textContent = syncText();
  const dot = $('#syncBox .status .sd2');
  if (dot) dot.className = 'sd2 ' + rtDotClass();
  const pill = $('#rtPill');
  if (pill) { pill.className = 'pill ' + rtDotClass(); pill.textContent = rtLabel(); }
  const title = $('#syncTitleTxt');
  if (title) title.textContent = syncTitle();
  updateRail();
}

/* 勾选完成 / 取消完成 */
function toggleDone(id) {
  const n = db.notes.find(x => x.id === id && !x.del);
  if (!n) return;
  const now = Math.max(Date.now(), rowTime(n, false) + 1);
  n.done = !n.done;
  n.u = now;
  n.cd = n.done ? now : 0;
  persist();
  renderHome();
  renderCats();
  toast(n.done ? '已完成 · 收进底部「已完成」' : '已恢复');
  scheduleSync();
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
  const appEl = $('#app');
  if (appEl) {
    appEl.style.height = '';
    appEl.style.transform = '';
  }
  document.body.classList.remove('kb');
  const cb = sheetEl._onClose;
  sheetEl._onClose = null;
  setTimeout(() => {
    if (!sheetEl.classList.contains('on')) {
      sheetBody.innerHTML = '';
      sheetEl.className = 'sheet';
    }
    if (window.__qnMaybeApplyUpdate) window.__qnMaybeApplyUpdate();
  }, 460);
  if (cb) cb();
}
scrim.addEventListener('click', closeSheet);
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (cropCloseFn) { cropCloseFn(); return; }
  if (typeof ctxOpen !== 'undefined' && ctxOpen) { closeCtx(); return; }
  if (viewerEl.classList.contains('on')) { closeViewer(); return; }
  closeSheet();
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

/* ---------- 6.4 图片查看：双指缩放 / 双击放大 / 下滑关闭 ---------- */
const viewerEl = $('#viewer');
const viewerImg = $('#viewerImg');
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const V = { s: 1, x: 0, y: 0, box: null, ptrs: new Map(), pinch: null, drag: null, moved: 0, tapT: 0, lastTap: 0 };

function vBox() {
  const vr = viewerEl.getBoundingClientRect();
  viewerImg.style.transition = 'none';
  viewerImg.style.transform = 'none';
  const r = viewerImg.getBoundingClientRect();
  V.box = { vw: vr.width, vh: vr.height, l: r.left - vr.left, t: r.top - vr.top, w: r.width, h: r.height };
}
function vClamp() {
  const b = V.box; if (!b) return;
  const W = b.w * V.s, H = b.h * V.s;
  V.x = W <= b.vw ? (b.vw - W) / 2 - b.l : Math.min(-b.l, Math.max(b.vw - W - b.l, V.x));
  V.y = H <= b.vh ? (b.vh - H) / 2 - b.t : Math.min(-b.t, Math.max(b.vh - H - b.t, V.y));
}
function vRender(anim) {
  viewerImg.style.transition = anim ? 'transform .3s cubic-bezier(.22,1.2,.36,1)' : 'none';
  viewerImg.style.transform = 'translate3d(' + V.x + 'px,' + V.y + 'px,0) scale(' + V.s + ')';
}
function vZoomTo(ns, ax, ay, anim) {
  if (!V.box) return;
  ns = Math.max(1, Math.min(5, ns));
  const k = ns / V.s;
  const u = ax - V.box.l, v = ay - V.box.t;
  V.x = u - k * (u - V.x);
  V.y = v - k * (v - V.y);
  V.s = ns;
  if (V.s <= 1.001) { V.s = 1; V.x = 0; V.y = 0; }
  vClamp(); vRender(anim);
}
function openViewer(src) {
  viewerImg.src = src;
  V.s = 1; V.x = 0; V.y = 0; V.moved = 0;
  viewerEl.style.opacity = '';
  viewerEl.classList.add('on');
  const go = () => { if (!viewerEl.classList.contains('on')) return; vBox(); vClamp(); vRender(false); };
  if (viewerImg.complete && viewerImg.naturalWidth) go(); else viewerImg.onload = go;
}
function closeViewer() {
  if (!viewerEl.classList.contains('on')) return;
  viewerEl.classList.remove('on');
  viewerEl.style.opacity = '';
  setTimeout(() => {
    if (viewerEl.classList.contains('on')) return;
    viewerImg.src = BLANK;
    viewerImg.style.transform = '';
    V.s = 1; V.x = 0; V.y = 0;
  }, 300);
}
let _vList = [], _vIdx = 0, _vReqId = 0;
function showViewerAt(idx) {
  if (!_vList.length) return;
  _vIdx = Math.max(0, Math.min(_vList.length - 1, idx || 0));
  const p = $('#viewerPrev'), nx = $('#viewerNext');
  if (p) p.hidden = _vList.length < 2;
  if (nx) nx.hidden = _vList.length < 2;
  const raw = _vList[_vIdx];
  const reqId = ++_vReqId;
  if (isSbImg(raw)) {
    const cached = _sbObjUrls.get(sbImgPath(raw));
    if (cached) { openViewer(cached); return; }
    openViewer(BLANK);
    resolveSbImg(raw).then(u => {
      if (reqId !== _vReqId || !viewerEl.classList.contains('on')) return;
      if (u) openViewer(u);
      else toast('图片加载失败');
    });
    return;
  }
  const ok = safeImgSrc(raw);
  if (ok) openViewer(ok);
}
function viewGallery(list, idx) {
  _vList = (list || []).filter(s => typeof s === 'string' && (isSbImg(s) ? !!sbImgPath(s) : !!safeImgSrc(s)));
  if (!_vList.length) return;
  showViewerAt(idx || 0);
}
function viewImage(src) {
  if (typeof src !== 'string') return;
  if (!(isSbImg(src) ? !!sbImgPath(src) : !!safeImgSrc(src))) return;
  _vList = [src];
  showViewerAt(0);
}

viewerEl.addEventListener('pointerdown', e => {
  if (!viewerEl.classList.contains('on')) return;
  if (e.target.closest('button')) return;
  V.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (V.ptrs.size === 1) {
    V.moved = 0;
    V.drag = { x0: e.clientX, y0: e.clientY, tx: V.x, ty: V.y, s0: V.s };
  } else if (V.ptrs.size === 2 && V.box) {
    const arr = Array.from(V.ptrs.values());
    const a = arr[0], b = arr[1];
    const vr = viewerEl.getBoundingClientRect();
    V.pinch = {
      d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      s0: V.s, x0: V.x, y0: V.y,
      mx0: (a.x + b.x) / 2 - vr.left,
      my0: (a.y + b.y) / 2 - vr.top
    };
    V.drag = null;
  }
  try { viewerEl.setPointerCapture(e.pointerId); } catch (_) { }
});

viewerEl.addEventListener('pointermove', e => {
  if (!V.ptrs.has(e.pointerId) || !V.box) return;
  V.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const vr = viewerEl.getBoundingClientRect();
  if (V.ptrs.size >= 2 && V.pinch) {
    const arr = Array.from(V.ptrs.values());
    const a = arr[0], b = arr[1];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const ns = Math.max(1, Math.min(5, V.pinch.s0 * d / V.pinch.d0));
    const k = ns / V.pinch.s0;
    const mx = (a.x + b.x) / 2 - vr.left, my = (a.y + b.y) / 2 - vr.top;
    V.s = ns;
    V.x = mx - V.box.l - k * (V.pinch.mx0 - V.box.l - V.pinch.x0);
    V.y = my - V.box.t - k * (V.pinch.my0 - V.box.t - V.pinch.y0);
    V.moved = 99;
    vClamp(); vRender(false);
  } else if (V.drag) {
    const dx = e.clientX - V.drag.x0, dy = e.clientY - V.drag.y0;
    V.moved = Math.max(V.moved, Math.hypot(dx, dy));
    if (V.drag.s0 <= 1.02 && dy > 0) {
      V.y = dy * 0.8;
      viewerEl.style.opacity = String(Math.max(.3, 1 - dy / 520));
    } else {
      V.x = V.drag.tx + dx;
      V.y = V.drag.ty + dy;
      vClamp();
    }
    vRender(false);
  }
  if (e.cancelable) e.preventDefault();
}, { passive: false });

function vEnd(e) {
  if (!V.ptrs.has(e.pointerId)) return;
  V.ptrs.delete(e.pointerId);
  if (V.ptrs.size > 0) return;

  const wasTap = V.moved < 8 && !V.pinch;
  const draggedDown = V.drag && V.drag.s0 <= 1.02 && V.y > 110;
  V.pinch = null; V.drag = null;

  if (draggedDown) { closeViewer(); return; }
  vClamp(); vRender(true);

  if (!wasTap) return;
  const now = Date.now();
  const vr = viewerEl.getBoundingClientRect();
  const ax = e.clientX - vr.left, ay = e.clientY - vr.top;
  if (now - V.lastTap < 300) {
    clearTimeout(V.tapT); V.lastTap = 0;
    if (V.s > 1.2) vZoomTo(1, ax, ay, true);
    else vZoomTo(2.6, ax, ay, true);
    return;
  }
  V.lastTap = now;
  V.tapT = setTimeout(() => {
    if (V.s > 1.05) vZoomTo(1, vr.width / 2, vr.height / 2, true);
    else closeViewer();
  }, 300);
}
viewerEl.addEventListener('pointerup', vEnd);
viewerEl.addEventListener('pointercancel', vEnd);
viewerEl.addEventListener('wheel', e => {
  if (!viewerEl.classList.contains('on') || !V.box) return;
  e.preventDefault();
  const vr = viewerEl.getBoundingClientRect();
  vZoomTo(V.s * Math.exp(-e.deltaY * 0.0022), e.clientX - vr.left, e.clientY - vr.top, false);
}, { passive: false });
let _mcT = 0;
window.addEventListener('resize', () => {
  if (viewerEl.classList.contains('on')) { vBox(); vClamp(); vRender(false); }
  clearTimeout(_mcT);
  _mcT = setTimeout(() => {
    const box = document.querySelector('#list');
    if (!box) return;
    const c = listCols();
    if (c !== _lastCols || (c > 1 && Math.abs(box.clientWidth - _lastListW) > 24)) { renderHome(); return; }
    markClamps(box);
  }, 160);
});

/* ---------- 6.5 框选裁剪 ---------- */
let cropUI = null;
let cropCloseFn = null;
function openCrop(src, onDone) {
  if (cropUI) return;
  const wrap = document.createElement('div');
  wrap.className = 'crop';
  wrap.innerHTML =
    '<div class="crop-bar">' +
    '<button class="crop-btn" data-c="cancel">取消</button>' +
    '<div class="crop-title">框选要保留的部分</div>' +
    '<button class="crop-btn strong" data-c="done">完成</button>' +
    '</div>' +
    '<div class="crop-stage">' +
    '<img id="cropImg" alt="" draggable="false">' +
    '<div class="crop-sel" id="cropSel">' +
    '<span class="gl" style="left:33.33%;top:0;bottom:0;width:1px"></span>' +
    '<span class="gl" style="left:66.66%;top:0;bottom:0;width:1px"></span>' +
    '<span class="gl" style="left:0;right:0;top:33.33%;height:1px"></span>' +
    '<span class="gl" style="left:0;right:0;top:66.66%;height:1px"></span>' +
    '<i class="h nw" data-k="nw"></i><i class="h ne" data-k="ne"></i>' +
    '<i class="h sw" data-k="sw"></i><i class="h se" data-k="se"></i>' +
    '</div>' +
    '</div>' +
    '<p class="crop-tip">拖四角缩放 · 框内移动 · 框外拖动可重新框选</p>';
  document.body.appendChild(wrap);
  cropUI = wrap;

  const stage = wrap.querySelector('.crop-stage');
  const img = wrap.querySelector('#cropImg');
  const selEl = wrap.querySelector('#cropSel');
  const st = { box: null, sel: null };
  const MIN = 56;

  const draw = (x, y, w, h, anim) => {
    st.sel = { x: x, y: y, w: w, h: h };
    selEl.style.transition = anim ? '' : 'none';
    selEl.style.left = x + 'px';
    selEl.style.top = y + 'px';
    selEl.style.width = Math.max(1, w) + 'px';
    selEl.style.height = Math.max(1, h) + 'px';
  };
  // 手动按「完整显示」计算图片的像素位置/大小：Safari 里 flex/grid 的 max-height:100%
  // 遇到长图会按原始高度撑出舞台被裁掉，导致底部看不见也拖不到。
  let lastSW = 0, lastSH = 0, relayoutRaf = 0;
  const fitBox = () => {
    const sr = stage.getBoundingClientRect();
    const nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh || sr.width < 2 || sr.height < 2) return false;
    const sw = sr.width, sh = sr.height;
    // 舞台四周留 20px：选区拖到图片最边缘时，四角手柄也不会被舞台裁掉
    const pad = 20;
    const availW = Math.max(1, sw - pad * 2), availH = Math.max(1, sh - pad * 2);
    const scale = Math.min(availW / nw, availH / nh);
    const w = Math.max(1, Math.min(availW, nw * scale));
    const h = Math.max(1, Math.min(availH, nh * scale));
    const x = Math.max(0, (sw - w) / 2);
    const y = Math.max(0, (sh - h) / 2);
    img.style.left = x + 'px';
    img.style.top = y + 'px';
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    st.box = { x: x, y: y, w: w, h: h };
    return true;
  };
  const layout = resetSel => {
    const oldBox = st.box, oldSel = st.sel;
    if (!fitBox()) return;
    const b = st.box;
    if (!resetSel && oldBox && oldSel && oldBox.w > 0 && oldBox.h > 0) {
      // 旋转屏幕/尺寸变化时按比例保留已经框好的选区
      const fx = (oldSel.x - oldBox.x) / oldBox.w;
      const fy = (oldSel.y - oldBox.y) / oldBox.h;
      const fw = oldSel.w / oldBox.w;
      const fh = oldSel.h / oldBox.h;
      draw(b.x + fx * b.w, b.y + fy * b.h, fw * b.w, fh * b.h, false);
    } else {
      const w = b.w * 0.86, h = b.h * 0.86;
      draw(b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h, false);
    }
    requestAnimationFrame(() => { selEl.style.transition = ''; });
  };
  const markStage = () => {
    const sr = stage.getBoundingClientRect();
    lastSW = sr.width; lastSH = sr.height;
  };
  const onStageResize = () => {
    if (relayoutRaf) return;
    relayoutRaf = requestAnimationFrame(() => {
      relayoutRaf = 0;
      const sr = stage.getBoundingClientRect();
      if (!sr.width || !sr.height) return;
      if (!img.naturalWidth) return;
      if (Math.abs(sr.width - lastSW) < 0.5 && Math.abs(sr.height - lastSH) < 0.5) return;
      layout(false);
      lastSW = sr.width; lastSH = sr.height;
    });
  };
  window.addEventListener('resize', onStageResize);
  window.addEventListener('orientationchange', onStageResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onStageResize);
  const initLayout = () => {
    layout(true);
    markStage();
  };
  img.onload = initLayout;
  if (isSbImg(src)) {
    resolveSbImg(src).then(url => {
      if (cropUI !== wrap) return;
      if (!url) { toast('图片未加载，无法裁剪'); closeCrop(); return; }
      img.src = url;
      if (img.complete && img.naturalWidth) initLayout();
    });
  } else {
    img.src = safeImgSrc(src) || '';
    if (img.complete && img.naturalWidth) initLayout();
  }

  let g = null;
  const onDown = e => {
    if (!st.box) return;
    const k = e.target.dataset ? e.target.dataset.k : null;
    const inSel = !!e.target.closest('.crop-sel');
    if (!inSel && !k) {
      const sr = stage.getBoundingClientRect();
      // 起点也夹在图片范围内，避免从四周留白处起手把选区拉到图片外
      const px = Math.min(Math.max(e.clientX - sr.left, st.box.x), st.box.x + st.box.w);
      const py = Math.min(Math.max(e.clientY - sr.top, st.box.y), st.box.y + st.box.h);
      g = { mode: 'new', px: px, py: py, prev: { x: st.sel.x, y: st.sel.y, w: st.sel.w, h: st.sel.h } };
      draw(px, py, 0, 0, false);
    } else {
      g = { mode: k || 'move', sx: e.clientX, sy: e.clientY, sel0: { x: st.sel.x, y: st.sel.y, w: st.sel.w, h: st.sel.h } };
    }
    selEl.classList.add('drag');
    try { stage.setPointerCapture(e.pointerId); } catch (_) { }
    e.preventDefault();
  };
  const onMove = e => {
    if (!g || !st.box) return;
    const b = st.box;
    if (g.mode === 'new') {
      const sr = stage.getBoundingClientRect();
      const cx = Math.min(Math.max(e.clientX - sr.left, b.x), b.x + b.w);
      const cy = Math.min(Math.max(e.clientY - sr.top, b.y), b.y + b.h);
      draw(Math.min(cx, g.px), Math.min(cy, g.py), Math.abs(cx - g.px), Math.abs(cy - g.py), false);
    } else if (g.mode === 'move') {
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      const s0 = g.sel0;
      draw(
        Math.min(Math.max(s0.x + dx, b.x), b.x + b.w - s0.w),
        Math.min(Math.max(s0.y + dy, b.y), b.y + b.h - s0.h),
        s0.w, s0.h, false
      );
    } else {
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      const s0 = g.sel0;
      let l = s0.x, t = s0.y, r = s0.x + s0.w, bo = s0.y + s0.h;
      if (g.mode.indexOf('w') >= 0) l = Math.min(Math.max(s0.x + dx, b.x), r - MIN);
      if (g.mode.indexOf('e') >= 0) r = Math.max(Math.min(s0.x + s0.w + dx, b.x + b.w), l + MIN);
      if (g.mode.indexOf('n') >= 0) t = Math.min(Math.max(s0.y + dy, b.y), bo - MIN);
      if (g.mode.indexOf('s') >= 0) bo = Math.max(Math.min(s0.y + s0.h + dy, b.y + b.h), t + MIN);
      draw(l, t, r - l, bo - t, false);
    }
    if (e.cancelable) e.preventDefault();
  };
  const onUp = () => {
    if (!g) return;
    const wasNew = g.mode === 'new';
    const prev = g.prev;
    g = null;
    selEl.classList.remove('drag');
    if (wasNew && (st.sel.w < MIN || st.sel.h < MIN)) {
      const s = prev || { x: st.box.x, y: st.box.y, w: st.box.w, h: st.box.h };
      draw(s.x, s.y, s.w, s.h, true);
    } else {
      selEl.style.transition = '';
    }
  };
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove, { passive: false });
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);

  const closeCrop = () => {
    window.removeEventListener('resize', onStageResize);
    window.removeEventListener('orientationchange', onStageResize);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', onStageResize);
    if (relayoutRaf) { cancelAnimationFrame(relayoutRaf); relayoutRaf = 0; }
    if (cropCloseFn === closeCrop) cropCloseFn = null;
    wrap.classList.remove('on');
    setTimeout(() => {
      if (cropUI === wrap) cropUI = null;
      wrap.remove();
      if (window.__qnMaybeApplyUpdate) window.__qnMaybeApplyUpdate();
    }, 260);
  };
  cropCloseFn = closeCrop;
  const done = () => {
    if (!st.box || !st.sel) { closeCrop(); return; }
    const b = st.box, s = st.sel;
    const nw = img.naturalWidth || 1, nh = img.naturalHeight || 1;
    const sx = Math.max(0, Math.round((s.x - b.x) / b.w * nw));
    const sy = Math.max(0, Math.round((s.y - b.y) / b.h * nh));
    const sw = Math.max(1, Math.min(nw - sx, Math.round(s.w / b.w * nw)));
    const sh = Math.max(1, Math.min(nh - sy, Math.round(s.h / b.h * nh)));
    const cv = document.createElement('canvas');
    cv.width = sw; cv.height = sh;
    let out = src;
    try {
      cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      out = canvasToDataURL(cv, sh >= sw * 1.6);
    } catch (_) {
    } finally {
      cv.width = 0; cv.height = 0;
    }
    closeCrop();
    if (onDone) onDone(out);
  };
  wrap.querySelector('[data-c="cancel"]').addEventListener('click', closeCrop);
  wrap.querySelector('[data-c="done"]').addEventListener('click', done);
  requestAnimationFrame(() => wrap.classList.add('on'));
}

/* ---------- 7. 速记面板 ---------- */
let compose = null;

function isComposeDirty() {
  if (!compose) return false;
  const ta = $('#cText');
  const curText = ta ? ta.value : compose.initText;
  if (curText !== compose.initText) return true;
  if (compose.imgs.length !== compose.initImgs.length) return true;
  for (let i = 0; i < compose.imgs.length; i++) {
    if (compose.imgs[i] !== compose.initImgs[i]) return true;
  }
  return false;
}

function openCompose(editId) {
  const editing = editId ? db.notes.find(n => n.id === editId) : null;
  const startCat = editing ? editing.catId : (db.meta.catLast || (db.cats[0] && db.cats[0].id) || '');
  const initImgs = editing ? (editing.imgs || []).slice() : [];
  compose = {
    id: editing ? editing.id : null,
    catId: startCat,
    imgs: initImgs.slice(),
    initImgs,
    initText: editing ? (editing.text || '') : '',
    startedAt: editing ? editing.c : Date.now()
  };

  const chips = liveCats().map(c => `<button class="chip${c.id === compose.catId ? ' on' : ''}" data-ccat="${esc(c.id)}"><i class="d" style="background:${esc(safeColor(c.c))}"></i><span>${esc(c.name)}</span></button>`).join('');

  openSheet({
    cls: 'auto',
    html: `
      <div class="sh-head">
        <button class="sh-btn" id="cCancel">取消</button>
        <div class="sh-title">${editing ? '编辑' : '速记'}</div>
        <button class="sh-btn strong" id="cSave">保存</button>
      </div>
      <div class="sh-body" style="display:flex;flex-direction:column">
        <div class="c-time-row">
          <p class="c-time">${(editing ? '记录于 ' + fullStamp(editing.c) : '记录于 ' + fullStamp(compose.startedAt))}</p>
          <button class="c-pv" id="cPrevBtn">预览</button>
        </div>
        <textarea class="ta" id="cText" placeholder="记下这个知识点…（支持 Markdown，表格也能直接粘）" spellcheck="false">${editing ? esc(editing.text) : ''}</textarea>
        <div class="c-prev md" id="cPrev" style="display:none"></div>
        <div class="c-imgs" id="cImgs"></div>
        <p class="c-img-tip" id="cImgHint" style="display:none">点照片可框选裁剪 · 最多 12 张</p>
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
  const grow = () => {
    ta.style.height = 'auto';
    const cap = window.innerWidth >= 860 ? Math.min(330, Math.round(window.innerHeight * 0.5)) : window.innerHeight * 0.38;
    ta.style.height = Math.min(ta.scrollHeight, cap) + 'px';
  };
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

  // 编辑 / 预览切换：粘 AI 回复的表格时先看一眼渲染效果
  const pvBtn = $('#cPrevBtn');
  const pvBox = $('#cPrev');
  const fillPrev = () => {
    pvBox.innerHTML = ta.value.trim()
      ? mdToHtml(ta.value)
      : '<p class="c-prev-empty">还没有内容，先粘贴一段试试</p>';
  };
  pvBtn.addEventListener('click', () => {
    const on = pvBtn.classList.toggle('on');
    pvBtn.textContent = on ? '编辑' : '预览';
    if (on) {
      fillPrev();
      pvBox.style.display = '';
      ta.style.display = 'none';
    } else {
      pvBox.style.display = 'none';
      ta.style.display = '';
      grow();
      if (window.innerWidth >= 860) ta.focus();
    }
  });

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
  box.innerHTML = compose.imgs.map((src, i) => {
    if (isSbImg(src) && sbImgPath(src)) {
      const cached = _sbObjUrls.get(sbImgPath(src)) || BLANK;
      return `<div class="thumb" data-cimg="${i}"><img src="${esc(cached)}" data-sb-src="${esc(src)}" alt=""><button class="x" data-rimg="${i}" aria-label="删除">×</button></div>`;
    }
    return `<div class="thumb" data-cimg="${i}"><img src="${esc(safeImgSrc(src))}" alt=""><button class="x" data-rimg="${i}" aria-label="删除">×</button></div>`;
  }).join('');
  hydrateSbImages(box);
  const hint = $('#cImgHint');
  if (hint) hint.style.display = compose.imgs.length ? '' : 'none';
  $$('#cImgs .x').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    compose.imgs.splice(+b.dataset.rimg, 1);
    renderComposeImgs();
  }));
  $$('#cImgs .thumb').forEach(t => t.addEventListener('click', () => {
    const i = +t.dataset.cimg;
    const cur = compose && compose.imgs[i];
    if (!cur) return;
    const target = compose;
    openCrop(cur, url => {
      if (compose !== target) return;
      compose.imgs[i] = url;
      renderComposeImgs();
      toast('照片已裁剪');
    });
  }));
}

const MAX_IMGS = 12;
async function addImages(files) {
  const target = compose;
  if (!target) return;
  const room = MAX_IMGS - target.imgs.length;
  if (room <= 0) { toast('最多 ' + MAX_IMGS + ' 张，先删一张再加'); return; }
  const allImgs = Array.from(files).filter(f => /^image\//.test(f.type));
  const arr = allImgs.slice(0, room);
  for (const f of arr) {
    try {
      const data = await compressImage(f);
      if (compose !== target) return;
      target.imgs.push(data);
      renderComposeImgs();
    } catch (e) { }
  }
  if (allImgs.length > room) toast('已达上限 ' + MAX_IMGS + ' 张');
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
    if (n) {
      n.text = text;
      n.catId = savedCat;
      n.imgs = compose.imgs.slice();
      n.u = Math.max(now, rowTime(n, false) + 1);
    }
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
