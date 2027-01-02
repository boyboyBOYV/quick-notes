import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadAppHelpers() {
  const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const start = src.indexOf('function safeColor(');
  const end = src.indexOf('const _mdCache = new Map();');
  assert.ok(start > 0 && end > start, 'Could not locate helper block in app.js');
  const cmpStart = src.indexOf('function noteCmp(');
  const cmpEnd = src.indexOf('/* ---------- 3. 渲染：首页 ---------- */');
  assert.ok(cmpStart > 0 && cmpEnd > cmpStart, 'Could not locate noteCmp in app.js');
  const snippet = src.slice(start, end) + '\n' + src.slice(cmpStart, cmpEnd) + '\nmodule.exports = { safeColor, rowTime, noteCmp, isDataImg, isSbImg, sbImgPath, cssEscUrl, shortHash, safeImgSrc, sanitizeCat, sanitizeNote, extractTags };';
  const mod = { exports: {} };
  vm.runInNewContext(snippet, { module: mod, exports: mod.exports });
  return mod.exports;
}

const h = loadAppHelpers();
const plain = v => JSON.parse(JSON.stringify(v));

// 1. rowTime: cats MUST NEVER read .c (hex color)
assert.equal(h.rowTime({ id: 'c1', c: '#34C759' }, true), 0);
assert.equal(h.rowTime({ id: 'c1', c: '#34C759', u: 12345 }, true), 12345);
assert.equal(h.rowTime({ id: 'c1', c: '#0A84FF', u: '67890' }, true), 67890);
assert.equal(h.rowTime({ id: 'c1', c: '#0A84FF', u: 'not-a-number' }, true), 0);
assert.equal(h.rowTime(null, true), 0);

// notes fall back from u to c
assert.equal(h.rowTime({ id: 'n1', c: 1000 }, false), 1000);
assert.equal(h.rowTime({ id: 'n1', c: 1000, u: 2000 }, false), 2000);
assert.equal(h.rowTime({ id: 'n1', c: 1000, u: 0 }, false), 1000);
assert.equal(h.rowTime({ id: 'n1', c: '3000', u: '4000' }, false), 4000);

// 1b. noteCmp: pinned first (latest pin on top), then latest update time (u || c), tie-break by c desc
const sorted = [
  { id: 'new_raw', c: 3000, u: 0 },
  { id: 'old_upd', c: 1000, u: 5000 },
  { id: 'tie_old', c: 2000, u: 5000 },
  { id: 'raw_low', c: 500, u: 0 },
  { id: 'pin_1', c: 100, u: 100, pin: 10 },
  { id: 'pin_2', c: 50, u: 50, pin: 20 }
].sort(h.noteCmp);
assert.deepEqual(sorted.map(n => n.id), ['pin_2', 'pin_1', 'tie_old', 'old_upd', 'new_raw', 'raw_low']);

// 2. extractTags: ignores fenced code blocks, tilde fences, unclosed fences, inline code, headings, URL fragments
assert.deepEqual(plain(h.extractTags('今天复习 #行测 和 #申论 #行测')), ['行测', '申论']);
assert.deepEqual(plain(h.extractTags('# 一级标题\n正文 #tag_1')), ['tag_1']);
assert.deepEqual(plain(h.extractTags('访问 https://example.com/a#section 复习 #数量')), ['数量']);
assert.deepEqual(
  plain(h.extractTags('前文 #ok1\n```c\n#include <stdio.h>\n#define FOO 1\n```\n中段 `#inline_no` #ok2\n~~~\n#tilde_no\n~~~\n后文 #ok3')),
  ['ok1', 'ok2', 'ok3']
);
assert.deepEqual(
  plain(h.extractTags('开头 #keep\n```js\nconst s = "#unclosed_no";\n')),
  ['keep']
);
assert.deepEqual(plain(h.extractTags('`` `#still_no` `` #real')), ['real']);

