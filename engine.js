/**
 * 影之诗式卡牌对战引擎（显式状态机版）
 *
 * 规则基底：
 *  - 20 血主战者，40 张卡组，同名最多 3 张
 *  - 能量每回合 +1，上限 10，回合开始回满
 *  - 每回合抽 1 张，手牌上限 9；需要抽牌而牌组已空时直接判负
 *    （终末之人是唯一例外：它的「抽光牌组」改为自己获胜）
 *  - 场上最多 5 个随从；从手牌打出的随从当回合不能攻击（迅捷/疾走例外）
 *  - 进化：全局 2 点，先手第 4 回合 / 后手第 3 回合起可用；+1/+1 且当回合可攻击
 *  - 胜利：敌方主战者血量 <= 0
 *
 * 银河学者关键词：
 *  - research：卡牌实例上的研究进度，初始 0，每张卡独立
 *  - 使用法术时，手牌中其他拥有 research 的卡各 +1 研究进度
 *  - 当前打出的法术会先移出手牌，因此它按「打出前」的研究进度结算，不因自身使用而 +1
 *  - 研究进度 >= 3 可解锁法术的强化效果（卡表自行声明）
 *  - advance（进阶）：消耗 1 点进化次数手动进阶一个己方角色，触发进阶效果
 *
 * 引擎内实现的关键词（卡表只写字符串，行为在 engine.js）：
 *  - rush 突袭：入场当回合可攻击敌方角色（但不能打牌手）
 *  - storm 极速：入场当回合就能攻击牌手
 *  - guard 守护 / lifesteal 噬血 / ignoreGuard 无视守护
 *  - poison 死毒：影之诗的「必杀」。交战后无视伤害是否致命，效果破坏交战角色；
 *    双向生效（自己打人 / 被人打都算），但「效果免疫」effectProof 可以挡下
 *  - damageReduce（配 damageReduce:n）减伤 / damageImmune 伤害免疫
 *
 * 标签（traits）体系 —— 引擎本身不认识任何标签，全部由卡表用 getDef(card).traits 自行判定：
 *  【功能标签】会被卡牌效果引用，决定套牌内的部族协同
 *   - 无名客（星穹列车，7 张）：轨道炮按此触发入伤、姬子·启行的燃料追击、开拓同行·裁决的额外 +1/+1
 *   - 石心十人（星际和平公司，5 张）：不良资产清算额外抽牌、资产剥离额外资本、翡翠按此给手牌减费
 *   - 天才（银河学者，2 张）：大黑塔回合末从牌组检索
 *   - 星核猎手（星核猎手，8 张）：与 def.hunter 等价，供该阵营内部判定
 *  【风味标签】目前仅用于呈现与后续扩展，不挂任何规则效果
 *   - 泰坦（那刻夏 / 长夜月 / 昔涟）、无漏净子（长夜月 / 昔涟）
 *   - 云上五骁（景元 / 丹恒·饮月 / 镜流）、帝弓七天将（景元 / 飞霄）
 *   - 龙尊（丹恒·饮月）、剑首（镜流）、威灵（神君 / 飞黄）
 *   - 中立卡的势力归属：家族 / 蓝调旅团 / 丹轮寺 / 假面愚者 / 筑城者 / 巡海游侠 /
 *     虚构史学家 / 博识学会 / 泯灭帮 / 反物质军团 / 纯美骑士团 / 丰饶之民 / 岁阳 / 混沌医师
 *  【结构标签】由引擎/召唤逻辑使用：召唤物
 *
 * 设计约定（写新卡前先读这一段，这些是硬规则，不是建议）：
 *  1. 术语分工
 *     - 「打出效果」= onEnterFromHand（角色/道具）或 onPlay（法术），只在从手牌打出时触发。
 *       召唤、置入战场、变形都不触发。
 *     - 「入场时」  = onEnter，任何方式进入战场都触发（包含召唤、翻开后置场）。
 *     卡面写哪个词，就用哪个钩子，两者必须一一对应，不允许混用。
 *     - 「敌人」= 敌方角色 + 敌方牌手；「敌方角色」只指场上随从，不含牌手、不含道具。
 *       所以「对所有敌人造成 X 点伤害」必须调 damageAllEnemies(..., true)，
 *       写「所有敌方角色」的才是纯角色 AOE。
 *  2. 召唤出的是一张全新卡：FX.summon 内部走 makeCard，攻防回到卡面原始值，
 *     不继承来源卡的任何 buff / 减费 / 标记。
 *  3. 每张牌都是独立实例：费用、减费、研究进度、层数、buff 全部各自计数，绝不共享。
 *     减费一律向下取整（Math.floor），不做四舍五入。
 *  4. 需要抽牌而牌组已空 = 立刻判负（deckout）。这不是伤害，护盾 / 免死 / 致命伤害拦截
 *     都不参与结算。终末之人是唯一例外（winOnDeckOut → 抽空改为自己获胜）。
 *  5. 召唤物联动本体时（如衣匠 ↔ 阿格莱雅），效果写「自己 +1/+1，本体再 +1/+1」，
 *     两个目标都必须是独立实例，不做双向递归触发。
 */

