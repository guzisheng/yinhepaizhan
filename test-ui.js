/**
 * UI 选择流程测试（无浏览器）
 *
 * 用一个最小 DOM 模拟器加载真实的 ui.js，模拟点击走完：
 *   点手牌 → 弹出选项条 → 点选项 → 卡牌结算
 *   点手牌 → 进入选目标 → 点敌方角色 → 卡牌结算
 *   点手牌 → 进入选目标 → 点对手条打脸
 *   多选（裁决）→ 点两个目标 → 确定
 *   取消（Esc）
 */
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// 最小 DOM
// ---------------------------------------------------------------------------
class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = [];
    this.parentNode = null;
    this._listeners = {};
    this._classes = new Set();
    this.style = {
      _props: {},
      setProperty(k, v) { this._props[k] = v; },
      getPropertyValue(k) { return this._props[k] || ''; }
    };
    this._innerHTML = '';
    this.textContent = '';
    this.disabled = false;
    this.onclick = null;
    this.title = '';
    this.value = '';
    this.clientWidth = 900;
    this.clientHeight = 200;
    const self = this;
    this.classList = {
      add() { for (const c of arguments) self._classes.add(c); },
      remove() { for (const c of arguments) self._classes.delete(c); },
      toggle(c, on) {
        if (on === undefined) {
          if (self._classes.has(c)) self._classes.delete(c); else self._classes.add(c);
        } else if (on) self._classes.add(c); else self._classes.delete(c);
      },
      contains(c) { return self._classes.has(c); }
    };
  }
  get className() { return [...this._classes].join(' '); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v) {
    this._innerHTML = String(v);
    if (this._innerHTML === '') this.children = [];
  }
  appendChild(c) { this.children.push(c); c.parentNode = this; return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  removeEventListener() {}
  dispatch(type, extra) {
    const ev = Object.assign({ stopPropagation() {}, preventDefault() {} }, extra || {});
    for (const fn of (this._listeners[type] || []).slice()) fn(ev);
    if (type === 'click' && typeof this.onclick === 'function') this.onclick(ev);
  }
  // 深度遍历，用于在渲染后的树里找节点
  walk(fn) {
    fn(this);
    for (const c of this.children) c.walk ? c.walk(fn) : fn(c);
  }
  get text() { return this.textContent || this._innerHTML || ''; }
}

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const idList = [];
let mm;
const reId = /id="([^"]+)"/g;
while ((mm = reId.exec(html))) idList.push(mm[1]);

const els = {};
idList.forEach(id => { els[id] = new El('div'); });
els.pickA.value = 'scholar';
els.pickB.value = 'train';

const docListeners = {};
const documentStub = {
  getElementById(id) { return els[id] || null; },
  createElement(tag) { return new El(tag); },
  querySelector(sel) {
    if (!els['__sel' + sel]) els['__sel' + sel] = new El('div');
    return els['__sel' + sel];
  },
  addEventListener(t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); }
};

function OptionStub(text, value, defaultSelected, selected) {
  const e = new El('option');
  e.textContent = text;
  e.value = value;
  e.selected = !!selected;
  return e;
}

// ---------------------------------------------------------------------------
// 加载引擎与 UI
// ---------------------------------------------------------------------------
const E = require('./engine.js');
require('./cards.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');
require('./cards-neutral.js');
require('./cards-dlc2.js');
const AI = require('./ai.js');

const win = {
  CardEngine: E,
  CardAI: AI,
  GALAXY_SCHOLAR_DECK: globalThis.GALAXY_SCHOLAR_DECK,
  STAR_TRAIN_DECK: globalThis.STAR_TRAIN_DECK,
  XIANZHOU_DECK: globalThis.XIANZHOU_DECK,
  MEMORIA_DECK: globalThis.MEMORIA_DECK,
  IPC_DECK: globalThis.IPC_DECK,
  STARHUNTER_DECK: globalThis.STARHUNTER_DECK,
  NEUTRAL_CARDS: globalThis.NEUTRAL_CARDS,
  addEventListener() {}
};

// 内存版 localStorage
const lsStore = {};
win.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(lsStore, k) ? lsStore[k] : null; },
  setItem(k, v) { lsStore[k] = String(v); },
  removeItem(k) { delete lsStore[k]; }
};

global.window = win;
global.document = documentStub;
global.Option = OptionStub;

require('./ui.js');

const UI = win.__gameUI;
let passed = 0;
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  passed++;
  console.log('  ok - ' + msg);
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
// 固定为玩家先手并立刻走完调度，避免随机先后手让后续用例落在 AI 回合
function startGameAsPlayerFirst() {
  const orig = Math.random;
  Math.random = function () { return 0.1; };
  try { els.startBtn.dispatch('click'); }
  finally { Math.random = orig; }
  const st = UI.state();
  els.mulliganDoneBtn.dispatch('click');
  return st;
}

// 在手牌区里按卡名找元素
function handElByName(name) {
  let found = null;
  els.hand.children.forEach(node => {
    node.walk(el => {
      if (!found && el._innerHTML && el._innerHTML.indexOf('>' + name + '<') >= 0) found = el;
    });
  });
  return found;
}
function laneEls(laneId) {
  const out = [];
  els[laneId].children.forEach(slot => {
    slot.children.forEach(el => out.push(el));
  });
  return out;
}
function choiceButtons() {
  const out = [];
  els.choiceBar.walk(el => {
    if (el._classes.has('copt') || (el.tagName === 'BUTTON' && el.textContent === '确定')) out.push(el);
  });
  return out;
}
function hintButtons() {
  const out = [];
  els.hintBar.walk(el => {
    if (el.tagName === 'BUTTON') out.push(el);
  });
  return out;
}
function hintText() {
  let t = '';
  els.hintBar.walk(el => {
    t += (el.textContent || '') + ' ' + (el._innerHTML || '') + ' ';
  });
  return t;
}

