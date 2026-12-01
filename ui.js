(function () {
  'use strict';

  const E = window.CardEngine;
  const FX = E.FX;
  const AI = window.CardAI;

  // PvP 加入者坐 1 号位；所有 UI 判断都走这两个动态座位常量。
  let PLAYER = 0;
  let ENEMY = 1;
  const SLOTS = 5;

  // 阵营配置：mech 是阵营专属资源/机制名，ability 是官方规则原文的整理版
  const FACTIONS = [
    {
      key: 'scholar', name: '银河学者', deck: 'GALAXY_SCHOLAR_DECK', faction: 'scholar',
      mech: '研究',
      ability: '部分卡牌拥有「研究」效果：每使用一张法术，就为手牌中其他研究卡各自累积 1 点研究进度；' +
        '被打出的研究法术按打出前的进度结算。研究进度达到卡牌要求的数值后，才能吃到额外收益（多抽牌、加攻、追加伤害等）。',
      tip: '研究进度挂在手牌里的那张卡上，越早打出去越吃亏 —— 先攒法术，再落牌。'
    },
    {
      key: 'train', name: '星穹列车', deck: 'STAR_TRAIN_DECK', faction: 'star_train',
      mech: '开拓燃料',
      ability: '使用卡牌时，若这张卡是本次对战中第一次被使用，则获得「其原始费用」数量的开拓燃料。' +
        '开拓燃料不是能量，只能被卡牌效果消耗，用来代替进阶次数、追加伤害、召唤道具等。' +
        '获得燃料优先级最高：先返还，再结算费用抵扣与卡牌消耗；燃料不足时对应效果不发动。',
      tip: '同一张卡整局只会返一次燃料 —— 想攒燃料就别急着打第二张同名卡。'
    },
    {
      key: 'xianzhou', name: '仙舟联盟', deck: 'XIANZHOU_DECK', faction: 'xianzhou',
      mech: '协作',
      ability: '每当有角色进入战场，获得 1 点协作。部分角色在协作达到条件时会强化或获取额外收益；' +
        '整体拥有强力的回血与铺场能力。',
      tip: '铺得越宽协作涨得越快，5 / 10 / 12 是常见的三个门槛。'
    },
    {
      key: 'memoria', name: '流光忆庭', deck: 'MEMORIA_DECK', faction: 'memoria',
      mech: '忆质 · 空光锥',
      ability: '开场时召唤一张不占格子、无法被效果破坏或消失的「空光锥」。' +
        '回合结束时每点未使用的费用让它累积 1 点忆质，我方手牌消失时也会累积等量忆质。' +
        '部分卡牌直接用忆质当费用，可以大量复制与消失卡牌。',
      tip: '费用留得越多忆质越多，但也意味着这回合没做事 —— 节奏取舍是这个阵营的核心。'
    },
    {
      key: 'ipc', name: '星际和平公司', deck: 'IPC_DECK', faction: 'ipc',
      mech: '资本 · 负债',
      ability: '可通过多种渠道把费用转化成「资本」；回合结束时若有剩余费用，优先偿还负债，剩余部分获得等量资本。' +
        '消耗资本时若资本不足，差额变成等量负债。' +
        '回合开始时每有 5 点负债 / 5 点资本，各获得 1 点负债 / 1 点资本。' +
        '获得负债时受到等量伤害，获得资本时回复等量血量；负债只能靠卡牌效果消除。',
      tip: '资本是弹药、负债是欠条 —— 爆发的那个回合之后，往往要花一整个回合还债。'
    },
    {
      key: 'starhunter', name: '星核猎手', deck: 'STARHUNTER_DECK', faction: 'starhunter',
      mech: '预见',
      ability: '通过卡牌效果翻开牌组顶部的牌时，可以选择让它们进入「预见」区或盖回；' +
        '盖回的牌再次被翻开时改为翻开下一张。翻开带「被翻开时」能力的牌时，' +
        '可以使用其能力或盖回，使用能力则该牌必须进入预见区。',
      tip: '预见区不是手牌 —— 有些卡只在预见区里才生效，别急着把它们洗回牌库。'
    }
  ];

  const TYPE_NAME = { follower: '角色', spell: '法术', amulet: '道具' };

  // 卡图占位用的派系色（等美术资源到位后换成真图）
  const ART_TINT = {
    scholar: '146, 108, 236',
    star_train: '86, 140, 235',
    xianzhou: '86, 196, 186',
    memoria: '196, 122, 222',
    ipc: '228, 172, 86',
    starhunter: '222, 96, 96',
    neutral: '140, 158, 184'
  };
  const KEYWORD_NAME = {
    rush: '突袭', storm: '极速', guard: '守护', stealth: '潜伏',
    lifesteal: '噬血', ignoreGuard: '无视守护', untargetable: '不会被效果选中',
    effectProof: '效果免疫',
    damageReduce: '减伤', damageImmune: '伤害免疫',
    poison: '死毒', research: '研究',
    unattackable: '无法被攻击', stagger: '震荡', strongStagger: '强烈震荡'
  };

  // 关键词解释：卡牌详情里按牌上实际拥有的关键词逐条展开，省得记规则
  const KEYWORD_TIP = {
    rush: '突袭：入场当回合可以攻击敌方角色，但不能攻击牌手',
    storm: '极速：入场当回合就能攻击，包括牌手',
    guard: '守护：敌方必须先攻击守护角色',
    lifesteal: '噬血：造成伤害时，牌手回复等量生命',
    ignoreGuard: '无视守护：攻击时可以越过守护角色',
    untargetable: '不会被效果选中：不能被指定为目标',
    effectProof: '效果免疫：不会被效果破坏 / 消失 / 洗回牌库',
    damageReduce: '减伤：受到的伤害减少',
    damageImmune: '伤害免疫：不会受到任何伤害，但依旧会被效果破坏',
    poison: '死毒：交战后无论是否击杀，都效果破坏交战角色（效果免疫可挡）',
    research: '研究：使用法术时，手牌中其他研究卡各 +1 研究进度；被打出的研究法术按打出前的进度结算',
    unattackable: '无法被攻击：不能成为攻击目标，但仍会被效果选中'
  };

  // 「美学底本」这类挂在角色身上的常驻效果，卡面上没有第二份文案，
  // 所以在浮窗/大图里原地展开一遍，写清它挂在谁身上、具体做什么。
  const AESTHETICS_TIP = '美学底本：该角色攻击时（攻击敌方角色或牌手都算），' +
    '若我方有未进阶的鉴映珍珠·真珠，消耗1点资本使其中1个自动进阶；' +
    '随后每有1个已进阶的真珠，获得1点资本。';

  // 状态效果：卡面角标、牌手 chip、卡牌浮窗、规则目录共用一份文案
  const STATUS_TIP = {
    burn: { name: '灼烧', text: '负面效果。回合开始时对附着者造成 1 点伤害，随后减少 1 层。' },
    wound: { name: '裂伤', text: '负面效果。回合开始时对附着者造成 1 点伤害，随后减少 1 层。' },
    shock: { name: '触电', text: '负面效果。回合开始时对附着者造成 1 点伤害，随后减少 1 层。' },
    arcana: { name: '奥迹', text: '回合开始时每层对附着者造成 1 点伤害，随后层数减半（向下取整，至少减少 1 层）。' },
    weakness: { name: '弱点修改', text: '受到的伤害 +1，持续若干回合。' },
    stagger: { name: '震荡', text: '叠加到 2 层时消耗 2 层，使目标进入「强烈震荡」：持续一回合无法攻击，且效果无效。' },
    strongStagger: { name: '强烈震荡', text: '持续一回合无法攻击，且效果无效；在该角色回合结束时解除。' }
  };

  // 首页「术语 / 规则」目录。关键词与阵营能力直接复用卡面提示和 FACTIONS，
  // 改卡面文案时这里自动跟着变，不会两边说两套话。
  const RULE_SECTIONS = [
    {
      id: 'basic', title: '对局基础',
      items: [
        ['胜利条件', '牌手初始 20 点生命，降到 0 即判负。需要抽牌而牌组已空时同样判负（少数卡反过来以此获胜）。'],
        ['牌组与构筑', '牌组正好 40 张，同名卡最多 3 张；衍生牌（无编号）不能编入。'],
        ['开局与调度', '随机先后手：先手抽 4 张、后手抽 5 张。开局可点选要换掉的牌并确认，洗回后重抽同样数量，也可以全部保留。'],
        ['费用', '每回合开始费用上限 +1 并把费用补满，基础上限 10。卡牌效果可以抬高上限，但「只抬上限、不回费」；未用完的费用不保留到下回合。'],
        ['手牌与战场', '手牌上限 9 张，超出的牌会直接进弃牌区；每方场上最多 5 个角色 / 道具。'],
        ['回合流程', '回合开始 → 抽牌与结算持续效果 → 出牌 / 攻击 / 进阶 → 按空格或点「结束回合」结算回合结束效果并交给对手。'],
        ['金色微光', '卡牌出现金色边框并缓慢闪光时，表示它的额外收益条件已经达成（例如研究进度或协作数达标、手牌里有四张原始费用相同的牌）。此时打出就能吃到对应加成，不用自己心算。']
      ]
    },
    {
      id: 'keyword', title: '关键词',
      items: Object.keys(KEYWORD_TIP).map(function (k) {
        return [KEYWORD_NAME[k] || k, KEYWORD_TIP[k]];
      })
    },
    {
      id: 'status', title: '状态效果',
      items: Object.keys(STATUS_TIP).map(function (k) {
        const st = STATUS_TIP[k];
        return [st.name, st.name + '：' + st.text];
      })
    },
    {
      id: 'timing', title: '进阶与时机',
      items: [
        ['进阶解锁', '按各自回合数算：先手第 5 回合起、后手第 4 回合起。先手 2 点、后手 3 点进阶次数，每回合最多手动进阶 1 次。'],
        ['进阶效果', '进阶后攻击 / 生命各 +1；本回合入场的角色进阶后获得「突进」，可以打敌方角色但仍不能打牌手。已经攻击过的角色不会因进阶恢复攻击次数。'],
        ['自动进阶', '由卡牌效果强制进阶不消耗进阶次数，也不占每回合 1 次的限制，但同样会触发「进阶时」能力。'],
        ['入场时 / 打出效果', '「入场时」任何方式入场都会触发；「打出效果」「从手牌打出时」只在从手牌打出时触发。'],
        ['攻击时 / 交战时 / 被攻击时', '「攻击时」是我方主动攻击时触发；「交战时」攻防双方都会触发；「被攻击时」只有防守方触发。'],
        ['美学底本', AESTHETICS_TIP],
        ['效果追击', '满足条件后立刻追加的一次攻击，属于卡牌效果攻击，不受「本回合入场不能打牌手」限制。'],
        ['衍生牌', '没有编号的牌由卡牌效果生成，不能编入牌组；「置入牌库再使用」的牌不在手牌里也可能被效果打出。']
      ]
    },
    {
      id: 'faction', title: '阵营资源',
      items: FACTIONS.map(function (f) {
        return {
          term: f.name + ' · ' + f.mech,
          desc: f.ability,
          hint: f.tip
        };
      })
    }
  ];

  // 卡面上的小图标：攻击力用剑，生命值用盾（比纯数字好认）
  const ICON = {
    sword: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true">' +
      '<path d="M12.9 1 15 1.2 14.8 3.3 7.7 10.4 5.6 8.3z" fill="currentColor"/>' +
      '<path d="M6.8 9.2 4.7 11.3l2.1 2.1 2.1-2.1z" fill="currentColor" opacity=".85"/>' +
      '<path d="M3.4 10.5 1 12.9 3.1 15l2.4-2.4z" fill="currentColor" opacity=".7"/></svg>',
    shield: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true">' +
      '<path d="M8 1.1 13.7 3v5.2c0 3.3-2.4 5.7-5.7 6.8C4.7 13.9 2.3 11.5 2.3 8.2V3z" fill="currentColor"/></svg>'
  };

  let state = null;
  let attackerUid = null;
  let selected = null;
  let aiTimer = null;
  let pvpMode = false;   // 房间对战期间彻底禁用本地 AI（含已排队的定时器）
  let logClearedAt = 0;
  // 战斗动画：只消费 render 之间新增的 log 事件，避免重复播放
  let fxLogIndex = 0;
  let fxHistory = [];
  // 开局手牌调度：记录玩家勾选要换掉的牌 uid
  let mulliganPicks = {};
  // 待确认的选择：{ card, spec, picked:[uid|null], options:[idx] }；
  // 进阶选目标时 card 为 null、改用 evolveUid
  let pending = null;

  // pending 结构都带 player；联机时只有归属本地座位的选择才该由我处理。
  function pendingMine(p) { return !!p && (p.player === undefined || p.player === PLAYER); }

  // 翻开 / 三选一 / 手牌选择 的弹窗要等玩家点，所以这段时间禁止其它操作
  function awaitingDecision() {
    if (!state) return false;
    return pendingMine(state.pendingReveal) || pendingMine(state.pendingPick) ||
      pendingMine(state.pendingHandChoice) || pendingMine(state.pendingForesightChoice) ||
      pendingMine(state.pendingDeckChoice);
  }

  const $ = function (id) { return document.getElementById(id); };
  const defOf = function (card) { return E.getDef(card); };

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  let toastTimer = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2300);
  }

  function nameOfDefId(defId) {
    const d = E.CARD_DEFS[defId];
    return d ? d.name : defId;
  }

  function findOnField(player, uid) {
    return state.players[player].field.filter(function (x) { return x.uid === uid; })[0] || null;
  }

  function findInHand(player, uid) {
    return state.players[player].hand.filter(function (x) { return x.uid === uid; })[0] || null;
  }

  function isMyTurn() {
    return state && state.phase !== 'over' && state.active === PLAYER;
  }

  function clearPending() {
    pending = null;
  }

  // 某个 uid 是不是当前待选目标的合法候选
  function isCandidate(uid) {
    if (!pending || !pending.spec.candidates) return false;
    return pending.spec.candidates.some(function (c) { return c.uid === uid; });
  }

  function isPicked(uid) {
    return !!pending && pending.picked.indexOf(uid) >= 0;
  }

  // 这张牌实际必须选几个目标（候选够就选满 count，不够就全选）
  function mustPick(spec) {
    const pool = spec.candidates.length + ((spec.allowLeader && spec.count === 1) ? 1 : 0);
    return Math.min(spec.count, pool);
  }

  // 已经选够数量（可以现在确认打出）
  function pendingReady() {
    if (!pending) return false;
    const spec = pending.spec;
    if (spec.kind === 'option') return pending.options.length >= spec.count;
    return pending.picked.length >= mustPick(spec);
  }

  function canHit(attacker, target, targetIsLeader) {
    if (!attacker) return false;
    const ignores = attacker.keywords.indexOf('ignoreGuard') >= 0 || attacker.ignoreGuard;
    const guards = state.players[ENEMY].field.filter(function (c) {
      return c.keywords.indexOf('guard') >= 0 && !c.stealth;
    });
    const mustHitGuard = guards.length > 0 && !ignores;

    if (targetIsLeader) {
      if (mustHitGuard || attacker.noLeaderAttack) return false;
      // 本回合入场的角色（突袭 / 进阶突进）只能攻击敌方角色
      if (E.canHitLeader && !E.canHitLeader(state, PLAYER, attacker.uid)) return false;
      return true;
    }
    if (!target || target.stealth || target.unattackable) return false;
    // 道具（护符）不能成为攻击目标
    if (defOf(target).type !== 'follower') return false;
    if (mustHitGuard) return target.keywords.indexOf('guard') >= 0;
    return true;
  }

  // ---------------------------------------------------------------------------
  // 牌组：卡池 / 存储 / 编辑器
  // ---------------------------------------------------------------------------
  const DECK_SIZE = E.DECK_SIZE || 40;
  const MAX_COPIES = E.MAX_COPIES || 3;
  const DECK_LS_PREFIX = 'cosmic_deck_v1_';

  let deckEdit = null;        // { faction, ids }  编辑器工作副本
  let myDeckShuffled = null;  // 洗切后的牌组顺序（null = 未手动洗切）

  function factionByKey(key) {
    return FACTIONS.filter(function (f) { return f.key === key; })[0] || FACTIONS[0];
  }

  // 阵营默认牌组（原样拷贝）
  function defaultDeckOf(faction) {
    return (window[faction.deck] || []).slice();
  }

  // 可构筑卡池：默认牌组里出现过的卡（去重）+ 中立奇物
  /**
   * 某阵营的可选卡池 = 本派系全部卡 + 全部中立卡 + 该阵营默认牌组里出现过的卡（兜底，
   * 防止跨派系借用的填充卡缺席）。按卡名去重，避免同一张「星际和平公司职员」
   * 因为各个卡表都有一份拷贝而在池子里出现多次。
   */
  function poolOf(faction) {
    const ids = [];
    const seenId = {};
    const seenName = {};
    function push(id) {
      const def = E.CARD_DEFS[id];
      if (!def || seenId[id]) return;
      seenId[id] = true;
      const key = def.name + '|' + def.type;
      if (seenName[key]) return;   // 同名同类型只保留一张
      seenName[key] = true;
      ids.push(id);
    }
    Object.keys(E.CARD_DEFS).forEach(function (id) {
      const def = E.CARD_DEFS[id];
      if (E.isToken(def)) return;                       // 衍生牌不能编入牌组
      if (def.faction === faction.faction || def.faction === 'neutral') push(id);
    });
    defaultDeckOf(faction).forEach(push);
    return sortPoolIds(ids);
  }

  function sortPoolIds(ids) {
    ids.sort(function (a, b) {
      const da = E.CARD_DEFS[a];
      const db = E.CARD_DEFS[b];
      if ((da.cost || 0) !== (db.cost || 0)) return (da.cost || 0) - (db.cost || 0);
      if (da.type !== db.type) return da.type < db.type ? -1 : 1;
      return da.name < db.name ? -1 : (da.name > db.name ? 1 : 0);
    });
    return ids;
  }

  // 黄泉额外构筑栏：玩家阵营以外的持续伤害牌。中立牌不计，本职业牌也不计。
  function extraDotPoolOf(faction) {
    const ids = [];
    const seenName = {};
    Object.keys(E.CARD_DEFS).forEach(function (id) {
      const def = E.CARD_DEFS[id];
      if (E.isToken(def)) return;
      if (!def.faction || def.faction === 'neutral') return;
      if (def.faction === faction.faction) return;
      if (!E.isDotCard(def)) return;
      const key = def.name + '|' + def.type;
      if (seenName[key]) return;
      seenName[key] = true;
      ids.push(id);
    });
    return sortPoolIds(ids);
  }

  function foreignDotCount(ids, faction) {
    return ids.filter(function (id) {
      const def = E.CARD_DEFS[id];
      return def && !E.isToken(def) && def.faction && def.faction !== 'neutral' &&
        def.faction !== faction.faction && E.isDotCard(def);
    }).length;
  }

  // 本次会话内已确认保存的牌组。localStorage 被浏览器禁用（隐私模式 / 站点数据被拦）
  // 时写在内存里，至少这一局用得上，而不是让玩家看到「组好的牌组又变回默认」。
  const deckMemory = Object.create(null);

  function readSavedDeck(faction) {
    const key = faction.key;
    if (deckMemory[key] && E.validateDeck(deckMemory[key], faction.faction).ok) return deckMemory[key].slice();
    try {
      const raw = window.localStorage && window.localStorage.getItem(DECK_LS_PREFIX + key);
      if (raw) {
        const ids = JSON.parse(raw);
        if (Array.isArray(ids) && E.validateDeck(ids, faction.faction).ok) return ids;
      }
    } catch (e) { /* 存储不可用或数据损坏，用默认牌组 */ }
    return defaultDeckOf(faction);
  }

  /**
   * 保存牌组。返回 { ok, stored }：
   *  - ok     = 牌组合法，已记进本次会话（开局一定用得上）
   *  - stored = 已写进 localStorage（刷新后仍在）
   * 过去这里失败也不报错，玩家只会看到「组好的牌组没保存」。
   */
  function writeSavedDeck(faction, ids) {
    const v = E.validateDeck(ids, faction.faction);
    if (!v.ok) return { ok: false, stored: false, problems: v.problems };
    deckMemory[faction.key] = ids.slice();
    try {
      if (!window.localStorage) return { ok: true, stored: false, problems: [] };
      window.localStorage.setItem(DECK_LS_PREFIX + faction.key, JSON.stringify(ids));
      return { ok: true, stored: true, problems: [] };
    } catch (e) {
      return { ok: true, stored: false, problems: [] };
    }
  }

  // 牌组预设：同一阵营可以存多套，误点「恢复默认」也能一键找回。
  // 与 writeSavedDeck 的「每阵营当前牌组」分开存，互不覆盖。
  const PRESET_LS_KEY = 'cosmic_deck_presets_v1';
  let presetMemory = null;   // null = 还没从 localStorage 读过

  function readPresets() {
    if (presetMemory) return presetMemory;
    let list = [];
    try {
      const raw = window.localStorage && window.localStorage.getItem(PRESET_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch (e) { /* 存储不可用或数据损坏：按空列表处理 */ }
    presetMemory = list.filter(function (p) {
      return p && typeof p.name === 'string' && factionByKey(p.faction) && Array.isArray(p.ids);
    });
    return presetMemory;
  }

  function writePresets(list) {
    presetMemory = list;
    try {
      if (!window.localStorage) return false;
      window.localStorage.setItem(PRESET_LS_KEY, JSON.stringify(list));
      return true;
    } catch (e) { return false; }
  }

  /** 把当前牌组另存为预设。编辑器打开时用正在编辑的版本，否则用已保存的版本。 */
  function savePreset(name) {
    const faction = factionByKey($('pickA').value);
    const ids = deckEdit && deckEdit.faction.key === faction.key
      ? deckEdit.ids.slice() : readSavedDeck(faction);
    const v = E.validateDeck(ids, faction.faction);
    if (!v.ok) return { ok: false, problems: v.problems, stored: false };
    const list = readPresets().slice();
    const base = String(name || '').trim() ||
      faction.name + ' ' + (list.filter(function (p) { return p.faction === faction.key; }).length + 1);
    let finalName = base, n = 2;
    while (list.some(function (p) { return p.name === finalName; })) finalName = base + ' ' + (n++);
    list.push({
      id: 'p' + Date.now() + '_' + Math.floor(Math.random() * 100000),
      name: finalName, faction: faction.key,
      ids: ids.slice(), at: Date.now()
    });
    return { ok: true, stored: writePresets(list), name: finalName };
  }

  function loadPreset(pid) {
    const p = readPresets().filter(function (x) { return x.id === pid; })[0];
    if (!p) return false;
    const faction = factionByKey(p.faction);
    if (!E.validateDeck(p.ids, faction.faction).ok) return false;
    $('pickA').value = faction.key;
    writeSavedDeck(faction, p.ids);
    myDeckShuffled = null;
    updateDeckSummary();
    renderFactionInfo();
    return true;
  }

  function deletePreset(pid) {
    writePresets(readPresets().filter(function (x) { return x.id !== pid; }));
  }

  function renderPresetList() {
    const box = $('presetList');
    if (!box) return;
    const list = readPresets();
    if ($('presetCount')) $('presetCount').textContent = list.length + ' 套';
    box.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'presetempty';
      empty.textContent = '还没有预设。编辑好牌组后点「保存当前牌组」。';
      box.appendChild(empty);
      return;
    }
    list.forEach(function (p) {
      const faction = factionByKey(p.faction);
      const valid = E.validateDeck(p.ids, faction.faction).ok;
      const row = document.createElement('div');
      row.className = 'presetitem';
      const info = document.createElement('div');
      info.className = 'pinfo';
      const name = document.createElement('div');
      name.className = 'pname';
      name.textContent = p.name;
      const meta = document.createElement('div');
      meta.className = 'pmeta' + (valid ? '' : ' bad');
      meta.textContent = faction.name + ' · ' + p.ids.length + ' 张' + (valid ? '' : ' · 牌组不合法');
      info.appendChild(name);
      info.appendChild(meta);
      const acts = document.createElement('div');
      acts.className = 'pacts';
      const load = document.createElement('button');
      load.className = 'btn primary';
      load.textContent = '载入';
      load.onclick = function (e) {
        e.stopPropagation();
        if (loadPreset(p.id)) { toast('已载入预设：' + p.name); closePresets(); }
        else toast('预设牌组不合法，无法载入');
      };
      const del = document.createElement('button');
      del.className = 'btn danger';
      del.textContent = '删除';
      del.onclick = function (e) {
        e.stopPropagation();
        deletePreset(p.id);
        renderPresetList();
        toast('预设已删除');
      };
      acts.appendChild(load);
      acts.appendChild(del);
      row.appendChild(info);
      row.appendChild(acts);
      box.appendChild(row);
    });
  }

  let presetOpen = false;
  function openPresets() {
    renderPresetList();
    presetOpen = true;
    $('presetOverlay').classList.remove('hidden');
  }
  function closePresets() {
    presetOpen = false;
    $('presetOverlay').classList.add('hidden');
  }

  // 编辑器底部的就地错误提示（比屏幕下方的 toast 更容易被看到）
  function deckError(msg) {
    const box = $('deckErr');
    if (!box) { if (msg) toast(msg); return; }
    if (!msg) {
      box.classList.remove('show');
      box.textContent = '';
      return;
    }
    box.textContent = msg;
    box.classList.remove('show');
    void box.offsetWidth;      // 重排一次，让同一条错误再点一次也能重播抖动
    box.classList.add('show');
  }

  function deckCounts(ids) {
    const counts = {};
    ids.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    return counts;
  }

  // 开始面板上的牌组摘要 + 费用曲线
  function updateDeckSummary() {
    const faction = factionByKey($('pickA').value);
    const ids = readSavedDeck(faction);
    const v = E.validateDeck(ids, faction.faction);
    const kinds = Object.keys(deckCounts(ids)).length;
    $('deckSummary').textContent = v.size + ' 张 · ' + kinds + ' 种' + (v.ok ? '' : ' ⚠ 不合法');
    $('deckSummary').style.color = v.ok ? '' : '#ffb7ac';

    const curve = {};
    ids.forEach(function (id) {
      const def = E.CARD_DEFS[id];
      const c = def ? (def.cost || 0) : 0;
      curve[c] = (curve[c] || 0) + 1;
    });
    const parts = [];
    for (let c = 1; c <= 10; c++) {
      if (curve[c]) parts.push(c + '费×' + curve[c]);
    }
    if (curve[0]) parts.unshift('0费×' + curve[0]);
    $('deckCurve').textContent = parts.length ? parts.join('   ') : '—';
  }

  // 开局界面：把所选阵营的能力直接摊在下面，不用去翻说明
  function factionInfoHtml(conf) {
    if (!conf) return '';
    const cls = Object.values(E.CARD_DEFS).filter(function (d) {
      return d.faction === conf.faction && !E.isToken(d);
    }).length;
    return '<div class="finame">' + escapeHtml(conf.name) +
      '<span class="fimech">' + escapeHtml(conf.mech) + '</span></div>' +
      '<div>' + escapeHtml(conf.ability) + '</div>' +
      '<div class="fitip">' + escapeHtml(conf.tip) + '</div>' +
      '<div class="fitip">' + cls + ' 种职业牌 · 可编入中立牌</div>';
  }

  function renderFactionInfo() {
    const a = factionByKey($('pickA').value);
    const bKey = $('pickB').value;
    const ea = $('facInfoA');
    const eb = $('facInfoB');
    if (ea) ea.innerHTML = factionInfoHtml(a);
    if (eb) {
      if (bKey === 'random') {
        eb.innerHTML = '<div class="finame">🎲 随机阵营' +
          '<span class="fimech">开局随机</span></div>' +
          '<div>开始对战时从六个阵营中随机抽取一个作为对手，牌组与能力也随之确定。</div>' +
          '<div class="fitip">适合想打乱套路、检验临场应变的时候。</div>';
      } else {
        eb.innerHTML = factionInfoHtml(factionByKey(bKey));
      }
    }
  }

  // 阵营能力总览（开局界面与战斗内共用同一个弹窗）
  function renderAbilityList() {
    const list = $('abilityList');
    if (!list) return;
    const mineKey = state ? state.players[PLAYER].factionKey : null;
    const foeKey = state ? state.players[ENEMY].factionKey : null;
    list.innerHTML = FACTIONS.map(function (conf) {
      const cls = Object.values(E.CARD_DEFS).filter(function (d) {
        return d.faction === conf.faction && !E.isToken(d);
      }).length;
      let who = '';
      let rowCls = 'abrow';
      if (mineKey && conf.key === mineKey) { who = '我方'; rowCls += ' mine'; }
      else if (foeKey && conf.key === foeKey) { who = '对手'; rowCls += ' foe'; }
      return '<div class="' + rowCls + '">' +
        '<div class="abhead"><span class="abname">' + escapeHtml(conf.name) + '</span>' +
        '<span class="abmech">' + escapeHtml(conf.mech) + '</span>' +
        (who ? '<span class="abwho">' + who + '</span>' : '') + '</div>' +
        '<div class="abtext">' + escapeHtml(conf.ability) + '</div>' +
        '<div class="abmeta">' + cls + ' 种职业牌 · ' + escapeHtml(conf.tip) + '</div>' +
        '</div>';
    }).join('');
  }

  let abilityOpen = false;

  function openAbility() {
    renderAbilityList();
    abilityOpen = true;
    $('abilityOverlay').classList.remove('hidden');
  }
  function closeAbility() {
    abilityOpen = false;
    $('abilityOverlay').classList.add('hidden');
  }

  // ---------------------------------------------------------------------------
  // 首页「术语 / 规则」目录
  // ---------------------------------------------------------------------------
  let rulesOpen = false;
  let rulesTab = 'basic';

  function renderRules() {
    const tabs = $('ruleTabs');
    const body = $('ruleBody');
    if (!tabs || !body) return;
    tabs.innerHTML = '';
    RULE_SECTIONS.forEach(function (sec) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rtab' + (sec.id === rulesTab ? ' active' : '');
      b.textContent = sec.title;
      b.onclick = function (e) { e.stopPropagation(); rulesTab = sec.id; renderRules(); };
      tabs.appendChild(b);
    });
    const sec = RULE_SECTIONS.filter(function (s) { return s.id === rulesTab; })[0] || RULE_SECTIONS[0];
    body.innerHTML = sec.items.map(function (it) {
      const term = Array.isArray(it) ? it[0] : it.term;
      const desc = Array.isArray(it) ? it[1] : it.desc;
      const hint = Array.isArray(it) ? '' : (it.hint || '');
      return '<div class="ruleitem"><b>' + escapeHtml(term) + '</b><span>' + escapeHtml(desc) + '</span>' +
        (hint ? '<span class="rulehint">' + escapeHtml(hint) + '</span>' : '') + '</div>';
    }).join('');
  }

  function openRules() {
    rulesOpen = true;
    renderRules();
    $('rulesOverlay').classList.remove('hidden');
  }
  function closeRules() {
    rulesOpen = false;
    $('rulesOverlay').classList.add('hidden');
  }

  // ---------------------------------------------------------------------------
  // 牌组编辑器：卡面预览
  //
  // 卡池每一行只有「费用 + 卡名 + 类型」，光看名字根本不知道效果。
  // 这里复用游戏内的 cardEl 渲染一张真卡面，字号放大、允许换行，
  // 保证编辑时看到的效果和实战里完全一致。
  // ---------------------------------------------------------------------------
  let deckPreviewId = null;

  // 效果全文里把「进阶效果：」之后那段染成金色，常驻/进阶一眼分清；
  // 文中提到的衍生牌（例如「零分！」）标黄并可点击查看那张牌的具体信息。
  let tokenNameMap = null;
  let tokenNamesSorted = null;
  function getTokenNameMap() {
    if (!tokenNameMap) {
      tokenNameMap = {};
      Object.keys(E.CARD_DEFS).forEach(function (id) {
        const d = E.CARD_DEFS[id];
        if (!d.token || !d.name) return;
        tokenNameMap[d.name] = id;
        // 效果文本里常用「XXX」引用衍生牌，而牌名可能写成「XXX」之诗/XX。
        // 例如「■■」之诗在文本里显示为「■■」，这里补一个别名才能点开详情。
        const m = /^「([^」]+)」/.exec(d.name);
        if (m) tokenNameMap[m[1]] = id;
      });
      // 长的牌子先匹配，否则「开拓路标·毁灭」会先被「开拓路标」截断
      tokenNamesSorted = Object.keys(tokenNameMap)
        .filter(function (n) { return n.length >= 2; })
        .sort(function (a, b) { return b.length - a.length; });
    }
    return tokenNameMap;
  }
  function tokenDefByName(name) { return getTokenNameMap()[name]; }

  // 既认「零分！」这种带引号的引用，也认「召唤一张账账」这种裸写的衍生牌名。
  // 以前只扫引号，开拓路标这种没加引号 / 只写了家族名的牌就完全点不动。
  function linkTokens(text) {
    if (!text) return '';
    const map = getTokenNameMap();
    const names = tokenNamesSorted || [];
    const link = function (label, id) {
      return '<span class="tok-link" data-def="' + escapeHtml(id) +
        '" title="点击查看衍生牌详情">' + escapeHtml(label) + '</span>';
    };
    let out = '';
    let i = 0;
    while (i < text.length) {
      // 带引号：整个「XXX」是一个引用，别名也算
      if (text[i] === '「') {
        const end = text.indexOf('」', i + 1);
        if (end > i) {
          const id = map[text.slice(i + 1, end)];
          out += id ? link(text.slice(i, end + 1), id) : escapeHtml(text.slice(i, end + 1));
          i = end + 1;
          continue;
        }
      }
      // 裸写：按最长优先匹配衍生牌名
      let hit = null;
      for (let k = 0; k < names.length; k++) {
        if (text.startsWith(names[k], i)) { hit = names[k]; break; }
      }
      if (hit) {
        out += link(hit, map[hit]);
        i += hit.length;
      } else {
        out += escapeHtml(text[i]);
        i += 1;
      }
    }
    return out;
  }

  function highlightAdv(text) {
    if (!text) return '<span style="color:var(--dim)">无特殊效果。</span>';
    // 卡表里有「进阶效果：」和「进阶时：」两种写法，都按进阶段落染色
    let at = -1;
    ['进阶效果：', '进阶时：'].forEach(function (marker) {
      const i = text.indexOf(marker);
      if (i >= 0 && (at < 0 || i < at)) at = i;
    });
    if (at < 0) return linkTokens(text);
    return linkTokens(text.slice(0, at)) +
      '<span class="adv">' + linkTokens(text.slice(at)) + '</span>';
  }

  // 卡牌归属标签：中立 / 职业·派系名
  // short=true 用于卡池这种窄栏，只留「职业牌 / 中立牌」，派系名看预览栏
  function factionTag(def, short) {
    if (def.faction === 'neutral') return { text: short ? '中立牌' : '中立', cls: 'ntl' };
    return { text: short ? '职业牌' : ('职业 · ' + E.factionLabel(def)), cls: 'cls' };
  }

  // 奇物 / 负面奇物按《崩坏：星穹铁道》设定作为可显示的身份标签。
  // 引擎不依赖这个标签；只用于牌组预览、详情和场上聚焦栏。
  const CURIO_TRAITS = ['奇物', '负面奇物'];
  function curioTraits(def) {
    return ((def && def.traits) || []).filter(function (t) {
      return CURIO_TRAITS.indexOf(t) >= 0;
    });
  }
  function curioCls(trait) {
    return trait === '负面奇物' ? 'curse' : 'curio';
  }
  function curioTagHtml(def, style) {
    const parts = curioTraits(def).map(function (t) {
      const cls = style === 'fp' ? ('tag' + curioCls(t)) : ('pvtag ' + curioCls(t));
      return '<span class="' + cls + '">' + escapeHtml(t) + '</span>';
    });
    return parts.join('');
  }

  function showDeckPreview(id) {
    const box = $('deckPreview');
    if (!box) return;
    const def = E.CARD_DEFS[id];
    if (!def) return;
    const same = deckPreviewId === id && box.children.length > 0;
    deckPreviewId = id;
    // 卡池里高亮当前选中的那一行；点击选定而不是鼠标悬停
    [$('poolGrid'), $('extraPoolGrid')].forEach(function (grid) {
      if (!grid) return;
      Array.prototype.forEach.call(grid.children, function (it) {
        const itsId = it._deckId || (it.dataset && it.dataset.id);
        it.classList.toggle('selected', itsId === id);
      });
    });
    if (same) return;
    box.innerHTML = '';
    box.appendChild(cardEl(E.makeCard(id), { cost: def.cost, info: false }));

    // 序号 + 职业/中立
    const meta = document.createElement('div');
    meta.className = 'pvmeta';
    const tagNo = document.createElement('span');
    tagNo.className = 'pvtag';
    tagNo.textContent = def.no || '衍生';
    meta.appendChild(tagNo);
    const ft = factionTag(def);
    const tagFac = document.createElement('span');
    tagFac.className = 'pvtag ' + ft.cls;
    tagFac.textContent = ft.text;
    meta.appendChild(tagFac);
    curioTraits(def).forEach(function (t) {
      const tagCurio = document.createElement('span');
      tagCurio.className = 'pvtag ' + curioCls(t);
      tagCurio.textContent = t;
      meta.appendChild(tagCurio);
    });
    box.appendChild(meta);

    // 效果全文（卡面不再承载文字，全放这里）
    const txt = document.createElement('div');
    txt.className = 'pvtext';
    txt.innerHTML = highlightAdv(def.text);
    box.appendChild(txt);
  }

  function openDeckEditor() {
    const faction = factionByKey($('pickA').value);
    deckEdit = { faction: faction, ids: readSavedDeck(faction).slice() };
    $('deckTitle').textContent = '编辑牌组 · ' + faction.name;
    $('deckOverlay').classList.remove('hidden');
    deckError(null);
    deckPreviewId = null;
    renderDeckEditor();
    // 默认挑一张角色卡：卡面才有攻击/生命，能完整展示影之诗式布局；
    // 1 费道具排在最前时预览会变成没有数值的护符，不利于编辑时看卡。
    const pool = poolOf(faction);
    const first = pool.find(function (id) {
      const d = E.CARD_DEFS[id];
      return d && d.type === 'follower';
    }) || pool[0];
    if (first) showDeckPreview(first);
  }

  function closeDeckEditor(save) {
    if (!deckEdit) return;
    if (save) {
      const v = E.validateDeck(deckEdit.ids, deckEdit.faction.faction);
      if (!v.ok) {
        // 差张是最常见的失败原因，直接把「还差几张」写在按钮旁边，不再只发一个远处的 toast
        let msg = v.problems[0] || '牌组不合法';
        if (v.size !== DECK_SIZE) {
          msg = v.size < DECK_SIZE
            ? '牌组还差 ' + (DECK_SIZE - v.size) + ' 张（当前 ' + v.size + ' / ' + DECK_SIZE + '）'
            : '牌组多了 ' + (v.size - DECK_SIZE) + ' 张（当前 ' + v.size + ' / ' + DECK_SIZE + '）';
        }
        deckError(msg);
        toast(msg);
        return;
      }
      const res = writeSavedDeck(deckEdit.faction, deckEdit.ids);
      if (!res.ok) {
        deckError(res.problems[0] || '牌组不合法');
        return;
      }
      if (!res.stored) {
        // 存储被禁用：牌组只在本次会话有效，必须说清楚，否则会被当成「没保存上」
        toast('浏览器禁止本地存储，牌组仅本次有效（刷新后失效）');
      } else {
        toast('牌组已保存 · ' + deckEdit.ids.length + ' 张');
      }
    }
    deckEdit = null;
    myDeckShuffled = null;
    deckError(null);
    $('deckOverlay').classList.add('hidden');
    updateDeckSummary();
  }

  function stepperBtn(label, disabled, handler) {
    const b = document.createElement('button');
    b.className = 'pbtn ' + (label === '+' ? 'plus' : 'minus');
    b.type = 'button';
    b.textContent = label;
    b.disabled = !!disabled;
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!b.disabled) handler();
    });
    return b;
  }

  function renderPoolItems(grid, ids, counts, total, ctx) {
    if (!grid) return;
    grid.innerHTML = '';
    ids.forEach(function (id) {
      const def = E.CARD_DEFS[id];
      if (!def) return;
      const owned = counts[id] || 0;

      const item = document.createElement('div');
      item.className = 'poolitem' + (owned > 0 ? ' owned' : '') +
        (deckPreviewId === id ? ' selected' : '');
      item._deckId = id;
      if (item.dataset) item.dataset.id = id;
      // 点击选定：右侧显示这张牌的真实卡面与完整效果（含衍生牌链接）
      item.addEventListener('click', function () { showDeckPreview(id); });

      const cost = document.createElement('div');
      cost.className = 'pcost';
      const mem = def.memoryCost !== undefined && def.memoryCost !== null;
      cost.textContent = mem ? String(def.memoryCost)
        : ((def.cost === undefined || def.cost === null) ? '-' : String(def.cost));
      if (mem) cost.classList.add('memory');
      item.appendChild(cost);

      const info = document.createElement('div');
      info.className = 'pinfo';
      const nm = document.createElement('div');
      nm.className = 'pname';
      nm.textContent = def.name;
      nm.title = def.text || '';
      const ty = document.createElement('div');
      ty.className = 'ptype';
      const ft = factionTag(def, true);
      ty.innerHTML = escapeHtml(TYPE_NAME[def.type] || def.type) +
        ' · ' + escapeHtml(def.no || '') +
        ' · <span class="tag' + ft.cls + '">' + escapeHtml(ft.text) + '</span>';
      info.appendChild(nm);
      info.appendChild(ty);
      item.appendChild(info);

      const stepper = document.createElement('div');
      stepper.className = 'pstepper';
      stepper.appendChild(stepperBtn('−', owned <= 0, function () {
        const i = deckEdit.ids.lastIndexOf(id);
        if (i >= 0) deckEdit.ids.splice(i, 1);
        renderDeckEditor();
      }));
      const num = document.createElement('span');
      num.className = 'pnum';
      num.textContent = String(owned);
      stepper.appendChild(num);
      const limitHit = ctx && typeof ctx.blockPlus === 'function' && ctx.blockPlus();
      stepper.appendChild(stepperBtn('+', owned >= MAX_COPIES || total >= DECK_SIZE || limitHit, function () {
        deckEdit.ids.push(id);
        renderDeckEditor();
      }));
      item.appendChild(stepper);

      grid.appendChild(item);
    });
  }

  function renderDeckEditor() {
    if (!deckEdit) return;
    const counts = deckCounts(deckEdit.ids);
    const total = deckEdit.ids.length;
    const hasAcheron = deckEdit.ids.indexOf('p2_acheron') >= 0;
    const dotCount = foreignDotCount(deckEdit.ids, deckEdit.faction);

    const counter = $('deckCount');
    counter.textContent = total + ' / ' + DECK_SIZE;
    // 不足 40 张也标色（琥珀），否则玩家看不出「完成」为什么点不动
    counter.className = 'deckcount' + (total === DECK_SIZE ? ' ok' : (total > DECK_SIZE ? ' over' : ' under'));
    counter.title = total === DECK_SIZE ? '正好 40 张'
      : (total < DECK_SIZE ? '还差 ' + (DECK_SIZE - total) + ' 张' : '多了 ' + (total - DECK_SIZE) + ' 张');
    if (total === DECK_SIZE) deckError(null);   // 补齐后自动收起错误提示
    // 提示随张数变化：满 40 张时「+」全部禁用，不说清楚会让人以为坏了
    const hint = $('deckHint');
    if (hint) {
      const base = total === DECK_SIZE
        ? '已满 <b>40</b> 张。想加别的牌，先点「<b>−</b>」减掉一张腾位置；点右下角「<b>保存并关闭</b>」保存。'
        : (total < DECK_SIZE
          ? '还要再选 <b>' + (DECK_SIZE - total) + '</b> 张才能保存（同名最多 <b>3</b> 张，可编入中立牌）。'
          : '超出 <b>' + (total - DECK_SIZE) + '</b> 张，请先减到 <b>40</b> 张。');
      hint.innerHTML = base + (hasAcheron
        ? '携带黄泉时，<b>玩家阵营以外</b>的持续伤害牌最多 <b>4</b> 张（当前 ' + dotCount + ' / 4）。'
        : '');
    }

    renderPoolItems($('poolGrid'), poolOf(deckEdit.faction), counts, total, null);

    // 黄泉在牌组里 → 多出一栏，列出其他职业的持续伤害牌；
    // 黄泉被移除但这类牌还在 → 保留这栏，让玩家能自己减掉，不让牌变成「看不见的牌」。
    const section = $('extraPoolSection');
    if (section) section.classList.toggle('hidden', !hasAcheron && dotCount === 0);
    if (hasAcheron || dotCount > 0) {
      const title = $('extraPoolTitle');
      if (title) {
        title.textContent = hasAcheron
          ? '黄泉额外构筑 · 其他职业持续伤害牌（' + dotCount + ' / 4）'
          : '跨阵营持续伤害牌（' + dotCount + ' 张 · 未携带黄泉，可减掉）';
      }
      renderPoolItems($('extraPoolGrid'), extraDotPoolOf(deckEdit.faction), counts, total, {
        blockPlus: function () { return !hasAcheron || dotCount >= 4; }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 洗切
  // ---------------------------------------------------------------------------
  function shuffleMyDeck() {
    const faction = factionByKey($('pickA').value);
    const ids = readSavedDeck(faction).slice();
    E.shuffleArray(ids);
    myDeckShuffled = ids;
    $('shuffleBtn').textContent = '已洗切 ✓';
    setTimeout(function () {
      if ($('shuffleBtn')) $('shuffleBtn').textContent = '洗切牌组';
    }, 1400);
    toast('牌组已洗切（' + ids.length + ' 张）');
  }

  // ---------------------------------------------------------------------------
  // 开局
  // ---------------------------------------------------------------------------
  function fillPickers() {
    const a = $('pickA');
    const b = $('pickB');
    FACTIONS.forEach(function (f, i) {
      a.appendChild(new Option(f.name, f.key, false, i === 0));
      b.appendChild(new Option(f.name, f.key, false, i === 1));
    });
    // 对手阵营支持「随机」：开局从六个阵营里抽一个
    b.appendChild(new Option('🎲 随机阵营', 'random', false, false));
    // 调试：?a=memoria&b=ipc 预设双方阵营
    let qa = null, qb = null;
    try {
      if (typeof location !== 'undefined' && location.search) {
        const ma = /[?&]a=(\w+)/.exec(location.search);
        const mb = /[?&]b=(\w+)/.exec(location.search);
        qa = ma && ma[1];
        qb = mb && mb[1];
      }
    } catch (e) { /* 忽略 */ }
    if (qa && FACTIONS.some(function (f) { return f.key === qa; })) a.value = qa;
    if (qb && FACTIONS.some(function (f) { return f.key === qb; })) b.value = qb;
    renderFactionInfo();
  }

  function startGame() {
    pvpMode = false;
    closeLobby();
    setRoomBadge('');
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    const mine = FACTIONS.filter(function (f) { return f.key === $('pickA').value; })[0];
    const bKey = $('pickB').value;
    // 「随机阵营」：从六个里抽一个当对手
    const theirs = bKey === 'random'
      ? FACTIONS[Math.floor(Math.random() * FACTIONS.length)]
      : FACTIONS.filter(function (f) { return f.key === bKey; })[0] || FACTIONS[0];

    // 我方用编辑过的牌组；对手用它的默认牌组
    const mineDeck = readSavedDeck(mine).slice();
    const theirDeck = defaultDeckOf(theirs);

    // 玩家点过「洗切」就用那个顺序，否则自动洗一次。
    // 开局用 shuffle:false，由这里决定牌序，洗切才有实际意义。
    if (!myDeckShuffled || myDeckShuffled.length !== mineDeck.length) {
      E.shuffleArray(mineDeck);
    }
    E.shuffleArray(theirDeck);

    state = E.createGame(
      mineDeck,
      theirDeck,
      { nameA: mine.name, nameB: theirs.name, factionA: mine.faction, factionB: theirs.faction }
    );
    state.players[PLAYER].factionKey = mine.key;
    state.players[ENEMY].factionKey = theirs.key;
    // 随机先后手：state.active 决定谁先，beginGame 会把它记为 firstPlayer
    const iGoFirst = Math.random() < 0.5;
    state.active = iGoFirst ? PLAYER : ENEMY;
    state.firstPlayer = state.active;
    // 只有我这边会问「结算还是盖回」「三选一」；AI 一律自动结算
    state.players[PLAYER].interactive = true;
    state.players[ENEMY].interactive = false;

    E.beginGame(state, { shuffle: false, deferMulligan: true });
    attackerUid = null;
    selected = null;
    pending = null;
    hideCardPop();
    myDeckShuffled = null;
    logClearedAt = 0;
    fxLogIndex = state.log.length;   // 开局抽牌不播动画
    fxHistory = [];
    lastTurnKey = '';
    bannerCooldown = 0;
    revealSeen = 0;
    cancelDrag();
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }

    $('startOverlay').classList.add('hidden');
    $('resultOverlay').classList.add('hidden');
    // 开局手牌调度：让玩家勾选要换掉的牌
    openMulligan();
    render();
  }

  // 开局手牌调度：勾选要换的牌，确认后引擎换牌、AI 自动调度、正式开打。
  function openMulligan() {
    mulliganPicks = {};
    const ov = $('mulliganOverlay');
    if (!ov) { finishMulligan(); return; }   // stub/无此节点时直接开打
    ov.classList.remove('hidden');
    renderMulligan();
  }

  function renderMulligan() {
    const box = $('mulliganCards');
    if (!box || !state) return;
    box.innerHTML = '';
    state.players[PLAYER].hand.forEach(function (card) {
      const el = cardEl(card, { info: false });
      const on = !!mulliganPicks[card.uid];
      el.classList.toggle('mulligan-picked', on);
      el.title = on ? '点击取消换掉' : '点击换掉这张牌';
      el.onclick = function (ev) {
        ev.stopPropagation();
        if (mulliganPicks[card.uid]) delete mulliganPicks[card.uid];
        else mulliganPicks[card.uid] = true;
        renderMulligan();
      };
      box.appendChild(el);
    });
    const first = state.firstPlayer === PLAYER;
    if ($('mulliganWho')) {
      $('mulliganWho').textContent = first ? '你先手' : '对手先手';
    }
  }

  function finishMulligan() {
    const ov = $('mulliganOverlay');
    if (ov) ov.classList.add('hidden');
    if (!state) return;
    // 玩家换牌；AI 一律不换（保持默认起手）
    const uids = Object.keys(mulliganPicks).filter(function (u) { return mulliganPicks[u]; });
    try { E.mulligan(state, PLAYER, uids); } catch (e) { /* 忽略 */ }
    try { E.mulligan(state, ENEMY, []); } catch (e) { /* 忽略 */ }
    mulliganPicks = {};
    fxLogIndex = state.log.length;
    E.endMulligan(state);
    render();
    ensureAI();
  }

  // ---------------------------------------------------------------------------
  // 卡牌
  // ---------------------------------------------------------------------------
  function cardEl(card, opts) {
    opts = opts || {};
    const def = defOf(card);
    const el = document.createElement('div');
    el.className = 'card ' + def.type;
    if (opts.selected) el.classList.add('selected');
    if (opts.targetable) el.classList.add('targetable');
    if (opts.picked) el.classList.add('picked');
    if (opts.attackReady) el.classList.add('attack-ready');
    if (opts.dimmed) el.classList.add('dimmed');
    // 条件已达成（研究阈值 / 协作阈值 / 青雀四张同费手牌等）：金边微光，
    // 不用玩家自己心算。按 uid 找归属方，避免把敌方卡当成我方条件来判。
    if (state && E.conditionReady && opts.condition !== false) {
      const loc = E.findCard ? E.findCard(state, card.uid) : null;
      const owner = loc ? loc.player : PLAYER;
      if (E.conditionReady(state, owner, card)) el.classList.add('condition-ready');
    }

    const cost = opts.cost !== undefined ? opts.cost : def.cost;
    // 忆质作为唯一费用的牌（如「梦境交织」）：角标显示忆质消耗量并用渐变色区分
    const memoryCost = def.memoryCost !== undefined && def.memoryCost !== null;
    const shownCost = memoryCost ? def.memoryCost : cost;
    const costHtml = memoryCost
      ? '<div class="cost memory" title="消耗 ' + def.memoryCost + ' 点忆质">' +
        '<span class="costnum">' + def.memoryCost + '</span></div>'
      : '<div class="cost">' + cost + '</div>';
    const keywords = (card.keywords || []).map(function (k) {
      return KEYWORD_NAME[k] || k;
    }).join(' ');

    // 影之诗式卡面：顶上是名字，中间是卡图，左下攻击力 / 右下生命值。
    // 效果文本一律不画在卡面上，交给侧边窗口（卡牌信息画面 / 编辑器预览）。
    let bottomHtml;
    if (def.type === 'follower') {
      bottomHtml = '<div class="stats">' +
        '<span class="atk">' + ICON.sword + card.attack + '</span>' +
        '<span class="hpv">' + ICON.shield + Math.max(0, card.health) + '</span></div>';
    } else {
      bottomHtml = '<div class="stats"><span class="kind">' +
        escapeHtml(TYPE_NAME[def.type] || def.type) + '</span></div>';
    }

    let badges = '';
    if (card.research > 0) badges += '<span class="badge research">研究' + card.research + '</span>';
    if (card.shock > 0) {
      badges += '<span class="badge shock" title="' + escapeHtml(STATUS_TIP.shock.text) +
        '">触电' + card.shock + '</span>';
    }
    if (card.burn > 0) {
      badges += '<span class="badge burn" title="' + escapeHtml(STATUS_TIP.burn.text) +
        '">灼烧' + card.burn + '</span>';
    }
    if (card.wound > 0) {
      badges += '<span class="badge wound" title="' + escapeHtml(STATUS_TIP.wound.text) +
        '">裂伤' + card.wound + '</span>';
    }
    if (card.arcana > 0) {
      badges += '<span class="badge arcana" title="' + escapeHtml(STATUS_TIP.arcana.text) +
        '">奥迹' + card.arcana + '</span>';
    }
    if (card.stagger > 0) {
      badges += '<span class="badge stagger" title="' + escapeHtml(STATUS_TIP.stagger.text) +
        '">震荡' + card.stagger + '</span>';
    }
    if (card.strongStagger > 0) {
      badges += '<span class="badge strongstagger" title="' + escapeHtml(STATUS_TIP.strongStagger.text) +
        '">强烈震荡</span>';
    }
    if (card.unattackable) {
      badges += '<span class="badge unattackable" title="' +
        escapeHtml(KEYWORD_TIP.unattackable) + '">无法被攻击</span>';
    }
    if (card.evolved) badges += '<span class="badge evolved">进阶</span>';
    // 外观类常驻效果（鉴知的美学底本）：不标出来玩家根本不知道这角色身上挂着东西
    if (card.aesthetics) badges += '<span class="badge aesthetics">美学底本</span>';
    // 本回合入场、能攻击、但没有极速：只能攻击敌方角色，标出来免得玩家以为自己点不动
    if (state && def.type === 'follower' && card.canAttack && card.attack > 0 &&
        E.enteredThisTurn && E.enteredThisTurn(state, card) &&
        card.keywords.indexOf('storm') < 0) {
      badges += '<span class="badge rushonly">突进</span>';
    }

    const tint = ART_TINT[def.faction] || ART_TINT.neutral;
    el.style.setProperty('--art', tint);

    // 有倒计时的道具：右上角显示还剩几回合，一眼看清什么时候会消失
    let countdown = '';
    if (def.type === 'amulet' && card.duration > 0) {
      countdown = '<div class="countdown' + (card.duration <= 1 ? ' urgent' : '') + '" title="还有 ' +
        card.duration + ' 回合到期">' +
        '<span class="cd-icon">⏳</span>' + card.duration + '</div>';
    }

    // 卡图：登记过头像的角色显示真实图；没登记的（中立机兵、衍生牌等）继续用占位图
    const artMap = (typeof window !== 'undefined' && window.CARD_ART) || {};
    const artPath = artMap[def.id];
    const artInner = artPath
      ? '<img class="artimg" src="' + escapeHtml(artPath) + '" alt="" onerror="this.style.display=\'none\'">'
      : '';

    el.innerHTML =
      costHtml +
      '<div class="name">' + escapeHtml(def.name) + '</div>' +
      (keywords ? '<div class="kw">' + escapeHtml(keywords) + '</div>' : '') +
      '<div class="art' + (artPath ? ' hasart' : '') + '">' + artInner + '</div>' +
      bottomHtml +
      (badges ? '<div class="badges">' + badges + '</div>' : '') +
      countdown;

    // 原生 tooltip 会盖住界面且样式不可控，信息交给「卡牌信息画面」
    if (opts.info !== false) {
      el.addEventListener('contextmenu', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        openCardInfo(card);
      });
      // 触屏：长按 460ms 打开信息画面；松手后的那次 click 要吞掉，否则会误选中
      let pressTimer = null;
      const cancelPress = function () {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
      };
      el.addEventListener('touchstart', function () {
        cancelPress();
        pressTimer = setTimeout(function () {
          pressTimer = null;
          infoJustOpened = true;
          openCardInfo(card);
        }, 460);
      }, { passive: true });
      el.addEventListener('touchend', cancelPress);
      el.addEventListener('touchmove', cancelPress);
      el.addEventListener('touchcancel', cancelPress);
    }
    return el;
  }

  // ---------------------------------------------------------------------------
  // 卡牌信息画面（照影之诗：点击/右键卡牌弹出，点画面外部关闭）
  //
  // 影之诗的「卡牌信息画面」会把完整卡面 + 效果说明 + 进化键放在同一个窗里，
  // 看完直接能进化，不用退出去再找卡。这里照做：右键或长按打开。
  // ---------------------------------------------------------------------------
  let infoCard = null;
  let infoJustOpened = false;

  function closeCardInfo() {
    infoCard = null;
    const ov = $('infoOverlay');
    if (ov) ov.classList.add('hidden');
  }

  // 为什么现在进阶不了——直接说清楚，别让玩家对着灰按钮猜
  function evolveBlockReason(def, card) {
    const side = state.players[PLAYER];
    const first = state.firstPlayer === PLAYER;
    if (def.noEvolve) return '这张卡无法常规进阶（只能被卡牌效果强制进阶）。';
    if (!E.evolveGateOpen(state, PLAYER)) {
      return '进阶尚未解锁：全局第 ' + (first ? 5 : 4) + ' 回合起可用（当前全局第 ' +
        state.turn + ' 回合）。';
    }
    const mode = E.evolveMode(def, state, PLAYER, card);
    // 普通 / 燃料 / 免次数都是手动进阶，共用每回合 1 次的上限
    if (side.evolvedThisTurn) return '本回合已经进阶过一个角色了（手动进阶每回合限 1 次）。';
    if (mode === 'normal' && side.evolveLeft <= 0) return '进阶点已用完，本局无法再进阶。';
    if (mode === 'fuel') {
      const need = typeof def.advanceWithFuel === 'number' ? def.advanceWithFuel : 2;
      return '需要 ' + need + ' 点开拓燃料才能进阶（当前 ' + side.fuel + ' 点）。';
    }
    return '现在无法进阶。';
  }

  function openCardInfo(card, forcedLoc) {
    if (!card) return;
    // forcedLoc 用于效果文本里点开的衍生牌：它可能还没进对局，只是按卡表预览
    const loc = forcedLoc || locateCard(card.uid);
    if (!loc) return;
    const def = defOf(card);
    const owner = loc.player;
    const mine = owner === PLAYER;
    const zoneName = loc.zone === 'field' ? '场上'
      : (loc.zone === 'hand' ? '手牌' : (loc.zone === 'foresight' ? '预见区' : ''));
    infoCard = card;

    // 左：完整卡面
    const face = $('infoFace');
    face.innerHTML = '';
    face.appendChild(cardEl(card, {
      cost: E.effectiveCost(card, owner),
      info: false
    }));

    $('infoTitle').textContent = def.name;

    // 属性行
    const rows = [];
    // 身份标签放最前：有编号的才是可构筑卡，编号前缀＝归属派系
    if (E.isToken(def)) {
      rows.push('<span class="pvtag tok">衍生牌 · 不可编入牌组</span>');
    } else {
      const tag = factionTag(def);
      rows.push('<span class="pvtag">' + escapeHtml(def.no || '') + '</span>');
      rows.push('<span class="pvtag ' + tag.cls + '">' + escapeHtml(tag.text) + '</span>');
    }
    const infoCurioTags = curioTagHtml(def, 'pv');
    if (infoCurioTags) rows.push(infoCurioTags);
    rows.push('<span class="inforow">费用 <b>' + E.effectiveCost(card, owner) + '</b></span>');
    rows.push('<span class="inforow">' + escapeHtml(TYPE_NAME[def.type] || def.type) + '</span>');
    // 标签（traits）：泰坦 / 召唤物 / 忆灵 / 天才 / 石心十人…… 既是风味也常常是效果的检索条件
    if (def.traits && def.traits.length) {
      rows.push('<span class="inforow">标签 <b>' +
        escapeHtml(def.traits.join(' · ')) + '</b></span>');
    }
    if (def.type === 'follower') {
      rows.push('<span class="inforow">攻击 <b>' + card.attack + '</b></span>');
      rows.push('<span class="inforow">生命 <b>' + Math.max(0, card.health) + '</b> / ' + card.maxHealth + '</span>');
    }
    if (card.keywords && card.keywords.length) {
      rows.push('<span class="inforow">' +
        escapeHtml(card.keywords.map(function (k) { return KEYWORD_NAME[k] || k; }).join(' · ')) +
        '</span>');
    }
    if (zoneName) rows.push('<span class="inforow">' + (mine ? '我方' : '敌方') + zoneName + '</span>');
    if (card.evolved) rows.push('<span class="inforow">已进阶</span>');
    if (card.aesthetics) rows.push('<span class="inforow">美学底本</span>');
    $('infoRows').innerHTML = rows.join('');

    // 效果全文：把「进阶效果：」那段单独染色，一眼能分清常驻效果和进阶效果
    $('infoText').innerHTML = highlightAdv(def.text);

    // 进阶前后对照 + 无法进阶的原因
    const notes = [];
    if ($('infoText').innerHTML.indexOf('class="tok-link"') >= 0) {
      notes.push('效果文本中黄色的牌名可以点击查看衍生牌详情。');
    }
    if (E.isToken(def)) {
      notes.push('衍生牌由卡牌效果生成，没有编号，也不能编入牌组构筑。');
    }
    // 关键词逐条解释（每条独占一行，第一条带「关键词」小标）
    const kwTips = (card.keywords || []).map(function (k) { return KEYWORD_TIP[k]; }).filter(Boolean);
    kwTips.forEach(function (t, i) {
      notes.push((i === 0 ? '<b>关键词</b> · ' : '· ') + escapeHtml(t));
    });
    // 状态效果：效果文本里提到、或这张牌当前挂着层数，都展开说明
    const textForTips = def.text || '';
    Object.keys(STATUS_TIP).forEach(function (k) {
      const st = STATUS_TIP[k];
      const onCard = (k === 'burn' && card.burn > 0) ||
        (k === 'wound' && card.wound > 0) ||
        (k === 'arcana' && card.arcana > 0);
      if (textForTips.indexOf(st.name) >= 0 || onCard) {
        notes.push('<b>' + st.name + '</b> · ' + escapeHtml(st.text));
      }
    });
    if (card.unattackable) notes.push('<b>无法被攻击</b> · ' + escapeHtml(KEYWORD_TIP.unattackable));
    if (card.aesthetics) notes.push('<b>美学底本</b> · ' + escapeHtml(AESTHETICS_TIP));
    if (def.type === 'follower' && !card.evolved) {
      notes.push('进阶后：攻击 ' + card.attack + ' → <b>' + (card.attack + 1) +
        '</b>，生命 ' + card.health + ' → <b>' + (card.health + 1) + '</b>');
      if (loc.zone === 'field' && E.enteredThisTurn(state, card)) {
        notes.push('本回合入场的角色进阶后获得「突进」：可以攻击敌方角色，但不能攻击牌手。');
      }
    }
    if (def.type === 'follower' && loc.zone === 'field' && mine && !card.evolved &&
        !E.canEvolve(state, PLAYER, card.uid)) {
      notes.push(evolveBlockReason(def, card));
    }
    $('infoNote').innerHTML = notes.length
      ? notes.map(function (n) { return '<div class="infonote-line">' + n + '</div>'; }).join('')
      : '';

    // 按钮：能进阶就给进阶键（进阶后原地刷新，不关窗）
    const acts = $('infoActions');
    acts.innerHTML = '';
    if (def.type === 'follower' && loc.zone === 'field' && mine && !card.evolved &&
        E.canEvolve(state, PLAYER, card.uid)) {
      acts.appendChild(btn('进阶', function () {
        doEvolve(card.uid);
        openCardInfo(card);       // 原地换成进阶后的状态
      }, 'primary'));
    }
    acts.appendChild(btn('关闭', closeCardInfo));

    $('infoOverlay').classList.remove('hidden');
  }

  // 效果文本里点衍生牌：临时按卡表造一张卡来预览，不真的放进对局
  function openDefInfo(defId) {
    const def = E.CARD_DEFS[defId];
    if (!def) return;
    const card = E.makeCard(defId);
    openCardInfo(card, { player: PLAYER, zone: 'preview', index: -1, card: card });
  }

  // ---------------------------------------------------------------------------
  // 渲染：玩家条
  // ---------------------------------------------------------------------------
  function renderBar(player) {
    const side = state.players[player];
    const isMe = player === PLAYER;
    const p = isMe ? 'ally' : 'enemy';

    $(p + 'Name').textContent = side.name;
    $(p + 'Avatar').textContent = side.name.charAt(0);
    $(p + 'Sub').textContent = '手牌 ' + side.hand.length + ' · 牌组 ' + side.deck.length;

    const hpEl = $(p + 'HP');
    // 生命上限被削过（呜呜伯）时显示「当前/上限」，否则只显示当前值
    hpEl.textContent = (side.leaderMaxHp && side.leaderMaxHp !== 20)
      ? side.leaderHp + '/' + side.leaderMaxHp
      : String(side.leaderHp);
    hpEl.classList.toggle('low', side.leaderHp <= 8);

    const ppEl = $(p + 'PP');
    if (ppEl) {
      ppEl.textContent = side.energy + '/' + side.maxEnergy;
      ppEl.classList.toggle('zero', side.energy === 0);
    }

    // 预见区已经有专门的细条了，这里不再重复占一个 chip
    let res = FX.resourceEntries(state, player)
      .filter(function (r) { return r.value > 0 && r.key !== 'foresight'; })
      .map(function (r) {
        const cls = r.key === 'debt' ? 'res debt' : 'res';
        return '<span class="' + cls + '">' + r.label + ' <b>' + r.value + '</b></span>';
      })
      .join('');
    // 牌手身上的持续伤害也做成 chip，和资源同一行
    if (side.leaderShock > 0) {
      res += '<span class="res shock" title="' + escapeHtml(STATUS_TIP.shock.text) +
        '">触电 <b>' + side.leaderShock + '</b></span>';
    }
    if (side.leaderBurn > 0) {
      res += '<span class="res burn" title="' + escapeHtml(STATUS_TIP.burn.text) +
        '">灼烧 <b>' + side.leaderBurn + '</b></span>';
    }
    if (side.leaderWound > 0) {
      res += '<span class="res wound" title="' + escapeHtml(STATUS_TIP.wound.text) +
        '">裂伤 <b>' + side.leaderWound + '</b></span>';
    }
    if (side.leaderArcana > 0) {
      res += '<span class="res arcana" title="' + escapeHtml(STATUS_TIP.arcana.text) +
        '">奥迹 <b>' + side.leaderArcana + '</b></span>';
    }
    if (side.weaknessTurns > 0) {
      res += '<span class="res weakness" title="' + escapeHtml(STATUS_TIP.weakness.text) +
        '">弱点修改 <b>' + side.weaknessTurns + '</b></span>';
    }
    if (side.leaderStagger > 0) {
      res += '<span class="res stagger" title="' + escapeHtml(STATUS_TIP.stagger.text) +
        '">震荡 <b>' + side.leaderStagger + '</b></span>';
    }
    if (side.leaderStrongStagger > 0) {
      res += '<span class="res strongstagger" title="' + escapeHtml(STATUS_TIP.strongStagger.text) +
        '">强烈震荡</span>';
    }
    $(p + 'Res').innerHTML = res;

    // 两格进阶次数：解锁后亮黄，消耗掉变灰；恢复次数会重新亮起。
    renderEvolveCells(player);
  }

  function renderEvolveCells(player) {
    const p = player === PLAYER ? 'ally' : 'enemy';
    const box = $(p + 'Evolve');
    if (!box) return;
    const side = state.players[player];
    // 按各自回合数算：先手自己的第 5 / 后手自己的第 4 回合起可用。
    const needOwn = state.firstPlayer === player ? 5 : 4;
    const left = side.evolveEnabled
      ? Math.max(0, side.evolveLeft)
      : Math.max(0, needOwn - side.turnsTaken);
    const label = side.evolveEnabled ? ('进阶 ' + left) : ('进阶 ' + left + ' 回合后');
    let cells = '';
    for (let i = 0; i < 2; i++) {
      const on = side.evolveEnabled && i < left;
      cells += '<i class="evolvecell' + (on ? ' on' : '') + '"></i>';
    }
    box.style.display = '';
    box.classList.toggle('locked', !side.evolveEnabled);
    box.title = side.evolveEnabled
      ? '本回合还能进阶 ' + left + ' 个角色（每回合限 1 次）'
      : '自己的第 ' + needOwn + ' 回合起可以进阶；当前是自己的第 ' + side.turnsTaken + ' 回合';
    // DOM 桩会把 textContent 与 innerHTML 分开保存；先写文本再写格子，
    // 真实浏览器里 innerHTML 会覆盖文本，测试里仍可读取旧的语义文本。
    box.textContent = label;
    box.innerHTML = cells;
  }

  // ---------------------------------------------------------------------------
  // 渲染：回合 / 能量面板（右侧，两方共用一套，当前行动方高亮）
  // ---------------------------------------------------------------------------
  function renderPips(boxId, player) {
    const box = $(boxId);
    if (!box) return;
    const s = state.players[player];
    // 画「当前上限」个格子（基础 10 格，被卡牌效果抬高的上限会多出来，用金色标出来），
    // 已用的亮起、上限内的暗蓝、还没解锁的留空
    const total = Math.max(10, s.maxEnergy || 0);
    let html = '';
    for (let i = 0; i < total; i++) {
      const on = i < s.energy;
      const avail = !on && i < s.maxEnergy;
      const extra = i >= 10 ? ' bonus' : '';
      html += '<span class="pip' + (on ? ' on' : (avail ? ' avail' : '')) + extra + '"></span>';
    }
    box.innerHTML = html;
  }

  function renderTurnPanel() {
    const mine = state.active === PLAYER;
    $('turnNo').textContent = String(state.turn);
    const side = $('turnSide');
    side.textContent = mine ? '你的回合' : '对手回合';
    side.classList.toggle('mine', mine);
    side.classList.toggle('theirs', !mine);
    renderPips('allyPips', PLAYER);
    renderPips('enemyPips', ENEMY);
    const ra = $('ppRowAlly');
    const re = $('ppRowEnemy');
    if (ra) ra.classList.toggle('active', mine);
    if (re) re.classList.toggle('active', !mine);

    // 双方阵营标签（点了看能力说明）
    const ca = $('allyFacChip');
    const ce = $('enemyFacChip');
    const confA = FACTIONS.filter(function (f) { return f.key === state.players[PLAYER].factionKey; })[0];
    const confB = FACTIONS.filter(function (f) { return f.key === state.players[ENEMY].factionKey; })[0];
    if (ca && confA) ca.innerHTML = '<b>我方</b> ' + escapeHtml(confA.name) + ' · ' + escapeHtml(confA.mech);
    if (ce && confB) ce.innerHTML = '<b>敌方</b> ' + escapeHtml(confB.name) + ' · ' + escapeHtml(confB.mech);
  }

  // ---------------------------------------------------------------------------
  // 渲染：回合开始 / 结束横幅
  // ---------------------------------------------------------------------------
  let lastTurnKey = '';
  let bannerTimer = null;
  let bannerCooldown = 0;

  function showTurnBanner(text, sub, theirs) {
    const el = $('turnBanner');
    if (!el) return;
    $('turnBannerText').textContent = text;
    $('turnBannerSub').textContent = sub || '';
    el.classList.toggle('theirs', !!theirs);
    el.classList.remove('show');
    void el.offsetWidth;            // 强制重排以重启动画（stub 里读到 undefined 也无害）
    el.classList.add('show');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { el.classList.remove('show'); }, 1550);
  }

  // 只在「回合数 / 行动方」变化时放横幅，重复渲染不会刷屏
  function flashTurn() {
    if (!state) return;
    const key = state.turn + ':' + state.active;
    if (key === lastTurnKey) return;
    lastTurnKey = key;
    const mine = state.active === PLAYER;
    const me = state.players[PLAYER];
    const text = mine ? '你的回合' : '对手回合';
    const sub = '第 ' + state.turn + ' 回合 · 能量 ' + me.energy + '/' + me.maxEnergy;
    const wait = Math.max(0, bannerCooldown - Date.now());
    if (wait === 0) {
      showTurnBanner(text, sub, !mine);
      return;
    }
    setTimeout(function () {
      if (!state || state.turn + ':' + state.active !== key) return;
      showTurnBanner(text, sub, !mine);
    }, wait);
  }

  // ---------------------------------------------------------------------------
  // 渲染：卡牌浮窗（点一张牌就浮出来看效果，进阶键也在这里）
  //
  // 以前这块钉在左侧日志栏里：手机横屏日志被收成细轨后就没地方显示，
  // 而且「角色能攻击时点它只是进入攻击状态」，根本点不到那只进阶按钮。
  // 现在改成跟着卡牌浮的浮层，任何一次点击都会带出它。
  // ---------------------------------------------------------------------------
  let popUid = null;        // 浮窗正在看哪张牌
  let popAnchorEl = null;   // 浮窗贴着的卡牌元素（重新定位用）

  function cardPopOpen() {
    const pop = $('cardPop');
    return !!(popUid !== null && pop && !pop.classList.contains('hidden'));
  }

  function showCardPop(card, anchorEl) {
    if (!card || card.uid === undefined || card.uid === null) return;
    popUid = card.uid;
    popAnchorEl = anchorEl || null;
    renderCardPop(true);
  }

  function hideCardPop() {
    const pop = $('cardPop');
    popUid = null;
    popAnchorEl = null;
    if (pop) pop.classList.add('hidden');
  }

  // 浮窗贴着卡牌放：优先右侧，放不下换左侧，再放不下压到牌上方；纵向夹在视口里
  function placeCardPop() {
    const pop = $('cardPop');
    if (!pop || !pop.style) return;
    let vw = 0;
    let vh = 0;
    try {
      vw = window.innerWidth || 0;
      vh = window.innerHeight || 0;
    } catch (e) { return; }
    if (!vw || !vh) return;
    const pw = pop.offsetWidth || 300;
    const ph = pop.offsetHeight || 260;
    const gap = 10;
    let left = 0;
    let top = 0;
    let anchor = null;
    try {
      anchor = popAnchorEl && popAnchorEl.getBoundingClientRect
        ? popAnchorEl.getBoundingClientRect() : null;
    } catch (e) { anchor = null; }

    if (!anchor || (!anchor.width && !anchor.height)) {
      left = (vw - pw) / 2;
      top = (vh - ph) / 2;
    } else {
      const clampX = function (v) { return Math.min(Math.max(8, v), Math.max(8, vw - pw - 8)); };
      const centerX = anchor.left + anchor.width / 2 - pw / 2;
      // 手牌贴底：优先落在牌的正上方，牌本身保持点得到（第二次点击仍然是「打出」）
      const nearBottom = anchor.bottom > vh - 170;
      const above = anchor.top - gap - ph;
      if (nearBottom && above >= 8) {
        left = clampX(centerX);
        top = above;
      } else {
        const fitsRight = anchor.right + gap + pw <= vw - 8;
        const fitsLeft = anchor.left - gap - pw >= 8;
        if (fitsRight) left = anchor.right + gap;
        else if (fitsLeft) left = anchor.left - gap - pw;
        else left = clampX(centerX);
        top = anchor.top + anchor.height / 2 - ph / 2;
      }
    }
    left = Math.min(Math.max(8, left), Math.max(8, vw - pw - 8));
    top = Math.min(Math.max(8, top), Math.max(8, vh - ph - 8));
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  // 找一张牌在哪：手牌 / 场上之外，还有预见区和「翻开待决」「三选一待选」
  function locateCard(uid) {
    if (!state || uid === null || uid === undefined) return null;
    const loc = E.findCard(state, uid);
    if (loc) return loc;
    for (let p = 0; p < 2; p++) {
      const f = state.players[p].foresight || [];
      const i = f.findIndex(function (c) { return c.uid === uid; });
      if (i >= 0) return { player: p, zone: 'foresight', index: i, card: f[i] };
    }
    if (state.pendingReveal && state.pendingReveal.uid === uid) {
      return { player: state.pendingReveal.player, zone: 'pending', card: state.pendingReveal.card };
    }
    if (state.pendingPick) {
      const c = state.pendingPick.cards.filter(function (x) { return x.uid === uid; })[0];
      if (c) return { player: state.pendingPick.player, zone: 'pending', card: c };
    }
    return null;
  }

  function renderCardPop(reposition) {
    const pop = $('cardPop');
    const body = $('cardPopBody');
    const acts = $('cardPopActs');
    if (!pop || !body || !acts) return;

    const loc = popUid === null ? null : locateCard(popUid);
    if (!loc) { hideCardPop(); return; }

    const card = loc.card;
    const def = defOf(card);
    const owner = loc.player;
    const mine = owner === PLAYER;

    const meta = ['<span>' + escapeHtml(TYPE_NAME[def.type] || def.type) + '</span>'];
    if (E.isToken(def)) {
      meta.push('<span>衍生牌</span>');
    } else {
      meta.push('<span>' + escapeHtml(def.no || '') + '</span>');
      const tag = factionTag(def);
      meta.push('<span class="tag' + tag.cls + '">' + escapeHtml(tag.text) + '</span>');
    }
    const focusCurioTags = curioTagHtml(def, 'fp');
    if (focusCurioTags) meta.push(focusCurioTags);
    if (loc.zone === 'field') meta.push('<span>' + (mine ? '我方场上' : '敌方场上') + '</span>');
    else if (loc.zone === 'hand') meta.push('<span>手牌</span>');
    else if (loc.zone === 'foresight') meta.push('<span>预见区</span>');

    const kws = (card.keywords || []).map(function (k) { return KEYWORD_NAME[k] || k; });
    const traits = (def.traits || []).slice();

    let html = '<div class="fp-head"><span class="fp-cost">' +
      E.effectiveCost(card, owner) + '</span><span class="fp-name">' +
      escapeHtml(def.name) + '</span></div>' +
      '<div class="fp-meta">' + meta.join('') + '</div>';

    if (def.type === 'follower') {
      html += '<div class="fp-stats">' +
        '<span class="stat atk">' + ICON.sword + card.attack + '</span>' +
        '<span class="stat hpv">' + ICON.shield + Math.max(0, card.health) + '</span>' +
        '</div>';
    }
    if (traits.length) {
      html += '<div class="fp-meta fp-traits">' + traits.map(function (t) {
        return '<span class="tag traits">' + escapeHtml(t) + '</span>';
      }).join('') + '</div>';
    }
    if (kws.length) html += '<div class="fp-meta">' + escapeHtml(kws.join(' · ')) + '</div>';
    html += '<div class="fp-text">' + highlightAdv(def.text) + '</div>';

    // 外观类常驻效果紧跟卡面效果：手机横屏浮窗要滚动，放后面等于玩家看不到
    if (card.aesthetics) {
      html += '<div class="fp-note aes">' + escapeHtml(AESTHETICS_TIP) + '</div>';
    }
    if (card.unattackable) {
      html += '<div class="fp-note"><b>无法被攻击</b> · ' + escapeHtml(KEYWORD_TIP.unattackable) + '</div>';
    }

    // 状态效果：文本里提到、或这张牌当前挂着层数，都在这里展开
    const popText = def.text || '';
    Object.keys(STATUS_TIP).forEach(function (k) {
      const st = STATUS_TIP[k];
      const onCard = (k === 'burn' && card.burn > 0) ||
        (k === 'wound' && card.wound > 0) ||
        (k === 'arcana' && card.arcana > 0);
      if (popText.indexOf(st.name) >= 0 || onCard) {
        html += '<div class="fp-note"><b>' + st.name + '</b> · ' + escapeHtml(st.text) + '</div>';
      }
    });

    const canEvolveNow = def.type === 'follower' && loc.zone === 'field' && mine && !card.evolved &&
      E.canEvolve(state, PLAYER, card.uid);
    if (def.type === 'follower' && loc.zone === 'field' && mine && !card.evolved) {
      if (!canEvolveNow) {
        html += '<div class="fp-note">' + escapeHtml(evolveBlockReason(def, card)) + '</div>';
      } else {
        html += '<div class="fp-note">进阶后攻击 ' + card.attack + ' → <b>' + (card.attack + 1) +
          '</b>，生命 ' + card.health + ' → <b>' + (card.health + 1) + '</b>；本回合入场的话会获得突进。</div>';
      }
    }
    if (card.evolved) html += '<div class="fp-note">已经进阶：攻击 +1 / 生命 +1 已生效。</div>';

    body.innerHTML = html;
    acts.innerHTML = '';
    if (canEvolveNow) {
      acts.appendChild(btn('进阶', function () {
        // 进阶后浮窗留在原处，只是内容变成「已经进阶」
        doEvolve(card.uid);
        selected = { zone: 'field', uid: card.uid };
        render();
      }, 'primary'));
    }
    // 手牌：给个「打出」直达键，省得再回到手牌上点第二次
    if (loc.zone === 'hand' && mine && !pending && isMyTurn()) {
      acts.appendChild(btn('打出', function () {
        hideCardPop();
        tryPlayCard(card);
      }, 'primary'));
    }
    acts.appendChild(btn('看大图', function () { openCardInfo(card); }));
    acts.appendChild(btn('关闭', hideCardPop));

    pop.classList.remove('hidden');
    // 先摆位置再让动画播放，避免从旧坐标滑过去
    if (reposition !== false) placeCardPop();
  }

  // ---------------------------------------------------------------------------
  // 渲染：预见区（星核猎手）
  //
  // 预见区不是手牌也不是墓地，之前完全没有画面，玩家只能从日志里猜。
  // 这里给双方各一条细轨：只有真的有牌时才占高度，避免其它阵营白占空间。
  // ---------------------------------------------------------------------------
  function renderForesight() {
    [[ENEMY, 'enemy'], [PLAYER, 'ally']].forEach(function (pair) {
      const side = state.players[pair[0]];
      const key = pair[1];
      const bar = $(key + 'Fore');
      const list = $(key + 'ForeList');
      if (!bar || !list) return;
      const cards = side.foresight || [];
      bar.classList.toggle('on', cards.length > 0);
      const num = $(key + 'ForeNum');
      if (num) num.textContent = cards.length;
      list.innerHTML = '';
      cards.forEach(function (c) {
        const def = defOf(c);
        const chip = document.createElement('button');
        chip.className = 'fchip';
        chip.style.setProperty('--art', ART_TINT[def.faction] || ART_TINT.neutral);
        const mem = def.memoryCost !== undefined && def.memoryCost !== null;
        chip.innerHTML = '<i' + (mem ? ' class="memory"' : '') + '>' +
          (mem ? def.memoryCost : (def.cost || 0)) + '</i><span>' + escapeHtml(def.name) + '</span>';
        chip.addEventListener('click', function (ev) { ev.stopPropagation(); openCardInfo(c); });
        chip.addEventListener('contextmenu', function (ev) { ev.preventDefault(); openCardInfo(c); });
        list.appendChild(chip);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // 渲染：翻开提示（横幅式的小条，谁翻到什么都看得见）
  // ---------------------------------------------------------------------------
  let revealSeen = 0;
  let revealPopTimer = null;

  function renderRevealPop() {
    const pop = $('revealPop');
    if (!pop || !state) return;
    if (revealSeen > state.log.length) revealSeen = 0;   // 换了新对局
    let last = null;
    for (let i = revealSeen; i < state.log.length; i++) {
      const l = state.log[i];
      if (l.type === 'reveal') {
        last = {
          text: '翻开「' + nameOfDefId(l.defId) + '」',
          sub: l.player === PLAYER ? '结算被翻开时效果' : '对手结算被翻开时效果',
          mine: l.player === PLAYER
        };
      } else if (l.type === 'revealReturn') {
        last = {
          text: '盖回「' + nameOfDefId(l.defId) + '」',
          sub: '留在牌组顶，之后翻开会跳过它',
          mine: l.player === PLAYER
        };
      } else if (l.type === 'pickTop') {
        last = {
          text: '「' + nameOfDefId(l.defId) + '」加入手牌',
          sub: '从牌组顶 ' + l.offered + ' 张里选出',
          mine: l.player === PLAYER
        };
      }
    }
    revealSeen = state.log.length;
    if (!last) return;
    pop.className = 'revealpop show' + (last.mine ? '' : ' theirs');
    pop.innerHTML = '<b>' + escapeHtml(last.text) + '</b><span>' + escapeHtml(last.sub) + '</span>';
    clearTimeout(revealPopTimer);
    revealPopTimer = setTimeout(function () { pop.className = 'revealpop'; }, 1900);
  }

  // ---------------------------------------------------------------------------
  // 对手出牌：先把牌亮出来给玩家看清楚，再继续结算
  //
  // 以前对手的牌直接结算掉，不看日志根本不知道对面打了什么、效果是什么。
  // 现在出牌前先亮牌（1.7 秒自动继续，点一下可以立刻继续）。
  // ---------------------------------------------------------------------------
  let playRevealCb = null;
  let playRevealTimer = null;

  function closePlayReveal() {
    const box = $('playReveal');
    if (playRevealTimer) { clearTimeout(playRevealTimer); playRevealTimer = null; }
    if (box) box.classList.add('hidden');
    const cb = playRevealCb;
    playRevealCb = null;
    if (cb) cb();
  }

  function revealEnemyPlay(card, onDone, hold) {
    const box = $('playReveal');
    const face = $('playRevealFace');
    const nameEl = $('playRevealName');
    const tagsEl = $('playRevealTags');
    const textEl = $('playRevealText');
    const subEl = $('playRevealSub');
    if (!box || !face || !nameEl || !tagsEl || !textEl) { onDone(); return; }

    const def = defOf(card);
    face.innerHTML = '';
    face.appendChild(cardEl(card, { cost: E.effectiveCost(card, ENEMY) }));
    nameEl.textContent = def.name;
    if (subEl) subEl.textContent = '第 ' + state.turn + ' 回合 · 对手';
    const tags = [TYPE_NAME[def.type] || def.type];
    if (def.no) tags.push(def.no);
    const ftag = factionTag(def);
    if (ftag && ftag.text) tags.push(ftag.text);
    (card.keywords || []).forEach(function (k) { tags.push(KEYWORD_NAME[k] || k); });
    tagsEl.innerHTML = tags.map(function (t) {
      return '<span class="pvtag">' + escapeHtml(t) + '</span>';
    }).join('');
    textEl.innerHTML = highlightAdv(def.text || '');

    playRevealCb = onDone;
    box.classList.remove('hidden');
    if (playRevealTimer) clearTimeout(playRevealTimer);
    playRevealTimer = hold ? null : setTimeout(closePlayReveal, 1700);
  }

  function bindPlayReveal() {
    const box = $('playReveal');
    const ok = $('playRevealOk');
    if (box) box.addEventListener('click', function (e) { e.stopPropagation(); closePlayReveal(); });
    if (ok) ok.addEventListener('click', function (e) { e.stopPropagation(); closePlayReveal(); });
  }

  // ---------------------------------------------------------------------------
  // 渲染：翻开 / 三选一 的决定弹窗
  //
  // 引擎遇到需要玩家决定的地方会挂起（state.pendingReveal / pendingPick），
  // 这里把它摆出来；玩家点完才继续，期间禁止其它操作。
  // ---------------------------------------------------------------------------
  function answerReveal(use) {
    if (!pendingMine(state && state.pendingReveal)) return;
    try {
      E.resolvePendingReveal(state, use);
    } catch (err) {
      toast(err.message || '翻开失败');
    }
    render();
    checkResult();
    ensureAI();
  }

  function answerPick(uid) {
    if (!pendingMine(state && state.pendingPick)) return;
    try {
      E.resolvePendingPick(state, uid);
    } catch (err) {
      toast(err.message || '选择失败');
    }
    render();
    checkResult();
    ensureAI();
  }

  function answerHandChoice(uids) {
    if (!pendingMine(state && state.pendingHandChoice)) return;
    try {
      E.resolveHandChoice(state, uids);
    } catch (err) {
      toast(err.message || '选择失败');
    }
    render();
    checkResult();
    ensureAI();
  }

  function answerForesightChoice(uids) {
    if (!pendingMine(state && state.pendingForesightChoice)) return;
    try {
      E.resolveForesightChoice(state, uids);
    } catch (err) {
      toast(err.message || '选择失败');
    }
    render();
    checkResult();
    ensureAI();
  }

  function answerDeckChoice(uid) {
    if (!pendingMine(state && state.pendingDeckChoice)) return;
    try {
      E.resolveDeckChoice(state, uid);
    } catch (err) {
      toast(err.message || '选择失败');
    }
    render();
    checkResult();
    ensureAI();
  }

  function renderDecision() {
    const ov = $('decisionOverlay');
    if (!ov || !state) return;
    // 联机时共享状态里可能挂着对方的选择；那不是给我点的，不能显示也不能替他点。
    const pr = pendingMine(state.pendingReveal) ? state.pendingReveal : null;
    const pp = pendingMine(state.pendingPick) ? state.pendingPick : null;
    const ph = pendingMine(state.pendingHandChoice) ? state.pendingHandChoice : null;
    const pf = pendingMine(state.pendingForesightChoice) ? state.pendingForesightChoice : null;
    const pd = pendingMine(state.pendingDeckChoice) ? state.pendingDeckChoice : null;
    if (!pr && !pp && !ph && !pf && !pd) {
      ov.classList.add('hidden');
      return;
    }
    const body = $('decisionBody');
    body.classList.toggle('handchoice', !!ph || !!pf);
    body.classList.toggle('deckchoice', !!pd);   // 牌组选择要更宽，卡多
    body.innerHTML = '';

    if (pr) {
      const def = defOf(pr.card);
      const head = document.createElement('div');
      head.className = 'dchead';
      head.innerHTML = '<span class="dctag">翻开</span><b>' + escapeHtml(def.name) + '</b>';
      const hint = document.createElement('span');
      hint.className = 'dchint';
      hint.textContent = pr.hasReveal
        ? '这张牌有「被翻开时」效果 —— 结算它，还是盖回牌组顶？'
        : '这张牌没有「被翻开时」效果 —— 进预见区占一张，还是盖回牌组顶？';
      body.appendChild(head);
      body.appendChild(hint);
      if (pr.remaining > 0) {
        const more = document.createElement('div');
        more.className = 'dcmore';
        more.textContent = '这一批还剩 ' + pr.remaining + ' 张要处理';
        body.appendChild(more);
      }
      const face = document.createElement('div');
      face.className = 'dcface';
      face.appendChild(cardEl(pr.card, { cost: E.effectiveCost(pr.card, pr.player), info: false }));
      body.appendChild(face);
      const txt = document.createElement('div');
      txt.className = 'dctext';
      txt.innerHTML = highlightAdv(def.text);
      body.appendChild(txt);
      const acts = document.createElement('div');
      acts.className = 'dcacts';
      acts.appendChild(btn('结算并进入预见区', function () { answerReveal(true); }, 'primary'));
      acts.appendChild(btn('盖回牌组顶', function () { answerReveal(false); }));
      body.appendChild(acts);
    } else if (ph) {
      const head = document.createElement('div');
      head.className = 'dchead';
      head.innerHTML = '<span class="dctag">选择手牌</span><b>' + escapeHtml(ph.prompt) + '</b>';
      body.appendChild(head);
      const hint = document.createElement('span');
      hint.className = 'dchint';
      hint.textContent = '已选 ' + ph.picked.length + ' / ' + ph.count + ' 张（至少 ' + ph.min + ' 张）';
      body.appendChild(hint);
      const row = document.createElement('div');
      row.className = 'dcrow deckpick';   // 与「从牌组选」同一套网格：候选多也不会被压扁
      ph.cards.forEach(function (c) {
        const wrap = document.createElement('div');
        wrap.className = 'dcpick' + (ph.picked.indexOf(c.uid) >= 0 ? ' picked' : '');
        wrap.appendChild(cardEl(c, { cost: E.effectiveCost(c, ph.player), info: false }));
        const t = document.createElement('div');
        t.className = 'dcptext';
        t.textContent = defOf(c).name + ' · ' + E.effectiveCost(c, ph.player) + ' 费';
        wrap.appendChild(t);
        wrap.addEventListener('click', function () {
          const at = ph.picked.indexOf(c.uid);
          if (at >= 0) ph.picked.splice(at, 1);
          else if (ph.picked.length >= ph.count) {
            ph.picked.shift();
            ph.picked.push(c.uid);
          } else ph.picked.push(c.uid);
          renderDecision();
        });
        row.appendChild(wrap);
      });
      body.appendChild(row);
      const acts = document.createElement('div');
      acts.className = 'dcacts';
      const ok = btn('确定', function () { answerHandChoice(ph.picked.slice()); }, 'primary');
      ok.disabled = ph.picked.length < ph.min;
      acts.appendChild(ok);
      if (ph.min < ph.count) {
        acts.appendChild(btn('取消', function () { answerHandChoice([]); }));
      }
      body.appendChild(acts);
    } else if (pf) {
      const head = document.createElement('div');
      head.className = 'dchead';
      head.innerHTML = '<span class="dctag">预见区</span><b>' + escapeHtml(pf.prompt) + '</b>';
      body.appendChild(head);
      const hint = document.createElement('span');
      hint.className = 'dchint';
      hint.textContent = '已选 ' + pf.picked.length + ' / ' + pf.count + ' 张（最多 ' +
        pf.count + ' 张，至少 ' + pf.min + ' 张）；选中的将与手牌等量交换';
      body.appendChild(hint);
      const row = document.createElement('div');
      row.className = 'dcrow deckpick';
      pf.cards.forEach(function (c) {
        const wrap = document.createElement('div');
        wrap.className = 'dcpick' + (pf.picked.indexOf(c.uid) >= 0 ? ' picked' : '');
        wrap.appendChild(cardEl(c, { cost: E.effectiveCost(c, pf.player), info: false }));
        const t = document.createElement('div');
        t.className = 'dcptext';
        t.textContent = defOf(c).name + ' · ' + E.effectiveCost(c, pf.player) + ' 费';
        wrap.appendChild(t);
        wrap.addEventListener('click', function () {
          const at = pf.picked.indexOf(c.uid);
          if (at >= 0) pf.picked.splice(at, 1);
          else if (pf.picked.length >= pf.count) {
            pf.picked.shift();
            pf.picked.push(c.uid);
          } else pf.picked.push(c.uid);
          renderDecision();
        });
        row.appendChild(wrap);
      });
      body.appendChild(row);
      const acts = document.createElement('div');
      acts.className = 'dcacts';
      const ok = btn('确定', function () { answerForesightChoice(pf.picked.slice()); }, 'primary');
      ok.disabled = pf.picked.length < pf.min;
      acts.appendChild(ok);
      if (pf.min < pf.count) {
        acts.appendChild(btn('取消', function () { answerForesightChoice([]); }));
      }
      body.appendChild(acts);
    } else if (pd) {
      const head = document.createElement('div');
      head.className = 'dchead';
      head.innerHTML = '<span class="dctag">选择牌组</span><b>' + escapeHtml(pd.prompt) + '</b>';
      body.appendChild(head);
      const hint = document.createElement('span');
      hint.className = 'dchint';
      hint.textContent = '牌组里 ' + pd.cards.length + ' 张可选，点一张置于牌库顶';
      body.appendChild(hint);
      const row = document.createElement('div');
      row.className = 'dcrow deckpick';   // 网格排版，别用 wrap 的 flex 行（会被压成一堆竖条）
      pd.cards.forEach(function (c) {
        const wrap = document.createElement('div');
        wrap.className = 'dcpick';
        wrap.appendChild(cardEl(c, { cost: E.effectiveCost(c, pd.player), info: false }));
        const t = document.createElement('div');
        t.className = 'dcptext';
        t.textContent = defOf(c).name + ' · ' + E.effectiveCost(c, pd.player) + ' 费';
        wrap.appendChild(t);
        wrap.addEventListener('click', function () { answerDeckChoice(c.uid); });
        row.appendChild(wrap);
      });
      body.appendChild(row);
    } else {
      const head = document.createElement('div');
      head.className = 'dchead';
      head.innerHTML = '<span class="dctag">三选一</span><b>' + escapeHtml(pp.prompt) + '</b>';
      body.appendChild(head);
      const row = document.createElement('div');
      row.className = 'dcrow';
      pp.cards.forEach(function (c) {
        const wrap = document.createElement('div');
        wrap.className = 'dcpick';
        wrap.appendChild(cardEl(c, { cost: E.effectiveCost(c, pp.player), info: false }));
        const t = document.createElement('div');
        t.className = 'dcptext';
        t.innerHTML = highlightAdv(defOf(c).text);
        wrap.appendChild(t);
        wrap.addEventListener('click', function () { answerPick(c.uid); });
        row.appendChild(wrap);
      });
      body.appendChild(row);
      const acts = document.createElement('div');
      acts.className = 'dcacts';
      const tip = document.createElement('span');
      tip.className = 'dchint';
      tip.textContent = '点一张卡把它加到手上，其余两张按原顺序放回牌组底部';
      acts.appendChild(tip);
      body.appendChild(acts);
    }

    ov.classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // 拖拽出牌
  //
  // 点一下选中 / 拖到屏幕中间松手打出，两条路都保留：
  // 位移超过 10px 才算拖动（拖完吞掉那次 click），否则仍按点击处理。
  // ---------------------------------------------------------------------------
  let dragState = null;
  let suppressClickUntil = 0;
  let dragGhost = null;

  function stageRectOf(elm) {
    if (!elm || typeof elm.getBoundingClientRect !== 'function') return null;
    return elm.getBoundingClientRect();
  }

  function inDropZone(x, y) {
    const stage = stageRectOf(document.querySelector('.stage'));
    // 拿不到布局信息（无浏览器测试环境）时按「都在舞台内」处理
    if (!stage) return true;
    return x >= stage.left && x <= stage.right && y >= stage.top && y <= stage.bottom;
  }

  function startDrag(ev, card, el) {
    if (!state || state.phase === 'over') return;
    if (awaitingDecision()) return;
    if (ev.button !== undefined && ev.button !== 0) return;
    dragState = {
      card: card, el: el,
      sx: ev.clientX, sy: ev.clientY,
      moved: false
    };
  }

  function beginGhost(st) {
    const r = stageRectOf(st.el) || { width: 128, height: 178 };
    const ghost = document.createElement('div');
    ghost.className = 'dragghost';
    ghost.innerHTML = st.el.innerHTML;
    ghost.style.width = r.width + 'px';
    ghost.style.height = r.height + 'px';
    ghost.style.left = (st.sx - r.width / 2) + 'px';
    ghost.style.top = (st.sy - r.height / 2) + 'px';
    ghost.style.cursor = 'grabbing';
    if (document.body && document.body.appendChild) document.body.appendChild(ghost);
    dragGhost = ghost;
    st.el.classList.add('dragging');
    const stg = document.querySelector('.stage');
    if (stg) stg.classList.add('is-dragging');
    const dz = $('dropZone');
    if (dz) {
      const playable = isMyTurn() && E.canPlay(state, PLAYER, st.card.uid);
      dz.classList.add('active');
      dz.classList.toggle('ready', playable);
      $('dropZoneTitle').textContent = playable ? '松手打出' : '现在不能打出';
      $('dropZoneSub').textContent = defOf(st.card).name;
    }
  }

  function moveGhost(x, y) {
    if (!dragGhost) return;
    const w = parseFloat(dragGhost.style.width) || 128;
    const h = parseFloat(dragGhost.style.height) || 178;
    dragGhost.style.left = (x - w / 2) + 'px';
    dragGhost.style.top = (y - h / 2) + 'px';
  }

  function onDragMove(ev) {
    if (!dragState) return;
    const dx = ev.clientX - dragState.sx;
    const dy = ev.clientY - dragState.sy;
    if (!dragState.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 10) return;
      dragState.moved = true;
      beginGhost(dragState);
    }
    moveGhost(ev.clientX, ev.clientY);
    const dz = $('dropZone');
    if (dz) dz.classList.toggle('active', inDropZone(ev.clientX, ev.clientY));
  }

  function endGhost() {
    if (dragGhost && dragGhost.parentNode) dragGhost.parentNode.removeChild(dragGhost);
    dragGhost = null;
    const stg = document.querySelector('.stage');
    if (stg) stg.classList.remove('is-dragging');
    const dz = $('dropZone');
    if (dz) dz.classList.remove('active', 'ready');
  }

  function cancelDrag() {
    if (dragState && dragState.el) dragState.el.classList.remove('dragging');
    dragState = null;
    endGhost();
  }

  // 指针落点上的敌人（敌方角色 uid / null=牌手 / undefined=没落在敌人身上）
  function targetAtPoint(x, y) {
    if (typeof document.elementFromPoint !== 'function') return undefined;
    const el = document.elementFromPoint(x, y);
    if (!el || !el.closest) return undefined;
    if (el.closest('.bar.enemy')) return null;
    const cardElHit = el.closest('.card');
    if (cardElHit && cardElHit.dataset && cardElHit.dataset.uid) {
      const uid = Number(cardElHit.dataset.uid);
      const loc = E.findCard(state, uid);
      if (loc && loc.player === ENEMY && loc.zone === 'field') return uid;
    }
    return undefined;
  }

  function resolveDrop(card, x, y) {
    if (!state || state.phase === 'over') return;
    if (!isMyTurn()) { toast('对手回合，请稍候'); return; }
    if (!E.canPlay(state, PLAYER, card.uid)) { tryPlayCard(card); return; }

    // 拖到敌方角色 / 敌方牌手身上 → 顺手把目标选了
    const target = targetAtPoint(x, y);
    if (target !== undefined) {
      const spec = E.describeChoice(state, PLAYER, card.uid);
      if (target === null && spec && spec.allowLeader) {
        tryPlayCard(card);
        if (pending) { pending.picked = [null]; confirmPending(); }
        return;
      }
      if (target !== null && spec && spec.candidates &&
          spec.candidates.some(function (c) { return c.uid === target; })) {
        tryPlayCard(card);
        if (pending) { pending.picked = [target]; confirmPending(); }
        return;
      }
    }
    tryPlayCard(card);
  }

  function onDragEnd(ev) {
    if (!dragState) return;
    const st = dragState;
    dragState = null;
    if (st.el) st.el.classList.remove('dragging');
    endGhost();
    if (!st.moved) return;                    // 没动过 → 交给原生 click
    suppressClickUntil = Date.now() + 400;    // 吞掉拖拽后的那次 click
    if (inDropZone(ev.clientX, ev.clientY)) resolveDrop(st.card, ev.clientX, ev.clientY);
  }

  // ---------------------------------------------------------------------------
  // 渲染：场地
  // ---------------------------------------------------------------------------
  function renderLane(player) {
    const lane = $(player === PLAYER ? 'allyLane' : 'enemyLane');
    lane.innerHTML = '';
    const field = state.players[player].field;

    for (let i = 0; i < SLOTS; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const card = field[i];
      if (card) {
        slot.classList.add('occupied');
        const isMine = player === PLAYER;
        const opts = {};

        if (isMine) {
          opts.selected = selected && selected.zone === 'field' && selected.uid === card.uid;
          opts.attackReady = isMyTurn() && E.canAttack(state, PLAYER, card.uid);
          opts.dimmed = isMyTurn() && !opts.attackReady;
          // 待选目标时，我方角色也可能是候选（增益/召唤类法术）
          if (pending) {
            opts.targetable = isCandidate(card.uid);
            opts.picked = isPicked(card.uid);
            if (opts.targetable || opts.picked) opts.dimmed = false;
          }
        } else {
          if (pending) {
            opts.targetable = isCandidate(card.uid);
            opts.picked = isPicked(card.uid);
          } else {
            opts.targetable = attackerUid && canHit(findOnField(PLAYER, attackerUid), card, false);
          }
        }

        const el = cardEl(card, opts);
        if (el.dataset) el.dataset.uid = card.uid;
        el.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (isMine) onMyFieldClick(card, el); else onEnemyFieldClick(card, el);
        });
        slot.appendChild(el);
      }
      lane.appendChild(slot);
    }
  }

  // ---------------------------------------------------------------------------
  // 渲染：手牌（扇形）
  // ---------------------------------------------------------------------------
  // 量一张「真实卡面」的尺寸：CSS 变量可能是 clamp()/calc()，
  // getComputedStyle 取回来是原样字符串，parseFloat 会得到 NaN。
  // 结果按视口尺寸缓存，只有窗口变了才重新量。
  let handSizeCache = null;
  function measureHandCard(wrap) {
    let key = '';
    try { key = (window.innerWidth || 0) + 'x' + (window.innerHeight || 0); } catch (e) { key = ''; }
    if (handSizeCache && handSizeCache.key === key) return handSizeCache;
    const fallback = { w: 128, key: key };
    let size = fallback;
    try {
      const probe = document.createElement('div');
      probe.className = 'card';
      probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none';
      wrap.appendChild(probe);
      const r = probe.getBoundingClientRect();
      wrap.removeChild(probe);
      if (r && r.width > 20) size = { w: r.width, key: key };
    } catch (e) { size = fallback; }
    handSizeCache = size;
    return size;
  }

  function renderHand() {
    const wrap = $('hand');
    wrap.innerHTML = '';
    const hand = state.players[PLAYER].hand;
    const n = hand.length;
    if (n === 0) return;

    // 右侧留出「结束回合」按钮的位置，手牌在剩下的区域里居中
    const fullW = wrap.clientWidth || 900;
    // 卡宽不能写死：手牌尺寸跟着 CSS 变量走（手机横屏只有桌面的六成），
    // 而 --hand-w 可能是 clamp()/calc()，字符串解析不可靠，直接量一张真实卡面。
    const size = measureHandCard(wrap);
    const cardW = size.w;
    let reserve = 150;
    try {
      const endBox = $('endTurnBtn');
      if (endBox && endBox.getBoundingClientRect) {
        const bw = endBox.getBoundingClientRect().width;
        if (bw > 0) reserve = Math.round(bw) + 22;
      }
    } catch (e) { /* 测试环境没有布局信息时用默认值 */ }
    const width = Math.max(240, fullW - reserve);
    // 手牌默认平铺（只留一点点重叠），空间不够时才压缩
    const maxSpread = Math.max(48, cardW - 4);
    const spread = n > 1
      ? Math.min(maxSpread, (width - cardW - 40) / (n - 1))
      : 0;
    const totalW = cardW + spread * (n - 1);
    const startX = (width - totalW) / 2;
    const mid = (n - 1) / 2;
    // 手机横屏的卡只有 70-90px 宽，扇得太开两端的角会顶到上面的信息栏
    const maxRot = cardW < 100 ? 2.2 : 4.2;
    if (window.__handDbg) window.__handDbg({ n: n, fullW: fullW, reserve: reserve, width: width, cardW: cardW, spread: spread });

    hand.forEach(function (card, i) {
      const playable = isMyTurn() && E.canPlay(state, PLAYER, card.uid);
      const opts = {
        cost: E.effectiveCost(card, PLAYER),
        selected: selected && selected.zone === 'hand' && selected.uid === card.uid,
        dimmed: !playable
      };
      // 焚化这类「选手牌」的牌：手牌本身也是可选目标
      if (pending) {
        opts.targetable = isCandidate(card.uid);
        opts.picked = isPicked(card.uid);
        opts.dimmed = !opts.targetable && !opts.picked;
      }
      const el = cardEl(card, opts);
      // 动画需要按 uid 找手牌位置；DOM stub 没有 dataset 时静默跳过
      if (el.dataset) el.dataset.uid = card.uid;
      el.style.left = (startX + spread * i) + 'px';
      const offset = i - mid;
      const rot = Math.max(-maxRot * 2, Math.min(maxRot * 2, offset * maxRot));
      // 扇形：两端略微下沉，中间最高（下沉幅度收窄，避免卡面底部被裁）
      const lift = -Math.abs(offset) * Math.min(cardW < 100 ? 3 : 5, 20 / n);
      el.style.transform = 'translateY(' + lift.toFixed(1) + 'px) rotate(' + rot.toFixed(2) + 'deg)';
      el.style.zIndex = String(10 + i);

      el.addEventListener('click', function (ev) {
        ev.stopPropagation();
        onHandClick(card, el);
      });
      el.addEventListener('pointerdown', function (ev) { startDrag(ev, card, el); });
      wrap.appendChild(el);
    });
  }

  // ---------------------------------------------------------------------------
  // 渲染：选项选择条
  // ---------------------------------------------------------------------------
  function renderChoiceBar() {
    const bar = $('choiceBar');
    bar.innerHTML = '';
    if (!pending || pending.spec.kind !== 'option') return;

    const spec = pending.spec;
    const title = document.createElement('div');
    title.className = 'ctitle';
    const need = spec.count || 1;
    title.textContent = spec.prompt +
      (need > 1 ? '（已选 ' + pending.options.length + '/' + need + '）' : '');
    bar.appendChild(title);

    const opts = document.createElement('div');
    opts.className = 'copts';

    spec.options.forEach(function (label, idx) {
      const b = document.createElement('button');
      b.className = 'copt' + (pending.options.indexOf(idx) >= 0 ? ' picked' : '');
      b.innerHTML = '<span class="idx">' + (idx + 1) + '.</span>' + escapeHtml(label);
      b.onclick = function (e) { e.stopPropagation(); toggleOption(idx); };
      opts.appendChild(b);
    });

    if (need > 1) {
      // 多选（如「观测命运」预见区>7）需要明确的「确定」按钮
      const ok = btn('确定', confirmPending, 'primary');
      ok.disabled = !pendingReady();
      opts.appendChild(ok);
    }
    bar.appendChild(opts);
  }

  function toggleOption(idx) {
    if (!pending || pending.spec.kind !== 'option') return;
    const at = pending.options.indexOf(idx);
    if (at >= 0) {
      pending.options.splice(at, 1);
      render();
      return;
    }
    if (pending.options.length >= pending.spec.count) {
      // 已达上限，替换最早选的一项
      pending.options.shift();
    }
    pending.options.push(idx);
    render();
    // 单选项：点完立刻生效；多选项：等玩家点「确定」
    if (pending.spec.count === 1) {
      setTimeout(function () { if (pending) confirmPending(); }, 90);
    }
  }

  // ---------------------------------------------------------------------------
  // 渲染：提示与按钮
  // ---------------------------------------------------------------------------
  function btn(text, handler, kind) {
    const b = document.createElement('button');
    b.className = 'btn' + (kind ? ' ' + kind : '');
    b.textContent = text;
    b.onclick = function (e) { e.stopPropagation(); handler(); };
    return b;
  }

  function renderHint() {
    const bar = $('hintBar');
    bar.innerHTML = '';
    const endBtn = $('endTurnBtn');
    endBtn.disabled = !isMyTurn();

    if (!state) return;

    const hint = document.createElement('span');
    hint.className = 'hint';

    if (state.phase === 'over') {
      hint.textContent = '对局已结束';
      bar.appendChild(hint);
      return;
    }
    if (state.active === ENEMY) {
      hint.innerHTML = '<b>对手行动中…</b>';
      bar.appendChild(hint);
      return;
    }
    // 待选择目标：优先显示选择提示
    if (pending && pending.spec.kind !== 'option') {
      const spec = pending.spec;
      const need = spec.count || 1;
      const must = mustPick(spec);
      let txt = spec.prompt;
      if (need > 1) {
        txt += '（已选 ' + pending.picked.length + '/' + need + '）';
      }
      const names = pending.picked.map(function (u) {
        if (u === null) return '敌方牌手';
        const loc = E.findCard(state, u);
        return loc ? defOf(loc.card).name : '';
      }).filter(Boolean);
      if (names.length) txt += ' → ' + names.join('、');
      hint.innerHTML = escapeHtml(txt);
      bar.appendChild(hint);
      if (need > 1 || must < need) {
        const ok = btn('确定', confirmPending, 'primary');
        ok.disabled = !pendingReady();
        bar.appendChild(ok);
      }
      bar.appendChild(btn('取消', function () { clearPending(); selected = null; render(); }));
      return;
    }
    if (pending && pending.spec.kind === 'option') {
      bar.appendChild((function () {
        const s = document.createElement('span');
        s.className = 'hint';
        s.innerHTML = '请在上方选择一个选项';
        return s;
      })());
      bar.appendChild(btn('取消', function () { clearPending(); selected = null; render(); }));
      return;
    }
    // 选中的攻击者可能已经不在了（被打死、被效果带走、被变形）：
    // 不清掉的话 defOf(null) 会直接把整个界面炸掉
    if (attackerUid && !findOnField(PLAYER, attackerUid)) attackerUid = null;
    if (attackerUid) {
      const a = findOnField(PLAYER, attackerUid);
      const canFace = canHit(a, null, true);
      hint.innerHTML = '「' + escapeHtml(defOf(a).name) + '」攻击中：' +
        (canFace
          ? '点敌方角色或点对手气血条打脸'
          : '只能点敌方角色（<b>本回合入场的角色不能攻击牌手</b>）');
      bar.appendChild(hint);
      bar.appendChild(btn('取消', function () { attackerUid = null; selected = null; render(); }));
      return;
    }
    if (selected && selected.zone === 'hand') {
      const card = findInHand(PLAYER, selected.uid);
      if (card) {
        const spec = E.describeChoice(state, PLAYER, card.uid);
        hint.innerHTML = '已选「' + escapeHtml(defOf(card).name) + '」' +
          (spec ? '：<b>需要选择目标/选项</b>' : '：再点一次直接打出');
        bar.appendChild(hint);
        const play = btn('打出', function () { tryPlayCard(card); }, 'primary');
        play.disabled = !E.canPlay(state, PLAYER, card.uid);
        bar.appendChild(play);
        bar.appendChild(btn('取消', function () { selected = null; render(); }));
        return;
      }
    }
    if (selected && selected.zone === 'field') {
      const card = findOnField(PLAYER, selected.uid);
      if (card) {
        const def = defOf(card);
        hint.innerHTML = '已选「' + escapeHtml(def.name) + '」';
        bar.appendChild(hint);
        if (E.canEvolve(state, PLAYER, card.uid)) {
          const mode = def.advanceWithFuel ? '（燃料 ' + (def.advanceWithFuel || 2) + '）'
            : def.freeAdvance ? '（免点数）' : '';
          bar.appendChild(btn('进阶' + mode, function () { doEvolve(card.uid); }, 'primary'));
        }
        bar.appendChild(btn('取消', function () { selected = null; render(); }));
        return;
      }
    }
    hint.textContent = '点任意卡牌看效果（浮窗里可进阶）· 点自己角色进入攻击再点目标 · 空格结束回合';
    bar.appendChild(hint);
  }

  // ---------------------------------------------------------------------------
  // 渲染：战斗日志
  // ---------------------------------------------------------------------------
  const LOG_RULES = {
    play: function (l) {
      let s = '打出「' + nameOfDefId(l.defId) + '」';
      // 被偏方三八面骰之类减过费时，必须把「原价→实付」写进日志，
      // 否则「3 费打出 6 费支离千冶·刃」看起来像越费出牌。
      const def = E.CARD_DEFS[l.defId];
      const base = def && !def.memoryCost ? (def.cost || 0) : null;
      if (base !== null && typeof l.cost === 'number' && l.cost !== base) {
        s += '（' + base + '费→' + l.cost + '费）';
      }
      if (l.targets && l.targets.length) {
        const names = l.targets.map(function (u) {
          if (u === null) return '敌方牌手';
          const loc = state ? E.findCard(state, u) : null;
          return loc ? nameOfDefId(loc.card.defId) : '';
        }).filter(Boolean);
        if (names.length) s += ' → ' + names.join('、');
      }
      return s;
    },
    // 正常不该出现：说明调用方漏传选择，引擎用了默认值兜底
    autoChoice: function (l) { return '（未指定选择，按默认结算）' + nameOfDefId(l.defId); },
    costReduce: function (l) {
      return '「' + (l.name || nameOfDefId(l.defId)) + '」费用 ' + l.before + '→' + l.after;
    },
    enter: function (l) { return '「' + nameOfDefId(l.defId) + '」入场'; },
    leave: function (l) { return '「' + nameOfDefId(l.defId) + '」离场'; },
    damage: function (l) { return '造成 ' + l.amount + ' 点伤害'; },
    damageLeader: function (l) { return '牌手受到 ' + l.amount + ' 点伤害（剩 ' + l.hp + '）'; },
    // 满血时获得资本会发一条 amount=0 的回复事件：不写进日志，
    // 否则一次效果能在日志里刷出好几行「牌手恢复 0 点」
    healLeader: function (l) {
      if (!l.amount) return '';
      return '牌手恢复 ' + l.amount + ' 点（剩 ' + l.hp + '）';
    },
    evolve: function (l) { return '「' + nameOfDefId(l.defId) + '」进阶'; },
    draw: function (l) { return '抽到「' + nameOfDefId(l.defId) + '」'; },
    wound: function (l) {
      if (!l.defId) return '敌方牌手裂伤 +' + l.amount + '（共 ' + l.total + ' 层）';
      return '「' + nameOfDefId(l.defId) + '」裂伤 +' + l.amount + '（共 ' + l.total + ' 层）';
    },
    transform: function (l) {
      if (l.fromDefId) return '「' + nameOfDefId(l.fromDefId) + '」变形为「' + nameOfDefId(l.defId) + '」';
      return '变形为「' + nameOfDefId(l.defId) + '」';
    },
    leaderMaxHp: function (l) {
      return '牌手生命上限 -' + l.amount + '（剩 ' + l.maxHp + '）';
    },
    comrade: function (l) {
      return '「' + nameOfDefId(l.defId) + '」成为同袍';
    },
    shield: function (l) { return '获得 ' + l.amount + ' 点护盾'; },
    shieldAbsorb: function (l) { return '护盾吸收 ' + l.absorbed + ' 点'; },
    capitalGain: function (l) { return '资本 +' + l.amount; },
    debtGain: function (l) { return '负债 +' + l.amount; },
    fuelGain: function (l) { return '开拓燃料 +' + l.amount; },
    memoryGain: function (l) { return '忆质 +' + l.amount; },
    cooperation: function (l) { return '协作 +' + l.amount; },
    heatGain: function (l) { return '热意 +' + l.amount; },
    deathWard: function (l) { return '免死触发，牌手恢复到 ' + l.hp + ' 点'; },
    lethalGuard: function (l) { return '「' + nameOfDefId(l.defId) + '」替牌手挡下致命伤害并自毁'; },
    damagePrevented: function (l) { return '此次 ' + l.amount + ' 点伤害被免除'; },
    durationReduce: function (l) { return '「' + nameOfDefId(l.defId) + '」持续回合 -1（剩 ' + l.left + '）'; },
    gameover: function (l) {
      if (l && l.reason === 'deckout') return '牌组抽空，判负';
      if (l && l.reason === 'deckoutWin') return '牌组抽空，反转为胜利';
      if (l && l.reason === 'research42') return '研究进度 42 —— 赞达尔·壹·桑原直接获胜';
      return '对局结束';
    },
    reveal: function (l) { return '翻开「' + nameOfDefId(l.defId) + '」'; },
    revealReturn: function (l) { return '「' + nameOfDefId(l.defId) + '」盖回牌组顶'; },
    foresight: function (l) { return '「' + nameOfDefId(l.defId) + '」进入预见区（共 ' + l.total + '）'; },
    pickTop: function (l) { return '从牌组顶 ' + l.offered + ' 张里选出「' + nameOfDefId(l.defId) + '」'; },
    shuffleBack: function (l) { return '预见区 ' + l.count + ' 张洗回牌组'; },
    swapForesight: function (l) {
      return '预见区与牌组对调（牌组 ' + l.deck + ' / 预见区 ' + l.foresight + '）';
    },
    autoEvolve: function (l) { return '「' + nameOfDefId(l.defId) + '」自动进阶'; },
    // 美学底本（鉴知）：任意攻击都会触发，日志说清它做了什么，
    // 否则玩家看到「发动了」但数值没变，还是会觉得没生效。
    aesthetics: function (l) {
      if (!l.pearlCount) return '「美学底本」：我方场上没有真珠，未产生效果';
      const parts = [];
      if (l.advanced) parts.push('真珠自动进阶 ' + l.advanced + ' 个');
      if (l.capital) parts.push('资本 +' + l.capital);
      if (!parts.length) parts.push('没有未进阶的真珠可进阶');
      return '「美学底本」发动：' + parts.join('，');
    },
    message: function (l) { return l.text; }
  };

  function renderLog() {
    const body = $('logBody');
    if (!state) { body.innerHTML = ''; return; }
    const rows = [];
    const start = Math.max(logClearedAt, state.log.length - 220);
    state.log.forEach(function (l, idx) {
      if (idx < start) return;
      const fn = LOG_RULES[l.type];
      if (!fn) return;
      let text = '';
      try { text = fn(l); } catch (e) { return; }
      if (!text) return;
      const cls = l.player === PLAYER ? 'mine' : (l.player === ENEMY ? 'theirs' : '');
      rows.push('<div class="row ' + cls + '"><span class="t">T' + l.turn + '</span>' +
        '<span class="s">' + escapeHtml(text) + '</span></div>');
    });
    body.innerHTML = rows.length ? rows.join('') : '<div style="color:#4a5c7d">暂无记录</div>';
    body.scrollTop = body.scrollHeight;
  }

  // ---------------------------------------------------------------------------
  // 牌组 / 弃牌区：数量角标跟着真实区更新
  // ---------------------------------------------------------------------------
  function renderDeckZones() {
    if (!state) return;
    const sides = [['enemy', ENEMY], ['ally', PLAYER]];
    for (const pair of sides) {
      const side = state.players[pair[1]];
      const deckNum = $(pair[0] + 'DeckNum');
      const graveNum = $(pair[0] + 'GraveNum');
      if (deckNum) deckNum.textContent = String(side.deck.length);
      if (graveNum) graveNum.textContent = String(side.graveyard.length);
      const zone = $(pair[0] + 'DeckZone');
      if (zone) zone.title = (pair[0] === 'ally' ? '我方' : '敌方') + '牌组 · ' + side.deck.length + ' 张';
      const grave = $(pair[0] + 'GraveZone');
      if (grave) grave.title = (pair[0] === 'ally' ? '我方' : '敌方') + '弃牌区 · ' + side.graveyard.length + ' 张';
    }
  }

  // ---------------------------------------------------------------------------
  // 战斗动画（影之诗式）
  //
  // 战场每次 render 都会 innerHTML='' 重建卡牌 DOM，所以动画不能挂在卡牌上，
  // 一律画在独立的 #fxLayer 覆盖层：render 前快照旧坐标，render 后取新坐标，
  // 再按新增的 log 事件把冲撞 / 受击 / 进阶 / 飘字贴到对应位置。
  // 无真实 DOM 的环境（UI 测试 stub）只记录 fxHistory，不建节点。
  // ---------------------------------------------------------------------------
  function snapshotRects() {
    const out = {};
    if (typeof document.querySelectorAll !== 'function') return out;
    try {
      const cards = document.querySelectorAll(
        '#allyLane .card[data-uid], #enemyLane .card[data-uid], #hand .card[data-uid]'
      );
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i];
        if (!el.dataset || typeof el.getBoundingClientRect !== 'function') continue;
        const r = el.getBoundingClientRect();
        if (!r || !r.width) continue;
        out['u' + el.dataset.uid] = { x: r.left, y: r.top, w: r.width, h: r.height, el: el };
      }
      [['#enemyBar', 'enemyBar'], ['#allyBar', 'allyBar'],
       ['#enemyDeckZone', 'enemyDeckZone'], ['#allyDeckZone', 'allyDeckZone'],
       ['#enemyGraveZone', 'enemyGraveZone'], ['#allyGraveZone', 'allyGraveZone']].forEach(function (pair) {
        const el = document.querySelector(pair[0]);
        if (!el || typeof el.getBoundingClientRect !== 'function') return;
        const r = el.getBoundingClientRect();
        if (r && r.width) out[pair[1]] = { x: r.left, y: r.top, w: r.width, h: r.height };
      });
    } catch (e) { /* 环境不支持几何信息时静默降级 */ }
    return out;
  }

  function fxEl(cls, rect, opts) {
    const layer = $('fxLayer');
    if (!layer || typeof layer.getBoundingClientRect !== 'function' || !rect) return null;
    opts = opts || {};
    const d = document.createElement('div');
    d.className = cls;
    d.style.left = (rect.x + (opts.dx || 0)) + 'px';
    d.style.top = (rect.y + (opts.dy || 0)) + 'px';
    if (opts.w) d.style.width = opts.w + 'px';
    if (opts.h) d.style.height = opts.h + 'px';
    layer.appendChild(d);
    d.addEventListener('animationend', function () {
      if (d.parentNode) d.parentNode.removeChild(d);
    });
    return d;
  }

  function fxFloat(text, rect, kind) {
    if (!rect) return;
    const d = fxEl('fxfloat' + (kind ? ' ' + kind : ''), rect, {
      dx: rect.w / 2, dy: rect.h / 2 - 18
    });
    if (d) d.textContent = text;
  }

  function fxHitAt(rect, bar) {
    if (!rect) return;
    fxEl(bar ? 'fxbarhit' : 'fxhit', rect, {
      dx: -7, dy: -7, w: rect.w + 14, h: rect.h + 14
    });
  }

  function fxLunge(from, to) {
    if (!from || !to) return;
    const d = fxEl('fxlunge', from, { w: from.w, h: from.h });
    if (!d) return;
    d.style.setProperty('--tx', (to.x + to.w / 2 - from.x - from.w / 2).toFixed(1) + 'px');
    d.style.setProperty('--ty', (to.y + to.h / 2 - from.y - from.h / 2).toFixed(1) + 'px');
    if (from.el && typeof from.el.cloneNode === 'function') {
      const clone = from.el.cloneNode(true);
      clone.style.width = '100%';
      clone.style.height = '100%';
      d.appendChild(clone);
    } else {
      d.style.background = 'linear-gradient(160deg,#28406e,#15213a)';
      d.style.border = '1px solid rgba(150,200,255,.7)';
      d.style.borderRadius = '10px';
    }
  }

  function fxEvolveAt(rect) {
    if (!rect) return;
    fxEl('fxevolve', rect, { w: rect.w, h: rect.h });
    fxEl('fxring', rect, { dx: rect.w / 2 - 42, dy: rect.h / 2 - 42, w: 84, h: 84 });
    fxFloat('进阶！', rect, 'adv');
  }

  function fxEnterAt(rect) { if (rect) fxEl('fxenter', rect, { w: rect.w, h: rect.h }); }
  function fxLeaveAt(rect) { if (rect) fxEl('fxleave', rect, { w: rect.w, h: rect.h }); }
  function fxBurstAt(rect) {
    if (!rect) return;
    fxEl('fxburst', rect, { dx: rect.w / 2 - 46, dy: rect.h / 2 - 46, w: 92, h: 92 });
  }

  // 牌在两张区域之间飞：draw / discard / destroy / vanish / shuffle 共用
  function flyCard(from, to, cls, cloneFrom) {
    if (!from || !to) return;
    const w = Math.min(to.w || 128, 128);
    const h = Math.min(to.h || 178, 178);
    const d = fxEl('fxcardmove ' + cls, {
      x: from.x + from.w / 2 - w / 2,
      y: from.y + from.h / 2 - h / 2
    }, { w: w, h: h });
    if (!d) return;
    d.innerHTML = '<div class="fxcardback"></div>';
    d.style.setProperty('--tx', (to.x + to.w / 2 - from.x - from.w / 2).toFixed(1) + 'px');
    d.style.setProperty('--ty', (to.y + to.h / 2 - from.y - from.h / 2).toFixed(1) + 'px');
    const src = cloneFrom && (cloneFrom.el || cloneFrom);
    if (src && typeof src.cloneNode === 'function') {
      const clone = src.cloneNode(true);
      clone.style.width = '100%';
      clone.style.height = '100%';
      clone.style.position = 'absolute';
      clone.style.left = '0px';
      clone.style.top = '0px';
      d.appendChild(clone);
    }
  }

  function fxDestroyAt(rect, cloneFrom) {
    if (!rect) return;
    const d = fxEl('fxdestroy', rect, { w: rect.w, h: rect.h });
    if (!d) return;
    for (let i = 0; i < 7; i++) {
      const s = document.createElement('div');
      s.className = 'fxshard';
      const a = (Math.PI * 2 * i) / 7;
      const dist = 34 + (i % 3) * 16;
      s.style.setProperty('--sx', (Math.cos(a) * dist).toFixed(1) + 'px');
      s.style.setProperty('--sy', (Math.sin(a) * dist).toFixed(1) + 'px');
      s.style.setProperty('--sr', (120 + i * 37) + 'deg');
      d.appendChild(s);
    }
    if (cloneFrom && cloneFrom.el && typeof cloneFrom.el.cloneNode === 'function') {
      const clone = cloneFrom.el.cloneNode(true);
      clone.style.width = '100%';
      clone.style.height = '100%';
      clone.style.position = 'absolute';
      clone.style.left = '0px';
      clone.style.top = '0px';
      clone.style.opacity = '.35';
      d.appendChild(clone);
    }
  }

  function fxVanishAt(rect, cloneFrom) {
    if (!rect) return;
    const d = fxEl('fxvanish', rect, { w: rect.w, h: rect.h });
    if (!d) return;
    const src = cloneFrom && (cloneFrom.el || cloneFrom);
    if (src && typeof src.cloneNode === 'function') {
      const clone = src.cloneNode(true);
      clone.style.width = '100%';
      clone.style.height = '100%';
      clone.style.position = 'absolute';
      clone.style.left = '0px';
      clone.style.top = '0px';
      d.appendChild(clone);
    }
  }

  function fxShuffleAt(rect) {
    if (!rect) return;
    const d = fxEl('fxshuffle', rect, { dx: -6, dy: -12, w: rect.w + 12, h: rect.h + 24 });
    if (!d) return;
    const offsets = [[-14, 10], [14, 8], [-10, -10], [12, -12]];
    for (const off of offsets) {
      const s = document.createElement('div');
      s.className = 'fxshufflecard';
      s.style.setProperty('--sx', off[0] + 'px');
      s.style.setProperty('--sy', off[1] + 'px');
      d.appendChild(s);
    }
  }

  function playFx(events, prevRects, newRects) {
    if (!events || !events.length) return;
    const old = function (uid) { return prevRects['u' + uid] || newRects['u' + uid]; };
    const fresh = function (uid) { return newRects['u' + uid] || prevRects['u' + uid]; };
    const bar = function (player) { return player === PLAYER ? newRects.allyBar : newRects.enemyBar; };
    const zone = function (player, which) {
      const key = (player === PLAYER ? 'ally' : 'enemy') +
        (which === 'deck' ? 'DeckZone' : 'GraveZone');
      return newRects[key] || prevRects[key];
    };

    // 分阶段播放：冲撞 → 命中 → 离场 → 抽牌/洗牌。
    // 伤害飘字对齐 lunge 的命中帧（.72s * 38% ≈ 280ms），不再同时炸开。
    const DELAY = {
      attack: 0,
      costReduce: 120,
      evolve: 180,
      enter: 220,
      damage: 280,
      damageLeader: 280,
      healLeader: 300,
      shieldAbsorb: 300,
      damagePrevented: 300,
      lethalGuard: 320,
      leave: 500,
      destroy: 500,
      vanish: 500,
      discard: 600,
      burn: 600,
      draw: 640,
      shuffle: 720
    };
    const layer = $('fxLayer');
    const realFx = !!(layer && typeof layer.getBoundingClientRect === 'function');
    let seq = 0;
    const queue = function (kind, fn) {
      if (!kind) return;
      // fxHistory 同步记录，UI 测试不依赖定时器也能断言动画种类
      fxHistory.push(kind);
      if (fxHistory.length > 80) fxHistory.splice(0, fxHistory.length - 80);
      if (!realFx) return;
      const step = Math.min(seq++ * 45, 300);
      const delay = (DELAY[kind] === undefined ? 0 : DELAY[kind]) + step;
      if (delay <= 0) fn(); else setTimeout(fn, delay);
    };

    for (const ev of events) {
      if (ev.type === 'attack') {
        const from = old(ev.uid);
        const to = ev.targetUid ? old(ev.targetUid) : bar(ev.targetPlayer);
        // from.el 是 render 前的旧节点，cloneNode 仍然可用
        queue('attack', function () { fxLunge(from, to); });
      } else if (ev.type === 'damage') {
        const r = old(ev.uid);
        queue('damage', function () { fxHitAt(r); fxFloat('-' + ev.amount, r); });
      } else if (ev.type === 'damageLeader') {
        const r = bar(ev.targetPlayer);
        queue('damageLeader', function () { fxHitAt(r, true); fxFloat('-' + ev.amount, r); });
      } else if (ev.type === 'healLeader') {
        if (ev.amount > 0) {
          queue('healLeader', function () { fxFloat('+' + ev.amount, bar(ev.player), 'heal'); });
        }
      } else if (ev.type === 'evolve') {
        queue('evolve', function () { fxEvolveAt(old(ev.uid)); });
      } else if (ev.type === 'enter') {
        queue('enter', function () { fxEnterAt(fresh(ev.uid)); });
      } else if (ev.type === 'draw') {
        // 牌组 → 手牌：克隆新渲染出的手牌，让它从牌堆背面飞到手牌位
        queue('draw', function () {
          flyCard(zone(ev.player, 'deck'), fresh(ev.uid), 'draw', fresh(ev.uid));
        });
      } else if (ev.type === 'burn') {
        // 手牌满导致的烧牌：只有 defId，画成牌组 → 弃牌区
        queue('burn', function () {
          flyCard(zone(ev.player, 'deck'), zone(ev.player, 'grave'), 'discard', null);
        });
      } else if (ev.type === 'discard') {
        queue('discard', function () {
          flyCard(old(ev.uid), zone(ev.player, 'grave'), 'discard', old(ev.uid));
        });
      } else if (ev.type === 'vanish') {
        const r = old(ev.uid);
        queue('vanish', function () {
          fxVanishAt(r, r);
          if (r) flyCard(r, zone(ev.player, 'grave'), 'vanish', r);
        });
      } else if (ev.type === 'shuffle' || ev.type === 'shuffleIntoDeck' ||
                 ev.type === 'shuffleBack' || ev.type === 'shuffleHand') {
        queue('shuffle', function () {
          if (ev.uid !== undefined) {
            flyCard(old(ev.uid), zone(ev.player, 'deck'), 'shuffle', old(ev.uid));
          }
          fxShuffleAt(zone(ev.player, 'deck'));
        });
      } else if (ev.type === 'leave') {
        const r = prevRects['u' + ev.uid];
        if (ev.reason === 'destroyed') {
          queue('destroy', function () {
            fxDestroyAt(r, r);
            flyCard(r, zone(ev.player, 'grave'), 'destroy', r);
          });
        } else {
          queue('leave', function () {
            fxLeaveAt(r);
            flyCard(r, zone(ev.player, 'grave'), 'discard', r);
          });
        }
      } else if (ev.type === 'damagePrevented') {
        queue('damagePrevented', function () { fxFloat('免伤', bar(ev.targetPlayer), 'guard'); });
      } else if (ev.type === 'shieldAbsorb') {
        queue('shieldAbsorb', function () {
          fxFloat('护盾 -' + ev.absorbed, bar(ev.targetPlayer), 'guard');
        });
      } else if (ev.type === 'costReduce') {
        // 敌方手牌不公开，降费牌只能靠飘字解释，免得看起来像越费出牌
        const r = old(ev.uid) || fresh(ev.uid) || bar(ev.player);
        queue('costReduce', function () { fxFloat('费用 ' + ev.before + '→' + ev.after, r, 'cost'); });
      } else if (ev.type === 'maxEnergy') {
        // 费用上限被抬高：在阵营条上飘一下，不然玩家完全看不出这张牌做了什么
        const r = bar(ev.player);
        queue('maxEnergy', function () {
          fxFloat('费用上限 +' + (ev.amount || 1) + '（' + ev.maxEnergy + '）', r, 'cost');
        });
      } else if (ev.type === 'lethalGuard') {
        queue('lethalGuard', function () { fxBurstAt(prevRects['u' + ev.uid]); });
      } else if (ev.type === 'aesthetics') {
        // 美学底本发动：在被赋予的角色身上飘一句，告诉玩家「这一下是我打的」
        const r = prevRects['u' + ev.uid] || fresh(ev.uid) || bar(ev.player);
        queue('aesthetics', function () {
          fxFloat(ev.pearlCount ? '美学底本' : '美学底本（无真珠）', r, 'guard');
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 总渲染
  // ---------------------------------------------------------------------------
  function render() {
    if (!state) return;

    // 动画：先快照旧战场坐标、取出新增事件；DOM 重建后再播放
    const prevRects = snapshotRects();
    const freshEvents = state.log.slice(fxLogIndex);
    fxLogIndex = state.log.length;

    $('turnBadge').textContent = '第 ' + state.turn + ' 回合 · ' +
      (state.active === PLAYER ? '你的回合' : '对手回合');

    renderBar(ENEMY);
    renderBar(PLAYER);
    renderLane(ENEMY);
    renderLane(PLAYER);
    renderDeckZones();
    renderForesight();
    renderHand();
    renderChoiceBar();
    renderTurnPanel();
    if (popUid !== null) renderCardPop(false);
    renderDecision();
    renderRevealPop();
    flashTurn();

    const enemyBarEl = document.querySelector('.bar.enemy');
    const canPickFace = (pending && pending.spec.kind !== 'option' && pending.spec.allowLeader)
      || (!pending && attackerUid);
    enemyBarEl.style.cursor = canPickFace ? 'crosshair' : '';
    enemyBarEl.style.boxShadow = canPickFace
      ? (pending ? '0 0 0 2px rgba(255,212,121,.85)' : '0 0 0 1px rgba(255,111,98,.8)')
      : '';

    renderHint();
    renderLog();

    // 新 DOM 已就位，把事件映射到覆盖层动画
    playFx(freshEvents, prevRects, snapshotRects());
  }

  // ---------------------------------------------------------------------------
  // 交互
  // ---------------------------------------------------------------------------

  // 出牌入口：先判断是否需要选择，需要则进入选择流程，否则直接打出
  function tryPlayCard(card) {
    if (!state || state.phase === 'over') return;
    if (awaitingDecision()) return;
    if (!isMyTurn()) { toast('对手回合，请稍候'); return; }
    if (!E.canPlay(state, PLAYER, card.uid)) {
      // 尽量给出「为什么不能打」的原因
      const spec = E.describeChoice(state, PLAYER, card.uid);
      if (spec && !spec.legal) {
        toast(spec.note || '没有合法目标，无法打出');
      } else {
        toast('无法打出该牌');
      }
      return;
    }

    const spec = E.describeChoice(state, PLAYER, card.uid);
    if (!spec) {
      doPlay(card, undefined, null);
      return;
    }

    selected = null;
    attackerUid = null;
    pending = {
      card: card,
      spec: spec,
      picked: [],
      options: []
    };
    render();
  }

  // 把当前选择提交出去
  function confirmPending() {
    if (!pending) return;
    const spec = pending.spec;
    if (!pendingReady()) {
      toast('还需要选择 ' + Math.max(0, mustPick(spec) - pending.picked.length) + ' 个目标');
      return;
    }
    const card = pending.card;
    const evolveUid = pending.evolveUid;
    let chosen;

    if (spec.kind === 'option') {
      chosen = { options: pending.options.slice(), option: pending.options[0] };
    } else {
      chosen = { targets: pending.picked.slice() };
    }

    pending = null;

    // 进阶选目标 / 选法术：把选出来的结果交给 evolve，别让卡牌自己蒙一个
    if (evolveUid) {
      const target = (chosen.targets && chosen.targets.length) ? chosen.targets[0] : undefined;
      const optionIdx = (spec.kind === 'option') ? chosen.option : undefined;
      try {
        E.evolve(state, PLAYER, evolveUid, target, optionIdx);
        selected = null;
        attackerUid = null;
        render();
        checkResult();
      } catch (err) {
        toast(err.message || '无法进阶');
      }
      return;
    }

    doPlay(card, undefined, chosen);
  }

  // 选中/取消一个目标（角色或手牌）
  function togglePick(uid) {
    if (!pending || pending.spec.kind === 'option') return false;
    if (!isCandidate(uid)) return false;

    const at = pending.picked.indexOf(uid);
    if (at >= 0) {
      pending.picked.splice(at, 1);
      render();
      return true;
    }

    const max = pending.spec.count || 1;
    if (pending.picked.length >= max) {
      if (max === 1) pending.picked = [uid];
      else { pending.picked.shift(); pending.picked.push(uid); }
    } else {
      pending.picked.push(uid);
    }
    render();

    // 单目标：选完立刻结算，少一次点击
    if (max === 1) {
      setTimeout(function () { if (pending) confirmPending(); }, 90);
    }
    return true;
  }

  function onHandClick(card, el) {
    if (Date.now() < suppressClickUntil) return;   // 刚拖拽完，别把松手当成点击
    if (infoJustOpened) { infoJustOpened = false; return; }
    if (!state || state.phase === 'over') return;
    if (awaitingDecision()) return;
    if (!isMyTurn()) { toast('对手回合，请稍候'); return; }

    // 选择流程中：点手牌就是选/取消这张牌（焚化这类）
    if (pending) {
      if (togglePick(card.uid)) return;
      toast('这张牌不是可选目标');
      return;
    }

    if (selected && selected.zone === 'hand' && selected.uid === card.uid) {
      tryPlayCard(card);
      return;
    }
    selected = { zone: 'hand', uid: card.uid };
    attackerUid = null;
    // 点手牌：浮窗贴在这张牌旁边，效果与「打出」都在上面
    showCardPop(card, el);
    render();
  }

  function onMyFieldClick(card, el) {
    if (!state || state.phase === 'over') return;
    if (awaitingDecision()) return;
    if (!isMyTurn()) { toast('对手回合，请稍候'); return; }

    // 选择流程中：我方角色可能是增益类法术的目标
    if (pending) {
      if (togglePick(card.uid)) return;
      toast('该角色不是可选目标');
      return;
    }

    if (selected && selected.zone === 'hand') {
      const handCard = findInHand(PLAYER, selected.uid);
      if (handCard) {
        // 需要选择的牌不能靠「点角色」蒙混过去，统一走选择流程
        const spec = E.describeChoice(state, PLAYER, handCard.uid);
        if (spec) {
          if (spec.kind === 'target' && isCandidateUid(handCard, card.uid)) {
            tryPlayCard(handCard);
            if (pending) { pending.picked = [card.uid]; confirmPending(); }
            return;
          }
          tryPlayCard(handCard);
          return;
        }
        doPlay(handCard, card.uid, null);
        return;
      }
    }

    if (E.canAttack(state, PLAYER, card.uid)) {
      attackerUid = card.uid;
      selected = { zone: 'field', uid: card.uid };
    } else {
      selected = { zone: 'field', uid: card.uid };
      attackerUid = null;
    }
    // 能攻击的角色以前点了只进入攻击状态，浮窗一出来就能看到效果与「进阶」
    showCardPop(card, el);
    render();
  }

  // 判断某个 uid 是否在「刚算出的 spec」候选里（不依赖 pending 已被设置）
  function isCandidateUid(card, uid) {
    const spec = E.describeChoice(state, PLAYER, card.uid);
    if (!spec || !spec.candidates) return false;
    return spec.candidates.some(function (c) { return c.uid === uid; });
  }

  function onEnemyFieldClick(card, el) {
    if (!state || state.phase === 'over') return;
    if (awaitingDecision()) return;
    if (!isMyTurn()) return;

    if (pending) {
      if (togglePick(card.uid)) return;
      toast('该角色不是可选目标');
      return;
    }

    if (selected && selected.zone === 'hand') {
      const handCard = findInHand(PLAYER, selected.uid);
      if (handCard) {
        const spec = E.describeChoice(state, PLAYER, handCard.uid);
        if (spec) {
          tryPlayCard(handCard);
          if (pending && isCandidateUid(handCard, card.uid)) {
            pending.picked = [card.uid];
            confirmPending();
          }
          return;
        }
        doPlay(handCard, card.uid, null);
        return;
      }
    }
    if (attackerUid) { doAttack(attackerUid, card.uid); return; }
    // 既没在选目标也没在攻击：点敌方角色就是「我想看看这张牌」
    showCardPop(card, el);
  }

  function onEnemyLeaderClick() {
    if (awaitingDecision()) return;
    if (!isMyTurn()) return;

    // 法术打脸目标
    if (pending && pending.spec.kind !== 'option') {
      if (!pending.spec.allowLeader) { toast('这张牌不能指定牌手'); return; }
      pending.picked = [null];
      render();
      confirmPending();
      return;
    }

    if (attackerUid) doAttack(attackerUid, null);
  }

  function doPlay(card, targetUid, chosen) {
    try {
      E.playCard(state, PLAYER, card.uid, targetUid, chosen || undefined);
      selected = null;
      attackerUid = null;
      pending = null;
      hideCardPop();
      render();
      checkResult();
    } catch (err) {
      toast(err.message || '无法打出');
    }
  }

  function doAttack(attackerId, targetUid) {
    try {
      E.attack(state, PLAYER, attackerId, targetUid);
      selected = null;
      attackerUid = null;
      hideCardPop();
      render();
      checkResult();
    } catch (err) {
      toast(err.message || '无法攻击');
    }
  }

  function doEvolve(uid) {
    if (awaitingDecision()) return;
    // 卡芙卡这类「进阶效果要指定目标」、开拓者这类「进阶选一张法术」：
    // 先让玩家选，选完再真正进阶。option 型也要弹窗。
    const spec = E.describeAdvanceChoice(state, PLAYER, uid);
    if (spec) {
      if (!spec.legal) { toast(spec.kind === 'option' ? '没有可选的法术' : '没有可选的进阶目标'); return; }
      pending = { card: null, evolveUid: uid, spec: spec, picked: [], options: [] };
      selected = { zone: 'field', uid: uid };
      attackerUid = null;
      render();
      return;
    }
    try {
      E.evolve(state, PLAYER, uid);
      selected = null;
      attackerUid = null;
      render();
      checkResult();
    } catch (err) {
      toast(err.message || '无法进阶');
    }
  }

  function endTurn() {
    if (!isMyTurn()) return;
    if (awaitingDecision()) { toast('先处理翻开的选择'); return; }
    selected = null;
    attackerUid = null;
    pending = null;
    // 先放「回合结束」横幅，紧接着的「对手回合」横幅延后一点，别叠在一起
    showTurnBanner('回合结束', '第 ' + state.turn + ' 回合 · 交给对手', false);
    bannerCooldown = Date.now() + 660;
    E.endTurn(state);
    render();
    checkResult();
    ensureAI();
  }

  // ---------------------------------------------------------------------------
  // AI
  // ---------------------------------------------------------------------------
  function ensureAI() {
    if (!state || state.phase === 'over') return;
    if (pvpMode || (window.PvP && window.PvP.active())) return;   // 房间对战由远端玩家行动
    if (awaitingDecision()) return;      // 玩家还有翻开/三选一没点，AI 得等
    if (state.active !== ENEMY) return;
    if (aiTimer) return;
    // 给抽牌/离场/洗牌动画留完整播放时间，避免上一步还没结束下一步就盖上来
    aiTimer = setTimeout(aiStep, 1500);
  }

  function aiStep() {
    aiTimer = null;
    if (pvpMode || (window.PvP && window.PvP.active())) return;
    if (!state || state.phase === 'over' || state.active !== ENEMY) { render(); return; }
    if (awaitingDecision()) { render(); return; }
    if (playRevealCb) return;          // 亮牌浮层还开着，等玩家看完再继续

    let act;
    try {
      act = AI.nextAction(state, ENEMY);
    } catch (e) {
      act = { type: 'end' };
    }

    // 出牌前先把牌亮出来，玩家点「知道了」（或 1.7 秒后）才真正结算
    if (act.type === 'play') {
      const loc = E.findCard(state, act.uid);
      const card = loc && loc.card;
      if (card && !playRevealCb) {
        revealEnemyPlay(card, function () {
          if (!state || state.phase === 'over') return;
          try {
            // 期间状态可能变过（例如玩家关掉浮层前触发了别的结算），再核一次
            if (E.canPlay(state, ENEMY, act.uid)) {
              const d = E.CARD_DEFS[card.defId] || {};
              const base = d.cost || 0;
              const paid = E.effectiveCost(card, ENEMY);
              E.playCard(state, ENEMY, act.uid, undefined, act.chosen);
              if (d.name && paid < base) {
                toast('对手打出「' + d.name + '」：原始 ' + base + ' 费，减费后 ' + paid + ' 费');
              }
            }
          } catch (e) {
            /* 结算失败就让 AI 收回合，别卡死 */
          }
          render();
          checkResult();
          ensureAI();
        });
        return;
      }
    }

    try {
      if (act.type === 'play') {
        // 出牌前再核一次合法性，避免决策与执行之间状态变化导致「越费出牌」
        if (!E.canPlay(state, ENEMY, act.uid)) throw new Error('AI 选择了不可打出的牌');
        const loc = E.findCard(state, act.uid);
        const card = loc && loc.card;
        const d = card ? E.CARD_DEFS[card.defId] : null;
        const base = d ? (d.cost || 0) : 0;
        const paid = card ? E.effectiveCost(card, ENEMY) : base;
        E.playCard(state, ENEMY, act.uid, undefined, act.chosen);
        // 被偏方三八面骰/银河大乐透降过费的牌，明确告诉玩家实际费用
        if (d && paid < base) {
          toast('对手打出「' + d.name + '」：原始 ' + base + ' 费，减费后 ' + paid + ' 费');
        }
      }
      else if (act.type === 'attack') E.attack(state, ENEMY, act.uid, act.targetUid);
      else if (act.type === 'evolve') {
        E.evolve(state, ENEMY, act.uid, act.advanceTarget, act.advanceOption);
      }
      else {
        E.endTurn(state);
        render();
        checkResult();
        return;
      }
    } catch (e) {
      E.endTurn(state);
      render();
      checkResult();
      return;
    }

    render();
    checkResult();
    ensureAI();
  }

  // ---------------------------------------------------------------------------
  // 胜负
  // ---------------------------------------------------------------------------
  function checkResult() {
    if (state.phase !== 'over') return;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }

    const iWin = state.winner === PLAYER;
    const title = $('resultTitle');
    title.textContent = iWin ? '胜利' : '败北';
    title.className = 'result-title ' + (iWin ? 'win' : 'lose');
    $('resultDesc').textContent = '第 ' + state.turn + ' 回合 · 你 ' +
      Math.max(0, state.players[PLAYER].leaderHp) + ' 血 / 对手 ' +
      Math.max(0, state.players[ENEMY].leaderHp) + ' 血';
    $('resultOverlay').classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // 左侧战斗日志折叠（手机默认折叠，桌面默认展开，玩家选择会记住）
  // ---------------------------------------------------------------------------
  const LOG_COLLAPSE_KEY = 'hsrLogCollapsed';
  function isLandscapePhone() {
    const h = window.innerHeight ||
      (document.documentElement && document.documentElement.clientHeight) || 0;
    return h > 0 && h <= 520;
  }
  function logCollapseKey() {
    return LOG_COLLAPSE_KEY + (isLandscapePhone() ? ':landscape' : '');
  }
  function setLogCollapsed(collapsed, key) {
    const side = $('logSide');
    const btn = $('logToggle');
    if (side) side.classList.toggle('collapsed', !!collapsed);
    if (btn) {
      btn.textContent = collapsed ? '展开' : '折叠';
      btn.title = collapsed ? '展开战斗日志' : '折叠战斗日志';
    }
    try { window.localStorage.setItem(key || logCollapseKey(), collapsed ? '1' : '0'); } catch (e) {}
  }
  function initLogCollapse() {
    const key = logCollapseKey();
    let saved = null;
    try { saved = window.localStorage.getItem(key); } catch (e) {}
    const width = window.innerWidth ||
      (document.documentElement && document.documentElement.clientWidth) || 0;
    const narrow = width > 0 && width <= 760;
    const landscape = isLandscapePhone();
    setLogCollapsed(saved === null ? (narrow || landscape) : saved === '1', key);
    if ($('logToggle')) {
      $('logToggle').onclick = function (e) {
        e.stopPropagation();
        const side = $('logSide');
        setLogCollapsed(!(side && side.classList.contains('collapsed')), key);
      };
    }
  }

  // ---------------------------------------------------------------------------
  // 竖屏挡板 / 横屏锁定
  //
  // 这是横版卡牌对战：竖屏时战场和手牌根本铺不开，所以竖屏直接挡一层提示，
  // 横过来自动消失。手机上开局时再顺手试一次全屏 + 方向锁定（Chrome/Android 有效，
  // iOS Safari 不支持，失败就靠玩家自己转，不阻塞任何流程）。
  // ---------------------------------------------------------------------------
  let rotateSkipped = false;

  function shouldBlockPortrait() {
    if (rotateSkipped) return false;
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    return w <= 700 && h > w * 1.05;      // 明确是「手机竖屏」形状才挡
  }

  function updateRotateGate() {
    const box = $('rotateHint');
    if (!box) return;
    if (shouldBlockPortrait()) box.classList.remove('hidden');
    else box.classList.add('hidden');
  }

  function tryLockLandscape() {
    try {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (!coarse) return;                 // 桌面浏览器不要抢全屏
      const lock = function () {
        try {
          const so = window.screen && window.screen.orientation;
          if (so && typeof so.lock === 'function') {
            const p = so.lock('landscape');
            if (p && p.catch) p.catch(function () { /* 不支持就算了 */ });
          }
        } catch (e) { /* 忽略 */ }
      };
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        const p = el.requestFullscreen();
        if (p && p.then) p.then(lock).catch(lock);
        else lock();
      } else lock();
    } catch (e) { /* 忽略 */ }
  }

  // ---------------------------------------------------------------------------
  // 房间号 PvP
  // ---------------------------------------------------------------------------
  function setSeat(seat) {
    PLAYER = seat === 1 ? 1 : 0;
    ENEMY = 1 - PLAYER;
  }

  function pvpStatus(text) {
    const el = $('pvpStatus');
    if (el) el.textContent = text;
  }

  // 玩家 ID：本机首次生成一个固定短码，好友在私人房间里靠它确认是不是本人。
  // 昵称可随时改，ID 不变——换名字也不会让朋友认错人。
  const PLAYER_ID_KEY = 'cosmic_player_id_v1';
  const PLAYER_NAME_KEY = 'cosmic_player_name_v1';
  function myPlayerId() {
    let id = '';
    try { id = (window.localStorage && window.localStorage.getItem(PLAYER_ID_KEY)) || ''; } catch (e) {}
    if (!id) {
      id = ('000000' + Math.random().toString(36).slice(2, 8)).slice(-6).toUpperCase();
      try { if (window.localStorage) window.localStorage.setItem(PLAYER_ID_KEY, id); } catch (e) {}
    }
    return id;
  }
  function myPlayerName() {
    let name = '';
    try { name = (window.localStorage && window.localStorage.getItem(PLAYER_NAME_KEY)) || ''; } catch (e) {}
    return name || ('玩家' + myPlayerId().slice(0, 4));
  }
  function setMyPlayerName(name) {
    name = String(name || '').trim().slice(0, 12);
    try { if (window.localStorage) window.localStorage.setItem(PLAYER_NAME_KEY, name); } catch (e) {}
    updatePlayerIdBadge();
  }
  function updatePlayerIdBadge() {
    const el = $('playerIdBadge');
    if (!el) return;
    const id = myPlayerId();
    el.textContent = myPlayerName() + ' · ' + id;
    el.title = '我的玩家 ID：' + id + '（好友可在私人房间里核对）';
  }

  // 战斗顶栏显示房间号，联机时可见，点一下复制给朋友。
  let currentRoomCode = '';
  function setRoomBadge(code) {
    currentRoomCode = code || '';
    const el = $('roomBadge');
    if (!el) return;
    if (!currentRoomCode) { el.classList.remove('on'); el.textContent = ''; return; }
    el.textContent = '房间 ' + currentRoomCode + ' ⧉';
    el.classList.add('on');
  }
  function copyRoomCode() {
    if (!currentRoomCode) return;
    const done = function () { toast('房间号 ' + currentRoomCode + ' 已复制'); };
    const fallback = function () {
      const ta = document.createElement('textarea');
      ta.value = currentRoomCode;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('房间号：' + currentRoomCode); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(currentRoomCode).then(done).catch(fallback);
    } else fallback();
  }

  function currentFaction() {
    return FACTIONS.filter(function (f) { return f.key === $('pickA').value; })[0] || FACTIONS[0];
  }

  function pvpSetup() {
    const f = currentFaction();
    const deck = readSavedDeck(f).slice();
    if (myDeckShuffled && myDeckShuffled.length === deck.length) {
      return {
        deck: myDeckShuffled.slice(), faction: f.faction, factionKey: f.key,
        name: myPlayerName(), playerId: myPlayerId(), ready: false
      };
    }
    E.shuffleArray(deck);
    return {
      deck: deck, faction: f.faction, factionKey: f.key,
      name: myPlayerName(), playerId: myPlayerId(), ready: false
    };
  }

  // 私人房间大厅：双方 ID / 卡组可见，双方都准备后才进战斗。
  let lobbyRoomCode = '';
  let lobbyOpen = false;

  function renderLobbyPresetOptions() {
    const sel = $('lobbyPreset');
    if (!sel) return;
    sel.innerHTML = '';
    sel.appendChild(new Option('不使用预设', '', false, true));
    readPresets().forEach(function (p) {
      sel.appendChild(new Option(p.name + '（' + factionByKey(p.faction).name + '）', p.id));
    });
  }

  async function refreshLobby(room) {
    if (!lobbyOpen) return;
    if (!room && lobbyRoomCode) {
      try { room = await window.PvP.getRoom(lobbyRoomCode); } catch (e) { return; }
    }
    if (!room) return;
    if ($('lobbyRoomCode')) $('lobbyRoomCode').textContent = room.code;
    const mine = window.PvP.mySeat();
    const setups = [room.host_setup, room.guest_setup];
    const fallback = [room.host_name, room.guest_name];
    for (let i = 0; i < 2; i++) {
      const box = $('lobbySeat' + i);
      if (!box) continue;
      const parts = box.children;
      box.classList.toggle('me', i === mine);
      const setup = setups[i];
      if (!setup) {
        parts[0].textContent = i === 0 ? '房主' : '客人';
        parts[1].textContent = '等待加入';
        parts[2].textContent = '—';
        parts[3].textContent = '等待加入';
        parts[3].classList.remove('on');
        continue;
      }
      parts[0].textContent = setup.name || fallback[i] || (i === 0 ? '房主' : '客人');
      parts[1].textContent = 'ID ' + (setup.playerId || '—');
      parts[2].textContent = factionByKey(setup.factionKey).name + ' · ' +
        (Array.isArray(setup.deck) ? setup.deck.length : 0) + ' 张';
      parts[3].textContent = setup.ready ? '已准备 ✓' : '未准备';
      parts[3].classList.toggle('on', !!setup.ready);
    }
    const bothReady = !!(setups[0] && setups[1] && setups[0].ready && setups[1].ready);
    if ($('lobbyStatus')) $('lobbyStatus').textContent = bothReady
      ? '双方已准备' : (setups[1] ? '等待准备' : '等待玩家加入');
    if ($('lobbyReadyBtn')) $('lobbyReadyBtn').textContent =
      (setups[mine] && setups[mine].ready) ? '取消准备' : '准备';
    if ($('lobbyStartBtn')) $('lobbyStartBtn').disabled = !bothReady;
  }

  function openLobby(room) {
    lobbyRoomCode = room.code;
    lobbyOpen = true;
    $('roomOverlay').classList.remove('hidden');
    const fs = $('lobbyFaction');
    if (fs) {
      fs.innerHTML = '';
      FACTIONS.forEach(function (f) {
        fs.appendChild(new Option(f.name, f.key, false, f.key === $('pickA').value));
      });
    }
    renderLobbyPresetOptions();
    refreshLobby(room);
  }

  function closeLobby() {
    lobbyOpen = false;
    if ($('roomOverlay')) $('roomOverlay').classList.add('hidden');
  }

  async function lobbyToggleReady() {
    if (!window.PvP || !lobbyOpen) return;
    try {
      const room = await window.PvP.getRoom(lobbyRoomCode);
      const mine = window.PvP.mySeat();
      const setup = (mine === 0 ? room.host_setup : room.guest_setup) || {};
      await window.PvP.setReady(!setup.ready, pvpSetup());
      await refreshLobby();
    } catch (e) { toast((e && e.message) || '准备失败'); }
  }

  async function lobbyStart() {
    if (!window.PvP || !lobbyOpen) return;
    try {
      const started = await window.PvP.startNow();
      if (!started) toast('需要双方都准备并选择卡组');
      else closeLobby();
    } catch (e) { toast((e && e.message) || '开始对战失败'); }
  }

  async function lobbyChangeFaction() {
    if (!lobbyOpen) return;
    $('pickA').value = $('lobbyFaction').value;
    updateDeckSummary();
    renderFactionInfo();
    myDeckShuffled = null;
    // 卡组换了，之前的准备作废，避免拿旧卡组开局。
    try { await window.PvP.setReady(false, pvpSetup()); await refreshLobby(); } catch (e) {}
  }

  async function lobbyChangePreset() {
    if (!lobbyOpen) return;
    const pid = $('lobbyPreset').value;
    if (!pid) return;
    if (!loadPreset(pid)) { toast('预设载入失败'); return; }
    myDeckShuffled = null;
    try { await window.PvP.setReady(false, pvpSetup()); await refreshLobby(); } catch (e) {}
  }

  function applyRemoteState(remote) {
    if (!remote || !remote.players) return;
    state = remote;
    E.bindState(state);
    pending = null;
    selected = null;
    attackerUid = null;
    hideCardPop();
    fxLogIndex = state.log.length;   // 远端状态整份覆盖，不重播历史动画
    fxHistory = [];
    lastTurnKey = '';
    bannerCooldown = 0;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    render();
    checkResult();
  }

  function enterPvp(room) {
    pvpMode = true;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    setSeat(room.seat);
    setRoomBadge(room.code);
    $('startOverlay').classList.add('hidden');
    $('resultOverlay').classList.add('hidden');
    openLobby(room);
    pvpStatus('房间 ' + room.code + ' · 等待对手加入…');

    window.PvP.installHooks(function (s) {
      window.PvP.pushState(s).catch(function (e) {
        toast('状态同步失败：' + (e.message || e));
      });
    });

    window.PvP.watch(room.code, {
      onStatus: function (r) {
        refreshLobby(r);
        if (r.status === 'waiting') pvpStatus('房间 ' + room.code + ' · 等待朋友加入');
        else if (r.status === 'ready') pvpStatus('房间 ' + room.code + ' · 双方准备后可开始');
        else if (r.status === 'starting') pvpStatus('房间 ' + room.code + ' · 双方已加入，正在开局…');
        else if (r.status === 'playing') pvpStatus('房间 ' + room.code + ' · 联机对战中');
      },
      onState: function (remote) {
        closeLobby();
        applyRemoteState(remote);
        pvpStatus('房间 ' + room.code + ' · 联机对战中');
      },
      onError: function (msg) { toast('联机同步：' + msg); }
    });
  }

  async function startPvpCreate() {
    if (!window.PvP || !window.PvP.ready) { toast('云服务未就绪'); return; }
    const setup = pvpSetup();
    const check = E.validateDeck(setup.deck, setup.faction);
    if (!check.ok) { toast(check.problems[0] || '牌组不合法'); return; }
    try {
      const room = await window.PvP.createRoom(setup);
      enterPvp(room);
      tryLockLandscape();
    } catch (e) { toast((e && e.message) || '创建房间失败'); }
  }

  async function startPvpJoin() {
    if (!window.PvP || !window.PvP.ready) { toast('云服务未就绪'); return; }
    const code = window.PvP.normalizeCode($('pvpCodeInput').value);
    if (code.length !== 6) { toast('请输入 6 位房间号'); return; }
    const setup = pvpSetup();
    const check = E.validateDeck(setup.deck, setup.faction);
    if (!check.ok) { toast(check.problems[0] || '牌组不合法'); return; }
    try {
      const room = await window.PvP.joinRoom(code, setup);
      enterPvp(room);
      tryLockLandscape();
    } catch (e) { toast((e && e.message) || '加入房间失败'); }
  }

  // ---------------------------------------------------------------------------
  // 绑定
  // ---------------------------------------------------------------------------
  function bind() {
    // 点「开始对战」= 用户手势，借这个时机在手机上申请全屏 + 锁横屏（失败也不影响开局）
    $('startBtn').onclick = function () {
      if (window.PvP && window.PvP.active()) window.PvP.stop();
      setSeat(0);
      tryLockLandscape();
      startGame();
    };
    if ($('pvpCreateBtn')) $('pvpCreateBtn').onclick = function (e) {
      e.stopPropagation();
      startPvpCreate();
    };
    if ($('pvpJoinBtn')) $('pvpJoinBtn').onclick = function (e) {
      e.stopPropagation();
      startPvpJoin();
    };
    if ($('lobbyReadyBtn')) $('lobbyReadyBtn').onclick = function (e) {
      e.stopPropagation(); lobbyToggleReady();
    };
    if ($('lobbyStartBtn')) $('lobbyStartBtn').onclick = function (e) {
      e.stopPropagation(); lobbyStart();
    };
    if ($('lobbyCopyBtn')) $('lobbyCopyBtn').onclick = function (e) {
      e.stopPropagation(); copyRoomCode();
    };
    if ($('lobbyFaction')) $('lobbyFaction').addEventListener('change', lobbyChangeFaction);
    if ($('lobbyPreset')) $('lobbyPreset').addEventListener('change', lobbyChangePreset);
    if ($('lobbyEditDeck')) $('lobbyEditDeck').onclick = function (e) {
      e.stopPropagation(); openDeckEditor();
    };
    if ($('lobbyLeaveBtn')) $('lobbyLeaveBtn').onclick = function (e) {
      e.stopPropagation();
      if (window.PvP) window.PvP.stop();
      pvpMode = false;
      closeLobby();
      setRoomBadge('');
      $('startOverlay').classList.remove('hidden');
      pvpStatus('联机对战：使用当前我方阵营与牌组');
    };
    if ($('playerNameInput')) {
      $('playerNameInput').value = myPlayerName();
      $('playerNameInput').addEventListener('change', function () {
        setMyPlayerName($('playerNameInput').value);
      });
    }
    updatePlayerIdBadge();
    // 竖屏挡板：横过来就自动消失，也允许玩家坚持竖屏（记在本次会话里）
    if ($('rotateSkip')) {
      $('rotateSkip').onclick = function (e) {
        e.stopPropagation();
        rotateSkipped = true;
        updateRotateGate();
      };
    }
    if (window.addEventListener) {
      window.addEventListener('resize', updateRotateGate);
      window.addEventListener('orientationchange', function () {
        setTimeout(updateRotateGate, 120);   // 部分浏览器要等一拍才拿到新尺寸
      });
    }
    if ($('mulliganDoneBtn')) $('mulliganDoneBtn').onclick = finishMulligan;
    if ($('presetBtn')) $('presetBtn').onclick = function (e) {
      e.stopPropagation();
      openPresets();
    };
    if ($('presetCloseBtn')) $('presetCloseBtn').onclick = function (e) {
      e.stopPropagation();
      closePresets();
    };
    if ($('presetSaveBtn')) $('presetSaveBtn').onclick = function (e) {
      e.stopPropagation();
      const res = savePreset($('presetNameInput').value);
      if (!res.ok) { toast('牌组不合法，无法存为预设'); return; }
      $('presetNameInput').value = '';
      renderPresetList();
      toast(res.stored ? '已存为预设：' + res.name : '已存为预设（仅限本次会话）：' + res.name);
    };
    if ($('deckSavePreset')) $('deckSavePreset').onclick = function (e) {
      e.stopPropagation();
      if (!deckEdit) return;
      const res = savePreset('');
      if (!res.ok) { deckError('牌组不合法，无法存为预设'); return; }
      toast('已存为预设：' + res.name);
    };
    $('editDeckBtn').onclick = function (e) {
      e.stopPropagation();
      openDeckEditor();
    };
    $('shuffleBtn').onclick = function (e) {
      e.stopPropagation();
      shuffleMyDeck();
    };
    $('deckDone').onclick = function (e) {
      e.stopPropagation();
      closeDeckEditor(true);
      if (lobbyOpen) refreshLobby();
    };
    $('deckReset').onclick = function (e) {
      e.stopPropagation();
      if (!deckEdit) return;
      deckEdit.ids = defaultDeckOf(deckEdit.faction);
      renderDeckEditor();
      toast('已恢复默认牌组');
    };
    $('deckClear').onclick = function (e) {
      e.stopPropagation();
      if (!deckEdit) return;
      deckEdit.ids = [];
      renderDeckEditor();
    };
    $('pickA').addEventListener('change', function () {
      myDeckShuffled = null;
      updateDeckSummary();
      renderFactionInfo();
    });
    $('pickB').addEventListener('change', function () {
      renderFactionInfo();
    });

    // 术语 / 规则：首页目录
    $('rulesBtn').onclick = function (e) { e.stopPropagation(); openRules(); };
    $('rulesClose').onclick = function (e) { e.stopPropagation(); closeRules(); };
    $('rulesOverlay').addEventListener('click', function (e) {
      if (e.target === $('rulesOverlay')) closeRules();
    });
    // 阵营能力：开局界面看全部，战斗中点双方标签也能看
    $('abilityBtn').onclick = function (e) { e.stopPropagation(); openAbility(); };
    $('abilityClose').onclick = function (e) { e.stopPropagation(); closeAbility(); };
    $('abilityOverlay').addEventListener('click', function (e) {
      if (e.target === $('abilityOverlay')) closeAbility();
    });
    $('allyFacChip').onclick = function (e) { e.stopPropagation(); openAbility(); };
    $('enemyFacChip').onclick = function (e) { e.stopPropagation(); openAbility(); };
    $('restartBtn').onclick = function () {
      pvpMode = false;
      setRoomBadge('');
      if (window.PvP) window.PvP.stop();
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      setSeat(0);
      $('resultOverlay').classList.add('hidden');
      $('startOverlay').classList.remove('hidden');
    };
    $('againBtn').onclick = function () {
      pvpMode = false;
      setRoomBadge('');
      if (window.PvP) window.PvP.stop();
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      setSeat(0);
      $('resultOverlay').classList.add('hidden');
      $('startOverlay').classList.remove('hidden');
    };
    if ($('roomBadge')) $('roomBadge').onclick = function (e) { e.stopPropagation(); copyRoomCode(); };
    $('endTurnBtn').onclick = function (e) { e.stopPropagation(); endTurn(); };
    $('logClear').onclick = function (e) {
      e.stopPropagation();
      logClearedAt = state ? state.log.length : 0;
      renderLog();
    };
    initLogCollapse();

    // 阵营条里的资源区不是「点牌手」按钮，避免误触
    ['enemyMeter', 'allyMeter'].forEach(function (id) {
      const el = $(id);
      if (el) el.addEventListener('click', function (e) { e.stopPropagation(); });
    });

    // 拖拽出牌：按下在卡上（renderHand 里绑），移动/松手在 document 上
    document.addEventListener('pointermove', onDragMove);
    document.addEventListener('pointerup', onDragEnd);
    document.addEventListener('pointercancel', cancelDrag);

    document.querySelector('.bar.enemy').addEventListener('click', function (e) {
      e.stopPropagation();
      onEnemyLeaderClick();
    });

    document.addEventListener('keydown', function (e) {
      if (e.code === 'Space') {
        e.preventDefault();
        if (isMyTurn() && !attackerUid && !selected && !pending) endTurn();
      }
      if (e.key === 'Escape') {
        // Esc 逐层退出：先关弹窗，再退选择流程，最后退选中/攻击状态
        if (playRevealCb) { closePlayReveal(); return; }
        if (presetOpen) { closePresets(); return; }
        if (rulesOpen) { closeRules(); return; }
        if (abilityOpen) { closeAbility(); return; }
        if (cardPopOpen()) { hideCardPop(); return; }
        if (infoCard) { closeCardInfo(); return; }
        if (pending) { clearPending(); }
        selected = null;
        attackerUid = null;
        if (state) render();
      }
      // 选项快捷数字键 1-4
      if (pending && pending.spec.kind === 'option' && /^[1-4]$/.test(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        if (idx < pending.spec.options.length) { e.preventDefault(); toggleOption(idx); }
      }
    });

    // 效果文本里的衍生牌链接：捕获阶段处理，抢在弹窗的冒泡关闭之前
    document.addEventListener('click', function (ev) {
      let el = ev && ev.target;
      while (el && el !== document) {
        if (el.classList && el.classList.contains && el.classList.contains('tok-link')) {
          if (ev.stopPropagation) ev.stopPropagation();
          const id = el.getAttribute ? el.getAttribute('data-def') : null;
          if (id) openDefInfo(id);
          return;
        }
        el = el.parentNode;
      }
    }, true);

    bindPlayReveal();
    $('cardPop').addEventListener('click', function (e) { e.stopPropagation(); });
    $('cardPopClose').addEventListener('click', function (e) { e.stopPropagation(); hideCardPop(); });
    $('infoOverlay').addEventListener('click', function (e) {
      if (e.target === $('infoOverlay')) closeCardInfo();
    });
    if ($('presetOverlay')) $('presetOverlay').addEventListener('click', function (e) {
      if (e.target === $('presetOverlay')) closePresets();
    });
    // 弹窗内部的点击不要冒泡出去，否则会被全局「点空白取消选中」的逻辑吃掉
    $('infoDialog').addEventListener('click', function (e) { e.stopPropagation(); });

    document.addEventListener('click', function () {
      if (Date.now() < suppressClickUntil) return;   // 拖拽结束的那次 click 不算点空白
      // 选择流程中点击空白处不取消，避免误触丢失选择
      if (cardPopOpen()) hideCardPop();
      if (state && isMyTurn() && !pending && (selected || attackerUid)) {
        selected = null;
        attackerUid = null;
        render();
      }
    });

    ['allyLane', 'enemyLane', 'hand', 'hintBar', 'choiceBar', 'logBody', 'endTurnBtn']
      .forEach(function (id) {
        $(id).addEventListener('click', function (e) { e.stopPropagation(); });
      });

    window.addEventListener('resize', function () {
      if (state) renderHand();
    });
  }

  fillPickers();
  bind();
  updateDeckSummary();
  updateRotateGate();

  // 调试入口（仅 URL 参数触发，正常游玩不受影响）：
  //   ?auto=1            直接开局
  //   ?demo=choice       开局并进入「双轨难题」的选项选择
  //   ?demo=target       开局并进入「零分！」的选目标
  //   ?demo=multi        开局并进入「开拓同行·裁决」的双选目标
  //   ?demo=rush         开局并打出一个突袭角色（验证「本回合不能打牌手」）
  //   ?demo=deck         直接打开牌组编辑器
  //   ?demo=decksave     自动组满 40 张 → 点「完成」→ 校验保存结果（&&mode=asis|swap|clear、&fac=<阵营>）
  //   ?demo=reveal       星核猎手内战，翻开两张（验证翻开选择弹窗 + 预见区）
  //   ?demo=pick         打出神启石镜，进入三选一
  //   ?demo=handchoice   康士坦丝式「选择手牌进入预见区」弹窗
  //   ?demo=advance      卡芙卡进阶，进入选目标
  //   ?demo=fx           循环播放攻击 / 受击 / 进阶特效，便于截图验证
  //   ?demo=pilefx       循环播放抽牌 / 弃牌 / 破坏 / 消失 / 洗切特效
  try {
    if (typeof location !== 'undefined') {
      const q = location.search || '';
      // 注意替代顺序：decksave 必须排在 deck 前面，否则会被 deck 抢先匹配
      const dm = /[?&]demo=(deckpick|decksave|cardpop|playreveal|aesthetics|rules|foresight|measure|deck|choice|target|multi|rush|info|drag|evolve|ability|reveal|pick|handchoice|advance|fx|pilefx|mulligan|spellchoice|countdown|token|memory)/.exec(q);
      // ?demo=decksave：自动组满 40 张 → 点「完成」→ 重开编辑器，把结果写进 document.title。
      // 用于在真实浏览器里验证牌组保存链路（UI 层唯一会写 localStorage 的地方）。
      if (dm && dm[1] === 'decksave') {
        const rep = [];
        try {
          const qf = (/[?&]fac=(\w+)/.exec(q) || [])[1];
          if (qf && $('pickA')) { $('pickA').value = qf; updateDeckSummary(); renderFactionInfo(); }
          openDeckEditor();
          const fac = factionByKey($('pickA').value);
          // &mode=clear 清空后重编；&mode=swap 删一张再加一张；默认原样保存
          const mode = (/[?&]mode=(\w+)/.exec(q) || [])[1] || 'asis';
          if (mode === 'clear') $('deckClear').click();
          if (mode === 'swap') {
            const minus = $('poolGrid').querySelectorAll('.pbtn.minus');
            for (let i = 0; i < minus.length; i++) {
              if (!minus[i].disabled) { minus[i].click(); break; }
            }
          }
          let guard = 0;
          while (deckEdit && deckEdit.ids.length < DECK_SIZE && guard++ < 800) {
            const btns = $('poolGrid').querySelectorAll('.pbtn.plus');
            let hit = false;
            for (let i = 0; i < btns.length; i++) {
              if (!btns[i].disabled) { btns[i].click(); hit = true; break; }
            }
            if (!hit) break;
          }
          rep.push('模式=' + mode + ' 张数=' + (deckEdit ? deckEdit.ids.length : 'null'));
          // mode=short：填满后再撤一张，点「完成」时必须就地报错（截图用）
          if (mode === 'short') {
            const mi = $('poolGrid').querySelectorAll('.pbtn.minus');
            for (let i = 0; i < mi.length; i++) {
              if (!mi[i].disabled) { mi[i].click(); break; }
            }
            rep.push('撤一张后=' + deckEdit.ids.length);
          }
          const v = E.validateDeck(deckEdit ? deckEdit.ids : [],
            deckEdit ? deckEdit.faction.faction : (typeof fac !== 'undefined' && fac ? fac.faction : undefined));
          if (!v.ok) rep.push('校验失败=' + v.problems.join('；'));
          const expected = deckEdit ? deckEdit.ids.slice().sort().join(',') : '';
          $('deckDone').click();
          rep.push('弹窗已关闭=' + $('deckOverlay').classList.contains('hidden'));
          rep.push('就地提示=' + ($('deckErr') ? $('deckErr').textContent : '(无节点)'));
          let raw = null;
          try { raw = window.localStorage.getItem(DECK_LS_PREFIX + fac.key); } catch (err) { rep.push('读取异常=' + err.name); }
          rep.push('写入长度=' + (raw ? raw.length : 0));
          let same = false;
          try { same = !!raw && JSON.parse(raw).slice().sort().join(',') === expected; } catch (err) { same = false; }
          rep.push('内容一致=' + same);
        } catch (e) {
          rep.push('EXC ' + e.name + ': ' + e.message);
        }
        if (typeof document !== 'undefined') document.title = 'DECKSave| ' + rep.join(' | ');
        return;
      }
      if (dm && dm[1] === 'deck') {
        openDeckEditor();
        // 调试：?demo=deck&preview=<卡id> 直接预览指定卡面
        const mp = /[?&]preview=([\w]+)/.exec(q);
        if (mp && E.CARD_DEFS[mp[1]]) showDeckPreview(mp[1]);
        // ?demo=deck&preview=truth_doctor&token=1：验证衍生牌详情盖在编辑器之上
        if (/[?&]token=1/.test(q)) {
          const link = $('deckPreview').querySelector('.tok-link');
          if (link) link.click();
        }
        return;
      }
      // ?demo=ability：直接打开阵营能力弹窗（可配合 ?auto=1 看双方标注）
      if (dm && dm[1] === 'ability') {
        if (/[?&]auto=1/.test(q)) startGame();
        openAbility();
        return;
      }
      // 这几个 demo 必须是猎手内战才看得到预见区
      if (dm && /^(reveal|pick|advance)$/.test(dm[1])) {
        if ($('pickA')) $('pickA').value = 'starhunter';
        if ($('pickB')) $('pickB').value = 'starhunter';
        renderFactionInfo();
      }
      if (/[?&]auto=1/.test(q) || dm) startGame();
      if (dm) {
        const kind = dm[1];
        // ?demo=mulligan：保留调度弹窗，专门截图用
        if (kind === 'mulligan') return;
        // 其余演示固定玩家先手并跳过调度，否则弹窗会盖住整个画面
        $('mulliganOverlay').classList.add('hidden');
        state.active = PLAYER;
        state.firstPlayer = PLAYER;
        E.mulligan(state, PLAYER, []);
        E.mulligan(state, ENEMY, []);
        E.endMulligan(state);
        // ?demo=deckpick：直接弹出「从牌组里挑一张」（门径之三叉那种，可选 30+ 张时的排版）
        if (kind === 'deckpick') {
          state.players[PLAYER].interactive = true;
          try {
            E.requestDeckChoice(state, PLAYER, {
              prompt: '门径之三叉：从牌组中选择一张卡加入手牌',
              onResolve: function () {}
            });
          } catch (e) { /* 演示用 */ }
          render();
          // 顺带把实际布局尺寸写进标题，方便用 --dump-dom 量弹窗有没有溢出
          try {
            const rb = $('decisionBody').getBoundingClientRect();
            const gd = document.querySelector('.dcrow.deckpick');
            const rg = gd ? gd.getBoundingClientRect() : null;
            document.title = 'PICK| vw=' + window.innerWidth +
              ' dialog=' + Math.round(rb.width) + ' [' + Math.round(rb.left) + '→' + Math.round(rb.right) + ']' +
              ' grid=' + (rg ? Math.round(rg.width) : 0) +
              ' scrollW=' + ($('decisionBody').scrollWidth || 0);
          } catch (e) { /* 布局测量仅调试用 */ }
          return;
        }
        // ?demo=fx：循环触发进阶 + 攻击，让冲撞 / 受击 / 飘字持续出现，方便截图
        if (kind === 'fx') {
          const a = E.makeCard('char_004_mirror');
          a.attack = 4;
          const b = E.makeCard('neutral_scout');
          b.health = 30; b.maxHealth = 30; b.attack = 1;
          state.players[PLAYER].field.push(a);
          state.players[ENEMY].field.push(b);
          state.active = PLAYER;
          state.players[PLAYER].evolveEnabled = true;
          state.players[PLAYER].evolveLeft = 3;
          render();
          let tick = 0;
          const fire = function () {
            if (!state || state.phase === 'over') return;
            tick++;
            if (tick === 1) {
              try { E.FX.autoEvolve(state, PLAYER, a); } catch (e) { /* 演示用 */ }
            }
            b.health = 30;
            a.canAttack = true;
            try { E.attack(state, PLAYER, a.uid, b.uid, { viaEffect: true }); } catch (e) { /* 演示用 */ }
            render();
          };
          fire();
          setInterval(fire, 950);
          return;
        }
        // ?demo=pilefx：轮播牌组区相关的五类动画，方便截图验证
        // ?demo=measure：把各区块实际高度写进 title，用于排查小屏挤压（不改变画面）
        // ?demo=cardpop：把一个能进阶的角色放上场并弹出浮窗（验证效果文本 + 进阶键）
        if (kind === 'cardpop') {
          try {
            const me = state.players[PLAYER];
            me.field.length = 0;
            me.turn = 9;
            state.turn = 9;
            me.turnsTaken = 5;
            me.evolveEnabled = true;
            me.evolveLeft = 2;
            me.evolvedThisTurn = false;
            const where = /[?&]where=hand/.test(q) ? 'hand' : 'lane';
            const c = E.makeCard((/[?&]card=([\w]+)/.exec(q) || [])[1] || 'char_004_mirror');
            if (where === 'lane') me.field.push(c); else me.hand.push(c);
            render();
            const el = document.querySelector(where === 'lane' ? '#allyLane .card' : '#hand .card');
            showCardPop(c, el);
          } catch (e) { /* 演示用 */ }
          return;
        }
        // ?demo=playreveal：让对手亮一张牌（?hold=1 时不自动继续，方便截图）
        if (kind === 'playreveal') {
          try {
            const foe = state.players[ENEMY];
            const c = E.makeCard((/[?&]card=([\w]+)/.exec(q) || [])[1] || 'dual_track_problem');
            foe.hand.push(c);
            render();
            revealEnemyPlay(c, function () {}, /[?&]hold=1/.test(q));
          } catch (e) { /* 演示用 */ }
          return;
        }
        // ?demo=foresight：弹出预见区选择（终末的拨动 / 终末时刻）
        if (kind === 'foresight') {
          try {
            const me = state.players[PLAYER];
            me.foresight.length = 0;
            for (let i = 0; i < 4; i++) me.foresight.push(E.makeCard('curio_owl'));
            me.interactive = true;
            render();
            E.requestForesightChoice(state, PLAYER, {
              count: 2, min: 1,
              prompt: '终末的拨动：选择预见区中最多 2 张卡与手牌交换',
              onResolve: function () {}
            });
            render();
          } catch (e) { /* 演示用 */ }
          return;
        }
        // ?demo=rules：直接打开首页术语 / 规则目录（便于截图与排版检查）
        if (kind === 'rules') {
          openRules();
          return;
        }
        // ?demo=aesthetics：账账挂上「美学底本」并弹出浮窗（验证徽标 / 说明文案）
        //   &attack=1 直接让账账打一次牌手，顺带看飘字与战斗日志
        if (kind === 'aesthetics') {
          try {
            const me = state.players[PLAYER];
            const foe = state.players[ENEMY];
            me.field.length = 0;
            foe.field.length = 0;
            me.energy = 10;
            me.maxEnergy = 10;
            me.capital = 5;
            state.active = PLAYER;
            E.FX.summon(state, PLAYER, 'numby', 1);
            E.FX.summon(state, PLAYER, 'pearl', 1);
            const numby = me.field.filter(function (c) { return c.defId === 'numby'; })[0];
            const ins = E.makeCard('insight');
            me.hand.push(ins);
            E.playCard(state, PLAYER, ins.uid, undefined, { targets: [numby.uid] });
            if (/[?&]attack=1/.test(q)) {
              numby.canAttack = true;
              numby.enteredTurn = -99;
              E.attack(state, PLAYER, numby.uid, null);
            }
            render();
            showCardPop(numby, document.querySelector('#allyLane .card'));
          } catch (e) { /* 演示用 */ }
          return;
        }
        if (kind === 'measure') {
          // &cap=N：模拟「费用上限被卡牌抬高」，检查多出来的能量格
          const capN = (/[?&]cap=(\d+)/.exec(q) || [])[1];
          if (capN) {
            const me0 = state.players[PLAYER];
            me0.maxEnergyBonus = Math.max(0, parseInt(capN, 10) - 10);
            me0.maxEnergy = parseInt(capN, 10);
            me0.energy = parseInt(capN, 10);
          }
          // 先铺一点战场内容，量出来的才是「有牌时」的真实占位
          try {
            const me = state.players[PLAYER];
            const foe = state.players[ENEMY];
            me.field.length = 0;
            foe.field.length = 0;
            for (let i = 0; i < 5; i++) {
              me.field.push(E.makeCard('neutral_scout'));
              if (i < 3) foe.field.push(E.makeCard('neutral_scout'));
            }
          } catch (e) { /* 仅调试 */ }
          window.__handDbg = function (v) { window.__handInfo = v; };
          render();
          try {
            const box = function (sel) {
              const el = document.querySelector(sel);
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return { h: Math.round(r.height), w: Math.round(r.width) };
            };
            const pick = function (sel) {
              const b = box(sel);
              return b ? b.h : -1;
            };
            const lane = box('#allyLane');
            const slot = box('#allyLane .slot');
            const fieldCard = box('#allyLane .card');
            // 手牌是否互相压住：取相邻两张的横向间距
            const hc = document.querySelectorAll('#hand .card');
            let gaps = [];
            for (let i = 1; i < hc.length; i++) {
              const a = hc[i - 1].getBoundingClientRect();
              const b = hc[i].getBoundingClientRect();
              gaps.push(Math.round(b.left - a.left));
            }
            const top = function (sel) {
              const el = document.querySelector(sel);
              if (!el) return '-';
              const r = el.getBoundingClientRect();
              return Math.round(r.top) + '..' + Math.round(r.bottom);
            };
            // 阵营栏子项是否互相压住：按 left 排序后逐对比较
            let barRep = [];
            try {
              const kids = document.querySelectorAll('#enemyBar > *');
              const list = [];
              for (let i = 0; i < kids.length; i++) {
                const r = kids[i].getBoundingClientRect();
                if (r.width > 0) list.push({ n: kids[i].className || kids[i].id, l: r.left, r: r.right });
              }
              list.sort(function (a, b) { return a.l - b.l; });
              for (let i = 1; i < list.length; i++) {
                const ov = Math.round(list[i - 1].r - list[i].l);
                if (ov > 1) barRep.push(list[i - 1].n + '×' + list[i].n + '=' + ov);
              }
            } catch (e) { /* 仅调试 */ }
            document.title = 'MEASURE| vw=' + window.innerWidth + ' vh=' + window.innerHeight +
              ' top=' + pick('.topline') +
              ' bars=' + pick('.bar.ally') + '/' + pick('.bar.enemy') +
              ' lane=' + (lane ? lane.w + 'x' + lane.h : '-') +
              ' slot=' + (slot ? slot.w + 'x' + slot.h : '-') +
              ' fcard=' + (fieldCard ? fieldCard.w + 'x' + fieldCard.h : '-') +
              ' hint=' + pick('.hintbar') +
              ' hand=' + pick('.handzone') +
              ' handCard=' + (hc[0] ? Math.round(hc[0].getBoundingClientRect().width) : 0) +
              ' handGap=' + (gaps.length ? gaps.join(',') : '0') +
              ' stage=' + pick('.stage') +
              ' Y[top=' + top('.topline') + ' eBar=' + top('.bar.enemy') + ' eLane=' + top('#enemyLane') +
              ' hint=' + top('.hintbar') + ' aLane=' + top('#allyLane') + ' aBar=' + top('.bar.ally') +
              ' hand=' + top('.handzone') + ' hcard=' + top('#hand .card') + ']' +
              ' barOverlap=' + (barRep.length ? barRep.join(' ; ') : 'none') +
              ' handDbg=' + JSON.stringify(window.__handInfo || {}) +
              ' wrapScroll=' + (document.querySelector('.wrap') ? document.querySelector('.wrap').scrollHeight : -1) +
              ' bodyScroll=' + document.body.scrollHeight;
          } catch (e) { /* 仅调试 */ }
          return;
        }
        if (kind === 'pilefx') {
          const side = state.players[PLAYER];
          side.field.length = 0;
          side.hand.length = 0;
          side.deck.length = 0;
          side.graveyard.length = 0;
          state.players[ENEMY].field.length = 0;
          for (let i = 0; i < 4; i++) side.deck.push(E.makeCard('neutral_scout'));
          render();
          let step = 0;
          const pileFire = function () {
            if (!state || state.phase === 'over') return;
            step++;
            side.energy = 10;
            state.active = PLAYER;
            if (side.deck.length < 2) side.deck.push(E.makeCard('neutral_scout'));
            if (step % 5 === 1) {
              E.FX.draw(state, PLAYER, 1);
            } else if (step % 5 === 2) {
              const spell = E.makeCard('little_wisdom');
              side.hand.push(spell);
              render();
              E.playCard(state, PLAYER, spell.uid);
            } else if (step % 5 === 3) {
              const victim = E.makeCard('neutral_scout');
              side.field.push(victim);
              render();
              E.FX.destroy(state, PLAYER, victim.uid);
            } else if (step % 5 === 4) {
              const gone = E.makeCard('neutral_scout');
              side.hand.push(gone);
              render();
              E.FX.vanishHandByUid(state, PLAYER, gone.uid);
            } else {
              E.shuffleDeck(state, PLAYER, 'pilefx');
            }
            render();
          };
          pileFire();
          setInterval(pileFire, 1150);
          return;
        }
        // ?demo=info&card=<卡id>：摆一张卡并打开卡牌信息画面
        if (kind === 'info') {
          const cid = (/[?&]card=([\w]+)/.exec(q) || [])[1] || 'char_004_mirror';
          const c = E.makeCard(cid);
          state.players[PLAYER].field.push(c);
          c.canAttack = true;
          render();
          openCardInfo(c);
          return;
        }
        if (kind === 'rush') {
          state.players[PLAYER].energy = 10;
          const cake = E.makeCard('cat_cake');
          state.players[PLAYER].hand.push(cake);
          const fodder = E.makeCard('neutral_scout');
          fodder.health = 8; fodder.maxHealth = 8; fodder.attack = 0;
          state.players[ENEMY].field.push(fodder);
          render();
          E.playCard(state, PLAYER, cake.uid);
          render();
          // 直接进入攻击模式，看提示与打脸是否被禁
          attackerUid = cake.uid;
          render();
          return;
        }
        // ?demo=drag：把放牌区亮起来，方便看拖拽时的视觉
        if (kind === 'drag') {
          render();
          const dz = $('dropZone');
          dz.classList.add('active', 'ready');
          $('dropZoneTitle').textContent = '松手打出';
          $('dropZoneSub').textContent = state.players[PLAYER].hand.length
            ? defOf(state.players[PLAYER].hand[0]).name : '';
          return;
        }
        // ?demo=evolve：摆一个我方角色并选中它，看右侧详情面板的进阶键
        if (kind === 'evolve') {
          state.players[PLAYER].turnsTaken = 3;
          state.players[PLAYER].evolveEnabled = true;
          state.players[PLAYER].evolveLeft = 2;
          const c = E.makeCard('char_004_mirror');
          state.players[PLAYER].field.push(c);
          c.canAttack = true;
          selected = { zone: 'field', uid: c.uid };
          render();
          return;
        }
        // ?demo=reveal：翻开两张，看「结算 / 盖回」弹窗与预见区的牌
        if (kind === 'reveal') {
          const side = state.players[PLAYER];
          side.deck.unshift(E.makeCard('script_page'));
          side.deck.unshift(E.makeCard('kafka'));
          // 先垫两张预见区，视觉上不至于空荡荡
          const pre = E.makeCard('firefly');
          side.foresight.push(pre);
          render();
          E.revealTop(state, PLAYER, 2);
          render();
          // ?demo=reveal&resolved=1：直接把这一串翻开都结算掉，只看预见区的样子
          if (/[?&]resolved=1/.test(q)) {
            for (let i = 0; i < 8 && state.pendingReveal; i++) E.resolvePendingReveal(state, true);
            render();
          }
          return;
        }
        // ?demo=handchoice：康士坦丝那种「选择手牌进预见区」弹窗
        if (kind === 'handchoice') {
          const side = state.players[PLAYER];
          // &n=9 用来验证手牌很多时的排版
          const many = parseInt((/[?&]n=(\d+)/.exec(q) || [])[1] || '0', 10);
          side.hand.length = 0;
          side.hand.push(E.makeCard('neutral_scout'), E.makeCard('curio_good_cookie'), E.makeCard('script_page'));
          for (let i = 0; i < many; i++) side.hand.push(E.makeCard(i % 2 ? 'little_wisdom' : 'neutral_bullet'));
          E.FX.requestHandChoice(state, PLAYER, {
            count: 2, prompt: '康士坦丝：选择 2 张手牌进入预见区',
            onResolve: function () {}
          });
          render();
          return;
        }
        // ?demo=pick：神启石镜三选一
        if (kind === 'pick') {
          const side = state.players[PLAYER];
          const m = E.makeCard('curio_reveal_mirror');
          side.hand.push(m);
          side.energy = 10;
          side.deck.unshift(E.makeCard('trailblazer'));
          side.deck.unshift(E.makeCard('misha'));
          side.deck.unshift(E.makeCard('himeko'));
          render();
          E.playCard(state, PLAYER, m.uid);
          render();
          return;
        }
        // ?demo=memory：手牌里放一张忆质费用牌，看蓝粉渐变角标
        if (kind === 'memory') {
          state.players[PLAYER].hand.push(E.makeCard('dream_interweave'));
          render();
          return;
        }
        // ?demo=token：真理医生效果文本里的衍生牌标黄，点击查看衍生牌详情
        if (kind === 'token') {
          const d = E.makeCard('truth_doctor');
          state.players[PLAYER].hand.push(d);
          render();
          openCardInfo(d);
          return;
        }
        // ?demo=spellchoice：开拓者进阶选法术（option 型选择弹窗）
        if (kind === 'spellchoice') {
          const side = state.players[PLAYER];
          side.turnsTaken = 3;
          side.evolveEnabled = true;
          side.evolveLeft = 2;
          side.fuel = 10;
          const t = E.makeCard('trailblazer');
          side.field.push(t);
          render();
          doEvolve(t.uid);
          return;
        }
        // ?demo=countdown：摆两张不同剩余回合的道具，看倒计时角标
        if (kind === 'countdown') {
          const side = state.players[PLAYER];
          const prism = E.makeCard('curio_prism');
          prism.duration = 1;
          side.field.push(prism);
          const robe = E.makeCard('curio_doctor_robe');
          robe.duration = 5;
          side.field.push(robe);
          render();
          return;
        }
        // ?demo=advance：卡芙卡进阶选目标
        if (kind === 'advance') {
          const side = state.players[PLAYER];
          side.turnsTaken = 3;
          side.evolveEnabled = true;
          side.evolveLeft = 2;
          const k = E.makeCard('kafka');
          side.field.push(k);
          const f = E.makeCard('neutral_scout');
          f.health = 6; f.maxHealth = 6;
          state.players[ENEMY].field.push(f);
          render();
          doEvolve(k.uid);
          return;
        }
        const ids = { choice: 'dual_track_problem', target: 'zero_score', multi: 'joint_verdict' };
        const card = E.makeCard(ids[kind]);
        state.players[PLAYER].hand.push(card);
        state.players[PLAYER].energy = 10;
        if (kind !== 'choice') {
          const a = E.makeCard('neutral_scout');
          a.health = 9; a.maxHealth = 9;
          const b = E.makeCard('neutral_scout');
          b.health = 7; b.maxHealth = 7;
          state.players[ENEMY].field.push(a, b);
        }
        render();
        tryPlayCard(card);
      }
    }
  } catch (e) { /* 忽略 */ }

  // 调试／自动化测试钩子：暴露内部状态与选择流程入口
  window.__gameUI = {
    setSeat: setSeat,
    render: render,
    state: function () { return state; },
    pending: function () { return pending; },
    selectedCard: function () { return selected; },
    attacker: function () { return attackerUid; },
    cardPopUid: function () { return popUid; },
    hideCardPop: hideCardPop,
    aiStep: aiStep,
    revealOpen: function () { return !!playRevealCb; },
    tryPlayCard: tryPlayCard,
    togglePick: togglePick,
    toggleOption: toggleOption,
    confirmPending: confirmPending,
    answerHandChoice: answerHandChoice,
    answerForesightChoice: answerForesightChoice,
    openDefInfo: openDefInfo,
    deckShuffled: function () { return myDeckShuffled; },
    deckPreview: function () { return deckPreviewId; },
    presets: function () { return readPresets().slice(); },
    savePreset: savePreset,
    loadPreset: loadPreset,
    deletePreset: deletePreset,
    openPresets: openPresets,
    myPlayerId: myPlayerId,
    myPlayerName: myPlayerName,
    setMyPlayerName: setMyPlayerName,
    openLobby: openLobby,
    refreshLobby: refreshLobby,
    updateRotateGate: updateRotateGate,
    fxHistory: function () { return fxHistory.slice(); },
    clearFx: function () { fxHistory = []; }
  };
})();
