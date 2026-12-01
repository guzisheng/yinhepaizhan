/**
 * 银河学者职业卡表 + 演示卡组
 *
 * 依赖 engine.js。浏览器按 <script src="engine.js"></script><script src="cards.js"></script> 加载。
 * Node 端：require('./engine.js'); require('./cards.js');
 *
 * 标签（traits）约定（总表见 engine.js 头部）：
 * - 天才：功能标签，大黑塔回合末按此从牌组检索。
 * - 泰坦：风味标签（那刻夏 / 长夜月 / 昔涟），当前无任何规则效果，纯设定与后续扩展预留。
 */

(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;
  const R = E.RESEARCH_THRESHOLD;

  function hasEnoughResearch(card) { return card.research >= R; }

  // 那刻夏入场 / 进阶重触发共用的打出效果
  function mirrorEntrance(s, p) {
    FX.researchHand(s, p, 1);
    FX.draw(s, p, 1);
  }

  function anaxaEntrance(s, p, card) {
    FX.researchHand(s, p, 1);
    const times = card.research || 0;
    for (let i = 0; i < times; i++) FX.damageRandomFollower(s, p, 1);
  }

  E.registerCards([
    // -------------------------------------------------------------------------
    // 1. 天才的分身·黑塔
    // -------------------------------------------------------------------------
    {
      id: 'char_004_mirror',
      name: '天才的分身·黑塔',
      type: 'follower',
      cost: 2,
      attack: 1,
      health: 1,
      traits: ['天才'],
      keywords: ['research'],
      text: '打出效果：使所有手牌的研究进度+1，抽取一张卡牌。进阶时：触发一次打出效果，随后对所有敌方角色造成1点伤害。',
      onEnterFromHand: mirrorEntrance,
      onEvolve: function (s, p) {
        mirrorEntrance(s, p);
        FX.damageAllEnemies(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 2. 小小的智慧
    // -------------------------------------------------------------------------
    {
      id: 'little_wisdom',
      name: '小小的智慧',
      type: 'spell',
      cost: 1,
      keywords: ['research'],
      text: '抽一张牌，研究进度不小于3时，再抽一张牌。',
      onPlay: function (s, p, card) {
        FX.draw(s, p, 1);
        if (hasEnoughResearch(card)) FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 3. 双轨难题
    // -------------------------------------------------------------------------
    {
      id: 'dual_track_problem',
      name: '双轨难题',
      type: 'spell',
      cost: 3,
      keywords: ['research'],
      text: '从下列选项中选择一个生效，若研究进度不小于3，则全部生效。（1）对随机敌人造成5点伤害，回复2点血量。（2）抽2张牌，使所有手牌的研究进度+1。',
      needChoice: function (s, p, card) {
        // 研究够时两项全生效，不需要选择
        if (hasEnoughResearch(card)) return null;
        return {
          kind: 'option',
          prompt: '双轨难题：选择一个效果',
          options: ['对随机敌人造成5点伤害，回复2点血量', '抽2张牌，使所有手牌的研究进度+1']
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        const branchA = function () {
          FX.damageRandomEnemy(s, p, 5);
          FX.healLeader(s, p, 2);
        };
        const branchB = function () {
          FX.draw(s, p, 2);
          FX.researchHand(s, p, 1);
        };
        if (hasEnoughResearch(card)) {
          branchA();
          branchB();
          return;
        }
        const idx = (ctx && typeof ctx.option === 'number') ? ctx.option : 0;
        if (idx === 1) branchB(); else branchA();
      }
    },

    // -------------------------------------------------------------------------
    // 4. 生命的天才·阮·梅 + 猫猫糕 + 烧麦狗
    // -------------------------------------------------------------------------
    {
      id: 'ruan_mei',
      name: '生命的天才·阮·梅',
      type: 'follower',
      cost: 2,
      attack: 1,
      health: 1,
      traits: ['天才'],
      keywords: ['research'],
      text: '有我方角色进入战场时：使所有手牌的研究进度+1。打出效果：召唤一个「猫猫糕」，若本牌的研究进度不低于3，额外使其进阶。进阶效果：召唤一个「烧麦狗」，使其进阶。',
      onAllyEnter: function (s, p, ally) {
        // ally 为新入场角色；阮·梅自身入场也会由 enterField 触发该钩子
        FX.researchHand(s, p, 1);
      },
      onEnterFromHand: function (s, p, card) {
        let cake = null;
        FX.summon(s, p, 'cat_cake', 1, false, function (c) { cake = c; });
        if (card.research >= 3 && cake) FX.autoEvolve(s, p, cake);
      },
      onAdvance: function (s, p) {
        let dog = null;
        FX.summon(s, p, 'shaomai_dog', 1, false, function (c) { dog = c; });
        if (dog) FX.autoEvolve(s, p, dog);
      }
    },
    {
      id: 'cat_cake', token: true,
      name: '猫猫糕',
      type: 'follower',
      cost: 2,
      attack: 1,
      health: 1,
      keywords: ['rush'],
      text: '突袭。攻击时，回复牌手1点血量。',
      onAttack: function (s, p) {
        FX.healLeader(s, p, 1);
      }
    },
    {
      id: 'shaomai_dog', token: true,
      name: '烧麦狗',
      type: 'follower',
      cost: 2,
      attack: 1,
      health: 2,
      keywords: ['guard'],
      text: '守护。我方回合结束时，烧麦狗受到1点伤害。退场效果：抽一张牌。',
      onTurnEnd: function (s, p, card) {
        FX.selfDamage(s, p, card, 1);
      },
      onLeave: function (s, p) {
        FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 5. 庸人的医师·真理医生 + 零分！
    // -------------------------------------------------------------------------
    {
      id: 'truth_doctor',
      name: '庸人的医师·真理医生',
      type: 'follower',
      cost: 4,
      attack: 2,
      health: 3,
      traits: ['博识学会'],
      keywords: ['research'],
      text: '打出效果：将一张「零分！」加入手牌并使所有手牌的研究进度+1，随后若本牌的研究进度不低于5时，自动进阶。进阶时：将一张「零分！」加入手牌，并使手牌中所有「零分！」获得「若研究进度大于3，费用变为0」。',
      onEnterFromHand: function (s, p, card) {
        FX.addToHand(s, p, 'zero_score', 1);
        FX.researchHand(s, p, 1);
        if (card.research >= 5) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        FX.addToHand(s, p, 'zero_score', 1);
        // 手牌里所有「零分！」都拿到这条规则，包括之前就存在的那些
        for (const c of s.players[p].hand) {
          if (c.defId === 'zero_score') c.zeroCostRule = true;
        }
      }
    },
    {
      id: 'zero_score', token: true,
      name: '零分！',
      type: 'spell',
      cost: 1,
      keywords: ['research'],
      text: '对选择的敌人造成2点伤害。（获得真理医生进阶效果后：若研究进度大于3，费用变为0）',
      needChoice: function () {
        return {
          kind: 'target',
          prompt: '零分！：选择一个敌人（角色或牌手）',
          count: 1,
          from: 'enemyField',
          allowLeader: true
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        if (ctx && ctx.pickedLeader) { FX.damageEnemyLeader(s, p, 2); return; }
        FX.damageTarget(s, p, targetUid, 2);
      }
    },

    // -------------------------------------------------------------------------
    // 6. 空间站站长·艾丝妲
    // -------------------------------------------------------------------------
    {
      id: 'asta',
      name: '空间站站长·艾丝妲',
      type: 'follower',
      cost: 6,
      attack: 2,
      health: 2,
      traits: ['黑塔空间站'],
      keywords: ['research'],
      // 费用 = 基础 6 费减去本牌研究进度，最低 0
      costRule: function (state, player, card) { return Math.max(0, 6 - card.research); },
      text: '费用-x，x为本牌的研究进度。打出效果：抽2张牌，使所有手牌的研究进度+1。',
      onEnterFromHand: function (s, p) {
        FX.draw(s, p, 2);
        FX.researchHand(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 7. 全自动科研机
    // -------------------------------------------------------------------------
    {
      id: 'research_machine',
      name: '全自动科研机',
      type: 'amulet',
      cost: 4,
      duration: 3,
      keywords: ['research'],
      text: '持续3回合。回合开始时抽一张牌，随后使所有手牌的研究进度+1。退场时使所有手牌的研究进度+1。',
      onTurnStart: function (s, p) {
        FX.draw(s, p, 1);
        FX.researchHand(s, p, 1);
      },
      onExit: function (s, p) {
        FX.researchHand(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 8. 最美最强最聪明·大黑塔 + 予以解读
    // -------------------------------------------------------------------------
    {
      id: 'big_black_taste',
      name: '最美最强最聪明·大黑塔',
      type: 'follower',
      cost: 8,
      attack: 2,
      health: 6,
      keywords: ['research'],
      costRule: function (state, player, card) {
        if (!state) return 8;
        const hand = state.players[player].hand;
        // 按「种类」计：阮·梅、螺丝咕姆各算一种，只存在一种 -2，两种都在 -4
        const kinds = new Set();
        for (const c of hand) {
          if (c.defId === 'screwllum' || c.defId === 'ruan_mei') kinds.add(c.defId);
        }
        return kinds.size >= 2 ? 4 : (kinds.size === 1 ? 6 : 8);
      },
      // 本牌研究进度不低于 8 时，进阶不消耗进阶次数
      canFreeAdvance: function (state, player, card) {
        return (card.research || 0) >= 8;
      },
      text: '手牌中有「螺丝咕姆」或「阮·梅」时其中一种时，费用-2，若都有，改为-4。回合结束时：抽取牌组中的一张天才角色卡。打出效果：召唤2个天才的分身·黑塔，使所有手牌的研究进度+4。进阶效果：使我方场上所有天才的分身·黑塔进阶，并将一张「予以解读」加入手牌。若本牌研究进度不低于8，进阶不消耗进阶次数。',
      onTurnEnd: function (s, p) {
        FX.drawFromDeckByTrait(s, p, '天才');
      },
      onEnterFromHand: function (s, p) {
        FX.summon(s, p, 'char_004_mirror', 2);
        FX.researchHand(s, p, 4);
      },
      onAdvance: function (s, p) {
        // 使场上所有「天才的分身·黑塔」进阶（副本已进阶的跳过）
        for (const c of s.players[p].field.slice()) {
          if (c.defId === 'char_004_mirror' && !c.evolved) FX.autoEvolve(s, p, c);
        }
        FX.addToHand(s, p, 'yiyu_jiedu', 1);
      }
    },
    {
      id: 'yiyu_jiedu', token: true,
      name: '予以解读',
      type: 'spell',
      cost: 6,
      keywords: ['research'],
      text: '抽取一张天才，随后对敌方牌手造成x点伤害，x为本牌研究进度的一半（向上取整）。',
      onPlay: function (s, p, card) {
        FX.drawFromDeckByTrait(s, p, '天才', 1);
        const x = Math.ceil(card.research / 2);
        FX.damageEnemyLeader(s, p, x);
      }
    },
    // -------------------------------------------------------------------------
    // 9. 无机的君主·螺丝咕姆 + 槲寄生 + 凤仙花
    // -------------------------------------------------------------------------
    {
      id: 'screwllum',
      name: '无机的君主·螺丝咕姆',
      type: 'follower',
      cost: 6,
      attack: 3,
      health: 4,
      keywords: ['research'],
      noEvolve: true,
      text: '本卡在手牌中时，若我方场上的角色进阶，每个使本牌获得1研究进度。本卡无法常规进阶。打出效果：若研究进度大于6，召唤一个「槲寄生」，若研究进度大于12，额外召唤一个「凤仙花」并自动进阶；若研究进度大于15，本牌自动进阶。进阶时：使我方场上的「召唤物」角色+1/+1，若为「战舰」，则额外+1/+1。',
      onAllyAdvanceInHand: function (s, p, card) {
        FX.researchSelf(s, p, card, 1);
      },
      onEnterFromHand: function (s, p, card) {
        if (card.research > 6) FX.summon(s, p, 'mistletoe', 1);
        if (card.research > 12) {
          let flower = null;
          FX.summon(s, p, 'impatiens', 1, false, function (c) { flower = c; });
          if (flower) FX.autoEvolve(s, p, flower);
        }
        if (card.research > 15) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        for (const c of s.players[p].field.slice()) {
          const d = E.getDef(c);
          if (!d.traits || d.traits.indexOf('召唤物') < 0) continue;
          c.attack += 1; c.health += 1; c.maxHealth += 1;
          if (d.traits.indexOf('战舰') >= 0) { c.attack += 1; c.health += 1; c.maxHealth += 1; }
        }
      }
    },
    {
      id: 'mistletoe', token: true,
      name: '槲寄生',
      type: 'follower',
      cost: 3,
      attack: 2,
      health: 2,
      traits: ['召唤物', '战舰'],
      keywords: ['storm', 'lifesteal'],
      text: '极速，噬血。攻击时使所有手牌的研究进度+1。',
      onAttack: function (s, p) {
        FX.researchHand(s, p, 1);
      }
    },
    {
      id: 'impatiens', token: true,
      name: '凤仙花',
      type: 'follower',
      cost: 6,
      attack: 4,
      health: 4,
      traits: ['召唤物', '战舰'],
      keywords: ['guard', 'damageReduce'],
      damageReduce: 1,
      text: '守护，受到的效果伤害-1。交战时：对攻击者造成4点伤害，对敌方牌手造成2点伤害。',
      onClash: function (s, p, card, attacker) {
        if (attacker) FX.damageTarget(s, p, attacker.uid, 4);
        FX.damageEnemyLeader(s, p, 2);
      }
    },

    // -------------------------------------------------------------------------
    // 那刻夏 + 两张法术
    // -------------------------------------------------------------------------
    {
      id: 'anaxa',
      name: '殁世的学者·那刻夏',
      type: 'follower',
      cost: 4,
      attack: 2,
      health: 4,
      traits: ['泰坦'],
      keywords: ['rush', 'ignoreGuard', 'research'],
      text: '突袭。无视守护。打出效果：使所有手牌的研究进度+1，随后对随机一个敌方角色造成1点伤害，重复x次，x为本牌的研究进度。进阶效果：恢复1次进阶次数，随后触发一次打出效果。',
      onEnterFromHand: function (s, p, card) {
        anaxaEntrance(s, p, card);
      },
      onAdvance: function (s, p, card) {
        FX.restoreEvolve(s, p);
        anaxaEntrance(s, p, card);
      }
    },
    {
      id: 'thought_experiment',
      name: '思想实验',
      type: 'spell',
      cost: 2,
      keywords: ['research'],
      text: '使所有手牌的研究进度+2。若本牌的研究进度不小于4，抽一张牌。',
      onPlay: function (s, p, card) {
        FX.researchHand(s, p, 2);
        if (card.research >= 4) FX.draw(s, p, 1);
      }
    },
    {
      id: 'finished_thesis',
      name: '论文成稿',
      type: 'spell',
      cost: 5,
      keywords: ['research'],
      // x = 研究进度的一半向上取整；x≥4 即研究进度≥7 时升级为全体伤害
      condition: { research: 7 },
      text: '对选定敌方角色造成x点伤害，x为本牌研究进度的一半（向上取整）。若x不小于4，改为对所有敌方角色造成x点伤害，对敌方牌手造成2点伤害。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField',
          prompt: '论文成稿：选择一个敌方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const x = Math.ceil(card.research / 2);
        if (x >= 4) {
          // x≥4 时效果「改为」全体：不再打选定目标，改为全体角色 + 牌手 2
          FX.damageAllEnemies(s, p, x);
          FX.damageEnemyLeader(s, p, 2);
        } else if (targetUid) {
          FX.damageTarget(s, p, targetUid, x);
        }
      }
    },

    // -------------------------------------------------------------------------
    // 翁法罗斯英雄纪 —— 银河学者
    // -------------------------------------------------------------------------

    // 雅辛忒丝：研究进度直接当奶量与召唤身材，是「研究 = 资源」这条线的收口卡。
    {
      id: 'char_titan_yaxinthesi', name: '晨昏的医师·雅辛忒丝', faction: 'scholar', type: 'follower', cost: 3,
      attack: 2, health: 2, traits: ['泰坦'], keywords: ['guard', 'research'],
      text: '守护。打出效果：回复牌手x点血量，x为本卡的研究进度。若x大于5，额外抽一张牌并使所有手牌的研究进度+1。进阶效果：召唤「小伊卡」，并使其+x/+x，x为本卡研究进度的一半。',
      onEnterFromHand: function (s, p, card) {
        const x = card.research;
        if (x > 0) FX.healLeader(s, p, x);
        if (x > 5) {
          FX.draw(s, p, 1);
          FX.researchHand(s, p, 1);
        }
      },
      onAdvance: function (s, p, card) {
        const x = Math.floor(card.research / 2);
        FX.summon(s, p, 'little_ica', 1, false, function (c) {
          c.attack += x; c.health += x; c.maxHealth += x;
        });
      }
    },
    {
      id: 'little_ica', token: true, name: '小伊卡', faction: 'scholar', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['召唤物', '忆灵'], keywords: ['rush', 'guard'],
      text: '突袭。守护。本牌的血量下降时，回复牌手1点血量并使所有手牌的研究进度+1。',
      onHpChanged: function (s, p, card, delta) {
        if (delta >= 0) return;
        FX.healLeader(s, p, 1);
        FX.researchHand(s, p, 1);
      }
    },

    // 桑原：唯一一张「胜利条件写在卡面上」的卡，凑 42 研究进度直接赢。
    // 带「天才」标签（用户指定），可以被大黑塔/天才检索线拉出来。
    {
      id: 'zandar_sangyuan', name: '赞达尔·壹·桑原', faction: 'scholar', type: 'follower', cost: 4,
      attack: 2, health: 4, traits: ['天才'], keywords: ['research'],
      guaranteeOpeningHand: true,
      text: '携带本牌时，起始手牌必定抽出卡组中的一张。打出效果：若本牌的研究进度正好为42，获得战斗胜利。',
      onEnterFromHand: function (s, p, card) {
        if (card.research !== 42) return;
        if (s.winner !== null) return;
        s.winner = p;
        s.phase = 'over';
        E.emit(s, 'gameover', { winner: p, reason: 'research42' });
      }
    },

    // 全知亦是无知：按标签清场，清得越多手牌研究越厚。
    {
      id: 'omniscience_is_ignorance', name: '全知亦是无知', faction: 'scholar', type: 'spell', cost: 3,
      text: '选择一个敌方场上的角色，使其与敌方场上其他与其拥有相同标签的角色破坏，每破坏一个角色使我方所有手牌的研究进度+1。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField',
          prompt: '全知亦是无知：选择一个敌方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (!loc || loc.zone !== 'field' || loc.player !== 1 - p) return;
        const def = E.getDef(loc.card);
        const traits = def.traits || [];
        if (traits.length === 0) {
          // 没有标签就只破坏它自己
          FX.destroy(s, 1 - p, loc.card.uid);
          FX.researchHand(s, p, 1);
          return;
        }
        // 与目标共享任意一个标签的敌方角色一起破坏
        const victims = s.players[1 - p].field.slice().filter(function (c) {
          const d = E.getDef(c);
          if (d.type !== 'follower') return false;
          return (d.traits || []).some(function (t) { return traits.indexOf(t) >= 0; });
        });
        let count = 0;
        for (const v of victims) {
          FX.destroy(s, 1 - p, v.uid);
          count += 1;
        }
        if (count > 0) FX.researchHand(s, p, count);
      }
    },

    // 模拟宇宙：研究与奇物双引擎，抽到负面奇物就自动丢掉重抽。
    {
      id: 'simulated_universe', name: '模拟宇宙', faction: 'scholar', type: 'amulet', cost: 6, duration: 3,
      keywords: ['research'],
      costRule: function (state, player, card) {
        const base = (E.getDef(card).cost || 0) + (card.costMod || 0);
        return card.research >= 10 ? base - 2 : base;
      },
      text: '本卡研究进度不低于10时，费用-2。持续3回合。回合开始时抽取一张「奇物」并使其费用-1，若其属于「负面奇物」，使其消失并再次抽取一张「奇物」，以此类推。',
      onTurnStart: function (s, p) {
        // 抽到奇物 → 减费 → 若是负面奇物就消失重抽，最多防一手死循环
        for (let i = 0; i < 12; i++) {
          const got = FX.drawFromDeckWhere(s, p, function (def) {
            return !!(def.traits && def.traits.indexOf('奇物') >= 0);
          }, 1, 'simulated_universe');
          if (!got) return;
          got.costMod = (got.costMod || 0) - 1;
          const def = E.getDef(got);
          if (def.traits.indexOf('负面奇物') < 0) return;
          FX.vanishHandCard(s, p, got, 'simulated_universe');
        }
      }
    },

    // 呜呜伯：自洗牌库 + 削上限，研究高了还能自动进阶，越打越脏。
    {
      id: 'wubbaboo', name: '呜呜伯', faction: 'scholar', type: 'follower', cost: 2,
      attack: 1, health: 1, traits: ['星际生物'], keywords: ['research'],
      text: '入场时，将一张「呜呜伯」洗入牌组，并使敌方的生命值上限下降2点，随后若本牌的研究进度不低于8，自动进阶。进阶时，将两张呜呜伯洗入牌组。',
      onEnter: function (s, p, card) {
        FX.shuffleNewIntoDeck(s, p, 'wubbaboo');
        FX.lowerLeaderMaxHp(s, 1 - p, 2);
        if (card.research >= 8) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        FX.shuffleNewIntoDeck(s, p, 'wubbaboo');
        FX.shuffleNewIntoDeck(s, p, 'wubbaboo');
      }
    },
  ], 'scholar');

  // 40 张演示卡组：35 张银河学者专属 + 5 张中立
  const GALAXY_SCHOLAR_DECK = [
    'little_wisdom', 'little_wisdom', 'char_004_mirror',
    'char_004_mirror', 'ruan_mei', 'ruan_mei',
    'thought_experiment', 'thought_experiment', 'dual_track_problem',
    'dual_track_problem', 'truth_doctor', 'truth_doctor',
    'research_machine', 'research_machine', 'anaxa',
    'anaxa', 'finished_thesis', 'finished_thesis',
    'screwllum', 'screwllum', 'asta',
    'asta', 'big_black_taste', 'big_black_taste',
    'neutral_scout', 'neutral_scout', 'neutral_bullet',
    'neutral_bullet', 'curio_good_cookie', 'curio_good_cookie',
    'curio_prism_dice', 'curio_prism_dice', 'curio_reveal_mirror',
    'curio_reveal_mirror', 'curio_dice_of_chaos', 'curio_dice_of_chaos',
    'char_titan_yaxinthesi', 'wubbaboo', 'simulated_universe',
    'curio_prism'
  ];

  root.GALAXY_SCHOLAR_DECK = GALAXY_SCHOLAR_DECK;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { deck: GALAXY_SCHOLAR_DECK };
  }
})(typeof window !== 'undefined' ? window : globalThis);
