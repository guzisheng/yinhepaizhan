/**
 * 从 Bilibili 游戏 Wiki 下载差分宇宙奇物的真实图标，落到 art/<defId>.png。
 *
 * 背景：本沙箱访问 GitHub（raw.githubusercontent.com）被重置，但国内 Wiki 域名可直连。
 * Wiki 的奇物一览页里，每个奇物的 <img class="curio-icon"> 旁边带 title="奇物名"，
 * 于是先抓页面、按中文名配对出图片直链，再用 curl --noproxy '*' 下载。
 *
 * 这些是**精确匹配**的真实奇物图（含 3.1 千面英雄新增的好运饼干/神启石镜/不眠鸱鸮），
 * 比程序生成的 SVG 或语义替代图更准确。下载后需把 art.js 里对应条目从 .svg 改成 .png。
 *
 * 用法：node fetch-curio-wiki.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'art');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT);

const WIKI_URL = 'https://wiki.biligame.com/sr/%E5%A5%87%E7%89%A9%E4%B8%80%E8%A7%88%EF%BC%88%E5%B7%AE%E5%88%86%EF%BC%89';
const CURL = 'curl';

// 本项目 defId -> Wiki 里的奇物中文名（全部精确同名）
const NAME_MAP = {
  curio_good_cookie: '好运饼干',
  curio_galactic_lottery: '银河大乐透',
  curio_prism_dice: '闪耀的偏方三八面骰',
  curio_reveal_mirror: '神启石镜',
  curio_dice_of_chaos: '万象无常骰',
  curio_parchment: '永不停嘴的羊皮卷',
  curio_bountiful_rock: '丰裕滚石',
  curio_prism: '时空棱镜',
  curio_crown: '换境桂冠',
  curio_water_book: '水上书',
  curio_doctor_robe: '博士之袍',
  curio_true_mech: '真实机兵',
  curio_fake_mech: '虚构机兵',
  curio_kidnap_bot: '绑架机器人',
  curio_owl: '不眠鸱鸮',
  curio_negative_macguffin: '麦高芬',
  curio_negative_strong_arena: '强者竞技',
  curio_negative_failure_rx: '绝对失败处方',
  curio_negative_dreamcatcher: '捕梦网',
  curio_negative_broken_clock: '破碎咕咕钟'
};

function download(url, dest) {
  execFileSync(CURL, ['-sS', '-L', '--noproxy', '*', '--max-time', '30', '-o', dest, url],
    { maxBuffer: 10e6, timeout: 45000 });
}

// 1. 抓 Wiki 页面（走国内直连）
console.log('抓取奇物一览页...');
const htmlFile = path.join(ROOT, '_wiki.html');
download(WIKI_URL, htmlFile);
const html = fs.readFileSync(htmlFile, 'utf8');
fs.unlinkSync(htmlFile);
console.log('页面大小:', html.length);

// 2. 解析 <img class="curio-icon" ...> 后的 title="奇物名"
const re = /<img[^>]+src="([^"]+)"[^>]*class="curio-icon"[^>]*>[\s\S]{0,500}?title="([^"]+)"/g;
const byName = {};
let m;
while ((m = re.exec(html))) {
  if (!byName[m[2]]) byName[m[2]] = m[1];
}

// 3. 逐个下载
let ok = 0, fail = 0;
for (const [defId, name] of Object.entries(NAME_MAP)) {
  const url = byName[name];
  if (!url) { console.log('  未找到图标:', name); fail++; continue; }
  const dest = path.join(OUT, defId + '.png');
  try {
    download(url, dest);
    const size = fs.statSync(dest).size;
    if (size < 500) throw new Error('文件过小 ' + size);
    console.log('  OK  ' + defId + ' (' + name + ') ' + size + 'B');
    ok++;
  } catch (e) {
    console.log('  FAIL ' + defId + ' (' + name + '): ' + e.message.slice(0, 60));
    fail++;
  }
}
console.log('\n完成: 成功 ' + ok + ' / 失败 ' + fail);
console.log('下一步: 把 art.js 里这 20 个条目从 .svg 改成 .png');