// ---------------------------------------------------------------------------
async function main() {
  console.log('测试 0b：首页术语目录与规则介绍');
  {
    els.rulesBtn.dispatch('click');
    assert(!els.rulesOverlay._classes.has('hidden'), '点「术语 / 规则」打开目录');
    assert(els.ruleTabs.children.length === 5, '五个分类标签');
    assert(/胜利条件/.test(els.ruleBody.innerHTML), '默认显示对局基础');
    assert(/场上最多 5/.test(els.ruleBody.innerHTML), '基础规则写明场上 5 格');

    const kwTab = els.ruleTabs.children.filter(function (b) { return b.textContent === '关键词'; })[0];
    assert(!!kwTab, '有关键词标签');
    kwTab.dispatch('click');
    assert(/突袭/.test(els.ruleBody.innerHTML), '关键词页有突袭');
    assert(/守护/.test(els.ruleBody.innerHTML), '关键词页有守护');
    const kwTabNow = els.ruleTabs.children.filter(function (b) { return b.textContent === '关键词'; })[0];
    assert(kwTabNow._classes.has('active'), '选中的标签高亮');

    const statusTab = els.ruleTabs.children.filter(function (b) { return b.textContent === '状态效果'; })[0];
    assert(!!statusTab, '有状态效果标签');
    statusTab.dispatch('click');
    assert(/灼烧/.test(els.ruleBody.innerHTML), '状态页写明灼烧');
    assert(/减少 1 层/.test(els.ruleBody.innerHTML), '状态页写明减层规则');
    assert(/奥迹/.test(els.ruleBody.innerHTML), '状态页写明奥迹');
    assert(/弱点修改/.test(els.ruleBody.innerHTML), '状态页写明弱点修改');
    assert(/受到的伤害 \+1/.test(els.ruleBody.innerHTML), '状态页写明弱点 +1');

    const timingTab = els.ruleTabs.children.filter(function (b) { return b.textContent === '进阶与时机'; })[0];
    timingTab.dispatch('click');
    assert(/进阶解锁/.test(els.ruleBody.innerHTML), '时机页写清进阶解锁');
    assert(/美学底本/.test(els.ruleBody.innerHTML), '时机页收录美学底本');

    const facTab = els.ruleTabs.children.filter(function (b) { return b.textContent === '阵营资源'; })[0];
    facTab.dispatch('click');
    assert(/星际和平公司/.test(els.ruleBody.innerHTML), '阵营页列出公司');
    assert(/流光忆庭/.test(els.ruleBody.innerHTML), '阵营页列出忆庭');

    els.rulesClose.dispatch('click');
    assert(els.rulesOverlay._classes.has('hidden'), '点「关闭」收起目录');
    els.rulesBtn.dispatch('click');
    (docListeners.keydown || []).forEach(function (fn) { fn({ key: 'Escape' }); });
    assert(els.rulesOverlay._classes.has('hidden'), 'Esc 也能收起目录');
  }

  console.log('测试 0：牌组编辑器');
  {
    // 打开编辑器
    els.editDeckBtn.dispatch('click');
    assert(!els.deckOverlay._classes.has('hidden'), '编辑器打开');
    assert(els.poolGrid.children.length > 0, '卡池渲染出卡片');

    const counter = () => els.deckCount.textContent;
    assert(counter() === '40 / 40', '默认牌组显示 40 / 40');
    assert(els.deckCount._classes.has('ok'), '合法时计数为通过样式');

    // 找出「天才的分身·黑塔」（默认 2 张）并减到 0
    // 注意：每次点击都会整体重渲染，所以每次都要重新查节点（真实浏览器同理）
    function findItem(name) {
      return els.poolGrid.children.filter(function (it) {
        let hit = false;
        it.walk(function (el) { if (el.textContent === name) hit = true; });
        return hit;
      })[0];
    }
    function stepper(name, kind) {
      const item = findItem(name);
      const box = item.children.filter(function (c) { return c._classes.has('pstepper'); })[0];
      return box.children.filter(function (c) { return c._classes.has(kind); })[0];
    }
    function num(name) {
      const item = findItem(name);
      const box = item.children.filter(function (c) { return c._classes.has('pstepper'); })[0];
      return box.children.filter(function (c) { return c._classes.has('pnum'); })[0].textContent;
    }
    const MIRROR = '天才的分身·黑塔';

    assert(!!findItem(MIRROR), '卡池里能找到「天才的分身·黑塔」');
    assert(num(MIRROR) === '2', '默认带 2 张');

    stepper(MIRROR, 'minus').dispatch('click');
    assert(num(MIRROR) === '1', '点一次「−」变 1');
    stepper(MIRROR, 'minus').dispatch('click');
    assert(num(MIRROR) === '0', '再点一次减到 0');
    assert(stepper(MIRROR, 'minus').disabled === true, '0 张时「−」禁用');
    assert(counter() === '38 / 40', '总数变成 38 / 40');
    assert(els.deckCount._classes.has('ok') === false, '不等于 40 时不算通过');

    // 加回 2 张后「+」应被禁用（同名上限）
    stepper(MIRROR, 'plus').dispatch('click');
    stepper(MIRROR, 'plus').dispatch('click');
    assert(num(MIRROR) === '2', '加满 2 张');
    assert(stepper(MIRROR, 'plus').disabled === true, '同名满上限后「+」禁用');
    assert(counter() === '40 / 40', '总数回到 40');

    // 减一张后点「完成」应被拒绝（不是 40 张）
    stepper(MIRROR, 'minus').dispatch('click');
    assert(counter() === '39 / 40', '总数变成 39 / 40');
    assert(els.deckCount._classes.has('under'), '不足 40 张时计数标琥珀色');
    assert(els.deckCount.title === '还差 1 张', '计数 title 写明还差几张');
    els.deckDone.dispatch('click');
    assert(!els.deckOverlay._classes.has('hidden'), '不合法时无法保存，编辑器仍开着');
    // 失败原因必须写在按钮旁边，不能只靠屏幕下方的 toast
    assert(els.deckErr._classes.has('show'), '就地错误提示展开');
    assert(/还差 1 张/.test(els.deckErr.textContent), '错误提示写明还差 1 张');

    // 加回去再保存
    stepper(MIRROR, 'plus').dispatch('click');
    assert(/40 \/ 40/.test(counter()), '补齐后回到 40 / 40');
    assert(!els.deckErr._classes.has('show'), '补齐后错误提示自动收起');
    assert(els.deckCount._classes.has('ok'), '补齐后计数为通过样式');
    els.deckDone.dispatch('click');
    assert(els.deckOverlay._classes.has('hidden'), '合法后保存并关闭');
    assert(!!win.localStorage.getItem('cosmic_deck_v1_scholar'), '牌组写入 localStorage');
    assert(/已保存/.test(els.toast.textContent), '保存成功给出确认提示');
    assert(!els.deckErr._classes.has('show'), '保存成功后不留错误提示');

    // 0a：浏览器禁用 localStorage 时，牌组仍要在本次会话里生效，并且说清楚刷新会失效。
    // 过去这里静默失败，玩家只看到「组好的牌组又变回默认」。
    {
      const realSet = win.localStorage.setItem;
      win.localStorage.setItem = function () { throw new Error('storage disabled'); };
      els.editDeckBtn.dispatch('click');          // 上一次保存已经把编辑器关掉了
      stepper(MIRROR, 'minus').dispatch('click');
      stepper('小小的智慧', 'plus').dispatch('click');
      assert(counter() === '40 / 40', '换上另一张牌后仍是 40 张');
      els.deckDone.dispatch('click');
      assert(els.deckOverlay._classes.has('hidden'), '存储失败不阻塞关闭');
      assert(/仅本次有效/.test(els.toast.textContent), '明确提示刷新后失效');
      els.editDeckBtn.dispatch('click');
      assert(num(MIRROR) === '1', '本会话内仍沿用刚保存的牌组（不退回默认）');
      // 恢复：写回默认牌组，避免影响后续用例
      win.localStorage.setItem = realSet;
      els.deckReset.dispatch('click');
      assert(num(MIRROR) === '2', '恢复默认后牌数回到 2');
      els.deckDone.dispatch('click');
    }

    // 开始面板摘要
    assert(/40 张/.test(els.deckSummary.textContent), '摘要显示 40 张');
    assert(/费/.test(els.deckCurve.textContent), '显示费用曲线');
  }

  console.log('测试 0b：卡池覆盖本派系全部卡与中立牌');
  {
    function poolNames() {
      const out = [];
      els.poolGrid.children.forEach(function (it) {
        const nm = it.children.filter(function (c) { return c._classes.has('pinfo'); })[0];
        if (nm) out.push(nm.children[0].textContent);
      });
      return out;
    }
    // 换到仙舟联盟：卡池 = 24 种职业牌（17 旧 + 7 卡包二）+ 38 种中立牌
    els.pickA.value = 'xianzhou';
    els.editDeckBtn.dispatch('click');
    let names = poolNames();
    const clsCount = Object.values(E.CARD_DEFS)
      .filter(function (d) { return d.faction === 'xianzhou' && !E.isToken(d); }).length;
    assert(clsCount === 24, '仙舟职业牌正好 24 种');
    assert(names.length === 24 + 38, '卡池 = 24 职业 + 38 中立（' + names.length + ' 种）');
    assert(names.indexOf('云吟术') >= 0, '卡池包含职业牌「云吟术」');
    assert(names.indexOf('征服的凯撒·刻律德菈') >= 0, '卡池包含泰坦「征服的凯撒·刻律德菈」');
    assert(names.indexOf('王棋') < 0, '衍生牌「王棋」不进卡池');
    assert(names.indexOf('虚数弹丸') >= 0, '卡池包含中立卡「虚数弹丸」');
    // 衍生牌没有编号，不能编入牌组
    assert(names.indexOf('神君') < 0, '衍生牌「神君」不进卡池');
    assert(names.indexOf('飞剑') < 0, '衍生牌「飞剑」不进卡池');
    assert(names.indexOf('轩辕剑斩') < 0, '衍生牌「轩辕剑斩」不进卡池');
    assert(names.indexOf('转魄') < 0, '衍生牌「转魄」不进卡池');

    // 去重：同名同类型只出现一次
    const dup = names.filter(function (n) { return n === '星际和平公司职员'; });
    assert(dup.length === 1, '同名填充卡在卡池里只出现一次');

    // 星穹列车：开拓路标/开拓同行都是衍生牌，不该出现在卡池里
    els.deckDone.dispatch('click');
    els.pickA.value = 'train';
    els.editDeckBtn.dispatch('click');
    names = poolNames();
    assert(names.indexOf('开拓同行·裁决') < 0, '衍生牌「开拓同行·裁决」不进卡池');
    assert(names.indexOf('开拓路标·毁灭') < 0, '衍生牌「开拓路标·毁灭」不进卡池');
    assert(names.indexOf('遥远地平线的长音') >= 0, '列车卡池包含职业牌「遥远地平线的长音」');
    els.deckDone.dispatch('click');

    // 每个职业：12 旧职业牌 + 翁法罗斯英雄纪 5 张 + 匹诺康尼 7 张 = 24 种
    ['scholar', 'star_train', 'memoria', 'ipc', 'starhunter'].forEach(function (f) {
      const cls = Object.values(E.CARD_DEFS).filter(function (d) {
        return d.faction === f && !E.isToken(d);
      });
      assert(cls.length === 24, f + ' 职业牌正好 24 种（' + cls.length + '）');
    });
    assert(Object.values(E.CARD_DEFS).filter(function (d) {
      return d.faction === 'xianzhou' && !E.isToken(d);
    }).length === 24, 'xianzhou 职业牌 24 种（含英雄纪 5 张泰坦）');
    const toks = Object.values(E.CARD_DEFS).filter(E.isToken);
    assert(toks.length > 0 && toks.every(function (d) { return !d.no; }), '衍生牌（' + toks.length + ' 种）都没有序号');

    // 六个阵营逐个校验：卡池里各项数量之和必须等于牌组张数。
    // 若牌组里用的卡没进卡池（或卡池认成了同名不同 id 的另一张），这里就会对不上。
    ['scholar', 'train', 'xianzhou', 'memoria', 'ipc', 'starhunter'].forEach(function (key) {
      els.pickA.value = key;
      els.editDeckBtn.dispatch('click');
      let sum = 0;
      els.poolGrid.children.forEach(function (it) {
        const box = it.children.filter(function (c) { return c._classes.has('pstepper'); })[0];
        const n = box.children.filter(function (c) { return c._classes.has('pnum'); })[0];
        sum += Number(n.textContent) || 0;
      });
      assert(sum === 40 && els.deckCount.textContent === '40 / 40',
        key + ' 卡池数量合计 = 牌组张数（' + sum + '）');
      els.deckDone.dispatch('click');
    });

    // 恢复成默认对局（银河学者 vs 星穹列车）
    els.pickA.value = 'scholar';
  }

  console.log('测试 0c：编辑器里的卡面预览');
  {
    els.pickA.value = 'xianzhou';
    els.editDeckBtn.dispatch('click');

    // 一打开就该有预览（默认是第一张），不是空白
    assert(!!UI.deckPreview(), '打开编辑器后默认就有一张预览：' + UI.deckPreview());
    const face = () => els.deckPreview.children.filter(c => c._classes.has('card'))[0];
    assert(!!face(), '预览栏里渲染了 1 张卡面');
    assert(/class="art"/.test(face().innerHTML), '卡面中间是卡图区');
    assert(/class="atk"/.test(face().innerHTML), '角色卡左下是攻击力');

    // 效果文本不在卡面上，而是在侧边栏
    const pvText = () => (els.deckPreview.children.filter(c => c._classes.has('pvtext'))[0] || {});
    assert(!!pvText().innerHTML, '侧栏渲染出效果文本块');
    assert(pvText().innerHTML.length > 6, '效果文本不是空的：' + String(pvText().innerHTML).slice(0, 18) + '…');

    // 序号 / 职业中立标签
    const pvmeta = () => (els.deckPreview.children.filter(c => c._classes.has('pvmeta'))[0] || { children: [] });
    const metaText = pvmeta().children.map(c => c.textContent).join('|');
    assert(/XZH-\d{3}/.test(metaText), '侧栏显示卡牌序号：' + metaText);
    assert(/职业 · 仙舟联盟/.test(metaText), '侧栏标注为职业牌：' + metaText);

    function findItemInPool(name) {
      return els.poolGrid.children.filter(function (it) {
        let hit = false;
        it.walk(function (el) { if (el.textContent === name) hit = true; });
        return hit;
      })[0];
    }
    // 点击「全军听令！」→ 预览切过去，并高亮选中的那一行
    const xy = findItemInPool('全军听令！');
    assert(!!xy, '卡池里有「全军听令！」');
    xy.dispatch('mouseenter');
    assert(UI.deckPreview() !== 'all_units_obey', '仅悬停不再切换预览');
    xy.dispatch('click');
    assert(UI.deckPreview() === 'all_units_obey', '点击后预览切过去');
    assert(findItemInPool('全军听令！')._classes.has('selected'), '选中的卡池行高亮');
    assert(/全军听令！/.test(face().innerHTML), '预览卡面上出现「全军听令！」');

    // 中立卡：标签要变成「中立」
    function findItemInPoolSafe(name) { return findItemInPool(name); }
    const nt = findItemInPoolSafe('虚数弹丸');
    nt.dispatch('click');
    const ntMeta = pvmeta().children.map(c => c.textContent).join('|');
    assert(/中立/.test(ntMeta) && /NTL-\d{3}/.test(ntMeta), '中立卡标注为「中立」并带 NTL 编号：' + ntMeta);

    // 奇物卡在预览里额外显示「奇物」标签
    const cookie = findItemInPool('好运饼干');
    assert(!!cookie, '卡池里有「好运饼干」');
    cookie.dispatch('click');
    const curioMeta = pvmeta().children.map(c => c.textContent).join('|');
    assert(/奇物/.test(curioMeta), '奇物卡在预览里标注「奇物」：' + curioMeta);

    // 负面奇物在预览里标注「负面奇物」
    const bane = findItemInPool('麦高芬');
    assert(!!bane, '卡池里有「麦高芬」');
    bane.dispatch('click');
    const baneMeta = pvmeta().children.map(c => c.textContent).join('|');
    assert(/负面奇物/.test(baneMeta), '负面奇物卡在预览里标注「负面奇物」：' + baneMeta);

    // 点击也能触发（触屏／不方便悬停时）
    const zp = findItemInPool('云吟术');
    zp.dispatch('click');
    assert(UI.deckPreview() === 'cloud_melody', '点击也能切换预览');

    els.deckDone.dispatch('click');
    els.pickA.value = 'scholar';
  }

  console.log('测试 0d：洗切牌组');
  {
    els.pickA.value = 'scholar';
    els.shuffleBtn.dispatch('click');
    const first = UI.deckShuffled();
    assert(Array.isArray(first) && first.length === 40, '洗切后得到的仍是 40 张');
    assert(els.shuffleBtn.textContent.indexOf('已洗切') >= 0, '按钮给出「已洗切」反馈');

    // 洗切结果必须是原牌组的排列（不多不少、同名张数不变）
    const saved = JSON.parse(win.localStorage.getItem('cosmic_deck_v1_scholar'));
    const tally = arr => {
      const m = {};
      arr.forEach(id => { m[id] = (m[id] || 0) + 1; });
      return JSON.stringify(Object.keys(m).sort().map(k => k + ':' + m[k]));
    };
    assert(tally(first) === tally(saved), '洗切只是换顺序，卡牌构成不变');

    els.shuffleBtn.dispatch('click');
    const second = UI.deckShuffled();
    assert(first.join(',') !== second.join(','), '两次洗切牌序不同');

    // 换阵营会清掉洗切结果
    els.pickA.value = 'ipc';
    els.pickA.dispatch('change');
    assert(UI.deckShuffled() === null, '换阵营后洗切结果作废');
    els.pickA.value = 'scholar';
    els.pickA.dispatch('change');
  }

  console.log('测试 0e：黄泉额外构筑栏只列玩家阵营以外的持续伤害牌');
  {
    function itemIn(grid, name) {
      return grid.children.filter(function (it) {
        let hit = false;
        it.walk(function (el) { if (el.textContent === name) hit = true; });
        return hit;
      })[0];
    }
    function stepperIn(grid, name, kind) {
      const item = itemIn(grid, name);
      const box = item.children.filter(function (c) { return c._classes.has('pstepper'); })[0];
      return box.children.filter(function (c) { return c._classes.has(kind); })[0];
    }
    function extraNames() {
      const out = [];
      els.extraPoolGrid.children.forEach(function (it) {
        const info = it.children.filter(function (c) { return c._classes.has('pinfo'); })[0];
        if (info && info.children[0]) out.push(info.children[0].textContent);
      });
      return out;
    }
    const MIRROR = '天才的分身·黑塔';
    const ACHERON = '虚无的自灭·黄泉';
    const SWAN = '优雅之忆·黑天鹅';

    // 未带黄泉时不出现额外栏
    els.pickA.value = 'scholar';
    els.editDeckBtn.dispatch('click');
    assert(els.extraPoolSection._classes.has('hidden'), '默认牌组未带黄泉，额外栏隐藏');

    // 腾一个位置带黄泉
    stepperIn(els.poolGrid, MIRROR, 'minus').dispatch('click');
    stepperIn(els.poolGrid, ACHERON, 'plus').dispatch('click');
    assert(!els.extraPoolSection._classes.has('hidden'), '把黄泉加入牌组后出现额外栏');
    assert(/0 \/ 4/.test(els.extraPoolTitle.textContent), '标题写明 0 / 4');

    const names = extraNames();
    assert(names.indexOf(SWAN) >= 0, '额外栏列出其他职业持续伤害牌「黑天鹅」');
    assert(names.indexOf('向火飞萤·流萤') >= 0, '额外栏列出星核猎手的「流萤」');
    assert(names.indexOf('街头艺人·桂乃芬') >= 0, '额外栏列出仙舟的「桂乃芬」');
    assert(names.indexOf('云吟术') < 0, '额外栏不混入普通职业牌');
    assert(names.indexOf(ACHERON) < 0, '额外栏不混入中立牌');

    // 从额外栏勾选一张：能保存，重开后仍显示计数
    stepperIn(els.poolGrid, MIRROR, 'minus').dispatch('click');
    stepperIn(els.extraPoolGrid, SWAN, 'plus').dispatch('click');
    assert(els.deckCount.textContent === '40 / 40', '额外栏卡牌计入 40 张');
    assert(/1 \/ 4/.test(els.extraPoolTitle.textContent), '标题更新为 1 / 4');
    els.deckDone.dispatch('click');
    assert(els.deckOverlay._classes.has('hidden'), '额外栏卡牌可以随牌组一起保存');
    const saved = JSON.parse(win.localStorage.getItem('cosmic_deck_v1_scholar'));
    assert(saved.indexOf('p2_acheron') >= 0 && saved.indexOf('black_swan') >= 0,
      '黄泉与额外栏卡牌都写进牌组');

    els.editDeckBtn.dispatch('click');
    assert(!els.extraPoolSection._classes.has('hidden') && /1 \/ 4/.test(els.extraPoolTitle.textContent),
      '重开编辑器仍显示额外栏和已选数量');
    els.deckReset.dispatch('click');
    els.deckDone.dispatch('click');

    // 换到仙舟：本职业的持续伤害牌不进额外栏，其他职业照常显示
    els.pickA.value = 'xianzhou';
    els.editDeckBtn.dispatch('click');
    stepperIn(els.poolGrid, '云吟术', 'minus').dispatch('click');
    stepperIn(els.poolGrid, ACHERON, 'plus').dispatch('click');
    assert(!els.extraPoolSection._classes.has('hidden'), '仙舟牌组带黄泉也出现额外栏');
    const xzNames = extraNames();
    assert(xzNames.indexOf('街头艺人·桂乃芬') < 0, '仙舟本职业的「桂乃芬」不进额外栏');
    assert(xzNames.indexOf('幽囚狱') < 0, '仙舟本职业的「幽囚狱」不进额外栏');
    assert(xzNames.indexOf(SWAN) >= 0, '其他职业的「黑天鹅」仍在额外栏');
    els.deckReset.dispatch('click');
    els.deckDone.dispatch('click');
    els.pickA.value = 'scholar';
  }

  console.log('测试 0f：开局界面的阵营能力介绍');
  {
    els.pickA.value = 'scholar';
    els.pickB.value = 'train';
    els.pickA.dispatch('change');
    assert(/银河学者/.test(els.facInfoA.innerHTML), '我方位置显示阵营名');
    assert(/研究/.test(els.facInfoA.innerHTML), '显示机制名「研究」');
    assert(/研究进度/.test(els.facInfoA.innerHTML), '显示能力原文');
    assert(/星穹列车/.test(els.facInfoB.innerHTML), '对手位置显示阵营名');
    assert(/开拓燃料/.test(els.facInfoB.innerHTML), '对手显示机制「开拓燃料」');

    // 换阵营，文本要跟着换
    els.pickA.value = 'ipc';
    els.pickA.dispatch('change');
    assert(/资本/.test(els.facInfoA.innerHTML) && /负债/.test(els.facInfoA.innerHTML),
      '换成公司后显示「资本 / 负债」');

    // 六种阵营都有能力文案
    const keys = ['scholar', 'train', 'xianzhou', 'memoria', 'ipc', 'starhunter'];
    let missing = [];
    keys.forEach(function (k) {
      els.pickA.value = k;
      els.pickA.dispatch('change');
      if (!els.facInfoA.innerHTML || els.facInfoA.innerHTML.length < 40) missing.push(k);
    });
    assert(missing.length === 0, '六个阵营都有能力介绍' + (missing.length ? '（缺：' + missing.join(',') + '）' : ''));

    // 总览弹窗
    els.abilityBtn.onclick({ stopPropagation() {} });
    assert(!els.abilityOverlay._classes.has('hidden'), '点按钮打开阵营能力弹窗');
    const listHtml = els.abilityList.innerHTML;
    assert(keys.every(k => {
      const name = { scholar: '银河学者', train: '星穹列车', xianzhou: '仙舟联盟', memoria: '流光忆庭', ipc: '星际和平公司', starhunter: '星核猎手' }[k];
      return listHtml.indexOf(name) >= 0;
    }), '弹窗里六个阵营都有');
    assert(listHtml.indexOf('abwho') < 0, '没开局时不标我方/对手');
    els.abilityClose.onclick({ stopPropagation() {} });
    assert(els.abilityOverlay._classes.has('hidden'), '关闭弹窗');

    els.pickA.value = 'scholar';
    els.pickA.dispatch('change');
  }

  console.log('测试 1：开局渲染（随机先后手 / 手牌调度）');
  {
    // 固定随机数让测试稳定拿到玩家先手；实机 startGame 仍随机
    const origRandom = Math.random;
    Math.random = function () { return 0.1; };
    try { els.startBtn.dispatch('click'); }
    finally { Math.random = origRandom; }
  }
  const s = UI.state();
  assert(!!s, '对局已创建');
  assert(s.active === 0 && s.firstPlayer === 0, 'Math.random<0.5 时玩家先手');
  assert(s.phase === 'mulligan', '开局停在手牌调度阶段');
  assert(!els.mulliganOverlay._classes.has('hidden'), '调度弹窗可见');
  assert(els.mulliganCards.children.length === s.players[0].hand.length,
    '调度弹窗列出全部起手牌');
  {
    const handBefore = s.players[0].hand.length;
    els.mulliganCards.children[0].dispatch('click');
    assert(els.mulliganCards.children[0]._classes.has('mulligan-picked'), '点击手牌标记为换掉');
    els.mulliganDoneBtn.dispatch('click');
    assert(els.mulliganOverlay._classes.has('hidden'), '确认后关闭调度弹窗');
    assert(s.phase === 'playing', '确认后进入正式对局');
    assert(s.players[0].hand.length === handBefore + 1, '换牌后手牌数正确（含首回合抽 1）');
    assert(s.log.some(e => e.type === 'mulligan' && e.player === 0 && e.changed === 1),
      '调度日志记录了换掉 1 张牌');
  }
  assert(els.hand.children.length === s.players[0].hand.length, '手牌渲染数量一致');
  assert(els.allyLane.children.length === 5, '我方场上是 5 个格位');
  assert(els.enemyLane.children.length === 5, '敌方场上是 5 个格位');

  console.log('测试 1b：进阶徽标在解锁前后显示不同');
  {
    // 第 1 回合：还没到解锁回合，徽标应显示还差几回合，并带 locked 灰色样式
    UI.render();
    assert(s.players[0].turnsTaken === 1, '当前是先手第 1 回合');
    assert(els.allyEvolve.textContent === '进阶 4 回合后',
      '未解锁时按自己的回合显示还差几回合（自己的第 1，距第 5 还差 4）：' + els.allyEvolve.textContent);
    assert(els.allyEvolve._classes.has('locked'), '未解锁时是灰色样式');

    // 推到自己第 5 回合：应显示剩余进阶次数，且不再是 locked
    s.turn = 9;
    s.players[0].turnsTaken = 5;
    s.players[0].evolveEnabled = true;
    s.players[0].evolveLeft = 2;
    UI.render();
    assert(els.allyEvolve.textContent === '进阶 2', '解锁后显示剩余次数：' + els.allyEvolve.textContent);
    assert(els.allyEvolve._classes.has('locked') === false, '解锁后不再是灰色');
  }

  console.log('测试 1b2：左侧日志折叠与两格进阶指示器');
  {
    assert(els.logSide && !els.logSide._classes.has('collapsed'), '日志栏默认展开');
    assert(els.logToggle.textContent === '折叠', '展开时按钮显示「折叠」');
    els.logToggle.dispatch('click');
    assert(els.logSide._classes.has('collapsed'), '点按钮后日志栏折叠');
    assert(els.logToggle.textContent === '展开', '折叠后按钮显示「展开」');
    els.logToggle.dispatch('click');
    assert(!els.logSide._classes.has('collapsed'), '再点按钮展开');
    assert(els.logToggle.textContent === '折叠', '展开后按钮恢复「折叠」');

    s.players[0].evolveEnabled = true;
    s.players[0].evolveLeft = 1;
    UI.render();
    assert((els.allyEvolve.innerHTML.match(/class="evolvecell on"/g) || []).length === 1,
      '消耗 1 次进阶后只亮 1 格');
    assert((els.allyEvolve.innerHTML.match(/class="evolvecell"/g) || []).length === 1,
      '消耗掉的进阶格变灰');

    s.players[0].evolveLeft = 2;
    UI.render();
    assert((els.allyEvolve.innerHTML.match(/class="evolvecell on"/g) || []).length === 2,
      '恢复后两格重新变黄');

    s.players[0].evolveLeft = 0;
    UI.render();
    assert((els.allyEvolve.innerHTML.match(/class="evolvecell on"/g) || []).length === 0,
      '进阶用尽后两格都变灰');

    s.players[1].evolveEnabled = true;
    s.players[1].evolveLeft = 1;
    UI.render();
    assert((els.enemyEvolve.innerHTML.match(/class="evolvecell on"/g) || []).length === 1,
      '敌方进阶次数也显示在敌方一侧');

    // 恢复成可进阶状态，避免影响后面的「信息画面进阶」用例
    s.players[0].evolveLeft = 2;
    UI.render();
  }

  console.log('测试 1b3：降费出牌在战斗日志里写明「原价→实付」');
  {
    const start = s.log.length;
    s.log.push({
      turn: s.turn, type: 'costReduce', player: 1, defId: 'blade_thousand',
      name: '支离千冶·刃', before: 6, after: 4, amount: 2, reason: 'prism_dice'
    });
    s.log.push({
      turn: s.turn, type: 'play', player: 1, defId: 'blade_thousand',
      cost: 4, targets: []
    });
    UI.render();
    assert(/支离千冶·刃」费用 6→4/.test(els.logBody.innerHTML),
      '日志写明刃被减费：' + els.logBody.innerHTML);
    assert(/打出「支离千冶·刃」（6费→4费）/.test(els.logBody.innerHTML),
      '日志写明实付 4 费，不再看起来像越费出牌');
    s.log.length = start;
    UI.render();
  }

  console.log('测试 1c：卡牌信息画面（右键 / 进阶 / 关闭）');
  {
    s.players[0].field.length = 0;
    s.players[0].hand.length = 0;
    const c = E.makeCard('char_004_mirror');       // 天才的分身·黑塔
    s.players[0].field.push(c);
    c.canAttack = true;
    UI.render();

    const el = laneEls('allyLane').filter(x => x._innerHTML.indexOf('天才的分身') >= 0)[0];
    assert(!!el, '场上渲染出黑塔');
    el.dispatch('contextmenu', { preventDefault() {} });
    assert(!els.infoOverlay._classes.has('hidden'), '右键打开卡牌信息画面');
    assert(els.infoTitle.textContent === '天才的分身·黑塔', '标题是卡名');
    assert(els.infoFace.children.length === 1, '左侧渲染出完整卡面');
    assert(/使所有手牌的研究进度\+1/.test(els.infoText.innerHTML), '显示完整效果文本');
    assert(/<span class="adv">/.test(els.infoText.innerHTML), '进阶效果单独染色');
    assert(/攻击 1 → <b>2<\/b>/.test(els.infoNote.innerHTML), '显示进阶前后数值对照');
    assert(/SCH-\d{3}/.test(els.infoRows.innerHTML), '属性行显示卡牌序号');
    assert(/职业 · 银河学者/.test(els.infoRows.innerHTML), '属性行标注职业牌与派系');

    const advBtn = els.infoActions.children.filter(b => b.textContent === '进阶')[0];
    assert(!!advBtn, '能进阶时给出「进阶」按钮');
    advBtn.dispatch('click');
    assert(c.evolved === true, '在信息画面里直接进阶成功');
    assert(!els.infoOverlay._classes.has('hidden'), '进阶后画面仍开着');
    assert(/已进阶/.test(els.infoRows.innerHTML), '属性行显示「已进阶」');

    // 点画面外部关闭
    els.infoOverlay.dispatch('click', { target: els.infoOverlay });
    assert(els.infoOverlay._classes.has('hidden'), '点击画面外关闭');

    // 手牌里的牌也能看，但没有进阶按钮，并说明进阶后数值
    const h = E.makeCard('cat_cake');
    s.players[0].hand.push(h);
    UI.render();
    const handEl = handElByName('猫猫糕') || handElByName(E.CARD_DEFS['cat_cake'].name);
    assert(!!handEl, '手牌渲染出猫猫糕');
    handEl.dispatch('contextmenu', { preventDefault() {} });
    assert(!els.infoOverlay._classes.has('hidden'), '手牌也能右键查看');
    assert(els.infoActions.children.every(b => b.textContent !== '进阶'), '手牌里的角色不显示进阶按钮');
    assert(/衍生牌 · 不可编入牌组/.test(els.infoRows.innerHTML), '衍生牌标注为不可编入牌组');
    assert(!/NTL-\d{3}/.test(els.infoRows.innerHTML), '衍生牌不显示序号');

    // Esc 关闭
    (docListeners.keydown || []).forEach(fn => fn({
      key: 'Escape', code: 'Escape', preventDefault() {}
    }));
    assert(els.infoOverlay._classes.has('hidden'), 'Esc 关闭信息画面');

    // 奇物卡详情里显示「奇物」标签
    const cookieCard = E.makeCard('curio_good_cookie');
    s.players[0].hand.push(cookieCard);
    UI.render();
    const cookieHandEl = handElByName('好运饼干');
    assert(!!cookieHandEl, '手牌渲染出好运饼干');
    cookieHandEl.dispatch('contextmenu', { preventDefault() {} });
    assert(/奇物/.test(els.infoRows.innerHTML), '卡牌详情标注「奇物」');
    (docListeners.keydown || []).forEach(fn => fn({
      key: 'Escape', code: 'Escape', preventDefault() {}
    }));

    s.players[0].field.length = 0;
    s.players[0].hand.length = 0;
    UI.render();
  }

  // -------------------------------------------------------------------------
  console.log('测试 1d：右侧面板（回合 / 能量 / 卡牌详情 / 回合横幅）');
  {
    s.players[0].field.length = 0;
    s.players[0].hand.length = 0;
    s.players[0].energy = 3;
    s.players[0].maxEnergy = 4;
    UI.render();

    assert(els.turnNo.textContent === String(s.turn), '回合面板显示回合数：' + els.turnNo.textContent);
    assert(els.turnSide.textContent === '你的回合', '显示当前行动方：' + els.turnSide.textContent);
    assert(els.turnSide._classes.has('mine'), '我方回合计高亮为我方样式');
    assert(els.ppRowAlly._classes.has('active'), '我方能量行处于高亮');

    // 桩不会解析 innerHTML，直接数字符串里的 class
    const pipHtml = els.allyPips.innerHTML;
    assert((pipHtml.match(/class="pip/g) || []).length === 10, '能量条基础 10 格');
    const lit = (pipHtml.match(/class="pip on"/g) || []).length;
    assert(lit === s.players[0].energy, '亮起格数 = 当前能量（' + lit + '）');
    assert(els.allyPP.textContent === '3/4', '能量数字显示 3/4：' + els.allyPP.textContent);

    // 费用上限被卡牌抬高后（星际和平公司的远期合约 / 复制金币）：
    // 多出来的格子要画出来，并且标成 bonus，否则玩家以为「根本没加上限」
    s.players[0].maxEnergy = 11;
    s.players[0].energy = 11;
    s.players[0].maxEnergyBonus = 1;
    UI.render();
    const pipUp = els.allyPips.innerHTML;
    assert((pipUp.match(/class="pip/g) || []).length === 11, '上限 11 就画 11 格');
    assert((pipUp.match(/class="pip on bonus"/g) || []).length === 1, '超出的那格标记为 bonus');
    assert(els.allyPP.textContent === '11/11', '数字显示 11/11：' + els.allyPP.textContent);
    s.players[0].maxEnergy = 4;
    s.players[0].energy = 3;
    s.players[0].maxEnergyBonus = 0;
    UI.render();

    // 双方阵营标签
    assert(/我方/.test(els.allyFacChip.innerHTML) && /银河学者/.test(els.allyFacChip.innerHTML),
      '我方标签显示阵营：' + els.allyFacChip.innerHTML);
    assert(/星穹列车/.test(els.enemyFacChip.innerHTML), '敌方标签显示阵营');

    // 战斗里打开阵营能力弹窗，标出我方/对手
    els.allyFacChip.onclick({ stopPropagation() {} });
    assert(!els.abilityOverlay._classes.has('hidden'), '点阵营标签也能打开能力弹窗');
    assert(/class="abrow mine"/.test(els.abilityList.innerHTML), '我方阵营行高亮');
    assert(/class="abrow foe"/.test(els.abilityList.innerHTML), '对手阵营行高亮');
    assert(/class="abwho">我方</.test(els.abilityList.innerHTML), '标注「我方」');
    assert(/class="abwho">对手</.test(els.abilityList.innerHTML), '标注「对手」');
    els.abilityClose.onclick({ stopPropagation() {} });

    // 回合横幅
    assert(els.turnBannerText.textContent === '你的回合', '开局横幅是「你的回合」');
    assert(/第 \d+ 回合/.test(els.turnBannerSub.textContent), '横幅副标题带回合数');
    assert(els.turnBanner._classes.has('show'), '横幅正在播放动画');

    // 结束回合 → 立即播「回合结束」横幅
    s.players[0].energy = 0;
    els.endTurnBtn.onclick({ stopPropagation() {} });
    assert(els.turnBannerText.textContent === '回合结束', '结束回合时播「回合结束」横幅');

    // 把手动结束的回合还回来，方便后续用例
    s.active = 0;
    s.players[0].turnsTaken = 1;
    UI.render();
  }

  // -------------------------------------------------------------------------
  console.log('测试 1e：点卡牌弹浮窗（看效果 + 进阶）');
  {
    // 手牌：点一下就把浮窗带出来，不用再去日志栏找
    s.players[0].hand.length = 0;
    s.players[0].field.length = 0;
    const c = E.makeCard('dual_track_problem');
    s.players[0].hand.push(c);
    s.players[0].energy = 10;
    UI.render();

    const el = handElByName('双轨难题');
    assert(!!el, '手牌渲染出双轨难题');
    el.dispatch('click');
    assert(UI.cardPopUid() === c.uid, '点手牌弹出卡牌浮窗');
    assert(/双轨难题/.test(els.cardPopBody.innerHTML), '浮窗里显示卡名');
    assert(/研究进度/.test(els.cardPopBody.innerHTML), '浮窗里显示完整效果文本');
    assert(!/class="art"/.test(els.cardPopBody.innerHTML), '浮窗里不重复画卡面（文字优先）');
    assert(els.cardPopActs.children.some(b => b.textContent === '打出'), '手牌浮窗给出「打出」键');
    assert(els.cardPopActs.children.some(b => b.textContent === '看大图'), '浮窗给出「看大图」');
    const closeBtn = els.cardPopActs.children.filter(b => b.textContent === '关闭')[0];
    closeBtn.dispatch('click');
    assert(UI.cardPopUid() === null, '点「关闭」收起浮窗');
    assert(els.cardPop._classes.has('hidden'), '收起后浮窗隐藏');

    // 场上角色：能攻击的状态下也要能进阶（以前点它只进入攻击状态，进阶按钮根本没处点）
    s.turn = 9;
    s.players[0].turnsTaken = 5;
    s.players[0].evolveEnabled = true;
    s.players[0].evolveLeft = 2;
    s.players[0].evolvedThisTurn = false;
    s.players[0].hand.length = 0;
    const ally = E.makeCard('char_004_mirror');
    ally.canAttack = true;
    s.players[0].field.push(ally);
    UI.render();
    const fel = laneEls('allyLane').filter(x => x._innerHTML.indexOf('天才的分身') >= 0)[0];
    assert(!!fel, '场上渲染出黑塔');
    fel.dispatch('click');
    assert(UI.attacker() === ally.uid, '点能攻击的角色照样进入攻击状态');
    assert(UI.cardPopUid() === ally.uid, '同时也弹出浮窗');

    const advBtn = els.cardPopActs.children.filter(b => b.textContent === '进阶')[0];
    assert(!!advBtn, '攻击状态下浮窗里仍有「进阶」');
    assert(/攻击 1 → <b>2<\/b>/.test(els.cardPopBody.innerHTML), '浮窗里说明进阶前后数值');

    advBtn.dispatch('click');
    assert(ally.evolved === true, '在浮窗里直接进阶成功');
    assert(els.cardPopActs.children.every(b => b.textContent !== '进阶'), '进阶后按钮消失');

    UI.hideCardPop();
    s.players[0].field.length = 0;
    s.players[0].hand.length = 0;
    UI.render();
  }

  // -------------------------------------------------------------------------
  console.log('测试 1e2：对手出牌先亮牌，玩家看完才结算');
  {
    s.players[0].hand.length = 0;
    s.players[0].field.length = 0;
    s.players[1].field.length = 0;
    s.players[1].hand.length = 0;
    s.players[0].energy = 3;
    s.players[0].maxEnergy = 3;
    const foeCard = E.makeCard('little_wisdom');
    s.players[1].hand.push(foeCard);
    s.players[1].energy = 10;
    s.players[1].maxEnergy = 10;
    s.active = 1;
    UI.render();

    UI.aiStep();
    assert(UI.revealOpen() === true, '对手出牌前先把亮牌浮层挂起来');
    assert(!els.playReveal._classes.has('hidden'), '亮牌浮层可见');
    assert(els.playRevealName.textContent === '小小的智慧', '亮出的正是那张牌：' + els.playRevealName.textContent);
    assert(/学习|研究|抽/.test(els.playRevealText.innerHTML), '浮层里有完整效果文本');
    assert(s.players[1].hand.some(c => c.uid === foeCard.uid), '亮牌期间那张牌还在手牌里（没结算）');

    els.playRevealOk.dispatch('click');
    assert(UI.revealOpen() === false, '点「知道了」收起亮牌浮层');
    assert(!s.players[1].hand.some(c => c.uid === foeCard.uid), '收起之后才真正打出');

    s.active = 0;
    UI.render();
  }

  // -------------------------------------------------------------------------
  console.log('测试 1e3：美学底本在卡面/浮窗/日志里都看得见');
  {
    s.players[0].hand.length = 0;
    s.players[0].field.length = 0;
    s.players[1].field.length = 0;
    s.players[0].energy = 10;
    s.players[0].capital = 5;
    s.active = 0;
    E.FX.summon(s, 0, 'numby', 1);
    const numby = s.players[0].field[0];
    const ins = E.makeCard('insight');
    s.players[0].hand.push(ins);
    E.playCard(s, 0, ins.uid, undefined, { targets: [numby.uid] });
    UI.render();

    const fel = laneEls('allyLane').filter(x => x._innerHTML.indexOf('账账') >= 0)[0];
    assert(!!fel, '场上渲染出账账');
    assert(/badge aesthetics/.test(fel._innerHTML), '卡面标出「美学底本」徽标');
    assert(/>美学底本</.test(fel._innerHTML), '徽标文字就是美学底本');

    fel.dispatch('click');
    const pop = els.cardPopBody.innerHTML;
    assert(UI.cardPopUid() === numby.uid, '点角色弹出浮窗');
    assert(/美学底本/.test(pop), '浮窗里写明美学底本');
    assert(/该角色攻击时/.test(pop), '浮窗里写明触发时机是攻击时');
    assert(/敌方角色或牌手都算/.test(pop), '浮窗里写明打角色也触发');
    assert(/鉴映珍珠·真珠/.test(pop), '浮窗里写明消耗资本进阶真珠');
    UI.hideCardPop();

    // 真的打一次牌手：日志里要能读到「美学底本发动」
    E.FX.summon(s, 0, 'pearl', 1);
    numby.canAttack = true;
    numby.enteredTurn = -99;
    numby.attacksUsedThisTurn = 0;
    const capBefore = s.players[0].capital;
    E.attack(s, 0, numby.uid, null);
    UI.render();
    assert(s.players[0].capital > capBefore, '攻击牌手后资本净增');
    assert(/美学底本」发动/.test(els.logBody.innerHTML),
      '日志写明美学底本发动：' + els.logBody.innerHTML.slice(-120));
    assert(/真珠自动进阶/.test(els.logBody.innerHTML), '日志写明真珠自动进阶');

    s.players[0].field.length = 0;
    s.players[0].hand.length = 0;
    UI.render();
  }

  // -------------------------------------------------------------------------
  console.log('测试 1f：拖动卡牌到中间打出');
  {
    s.players[0].hand.length = 0;
    s.players[0].field.length = 0;
    s.players[0].energy = 10;
    const c = E.makeCard('little_wisdom');
    s.players[0].hand.push(c);
    UI.render();

    const el = handElByName('小小的智慧');
    assert(!!el, '手牌渲染出小小的智慧');
    assert((el._listeners.pointerdown || []).length === 1, '手牌绑定了 pointerdown（可拖拽）');

    el.dispatch('pointerdown', { clientX: 400, clientY: 700, button: 0 });
    (docListeners.pointermove || []).forEach(fn => fn({ clientX: 400, clientY: 620 }));
    assert(els.dropZone._classes.has('active'), '拖动时中间出现放牌区');
    (docListeners.pointerup || []).forEach(fn => fn({ clientX: 400, clientY: 620 }));

    assert(s.players[0].hand.every(x => x.uid !== c.uid), '拖到中间松手后卡牌打出');
    assert(!els.dropZone._classes.has('active'), '松手后放牌区收起');

    // 拖拽后会吞掉紧跟的一次 click，等它过期再继续后面的用例
    await sleep(420);
    UI.render();
  }

  // -------------------------------------------------------------------------
  console.log('测试 2：双轨难题 → 点手牌 → 选项条 → 选第 2 项');
  {
    s.players[0].hand.length = 0;   // 洗牌后手牌随机，先清空保证按名字找得到唯一一张
    const card = E.makeCard('dual_track_problem');
    s.players[0].hand.push(card);
    s.players[0].energy = 10;
    UI.render();

    const el = handElByName('双轨难题');
    assert(!!el, '手牌区出现了「双轨难题」');

    el.dispatch('click');              // 第一次点：选中
    assert(UI.selectedCard() && UI.selectedCard().uid === card.uid, '第一次点击选中手牌');
    assert(!UI.pending(), '还没进入选择流程');

    el.dispatch('click');              // 第二次点：进入选择
    assert(!!UI.pending(), '第二次点击进入选择流程');
    assert(UI.pending().spec.kind === 'option', '选择类型是 option');
    assert(choiceButtons().length === 2, '选项条渲染出 2 个选项');
    assert(hintText().indexOf('选择') >= 0, '提示区提示去选选项');

    const handBefore = s.players[0].hand.length;
    const hpBefore = s.players[1].leaderHp;
    choiceButtons()[1].dispatch('click');   // 选第 2 项：抽2
    await sleep(150);

    assert(!UI.pending(), '选择完成后清空 pending');
    assert(s.players[0].hand.length === handBefore - 1 + 2, '选项2 生效：抽了 2 张');
    assert(s.players[1].leaderHp === hpBefore, '未造成伤害');
    assert(els.choiceBar.children.length === 0, '选项条已收起');
  }

  // -------------------------------------------------------------------------
  console.log('测试 3：零分！→ 选敌方角色');
  {
    s.players[0].hand.length = 0;
    const card = E.makeCard('zero_score');
    s.players[0].hand.push(card);
    s.players[0].energy = 10;
    const enemy = E.makeCard('neutral_scout');
    enemy.health = 5; enemy.maxHealth = 5;
    s.players[1].field.push(enemy);
    UI.render();

    handElByName('零分！').dispatch('click');
    handElByName('零分！').dispatch('click');
    assert(UI.pending() && UI.pending().spec.kind === 'target', '进入选目标流程');
    assert(hintText().indexOf('零分') >= 0, '提示区显示卡名');

    // 目标角色的卡元素在敌方格位里
    const enemyEl = laneEls('enemyLane').filter(x => x._innerHTML.indexOf('星际和平公司职员') >= 0)[0];
    assert(!!enemyEl, '敌方角色已渲染');
    enemyEl.dispatch('click');
    await sleep(150);

    assert(enemy.health === 3, '敌方角色受到 2 点伤害');
    assert(!UI.pending(), '结算后退出选择流程');
    assert(s.players[0].hand.length === 0, '卡牌已打出');
  }

  // -------------------------------------------------------------------------
  console.log('测试 4：飞剑 → 点对手气血条打脸');
  {
    s.players[0].hand.length = 0;
    const card = E.makeCard('flying_sword');
    s.players[0].hand.push(card);
    s.players[0].energy = 10;
    s.players[0].cooperation = 0;
    UI.render();

    handElByName('飞剑').dispatch('click');
    handElByName('飞剑').dispatch('click');
    assert(UI.pending().spec.allowLeader === true, '飞剑允许指定牌手');

    const hpBefore = s.players[1].leaderHp;
    els['__sel.bar.enemy'].dispatch('click');
    await sleep(150);
    assert(s.players[1].leaderHp === hpBefore - 1, '打脸造成 1 点');
    assert(!UI.pending(), '结算后退出选择流程');
  }

  // -------------------------------------------------------------------------
  console.log('测试 5：开拓同行·裁决 → 多选两个目标 → 确定');
  {
    // 换到玩家为星穹列车，方便测裁决
    els.pickA.value = 'train';
    const st = startGameAsPlayerFirst();
    st.players[0].hand.length = 0;
    const card = E.makeCard('joint_verdict');
    st.players[0].hand.push(card);
    st.players[0].energy = 10;
    const f1 = E.makeCard('neutral_scout'); f1.health = 9; f1.maxHealth = 9;
    const f2 = E.makeCard('neutral_scout'); f2.health = 9; f2.maxHealth = 9;
    st.players[1].field.push(f1, f2);
    UI.render();

    handElByName('开拓同行·裁决').dispatch('click');
    handElByName('开拓同行·裁决').dispatch('click');
    assert(UI.pending().spec.kind === 'multi', '进入多选流程');
    assert(UI.pending().spec.count === 2, '需要 / 至多选 2 个');

    const targets = laneEls('enemyLane');
    assert(targets.length === 2, '两个敌方角色可点');

    targets[0].dispatch('click');
    assert(UI.pending().picked.length === 1, '选中第一个目标');
    assert(UI.pending().picked[0] === f1.uid, '记录的是第一个角色的 uid');

    const okMid = hintButtons().filter(b => b.textContent === '确定')[0];
    assert(!!okMid && okMid.disabled === true, '只选 1 个时「确定」不可点（候选够就要选满）');

    targets[1].dispatch('click');
    assert(UI.pending().picked.length === 2, '选中第二个目标');

    // 多选不会自动确认，需要点「确定」
    const ok = hintButtons().filter(b => b.textContent === '确定')[0];
    assert(!!ok, '提示区出现「确定」按钮');
    assert(ok.disabled === false, '选满两个后「确定」可点');
    ok.dispatch('click');
    await sleep(150);

    assert(!UI.pending(), '确定后退出选择流程');
    assert(f1.health === 7 && f2.health === 7, '两个目标各受 3 点（先全体+1/+1）');
  }

  // -------------------------------------------------------------------------
  console.log('测试 6：Esc 取消选择，卡牌留在手里');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    const card = E.makeCard('cloud_melody');
    st.players[0].hand.push(card);
    st.players[0].energy = 10;
    const f = E.makeCard('neutral_scout'); f.health = 6; f.maxHealth = 6;
    st.players[1].field.push(f);
    UI.render();

    handElByName('云吟术').dispatch('click');
    handElByName('云吟术').dispatch('click');
    assert(!!UI.pending(), '进入选择流程');
    const energyBefore = st.players[0].energy;
    const handBefore = st.players[0].hand.length;

    // 点空白处不应丢失选择
    (docListeners.click || []).forEach(fn => fn({ stopPropagation() {}, preventDefault() {} }));
    assert(!!UI.pending(), '点空白处不会取消选择流程');

    // Esc 才取消
    (docListeners.keydown || []).forEach(fn => fn({
      key: 'Escape', code: 'Escape', preventDefault() {}
    }));
    assert(!UI.pending(), 'Esc 退出选择流程');
    assert(st.players[0].hand.length === handBefore, '卡牌仍留在手里');
    assert(st.players[0].energy === energyBefore, '费用未扣除');
    assert(els.choiceBar.children.length === 0, '选项条已清空');
  }

  // -------------------------------------------------------------------------
  console.log('测试 7：无合法目标时手牌置灰且打不出');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    st.players[0].field.length = 0;
    st.players[1].field.length = 0;
    const card = E.makeCard('cloud_melody');   // 需要敌方角色
    st.players[0].hand.push(card);
    st.players[0].energy = 10;
    UI.render();

    const el = handElByName('云吟术');
    assert(el._classes.has('dimmed'), '无合法目标的手牌渲染为置灰');
    el.dispatch('click');
    el.dispatch('click');
    assert(!UI.pending(), '不会进入选择流程');
    assert(st.players[0].hand.indexOf(card) >= 0, '卡牌没有被打出');
    assert(els.toast.classList.contains('show'), '给出无法打出的提示');
  }

  // -------------------------------------------------------------------------
  console.log('测试 8：选项快捷键（数字键 1-4）');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    const card = E.makeCard('dual_track_problem');
    st.players[0].hand.push(card);
    st.players[0].energy = 10;
    UI.render();

    handElByName('双轨难题').dispatch('click');
    handElByName('双轨难题').dispatch('click');
    assert(!!UI.pending(), '进入选项流程');

    const handBefore = st.players[0].hand.length;
    (docListeners.keydown || []).forEach(fn => fn({
      key: '1', code: 'Digit1', preventDefault() {}
    }));
    await sleep(150);
    assert(!UI.pending(), '按 1 后选项生效');
    assert(st.players[0].hand.length === handBefore - 1, '卡牌已打出');
  }

  console.log('测试 9：战斗动画事件映射（攻击 / 受击 / 进阶）');
  {
    const st = UI.state();
    st.phase = 'playing';
    st.winner = null;
    st.active = 0;
    st.players[0].field.length = 0;
    st.players[1].field.length = 0;
    const attacker = E.makeCard('neutral_scout');
    attacker.attack = 3;
    const defender = E.makeCard('neutral_scout');
    st.players[0].field.push(attacker);
    st.players[1].field.push(defender);
    UI.clearFx();
    UI.render();

    E.attack(st, 0, attacker.uid, defender.uid, { viaEffect: true });
    UI.render();
    const fx = UI.fxHistory();
    assert(fx.indexOf('attack') >= 0, '攻击 → 冲撞动画');
    assert(fx.indexOf('damage') >= 0, '受击 → 红闪 / 震动 / 飘字');
    assert(fx.indexOf('attack') < fx.indexOf('damage'),
      '冲撞先于受击播放，伤害飘字对齐命中帧而不是同时炸开');

    UI.clearFx();
    assert(UI.fxHistory().length === 0, '动画历史可清空');

    const c = E.makeCard('neutral_scout');
    st.players[0].field.push(c);
    UI.render();
    E.FX.autoEvolve(st, 0, c);
    UI.render();
    assert(UI.fxHistory().indexOf('evolve') >= 0, '进阶 → 金色光柱 / 光环 / 飘字');
  }

  console.log('测试 10：牌手条显示自己的负债');
  {
    const st = UI.state();
    st.players[0].debt = 5;
    st.players[0].capital = 3;
    UI.render();
    const res = els.allyRes.innerHTML;
    assert(/负债/.test(res), '我方牌手条显示「负债」');
    assert(/class="res debt"/.test(res) && /5/.test(res), '负债 chip 带警示样式并显示数值5');
    assert(/资本/.test(res), '资本仍然显示');
    st.players[0].debt = 0;
    UI.render();
    assert(!/负债/.test(els.allyRes.innerHTML), '负债为0时不显示');
  }

  console.log('测试 11：道具倒计时角标');
  {
    const st = UI.state();
    st.players[0].field.length = 0;
    st.players[0].hand.length = 0;
    const prism = E.makeCard('curio_prism');
    prism.duration = 3;
    st.players[0].field.push(prism);
    UI.render();
    let el = laneEls('allyLane').find(x => x._innerHTML.indexOf('时空棱镜') >= 0);
    assert(!!el, '场上渲染出时空棱镜');
    assert(/countdown/.test(el.innerHTML) && /还有 3 回合到期/.test(el.innerHTML),
      '角标显示剩余 3 回合');
    prism.duration = 1;
    UI.render();
    el = laneEls('allyLane').find(x => x._innerHTML.indexOf('时空棱镜') >= 0);
    assert(/countdown urgent/.test(el.innerHTML) && /还有 1 回合到期/.test(el.innerHTML),
      '剩 1 回合时角标变紧急样式');
    prism.duration = 0;
    UI.render();
    el = laneEls('allyLane').find(x => x._innerHTML.indexOf('时空棱镜') >= 0);
    assert(!/countdown/.test(el.innerHTML), '无持续时间时不显示角标');
    st.players[0].field.length = 0;
  }

  console.log('测试 12：开拓者进阶弹出法术选择');
  {
    const st = UI.state();
    st.turn = 9;
    st.players[0].turnsTaken = 5;
    st.players[0].evolveEnabled = true;
    st.players[0].evolveLeft = 2;
    st.players[0].fuel = 10;
    st.players[0].field.length = 0;
    st.players[0].hand.length = 0;
    const t = E.makeCard('trailblazer');
    st.players[0].field.push(t);
    UI.render();
    const card = laneEls('allyLane').find(x => x._innerHTML.indexOf('开拓者') >= 0);
    assert(!!card, '场上渲染出开拓者');
    card.dispatch('contextmenu', { preventDefault() {} });
    const advBtn = els.infoActions.children.filter(b => b.textContent === '进阶')[0];
    assert(!!advBtn, '信息画面出现进阶按钮');
    advBtn.dispatch('click');
    const opts = choiceButtons().filter(b => b._classes.has('copt'));
    assert(opts.length === 5, '进阶弹出 5 个开拓路标选项，不再自动拿第 0 项');
    opts[2].dispatch('click');
    await sleep(150);
    assert(t.evolved === true, '选完法术后角色进阶成功');
    assert(st.players[0].hand.some(c => c.defId === 'signpost_harmony'),
      '手牌里拿到所选的第 3 项法术');
    els.infoOverlay.dispatch('click', { target: els.infoOverlay });
  }

  console.log('测试 13：敌方随机阵营');
  {
    els.pickA.value = 'ipc';
    els.pickA.dispatch('change');
    els.pickB.value = 'random';
    els.pickB.dispatch('change');
    assert(/随机阵营/.test(els.facInfoB.innerHTML), '对手位置显示随机阵营说明');
    const origRandom = Math.random;
    Math.random = function () { return 0.1; };   // floor(0.1*6)=0 → scholar；且玩家先手
    try { els.startBtn.dispatch('click'); }
    finally { Math.random = origRandom; }
    const st2 = UI.state();
    assert(st2.players[1].factionKey === 'scholar', '随机抽到第一个阵营作为对手');
    assert(st2.active === 0 && st2.firstPlayer === 0, '随机先后手抽到玩家先手');
    assert(st2.phase === 'mulligan', '新对局同样进入手牌调度');
    els.mulliganDoneBtn.dispatch('click');
    els.pickA.value = 'scholar';
    els.pickA.dispatch('change');
    els.pickB.value = 'train';
    els.pickB.dispatch('change');
  }

  console.log('测试 14：效果文本里的衍生牌标黄并可点开详情');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    const d = E.makeCard('truth_doctor');
    st.players[0].hand.push(d);
    UI.render();
    const el = handElByName('庸人的医师·真理医生');
    assert(!!el, '手牌渲染出真理医生');
    el.dispatch('contextmenu', { preventDefault() {} });
    assert(/<span class="tok-link" data-def="zero_score"[^>]*>「零分！」<\/span>/.test(els.infoText.innerHTML),
      '效果文本里的衍生牌标成可点击链接');
    assert(!/<span class="tok-link"[^>]*>「若研究进度大于3/.test(els.infoText.innerHTML),
      '不是衍生牌的引号内容不误标');
    assert(/<span class="adv">/.test(els.infoText.innerHTML), '进阶效果仍单独染色');

    UI.openDefInfo('zero_score');
    assert(els.infoTitle.textContent === '零分！', '点衍生牌打开它的详情');
    assert(/衍生牌 · 不可编入牌组/.test(els.infoRows.innerHTML), '详情里标注衍生牌身份');
    assert(/对选择的敌人造成2点伤害/.test(els.infoText.innerHTML), '详情显示衍生牌效果');
    els.infoOverlay.dispatch('click', { target: els.infoOverlay });
  }

  console.log('测试 14b：「■■」之诗详情链接');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    st.players[0].hand.push(E.makeCard('xilian'));
    UI.render();
    const el = handElByName('最初的或是最末的·昔涟');
    assert(!!el, '手牌渲染出昔涟');
    el.dispatch('contextmenu', { preventDefault() {} });
    assert(/<span class="tok-link" data-def="poem_of_void"/.test(els.infoText.innerHTML),
      '昔涟文本里的「■■」之诗标成可点击链接');
    UI.openDefInfo('poem_of_void');
    assert(els.infoTitle.textContent === '「■■」之诗', '能打开「■■」之诗详情');
    assert(/累积忆质时，减少等量费用/.test(els.infoText.innerHTML), '详情显示诗的效果');
    els.infoOverlay.dispatch('click', { target: els.infoOverlay });
  }

  console.log('测试 14c：开拓者描述里的开拓路标可点');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    st.players[0].hand.push(E.makeCard('trailblazer'));
    UI.render();
    const el = handElByName('开拓者');
    assert(!!el, '手牌渲染出开拓者');
    el.dispatch('contextmenu', { preventDefault() {} });
    const html = els.infoText.innerHTML;
    assert(/<span class="tok-link" data-def="signpost_destruction"/.test(html),
      '「开拓路标·毁灭」成为可点链接');
    assert(/<span class="tok-link" data-def="signpost_joy"/.test(html),
      '「开拓路标·欢愉」成为可点链接');
    const links = (html.match(/class="tok-link"/g) || []).length;
    assert(links === 5, '五张开拓路标都能点（实际 ' + links + '）');
    UI.openDefInfo('signpost_joy');
    assert(els.infoTitle.textContent === '开拓路标·欢愉', '点开的是对应那张开拓路标详情');
    els.infoOverlay.dispatch('click', { target: els.infoOverlay });
  }

  console.log('测试 14d：没加引号的衍生牌名也能点');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    st.players[0].hand.push(E.makeCard('himeko_departure'));
    UI.render();
    const el = handElByName('姬子·启行');
    assert(!!el, '手牌渲染出姬子·启行');
    el.dispatch('contextmenu', { preventDefault() {} });
    assert(/<span class="tok-link" data-def="joint_verdict"/.test(els.infoText.innerHTML),
      '裸写的「开拓同行·裁决」也被标成可点链接');
    assert(/<span class="tok-link" data-def="joint_crush"/.test(els.infoText.innerHTML),
      '裸写的「开拓同行·歼破」也被标成可点链接');
    els.infoOverlay.dispatch('click', { target: els.infoOverlay });
  }

  console.log('测试 15：忆质费用角标显示忆质消耗量');
  {
    const st = UI.state();
    st.players[0].hand.length = 0;
    st.players[0].hand.push(E.makeCard('dream_interweave'));
    UI.render();
    const el = handElByName('梦境交织');
    assert(!!el, '手牌渲染出梦境交织');
    assert(/<div class="cost memory"[^>]*><span class="costnum">2<\/span><\/div>/.test(el.innerHTML),
      '费用角标显示 2 点忆质并带 memory 渐变样式');
    st.players[0].hand.length = 0;
    UI.render();
  }

  console.log('测试 16：牌组 / 弃牌区与抽弃洗切动画');
  {
    const st = UI.state();
    st.phase = 'playing';
    st.active = 0;
    st.winner = null;
    st.players[0].field.length = 0;
    st.players[0].hand.length = 0;
    st.players[0].deck.length = 0;
    st.players[0].graveyard.length = 0;
    st.players[1].deck.length = 0;
    st.players[1].graveyard.length = 0;
    st.players[0].energy = 10;

    st.players[0].deck.push(E.makeCard('neutral_scout'));
    st.players[0].deck.push(E.makeCard('neutral_bullet'));
    st.players[0].graveyard.push(E.makeCard('neutral_scout'));
    st.players[1].deck.push(E.makeCard('neutral_scout'));
    st.players[1].graveyard.push(E.makeCard('neutral_bullet'));
    UI.render();
    assert(els.allyDeckNum.textContent === '2', '我方牌组区显示牌组张数');
    assert(els.allyGraveNum.textContent === '1', '我方弃牌区显示弃牌张数');
    assert(els.enemyDeckNum.textContent === '1', '敌方牌组区显示牌组张数');
    assert(els.enemyGraveNum.textContent === '1', '敌方弃牌区显示弃牌张数');

    UI.clearFx();
    E.FX.draw(st, 0, 1);
    UI.render();
    assert(UI.fxHistory().indexOf('draw') >= 0, '抽牌 → 牌组飞向手牌');

    const spell = E.makeCard('little_wisdom');
    st.players[0].hand.push(spell);
    st.players[0].deck.push(E.makeCard('neutral_scout'));
    UI.render();
    UI.clearFx();
    E.playCard(st, 0, spell.uid);
    UI.render();
    assert(UI.fxHistory().indexOf('discard') >= 0, '法术入墓 → 弃牌动画');

    const victim = E.makeCard('neutral_scout');
    st.players[0].field.push(victim);
    UI.render();
    UI.clearFx();
    E.FX.destroy(st, 0, victim.uid);
    UI.render();
    assert(UI.fxHistory().indexOf('destroy') >= 0, '破坏 → 碎裂动画');

    const gone = E.makeCard('neutral_scout');
    st.players[0].hand.push(gone);
    UI.render();
    UI.clearFx();
    E.FX.vanishHandByUid(st, 0, gone.uid);
    UI.render();
    assert(UI.fxHistory().indexOf('vanish') >= 0, '消失 → 消散动画');

    UI.clearFx();
    E.shuffleDeck(st, 0, 'test');
    UI.render();
    assert(UI.fxHistory().indexOf('shuffle') >= 0, '洗牌 → 洗切动画');
  }

  console.log('测试 17：能力中途的手牌选择弹窗');
  {
    const st = UI.state();
    st.phase = 'playing';
    st.active = 0;
    st.winner = null;
    st.players[0].interactive = true;
    st.players[0].hand.length = 0;
    const a = E.makeCard('neutral_scout');
    const b = E.makeCard('curio_good_cookie');
    const c = E.makeCard('script_page');
    st.players[0].hand.push(a, b, c);
    let resolved = null;
    E.FX.requestHandChoice(st, 0, {
      count: 2, prompt: '康士坦丝：选择 2 张手牌进入预见区',
      onResolve: function (picked) { resolved = picked.map(function (x) { return x.uid; }); }
    });
    UI.render();
    assert(!els.decisionOverlay._classes.has('hidden'), '手牌选择弹窗打开');
    const picks = [];
    els.decisionBody.walk(function (el) {
      if (el._classes && el._classes.has('dcpick')) picks.push(el);
    });
    assert(picks.length === 3, '列出三张手牌候选');
    const hcRow = els.decisionBody.children.filter(function (c) { return c._classes.has('deckpick'); })[0];
    assert(!!hcRow, '手牌候选同样用 deckpick 网格（手牌多时不会被压扁）');
    picks[0].dispatch('click');
    picks[2].dispatch('click');
    assert(st.pendingHandChoice.picked.length === 2, '点击两张完成选择');
    UI.answerHandChoice(st.pendingHandChoice.picked.slice());
    assert(!st.pendingHandChoice, '确认后清除待选择');
    assert(resolved && resolved.length === 2 && resolved[0] === a.uid && resolved[1] === c.uid,
      '回调拿到玩家点击的两张牌');
    assert(els.decisionOverlay._classes.has('hidden'), '确认后弹窗关闭');
  }

  console.log('测试 18：从牌组里挑一张（门径之三叉）用网格排版');
  {
    const st = UI.state();
    st.phase = 'playing';
    st.active = 0;
    st.winner = null;
    st.players[0].interactive = true;
    // 牌组里塞满 30 张，复现「全挤成一条竖缝」的场景
    st.players[0].deck.length = 0;
    for (let i = 0; i < 30; i++) {
      st.players[0].deck.push(E.makeCard(i % 2 ? 'neutral_scout' : 'little_wisdom'));
    }
    let resolved = null;
    E.requestDeckChoice(st, 0, {
      prompt: '门径之三叉：从牌组中选择一张卡加入手牌',
      onResolve: function (target) { resolved = target; }
    });
    UI.render();
    assert(!els.decisionOverlay._classes.has('hidden'), '牌组选择弹窗打开');
    assert(els.decisionBody._classes.has('deckchoice'), '弹窗使用 deckchoice 宽版样式');
    const row = els.decisionBody.children.filter(function (c) { return c._classes.has('deckpick'); })[0];
    assert(!!row, '候选区用 deckpick 网格行（不是会被压扁的 flex 行）');
    assert(!row._classes.has('wrap'), '不再使用 wrap 的 flex 行');
    let picks = 0;
    els.decisionBody.walk(function (el) { if (el._classes && el._classes.has('dcpick')) picks++; });
    assert(picks === 30, '30 张候选各占一格');
    // 点第一张 → 加入手牌
    let first = null;
    els.decisionBody.walk(function (el) {
      if (!first && el._classes && el._classes.has('dcpick')) first = el;
    });
    const target = st.players[0].deck[0];
    first.dispatch('click');
    assert(resolved && resolved.uid === target.uid, '点击的卡传回引擎');
    assert(els.decisionOverlay._classes.has('hidden'), '选完弹窗关闭');
  }

  console.log('测试 18b：预见区选择弹窗（终末的拨动 / 终末时刻）');
  {
    const st = UI.state();
    st.phase = 'playing';
    st.active = 0;
    st.winner = null;
    st.players[0].interactive = true;
    st.players[0].hand.length = 0;
    st.players[0].foresight.length = 0;
    const a = E.makeCard('curio_owl'), b = E.makeCard('script_page');
    st.players[0].foresight.push(a, b);
    let resolved = null;
    E.requestForesightChoice(st, 0, {
      count: 1, min: 1,
      prompt: '终末时刻：选择预见区中要加入手牌的卡',
      onResolve: function (picked) { resolved = picked.map(function (c) { return c.uid; }); }
    });
    UI.render();
    assert(!els.decisionOverlay._classes.has('hidden'), '预见区选择弹窗打开');
    const head = els.decisionBody.children.filter(function (c) { return c._classes.has('dchead'); })[0];
    assert(!!head && /预见区/.test(head.innerHTML), '弹窗标明是预见区');
    const picks = [];
    els.decisionBody.walk(function (el) {
      if (el._classes && el._classes.has('dcpick')) picks.push(el);
    });
    assert(picks.length === 2, '列出两张预见区候选');
    const row = els.decisionBody.children.filter(function (c) { return c._classes.has('deckpick'); })[0];
    assert(!!row, '与手牌选择共用 deckpick 网格，不会被压扁');
    picks[1].dispatch('click');
    assert(st.pendingForesightChoice.picked[0] === b.uid, '点选的是玩家指定的那张');
    UI.answerForesightChoice(st.pendingForesightChoice.picked.slice());
    assert(!st.pendingForesightChoice, '确认后清除待选择');
    assert(resolved && resolved.length === 1 && resolved[0] === b.uid, '选择结果传回引擎');
    assert(els.decisionOverlay._classes.has('hidden'), '选完弹窗关闭');
  }

  console.log('测试 18c：灼烧 / 裂伤 / 奥迹 / 弱点修改都有标注');
  {
    const st = UI.state();
    st.players[0].field.length = 0;
    st.players[1].field.length = 0;
    const ally = E.makeCard('neutral_scout');
    ally.burn = 2; ally.wound = 1; ally.arcana = 3;
    st.players[0].field.push(ally);
    st.players[0].leaderBurn = 1;
    st.players[0].leaderWound = 2;
    st.players[0].leaderArcana = 4;
    st.players[0].weaknessTurns = 2;
    st.active = 0;
    st.phase = 'playing';
    UI.hideCardPop();
    UI.render();

    const fel = laneEls('allyLane').filter(function (x) {
      return x._innerHTML.indexOf('灼烧') >= 0;
    })[0];
    assert(!!fel, '场上渲染出带状态的角色');
    assert(/badge burn/.test(fel._innerHTML), '卡面标出灼烧');
    assert(/badge wound/.test(fel._innerHTML), '卡面标出裂伤');
    assert(/badge arcana/.test(fel._innerHTML), '卡面标出奥迹');

    const res = els.allyRes.innerHTML;
    assert(/res burn/.test(res), '牌手区标出灼烧');
    assert(/res wound/.test(res), '牌手区标出裂伤');
    assert(/res arcana/.test(res), '牌手区标出奥迹');
    assert(/res weakness/.test(res), '牌手区标出弱点修改');
    assert(/受到的伤害 \+1/.test(res), '弱点修改写明受到伤害 +1');

    fel.dispatch('click');
    const pop = els.cardPopBody.innerHTML;
    assert(/灼烧/.test(pop) && /减少 1 层/.test(pop), '浮窗展开灼烧说明');
    assert(/裂伤/.test(pop), '浮窗展开裂伤说明');
    assert(/奥迹/.test(pop) && /至少减少 1 层/.test(pop), '浮窗展开奥迹说明');
    UI.hideCardPop();
  }

  console.log('测试 19：竖屏挡板（横版对战要有横屏）');
  {
    win.innerWidth = 390; win.innerHeight = 844;
    UI.updateRotateGate();
    assert(!els.rotateHint._classes.has('hidden'), '竖屏手机弹「请把手机横过来」');
    win.innerWidth = 844; win.innerHeight = 390;
    UI.updateRotateGate();
    assert(els.rotateHint._classes.has('hidden'), '横屏后挡板自动消失');
    win.innerWidth = 390; win.innerHeight = 844;
    UI.updateRotateGate();
    assert(!els.rotateHint._classes.has('hidden'), '转回竖屏再次拦截');
    els.rotateSkip.dispatch('click');
    UI.updateRotateGate();
    assert(els.rotateHint._classes.has('hidden'), '点「仍然竖屏游玩」后不再拦截');
    // 桌面宽窗口不该被拦
    win.innerWidth = 1280; win.innerHeight = 800;
    UI.updateRotateGate();
    assert(els.rotateHint._classes.has('hidden'), '桌面宽窗口不拦');
  }

  console.log('测试 20：联机共享选择只由归属方处理');
  {
    const st = startGameAsPlayerFirst();
    const enemy = 1;
    st.pendingHandChoice = {
      player: enemy,
      cards: [st.players[enemy].hand[0]],
      picked: [], count: 1, min: 1,
      prompt: '对方正在选择'
    };
    UI.render();
    assert(els.decisionOverlay._classes.has('hidden'), '对方的选择不会弹到本地替他点');

    st.pendingHandChoice.player = 0;
    UI.render();
    assert(!els.decisionOverlay._classes.has('hidden'), '归属本地的选择仍正常弹出');

    st.pendingHandChoice = null;
    UI.render();
    assert(els.decisionOverlay._classes.has('hidden'), '选择清除后弹窗收起');

    // PvP 激活时即使轮到“敌方”，本地 AI 也不能代打
    win.PvP = { active: function () { return true; } };
    st.active = 1;
    const logBefore = st.log.length;
    UI.aiStep();
    assert(st.log.length === logBefore, '房间对战激活时 AI 不再接管敌方行动');
    delete win.PvP;
  }

  console.log('测试 21：牌组预设——保存 / 载入 / 删除');
  {
    els.pickA.value = 'scholar';
    els.presetNameInput.value = '我的学者套';
    els.presetSaveBtn.dispatch('click');
    const list = UI.presets();
    assert(list.length === 1 && list[0].name === '我的学者套', '保存当前牌组为预设');
    assert(list[0].faction === 'scholar' && list[0].ids.length === 40,
      '预设记录阵营与完整 40 张牌组');
    assert(!!lsStore['cosmic_deck_presets_v1'], '预设写入 localStorage（刷新后仍在）');

    els.pickA.value = 'train';
    assert(UI.loadPreset(list[0].id) === true, '载入预设成功');
    assert(els.pickA.value === 'scholar', '载入预设会切回该预设的阵营');

    // 编辑器里也能直接存为预设
    els.editDeckBtn.dispatch('click');
    els.deckSavePreset.dispatch('click');
    assert(UI.presets().length === 2, '牌组编辑器里可直接存为预设');

    UI.deletePreset(list[0].id);
    assert(UI.presets().length === 1 && UI.presets()[0].name !== '我的学者套', '删除预设生效');
    els.deckDone.dispatch('click');
  }

  console.log('测试 22：私人房间大厅与玩家 ID');
  {
    const id = UI.myPlayerId();
    assert(/^[A-Z0-9]{6}$/.test(id), '本机玩家 ID 是 6 位固定短码');
    assert(id === UI.myPlayerId(), '玩家 ID 保持稳定');
    UI.setMyPlayerName('阿星');
    assert(UI.myPlayerName() === '阿星', '昵称可自定义');
    assert(els.playerIdBadge.textContent.indexOf('阿星') >= 0 &&
      els.playerIdBadge.textContent.indexOf(id) >= 0, '右上角显示昵称与 ID');

    [0, 1].forEach(function (i) {
      const box = els['lobbySeat' + i];
      box.children = [new El('div'), new El('div'), new El('div'), new El('div')];
    });
    const deck = new Array(40).fill('neutral_scout');
    const room = {
      code: '123456', status: 'ready',
      host_setup: { deck: deck, faction: 'scholar', factionKey: 'scholar', name: '阿星', playerId: id, ready: false },
      guest_setup: { deck: deck, faction: 'ipc', factionKey: 'ipc', name: '朋友', playerId: 'ABCDEF', ready: false }
    };
    win.PvP = {
      mySeat: function () { return 0; },
      getRoom: async function () { return room; }
    };
    UI.openLobby(room);
    await UI.refreshLobby(room);
    assert(!els.roomOverlay._classes.has('hidden'), '进入房间后打开私人房间大厅');
    assert(els.lobbySeat0.children[1].textContent.indexOf(id) >= 0, '大厅显示我的 ID');
    assert(els.lobbySeat1.children[1].textContent.indexOf('ABCDEF') >= 0, '大厅显示对方 ID');
    assert(els.lobbyStartBtn.disabled === true, '双方未准备时开始按钮禁用');

    room.host_setup.ready = true;
    room.guest_setup.ready = true;
    await UI.refreshLobby(room);
    assert(els.lobbyStartBtn.disabled === false, '双方准备后开始按钮可用');
    assert(els.lobbyStatus.textContent === '双方已准备', '大厅提示双方已准备');
    delete win.PvP;
  }

  console.log('测试 23：条件达成的金边提示渲染到卡面');
  {
    const st = startGameAsPlayerFirst();
    st.players[0].hand.length = 0;
    st.players[0].cooperation = 0;
    st.players[0].hand.push(E.makeCard('yunli'));
    UI.render();
    let glow = false;
    els.hand.walk(el => { if (el._classes && el._classes.has('condition-ready')) glow = true; });
    assert(!glow, '协作未达标时卡面没有金边');

    st.players[0].cooperation = 8;
    UI.render();
    glow = false;
    els.hand.walk(el => { if (el._classes && el._classes.has('condition-ready')) glow = true; });
    assert(glow, '协作达标时卡面出现金边微光');
  }

  console.log('\nUI 选择流程测试全部通过（' + passed + ' 项断言）');
}
main().catch(e => { console.error(e.message); process.exit(1); });
