const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const html = fs.readFileSync('index.html', 'utf8');
const ui = fs.readFileSync('ui.js', 'utf8');

const htmlIds = new Set();
let m;
const reId = /id="([^"]+)"/g;
while ((m = reId.exec(html))) htmlIds.add(m[1]);

const used = new Set();
const reUse = /\$\('([^']+)'\)/g;
while ((m = reUse.exec(ui))) used.add(m[1]);
const reSel = /getElementById\('([^']+)'\)/g;
while ((m = reSel.exec(ui))) used.add(m[1]);

const missing = [...used].filter(id => !htmlIds.has(id));
console.log('html id 数:', htmlIds.size, ' ui.js 引用 id 数:', used.size);
console.log(missing.length ? '缺失: ' + missing.join(', ') : '全部 id 都能对上');

// 卡片 class 是否都在 CSS 里有定义
['targetable','picked','selected','dimmed','attack-ready'].forEach(c => {
  const has = new RegExp('\\.card\\.' + c + '\\b').test(html);
  console.log('.card.' + c + ' 样式:', has ? '有' : '缺失');
});
['choicebar','copt','ctitle','copts'].forEach(c => {
  const has = new RegExp('\\.' + c + '\\b').test(html);
  console.log('.' + c + ' 样式:', has ? '有' : '缺失');
});
// 预见区 / 翻开选择 / 三选一 的样式
['forebar','fchip','revealpop','decisiondialog','dchead','dcface','dcrow','dcpick','dctext','dcacts'].forEach(c => {
  const has = new RegExp('\\.' + c + '\\b').test(html);
  console.log('.' + c + ' 样式:', has ? '有' : '缺失');
});