// 3. safeImgSrc: blocks javascript:, vbscript:, data:image/svg+xml, raw sb:
assert.equal(h.safeImgSrc('javascript:alert(1)'), '');
assert.equal(h.safeImgSrc('JAVASCRIPT:alert(1)'), '');
assert.equal(h.safeImgSrc('vbscript:msgbox(1)'), '');
assert.equal(h.safeImgSrc('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), '');
assert.equal(h.safeImgSrc('data:text/html;base64,PHNjcmlwdD4='), '');
assert.equal(h.safeImgSrc('sb:myspace/note_0_abcdef12.jpg'), '');

assert.equal(h.safeImgSrc('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
assert.equal(h.safeImgSrc('data:image/jpeg;base64,/9j/4AAQ='), 'data:image/jpeg;base64,/9j/4AAQ=');
assert.equal(h.safeImgSrc('data:image/webp;base64,UklGRg=='), 'data:image/webp;base64,UklGRg==');
assert.equal(h.safeImgSrc('data:image/gif;base64,R0lGODlh'), 'data:image/gif;base64,R0lGODlh');
assert.equal(h.safeImgSrc('https://example.com/pic.png'), 'https://example.com/pic.png');
assert.equal(h.safeImgSrc('blob:https://example.com/550e8400-e29b'), 'blob:https://example.com/550e8400-e29b');

// 4. safeColor: whitelist hex colors only
assert.equal(h.safeColor('#fff'), '#fff');
assert.equal(h.safeColor('#0A84FF'), '#0A84FF');
assert.equal(h.safeColor('#112233cc'), '#112233cc');
assert.equal(h.safeColor('red'), '#8E8E93');
assert.equal(h.safeColor('#fff;background:url(x)'), '#8E8E93');
assert.equal(h.safeColor('javascript:alert(1)'), '#8E8E93');
assert.equal(h.safeColor(''), '#8E8E93');

// 5. sbImgPath / isSbImg validation
assert.equal(h.isSbImg('sb:testspace/abc_0_deadbeef.jpg'), true);
assert.equal(h.sbImgPath('sb:testspace/abc_0_deadbeef.jpg'), 'testspace/abc_0_deadbeef.jpg');
assert.equal(h.sbImgPath('sb:../etc/passwd'), '');
assert.equal(h.sbImgPath('sb:/leading/slash.png'), '');
assert.equal(h.sbImgPath('sb:bad space/file.png'), '');
assert.equal(h.sbImgPath('data:image/png;base64,abc'), '');

// 6. sanitizeCat & sanitizeNote
assert.equal(h.sanitizeCat({ id: 'bad"id', name: 'x', c: '#fff' }), null);
assert.deepEqual(
  plain(h.sanitizeCat({ id: 'c_1', name: '常识', c: 'red;x', u: '50' })),
  { id: 'c_1', name: '常识', c: '#8E8E93', u: 50, del: false }
);
const sn = h.sanitizeNote({
  id: 'n_1',
  catId: 'c_1',
  imgs: ['javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'sb:../bad', 'sb:demo1234/n1_0_01020304.webp', 'data:image/png;base64,iVBORw=='],
  c: 100,
  u: 200
});
assert.deepEqual(plain(sn.imgs), ['sb:demo1234/n1_0_01020304.webp', 'data:image/png;base64,iVBORw==']);
assert.equal(h.sanitizeNote({ id: '<script>', imgs: [] }), null);

// 7. JS syntax checks via node --check
for (const file of ['app.js', 'app2.js', 'app-sw.js']) {
  execFileSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'inherit' });
}

// 8. Static consistency checks
const sw = fs.readFileSync(path.join(root, 'app-sw.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

const swVer = sw.match(/const VER = '([^']+)'/);
assert.ok(swVer, 'SW VER not found');
const buildVer = html.match(/<meta name="qn-build" content="([^"]+)">/);
assert.ok(buildVer, 'HTML qn-build not found');
assert.ok(sw.includes(`app.js?v=${buildVer[1]}`), 'app-sw.js app.js version mismatch');
assert.ok(sw.includes(`app2.js?v=${buildVer[1]}`), 'app-sw.js app2.js version mismatch');
assert.ok(sw.includes(`styles.css?v=${buildVer[1]}`), 'app-sw.js styles.css version mismatch');
assert.ok(html.includes(`app.js?v=${buildVer[1]}`), 'index.html app.js version mismatch');
assert.ok(html.includes(`app2.js?v=${buildVer[1]}`), 'index.html app2.js version mismatch');
assert.ok(html.includes(`styles.css?v=${buildVer[1]}`), 'index.html styles.css version mismatch');
assert.equal(manifest.orientation, undefined, 'manifest.json must not lock orientation');
assert.equal(css.includes('var(--accent'), false, 'styles.css must not use undefined var(--accent)');
assert.equal(sw.includes('if (r && r.ok)'), true, 'app-sw.js must check r.ok before caching');

const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const app2Js = fs.readFileSync(path.join(root, 'app2.js'), 'utf8');
assert.equal(appJs.includes('groupOf(n.c)'), false, 'app.js must not group by creation time n.c');
assert.equal(appJs.includes('shortDate(n.c)'), false, 'app.js must not display creation time n.c on home cards');
assert.equal(appJs.includes('(b.c || 0) - (a.c || 0)'), false, 'app.js noteCmp must not sort solely by n.c');
assert.equal(appJs.includes('groupOf(rowTime(n, false))'), true, 'app.js must group by rowTime(n, false)');
assert.equal(appJs.includes('shortDate(rowTime(n, false))'), true, 'app.js must display rowTime(n, false)');
assert.equal(html.includes('id="ptr"'), true, 'index.html must include pull-to-refresh indicator #ptr');
assert.equal(css.includes('.ptr'), true, 'styles.css must include .ptr styles');
assert.equal(app2Js.includes('bindPullRefresh'), true, 'app2.js must include bindPullRefresh');

console.log('ALL TESTS PASSED');
