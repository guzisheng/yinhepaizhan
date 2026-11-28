/**
 * 把器物 / 奇物图标抓到本地 art/ 目录。
 *
 * 与 fetch-art.js 同源，只是改抓 icon/curio/<id>.png。
 * 映射写在 art-manifest.json 里，值是 "curio/<id>" 形式，和角色 id 区分开。
 * 用法：node fetch-curio-art.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'art-manifest.json'), 'utf8'));
const OUT_DIR = path.join(ROOT, 'art');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR);

// 只取值为 "curio/数字" 的条目
const entries = Object.keys(MANIFEST)
  .filter(k => !k.startsWith('_'))
  .filter(defId => typeof MANIFEST[defId] === 'string' && MANIFEST[defId].indexOf('curio/') === 0)
  .filter(defId => !fs.existsSync(path.join(OUT_DIR, defId + '.png')))
  .map(defId => ({ defId: defId, icon: MANIFEST[defId].slice(6) })); // 'curio/1034' -> '1034'

function fetchBatch(batch) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>WAIT</title></head><body>
<pre id="out"></pre><script>
var items = ${JSON.stringify(batch)};
var base = 'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/curio/';
Promise.all(items.map(function (it) {
  return fetch(base + it.icon + '.png')
    .then(function (r) { if (!r.ok) throw new Error(it.icon + ' HTTP ' + r.status); return r.blob(); })
    .then(function (b) { return new Promise(function (res, rej) {
      var f = new FileReader();
      f.onload = function () { res({ defId: it.defId, data: f.result }); };
      f.onerror = rej;
      f.readAsDataURL(b);
    }); });
})).then(function (rows) {
  document.title = 'DONE';
  document.getElementById('out').textContent = JSON.stringify(rows);
}).catch(function (e) { document.title = 'ERR ' + e.message; });
</script></body></html>`;
  const page = path.join(ROOT, '_curiofetch.html');
  fs.writeFileSync(page, html);
  let dom;
  try {
    dom = execFileSync(EDGE, [
      '--headless=new', '--disable-gpu', '--virtual-time-budget=25000',
      '--dump-dom', 'file:///' + page.replace(/\\/g, '/')
    ], { encoding: 'utf8', maxBuffer: 40 * 1024 * 1024, timeout: 90000 });
  } finally {
    if (fs.existsSync(page)) fs.unlinkSync(page);
  }
  const title = (dom.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  if (title !== 'DONE') throw new Error('浏览器抓取失败: ' + title);
  const m = dom.match(/<pre id="out">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('没有拿到抓取结果');
  return JSON.parse(m[1]);
}

if (!entries.length) {
  console.log('没有需要抓取的器物图（manifest 里没有 curio/ 条目，或都已在 art/ 中）');
  process.exit(0);
}
console.log('待抓取器物图:', entries.map(x => x.defId + '->' + x.icon).join(', '));
let ok = 0;
for (let i = 0; i < entries.length; i += 8) {
  const batch = entries.slice(i, i + 8);
  const rows = fetchBatch(batch);
  for (const row of rows) {
    const b64 = row.data.replace(/^data:[^;]+;base64,/, '');
    fs.writeFileSync(path.join(OUT_DIR, row.defId + '.png'), Buffer.from(b64, 'base64'));
    ok++;
  }
}
console.log('完成，共写入 ' + ok + ' 张器物图到 art/');
