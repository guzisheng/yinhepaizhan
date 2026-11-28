/**
 * 通过 GitHub Contents API 抓取 StarRailRes 角色头像。
 *
 * 本机的 raw.githubusercontent.com 直连会 TLS 握手失败，
 * 但 headless Edge 可以直接打开 api.github.com 的 JSON，
 * 所以这里从 JSON 的 content(base64) 字段解出 PNG。
 *
 * 用法：
 *   node fetch-art-api.js            # 抓取 manifest 里登记但本地还缺的数字 id
 *   node fetch-art-api.js 1218 1223  # 强制重抓指定游戏 id
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = path.join(ROOT, 'art');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'art-manifest.json'), 'utf8'));

const only = process.argv.slice(2).filter(x => /^\d+$/.test(x));
const entries = Object.keys(MANIFEST)
  .filter(k => !k.startsWith('_'))
  .filter(k => /^\d+$/.test(String(MANIFEST[k])))
  .filter(k => only.length ? only.indexOf(String(MANIFEST[k])) >= 0 : !fs.existsSync(path.join(OUT, k + '.png')))
  .map(k => ({ defId: k, gameId: String(MANIFEST[k]) }));

if (!entries.length) {
  console.log('没有需要抓取的头像');
  process.exit(0);
}

function fetchOne(id) {
  const url = 'https://api.github.com/repos/Mar-7th/StarRailRes/contents/icon/character/' + id + '.png';
  const dom = execFileSync(EDGE, [
    '--headless=new', '--disable-gpu', '--ignore-certificate-errors',
    '--virtual-time-budget=20000', '--dump-dom', url
  ], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, timeout: 90000 });
  const m = dom.match(/<pre>([\s\S]*?)<\/pre>/);
  if (!m) throw new Error(id + ': API 返回里没有 JSON pre');
  const json = JSON.parse(m[1]);
  const buf = Buffer.from(String(json.content || '').replace(/\s/g, ''), 'base64');
  if (buf.slice(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(id + ': 解出来的不是 PNG');
  }
  return buf;
}

for (const entry of entries) {
  const buf = fetchOne(entry.gameId);
  fs.writeFileSync(path.join(OUT, entry.defId + '.png'), buf);
  console.log(entry.defId + ' <- ' + entry.gameId + '.png (' + buf.length + ' bytes)');
}
console.log('完成，共抓取 ' + entries.length + ' 张官方头像');
