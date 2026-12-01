/**
 * 星核猎手阵营卡表
 *
 * 阵营能力：通过卡牌效果翻开牌组顶部时，可选择进入「预见」区或盖回；
 * 盖回的牌再次被翻开时改为翻开下一张。
 * 翻开带「被翻开时」能力的牌，可使用其能力或盖回；使用能力则必须进入预见区，
 * 进入预见区也必须结算其被翻开能力。
 * 依赖 engine.js。faction: 'starhunter'
 */

(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function fore(s, p) { return s.players[p].foresight.length; }
  function find(s, uid) { return uid ? E.findCard(s, uid) : null; }

  // 「所有敌人」= 敌方角色 + 敌方牌手；整批算一次负面状态附加行为。
  function forEachEnemy(s, p, fn) {
    const ep = 1 - p;
    for (const c of s.players[ep].field.slice()) {
      if (E.getDef(c).type === 'follower') fn(c, ep);
    }
    fn(null, ep);
  }
  function allEnemyAilment(s, p, kind, n) {
    FX.withNegativeStatusBatch(s, function () {
      forEachEnemy(s, p, function (t, tp) {
        FX.applyAilment(s, tp, t, kind, n);
      });
    });
  }

  // 结算目标身上所有持续伤害：触电 / 灼烧 / 裂伤固定 1 点，奥迹每层 1 点。
  // keepStacks 时只造成伤害、不消耗层数（卡芙卡进阶：预见区 > 8）。
  function settleAllDots(s, p, target, tp, keepStacks) {
    const side = s.players[tp];
    const isLeader = !target;
    const get = function (leaderKey, fieldKey) {
      return isLeader ? (side[leaderKey] || 0) : (target[fieldKey] || 0);
    };
    const shock = get('leaderShock', 'shock');
    const burn = get('leaderBurn', 'burn');
    const wound = get('leaderWound', 'wound');
    const arcana = get('leaderArcana', 'arcana');
    if (!keepStacks) {
      if (isLeader) {
        side.leaderShock = 0;
        side.leaderBurn = 0;
        side.leaderWound = 0;
        side.leaderArcana = 0;
      } else {
        target.shock = 0;
        target.burn = 0;
        target.wound = 0;
        target.arcana = 0;
      }
    }
    if (shock > 0 && (isLeader || target.health > 0)) FX.damage(s, p, tp, target, 1);
    if (burn > 0 && (isLeader || target.health > 0)) FX.damage(s, p, tp, target, 1);
    if (wound > 0 && (isLeader || target.health > 0)) FX.damage(s, p, tp, target, 1);
    if (arcana > 0 && (isLeader || target.health > 0)) FX.damage(s, p, tp, target, arcana);
  }
  function isHunter(card) {
    const def = E.getDef(card);
    return !!(def.traits && def.traits.indexOf('星核猎手') >= 0) || !!def.hunter;
  }

  E.registerCards([
    // -------------------------------------------------------------------------
    // 1. 一页「剧本」
    // -------------------------------------------------------------------------
    {
      id: 'script_page', name: '一页「剧本」', faction: 'starhunter', type: 'spell', cost: 2,
      text: '被翻开时：使牌组翻开最顶上的一张卡牌。使用：使牌组翻开最顶上的三张卡牌。',
      onReveal: function (s, p) { FX.revealTop(s, p, 1); },
      onPlay: function (s, p) { FX.revealTop(s, p, 3); }
    },

    // -------------------------------------------------------------------------
    // 2. 恶魔猎手·卡芙卡 + 言灵
    // -------------------------------------------------------------------------
    {
      id: 'kafka', name: '恶魔猎手·卡芙卡', faction: 'starhunter', type: 'follower', cost: 3, dot: true,
      attack: 2, health: 2, traits: ['星核猎手'], hunter: true, keywords: ['storm', 'lifesteal'],
      condition: { foresight: 8 },
      text: '极速。噬血。被翻开时：将一张「言灵」加入手牌。打出效果：为所有敌人附加1层感电，并将一张「言灵」加入手牌。进阶效果：对所有敌人造成1点伤害并结算所有dot；若预见区大于8张，则结算不消耗层数。',
      onReveal: function (s, p) { FX.addToHand(s, p, 'spirit_words', 1); },
      onEnterFromHand: function (s, p) {
        allEnemyAilment(s, p, 'shock', 1);
        FX.addToHand(s, p, 'spirit_words', 1);
      },
      onAdvance: function (s, p, card) {
        const keepStacks = fore(s, p) > 8;
        forEachEnemy(s, p, function (t, tp) {
          FX.damage(s, p, tp, t, 1);
          if (!t || t.health > 0) settleAllDots(s, p, t, tp, keepStacks);
        });
      }
    },

    // -------------------------------------------------------------------------
    // 3. 观测命运
    // -------------------------------------------------------------------------
    {
      id: 'observe_fate', name: '观测命运', faction: 'starhunter', type: 'spell', cost: 3,
      text: '抉择：1.翻开2张牌。2.将2张预见区的卡洗回牌库。3.抽两张牌。预见区>7时额外选择一项。',
      needChoice: function (s, p) {
        const extra = fore(s, p) > 7;
        return {
          kind: 'option',
          count: extra ? 2 : 1,
          prompt: extra
            ? '观测命运：预见区超过7张，选择两项（不可重复）'
            : '观测命运：选择一项',
          options: ['翻开2张牌', '将2张预见区的卡洗回牌库', '抽两张牌']
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        const extra = fore(s, p) > 7;
        const need = extra ? 2 : 1;
        const run = function (idx) {
          if (idx === 0) FX.revealTop(s, p, 2);
          else if (idx === 1) FX.shuffleForesightToDeck(s, p, 2);
          else FX.draw(s, p, 2);
        };
        let picks = (ctx && Array.isArray(ctx.options)) ? ctx.options.slice() : [];
        if (!picks.length) picks = [0];
        picks = picks.slice(0, need);
        for (const idx of picks) run(idx);
      }
    },

    // -------------------------------------------------------------------------
    // 4. 言灵
    // -------------------------------------------------------------------------
    {
      id: 'spirit_words', name: '言灵', faction: 'starhunter', type: 'spell', cost: 3,
      text: '选择一个敌方场上的角色，使其消失并复制到我方手牌中并费用-2，复制体获得「回合结束时进入预见区」。本卡使用后进入预见区。',
      needChoice: function (s, p) {
        return {
          kind: 'target', count: 1,
          prompt: '言灵：选择一个敌方角色',
          from: function () {
            return s.players[1 - p].field
              .filter(function (c) { return !c.stealth && !c.effectProof; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (loc && loc.zone === 'field' && loc.player !== p && !loc.card.effectProof) {
          const defId = loc.card.defId;
          FX.vanishCard(s, loc.player, loc.card.uid);
          FX.copyToHand(s, p, defId, function (copy) {
            copy.costMod -= 2;
            copy.tempForesight = true;
          });
        }
        // 使用后进入预见区（结算其被翻开能力）
        s.players[p].graveyard.splice(s.players[p].graveyard.indexOf(card), 1);
        FX.addToForesight(s, p, card, true);
      }
    },

    // -------------------------------------------------------------------------
    // 5. 倏忽赐福·刃
    // -------------------------------------------------------------------------
    {
      id: 'blade_fleeting', name: '倏忽赐福·刃', faction: 'starhunter', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['星核猎手'], hunter: true,
      text: '被翻开时：对我方牌手造成1点伤害。处于预见区时，我方牌手每受到五次伤害，对敌方所有角色造成1点伤害并回复2点；若预见区刃≥2张，其中一张加入手牌，其余洗回牌组。打出效果：对我方与敌方牌手各造成1点伤害。退场效果：进入预见区。',
      onReveal: function (s, p) { FX.damage(s, p, p, null, 1); },
      onLeaderDamageWhileForesight: function (s, p) {
        FX.damageAllEnemies(s, p, 1);
        FX.healLeader(s, p, 2);
        const blades = s.players[p].foresight.filter(function (c) { return c.defId === 'blade_fleeting'; });
        if (blades.length >= 2) {
          const pick = blades[0];
          FX.removeFromForesight(s, p, pick);
          if (s.players[p].hand.length < 8) s.players[p].hand.push(pick);
          FX.shuffleForesightToDeck(s, p, blades.length - 1);
        }
      },
      onEnterFromHand: function (s, p) {
        FX.damage(s, p, p, null, 1);
        FX.damageEnemyLeader(s, p, 1);
      },
      onLeave: function (s, p, card) { FX.addToForesight(s, p, card, false); }
    },

    // -------------------------------------------------------------------------
    // 6. 支离千冶·刃 + 支离
    // -------------------------------------------------------------------------
    {
      id: 'blade_thousand', name: '支离千冶·刃', faction: 'starhunter', type: 'follower', cost: 6,
      attack: 2, health: 2, traits: ['星核猎手'], hunter: true, keywords: ['storm', 'guard'],
      text: '极速。守护。被翻开时：对我方牌手造成2点伤害并在场上召唤一个支离千冶·刃。打出效果：召唤一个支离千冶·刃。退场效果：进入预见区并回复我方牌手1点。进阶效果：将一张「支离」加入手牌并使其费用-2，对一个敌人造成3点伤害。进阶时：为所有敌人附加1层灼烧。',
      onReveal: function (s, p) {
        FX.damage(s, p, p, null, 2);
        FX.summon(s, p, 'blade_thousand', 1);
      },
      onEnterFromHand: function (s, p) { FX.summon(s, p, 'blade_thousand', 1); },
      needAdvanceChoice: function () {
        return {
          kind: 'target', count: 1, allowLeader: true,
          prompt: '支离千冶·刃进阶：选择一个敌方角色或敌方牌手（3 点伤害）',
          from: 'enemyField'
        };
      },
      onLeave: function (s, p, card) {
        // 退场效果只说「进入预见区」，不等于「被翻开」，不能触发召唤/自伤
        FX.addToForesight(s, p, card, false);
        FX.healLeader(s, p, 1);
      },
      onAdvance: function (s, p, card, targetUid) {
        FX.addToHand(s, p, 'blade_relic', 1, function (c) { c.costMod -= 2; });
        const loc = find(s, targetUid);
        if (loc && loc.zone === 'field' && loc.player !== p) FX.damageTarget(s, p, loc.card.uid, 3);
        else FX.damageEnemyLeader(s, p, 3);
      },
      onEvolve: function (s, p, card) { allEnemyAilment(s, p, 'burn', 1); }
    },
    {
      id: 'blade_relic', token: true, name: '支离', faction: 'starhunter', type: 'amulet', cost: 4, duration: 2,
      text: '持续两回合。当我方的支离千冶·刃攻击时，使其+1/+1。入场时：对敌方战场上所有敌方角色造成2点伤害，并使我方场上所有的支离千冶·刃获得噬血。退场效果：将一张支离千冶·刃加入手牌。',
      onEnter: function (s, p) {
        FX.damageAllEnemies(s, p, 2);
        for (const ally of s.players[p].field) {
          if (ally.defId !== 'blade_thousand') continue;
          if (ally.keywords.indexOf('lifesteal') < 0) ally.keywords.push('lifesteal');
        }
      },
      onAllyAttack: function (s, p, card, attacker) {
        if (attacker.defId === 'blade_thousand') {
          attacker.attack += 1;
          attacker.health += 1;
          attacker.maxHealth += 1;
        }
      },
      onLeave: function (s, p) { FX.addToHand(s, p, 'blade_thousand', 1); }
    },

    // -------------------------------------------------------------------------
    // 7. 以太骇客·银狼 + 银狼·lv999
    // -------------------------------------------------------------------------
    {
      id: 'silver_wolf', name: '以太骇客·银狼', faction: 'starhunter', type: 'follower', cost: 4,
      attack: 2, health: 3, traits: ['星核猎手'], hunter: true,
      text: '被翻开时：若牌组中有银狼·lv999，随机将其中一张加入预见区，将本牌洗回牌组。打出效果：翻开两张牌，若预见区有银狼·lv999，将本卡加入预见区并从预见区召唤一张银狼·lv999到场上并使敌方牌手获得一回合弱点修改。进阶效果：使敌方牌手获得两回合弱点修改。',
      onReveal: function (s, p, card) {
        const side = s.players[p];
        const idx = side.deck.findIndex(function (c) { return c.defId === 'silver_wolf_999'; });
        if (idx >= 0) {
          const target = side.deck.splice(idx, 1)[0];
          FX.addToForesight(s, p, target, true);
        }
        // 洗回牌组（本牌不进预见区）
        card.returned = false;
        side.deck.push(card);
        return false;
      },
      onEnterFromHand: function (s, p, card) {
        FX.revealTop(s, p, 2);
        // 翻开可能被玩家逐张打断，所以「翻完再看预见区」这段要排队等队列走完
        FX.afterReveal(s, p, function () {
          const side = s.players[p];
          const lv = side.foresight.find(function (c) { return c.defId === 'silver_wolf_999'; });
          if (!lv) return;
          FX.removeFromForesight(s, p, lv);
          E.enterField(s, p, lv, false);
          lv.noLeaderAttack = true;
          FX.grantWeakness(s, p, 1);
          // 本卡加入预见区
          const loc = find(s, card.uid);
          if (loc && loc.zone === 'field') {
            const st = s.players[p];
            const fi = st.field.indexOf(card);
            if (fi >= 0) st.field.splice(fi, 1);
            FX.addToForesight(s, p, card, false);
          }
        });
      },
      onAdvance: function (s, p) { FX.grantWeakness(s, p, 2); }
    },
    {
      id: 'silver_wolf_999', name: '银狼·lv999', faction: 'starhunter', type: 'follower', cost: 9,
      attack: 9, health: 9, traits: ['星核猎手'], hunter: true, effectProof: true,
      noLeaderAttackFromEffect: true,
      keywords: ['rush', 'guard'],
      text: '突袭。守护。无法被指定效果破坏。由于其他卡牌效果入场时无法攻击敌方牌手。入场时：从「幻造·爆爆爆炸蛋」「幻造·怪怪怪味豆」「幻造·超超超大剑」中随机2张加入手牌。被翻开时：对所有敌方角色造成x点伤害（x=预见区数量的一半）。攻击时同样。敌方角色因本卡攻击效果退场时，对敌方牌手造成1点。',
      onEnter: function (s, p) {
        const pool = ['phantom_bomb', 'phantom_bean', 'phantom_sword'];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
        }
        FX.addToHand(s, p, pool[0], 1);
        FX.addToHand(s, p, pool[1], 1);
      },
      onReveal: function (s, p) {
        const x = Math.floor(fore(s, p) / 2);
        if (x > 0) FX.damageAllEnemies(s, p, x);
      },
      onAttack: function (s, p, card, defender) {
        const x = Math.floor(fore(s, p) / 2);
        if (x <= 0) return;
        const enemy = s.players[1 - p];
        const before = enemy.field.length;
        FX.damageAllEnemies(s, p, x);
        const killed = before - s.players[1 - p].field.length;
        if (killed > 0) FX.damageEnemyLeader(s, p, killed);
      }
    },

    // -------------------------------------------------------------------------
    // 8b. 幻造：进入预见区时改为免费自动使用
    // -------------------------------------------------------------------------
    {
      id: 'phantom_bomb', token: true, name: '幻造·爆爆爆炸蛋', faction: 'phantom', type: 'spell', cost: 2,
      autoPlayOnForesight: true,
      text: '进入预见区时，改为免费自动使用：对敌方牌手造成2点伤害，回复一次进阶次数。',
      onPlay: function (s, p) {
        FX.damageEnemyLeader(s, p, 2);
        FX.restoreEvolve(s, p);
      }
    },
    {
      id: 'phantom_bean', token: true, name: '幻造·怪怪怪味豆', faction: 'phantom', type: 'spell', cost: 4,
      autoPlayOnForesight: true,
      needChoice: function () {
        return { kind: 'target', count: 1, from: 'enemyField', prompt: '幻造·怪怪怪味豆：选择一个敌方角色造成4点伤害' };
      },
      text: '进入预见区时，改为免费自动使用：对一个敌方角色造成4点伤害，随机选择场上一个银狼·lv999，回复其一次攻击次数。',
      onPlay: function (s, p, card, targetUid) {
        FX.damageTarget(s, p, targetUid, 4);
        const lvs = s.players[p].field.filter(function (c) { return c.defId === 'silver_wolf_999'; });
        if (lvs.length) FX.refreshAttack(lvs[Math.floor(Math.random() * lvs.length)]);
      }
    },
    {
      id: 'phantom_sword', token: true, name: '幻造·超超超大剑', faction: 'phantom', type: 'spell', cost: 6,
      autoPlayOnForesight: true,
      text: '进入预见区时，改为免费自动使用：对所有敌方角色和敌方牌手造成3点伤害，抽一张牌。',
      onPlay: function (s, p) {
        FX.damageAllEnemies(s, p, 3);
        FX.damageEnemyLeader(s, p, 3);
        FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 9. 命运的奴隶·艾利欧
    // -------------------------------------------------------------------------
    {
      id: 'elio', name: '命运的奴隶·艾利欧', faction: 'starhunter', type: 'follower', cost: 3,
      attack: 0, health: 1, traits: ['星核猎手'], hunter: true, noForesight: true,
      text: '无法加入预见区。回合开始时翻开一张卡牌，回合结束时翻开一张卡牌。打出效果：将一张「一页剧本」加入手牌。进阶效果：获得潜伏。',
      onEnterFromHand: function (s, p) { FX.addToHand(s, p, 'script_page', 1); },
      onTurnStart: function (s, p) { FX.revealTop(s, p, 1); },
      onTurnEnd: function (s, p) { FX.revealTop(s, p, 1); },
      onAdvance: function (s, p, card) { card.stealth = true; }
    },

    // -------------------------------------------------------------------------
    // 10. 终末之人
    // -------------------------------------------------------------------------
    {
      id: 'end_of_all', name: '终末之人', faction: 'starhunter', type: 'follower', cost: 10,
      attack: 0, health: 1, traits: ['星核猎手'], hunter: true, keywords: ['guard'],
      text: '守护。被翻开或进入战场时，翻开三张牌。入场时：获得+0/+x（x=预见区数量的一半向下取整）；预见区≥15张时与牌组对调，获得抽光牌组时胜利，随后获得9点护盾并回复5点。',
      onReveal: function (s, p, card) {
        FX.revealTop(s, p, 3);
        FX.afterReveal(s, p, function () { endOfAllEnter(s, p, card); });
      },
      onEnter: function (s, p, card) {
        FX.revealTop(s, p, 3);
        FX.afterReveal(s, p, function () { endOfAllEnter(s, p, card); });
      }
    },

    // -------------------------------------------------------------------------
    // 11. 向火飞萤·流萤
    // -------------------------------------------------------------------------
    {
      id: 'firefly', name: '向火飞萤·流萤', faction: 'starhunter', type: 'follower', cost: 5, dot: true,
      attack: 2, health: 5, traits: ['星核猎手'], hunter: true, keywords: ['rush', 'guard'],
      text: '突袭。守护。攻击击杀角色后可额外攻击1次。被翻开时：对随机一个敌方角色造成2点伤害并附加1层灼烧。打出效果：对所有敌方角色附加两层灼烧。回合结束时：将本牌的血量恢复至上限。',
      onReveal: function (s, p) {
        const enemy = s.players[1 - p].field.filter(function (c) {
          return E.getDef(c).type === 'follower' && !c.stealth;
        });
        if (enemy.length === 0) return;
        const t = enemy[Math.floor(Math.random() * enemy.length)];
        FX.damageTarget(s, p, t.uid, 2);
        if (t.health > 0) FX.applyAilment(s, 1 - p, t, 'burn', 1);
      },
      onEnterFromHand: function (s, p) {
        FX.withNegativeStatusBatch(s, function () {
          for (const c of s.players[1 - p].field) {
            if (E.getDef(c).type === 'follower') FX.applyAilment(s, 1 - p, c, 'burn', 2);
          }
        });
      },
      onAfterAttack: function (s, p, card, defender, result) {
        // 单回合 +1：同一回合多次击杀也不叠加，回合结束由引擎重置攻击次数
        if (defender && !result.targetAlive && !card.fireflyBonusUsed) {
          card.fireflyBonusUsed = true;
          FX.grantExtraAttack(card, 1);
        }
      },
      onTurnEnd: function (s, p, card) {
        card.health = card.maxHealth;
        card.fireflyBonusUsed = false;
      }
    },

    // -------------------------------------------------------------------------
    // 12. 新手任务进行时
    // -------------------------------------------------------------------------
    {
      id: 'tutorial_quest', name: '新手任务进行时', faction: 'starhunter', type: 'spell', cost: 3,
      text: '恢复1次进阶次数。随后选择手牌中的一个我方星核猎手，使其获得「退场效果：触发被翻开时效果并加入预见区」。',
      needChoice: function (s, p, card) {
        return {
          kind: 'target', count: 1,
          prompt: '新手任务进行时：选择手牌中的一个我方星核猎手',
          from: function () {
            return s.players[p].hand
              .filter(function (c) { return c.uid !== card.uid && isHunter(c) && !c.stealth; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        FX.restoreEvolve(s, p);
        const loc = find(s, targetUid);
        if (!loc || loc.player !== p || loc.zone !== 'hand') return;
        if (!isHunter(loc.card)) return;
        loc.card.grantForesightOnLeave = true;
      }
    },

    // -------------------------------------------------------------------------
    // 翁法罗斯英雄纪 —— 星核猎手
    // -------------------------------------------------------------------------

    // 黑域的帝王：999 费，只有场上站着一张银狼·lv999 时才变成 0 费。
    // 入场把银狼送进预见区并清场（每破坏一张打敌方牌手 1 点）；
    // 回合结束时自己洗回牌组，把预见区的银狼召唤上场，形成 0 费循环。
    {
      id: 'silver_wolf_emperor', name: '可能性·黑域的帝王·银狼lv999', faction: 'starhunter', type: 'follower', cost: 999,
      attack: 9, health: 9, traits: ['可能性'], hunter: true,
      effectProof: true, untargetable: true,
      keywords: ['guard'],
      costRule: function (state, player) {
        const has = state.players[player].field.some(function (c) { return c.defId === 'silver_wolf_999'; });
        return has ? 0 : 999;
      },
      text: '可能性。守护。被翻开时：将牌组中的一张银狼·lv999加入手牌。无法被效果消失/破坏/选中。场上有银狼·lv999时，变为0费。入场效果：选择一个我方场上的银狼·lv999，使其加入预见区，并使场上其他角色和道具牌全部被破坏，每破坏一张角色牌和道具牌，对敌方牌手造成1点伤害。回合结束时洗回牌组并将预见区的一张银狼·lv999召唤至场上。',
      onReveal: function (s, p) {
        FX.searchDeckToHand(s, p, function (c) { return c.defId === 'silver_wolf_999'; }, 1);
      },
      needChoice: function (s, p, card) {
        const uids = s.players[p].field
          .filter(function (c) { return c.defId === 'silver_wolf_999'; })
          .map(function (c) { return c.uid; });
        // 场上没有银狼（例如花 999 费硬打）时没有合法目标，不强制选择。
        if (!uids.length) return null;
        return {
          kind: 'target', count: 1,
          prompt: '黑域的帝王：选择一个我方场上的银狼·lv999（使其加入预见区）',
          from: function () { return uids; }
        };
      },
      onEnterFromHand: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        // 银狼·lv999 带 effectProof，这里不是「被效果消失/破坏」，而是卡面指定的移动，
        // 直接送进预见区；传 false 跳过其「被翻开时」能力，保持只是搬运本体。
        if (loc && loc.zone === 'field' && loc.player === p &&
            loc.card.defId === 'silver_wolf_999') {
          FX.addToForesight(s, p, loc.card, false);
        }
        let destroyed = 0;
        for (let side = 0; side < 2; side++) {
          for (const c of s.players[side].field.slice()) {
            if (c.uid === card.uid) continue;
            if (FX.destroy(s, side, c.uid)) destroyed += 1;
          }
        }
        if (destroyed > 0) FX.damageEnemyLeader(s, p, destroyed);
      },
      onTurnEnd: function (s, p, card) {
        // 必须先洗回自己，再把预见区里的银狼召唤上场（帝王不在场时才有 0 费循环）。
        if (!FX.shuffleIntoDeck(s, card.uid)) return;
        const side = s.players[p];
        const idx = side.foresight.findIndex(function (c) { return c.defId === 'silver_wolf_999'; });
        if (idx < 0 || side.field.length >= 5) return;
        const wolf = side.foresight.splice(idx, 1)[0];
        E.enterField(s, p, wolf, false);
      }
    },

    // 繁育的破茧：把手牌里的流萤改写成 10/1/1 的孑遗，再把全场铺成真蛰虫。
    {
      id: 'breeding_breakout', name: '可能性·繁育的破茧', faction: 'starhunter', type: 'spell', cost: 5,
      traits: ['可能性'],
      text: '可能性。被翻开时：将一张「真蛰虫」召唤至场上。选择手牌中的一个「向火飞萤·流萤」，使其变为「繁育的孑遗」。',
      onReveal: function (s, p) { FX.summon(s, p, 'true_stingbug', 1); },
      needChoice: function (s, p, card) {
        return {
          kind: 'target', count: 1,
          prompt: '繁育的破茧：选择手牌中的「向火飞萤·流萤」',
          from: function () {
            return s.players[p].hand
              .filter(function (c) { return c.uid !== card.uid && c.defId === 'firefly'; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (!loc || loc.zone !== 'hand' || loc.player !== p) return;
        if (loc.card.defId !== 'firefly') return;
        FX.transformHandCard(s, p, loc.card.uid, 'breeding_relict');
      }
    },
    {
      id: 'breeding_relict', token: true, name: '繁育的孑遗', faction: 'starhunter', type: 'follower', cost: 10,
      attack: 1, health: 1, traits: ['召唤物'],
      text: '在场时若有其他角色入场，使其变为「真蛰虫」。入场时，使场上所有角色变为「真蛰虫」。进阶时，对所有角色造成1点伤害。',
      onEnter: function (s, p, card) {
        for (let side = 0; side < 2; side++) {
          for (const c of s.players[side].field.slice()) {
            if (c.uid === card.uid) continue;
            if (E.getDef(c).type !== 'follower') continue;
            FX.transformFieldCard(s, side, c, 'true_stingbug');
          }
        }
        E.cleanupDeaths(s);
      },
      onAllyEnter: function (s, p, entering, self) {
        if (!entering || !self || entering.uid === self.uid) return;
        if (E.getDef(entering).type !== 'follower') return;
        FX.transformFieldCard(s, p, entering, 'true_stingbug');
      },
      onEvolve: function (s, p) {
        for (let side = 0; side < 2; side++) {
          for (const c of s.players[side].field.slice()) {
            if (E.getDef(c).type !== 'follower') continue;
            FX.damage(s, p, side, c, 1);
          }
        }
        E.cleanupDeaths(s);
      }
    },
    {
      id: 'true_stingbug', token: true, name: '真蛰虫', faction: 'starhunter', type: 'follower', cost: 2,
      attack: 2, health: 1, traits: ['召唤物'], keywords: ['rush'],
      text: '突袭。退场效果：对所有角色和牌手造成1点伤害。',
      onExit: function (s, p) {
        for (let side = 0; side < 2; side++) {
          for (const c of s.players[side].field.slice()) {
            if (E.getDef(c).type !== 'follower') continue;
            FX.damage(s, p, side, c, 1);
          }
          FX.damage(s, p, side, null, 1);
        }
        E.cleanupDeaths(s);
      }
    },

    // 终末时刻：0 费的手牌/预见区互换，两张都由玩家指定。
    {
      id: 'final_moment', name: '终末时刻', faction: 'starhunter', type: 'spell', cost: 0,
      text: '被翻开时加入手牌。选择一张预见区中的卡牌加入手牌，并选择一张手牌加入预见区。',
      onReveal: function (s, p, card) {
        const side = s.players[p];
        const fi = side.foresight.indexOf(card);
        if (fi >= 0) side.foresight.splice(fi, 1);
        const gi = side.graveyard.indexOf(card);
        if (gi >= 0) side.graveyard.splice(gi, 1);
        if (side.hand.indexOf(card) < 0) {
          if (side.hand.length < 9) side.hand.push(card);
          else side.graveyard.push(card);
          E.emit(s, 'draw', { player: p, uid: card.uid, defId: card.defId, source: 'final_moment' });
        }
        // 去向自己处理好了：必须 return false，否则翻开流程会再把它塞回预见区
        return false;
      },
      onPlay: function (s, p) {
        const side = s.players[p];
        if (!side.foresight.length || !side.hand.length) return;
        FX.requestForesightChoice(s, p, {
          count: 1, min: 1,
          prompt: '终末时刻：选择预见区中要加入手牌的卡',
          onResolve: function (picked) {
            const f = picked[0];
            const fi = side.foresight.indexOf(f);
            if (fi < 0) return;
            side.foresight.splice(fi, 1);
            if (side.hand.length < 9) side.hand.push(f);
            else side.graveyard.push(f);
            E.emit(s, 'draw', { player: p, uid: f.uid, defId: f.defId, source: 'final_moment' });
            FX.requestHandChoice(s, p, {
              count: 1, min: 1,
              // 刚换进来的那张不能再被换回去，否则等于什么都没做
              filter: function (c) { return c !== f; },
              prompt: '终末时刻：选择一张手牌加入预见区',
              onResolve: function (hs) {
                const h = hs[0];
                if (h) FX.addToForesight(s, p, h, false);
              }
            });
          }
        });
      }
    },

    // 终末的群猫：自己复制自己，死了还能翻开一张。
    {
      id: 'final_cats', name: '终末的群猫', faction: 'starhunter', type: 'follower', cost: 2,
      attack: 1, health: 1, traits: ['星核猎手'], hunter: true, keywords: ['rush'],
      text: '突袭。入场效果：召唤一张终末的群猫。退场效果：翻开一张牌。',
      onEnterFromHand: function (s, p) { FX.summon(s, p, 'final_cats', 1); },
      onExit: function (s, p) { FX.revealTop(s, p, 1); }
    },

    // 大黑幕：双方手牌全部洗回牌组再抽回来，等于把手牌质量重roll一次。
    {
      id: 'big_black_curtain', name: '可能性·「大黑幕」', faction: 'starhunter', type: 'follower', cost: 5,
      attack: 5, health: 5, traits: ['可能性', '天才', '绝灭大君'], hunter: true,
      text: '可能性。天才。绝灭大君。被翻开时，选择一张手牌洗回牌组，随后抽取等量手牌。入场效果：使双方所有手牌洗回牌组，随后抽取等量手牌。',
      onReveal: function (s, p) {
        FX.requestHandChoice(s, p, {
          count: 1, min: 1,
          prompt: '「大黑幕」：选择一张手牌洗回牌组',
          onResolve: function (picked) {
            if (!picked || !picked.length) return;
            picked.forEach(function (c) { FX.shuffleIntoDeck(s, c.uid); });
            FX.draw(s, p, picked.length);
          }
        });
      },
      onEnterFromHand: function (s, p) {
        FX.shuffleHandIntoDeck(s, p);
        FX.shuffleHandIntoDeck(s, 1 - p);
      }
    },

  ], 'starhunter');

  // 终末之人的入场结算
  function endOfAllEnter(s, p, card) {
    if (!card) return;
    const x = Math.floor(fore(s, p) / 2);
    card.health += x;
    card.maxHealth += x;
    if (fore(s, p) >= 15) {
      FX.swapForesightDeck(s, p);
      s.players[p].winOnDeckOut = true;
      FX.gainShield(s, p, 9);
      FX.healLeader(s, p, 5);
    }
  }

  const STARHUNTER_DECK = [
    'blade_fleeting', 'blade_fleeting', 'script_page',
    'script_page', 'kafka', 'kafka',
    'tutorial_quest', 'tutorial_quest', 'observe_fate',
    'observe_fate', 'spirit_words', 'spirit_words',
    'elio', 'elio', 'silver_wolf',
    'silver_wolf', 'firefly', 'firefly',
    'blade_thousand', 'blade_thousand', 'silver_wolf_999',
    'silver_wolf_999', 'end_of_all', 'end_of_all',
    'neutral_scout', 'neutral_scout', 'neutral_bullet',
    'neutral_bullet', 'curio_good_cookie', 'curio_good_cookie',
    'curio_prism_dice', 'curio_prism_dice', 'curio_reveal_mirror',
    'curio_reveal_mirror', 'curio_dice_of_chaos', 'curio_dice_of_chaos',
    'silver_wolf_emperor', 'breeding_breakout', 'final_cats',
    'curio_prism'
  ];

  root.STARHUNTER_DECK = STARHUNTER_DECK;
  if (typeof module !== 'undefined' && module.exports) module.exports = { deck: STARHUNTER_DECK };
})(typeof window !== 'undefined' ? window : globalThis);