(function (root) {
  'use strict';

  const CARD_DEFS = Object.create(null);
  const MAX_FIELD = 5;
  const HAND_LIMIT = 9;
  const MAX_ENERGY = 10;
  const DECK_SIZE = 40;
  const MAX_COPIES = 3;

  // 黄泉限制只统计「玩家所选阵营以外」的持续伤害牌；中立牌不计，本职业牌也不计。
  // 老调用点没传阵营时按牌组里占比最高的职业推断，保证独立校验仍有合理结果。
  function inferDeckFaction(deckIds) {
    const counts = Object.create(null);
    for (const id of deckIds) {
      const d = CARD_DEFS[id];
      if (!d || !d.faction || d.faction === 'neutral') continue;
      counts[d.faction] = (counts[d.faction] || 0) + 1;
    }
    let best = null;
    let bestCount = 0;
    let tie = false;
    for (const f in counts) {
      if (counts[f] > bestCount) { best = f; bestCount = counts[f]; tie = false; }
      else if (counts[f] === bestCount) tie = true;
    }
    return tie ? null : best;
  }

  // 牌组合法性校验（构筑用）：正好 DECK_SIZE 张、同名不超过 MAX_COPIES 张
  function validateDeck(deckIds, playerFaction) {
    const problems = [];
    if (!Array.isArray(deckIds)) return { ok: false, size: 0, problems: ['牌组数据无效'] };
    const counts = {};
    for (const id of deckIds) {
      if (!CARD_DEFS[id]) { problems.push('未知卡牌: ' + id); continue; }
      if (isToken(CARD_DEFS[id])) {
        problems.push('「' + CARD_DEFS[id].name + '」是衍生牌，不能编入牌组');
      }
      counts[id] = (counts[id] || 0) + 1;
    }
    for (const id in counts) {
      if (counts[id] > MAX_COPIES) {
        problems.push('「' + CARD_DEFS[id].name + '」超过 ' + MAX_COPIES + ' 张');
      }
    }
    if (deckIds.length !== DECK_SIZE) {
      problems.push('牌组必须正好 ' + DECK_SIZE + ' 张，当前 ' + deckIds.length + ' 张');
    }
    // 黄泉携带规则：带她时，玩家阵营以外的持续伤害牌最多 4 张。
    // 中立牌不计，本职业牌也不计；用卡表显式标记 dot: true，避免召唤物施加状态被文本正则漏掉。
    if (deckIds.indexOf('p2_acheron') >= 0) {
      const ownFaction = playerFaction || inferDeckFaction(deckIds);
      const dot = deckIds.filter(function (id) {
        const d = CARD_DEFS[id];
        if (!d || !d.faction || d.faction === 'neutral' || isToken(d)) return false;
        if (ownFaction && d.faction === ownFaction) return false;
        return isDotCard(d);
      });
      if (dot.length > 4) {
        problems.push('携带「虚无的自灭·黄泉」时，玩家阵营以外的持续伤害牌最多 4 张（当前 ' + dot.length + ' 张）');
      }
    }
    return { ok: problems.length === 0, size: deckIds.length, problems: problems };
  }
  const MAX_EVOLVE = 2;
  const RESEARCH_THRESHOLD = 3;
  const CAPTAIN_ID = 'char_004';

  let uidCounter = 0;
  function nextUid() { return ++uidCounter; }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function other(p) { return 1 - p; }

  // 卡牌编号（序号）的派系前缀
  const FACTION_PREFIX = {
    scholar: 'SCH',
    star_train: 'TRN',
    xianzhou: 'XZH',
    memoria: 'MEM',
    ipc: 'IPC',
    starhunter: 'STH',
    neutral: 'NTL'
  };
  const FACTION_NAME = {
    scholar: '银河学者',
    star_train: '星穹列车',
    xianzhou: '仙舟联盟',
    memoria: '流光忆庭',
    ipc: '星际和平公司',
    starhunter: '星核猎手',
    phantom: '幻造',
    neutral: '中立'
  };
  const noCounters = {};

  /**
   * 注册卡牌定义。
   * @param {object|object[]} defs 单张或多张卡
   * @param {string} [faction] 归属派系；卡面自己写了 faction 时不覆盖（中立卡写 'neutral'）
   *
   * 同时给卡牌编号：**没有编号（def.no）的就是衍生牌**，只能由卡牌效果产生，
   * 不能编入牌组。所以衍生牌要显式写 token: true 跳过编号。
   */
  function registerCards(defs, faction) {
    const list = Array.isArray(defs) ? defs : [defs];
    for (const def of list) {
      if (!def || !def.id) throw new Error('卡牌定义缺少 id');
      if (faction && !def.faction) def.faction = faction;
      if (!def.token) {
        const f = faction || def.faction || 'neutral';
        noCounters[f] = (noCounters[f] || 0) + 1;
        def.no = (FACTION_PREFIX[f] || 'GEN') + '-' + String(noCounters[f]).padStart(3, '0');
      }
      CARD_DEFS[def.id] = def;
    }
  }

  // 没有编号 = 衍生牌
  function isToken(def) {
    return !!(def && !def.no);
  }
  // 持续伤害牌：显式标在卡表上，供黄泉构筑限制与组牌器额外栏共用。
  // 包括通过召唤物施加灼烧 / 裂伤 / 奥迹 / 触电 / 震荡的牌。
  function isDotCard(def) {
    return !!(def && def.dot === true);
  }
  function factionLabel(def) {
    if (!def || !def.faction) return '';
    return FACTION_NAME[def.faction] || def.faction;
  }
  function getDef(card) { return CARD_DEFS[card.defId]; }

  // ---------------------------------------------------------------------------
  // 状态构造
  // ---------------------------------------------------------------------------

  function createSide(deckIds, name) {
    return {
      name: name || '',
      leaderHp: 20,
      // 生命上限：默认 20，被「呜呜伯」这类卡削减后回血也不能超过新上限
      leaderMaxHp: 20,
      energy: 0,
      maxEnergy: 0,
      evolveLeft: 0,
      evolveEnabled: false,
      evolvedThisTurn: false,
      turnsTaken: 0,
      fuel: 0,
      cooperation: 0,
      memory: 0,
      capital: 0,
      debt: 0,
      heat: 0,
      shield: 0,
      foresight: [],
      leaderDamageTaken: 0,
      weaknessTurns: 0,
      winOnDeckOut: false,
      leaderShock: 0,
      leaderBurn: 0,
      leaderWound: 0,
      leaderStagger: 0,
      leaderStrongStagger: 0,
      maxEnergyBonus: 0,
      energyPenaltyNextTurn: 0,
      capitalGainAccum: 0,
      debtReduceAccum: 0,
      hollowCone: false,
      leaderArcana: 0,
      leaderDotBonus: 0,
      vanishedCards: [],
      faction: null,
      usedCardIds: [],
      // 翻开时是否逐张询问「结算 / 盖回」。UI 给人类玩家打开，AI 保持 false（自动结算）。
      interactive: false,
      spellsThisTurn: 0,
      deathWard: 0,
      defeatedNameless: [],
      // 本场战斗中离过场的角色（双方都记），供「复现奇迹」等卡检索
      defeated: [],
      deck: deckIds.map(function (id) { return makeCard(id); }),
      hand: [],
      field: [],
      graveyard: [],
      fatigue: 0,
      evolutionsUsed: 0,
      // 延迟召唤队列：[{defId, atTurn}]，atTurn 是「我方第几回合开始时」触发
      delayedSummons: []
    };
  }

  function makeCard(defId) {
    const def = CARD_DEFS[defId];
    if (!def) throw new Error('未知卡牌: ' + defId);
    const card = {
      uid: nextUid(),
      defId: defId,
      research: 0,
      attack: def.attack || 0,
      health: def.health || 0,
      maxHealth: def.health || 0,
      keywords: (def.keywords || []).slice(),
      canAttack: false,
      enteredThisTurn: false,
      // 入场时的回合序号：本回合入场的角色不能攻击牌手（见 attack 里的突袭/突进规则）
      enteredTurn: -1,
      evolved: false,
      costMod: 0,
      extraCostMod: {},
      zeroCostRule: false,
      freePlay: false,
      duration: def.duration || 0,
      stealth: false,
      hasAttackedEver: false,
      attackedThisTurn: false,
      attackCountWhilePresent: 0,
      ignoreGuard: !!def.ignoreGuard,
      untargetable: !!def.untargetable,
      effectProof: !!def.effectProof,
      damageImmune: !!def.damageImmune,
      unattackable: !!def.unattackable,
      cannotAttack: !!def.cannotAttack,
      canPayWithMemory: !!def.canPayWithMemory,
      leaderBonusDamage: 0,
      // 减伤数值：卡表用 keywords:['damageReduce'] + damageReduce:n 声明，
      // 必须复制到实例上，否则 damage() 里 dealt - undefined 会得到 NaN 并把血量写坏。
      damageReduce: def.damageReduce || 0,
      tempAttackBonus: 0,
      arcana: 0,
      dotBonus: 0,
      duetPartnerUid: null,
      extraAttacks: 0,
      attacksUsedThisTurn: 0,
      aesthetics: false,
      returned: false,
      noForesight: !!def.noForesight,
      noLeaderAttack: false,
      shock: 0,
      burn: 0,
      // 灼烧 / 裂伤 / 触电：回合开始 1 点伤害、层数 -1（三者都是负面状态）
      wound: 0,
      // 震荡 / 强烈震荡（卡包二）：两层震荡转为强烈震荡，持续一回合
      stagger: 0,
      strongStagger: 0,
      tokens: []
    };
    return card;
  }

  function createGame(deckA, deckB, opts) {
    opts = opts || {};
    const sideA = createSide(deckA, opts.nameA);
    const sideB = createSide(deckB, opts.nameB);
    sideA.faction = opts.factionA || null;
    sideB.faction = opts.factionB || null;
    const state = {
      players: [sideA, sideB],
      turn: 0,
      active: 0,
      firstPlayer: 0,
      phase: 'mulligan',
      winner: null,
      log: [],
      pending: null,
      // 翻开牌组时若需要玩家逐张决定，就挂在这里；UI 读它弹窗，再调 resolvePendingReveal
      pendingReveal: null,
      // 「翻 N 张选 1 张」待选（神启石镜等）；UI 读它弹三选一
      pendingPick: null,
      // 能力中途要求玩家从手牌选若干张（康士坦丝）；UI 读它弹窗，再调 resolveHandChoice
      pendingHandChoice: null,
      // 从牌组选牌（未送达的神谕）；UI 读它弹窗，再调 resolveDeckChoice
      pendingDeckChoice: null,
      // 等翻开队列走完后才执行的续行（如银狼「翻两张再找 lv999」）
      revealCont: [],
      listeners: opts.listeners || {}
    };
    return state;
  }

  // ---------------------------------------------------------------------------
  // 事件与日志
  // ---------------------------------------------------------------------------

  function emit(state, type, payload) {
    state.log.push(Object.assign({ turn: state.turn, type: type }, payload || {}));
    const fn = state.listeners[type];
    if (typeof fn === 'function') fn(state, payload || {});
  }

  function notify(state, text, player) {
    emit(state, 'message', { text: text, player: player });
  }

  // 「由于其他卡牌效果加入手牌时」统一入口。
  // 以前只有 FX.addToHand 会调用 onAddedToHand，检索/翻选/复制/牌底抽牌
  // 这些同样是「被效果放进手牌」的路径却直接 push，导致海瑟音这类卡在
  // 被检索出来时身材没加。普通抽牌（drawCards）仍然不走这里。
  function notifyAddedToHand(state, player, card, source) {
    if (!card) return;
    const def = getDef(card);
    if (def && typeof def.onAddedToHand === 'function') {
      def.onAddedToHand(state, player, card, source);
    }
  }

  // 给「施放者手牌中监听负面状态的卡」（卡包二·黄泉）发通知。
  // target 为 null 表示挂在牌手身上的状态。
  // 规则：按「每次附加行为」计，不按层数、也不按被附着的单位个数。
  // 多目标效果用 withNegativeStatusBatch 包起来，整批只发一次通知。
  function notifyNegativeStatusNow(state, sourcePlayer, target, targetPlayer) {
    for (const card of state.players[sourcePlayer].hand.slice()) {
      if (typeof card.onNegativeStatus === 'function') {
        card.onNegativeStatus(state, sourcePlayer, card, target, targetPlayer);
      } else {
        const d = getDef(card);
        if (d && typeof d.onNegativeStatus === 'function') {
          d.onNegativeStatus(state, sourcePlayer, card, target, targetPlayer);
        }
      }
    }
    emit(state, 'negativeStatus', {
      player: sourcePlayer, targetPlayer: targetPlayer,
      uid: target ? target.uid : null, defId: target ? target.defId : null
    });
  }

  function notifyNegativeStatus(state, sourcePlayer, target, targetPlayer) {
    const batch = state._negStatusBatch;
    if (!batch) {
      notifyNegativeStatusNow(state, sourcePlayer, target, targetPlayer);
      return;
    }
    // 同一批里同一施放者只记一次；目标信息与首个被附着的单位一致即可。
    if (!Object.prototype.hasOwnProperty.call(batch.sources, sourcePlayer)) {
      batch.sources[sourcePlayer] = { target: target, targetPlayer: targetPlayer };
    }
  }

  function beginNegativeStatusBatch(state) {
    let batch = state._negStatusBatch;
    if (!batch) {
      batch = state._negStatusBatch = { depth: 0, sources: Object.create(null) };
    }
    batch.depth += 1;
  }

  function endNegativeStatusBatch(state) {
    const batch = state._negStatusBatch;
    if (!batch) return;
    batch.depth -= 1;
    if (batch.depth > 0) return;
    state._negStatusBatch = null;
    for (const key in batch.sources) {
      const info = batch.sources[key];
      notifyNegativeStatusNow(state, Number(key), info.target, info.targetPlayer);
    }
  }

  function withNegativeStatusBatch(state, fn) {
    beginNegativeStatusBatch(state);
    try {
      return fn();
    } finally {
      endNegativeStatusBatch(state);
    }
  }

  // ---------------------------------------------------------------------------
  // 查询辅助
  // ---------------------------------------------------------------------------

  function findCard(state, uid) {
    for (let p = 0; p < 2; p++) {
      const side = state.players[p];
      const inHand = side.hand.findIndex(function (c) { return c.uid === uid; });
      if (inHand >= 0) return { player: p, zone: 'hand', index: inHand, card: side.hand[inHand] };
      const inField = side.field.findIndex(function (c) { return c.uid === uid; });
      if (inField >= 0) return { player: p, zone: 'field', index: inField, card: side.field[inField] };
    }
    return null;
  }

  function hasKeyword(card, kw) { return card.keywords.indexOf(kw) >= 0; }
  function isResearchCard(card) { return hasKeyword(card, 'research'); }

  function effectiveCost(card, player) {
    const def = getDef(card);
    let cost = (def.cost || 0) + (card.costMod || 0);
    if (card.zeroRule && card.research > 3) cost -= 1;
    for (const key in card.extraCostMod) {
      if (card.extraCostMod[key] && card.extraCostMod[key].active) {
        cost += card.extraCostMod[key].amount;
      }
    }
    if (def.costRule) cost = def.costRule(currentState, player, card);
    // 真理医生进阶赋予「零分！」的规则：研究进度大于 3 时费用直接变为 0
    if (card.zeroCostRule && card.research > 3) cost = 0;
    // 上限放到 999：黑域的帝王卡面写的是 999 费，压到 99 会让卡面与角标对不上。
    return clamp(cost, 0, 999);
  }

  // costRule 需要 state；由 beginGame/startTurn 绑定当前对局
  let currentState = null;
  function bindState(state) {
    currentState = state;
    // uidCounter 是模块级全局计数器，PvP 覆盖远端状态 / 读档后必须抬到现有卡的最大 uid，
    // 否则新生成的卡（如饮月给的云吟术）会和远端已有卡 uid 撞车：
    // 浮窗按 uid 定位到别的卡，显示别的牌效，点击也操作错对象。
    if (!state || !state.players) return;
    const zones = ['deck', 'hand', 'field', 'graveyard', 'foresight'];
    for (const side of state.players) {
      for (const zone of zones) {
        const arr = side[zone];
        if (!arr || !arr.length) continue;
        for (const c of arr) {
          if (c && typeof c.uid === 'number' && c.uid > uidCounter) uidCounter = c.uid;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 条件达成提示：UI 用它给卡面画金边微光，免得玩家自己心算研究 / 协作阈值。
  // 卡牌可以用 condition 显式声明（函数或对象），否则从卡面文字自动解析阈值。
  // ---------------------------------------------------------------------------
  function conditionOf(def) {
    if (!def) return null;
    if (def.condition !== undefined) return def.condition;
    if (Object.prototype.hasOwnProperty.call(def, '_conditionParsed')) return def._conditionParsed;
    const text = def.text || '';
    let cond = null;
    let m = text.match(/研究(?:进度)?(?:不小于|不低于|大于等于|不少于|≥|>=)\s*(\d+)/);
    if (m) cond = Object.assign({}, cond, { research: Number(m[1]) });
    m = text.match(/研究(?:进度)?大于\s*(\d+)/);
    if (m) cond = Object.assign({}, cond, { research: Number(m[1]) + 1 });
    m = text.match(/协作(?:数)?(?:不小于|不低于|不少于|大于等于|≥|>=)\s*(\d+)/);
    if (m) cond = Object.assign({}, cond, { coop: Number(m[1]) });
    def._conditionParsed = cond;
    return cond;
  }

  /**
   * 这张牌当前是否已经能吃到额外收益。对象条件里每一条都要满足；
   * 一条都没有声明时返回 false（没有可提示的门槛）。
   */
  function conditionReady(state, player, card) {
    if (!state || !card || !state.players[player]) return false;
    const c = conditionOf(getDef(card));
    if (!c) return false;
    if (typeof c === 'function') return !!c(state, player, card);
    const side = state.players[player];
    let any = false;
    if (typeof c.research === 'number') {
      if ((card.research || 0) < c.research) return false;
      any = true;
    }
    if (typeof c.coop === 'number') {
      if ((side.cooperation || 0) < c.coop) return false;
      any = true;
    }
    if (typeof c.foresight === 'number') {
      if (side.foresight.length <= c.foresight) return false;
      any = true;
    }
    if (typeof c.leaderHp === 'number') {
      if (side.leaderHp < c.leaderHp) return false;
      any = true;
    }
    if (typeof c.handSameCost === 'number') {
      const tally = Object.create(null);
      side.hand.forEach(function (h) {
        if (h.uid === card.uid) return;
        const k = getDef(h).cost || 0;
        tally[k] = (tally[k] || 0) + 1;
      });
      const ok = Object.keys(tally).some(function (k) { return tally[k] >= c.handSameCost; });
      if (!ok) return false;
      any = true;
    }
    return any;
  }

  function hasGuard(state, player) {
    return state.players[player].field.some(function (c) { return hasKeyword(c, 'guard'); });
  }

  // ---------------------------------------------------------------------------
  // 研究进度
  // ---------------------------------------------------------------------------

  function addResearch(state, card, amount) {
    if (!card || !isResearchCard(card)) return;
    card.research += amount;
    emit(state, 'research', { uid: card.uid, value: card.research, amount: amount });
  }

  function addResearchToHand(state, player, amount) {
    const hand = state.players[player].hand;
    for (const card of hand) addResearch(state, card, amount);
    // 手牌已满时新增研究与已有卡同步，不额外抽牌
  }

  // ---------------------------------------------------------------------------
  // 开拓燃料（星穹列车阵营资源）
  // ---------------------------------------------------------------------------

  function gainFuel(state, player, amount, reason) {
    const side = state.players[player];
    side.fuel += amount;
    emit(state, 'fuelGain', { player: player, amount: amount, total: side.fuel, reason: reason });
    return side.fuel;
  }

  // 消耗燃料：先扣费，再结算「每当消耗开拓燃料时」的全局钩子
  // 钩子来源：场上的瓦尔特·杨(+1/+1)、手牌中的遥远地平线的长音(费用减少)
  function spendFuel(state, player, amount, reason) {
    const side = state.players[player];
    if (side.fuel < amount) return false;
    side.fuel -= amount;
    emit(state, 'fuelSpend', { player: player, amount: amount, total: side.fuel, reason: reason });

    for (const card of side.field.slice()) {
      const def = getDef(card);
      if (def.onFuelSpentOnField) def.onFuelSpentOnField(state, player, card, amount);
    }
    for (const card of side.hand.slice()) {
      const def = getDef(card);
      if (def.onFuelSpentInHand) def.onFuelSpentInHand(state, player, card, amount);
    }
    return true;
  }

  function hasFuel(state, player, amount) {
    return state.players[player].fuel >= amount;
  }

  // ---------------------------------------------------------------------------
  // 忆质（流光忆庭阵营资源，累积在「空光锥」上）
  // ---------------------------------------------------------------------------

  function gainMemory(state, player, amount, reason) {
    const side = state.players[player];
    side.memory += amount;
    emit(state, 'memoryGain', { player: player, amount: amount, total: side.memory, reason: reason });
    // 「累积忆质时，减少等量费用」类手牌效果
    for (const card of side.hand.slice()) {
      const def = getDef(card);
      if (def.onMemoryGainInHand) def.onMemoryGainInHand(state, player, card, amount);
    }
    return side.memory;
  }

  function spendMemory(state, player, amount, reason, triggerHooks) {
    const side = state.players[player];
    if (side.memory < amount) return false;
    side.memory -= amount;
    emit(state, 'memorySpend', { player: player, amount: amount, total: side.memory, reason: reason });
    // 手牌中的「消耗忆质时」效果只响应原始消耗。
    // 若效果自身再次扣忆质（如昔涟的额外减少），必须传 triggerHooks=false，
    // 否则会无限递归触发。
    if (triggerHooks === false) return true;
    for (const card of side.hand.slice()) {
      const def = getDef(card);
      if (def.onMemorySpendInHand) def.onMemorySpendInHand(state, player, card, amount);
    }
    return true;
  }

  function hasMemory(state, player, amount) {
    return state.players[player].memory >= amount;
  }

  // ---------------------------------------------------------------------------
  // 预见区与翻开（星核猎手）
  // ---------------------------------------------------------------------------

  function addToForesight(state, player, card, resolveReveal) {
    const side = state.players[player];
    if (card.noForesight) return false;
    // 从弃牌堆移出，避免同一张卡同时存在于两个区域
    const g = side.graveyard.indexOf(card);
    if (g >= 0) side.graveyard.splice(g, 1);
    // 手牌 / 场上的卡进入预见区必须真正离开原区域，不能两边同时存在
    const h = side.hand.indexOf(card);
    if (h >= 0) side.hand.splice(h, 1);
    const f = side.field.indexOf(card);
    if (f >= 0) side.field.splice(f, 1);
    side.foresight.push(card);
    emit(state, 'foresight', { player: player, uid: card.uid, defId: card.defId, total: side.foresight.length });
    const def = getDef(card);
    // 幻造：「进入预见区时改为免费自动使用」，不留在预见区
    if (def.autoPlayOnForesight && !card.autoPlayed) {
      card.autoPlayed = true;
      const idx = side.foresight.indexOf(card);
      if (idx >= 0) side.foresight.splice(idx, 1);
      if (!autoPlayFromForesight(state, player, card)) {
        if (side.foresight.indexOf(card) < 0) side.foresight.push(card);
        return false;
      }
      emit(state, 'autoForesightPlay', { player: player, uid: card.uid, defId: card.defId });
      return false;
    }
    // 加入预见区必须结算其「被翻开时」能力
    if (resolveReveal !== false) {
      if (def.onReveal) {
        const result = def.onReveal(state, player, card);
        // 卡牌自行处理了去向（如银狼洗回牌组）
        if (result === false) {
          const idx = side.foresight.indexOf(card);
          if (idx >= 0) side.foresight.splice(idx, 1);
          return false;
        }
      }
    }
    return true;
  }

  function removeFromForesight(state, player, card) {
    const side = state.players[player];
    const idx = side.foresight.findIndex(function (c) { return c.uid === card.uid; });
    if (idx < 0) return false;
    side.foresight.splice(idx, 1);
    return true;
  }

  // 翻开牌组顶部若干张：
  //  - mode 'auto'   ：直接结算（AI、测试、不想打断节奏时）
  //  - mode 'use'    ：强制结算「被翻开时」能力并进入预见区
  //  - mode 'return' ：强制盖回
  //  - 玩家（side.interactive === true）且没显式指定 mode 时逐张询问：
  //    把这张牌挂到 state.pendingReveal 后立刻返回，由 UI 调 resolvePendingReveal
  //    决定「结算 / 盖回」，再接着翻剩下的。整批走完才触发 afterReveal 的续行。
  //  - 盖回的牌标记 returned，之后翻开会自动跳过它、改翻下一张
  function revealTop(state, player, count, opts) {
    opts = opts || {};
    const side = state.players[player];
    const mode = opts.mode || (side.interactive ? 'ask' : 'auto');
    const revealed = [];
    for (let i = 0; i < count; i++) {
      const idx = side.deck.findIndex(function (c) { return !c.returned; });
      if (idx < 0) break;
      const card = side.deck[idx];
      const def = getDef(card);

      if (mode === 'ask') {
        state.pendingReveal = {
          player: player,
          card: card,
          uid: card.uid,
          defId: card.defId,
          // 这一批还剩几张要翻（本次问答结束后继续）
          remaining: count - i - 1,
          hasReveal: typeof def.onReveal === 'function',
          prompt: opts.prompt || ''
        };
        emit(state, 'revealAsk', {
          player: player, uid: card.uid, defId: card.defId,
          hasReveal: state.pendingReveal.hasReveal
        });
        return revealed;
      }

      const use = mode !== 'return';
      if (!use) {
        // 盖回：留在牌库顶，之后翻开跳过
        card.returned = true;
        emit(state, 'revealReturn', { player: player, uid: card.uid, defId: card.defId });
        continue;
      }

      resolveOneReveal(state, player, idx, card);
      revealed.push(card);
    }
    finishRevealQueue(state, player);
    return revealed;
  }

  // 结算「已经决定要翻开」的这一张：从牌组拿走 → 走被翻开时能力 → 进预见区
  function resolveOneReveal(state, player, deckIndex, card) {
    const side = state.players[player];
    side.deck.splice(deckIndex, 1);
    emit(state, 'reveal', { player: player, uid: card.uid, defId: card.defId });
    // 「任意牌被翻开时」观察钩子（卡包二·末日幻影：持续回合 -1）
    for (let p = 0; p < 2; p++) {
      for (const watcher of state.players[p].field.slice()) {
        const wdef = getDef(watcher);
        if (typeof wdef.onAnyReveal === 'function') {
          wdef.onAnyReveal(state, p, watcher, player, card);
        }
      }
    }
    const def = getDef(card);
    let result;
    if (typeof def.onReveal === 'function') result = def.onReveal(state, player, card);
    // 卡牌自行处理去向时不再重复处理
    if (result === false) return false;
    if (!card.noForesight) {
      addToForesight(state, player, card, false);
    } else if (side.hand.length < HAND_LIMIT) {
      side.hand.push(card);
      notifyAddedToHand(state, player, card, 'reveal');
    } else {
      side.graveyard.push(card);
      emit(state, 'burn', { player: player, defId: card.defId, reason: 'handFull' });
    }
    return true;
  }

  /**
   * 玩家对「翻开 / 盖回」做出选择。
   * @param {boolean} use true = 结算被翻开时能力并进入预见区；false = 盖回牌组顶
   */
  function resolvePendingReveal(state, use) {
    const pr = state.pendingReveal;
    if (!pr) return null;
    state.pendingReveal = null;
    const player = pr.player;
    const side = state.players[player];

    const idx = side.deck.findIndex(function (c) { return c.uid === pr.card.uid; });
    if (idx < 0) {
      // 牌已经不在了（被别的效果拿走），只把剩下的翻完
      if (pr.remaining > 0) revealTop(state, player, pr.remaining, { mode: 'ask' });
      else finishRevealQueue(state, player);
      return pr;
    }

    if (!use) {
      pr.card.returned = true;
      emit(state, 'revealReturn', { player: player, uid: pr.card.uid, defId: pr.card.defId });
    } else {
      resolveOneReveal(state, player, idx, pr.card);
    }

    if (pr.remaining > 0) {
      if (state.pendingReveal) {
        // 这张牌自己的「被翻开时」又开了一批翻开（终末之人 → 翻三张）。
        // 内层先问，问完再回来继续我们欠的这几张，所以把欠的张数挂到内层头上。
        state.pendingReveal.remaining += pr.remaining;
      } else {
        revealTop(state, player, pr.remaining, { mode: 'ask' });
      }
    } else if (!state.pendingReveal) {
      finishRevealQueue(state, player);
    }
    return pr;
  }

  /**
   * 让一段逻辑等「翻开队列全部走完」后再执行。
   * 需要它是因为翻开可能被玩家打断（pendingReveal），
   * 而有些卡（银狼、终末之人）翻开完立刻要读预见区数量。
   */
  function afterReveal(state, player, fn) {
    if (typeof fn !== 'function') return;
    if (state.pendingReveal && state.pendingReveal.player === player) {
      state.revealCont = state.revealCont || [];
      state.revealCont.push(fn);
      return;
    }
    fn();
  }

  function finishRevealQueue(state, player) {
    if (state.pendingReveal) return;
    const q = state.revealCont;
    if (!q || !q.length) return;
    state.revealCont = [];
    for (const fn of q) {
      try { fn(); } catch (e) { /* 续行失败不该拖垮整局 */ }
    }
  }

  // ---------------------------------------------------------------------------
  // 「翻 N 张选 1 张」（神启石镜这类）
  // ---------------------------------------------------------------------------

  function putPickedToHand(state, player, card) {
    const side = state.players[player];
    if (side.hand.length < HAND_LIMIT) {
      side.hand.push(card);
      notifyAddedToHand(state, player, card, 'pick');
    } else {
      side.graveyard.push(card);
      emit(state, 'burn', { player: player, defId: card.defId, reason: 'handFull' });
    }
  }

  /** 玩家从待选的三张里点了一张；其余按牌组底部的顺序塞回去 */
  function resolvePendingPick(state, uid) {
    const pp = state.pendingPick;
    if (!pp) return null;
    state.pendingPick = null;
    const side = state.players[pp.player];
    const idx = pp.cards.findIndex(function (c) { return c.uid === uid; });
    // 没选到合法项（或点了取消）时退回第一张，别让牌凭空消失
    const pick = idx >= 0 ? pp.cards[idx] : pp.cards[0];
    for (const c of pp.cards) {
      if (c === pick) continue;
      side.deck.push(c);
    }
    putPickedToHand(state, pp.player, pick);
    emit(state, 'pickTop', {
      player: pp.player, defId: pick.defId, offered: pp.cards.length,
      rest: pp.cards.length - 1
    });
    return pick;
  }

  // ---------------------------------------------------------------------------
  // 能力中途的手牌选择（康士坦丝这类「入场/被翻开时：选择手牌」）
  // 玩家交互时挂 state.pendingHandChoice 等 UI 回答；AI / 测试直接取前几张。
  // ---------------------------------------------------------------------------

  function requestHandChoice(state, player, opts) {
    opts = opts || {};
    const side = state.players[player];
    // opts.filter 可以排除「刚从预见区换进手牌、不能再换回去」的那张
    const pool = (opts.cards || side.hand).filter(function (c) {
      return !opts.filter || opts.filter(c);
    });
    const count = Math.min(opts.count === undefined ? 1 : opts.count, pool.length);
    const done = typeof opts.onResolve === 'function' ? opts.onResolve : function () {};
    if (count <= 0) { done([]); return null; }
    if (!side.interactive) {
      done(pool.slice(0, count));
      return null;
    }
    state.pendingHandChoice = {
      player: player,
      count: count,
      min: opts.min === undefined ? count : Math.min(opts.min, count),
      prompt: opts.prompt || '选择手牌',
      cards: pool.slice(),
      picked: [],
      onResolve: done
    };
    emit(state, 'handChoiceAsk', {
      player: player, count: count, min: state.pendingHandChoice.min,
      prompt: state.pendingHandChoice.prompt
    });
    return state.pendingHandChoice;
  }

  function resolveHandChoice(state, uids) {
    const ph = state.pendingHandChoice;
    if (!ph) return null;
    state.pendingHandChoice = null;
    const wanted = Array.isArray(uids) ? uids.map(Number) : [];
    const picked = [];
    for (const u of wanted) {
      const c = ph.cards.find(function (x) { return x.uid === u; });
      if (c && picked.indexOf(c) < 0) picked.push(c);
    }
    if (picked.length < ph.min) {
      emit(state, 'handChoiceCancel', { player: ph.player });
      return ph;
    }
    emit(state, 'handChoice', {
      player: ph.player, uids: picked.map(function (c) { return c.uid; })
    });
    ph.onResolve(picked);
    return ph;
  }

  /**
   * 从预见区里选最多 N 张（终末的拨动 / 终末时刻这类「预见区 ↔ 手牌」交换）。
   * 和手牌选择共用一套弹窗样式，但候选池是 foresight，交换不触发「被翻开时」。
   * non-interactive（AI / 测试）直接取前 N 张，不阻塞。
   */
  function requestForesightChoice(state, player, opts) {
    opts = opts || {};
    const side = state.players[player];
    const pool = side.foresight.slice();
    const done = typeof opts.onResolve === 'function' ? opts.onResolve : function () {};
    const count = Math.min(opts.count === undefined ? 1 : opts.count, pool.length);
    if (count <= 0) { done([]); return null; }
    if (!side.interactive) { done(pool.slice(0, count)); return null; }
    state.pendingForesightChoice = {
      player: player,
      count: count,
      min: opts.min === undefined ? count : Math.min(opts.min, count),
      prompt: opts.prompt || '选择预见区的牌',
      cards: pool,
      picked: [],
      onResolve: done
    };
    emit(state, 'foresightChoiceAsk', {
      player: player, count: state.pendingForesightChoice.count,
      min: state.pendingForesightChoice.min,
      prompt: state.pendingForesightChoice.prompt
    });
    return state.pendingForesightChoice;
  }

  function resolveForesightChoice(state, uids) {
    const pf = state.pendingForesightChoice;
    if (!pf) return null;
    state.pendingForesightChoice = null;
    const wanted = Array.isArray(uids) ? uids.map(Number) : [];
    const picked = [];
    for (const u of wanted) {
      const c = pf.cards.find(function (x) { return x.uid === u; });
      if (c && picked.indexOf(c) < 0) picked.push(c);
    }
    if (picked.length < pf.min) {
      emit(state, 'foresightChoiceCancel', { player: pf.player });
      return pf;
    }
    emit(state, 'foresightChoice', {
      player: pf.player, uids: picked.map(function (c) { return c.uid; })
    });
    pf.onResolve(picked);
    return pf;
  }

  /**
   * 从牌组里选一张（未送达的神谕：把指定的一张置于牌库顶）。
   * opts: { filter(def, card), prompt, onResolve(card | null) }
   * 非交互（AI）时直接取第一张符合条件的，不阻塞对局。
   */
  function requestDeckChoice(state, player, opts) {
    opts = opts || {};
    const side = state.players[player];
    const pool = side.deck.filter(function (c) {
      return !opts.filter || opts.filter(getDef(c), c);
    });
    const done = typeof opts.onResolve === 'function' ? opts.onResolve : function () {};
    if (pool.length === 0) { done(null); return null; }
    if (!side.interactive) { done(pool[0]); return null; }
    state.pendingDeckChoice = {
      player: player,
      prompt: opts.prompt || '从牌组中选择一张',
      cards: pool.slice(),
      onResolve: done
    };
    emit(state, 'deckChoiceAsk', {
      player: player, prompt: state.pendingDeckChoice.prompt, count: pool.length
    });
    return state.pendingDeckChoice;
  }

  function resolveDeckChoice(state, uid) {
    const ph = state.pendingDeckChoice;
    if (!ph) return null;
    const card = ph.cards.find(function (c) { return c.uid === uid; });
    if (!card) return null;
    state.pendingDeckChoice = null;
    emit(state, 'deckChoice', { player: ph.player, uid: card.uid, defId: card.defId });
    ph.onResolve(card);
    return card;
  }

  // 触电 / 灼烧 / 裂伤：都是固定 1 点伤害、层数 -1（三者同为负面状态）。
  function tickAilments(state, player) {
    const side = state.players[player];
    for (const card of side.field.slice()) {
      if (card.shock > 0) {
        card.shock -= 1;
        damage(state, player, player, card, 1);
      }
      if (card.health > 0 && card.burn > 0) {
        card.burn -= 1;
        damage(state, player, player, card, 1);
      }
      if (card.health > 0 && card.wound > 0) {
        card.wound -= 1;
        damage(state, player, player, card, 1);
      }
    }
    if (side.leaderShock > 0) {
      side.leaderShock -= 1;
      damage(state, player, player, null, 1);
    }
    if (side.leaderBurn > 0) {
      side.leaderBurn -= 1;
      damage(state, player, player, null, 1);
    }
    if (side.leaderWound > 0) {
      side.leaderWound -= 1;
      damage(state, player, player, null, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // 资本 / 负债 / 热意 / 护盾（星际和平公司）
  // ---------------------------------------------------------------------------

  // 获得资本：回复等量血量，并触发「获得资本」钩子
  function gainCapital(state, player, amount, reason) {
    if (amount <= 0) return state.players[player].capital;
    const side = state.players[player];
    side.capital += amount;
    healLeader(state, player, amount);
    emit(state, 'capitalGain', { player: player, amount: amount, total: side.capital, reason: reason });
    for (const card of side.field.slice()) {
      const def = getDef(card);
      if (def.onCapitalGain) def.onCapitalGain(state, player, card, amount);
    }
    return side.capital;
  }

  // 获得负债：受到等量伤害
  function gainDebt(state, player, amount, reason, opts) {
    if (amount <= 0) return state.players[player].debt;
    const side = state.players[player];
    side.debt += amount;
    emit(state, 'debtGain', { player: player, amount: amount, total: side.debt, reason: reason });
    // 默认「获得负债时受到等量伤害」；卡面自己已经写了伤害的牌传 noDamage，
    // 避免负债机制 + 卡牌效果各扣一次血。
    if (!(opts && opts.noDamage)) damage(state, player, player, null, amount);
    for (const card of side.field.slice()) {
      const def = getDef(card);
      if (def.onDebtGain) def.onDebtGain(state, player, card, amount);
    }
    return side.debt;
  }

  // 消除负债（只有卡牌效果能消除）
  function reduceDebt(state, player, amount, reason) {
    const side = state.players[player];
    const removed = Math.min(side.debt, amount);
    side.debt -= removed;
    emit(state, 'debtReduce', { player: player, amount: removed, total: side.debt, reason: reason });
    for (const card of side.field.slice()) {
      const def = getDef(card);
      if (def.onDebtReduce) def.onDebtReduce(state, player, card, removed);
    }
    return removed;
  }

  // 消耗资本：不足部分转化为等量负债
  function spendCapital(state, player, amount, reason) {
    const side = state.players[player];
    if (amount <= 0) return true;
    if (side.capital >= amount) {
      side.capital -= amount;
      emit(state, 'capitalSpend', { player: player, amount: amount, total: side.capital, reason: reason });
      return true;
    }
    const shortfall = amount - side.capital;
    const used = side.capital;
    side.capital = 0;
    emit(state, 'capitalSpend', { player: player, amount: used, total: 0, reason: reason });
    gainDebt(state, player, shortfall, 'shortfall:' + reason);
    return true;
  }

  function gainHeat(state, player, amount, reason) {
    const side = state.players[player];
    side.heat += amount;
    emit(state, 'heatGain', { player: player, amount: amount, total: side.heat, reason: reason });
    return side.heat;
  }

  function spendHeat(state, player, amount, reason) {
    const side = state.players[player];
    if (side.heat < amount) return false;
    side.heat -= amount;
    emit(state, 'heatSpend', { player: player, amount: amount, total: side.heat, reason: reason });
    return true;
  }

  function gainShield(state, player, amount) {
    const side = state.players[player];
    side.shield += amount;
    emit(state, 'shield', { player: player, amount: amount, total: side.shield });
    return side.shield;
  }

  // 「费用上限 +N」：当场把上限抬起来（否则要等到本来就顶到 10 的回合才看得出来），
  // 但**只抬上限，不回复当前费用**——回费是卡牌自己的效果（如复制金币的回合开始 +2），
  // 不能由「上限提高」顺带送出来。
  function raiseMaxEnergy(state, player, amount, reason) {
    const side = state.players[player];
    side.maxEnergyBonus += amount;
    const cap = MAX_ENERGY + side.maxEnergyBonus;
    side.maxEnergy = Math.min(cap, side.maxEnergy + amount);
    emit(state, 'maxEnergy', {
      player: player,
      amount: amount,
      bonus: side.maxEnergyBonus,
      maxEnergy: side.maxEnergy,
      reason: reason
    });
    return side.maxEnergyBonus;
  }

  // 手牌消失：不计入「破坏」，会触发空光锥与「消失时」效果
  function vanishHandCard(state, player, card, reason) {
    const side = state.players[player];
    const idx = side.hand.findIndex(function (c) { return c.uid === card.uid; });
    if (idx < 0) return false;
    // 手牌中的「无法被效果消失」：任何来源的手牌消失效果都跳过这张牌。
    const def = getDef(card);
    if (def.noVanishInHand) return false;
    side.hand.splice(idx, 1);
    side.graveyard.push(card);
    side.vanishedCards.push(card.defId);
    emit(state, 'vanish', { player: player, uid: card.uid, defId: card.defId, reason: reason });

    // 空光锥：我方手牌消失时累积等量忆质
    if (side.hollowCone) gainMemory(state, player, 1, 'hollowCone:vanish');

    if (def.onVanish) def.onVanish(state, player, card);
    // 大丽花进阶：手牌获得「消失时对敌方牌手造成1点伤害」
    if (card.vanishPing) damage(state, player, other(player), null, 1);
    for (const other of side.hand.slice()) {
      const odef = getDef(other);
      if (odef.onHandVanish) odef.onHandVanish(state, player, other, card);
    }
    for (const watcher of side.field.slice()) {
      const wdef = getDef(watcher);
      if (wdef.onHandVanish) wdef.onHandVanish(state, player, watcher, card);
    }
    return true;
  }

  // 奥迹：回合开始每层造成 1 点伤害，然后层数减半（向下取整，且至少减少 1 层）
  function halveArcana(stacks) {
    return Math.max(0, Math.min(Math.floor(stacks / 2), stacks - 1));
  }
  function tickArcana(state, player) {
    const side = state.players[player];
    for (const card of side.field.slice()) {
      if (card.arcana > 0) {
        const dmg = card.arcana + (card.dotBonus || 0);
        const stacks = card.arcana;
        card.arcana = halveArcana(stacks);
        damage(state, player, player, card, dmg);
        emit(state, 'arcana', { player: player, uid: card.uid, damage: dmg, left: card.arcana, was: stacks });
      }
    }
    if (side.leaderArcana > 0) {
      const dmg = side.leaderArcana + (side.leaderDotBonus || 0);
      const stacks = side.leaderArcana;
      side.leaderArcana = halveArcana(stacks);
      damage(state, player, player, null, dmg);
      emit(state, 'arcana', { player: player, leader: true, damage: dmg, left: side.leaderArcana, was: stacks });
    }
  }

  // 阵营能力：使用卡牌时，若这张卡是本次对战中第一次被使用，
  //          则获得其原始费用（卡表里定义的 cost，不受增减费影响）数量的开拓燃料。
  // 记录粒度是 defId —— 同一张卡（同一个 defId）整局只会返一次燃料。
  //
  // 规则：获取开拓燃料优先级最高，后续再结算消耗。
  // 因此打出星穹列车卡时，这笔燃料必须先到账，再结算「燃料抵扣费用」
  // 和卡牌效果里的燃料消耗；canPlay 判定时也要把它算作即将到账的可用燃料。
  function factionFuelOnPlay(state, player, card) {
    const def = getDef(card);
    if (!def.faction || def.faction !== 'star_train') return 0;
    if (state.players[player].usedCardIds.indexOf(card.defId) >= 0) return 0;
    return def.cost || 0;
  }

  function applyFactionAbility(state, player, card) {
    const def = getDef(card);
    if (!def.faction || def.faction !== 'star_train') return;
    const side = state.players[player];
    if (side.usedCardIds.indexOf(card.defId) >= 0) return;
    side.usedCardIds.push(card.defId);
    const baseCost = def.cost || 0;
    gainFuel(state, player, baseCost, 'faction:' + card.defId);
  }

  // ---------------------------------------------------------------------------
  // 抽牌与抽空判负
  // ---------------------------------------------------------------------------

  function drawCards(state, player, count, reason) {
    const side = state.players[player];
    let drawn = 0;
    for (let i = 0; i < count; i++) {
      if (side.deck.length === 0) {
        if (state.winner !== null) return drawn;
        // 终末之人：把「抽光牌组」反过来用作胜利条件，是唯一的例外。
        if (side.winOnDeckOut) {
          state.winner = player;
          state.phase = 'over';
          emit(state, 'gameover', { winner: player, reason: 'deckoutWin' });
          return drawn;
        }
        // 规则：需要抽牌而牌组已空 → 直接失败。
        // 这不是伤害，所以护盾、免死、致命伤害拦截都不参与结算。
        state.winner = 1 - player;
        state.phase = 'over';
        emit(state, 'gameover', { winner: 1 - player, reason: 'deckout' });
        return drawn;
      }
      if (side.hand.length >= HAND_LIMIT) {
        const burned = side.deck.shift();
        side.graveyard.push(burned);
        emit(state, 'burn', { player: player, defId: burned.defId });
        continue;
      }
      const card = side.deck.shift();
      if (reason === 'captain' && getDef(card).traits && getDef(card).traits.indexOf('天才') >= 0) {
        // 大黑塔的专属抽牌同样是普通抽牌，只记录来源
      }
      side.hand.push(card);
      drawn++;
      emit(state, 'draw', { player: player, uid: card.uid, defId: card.defId });
    }
    return drawn;
  }

  // ---------------------------------------------------------------------------
  // 入场 / 离场
  // ---------------------------------------------------------------------------

  function enterField(state, player, card, fromHand) {
    const side = state.players[player];
    card.canAttack = false;
    card.enteredThisTurn = true;
    card.enteredTurn = state.turn;
    // 由其他卡牌效果入场且卡面声明时，本回合不能攻击敌方牌手
    if (!fromHand && getDef(card).noLeaderAttackFromEffect) card.noLeaderAttack = true;
    // 突袭：入场当回合可以攻击敌方角色（但不能打牌手，由 attack 里的规则拦截）
    if (hasKeyword(card, 'rush') || hasKeyword(card, 'storm')) card.canAttack = true;
    side.field.push(card);
    emit(state, 'enter', { player: player, uid: card.uid, defId: card.defId, fromHand: fromHand });

    const def = getDef(card);
    const enteringIsFollower = def.type === 'follower';

    // 仙舟联盟阵营能力：有「角色」进入战场时获得 1 协作（道具不算）
    if (enteringIsFollower && side.faction === 'xianzhou') {
      side.cooperation += 1;
      emit(state, 'cooperation', { player: player, value: side.cooperation, amount: 1 });
    }

    // 从手牌打出时，阵营返还已在 playCard 开头「获取燃料优先」阶段结算；
    // 这里保留带去重的兜底，覆盖其它 fromHand 入场路径，不会重复获得燃料。
    if (fromHand) applyFactionAbility(state, player, card);
    // 入场钩子按卡面顺序：入场时（自动）→ 有我方角色进入战场时 → 从手牌打出的打出效果
    if (def.onEnter) def.onEnter(state, player, card);
    // onAllyEnter 挂在角色身上，触发条件也是「有我方角色入场」，道具入场不该触发
    if (enteringIsFollower) {
      for (const ally of side.field.slice()) {
        const adef = getDef(ally);
        if (adef.onAllyEnter) adef.onAllyEnter(state, player, card, ally);
      }
    }
    if (fromHand && def.onEnterFromHand) def.onEnterFromHand(state, player, card, card.playTarget);
  }

  function leaveField(state, player, card, reason) {
    const side = state.players[player];
    const idx = side.field.findIndex(function (c) { return c.uid === card.uid; });
    if (idx < 0) return;
    side.field.splice(idx, 1);
    side.graveyard.push(card);
    const def = getDef(card);
    if (def.type === 'follower') {
      side.defeated.push({ defId: card.defId, owner: player, cost: def.cost || 0, uid: card.uid });
    }
    if (def.traits && def.traits.indexOf('无名客') >= 0) {
      side.defeatedNameless.push(card.defId);
    }
    // 退场效果 = 仅被破坏；退场时 = 破坏 / 洗回 / 消失 / 到期等一切离场
    if ((reason === 'destroyed' || reason === 'sacrificed') && def.onLeave) {
      def.onLeave(state, player, card, reason);
    }
    if (def.onExit) def.onExit(state, player, card, reason);
    // 「敌方角色被破坏时」观察钩子（卡包二·波提欧）。只看真正被破坏 / 牺牲。
    if (reason === 'destroyed' || reason === 'sacrificed') {
      const foe = other(player);
      for (const watcher of state.players[foe].field.slice()) {
        const wdef = getDef(watcher);
        if (typeof wdef.onEnemyDestroyed === 'function') {
          wdef.onEnemyDestroyed(state, foe, watcher, card, reason);
        }
      }
    }
    // 新手任务进行时：退场时触发被翻开效果并进入预见区
    if (card.grantForesightOnLeave) addToForesight(state, player, card, true);
    emit(state, 'leave', { player: player, uid: card.uid, defId: card.defId, reason: reason });
    // 手牌里监听「我方泰坦离场」的卡（残破的烈阳·卡厄斯兰那：费用 -1）。
    // 手牌不是场上单位，挂不了 onAllyLeave，所以单独开一条只针对泰坦的手牌钩子。
    if (def.traits && def.traits.indexOf('泰坦') >= 0) {
      for (const h of side.hand.slice()) {
        const hdef = getDef(h);
        if (typeof hdef.onTitanAllyLeave === 'function') hdef.onTitanAllyLeave(state, player, h, card);
      }
    }
    // 友方角色离场观察钩子（长夜月：我方角色被效果破坏时+1/+1）
    for (const watcher of side.field.slice()) {
      const wdef = getDef(watcher);
      if (wdef.onAllyLeave) wdef.onAllyLeave(state, player, watcher, card, reason);
    }
  }

  // 场上道具拦截致命伤害（换境桂冠）。
  // 与旧的 side.deathWard 不同：防护绑定在具体场地卡上，触发时必须把这张卡破坏掉，
  // 从而正常走 leaveField → onLeave / onExit（换境桂冠的退场效果：恢复 5 点生命）。
  function tryFieldLethalGuard(state, player) {
    const side = state.players[player];
    const guard = side.field.find(function (c) {
      const def = getDef(c);
      return def.type === 'amulet' && def.preventLeaderLethal === true;
    });
    if (!guard) return false;
    const def = getDef(guard);
    if (def.canPreventLeaderLethal && !def.canPreventLeaderLethal(state, player, guard)) return false;
    emit(state, 'lethalGuard', { player: player, uid: guard.uid, defId: guard.defId });
    leaveField(state, player, guard, 'sacrificed');
    return true;
  }

  // 旧版全局免死计数：现在已无卡牌产出，保留以兼容历史存档里的 deathWard 字段。
  function tryDeathWard(state, player) {
    const side = state.players[player];
    if (side.leaderHp > 0 || !side.deathWard) return false;
    side.deathWard -= 1;
    side.leaderHp = 10;
    emit(state, 'deathWard', { player: player, hp: 10, left: side.deathWard });
    return true;
  }

  function cleanupDeaths(state) {
    for (let p = 0; p < 2; p++) {
      // 道具没有血量，只有随从会被战斗伤害击败
      const dead = state.players[p].field.filter(function (c) {
        const def = getDef(c);
        return def.type === 'follower' && c.health <= 0;
      });
      for (const card of dead) leaveField(state, p, card, 'destroyed');
    }
    if (state.players[0].leaderHp <= 0 || state.players[1].leaderHp <= 0) {
      finish(state);
    }
  }

  function finish(state) {
    if (state.winner !== null) return;
    if (state.players[1].leaderHp <= 0 && state.players[0].leaderHp <= 0) state.winner = -1;
    else if (state.players[1].leaderHp <= 0) state.winner = 0;
    else if (state.players[0].leaderHp <= 0) state.winner = 1;
    state.phase = 'over';
    emit(state, 'gameover', { winner: state.winner });
  }

  // ---------------------------------------------------------------------------
  // 伤害
  // ---------------------------------------------------------------------------

  function damage(state, sourcePlayer, targetPlayer, target, amount, opts) {
    opts = opts || {};
    if (state.phase === 'over' || amount <= 0) return 0;
    let dealt = amount;
    if (target) {
      // 道具（护符）没有血量，不受伤害，只能被「破坏」类效果移走。
      // 不这样挡的话道具会被打成负血僵尸，永远留在场上当靶子。
      if (getDef(target).type !== 'follower') return 0;
      if (target.damageImmune) {
        emit(state, 'damageImmune', { targetPlayer: targetPlayer, uid: target.uid, amount: amount });
        return 0;
      }
      if (hasKeyword(target, 'damageReduce')) dealt = Math.max(0, dealt - target.damageReduce);
      const before = target.health;
      target.health -= dealt;
      emit(state, 'damage', { source: sourcePlayer, targetPlayer: targetPlayer, uid: target.uid, amount: dealt, hp: target.health });
      const def = getDef(target);
      if (def.onHpChanged) def.onHpChanged(state, targetPlayer, target, target.health - before);
    } else {
      const targetSide = state.players[targetPlayer];
      // 护盾优先吸收牌手伤害
      if (targetSide.shield > 0 && !opts.ignoreShield) {
        const absorbed = Math.min(targetSide.shield, dealt);
        targetSide.shield -= absorbed;
        dealt -= absorbed;
        emit(state, 'shieldAbsorb', { targetPlayer: targetPlayer, absorbed: absorbed, left: targetSide.shield });
      }
      // 「弱点修改」：受到的伤害 +1
      if (targetSide.weaknessTurns > 0) dealt += 1;
      if (dealt > 0) {
        // 「将要受到致命伤害」在扣血之前判定：道具自毁挡下整次伤害，
        // 并经由 leaveField 的 onLeave / onExit 回复生命；挡下后本次伤害视为未发生。
        if (targetSide.leaderHp - dealt <= 0 && tryFieldLethalGuard(state, targetPlayer)) {
          emit(state, 'damagePrevented', { source: sourcePlayer, targetPlayer: targetPlayer, amount: dealt, hp: targetSide.leaderHp });
          dealt = 0;
        } else {
          targetSide.leaderHp -= dealt;
          tryDeathWard(state, targetPlayer);
          emit(state, 'damageLeader', { source: sourcePlayer, targetPlayer: targetPlayer, amount: dealt, hp: targetSide.leaderHp });
          targetSide.leaderDamageTaken += 1;
          // 手牌里的「我方牌手血量下降时」钩子（遐蝶减费）：按单次掉血量触发，不累计
          for (const hc of targetSide.hand.slice()) {
            const hdef = getDef(hc);
            if (hdef && typeof hdef.onLeaderHpDown === 'function') {
              hdef.onLeaderHpDown(state, targetPlayer, hc, dealt);
            }
          }
          // 预见区被动：我方牌手每受到五次伤害
          if (targetSide.leaderDamageTaken % 5 === 0) {
            for (const fc of targetSide.foresight.slice()) {
              const fdef = getDef(fc);
              if (fdef.onLeaderDamageWhileForesight) {
                fdef.onLeaderDamageWhileForesight(state, targetPlayer, fc);
              }
            }
          }
        }
      }
    }
    if (opts.lifesteal && dealt > 0) {
      const src = state.players[sourcePlayer];
      src.leaderHp = Math.min(src.leaderMaxHp || 20, src.leaderHp + dealt);
      emit(state, 'healLeader', { player: sourcePlayer, amount: dealt, hp: state.players[sourcePlayer].leaderHp });
    }
    cleanupDeaths(state);
    return dealt;
  }

  function healLeader(state, player, amount) {
    const side = state.players[player];
    const before = side.leaderHp;
    side.leaderHp = clamp(side.leaderHp + amount, 0, side.leaderMaxHp || 20);
    const healed = side.leaderHp - before;
    emit(state, 'healLeader', { player: player, amount: healed, hp: side.leaderHp });
    // 「我方牌手回血时」钩子（不死的王储·迈德漠斯）：只有真正回了血才触发，
    // 满血时的治疗不产生事件，避免「奶满了也算一次」的滚雪球。
    if (healed > 0) {
      for (const c of side.field.slice()) {
        const def = getDef(c);
        if (typeof def.onLeaderHeal === 'function') def.onLeaderHeal(state, player, c, healed);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 打牌
  // ---------------------------------------------------------------------------

  // 计算一张牌的实际能量支出、燃料抵扣与忆质支出
  // availableFuel：结算时可动用的开拓燃料（含打出时即将到账的阵营返还）。
  function paymentFor(card, player, side, availableFuel) {
    if (card.freePlay) return { cost: 0, energyNeeded: 0, fuelNeeded: 0, memoryNeeded: 0 };
    const cost = effectiveCost(card, player);
    const def = getDef(card);
    let fuelNeeded = 0;
    let energyNeeded = cost;
    let memoryNeeded = 0;

    // 忆质作为唯一费用（卡面写「N忆质」）
    if (def.memoryCost !== undefined && def.memoryCost !== null) {
      energyNeeded = 0;
      memoryNeeded = def.memoryCost;
      return { cost: cost, energyNeeded: 0, fuelNeeded: 0, memoryNeeded: memoryNeeded };
    }

    if (def.fuelPay) {
      const want = Math.min(def.fuelPay, cost);
      // 「可使用 N 点开拓燃料抵扣费用」是可选效果：燃料（含打出时即将到账的
      // 阵营返还）不足时，这个抵扣效果不发动，改为全额用能量支付，
      // 而不是整张卡打不出。
      const avail = availableFuel === undefined ? side.fuel : availableFuel;
      if (avail >= want) {
        fuelNeeded = want;
        energyNeeded = cost - fuelNeeded;
      }
    }
    // 可用忆质代替费用支付（至暗之谜·长夜月）
    if (def.canPayWithMemory) {
      const shortfall = Math.max(0, energyNeeded - side.energy);
      if (shortfall > 0) {
        memoryNeeded = Math.min(shortfall, side.memory);
        energyNeeded -= memoryNeeded;
      }
    }
    return { cost: cost, energyNeeded: energyNeeded, fuelNeeded: fuelNeeded, memoryNeeded: memoryNeeded };
  }

  // ---------------------------------------------------------------------------
  // 选择（choice）协议
  //
  // 卡牌定义可选字段 needChoice(state, player, card) -> null | spec
  //   spec = { kind:'option', prompt, options:[string], note? }
  //        | { kind:'target'|'multi', prompt, count, from, allowLeader?, note? }
  // from: 'enemyField' | 'allyField' | 'enemyAny' | 'hand'
  //       | function(state, player, card) -> [uid...]
  //
  // 打出时由调用方通过 playCard(state,player,uid,targetUid,chosen) 传回：
  //   chosen = { option: 编号 }                      （kind='option'）
  //          | { targets: [uid|null, ...] }           （kind='target'/'multi'，null = 牌手）
  //
  // 若调用方漏传，playCard 会自动补一个默认选择并发出 'autoChoice' 事件，
  // 保证任何情况下都不会出现「付了费却什么都没发生」。
  // ---------------------------------------------------------------------------

  function candidateList(state, player, card, from) {
    const side = state.players[player];
    const foe = state.players[other(player)];
    if (typeof from === 'function') {
      return (from(state, player, card) || []).filter(function (u) {
        return !!findCard(state, u);
      });
    }
    let pool;
    switch (from) {
      case 'enemyField': pool = foe.field.slice(); break;
      case 'allyField': pool = side.field.slice(); break;
      case 'enemyAny': pool = foe.field.slice(); break;
      // 手牌池要排除「正在打出的这张牌」本身
      case 'hand': pool = side.hand.filter(function (c) { return c.uid !== card.uid; }); break;
      default: pool = [];
    }
    // 潜伏、以及「不会被效果选中」的角色都不能被指定为目标
    pool = pool.filter(function (c) { return !c.stealth && !c.untargetable; });
    return pool.map(function (c) { return c.uid; });
  }

  // 场上格子既放角色也放道具。绝大多数「选一个角色」的效果只能作用于角色：
  // 道具没有攻防、不能攻击、没有进阶形态，也不该被当成攻击/伤害目标。
  // 只有显式写 allowAmulet: true 的效果（例如专门破坏道具的牌）才放行。
  function onlyFollowers(state, uids, allowAmulet) {
    if (allowAmulet) return uids.slice();
    return uids.filter(function (u) {
      const l = findCard(state, u);
      return !!l && getDef(l.card).type === 'follower';
    });
  }

  // 场上目标默认只认角色（道具不是角色）；但「手牌」类描述指的是任意卡牌，
  // 不能套用同一个过滤，否则焚化/偏方三八面骰就只能选到手牌里的角色。
  function choiceCandidates(state, player, card, spec) {
    const uids = candidateList(state, player, card, spec.from);
    if (spec.allowAmulet || spec.from === 'hand') return uids.slice();
    return onlyFollowers(state, uids, spec.allowAmulet);
  }

  function describeChoice(state, player, uid) {
    const loc = findCard(state, uid);
    if (!loc || loc.zone !== 'hand') return null;
    const def = getDef(loc.card);
    if (typeof def.needChoice !== 'function') return null;
    let spec;
    try {
      spec = def.needChoice(state, player, loc.card);
    } catch (e) {
      spec = null;
    }
    if (!spec) return null;

    const out = {
      uid: uid,
      defId: loc.card.defId,
      kind: spec.kind || 'target',
      prompt: spec.prompt || '',
      note: spec.note || '',
      allowLeader: !!spec.allowLeader,
      count: spec.count || 1,
      candidates: [],
      options: [],
      legal: false
    };

    if (out.kind === 'option') {
      out.options = (spec.options || []).slice();
      out.count = spec.count || 1;
      // 选项不可重复选择（「额外选择一项」不能选同一个两次）
      out.legal = out.options.length >= out.count;
      return out;
    }

    const uids = choiceCandidates(state, player, loc.card, spec);
    out.count = spec.count || 1;
    // min：至少要选几个才算合法（默认 = count，即必须选满）
    out.min = (spec.min === undefined || spec.min === null) ? out.count : spec.min;
    out.candidates = uids.map(function (u) {
      const l = findCard(state, u);
      const d = getDef(l.card);
      return {
        uid: u,
        defId: l.card.defId,
        name: d.name,
        attack: l.card.attack,
        health: l.card.health,
        maxHealth: l.card.maxHealth,
        side: l.player === player ? 'ally' : 'enemy',
        zone: l.zone,
        cost: d.cost || 0
      };
    });
    out.legal = out.candidates.length >= out.min || (out.count === 1 && out.allowLeader);
    return out;
  }

  // ---------------------------------------------------------------------------
  // 进阶选择（choice）协议
  //
  // 有些角色的「进阶效果」要指定目标（卡芙卡：对一个敌方角色或牌手造成 2 点伤害）。
  // 这类卡自己声明：
  //   def.needAdvanceChoice(state, player, card) -> null | { kind:'target', count, from, allowLeader, prompt }
  // UI 在看到 spec 时先让玩家选目标，再把 uid 传给 evolve(state, player, uid, targetUid)；
  // 不传时 evolve 会自己挑第一个合法目标，避免「选了进阶却打错人」。
  // ---------------------------------------------------------------------------
  function describeAdvanceChoice(state, player, uid) {
    if (state.phase === 'over' || state.active !== player) return null;
    const loc = findCard(state, uid);
    if (!loc || loc.zone !== 'field' || loc.player !== player) return null;
    const card = loc.card;
    if (card.evolved) return null;
    const def = getDef(card);
    if (def.type !== 'follower') return null;
    if (typeof def.needAdvanceChoice !== 'function') return null;
    let spec;
    try {
      spec = def.needAdvanceChoice(state, player, card);
    } catch (e) {
      spec = null;
    }
    if (!spec) return null;

    const out = {
      uid: uid,
      defId: card.defId,
      kind: spec.kind || 'target',
      prompt: spec.prompt || '',
      note: spec.note || '',
      allowLeader: !!spec.allowLeader,
      count: spec.count || 1,
      candidates: [],
      options: [],
      legal: false
    };
    if (out.kind === 'option') {
      out.options = (spec.options || []).slice();
      out.legal = out.options.length >= out.count;
      return out;
    }
    const uids = onlyFollowers(state, candidateList(state, player, card, spec.from), spec.allowAmulet);
    out.candidates = uids.map(function (u) {
      const l = findCard(state, u);
      const d = getDef(l.card);
      return {
        uid: u,
        defId: l.card.defId,
        name: d.name,
        attack: l.card.attack,
        health: l.card.health,
        maxHealth: l.card.maxHealth,
        side: l.player === player ? 'ally' : 'enemy',
        zone: l.zone,
        cost: d.cost || 0
      };
    });
    out.legal = out.candidates.length > 0 || out.allowLeader;
    return out;
  }

  // 进阶缺省目标：优先第一个候选，没有候选、但允许打牌手时打牌手
  function defaultAdvanceTarget(state, player, uid) {
    const spec = describeAdvanceChoice(state, player, uid);
    if (!spec) return undefined;
    if (spec.candidates.length) return spec.candidates[0].uid;
    if (spec.allowLeader) return null;
    return undefined;
  }

  // 缺省选择：尽量选满 count 个目标
  // 注意 min 只决定「这张牌能不能打」（候选不足时是否还允许），不决定「必须选几个」：
  // 候选够就一定选满 count，候选不够就把能选的都选上。
  function defaultChoiceFromSpec(spec) {
    if (!spec || !spec.legal) return null;
    if (spec.kind === 'option') {
      const picks = [];
      for (let i = 0; i < spec.count && i < spec.options.length; i++) picks.push(i);
      if (!picks.length) return null;
      return { options: picks, option: picks[0], auto: true };
    }
    const maxPick = Math.min(spec.count, spec.candidates.length);
    const picked = spec.candidates.slice(0, maxPick).map(function (c) { return c.uid; });
    if (!picked.length) {
      if (spec.allowLeader) picked.push(null);
      else return null;
    }
    return { targets: picked, auto: true };
  }

  function canPlay(state, player, uid) {
    if (state.phase === 'over') return false;
    const loc = findCard(state, uid);
    if (!loc || loc.zone !== 'hand') return false;
    // 幻造牌从预见区自动使用：不受当前行动方限制，也不付费用
    if (!loc.card.freePlay && state.active !== player) return false;
    const side = state.players[player];
    // 获取开拓燃料优先级最高：打出时即将到账的阵营返还先计入可用燃料，
    // 再判断「可用燃料抵扣费用」这个效果是否发动。
    const pendingFuel = factionFuelOnPlay(state, player, loc.card);
    const availableFuel = side.fuel + pendingFuel;
    const pay = paymentFor(loc.card, player, side, availableFuel);
    if (pay.energyNeeded > side.energy) return false;
    if (pay.fuelNeeded > availableFuel) return false;
    if (pay.memoryNeeded > side.memory) return false;
    const def = getDef(loc.card);
    // 「仅能在 0 费时打出」（残破的烈阳·卡厄斯兰那）：
    // 看的是减费之后的实际费用，减到 0 才解锁。
    if (def.onlyAtZeroCost && effectiveCost(loc.card, player) > 0) return false;
    if ((def.type === 'follower' || def.type === 'amulet') && side.field.length >= MAX_FIELD) return false;
    // 需要选择但没有任何合法选择时不能打出（避免付了费却没有效果）。
    // needChoice 里会直接读真实燃料（如「开拓路标·记忆」的 5 燃料门槛），
    // 所以判定时临时把即将到账的阵营返还加上，判完立刻还原。
    if (pendingFuel) side.fuel += pendingFuel;
    try {
      if (typeof def.needChoice === 'function') {
        const spec = describeChoice(state, player, uid);
        if (spec && !spec.legal) return false;
      }
    } finally {
      if (pendingFuel) side.fuel -= pendingFuel;
    }
    return true;
  }

  function playCard(state, player, uid, targetUid, chosen) {
    if (!canPlay(state, player, uid)) throw new Error('无法打出该牌');
    const side = state.players[player];
    const loc = findCard(state, uid);
    const card = loc.card;
    const def = getDef(card);

    // 获取开拓燃料优先级最高：阵营能力返还先于一切消耗结算
    // （燃料抵扣费用、目标选择的燃料门槛、入场/法术效果里的消耗）。
    // 例如燃料为 0 时打出 5 费「开拓之证」，会先获得 5 点燃料，
    // 再用这 5 点抵扣费用；瓦尔特·杨也靠这笔燃料完成入场自动进阶。
    applyFactionAbility(state, player, card);

    // ---- 选择结果归一化（必须在移出手牌前完成，describeChoice 依赖手牌位置）----
    let choice = chosen || null;
    // 只有当调用方既没传 chosen 也没传 targetUid 时才自动补默认选择。
    // 显式传了 targetUid（含数组）说明调用方已自行指定目标，不能被默认值覆盖。
    const hasExplicitTarget = (targetUid !== undefined);
    if (!choice && !hasExplicitTarget && typeof def.needChoice === 'function') {
      // 调用方漏传选择：自动补默认，绝不出现「付了费零效果」
      const autoSpec = describeChoice(state, player, uid);
      const auto = defaultChoiceFromSpec(autoSpec);
      if (auto) {
        choice = auto;
        emit(state, 'autoChoice', {
          player: player, uid: uid, defId: card.defId, choice: auto
        });
      }
    }
    let targets = null;
    if (choice && Array.isArray(choice.targets)) {
      targets = choice.targets.slice();
    } else if (Array.isArray(targetUid)) {
      targets = targetUid.slice();
    } else if (targetUid !== undefined) {
      targets = [targetUid];
    }
    // onPlay 第 4 参数保持旧语义：单一目标 uid；牌手在旧卡里用 undefined 表示
    const primaryTarget = (targets && targets.length && targets[0] !== null)
      ? targets[0] : undefined;
    // 选项归一化为数组：chosen 可写 { option: 1 } 或 { options: [1, 2] }
    let optionList = [];
    if (choice) {
      if (Array.isArray(choice.options)) optionList = choice.options.slice();
      else if (typeof choice.option === 'number') optionList = [choice.option];
    }
    const ctx = {
      option: optionList.length ? optionList[0] : null,
      options: optionList,
      targets: targets || [],
      // 明确选中了牌手（targets 中为 null）
      pickedLeader: !!(targets && targets.length && targets[0] === null),
      auto: !!(choice && choice.auto)
    };

    // 阵营返还的开拓燃料已在 playCard 开头到账，这里用真实燃料判断抵扣是否发动。
    const pay = paymentFor(card, player, side, side.fuel);
    side.energy -= pay.energyNeeded;
    if (pay.fuelNeeded > 0) {
      if (spendFuel(state, player, pay.fuelNeeded, 'pay:' + card.defId)) {
        // 标记「燃料抵扣效果已发动」，供「开拓之证」等卡判定附加收益
        card.fuelPaid = true;
      } else {
        // 兜底：不允许「白嫖」被抵扣掉的费用，改由能量补齐
        side.energy -= pay.fuelNeeded;
        emit(state, 'fuelShortfall', {
          player: player, defId: card.defId, amount: pay.fuelNeeded, reason: 'pay'
        });
      }
    }
    if (pay.memoryNeeded > 0) spendMemory(state, player, pay.memoryNeeded, 'pay:' + card.defId);
    side.hand.splice(loc.index, 1);
    emit(state, 'play', {
      player: player, uid: uid, defId: card.defId, cost: pay.cost,
      option: ctx.option, targets: ctx.targets.slice()
    });

    // 角色/道具入场时也要能读到打牌时选的目标（银狼帝王：先选一张银狼·lv999）
    card.playTarget = primaryTarget;

    if (def.type === 'spell') {
      // 阵营能力返还的开拓燃料已在 playCard 开头优先结算，这里不再重复。
      // 本回合使用法术计数（中立卡「观测档案」等按此判定）
      side.spellsThisTurn = (side.spellsThisTurn || 0) + 1;
      // 使用法术：当前法术已移出手牌，只为手牌中其他研究卡累积 1 点进度。
      // 因此本牌的 costRule / onPlay 读到的都是打出前的研究进度。
      addResearchToHand(state, player, 1);
      if (def.onPlay) def.onPlay(state, player, card, primaryTarget, ctx);
      // 全局法术额外生效钩子（饮月龙尊·丹恒在场时云吟术额外生效一次）
      let extraTimes = 0;
      for (const watcher of side.field) {
        const wdef = getDef(watcher);
        if (wdef.onSpellExtra && wdef.onSpellExtra(state, player, watcher, card)) {
          extraTimes += 1;
        }
      }
      for (let i = 0; i < extraTimes; i++) {
        if (def.onPlay) def.onPlay(state, player, card, primaryTarget, ctx);
      }
      // 使用法术后的全局观察钩子（那刻夏：每回合首次使用法术时堆研究）
      for (const watcher of side.field.slice()) {
        const wdef = getDef(watcher);
        if (wdef.onSpellCast) wdef.onSpellCast(state, player, watcher, card);
      }
      side.graveyard.push(card);
      // 「使用后洗回牌组」（卡包二·末日幻影赋予的可能性法术）
      if (card.reusableSpell) {
        side.graveyard.splice(side.graveyard.indexOf(card), 1);
        side.deck.push(card);
        card.returned = false;
        emit(state, 'shuffleIntoDeck', { player: player, uid: card.uid, defId: card.defId });
      } else {
        // 法术结算完进弃牌区：UI 用它播放「手牌 → 弃牌区」动画
        emit(state, 'discard', { player: player, uid: card.uid, defId: card.defId, reason: 'spell' });
      }
    } else if (def.type === 'follower') {
      enterField(state, player, card, true);
    } else if (def.type === 'amulet') {
      enterField(state, player, card, true);
    }
    // 乱破进阶赋予的「打出效果：自动进阶」
    if (card.autoEvolveOnPlay && (def.type === 'follower' || def.type === 'amulet')) {
      FX.autoEvolve(state, player, card);
    }

    cleanupDeaths(state);
    return card;
  }

  // 幻造牌进入预见区时的免费自动使用：临时放回手牌，走完整法术结算流程。
  // 这样目标选择、法术观察钩子、研究累积和入墓都和正常使用一致。
  function autoPlayFromForesight(state, player, card) {
    const side = state.players[player];
    if (state.phase === 'over' || side.hand.indexOf(card) >= 0) return false;
    side.hand.push(card);
    card.freePlay = true;
    try {
      playCard(state, player, card.uid);
    } catch (e) {
      const hi = side.hand.indexOf(card);
      if (hi >= 0) side.hand.splice(hi, 1);
      const gi = side.graveyard.indexOf(card);
      if (gi >= 0) side.graveyard.splice(gi, 1);
      card.freePlay = false;
      return false;
    }
    card.freePlay = false;
    return true;
  }

  // ---------------------------------------------------------------------------
  // 攻击
  // ---------------------------------------------------------------------------

  function canAttack(state, player, uid) {
    if (state.phase === 'over' || state.active !== player) return false;
    const loc = findCard(state, uid);
    if (!loc || loc.zone !== 'field') return false;
    const card = loc.card;
    if (card.cannotAttack) return false;
    if (card.strongStagger > 0) return false;
    if (card.cannotAttackUntilTurn && card.cannotAttackUntilTurn > state.turn) return false;
    return card.canAttack && card.attack > 0;
  }

  // 角色是否属于「本回合入场」。
  // 本回合入场的角色不能攻击牌手（只有极速可以），
  // 这同时解释了突袭和「进阶给突进」两条规则。
  function enteredThisTurn(state, card) {
    return card.enteredTurn === state.turn;
  }

  // 该角色现在能不能攻击牌手（供 UI / AI 判断，不抛错）
  function canHitLeader(state, player, uid) {
    const loc = findCard(state, uid);
    if (!loc || loc.zone !== 'field') return false;
    const card = loc.card;
    if (card.noLeaderAttack) return false;
    if (enteredThisTurn(state, card) && !hasKeyword(card, 'storm')) return false;
    return true;
  }

  function attack(state, player, uid, targetUid, opts) {
    opts = opts || {};
    if (!opts.viaEffect && !canAttack(state, player, uid)) throw new Error('该角色无法攻击');
    const attacker = findCard(state, uid).card;
    if (attacker.strongStagger > 0) throw new Error('强烈震荡中无法攻击');
    const enemy = other(player);
    let defender = null;
    if (targetUid !== undefined && targetUid !== null) {
      const loc = findCard(state, targetUid);
      if (!loc || loc.player !== enemy || loc.zone !== 'field') throw new Error('攻击目标无效');
      if (getDef(loc.card).type !== 'follower') throw new Error('道具不能成为攻击目标');
      if (loc.card.stealth) throw new Error('潜伏角色不能成为攻击目标');
      if (loc.card.unattackable) throw new Error('该角色无法被攻击');
      defender = loc.card;
    }
    // 「由于其他卡牌效果入场时无法攻击敌方牌手」——效果追击（双人舞）不受这条限制
    if (attacker.noLeaderAttack && !defender && !opts.viaEffect) throw new Error('该角色不能攻击牌手');
    // 本回合入场的角色：突袭（rush）与进阶得到的突进都只允许攻击敌方角色，
    // 想打牌手必须本身有极速（storm）。这是影之诗的突进/疾走之分；效果追击例外。
    if (!defender && enteredThisTurn(state, attacker) && !hasKeyword(attacker, 'storm') && !opts.viaEffect) {
      throw new Error('本回合入场的角色只能攻击敌方角色，不能攻击牌手');
    }
    const ignoreGuard = opts.ignoreGuard || hasKeyword(attacker, 'ignoreGuard') || attacker.ignoreGuard;
    const guards = state.players[enemy].field.filter(function (c) {
      return hasKeyword(c, 'guard') && !c.stealth;
    });
    if (guards.length > 0 && !ignoreGuard) {
      if (!defender || !hasKeyword(defender, 'guard')) throw new Error('必须先攻击守护角色');
    }
    attacker.attacksUsedThisTurn = (attacker.attacksUsedThisTurn || 0) + 1;
    // 一回合可攻击多次：还有剩余攻击次数时保持可攻击状态
    attacker.canAttack = attacker.attacksUsedThisTurn < 1 + (attacker.extraAttacks || 0);
    attacker.hasAttackedEver = true;
    attacker.attackedThisTurn = true;
    attacker.stealth = false; // 潜伏在攻击后失效

    // 攻击声明：供前端播放「冲撞」动画。伤害/回复仍由 damage() 各自发事件。
    emit(state, 'attack', {
      player: player,
      uid: attacker.uid,
      defId: attacker.defId,
      targetUid: defender ? defender.uid : null,
      targetPlayer: enemy,
      viaEffect: !!opts.viaEffect
    });

    const def = getDef(attacker);
    if (def.onAttack) def.onAttack(state, player, attacker, defender);
    // 动态挂载的「攻击时」效果（鉴知赋予的美学底本）：
    // 打敌方角色和打牌手都算攻击，突袭角色入场当回合撞人也能触发。
    if (typeof attacker.onAttackAny === 'function') {
      attacker.onAttackAny(state, player, attacker, defender);
    }
    // 「通过其他卡牌效果攻击时」钩子（黑天鹅/大丽花）
    if (opts.viaEffect && def.onEffectAttack) def.onEffectAttack(state, player, attacker, defender);

    // 攻击替换（德谬歌：不进行普通攻击，改为对所有敌人造成5点伤害）
    if (opts.viaEffect && def.attackOverride) {
      def.attackOverride(state, player, attacker, defender);
      cleanupDeaths(state);
      return { replaced: true };
    }

    let result;
    if (defender) {
      const targetHpBefore = defender.health;
      // 交战时：主动攻击的一方和被攻击的一方都发动
      if (def.onClash) def.onClash(state, player, attacker, defender);
      // 受击时：只属于被攻击的一方，要读 defender 的 def，不是攻击者的 def
      const defenderDef = getDef(defender);
      if (defenderDef.onClash) defenderDef.onClash(state, enemy, defender, attacker);
      if (defenderDef.onHit) defenderDef.onHit(state, enemy, defender, attacker);
      const attackerDamage = damage(state, player, enemy, defender, attacker.attack, {
        lifesteal: hasKeyword(attacker, 'lifesteal')
      });
      const retort = (hasKeyword(defender, 'retort') ? (defender.retortDamage || 1) : 0) + (defender.attack || 0);
      if (retort > 0) {
        damage(state, enemy, player, attacker, retort, {
          lifesteal: hasKeyword(defender, 'lifesteal')
        });
      }
      // 死毒（影之诗的「必杀」）：交战后无视伤害是否致命，直接效果破坏交战角色。
      // 双向生效 —— 本牌打人时破坏被打的角色；本牌被攻击时（还手伤害）破坏攻击者。
      // 走 FX.destroy，所以「效果免疫」（effectProof）依然能挡下这一手。
      if (hasKeyword(attacker, 'poison') && defender.health > 0) {
        FX.destroy(state, enemy, defender.uid);
      }
      if (hasKeyword(defender, 'poison') && attacker.health > 0) {
        FX.destroy(state, player, attacker.uid);
      }
      // targetAlive 要在死毒结算之后再读，否则双人舞/击杀追击会把已被毒死的目标当成活的
      result = {
        attackerDamage: attackerDamage, retort: retort, defender: defender,
        defenderHpBefore: targetHpBefore, targetAlive: defender.health > 0
      };
    } else {
      const dealt = damage(state, player, enemy, null, attacker.attack, {
        lifesteal: hasKeyword(attacker, 'lifesteal')
      });
      if (attacker.leaderBonusDamage) {
        damage(state, player, enemy, null, attacker.leaderBonusDamage);
      }
      result = { leaderDamage: dealt + (attacker.leaderBonusDamage || 0), targetAlive: false };
    }

    // 被攻击时的己方观察钩子（戏浪沙金：我方角色被攻击时触发）
    if (defender) {
      for (const watcher of state.players[enemy].field.slice()) {
        const wdef = getDef(watcher);
        if (wdef.onAllyAttacked) wdef.onAllyAttacked(state, enemy, watcher, defender, attacker);
      }
    }

    // 攻击后钩子（姬子·启行追击、在场攻击计数等）
    if (def.onAfterAttack) def.onAfterAttack(state, player, attacker, defender, result);
    for (const watcher of state.players[player].field.slice()) {
      const wdef = getDef(watcher);
      if (wdef.onAllyAttack) wdef.onAllyAttack(state, player, watcher, attacker, defender, result);
      // 歼破被动：姬子·启行在场时我方每进行两次攻击，对所有敌方角色造成 3 点伤害
      if (watcher.crushPassive) {
        watcher.attackCountWhilePresent += 1;
        if (watcher.attackCountWhilePresent >= 2) {
          watcher.attackCountWhilePresent = 0;
          FX.damageAllEnemies(state, player, 3);
        }
      }
    }
    // 双人舞：其中一个角色攻击时，若攻击目标未死亡，则使另一角色对其攻击一次。
    // 攻击敌方牌手也算「攻击目标」——目标存活按牌手未被击败处理，追击同样打牌手。
    const duetTargetUid = defender ? defender.uid : null;
    const duetTargetAlive = defender ? result.targetAlive : state.players[enemy].leaderHp > 0;
    if (!opts.viaEffect && attacker.duetPartnerUid && duetTargetAlive) {
      const partnerLoc = findCard(state, attacker.duetPartnerUid);
      if (partnerLoc && partnerLoc.zone === 'field' && partnerLoc.card.health > 0) {
        try {
          attack(state, player, partnerLoc.card.uid, duetTargetUid,
            { viaEffect: true, ignoreGuard: !defender });
        } catch (e) { /* 追击本身不合法时不影响主攻击结算 */ }
      }
    }

    cleanupDeaths(state);
    return result;
  }

  // ---------------------------------------------------------------------------
  // 进化 / 进阶
  // ---------------------------------------------------------------------------

  // 进阶方式：
  //  normal - 消耗 1 点全局进阶次数
  //  fuel   - 花费燃料代替进阶次数（如开拓者、三月七：2 燃料）
  //  free   - 不消耗进阶次数（如姬子·启行、米沙）
  // 三种都是「手动进阶」，每回合合计只能进阶 1 次；用资源抵扣进阶点也一样占这个限制。
  // 唯一例外是 FX.autoEvolve 的自动进阶，它不占回合限制也不消耗进阶点。
  function evolveMode(def, state, player, card) {
    if (def.advanceWithFuel) return 'fuel';
    if (def.freeAdvance || (card && card.freeAdvance)) return 'free';
    // 条件免进阶次数（椒丘：牌手血量不低于 15）
    if (typeof def.canFreeAdvance === 'function' &&
        def.canFreeAdvance(state, player, card)) return 'free';
    return 'normal';
  }

  /**
   * 进阶解锁的回合门槛：**按各自回合数算**。
   *   先手自己的第 5 回合起、后手自己的第 4 回合起可以进阶。
   * 这里必须读 side.turnsTaken，不能读全局 state.turn —— 全局回合会把
   * 「先手第 5 / 后手第 4」错算成「先手第 3 / 后手第 2」。
   * 门槛对 free / fuel 进阶同样生效：「不消耗进阶次数」只是不占 EP，不代表可以提前进阶。
   * 同样地，每回合 1 次的手动进阶上限对三种方式一视同仁。
   */
  function evolveGateOpen(state, player) {
    const need = state.firstPlayer === player ? 5 : 4;
    return state.players[player].turnsTaken >= need;
  }

  // 解锁时给的 EP 数量：先手 2 点，后手 3 点（影之诗的后手补偿）
  function evolveMaxFor(state, player) {
    return state.firstPlayer === player ? MAX_EVOLVE : MAX_EVOLVE + 1;
  }

  function canEvolve(state, player, uid) {
    if (state.phase === 'over' || state.active !== player) return false;
    const side = state.players[player];
    const loc = findCard(state, uid);
    if (!loc || loc.zone !== 'field' || loc.card.evolved) return false;
    const def = getDef(loc.card);
    // 只有角色能进阶。道具（护符）没有攻防、不能攻击，也没有进阶形态。
    if (def.type !== 'follower') return false;
    // 原表标注「无法常规进阶」的角色（如螺丝咕姆）：不能主动花进阶点进阶，
    // 但仍可被卡牌效果强制进阶（FX.autoEvolve），此时只触发「进阶时」onEvolve。
    if (def.noEvolve) return false;
    // 条件无法进阶（门径之三叉：场上同名不足 3 个时不能进阶）
    if (typeof def.canEvolveAddon === 'function' && !def.canEvolveAddon(state, player, loc.card)) return false;
    const mode = evolveMode(def, state, player, loc.card);

    if (!evolveGateOpen(state, player)) return false;
    // 所有手动进阶（普通 / 燃料 / 免次数）共用「每回合 1 次」的限制
    if (side.evolvedThisTurn) return false;

    if (mode === 'normal') {
      if (side.evolveLeft <= 0) return false;
    } else if (mode === 'fuel') {
      const need = typeof def.advanceWithFuel === 'number' ? def.advanceWithFuel : 2;
      if (side.fuel < need) return false;
    }
    // free 模式不消耗资源，但仍占本回合的手动进阶次数
    return true;
  }

  function evolve(state, player, uid, targetUid, advanceOption) {
    if (!canEvolve(state, player, uid)) throw new Error('无法进阶该角色');
    const side = state.players[player];
    const card = findCard(state, uid).card;
    const def = getDef(card);
    const mode = evolveMode(def, state, player, card);
    // 目标要在把 card.evolved 置 true 之前算出来 —— describeAdvanceChoice 见到已进阶会返回 null
    let advanceTarget = targetUid;
    if (advanceTarget === undefined) advanceTarget = defaultAdvanceTarget(state, player, uid);
    // option 型进阶选择（开拓者/姬子：进阶时从若干法术里选一张）：不传时默认第 0 项
    let optionIdx = advanceOption;
    if (optionIdx === undefined || optionIdx === null) {
      const asp = describeAdvanceChoice(state, player, uid);
      optionIdx = (asp && asp.kind === 'option' && asp.options.length) ? 0 : undefined;
    }

    // 无论用哪种方式，手动进阶都占用本回合唯一的一次机会
    side.evolvedThisTurn = true;
    if (mode === 'normal') {
      side.evolveLeft -= 1;
      side.evolutionsUsed += 1;
    } else if (mode === 'fuel') {
      const need = typeof def.advanceWithFuel === 'number' ? def.advanceWithFuel : 2;
      // 燃料不足时整个进阶不发动，也不占用本回合仅有的进阶机会。
      // canEvolve 已预检，这里是防止外部直接调用 evolve 的兜底。
      if (!spendFuel(state, player, need, 'evolve:' + card.defId)) {
        side.evolvedThisTurn = false;
        return card;
      }
    }
    // free 模式不消耗资源，但仍占本回合的手动进阶次数

    card.evolved = true;
    card.attack += 1;
    card.health += 1;
    card.maxHealth += 1;
    // 进阶让角色获得「突进」：本回合入场的角色因此可以立刻攻击敌方角色。
    // 但已经攻击过的角色不会因进阶而恢复攻击次数（影之诗规则）。
    if (!card.attackedThisTurn) card.canAttack = true;
    emit(state, 'evolve', { player: player, uid: uid, defId: card.defId, mode: mode });

    // 进阶效果 = 仅手动进阶；进阶时 = 手动 / 自动进阶都发动
    if (def.onAdvance) {
      // advanceTarget / optionIdx 都在进阶前算好（见上）
      def.onAdvance(state, player, card, advanceTarget, optionIdx);
    }
    if (def.onEvolve) def.onEvolve(state, player, card, advanceTarget, optionIdx);
    notifyAllyAdvanceInHand(state, player, card);
    cleanupDeaths(state);
    return card;
  }

  // 我方有角色进阶时，通知手牌里关注此事件的卡（螺丝咕姆：每个进阶的角色使本牌+1研究）。
  // 通知在进阶卡自身的 onAdvance 之后、死亡清理之前；手牌卡用 slice() 防止回调改手牌导致跳项。
  function notifyAllyAdvanceInHand(state, player, advancedCard) {
    for (const c of state.players[player].hand.slice()) {
      const d = getDef(c);
      if (d.onAllyAdvanceInHand) d.onAllyAdvanceInHand(state, player, c, advancedCard);
    }
  }

  // 恢复 1 点进阶次数（遥远地平线的长音）
  function restoreEvolve(state, player) {
    const side = state.players[player];
    if (!side.evolveEnabled) {
      side.evolveEnabled = true;
      side.evolveLeft = 1;
    } else {
      side.evolveLeft += 1;
    }
    side.evolvedThisTurn = false;
    emit(state, 'evolveRestore', { player: player, left: side.evolveLeft });
  }

  // ---------------------------------------------------------------------------
  // 回合流程
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // 洗牌
  // ---------------------------------------------------------------------------

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  // 洗切指定牌手的牌组（对局中也能用，比如卡牌效果「洗回牌组」后的整理）
  function shuffleDeck(state, player, reason) {
    const side = state.players[player];
    shuffleArray(side.deck);
    emit(state, 'shuffle', { player: player, count: side.deck.length, reason: reason || 'shuffle' });
    return side.deck;
  }

  // 开局手牌调度（影之诗式 mulligan）：把选中的手牌放回牌组、洗匀，再抽回等量。
  // 只在 phase==='mulligan' 时允许，uids 为要换掉的牌。换牌后 phase 仍是 mulligan，
  // 等双方都调度完由 UI 调 endMulligan() 正式开打。
  function mulligan(state, player, uids) {
    if (state.phase !== 'mulligan') return false;
    const side = state.players[player];
    // UI 从对象键取出来的 uid 是字符串，这里统一转成数字再比对
    const set = new Set((uids || []).map(function (u) { return Number(u); }));
    const keep = [];
    const returned = [];
    for (const c of side.hand) {
      if (set.has(c.uid)) returned.push(c);
      else keep.push(c);
    }
    if (returned.length === 0) {
      emit(state, 'mulligan', { player: player, kept: side.hand.length, changed: 0 });
      return true;
    }
    side.hand = keep;
    for (const c of returned) side.deck.push(c);
    shuffleArray(side.deck);
    emit(state, 'mulligan', { player: player, kept: keep.length, changed: returned.length });
    drawCards(state, player, returned.length, 'mulligan');
    return true;
  }

  // 双方调度完毕：进入对局并开始第 1 回合。
  function endMulligan(state) {
    if (state.phase !== 'mulligan') return false;
    state.phase = 'playing';
    startTurn(state);
    return true;
  }

  function beginGame(state, opts) {
    opts = opts || {};
    bindState(state);
    state.firstPlayer = state.active;
    const first = state.active;
    // 开局洗切：默认洗，opts.shuffle === false 时保留传入顺序（测试用）
    if (opts.shuffle !== false) {
      shuffleDeck(state, 0, 'gameStart');
      shuffleDeck(state, 1, 'gameStart');
    }
    drawCards(state, first, 4);
    drawCards(state, other(first), 5);
    // 「携带本牌时，起始手牌必定抽出卡组中的一张」（赞达尔·壹·桑原）：
    // 初始抽牌后若它还在牌库里，就和手牌随机一张换位置，保证开局手上有一张。
    for (let p = 0; p < 2; p++) {
      const side = state.players[p];
      if (side.hand.some(function (c) { const d = getDef(c); return d && d.guaranteeOpeningHand; })) continue;
      const idx = side.deck.findIndex(function (c) { const d = getDef(c); return d && d.guaranteeOpeningHand; });
      if (idx < 0) continue;
      const picked = side.deck.splice(idx, 1)[0];
      if (side.hand.length === 0) {
        side.hand.push(picked);
      } else {
        const slot = Math.floor(Math.random() * side.hand.length);
        const out = side.hand[slot];
        side.hand[slot] = picked;
        side.deck.splice(Math.min(idx, side.deck.length), 0, out);
      }
      emit(state, 'draw', { player: p, uid: picked.uid, defId: picked.defId, source: 'opening' });
    }
    // 流光忆庭阵营能力：开场获得「空光锥」（不占格子、不可被效果破坏/消失）
    for (let p = 0; p < 2; p++) {
      if (state.players[p].faction === 'memoria') {
        state.players[p].hollowCone = true;
        emit(state, 'hollowCone', { player: p });
      }
    }
    // 开局手牌调度：deferMulligan 时停在 mulligan 阶段，等 UI/调用方换牌后 endMulligan
    if (opts.deferMulligan) {
      state.phase = 'mulligan';
    } else {
      state.phase = 'playing';
      startTurn(state);
    }
    return state;
  }

  function startTurn(state) {
    bindState(state);
    state.turn += 1;
    const player = state.active;
    const side = state.players[player];
    side.turnsTaken += 1;

    // 费用上限可被卡牌效果提高（远期合约、强制合作等）
    const cap = MAX_ENERGY + (side.maxEnergyBonus || 0);
    side.maxEnergy = Math.min(cap, side.maxEnergy + 1);
    side.spellsThisTurn = 0;
    let available = side.maxEnergy;
    if (side.energyPenaltyNextTurn > 0) {
      available = Math.max(0, available - side.energyPenaltyNextTurn);
      side.energyPenaltyNextTurn = 0;
    }
    side.energy = available;

    // 资本与负债的「利息」：每有5点，回合开始各+1
    if (side.capital >= 5) gainCapital(state, player, Math.floor(side.capital / 5), 'interest');
    if (side.debt >= 5) gainDebt(state, player, Math.floor(side.debt / 5), 'interest');
    side.evolvedThisTurn = false;
    // 延迟召唤（不死的王储：退场时预约「下下个回合开始时」回来）。
    // 按自己的回合数结算，在抽牌之前入场，避免因手牌已满而丢掉。
    if (side.delayedSummons && side.delayedSummons.length) {
      const due = side.delayedSummons.filter(function (d) { return d.atTurn <= side.turnsTaken; });
      if (due.length) {
        side.delayedSummons = side.delayedSummons.filter(function (d) { return d.atTurn > side.turnsTaken; });
        due.forEach(function (d) {
          for (let i = 0; i < (d.count || 1); i++) {
            if (side.field.length >= MAX_FIELD) break;
            enterField(state, player, makeCard(d.defId), false);
          }
        });
      }
    }
    for (const card of side.field) {
      // 解除「入场当回合不能攻击」，否则普通角色永远出不了手
      card.canAttack = true;
      card.enteredThisTurn = false;
      card.attackTriggeredThisTurn = false;
      card.attackedThisTurn = false;
      card.attacksUsedThisTurn = 0;
      card.spellBoostUsed = false;
      // 临时攻击加成只在获得它的回合有效
      if (card.tempAttackBonus) {
        card.attack -= card.tempAttackBonus;
        card.tempAttackBonus = 0;
      }
    }
    if (evolveGateOpen(state, player) && !side.evolveEnabled) {
      side.evolveEnabled = true;
      side.evolveLeft = evolveMaxFor(state, player);
    }
    emit(state, 'turnStart', { player: player, turn: state.turn });

    drawCards(state, player, 1);

    // 奥迹 DOT：在该玩家回合开始时结算
    tickArcana(state, player);
    tickAilments(state, player);
    cleanupDeaths(state);

    // 弱点修改持续回合数递减
    if (side.weaknessTurns > 0) side.weaknessTurns -= 1;

    for (const card of side.field.slice()) {
      const def = getDef(card);
      if (def.onTurnStart) def.onTurnStart(state, player, card);
      if (def.duration > 0) {
        card.duration -= 1;
        if (card.duration <= 0) leaveField(state, player, card, 'expired');
      }
    }
    // 螺丝咕姆：本卡在手牌中，回合开始时累积 1 研究进度
    for (const card of side.hand.slice()) {
      const def = getDef(card);
      if (def.onTurnStartInHand) def.onTurnStartInHand(state, player, card);
    }
    cleanupDeaths(state);
  }

  function endTurn(state) {
    if (state.phase === 'over') return;
    const player = state.active;
    const side = state.players[player];
    // 空光锥：回合结束时，每点未使用费用累积 1 点忆质
    if (side.hollowCone && side.energy > 0) {
      gainMemory(state, player, side.energy, 'hollowCone:unusedEnergy');
    }

    for (const card of side.field.slice()) {
      const def = getDef(card);
      if (def.onTurnEnd) def.onTurnEnd(state, player, card);
      // 「一回合可攻击 N 次」只在该回合有效，回合结束恢复为 1 次
      card.extraAttacks = 0;
    }
    // 「敌方回合结束时」观察钩子（卡包二·砂金）：对场上的卡牌拥有者触发
    const foe = other(player);
    for (const card of state.players[foe].field.slice()) {
      const fdef = getDef(card);
      if (typeof fdef.onEnemyTurnEnd === 'function') {
        fdef.onEnemyTurnEnd(state, foe, card);
      }
    }
    // 强烈震荡只持续一回合：在该角色的回合结束时清除
    for (const card of side.field.slice()) card.strongStagger = 0;
    side.leaderStrongStagger = 0;
    // 星际和平公司阵营能力：回合结束时，剩余费用优先偿还负债，
    // 抵完负债还有剩的部分才转成资本（只有实际获得的资本才回血）
    if (side.faction === 'ipc' && side.energy > 0) {
      const paid = reduceDebt(state, player, side.energy, 'faction:ipc:unusedEnergy:debt');
      const remainder = side.energy - paid;
      if (remainder > 0) gainCapital(state, player, remainder, 'faction:ipc:unusedEnergy');
    }
    // 言灵复制体的回合结束去向：旧版消失，新版进入预见区并结算被翻开效果
    for (const card of side.hand.slice()) {
      if (card.tempForesight) {
        const idx = side.hand.indexOf(card);
        if (idx >= 0) side.hand.splice(idx, 1);
        addToForesight(state, player, card, true);
      } else if (card.tempVanishing) {
        vanishHandCard(state, player, card, 'tempVanishing');
      }
    }
    cleanupDeaths(state);
    if (state.phase === 'over') return;

    state.active = other(player);
    startTurn(state);
  }

  // ---------------------------------------------------------------------------
  // 通用效果原语（卡表可直接调用）
  // ---------------------------------------------------------------------------

  const FX = {
    draw: function (state, player, n) { return drawCards(state, player, n); },

    // 卡牌自定义事件：让卡表（cards-*.js）也能往战斗日志 / 前端特效里写东西。
    // 以前卡表只能靠现成的 FX，想提示「某某效果发动了」得绕一大圈。
    emit: function (state, type, payload) { return emit(state, type, payload); },
    notify: function (state, text, player) { return notify(state, text, player); },

    // 从牌底抽一张（终末的拨动）
    drawBottom: function (state, player) {
      const side = state.players[player];
      if (!side.deck.length) return null;
      const card = side.deck.pop();
      if (side.hand.length >= HAND_LIMIT) {
        side.graveyard.push(card);
        emit(state, 'burn', { player: player, defId: card.defId });
        return null;
      }
      side.hand.push(card);
      notifyAddedToHand(state, player, card, 'bottom');
      emit(state, 'draw', { player: player, uid: card.uid, defId: card.defId, source: 'bottom' });
      return card;
    },

    // 翻开牌底的一张：临时移到牌顶后走正常翻开流程
    revealBottom: function (state, player) {
      const side = state.players[player];
      if (!side.deck.length) return false;
      const idx = side.deck.length - 1;
      const card = side.deck[idx];
      // 「翻开牌库底的那一张」就是它本人：盖回标记要清掉，
      // 旧实现把它挪到牌顶再走 revealTop，遇到这张牌被盖回过时会翻到别人。
      card.returned = false;
      return resolveOneReveal(state, player, idx, card);
    },

    // 变形手牌：保留 uid / 费用修正，其余按新卡重建（999 卡带）
    transformHandCard: function (state, player, uid, newDefId, mutate) {
      const loc = findCard(state, uid);
      if (!loc || loc.zone !== 'hand') return false;
      const old = loc.card;
      const fresh = makeCard(newDefId);
      const keepUid = old.uid, keepCostMod = old.costMod || 0;
      const keepExtra = old.extraCostMod || {};
      Object.keys(old).forEach(function (k) { delete old[k]; });
      Object.assign(old, fresh);
      old.uid = keepUid;
      old.costMod = keepCostMod;
      old.extraCostMod = keepExtra;
      if (typeof mutate === 'function') mutate(old);
      emit(state, 'transform', { player: player, uid: old.uid, defId: newDefId });
      return old;
    },

    // 把场上/预见区的牌洗回其拥有者牌库，不触发离场效果
    shuffleIntoDeck: function (state, uid) {
      const loc = findCard(state, uid);
      if (!loc) return false;
      // 「无法被洗回牌库」的卡（黑域的帝王）直接免疫
      if (getDef(loc.card).noShuffle) return false;
      const side = state.players[loc.player];
      if (loc.zone === 'field') {
        // 从场上洗回牌组属于「退场时」，必须走离场钩子；离场默认入墓，这里再取出来
        leaveField(state, loc.player, loc.card, 'shuffled');
        const gi = side.graveyard.indexOf(loc.card);
        if (gi >= 0) side.graveyard.splice(gi, 1);
      } else {
        const list = loc.zone === 'foresight' ? side.foresight : side.hand;
        const idx = list.indexOf(loc.card);
        if (idx < 0) return false;
        list.splice(idx, 1);
      }
      side.deck.push(loc.card);
      shuffleArray(side.deck);
      emit(state, 'shuffleIntoDeck', { player: loc.player, uid: loc.card.uid, defId: loc.card.defId });
      return true;
    },

    // 造一张新卡直接洗进牌库（呜呜伯：把同名卡塞回牌组，越洗越多）
    shuffleNewIntoDeck: function (state, player, defId, count) {
      count = count || 1;
      const side = state.players[player];
      for (let i = 0; i < count; i++) {
        const card = makeCard(defId);
        const at = Math.floor(Math.random() * (side.deck.length + 1));
        side.deck.splice(at, 0, card);
        emit(state, 'shuffleIntoDeck', { player: player, uid: card.uid, defId: defId });
      }
    },

    // 预见区与手牌等量交换（终末的拨动，自动取前 N 张）
    swapHandForesight: function (state, player, count) {
      const side = state.players[player];
      const n = Math.min(count || 0, side.hand.length, side.foresight.length);
      for (let i = 0; i < n; i++) {
        const h = side.hand[i], f = side.foresight[i];
        side.hand[i] = f;
        side.foresight[i] = h;
      }
      if (n) emit(state, 'swapHandForesight', { player: player, count: n });
      return n;
    },

    researchHand: function (state, player, n) { addResearchToHand(state, player, n); },

    researchSelf: function (state, player, card, n) { addResearch(state, card, n); },

    researchAllHandByThreshold: function (state, player, card, n) {
      addResearchToHand(state, player, n);
    },

    healLeader: function (state, player, n) { healLeader(state, player, n); },

    // 削减生命上限（呜呜伯）：上限降 n，当前血量不得超过新上限
    lowerLeaderMaxHp: function (state, player, n) {
      const side = state.players[player];
      side.leaderMaxHp = Math.max(1, (side.leaderMaxHp || 20) - n);
      if (side.leaderHp > side.leaderMaxHp) side.leaderHp = side.leaderMaxHp;
      emit(state, 'leaderMaxHp', { player: player, maxHp: side.leaderMaxHp, hp: side.leaderHp, amount: n });
      return side.leaderMaxHp;
    },

    damageEnemyLeader: function (state, player, n) {
      return damage(state, player, other(player), null, n);
    },

    // 对所有敌方「角色」（场上随从）造成伤害，不含道具和牌手。
    // 卡面写「所有敌人」（而不是「所有敌方角色」）时传 includeLeader=true —— 牌手也算敌人，
    // 见 designNotes 里的术语分工：敌人 = 敌方角色 + 敌方牌手。
    damageAllEnemies: function (state, player, n, includeLeader) {
      const enemy = other(player);
      for (const card of state.players[enemy].field.slice()) {
        if (getDef(card).type !== 'follower') continue;
        damage(state, player, enemy, card, n);
      }
      if (includeLeader) damage(state, player, enemy, null, n);
    },

    // 「随机敌人」：优先随机敌方角色，没有角色时打牌手
    damageRandomEnemy: function (state, player, n) {
      const enemy = other(player);
      const field = state.players[enemy].field.filter(function (c) {
        return getDef(c).type === 'follower' && !c.stealth && !c.untargetable;
      });
      if (field.length === 0) return damage(state, player, enemy, null, n);
      const target = field[Math.floor(Math.random() * field.length)];
      return damage(state, player, enemy, target, n);
    },

    // 「随机角色」：只打场上随从，牌手和道具都不是角色
    damageRandomFollower: function (state, player, n) {
      const enemy = other(player);
      const field = state.players[enemy].field.filter(function (c) {
        return getDef(c).type === 'follower' && !c.stealth && !c.untargetable;
      });
      if (field.length === 0) return 0;
      const target = field[Math.floor(Math.random() * field.length)];
      return damage(state, player, enemy, target, n);
    },

    // 直接对指定目标（角色或 null=牌手）造成伤害，供卡表按底层签名调用
    damage: function (state, sourcePlayer, targetPlayer, target, n) {
      return damage(state, sourcePlayer, targetPlayer, target, n);
    },

    damageTarget: function (state, player, targetUid, n) {
      if (!targetUid) return 0;
      const loc = findCard(state, targetUid);
      if (!loc || loc.card.stealth) return 0;
      return damage(state, player, loc.player, loc.card, n);
    },

    summon: function (state, player, defId, count, fromHand, mutate) {
      count = count || 1;
      for (let i = 0; i < count; i++) {
        if (state.players[player].field.length >= MAX_FIELD) break;
        const card = makeCard(defId);
        if (typeof mutate === 'function') mutate(card);
        enterField(state, player, card, !!fromHand);
        // 「我方角色召唤（忆灵）时」钩子（万帷网）：只认效果召唤，手牌打出不算
        if (!fromHand) {
          for (const w of state.players[player].field.slice()) {
            if (w.uid === card.uid) continue;
            const wdef = getDef(w);
            if (typeof wdef.onAllySummon === 'function') wdef.onAllySummon(state, player, w, card);
          }
        }
      }
    },

    // 场上变形：把一张场上卡换成另一个 defId，保留 uid / 进阶状态 / 攻击次数，
    // 身材与关键词按新卡面重置（繁育的孑遗、真蛰虫）。
    transformFieldCard: function (state, player, card, newDefId) {
      const loc = findCard(state, card.uid);
      if (!loc || loc.zone !== 'field') return null;
      const target = loc.card;
      const def = CARD_DEFS[newDefId];
      if (!def) return null;
      const fromDefId = target.defId;
      target.defId = newDefId;
      target.attack = def.attack || 0;
      target.health = def.health || 0;
      target.maxHealth = def.health || 0;
      target.keywords = (def.keywords || []).slice();
      target.canAttack = true;
      emit(state, 'transform', { player: loc.player, uid: target.uid, defId: newDefId, fromDefId: fromDefId });
      return target;
    },

    addToHand: function (state, player, defId, count, mutate) {
      count = count || 1;
      let last = null;
      for (let i = 0; i < count; i++) {
        if (state.players[player].hand.length >= HAND_LIMIT) break;
        const card = makeCard(defId);
        if (typeof mutate === 'function') mutate(card);
        state.players[player].hand.push(card);
        // 「由于其他卡牌效果加入手牌时」钩子：只有效果置入手牌才触发，抽牌不算。
        notifyAddedToHand(state, player, card, 'addToHand');
        emit(state, 'draw', { player: player, uid: card.uid, defId: card.defId, source: 'addToHand' });
        last = card;
      }
      return last;
    },

    gainEnergy: function (state, player, n) {
      const side = state.players[player];
      const cap = MAX_ENERGY + (side.maxEnergyBonus || 0);
      const before = side.energy;
      side.energy = Math.min(cap, side.energy + n);
      const gained = side.energy - before;
      emit(state, 'energy', { player: player, energy: side.energy });
      // 「我方牌手通过卡牌效果获得费用时」钩子（赛法利娅 → 等量资本）
      if (gained > 0) {
        for (const c of side.field.slice()) {
          const def = getDef(c);
          if (typeof def.onAllyEnergyGain === 'function') def.onAllyEnergyGain(state, player, c, gained);
        }
      }
      return gained;
    },

    selfDamage: function (state, player, card, n) {
      return damage(state, player, player, card, n);
    },

    drawFromDeckByTrait: function (state, player, trait, count) {
      count = count || 1;
      const side = state.players[player];
      let last = null;
      for (let k = 0; k < count; k++) {
        const idx = side.deck.findIndex(function (c) {
          const def = getDef(c);
          return def.traits && def.traits.indexOf(trait) >= 0;
        });
        if (idx < 0) break;
        const card = side.deck.splice(idx, 1)[0];
        if (side.hand.length >= HAND_LIMIT) {
          side.graveyard.push(card);
          emit(state, 'burn', { player: player, defId: card.defId });
          continue;
        }
        side.hand.push(card);
        emit(state, 'draw', { player: player, uid: card.uid, defId: card.defId, source: 'trait' });
        last = card;
      }
      return last;
    },

    // 按自定义条件从牌组抽牌（例如「抽一张以忆质为费用的卡」）
    drawFromDeckWhere: function (state, player, predicate, count, reason) {
      count = count || 1;
      const side = state.players[player];
      let last = null;
      for (let k = 0; k < count; k++) {
        const idx = side.deck.findIndex(function (c) { return !!predicate(getDef(c), c); });
        if (idx < 0) break;
        const found = side.deck.splice(idx, 1)[0];
        if (side.hand.length >= HAND_LIMIT) {
          side.graveyard.push(found);
          emit(state, 'burn', { player: player, defId: found.defId });
          continue;
        }
        side.hand.push(found);
        notifyAddedToHand(state, player, found, reason || 'predicate');
        emit(state, 'draw', {
          player: player, uid: found.uid, defId: found.defId,
          source: reason || 'predicate'
        });
        last = found;
      }
      return last;
    },

    revealTop: function (state, player, count, opts) { return revealTop(state, player, count, opts); },
    resolvePendingReveal: function (state, use) { return resolvePendingReveal(state, use); },
    // 翻开队列走完后才执行的续行（翻开可能被玩家打断）
    afterReveal: function (state, player, fn) { return afterReveal(state, player, fn); },
    addToForesight: function (state, player, card, resolve) { return addToForesight(state, player, card, resolve); },
    removeFromForesight: function (state, player, card) { return removeFromForesight(state, player, card); },
    requestHandChoice: function (state, player, opts) { return requestHandChoice(state, player, opts); },
    resolveHandChoice: function (state, uids) { return resolveHandChoice(state, uids); },
    requestForesightChoice: function (state, player, opts) { return requestForesightChoice(state, player, opts); },
    resolveForesightChoice: function (state, uids) { return resolveForesightChoice(state, uids); },
    // 预见区 → 手牌的统一入口（卡包二·葬仪知宾：费用归 0）
    moveForesightToHand: function (state, player, card, mutate) {
      const side = state.players[player];
      const idx = side.foresight.indexOf(card);
      if (idx < 0) return false;
      side.foresight.splice(idx, 1);
      if (side.hand.length >= HAND_LIMIT) {
        side.graveyard.push(card);
        emit(state, 'burn', { player: player, defId: card.defId, reason: 'handFull' });
        return false;
      }
      side.hand.push(card);
      if (typeof mutate === 'function') mutate(card);
      for (const watcher of side.field.slice()) {
        const wdef = getDef(watcher);
        if (typeof wdef.onForesightToHand === 'function') {
          wdef.onForesightToHand(state, player, watcher, card);
        }
      }
      notifyAddedToHand(state, player, card, 'foresight');
      emit(state, 'draw', { player: player, uid: card.uid, defId: card.defId, source: 'foresight' });
      return true;
    },
    requestDeckChoice: function (state, player, opts) { return requestDeckChoice(state, player, opts); },
    resolveDeckChoice: function (state, uid) { return resolveDeckChoice(state, uid); },
    tickAilments: function (state, player) { tickAilments(state, player); },

    // 附加触电/灼烧
    applyAilment: function (state, player, target, kind, n) {
      if (!target) {
        state.players[player]['leader' + (kind === 'shock' ? 'Shock' : 'Burn')] += n;
        notifyNegativeStatus(state, other(player), null, player);
        return;
      }
      target[kind] = (target[kind] || 0) + n;
      const loc = findCard(state, target.uid);
      if (loc) notifyNegativeStatus(state, other(loc.player), target, loc.player);
    },
    notifyNegativeStatus: notifyNegativeStatus,
    beginNegativeStatusBatch: beginNegativeStatusBatch,
    endNegativeStatusBatch: endNegativeStatusBatch,
    withNegativeStatusBatch: withNegativeStatusBatch,

    // 弱点修改（敌方牌手受伤 +1，持续 N 个回合）
    grantWeakness: function (state, player, n) {
      state.players[other(player)].weaknessTurns += n;
    },

    // 预见区与牌组对调（终末之人）
    swapForesightDeck: function (state, player) {
      const side = state.players[player];
      const tmp = side.deck;
      side.deck = side.foresight;
      side.foresight = tmp;
      for (const c of side.deck) c.returned = false;
      emit(state, 'swapForesight', { player: player, deck: side.deck.length, foresight: side.foresight.length });
    },

    // 把预见区的牌洗回牌组
    shuffleForesightToDeck: function (state, player, count) {
      const side = state.players[player];
      let moved = 0;
      for (let i = 0; i < count && side.foresight.length > 0; i++) {
        const idx = Math.floor(Math.random() * side.foresight.length);
        const card = side.foresight.splice(idx, 1)[0];
        card.returned = false;
        side.deck.push(card);
        moved++;
      }
      emit(state, 'shuffleBack', { player: player, count: moved });
      return moved;
    },

    gainCapital: function (state, player, n, reason) { return gainCapital(state, player, n, reason); },
    gainDebt: function (state, player, n, reason, opts) {
      return gainDebt(state, player, n, reason, opts);
    },
    reduceDebt: function (state, player, n, reason) { return reduceDebt(state, player, n, reason); },
    spendCapital: function (state, player, n, reason) { return spendCapital(state, player, n, reason); },
    gainHeat: function (state, player, n, reason) { return gainHeat(state, player, n, reason); },
    spendHeat: function (state, player, n, reason) { return spendHeat(state, player, n, reason); },
    gainShield: function (state, player, n) { return gainShield(state, player, n); },
    raiseMaxEnergy: function (state, player, n, reason) { return raiseMaxEnergy(state, player, n, reason); },

    // 一回合内追加攻击次数
    grantExtraAttack: function (card, n) {
      card.extraAttacks = (card.extraAttacks || 0) + n;
      card.canAttack = true;
    },

    // 攻击护盾以外的减伤（无视护盾的伤害）
    damageLeaderIgnoringShield: function (state, player, n) {
      return damage(state, player, other(player), null, n, { ignoreShield: true });
    },

    gainMemory: function (state, player, n, reason) { return gainMemory(state, player, n, reason); },

    spendMemory: function (state, player, n, reason, triggerHooks) {
      return spendMemory(state, player, n, reason, triggerHooks);
    },

    hasMemory: function (state, player, n) { return hasMemory(state, player, n); },

    // 给敌方角色/牌手附加奥迹层数：整批算一次附加行为
    applyArcana: function (state, player, n, opts) {
      opts = opts || {};
      const enemy = other(player);
      withNegativeStatusBatch(state, function () {
        for (const c of state.players[enemy].field) {
          if (c.stealth) continue;
          c.arcana += n;
          notifyNegativeStatus(state, player, c, enemy);
        }
        if (opts.leader !== false) {
          state.players[enemy].leaderArcana += n;
          notifyNegativeStatus(state, player, null, enemy);
        }
      });
    },

    tickArcana: function (state, player) { tickArcana(state, player); },

    vanishHandCard: function (state, player, card, reason) { return vanishHandCard(state, player, card, reason); },

    // 手牌消失（按 uid 或随机）
    vanishHandByUid: function (state, player, uid) {
      const loc = findCard(state, uid);
      if (!loc || loc.zone !== 'hand') return false;
      return vanishHandCard(state, player, loc.card, 'effect');
    },

    vanishRandomHand: function (state, player) {
      const hand = state.players[player].hand;
      if (hand.length === 0) return false;
      const card = hand[Math.floor(Math.random() * hand.length)];
      return vanishHandCard(state, player, card, 'random');
    },

    gainCooperation: function (state, player, n) {
      const side = state.players[player];
      side.cooperation += n;
      emit(state, 'cooperation', { player: player, value: side.cooperation, amount: n });
      return side.cooperation;
    },

    // 效果破坏（如"与其一起破坏"）：effectProof 的角色免疫
    destroy: function (state, player, uid) {
      const loc = findCard(state, uid);
      if (!loc || loc.zone !== 'field') return false;
      if (loc.card.effectProof) return false;
      loc.card.health = 0;
      cleanupDeaths(state);
      return true;
    },

    // 场上「消失」：不是破坏。按引擎既有约定，reason 'vanished' 只触发
    // 「退场时」onExit，不触发「退场效果」onLeave。
    // 带抗性（effectProof）的角色可以挡下效果消失 —— 银狼·lv999 的写法就靠这条。
    vanishCard: function (state, player, uid) {
      const loc = findCard(state, uid);
      if (!loc || loc.zone !== 'field') return false;
      if (loc.card.effectProof) return false;
      leaveField(state, loc.player, loc.card, 'vanished');
      return true;
    },

    // 裂伤：叠在目标身上，每回合按层数掉血且层数不递减。
    // targetUid 传 null 表示挂在牌手身上（「敌人」包含牌手时用）。
    grantWound: function (state, player, targetUid, n) {
      n = n || 1;
      if (targetUid === null || targetUid === undefined) {
        const side = state.players[other(player)];
        side.leaderWound = (side.leaderWound || 0) + n;
        emit(state, 'wound', {
          player: other(player), uid: null, defId: null,
          amount: n, total: side.leaderWound
        });
        notifyNegativeStatus(state, player, null, other(player));
        return side.leaderWound;
      }
      const loc = findCard(state, targetUid);
      if (!loc || loc.zone !== 'field') return 0;
      const card = loc.card;
      if (getDef(card).type !== 'follower') return 0;
      card.wound = (card.wound || 0) + n;
      emit(state, 'wound', {
        player: loc.player, uid: card.uid, defId: card.defId,
        amount: n, total: card.wound
      });
      notifyNegativeStatus(state, player, card, loc.player);
      return card.wound;
    },

    // 分配伤害：把 n 点伤害分摊给若干目标（神君的"分配x点伤害"）。
    // preferFollowers=true 时严格先分给敌方角色，角色死光/不存在才溢出到牌手，
    // 对应「All in！敬炽烈一夏」写明的「优先分配角色」。
    distributeDamage: function (state, player, n, includeLeader, preferFollowers) {
      const enemy = other(player);
      // 只分摊给敌方角色：道具（护符）没有血量、不受伤害，分给它等于把伤害吞掉。
      const targets = state.players[enemy].field.filter(function (c) {
        return getDef(c).type === 'follower' && !c.stealth && !c.untargetable;
      }).map(function (c) {
        return { card: c };
      });
      if (preferFollowers) {
        const living = targets.slice();
        let left = n;
        let dealt = 0;
        let idx = 0;
        while (left > 0 && living.length > 0) {
          const at = idx % living.length;
          const t = living[at];
          const stillThere = findCard(state, t.card.uid) && t.card.health > 0;
          if (t.card.damageImmune || !stillThere) {
            living.splice(at, 1);
            idx = 0;
            continue;
          }
          dealt += damage(state, player, enemy, t.card, 1);
          left -= 1;
          idx += 1;
          if (t.card.health <= 0 || !findCard(state, t.card.uid)) {
            const after = living.indexOf(t);
            if (after >= 0) living.splice(after, 1);
            idx = 0;
          }
        }
        if (left > 0 && includeLeader) dealt += damage(state, player, enemy, null, left);
        return dealt;
      }
      if (includeLeader) targets.push({ leader: true });
      if (targets.length === 0) return 0;
      const weights = new Array(n).fill(0).map(function () {
        return targets[Math.floor(Math.random() * targets.length)];
      });
      const tally = {};
      for (const t of weights) {
        const key = t.leader ? 'leader' : t.card.uid;
        tally[key] = (tally[key] || 0) + 1;
      }
      let dealt = 0;
      for (const key in tally) {
        if (key === 'leader') {
          dealt += damage(state, player, enemy, null, tally[key]);
        } else {
          // 对象键会把 uid 变成字符串；findCard 用严格相等，必须转回数字
          const loc = findCard(state, Number(key));
          if (loc && loc.zone === 'field') dealt += damage(state, player, enemy, loc.card, tally[key]);
        }
      }
      return dealt;
    },

    gainFuel: function (state, player, n, reason) { return gainFuel(state, player, n, reason); },

    spendFuel: function (state, player, n, reason) { return spendFuel(state, player, n, reason); },

    hasFuel: function (state, player, n) { return hasFuel(state, player, n); },

    restoreEvolve: function (state, player) { return restoreEvolve(state, player); },

    // 给一张牌加费用修正（使所有某卡费用-1）
    reduceCostByDefId: function (state, player, defId, amount) {
      const side = state.players[player];
      const apply = function (card) { if (card.defId === defId) card.costMod -= amount; };
      side.hand.forEach(apply);
      side.deck.forEach(apply);
      emit(state, 'costReduce', { player: player, defId: defId, amount: amount });
    },

    // 自动进阶（长夜：回合结束时消耗1忆质自动进阶），不占用进阶次数
    autoEvolve: function (state, player, card, fuelCost) {
      if (!card || card.evolved || getDef(card).type !== 'follower') return false;
      // 可选的燃料代价（瓦尔特·杨入场自动进阶）：
      // 获取开拓燃料的优先级更高，已在 playCard 开头 / 更早的卡牌效果处结算；
      // 这里燃料不足则整个自动进阶（含「进阶时」效果与消耗燃料钩子）都不发动。
      if (fuelCost > 0 && !spendFuel(state, player, fuelCost, 'autoEvolve:' + card.defId)) return false;
      // 「进阶时」也可能需要目标/选项，默认选择必须在 evolved 置位前算好
      const autoTarget = defaultAdvanceTarget(state, player, card.uid);
      const asp = describeAdvanceChoice(state, player, card.uid);
      const autoOption = (asp && asp.kind === 'option' && asp.options.length) ? 0 : undefined;
      card.evolved = true;
      card.attack += 1;
      card.health += 1;
      card.maxHealth += 1;
      card.canAttack = true;
      emit(state, 'evolve', { player: player, uid: card.uid, defId: card.defId, mode: 'auto' });
      const def = getDef(card);
      // 自动进阶不触发「进阶效果」，但仍触发「进阶时」
      if (def.onEvolve) def.onEvolve(state, player, card, autoTarget, autoOption);
      notifyAllyAdvanceInHand(state, player, card);
      return true;
    },

    // 建立双人舞（互相绑定）
    linkDuet: function (state, player, uidA, uidB) {
      const a = findCard(state, uidA);
      const b = findCard(state, uidB);
      if (!a || !b || a.zone !== 'field' || b.zone !== 'field') return false;
      a.card.duetPartnerUid = b.card.uid;
      b.card.duetPartnerUid = a.card.uid;
      emit(state, 'duet', { player: player, a: a.card.uid, b: b.card.uid });
      return true;
    },

    // 本回合临时 +攻（回合开始重置）
    tempAttack: function (card, n) {
      card.attack += n;
      card.tempAttackBonus = (card.tempAttackBonus || 0) + n;
    },

    // 使一个角色获得潜伏
    grantStealth: function (card) { card.stealth = true; },

    // 恢复一个角色的所有攻击次数
    refreshAttack: function (card) { card.canAttack = true; },

    // 复制一张牌加入手牌（记忆抽取）
    copyToHand: function (state, player, defId, mutate) {
      if (state.players[player].hand.length >= HAND_LIMIT) return null;
      const card = makeCard(defId);
      if (typeof mutate === 'function') mutate(card);
      state.players[player].hand.push(card);
      notifyAddedToHand(state, player, card, 'copy');
      emit(state, 'draw', { player: player, uid: card.uid, defId: card.defId, source: 'copy' });
      return card;
    },

    // 一起破坏：我方角色与指定敌方角色同时破坏
    mutualDestroy: function (state, player, selfUid, targetUid) {
      const selfLoc = findCard(state, selfUid);
      const targetLoc = findCard(state, targetUid);
      if (selfLoc && selfLoc.card.health > 0) selfLoc.card.health = 0;
      if (targetLoc && targetLoc.card.health > 0 && !targetLoc.card.stealth) targetLoc.card.health = 0;
      cleanupDeaths(state);
    },

    // 随机召唤三个不同的本次战斗已被击败的无名客角色
    // 注意：先按 id 去重再抽，否则池子里有同名时会抽空、makeCard(undefined) 直接炸
    summonDefeatedNameless: function (state, player, count, mutate) {
      const side = state.players[player];
      const pool = [];
      for (const id of side.defeatedNameless) {
        if (id && pool.indexOf(id) < 0) pool.push(id);
      }
      const want = Math.min(count || 3, pool.length);
      const picked = [];
      for (let i = 0; i < want; i++) {
        if (!pool.length) break;
        if (side.field.length >= MAX_FIELD) break;
        const idx = Math.floor(Math.random() * pool.length);
        const defId = pool.splice(idx, 1)[0];
        if (!defId) break;
        picked.push(defId);
        const card = makeCard(defId);
        if (typeof mutate === 'function') mutate(card);
        enterField(state, player, card, false);
      }
      return picked;
    },

    // -------------------------------------------------------------------------
    // 中立卡通用原语
    // -------------------------------------------------------------------------

    // 从牌组中检索符合条件的卡加入手牌（filterFn(card, def) -> bool）
    searchDeckToHand: function (state, player, filterFn, count) {
      const side = state.players[player];
      const want = count || 1;
      let found = 0;
      for (let i = 0; i < side.deck.length && found < want;) {
        const card = side.deck[i];
        if (filterFn(card, getDef(card))) {
          if (side.hand.length >= HAND_LIMIT) break;
          side.deck.splice(i, 1);
          side.hand.push(card);
          notifyAddedToHand(state, player, card, 'search');
          emit(state, 'draw', { player: player, uid: card.uid, defId: card.defId, source: 'search' });
          found += 1;
        } else {
          i += 1;
        }
      }
      return found;
    },

    // 将一张手牌置于牌组底部；不指定则取最右手牌
    putHandToDeckBottom: function (state, player, card) {
      const side = state.players[player];
      const target = card || side.hand[side.hand.length - 1];
      if (!target) return null;
      const idx = side.hand.indexOf(target);
      if (idx < 0) return null;
      side.hand.splice(idx, 1);
      side.deck.push(target);
      emit(state, 'putBack', { player: player, uid: target.uid, defId: target.defId });
      return target;
    },

    // 免死次数（换境桂冠）
    grantDeathWard: function (state, player, n) {
      const side = state.players[player];
      side.deathWard += (n || 1);
      emit(state, 'deathWardGrant', { player: player, total: side.deathWard });
      return side.deathWard;
    },

    // 将全部手牌洗回牌组，然后抽等量（闪耀的偏方三八面骰）
    shuffleHandIntoDeck: function (state, player) {
      const side = state.players[player];
      const n = side.hand.length;
      while (side.hand.length) side.deck.push(side.hand.pop());
      for (let i = side.deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = side.deck[i];
        side.deck[i] = side.deck[j];
        side.deck[j] = t;
      }
      emit(state, 'shuffleHand', { player: player, count: n });
      drawCards(state, player, n);
      return n;
    },

    // 查看牌组顶 count 张，取一张入手（无 UI 时取费用最高者），其余置于牌组底部
    pickFromTop: function (state, player, count, opts) {
      const side = state.players[player];
      const n = Math.min(count || 3, side.deck.length);
      if (n === 0) return null;
      const taken = side.deck.splice(0, n);
      // 人类玩家：真的让他从这几张里挑一张（UI 弹三选一）
      if (side.interactive && !(opts && opts.auto)) {
        state.pendingPick = {
          kind: 'deckTop',
          player: player,
          cards: taken,
          uids: taken.map(function (c) { return c.uid; }),
          source: (opts && opts.source) || 'pickTop',
          prompt: (opts && opts.prompt) || '选择一张加入手牌（其余置于牌组底部）'
        };
        emit(state, 'pickAsk', {
          player: player, count: taken.length,
          defIds: taken.map(function (c) { return c.defId; })
        });
        return null;
      }
      taken.sort(function (a, b) { return (getDef(b).cost || 0) - (getDef(a).cost || 0); });
      const pick = taken.shift();
      putPickedToHand(state, player, pick);
      for (const c of taken) side.deck.push(c);
      emit(state, 'pickTop', { player: player, defId: pick.defId, offered: n, rest: taken.length });
      return pick;
    },

    // 玩家在三选一里点了一张
    resolvePendingPick: function (state, uid) { return resolvePendingPick(state, uid); },

    // 牌手侧全部「非能量资源」摘要，含手牌研究进度总和。
    // 这是中立卡读取阵营资源的唯一入口 —— 卡牌只按 label 展示、按 key 派发，不认识具体阵营。
    resourceEntries: function (state, player) {
      const s = state.players[player];
      const research = s.hand.reduce(function (a, c) { return a + (c.research || 0); }, 0);
      return [
        { key: 'fuel', label: '开拓燃料', value: s.fuel || 0 },
        { key: 'cooperation', label: '协作', value: s.cooperation || 0 },
        { key: 'memory', label: '忆质', value: s.memory || 0 },
        { key: 'capital', label: '资本', value: s.capital || 0 },
        { key: 'debt', label: '负债', value: s.debt || 0 },
        { key: 'heat', label: '热意', value: s.heat || 0 },
        { key: 'shield', label: '护盾', value: s.shield || 0 },
        { key: 'foresight', label: '预见区卡牌', value: s.foresight.length },
        { key: 'research', label: '手牌研究进度', value: research }
      ];
    },

    // 数值最高的一种资源（并列取靠前者）
    bestResource: function (state, player) {
      let best = null;
      for (const entry of FX.resourceEntries(state, player)) {
        if (entry.value <= 0) continue;
        if (!best || entry.value > best.value) best = entry;
      }
      return best;
    },

    // 按 key 增加一种资源；研究进度改为「所有手牌 +n」
    addResource: function (state, player, key, n) {
      switch (key) {
        case 'fuel': return gainFuel(state, player, n, 'neutral:resource');
        case 'cooperation': return FX.gainCooperation(state, player, n);
        case 'memory': return gainMemory(state, player, n, 'neutral:resource');
        case 'capital': return gainCapital(state, player, n, 'neutral:resource');
        case 'heat': return gainHeat(state, player, n, 'neutral:resource');
        case 'shield': return gainShield(state, player, n);
        case 'research': return addResearchToHand(state, player, n);
        default: return null;
      }
    }
  };

  const CardEngine = {
    CARD_DEFS: CARD_DEFS,
    RESEARCH_THRESHOLD: RESEARCH_THRESHOLD,
    CAPTAIN_ID: CAPTAIN_ID,
    registerCards: registerCards,
    getDef: getDef,
    makeCard: makeCard,
    createGame: createGame,
    beginGame: beginGame,
    mulligan: mulligan,
    endMulligan: endMulligan,
    shuffleDeck: shuffleDeck,
    shuffleArray: shuffleArray,
    validateDeck: validateDeck,
    DECK_SIZE: DECK_SIZE,
    HAND_LIMIT: HAND_LIMIT,
    MAX_COPIES: MAX_COPIES,
    MAX_EVOLVE: MAX_EVOLVE,
    isToken: isToken,
    isDotCard: isDotCard,
    factionLabel: factionLabel,
    FACTION_NAME: FACTION_NAME,
    startTurn: startTurn,
    endTurn: endTurn,
    bindState: bindState,
    conditionReady: conditionReady,
    canPlay: canPlay,
    playCard: playCard,
    describeChoice: describeChoice,
    defaultChoiceFromSpec: defaultChoiceFromSpec,
    canAttack: canAttack,
    canHitLeader: canHitLeader,
    enteredThisTurn: enteredThisTurn,
    attack: attack,
    canEvolve: canEvolve,
    evolveGateOpen: evolveGateOpen,
    evolveMaxFor: evolveMaxFor,
    evolve: evolve,
    evolveMode: evolveMode,
    describeAdvanceChoice: describeAdvanceChoice,
    defaultAdvanceTarget: defaultAdvanceTarget,
    restoreEvolve: restoreEvolve,
    gainMemory: gainMemory,
    spendMemory: spendMemory,
    hasMemory: hasMemory,
    tickArcana: tickArcana,
    revealTop: revealTop,
    resolvePendingReveal: resolvePendingReveal,
    resolvePendingPick: resolvePendingPick,
    requestHandChoice: requestHandChoice,
    resolveHandChoice: resolveHandChoice,
    requestForesightChoice: requestForesightChoice,
    resolveForesightChoice: resolveForesightChoice,
    requestDeckChoice: requestDeckChoice,
    resolveDeckChoice: resolveDeckChoice,
    afterReveal: afterReveal,
    addToForesight: addToForesight,
    removeFromForesight: removeFromForesight,
    tickAilments: tickAilments,
    gainCapital: gainCapital,
    gainDebt: gainDebt,
    reduceDebt: reduceDebt,
    spendCapital: spendCapital,
    gainHeat: gainHeat,
    gainShield: gainShield,
    gainFuel: gainFuel,
    spendFuel: spendFuel,
    hasFuel: hasFuel,
    applyFactionAbility: applyFactionAbility,
    drawCards: drawCards,
    addResearch: addResearch,
    addResearchToHand: addResearchToHand,
    effectiveCost: effectiveCost,
    findCard: findCard,
    damage: damage,
    healLeader: healLeader,
    enterField: enterField,
    leaveField: leaveField,
    cleanupDeaths: cleanupDeaths,
    emit: emit,
    FX: FX
  };

  root.CardEngine = CardEngine;
  if (typeof module !== 'undefined' && module.exports) module.exports = CardEngine;
})(typeof window !== 'undefined' ? window : globalThis);
