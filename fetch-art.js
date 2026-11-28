/**
 * 一次性把角色头像抓到本地 art/ 目录。
 *
 * 这台机器的命令行 HTTPS 握手失败，但浏览器能正常访问 raw.githubusercontent.com，
 * 所以用 headless Edge 的 fetch + FileReader 取 base64，再由 node 落盘。
 * 以后要更新头像，重新跑 `node fetch-art.js` 即可。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'art-manifest.json'), 'utf8'));
const OUT_DIR = path.join(ROOT, 'art');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR);

const entries = Object.keys(MANIFEST)
  .filter(k => !k.startsWith('_'))
  .filter(defId => /^\d+$/.test(String(MANIFEST[defId])))  // 本地手工抠图像（如 crop/...）不走下载
  .filter(defId => !fs.existsSync(path.join(OUT_DIR, defId + '.png')))  // 已经抓过的跳过
  .map(defId => ({ defId: defId, gameId: MANIFEST[defId] }));

function fetchBatch(batch) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>WAIT</title></head><body>
<pre id="out"></pre><script>
var items = ${JSON.stringify(batch)};
var base = 'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/character/';
Promise.all(items.map(function (it) {
  return fetch(base + it.gameId + '.png')
    .then(function (r) { if (!r.ok) throw new Error(it.gameId + ' HTTP ' + r.status); return r.blob(); })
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
  const page = path.join(ROOT, '_artfetch.html');
  fs.writeFileSync(page, html);
  let dom;
  try {
    dom = execFileSync(EDGE, [
      '--headless=new', '--disable-gpu', '--ignore-certificate-errors', '--virtual-time-budget=25000',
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

let ok = 0;
for (let i = 0; i < entries.length; i += 8) {
  const batch = entries.slice(i, i + 8);
  console.log('抓取', batch.map(x => x.defId).join(', '));
  const rows = fetchBatch(batch);
  for (const row of rows) {
    const b64 = row.data.replace(/^data:[^;]+;base64,/, '');
    const file = path.join(OUT_DIR, row.defId + '.png');
    fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    ok++;
  }
}
console.log('完成，共写入 ' + ok + ' 张头像到 art/');