// 衍生牌链接 / 卡池点击选定 / 详情弹窗层级
[['衍生牌链接', /\.tok-link\b/], ['卡池选中行', /\.poolitem\.selected\b/],
 ['详情弹窗层级', /#infoOverlay\s*\{\s*z-index:\s*1[3-9]\d/],
 ['忆质费用渐变', /\.card \.cost\.memory \.costnum\s*\{[^}]*linear-gradient/],
 ['手牌选择弹窗宽度', /\.decisiondialog\.handchoice\s*\{/],
 ['手牌选择高亮', /\.dcpick\.picked\s*\{/],
 ['降费飘字', /\.fxfloat\.cost\s*\{/],
['奇物标签样式', /\.pvtag\.curio\s*\{/],
['负面奇物标签样式', /\.pvtag\.curse\s*\{/],
['裂伤标签样式', /\.badge\.wound\s*\{/],
['奥迹标签样式', /\.badge\.arcana\s*\{/],
['牌手灼烧样式', /\.res\.burn\s*\{/],
['牌手奥迹样式', /\.res\.arcana\s*\{/],
['弱点修改样式', /\.res\.weakness\s*\{/],
['震荡标签样式', /\.badge\.stagger\s*\{/],
['强烈震荡样式', /\.res\.strongstagger\s*\{/],
['无法被攻击标签样式', /\.badge\.unattackable\s*\{/],
['黄泉额外构筑栏', /\.extrapool\s*\{/],
['额外构筑栏标题', /\.extratitle\s*\{/],
['房间对战控制条', /\.pvpbar\s*\{/],
['房间号输入框', /\.pvpbar input\s*\{/],
['玩家 ID 角标', /\.idbadge\s*\{/],
['牌组预设列表', /\.presetlist\s*\{/],
['私人房间大厅', /\.lobbyseats\s*\{/],
['条件达成金边', /\.card\.condition-ready:not\(\.selected\)/],
['条件达成微光动画', /@keyframes conditionGlow/],
['研究进度角标高对比', /\.badge\.research\s*\{[^}]*rgba\(160, 132, 255, \.62\)/]].forEach(([name, re]) => {
  console.log(name + ' 样式:', re.test(html) ? '有' : '缺失');
});

// 牌组区 / 弃牌区 / 五类动画样式
['fieldrow', 'pilezone', 'pilecount', 'gravezone',
 'fxcardmove', 'fxdestroy', 'fxvanish', 'fxshuffle'].forEach(c => {
  const has = new RegExp('\\.' + c + '\\b').test(html);
  console.log('.' + c + ' 样式:', has ? '有' : '缺失');
});
['enemyDeckZone', 'allyDeckZone', 'enemyGraveZone', 'allyGraveZone',
 'enemyDeckNum', 'allyDeckNum', 'enemyGraveNum', 'allyGraveNum',
 'pvpCreateBtn', 'pvpCodeInput', 'pvpJoinBtn', 'pvpStatus', 'roomBadge',
 'playerIdBadge', 'playerNameInput',
 'presetBtn', 'presetOverlay', 'presetList', 'presetNameInput', 'presetSaveBtn',
 'deckSavePreset',
 'roomOverlay', 'lobbyRoomCode', 'lobbySeat0', 'lobbySeat1', 'lobbyFaction',
 'lobbyPreset', 'lobbyReadyBtn', 'lobbyStartBtn', 'lobbyLeaveBtn'].forEach(id => {
  console.log('#' + id + ':', htmlIds.has(id) ? '有' : '缺失');
});

// PvP：SDK + 房间同步脚本 + 动态座位
const pvpJs = fs.readFileSync('pvp.js', 'utf8');
const engineJs = fs.readFileSync('engine.js', 'utf8');
[['云服务 SDK', /workbuddy-cloud-sdk@dev\/lib\/index\.global\.js/],
 ['PvP 同步脚本', /<script src="pvp\.js"><\/script>/],
 ['PvP 创建房间入口', /startPvpCreate/],
 ['PvP 加入房间入口', /startPvpJoin/],
 ['动态座位映射', /let PLAYER = 0;\s*\n\s*let ENEMY = 1;/]].forEach(([name, re]) => {
  console.log(name + ':', re.test(html) || re.test(ui) ? '有' : '缺失');
});
[['引擎状态绑定导出', /bindState: bindState/],
 ['云端客户端初始化', /WorkBuddyCloud\.createWorkBuddyCloud\(/],
 ['房间表读取', /from\(TABLE\)\.select/],
 ['全状态上传', /JSON\.parse\(JSON\.stringify\(state\)\)/],
 ['双方都能抢开局', /room\.status === 'ready' \|\| room\.status === 'starting'/],
 ['开局锁带时间戳', /starting_at: Date\.now\(\)/],
 ['开局锁推进版本', /version: \(fresh\.version \|\| 0\) \+ 1/],
 ['开局锁超时接管', /START_CLAIM_TTL/],
 ['starting 状态文案', /r\.status === 'starting'/],
 ['房间号角标', /id="roomBadge"/],
 ['房间号角标样式', /\.roombadge\.on\s*\{/],
 ['点击复制房间号', /function copyRoomCode/],
 ['进入房间显示房间号', /setRoomBadge\(room\.code\)/],
 ['单机隐藏房间号', /setRoomBadge\(''\)/]].forEach(([name, re]) => {
  console.log(name + ':', re.test(html) || re.test(engineJs) || re.test(ui) || re.test(pvpJs) ? '有' : '缺失');
});

// 手机端布局：左侧可折叠日志、双方资源归属、两格进阶指示器
const logSidePos = html.indexOf('<aside class="logside" id="logSide"');
const stageColPos = html.indexOf('<div class="stage-col">');
console.log('战斗日志在左侧:', logSidePos >= 0 && logSidePos < stageColPos ? '是' : '否');
const enemyBarPos = html.indexOf('id="enemyBar"');
const allyBarPos = html.indexOf('id="allyBar"');
const enemyPipsPos = html.indexOf('id="enemyPips"');
const enemyEvolvePos = html.indexOf('id="enemyEvolve"');
const allyPipsPos = html.indexOf('id="allyPips"');
const allyEvolvePos = html.indexOf('id="allyEvolve"');
console.log('敌方能量/进阶在敌方条:',
  enemyPipsPos > enemyBarPos && enemyPipsPos < allyBarPos &&
  enemyEvolvePos > enemyBarPos && enemyEvolvePos < allyBarPos ? '是' : '否');
console.log('我方能量/进阶在我方条:',
  allyPipsPos > allyBarPos && allyEvolvePos > allyBarPos ? '是' : '否');
[['日志折叠样式', /\.logside\.collapsed\s*\{/],
 ['两格进阶样式', /\.evolvecell\.on\s*\{/],
 ['手机端媒体查询', /@media\s*\(max-width:\s*760px\)/],
 // 断点从 520 调到 560 后这里也要跟着放宽，两个值都算通过
 ['横屏媒体查询', /@media\s*\(orientation:\s*landscape\)\s*and\s*\(max-height:\s*5(20|60)px\)/],
 ['阵营资源条样式', /\.sidemeter\s*\{/]].forEach(([name, re]) => {
  console.log(name + ':', re.test(html) ? '有' : '缺失');
});

// 动画节奏：分阶段延迟 + 关键动画放慢 + AI 每步留出播放时间
[['动画分阶段延迟表', /const DELAY\s*=\s*\{[\s\S]*?attack:\s*0[\s\S]*?draw:/],
 ['动画延迟入队', /setTimeout\(fn, delay\)/],
 ['AI逐步间隔', /setTimeout\(aiStep,\s*1\d{3}\)/],
 ['抽牌动画放慢', /fxCardMove\s*\.95s/],
 ['冲撞动画放慢', /fxLunge\s*\.72s/],
 ['进阶动画放慢', /fxEvolve\s*1\.15s/]].forEach(([name, re]) => {
  console.log(name + ':', re.test(ui) || re.test(html) ? '有' : '缺失');
});

// 卡图清单：每个登记的角色都要有本地 png，且 art.js 里要有对应索引
const manifest = JSON.parse(fs.readFileSync('art-manifest.json', 'utf8'));
const artJs = fs.readFileSync('art.js', 'utf8');
const artProblems = [];
// 下载中断会让 PNG 缺少结尾的 IEND 块；这类文件浏览器仍能解码上半部分，
// 表现就是「卡图只显示半张脸」，但文件存在、尺寸也对，只查存在性抓不到。
function pngTruncated(file) {
  const b = fs.readFileSync(file);
  return b.indexOf('IEND', Math.max(0, b.length - 32)) < 0;
}
for (const key of Object.keys(manifest)) {
  if (key.startsWith('_')) continue;
  const png = path.join(__dirname, 'art', key + '.png');
  const svg = path.join(__dirname, 'art', key + '.svg');
  if (manifest[key] === 'local/png') {
    if (!fs.existsSync(png)) artProblems.push(key + ' 缺 png');
  } else if (!fs.existsSync(png) && !fs.existsSync(svg)) {
    artProblems.push(key + ' 缺 png/svg');
  }
  if (fs.existsSync(png) && pngTruncated(png)) artProblems.push(key + ' png 被截断');
  if (artJs.indexOf("'" + key + "'") < 0) artProblems.push(key + ' 未登记到 art.js');
}
// 新卡一律使用 PNG 位图，art.js 不允许再引用 SVG
if (/art\/[^'\s]+\.svg/.test(artJs)) artProblems.push('art.js 仍在引用 SVG 卡图');
// 卡包二里能用官方角色图的卡都要登记
['p2_acheron', 'p2_boothill', 'p2_akaruman', 'p2_sunday', 'p2_sunday_train',
  'p2_robin', 'p2_gallagher', 'p2_wangguiren', 'p2_guiwaifen', 'p2_qingque',
  'p2_huohuo', 'p2_aventurine', 'p2_ruan_mei_reward', 'p2_string_sound',
  'p2_mending_moment', 'p2_jade_price'].forEach(function (key) {
  if (artJs.indexOf("'" + key + "'") < 0) artProblems.push(key + ' 未映射卡图');
});
// 账账已从托帕&账账组合图中独立抠出，不能再与托帕同图
function md5(file) {
  return crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');
}
const topazPng = path.join(__dirname, 'art', 'topaz.png');
const numbyPng = path.join(__dirname, 'art', 'numby.png');
if (fs.existsSync(topazPng) && fs.existsSync(numbyPng) && md5(topazPng) === md5(numbyPng)) {
  artProblems.push('numby 与 topaz 头像完全相同');
}

console.log('卡图:', artProblems.length ? '问题: ' + artProblems.join(', ')
  : Object.keys(manifest).filter(k => !k.startsWith('_')).length + ' 张全部就位');
console.log('账账头像独立:', fs.existsSync(topazPng) && fs.existsSync(numbyPng) && md5(topazPng) !== md5(numbyPng) ? '是' : '否');

// 泰坦卡统一用官方角色头像（StarRailRes 的数字 id），不允许退回矢量图或占位图
try {
  const E = require('./engine.js');
  ['./cards.js', './cards-neutral.js', './cards-xianzhou.js', './cards-ipc.js',
    './cards-memoria.js', './cards-starhunter.js', './cards-train.js', './cards-dlc1.js'
  ].forEach(function (f) { require(f); });
  const noArt = Object.values(E.CARD_DEFS)
    .filter(function (d) { return d.traits && d.traits.indexOf('泰坦') >= 0; })
    .filter(function (d) { return !(manifest[d.id] && /^\d+$/.test(manifest[d.id])); })
    .map(function (d) { return d.name; });
  console.log('泰坦卡图:', noArt.length ? '非官方头像: ' + noArt.join(', ') : '全部官方头像');
} catch (e) {
  console.log('泰坦卡图: 检查失败 ' + e.message);
}
