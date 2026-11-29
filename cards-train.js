/**
 * 星穹列车阵营卡表
 *
 * 阵营能力：使用卡牌时，若这张卡是本次对战中第一次被使用，
 *          则获得其原始费用数量的开拓燃料。
 * 依赖 engine.js（以及已注册的卡表）。
 */

(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function fuel(s, p, n, why) { FX.gainFuel(s, p, n, why); }
  function pay(s, p, n, why) { return FX.spendFuel(s, p, n, why); }
  function has(s, p, n) { return FX.hasFuel(s, p, n); }

  function isNameless(card) {
    const def = E.getDef(card);
    return def.traits && def.traits.indexOf('无名客') >= 0;
  }

  E.registerCards([
    // -------------------------------------------------------------------------
    // 1. 开拓者
    // -------------------------------------------------------------------------
    {
      id: 'trailblazer',
      name: '开拓者',
      faction: 'star_train',
      type: 'follower',
      cost: 1,
      attack: 1,
      health: 1,
      traits: ['无名客'],
      advanceWithFuel: 2,
      text: '本角色可以使用2开拓燃料代替进阶次数进行进阶。打出效果：抽一张牌。进阶效果：从以下开拓路标中选择一张加入手牌：「开拓路标·毁灭」「开拓路标·存护」「开拓路标·同谐」「开拓路标·记忆」「开拓路标·欢愉」。',
      onEnterFromHand: function (s, p) { FX.draw(s, p, 1); },
      advanceSpellOptions: ['signpost_destruction', 'signpost_preservation', 'signpost_harmony', 'signpost_memory', 'signpost_joy'],
      needAdvanceChoice: function () {
        return {
          kind: 'option', count: 1,
          prompt: '开拓者进阶：选择一张「开拓路标」法术加入手牌',
          options: ['毁灭（我方角色+1/+0、回2燃料）', '存护（我方角色+0/+1、获守护）',
            '同谐（消耗3燃料，我方全体+1/+1）', '记忆（消耗5燃料，已攻击角色再动）',
            '欢愉（见卡牌说明）']
        };
      },
      onAdvance: function (s, p, card, targetUid, optionIdx) {
        const opts = E.getDef(card).advanceSpellOptions;
        const id = opts && opts[optionIdx || 0] ? opts[optionIdx || 0] : opts[0];
        FX.addToHand(s, p, id, 1);
      }
    },
    {
      id: 'signpost_destruction', token: true, name: '开拓路标·毁灭', faction: 'star_train', type: 'spell', cost: 1,
      text: '使一个我方角色+1/+0并恢复2开拓燃料。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'allyField',
          prompt: '开拓路标·毁灭：选择一个我方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (loc && loc.player === p && loc.zone === 'field') {
          loc.card.attack += 1;
          fuel(s, p, 2, 'signpost:destruction');
        }
      }
    },
    {
      id: 'signpost_preservation', token: true, name: '开拓路标·存护', faction: 'star_train', type: 'spell', cost: 1,
      text: '使一个我方角色+0/+1并获得守护。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'allyField',
          prompt: '开拓路标·存护：选择一个我方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (loc && loc.player === p && loc.zone === 'field') {
          loc.card.health += 1;
          loc.card.maxHealth += 1;
          if (loc.card.keywords.indexOf('guard') < 0) loc.card.keywords.push('guard');
        }
      }
    },
    {
      id: 'signpost_harmony', token: true, name: '开拓路标·同谐', faction: 'star_train', type: 'spell', cost: 1,
      text: '消耗3开拓燃料，使所有我方角色+1/+1。',
      onPlay: function (s, p) {
        if (!pay(s, p, 3, 'signpost:harmony')) return;
        for (const c of s.players[p].field) {
          if (E.getDef(c).type !== 'follower') continue;
          c.attack += 1; c.health += 1; c.maxHealth += 1;
        }
      }
    },
    {
      id: 'signpost_memory', token: true, name: '开拓路标·记忆', faction: 'star_train', type: 'spell', cost: 1,
      text: '消耗5开拓燃料使一个已攻击过的角色+1/+0并使其恢复所有攻击次数。',
      needChoice: function (s, p) {
        const ready = s.players[p].field.filter(function (c) {
          return c.attackedThisTurn && !c.stealth;
        });
        return {
          kind: 'target', count: 1,
          prompt: has(s, p, 5)
            ? '开拓路标·记忆：选择一个本回合已攻击过的我方角色'
            : '开拓路标·记忆：开拓燃料不足5点',
          from: function () {
            if (!has(s, p, 5)) return [];
            return ready.map(function (c) { return c.uid; });
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        if (!has(s, p, 5)) return;
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (!loc || loc.zone !== 'field' || !loc.card.attackedThisTurn) return;
        if (!pay(s, p, 5, 'signpost:memory')) return;
        loc.card.attack += 1;
        FX.refreshAttack(loc.card);
      }
    },
    {
      id: 'signpost_joy', token: true, name: '开拓路标·欢愉', faction: 'star_train', type: 'spell', cost: 1,
      text: '随机获得1～7点开拓燃料。',
      onPlay: function (s, p) {
        fuel(s, p, Math.floor(Math.random() * 7) + 1, 'signpost:joy');
      }
    },

    // -------------------------------------------------------------------------
    // 2. 开拓精神
    // -------------------------------------------------------------------------
    {
      id: 'spark_of_exploration', name: '开拓精神', faction: 'star_train', type: 'spell', cost: 2,
      text: '获得三点开拓燃料，抽一张牌。',
      onPlay: function (s, p) { fuel(s, p, 3, 'spark'); FX.draw(s, p, 1); }
    },

    // -------------------------------------------------------------------------
    // 3. 列车同行
    // -------------------------------------------------------------------------
    {
      id: 'train_together', name: '列车同行', faction: 'star_train', type: 'spell', cost: 4,
      text: '从牌组中抽出两张「无名客」角色卡。',
      onPlay: function (s, p) { FX.drawFromDeckByTrait(s, p, '无名客', 2); }
    },

    // -------------------------------------------------------------------------
    // 4. 丹恒 + 击云
    // -------------------------------------------------------------------------
    {
      id: 'dan_heng', name: '丹恒', faction: 'star_train', type: 'follower', cost: 2,
      attack: 2, health: 1, traits: ['无名客'], keywords: ['rush'],
      text: '突袭。打出效果：消耗1点开拓燃料，召唤「击云」。进阶效果：将一张「击云」加入手牌。',
      onEnterFromHand: function (s, p) {
        if (pay(s, p, 1, 'dan_heng:enter')) FX.summon(s, p, 'cloud_piercer', 1);
      },
      onAdvance: function (s, p) { FX.addToHand(s, p, 'cloud_piercer', 1); }
    },
    {
      id: 'cloud_piercer', token: true, name: '击云', faction: 'star_train', type: 'amulet', cost: 2, duration: 2,
      text: '持续2回合。退场时，将一张丹恒加入手牌。回合结束时，对敌方一个随机角色造成3点伤害。',
      onTurnEnd: function (s, p) { FX.damageRandomFollower(s, p, 3); },
      onExit: function (s, p) { FX.addToHand(s, p, 'dan_heng', 1); }
    },

    // -------------------------------------------------------------------------
    // 5. 三月七 + 六相冰
    // -------------------------------------------------------------------------
    {
      id: 'march_7th', name: '三月七', faction: 'star_train', type: 'follower', cost: 4,
      attack: 3, health: 2, traits: ['无名客'], advanceWithFuel: 4,
      text: '本卡可使用4开拓燃料进阶。打出效果：将一张「六相冰」加入手牌。进阶效果：将一张「六相冰」加入手牌，并使所有「六相冰」费用-1。',
      onEnterFromHand: function (s, p) { FX.addToHand(s, p, 'six_phase_ice', 1); },
      onAdvance: function (s, p) {
        FX.addToHand(s, p, 'six_phase_ice', 1);
        FX.reduceCostByDefId(s, p, 'six_phase_ice', 1);
      }
    },
    {
      id: 'six_phase_ice', token: true, name: '六相冰', faction: 'star_train', type: 'spell', cost: 4,
      text: '获得2护盾。对选择的一个敌方牌手或敌方角色造成3点伤害，若选择的是敌方角色，额外使其-1/-0。若开拓燃料大于4，消耗4点开拓燃料改为造成5点伤害。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField', allowLeader: true,
          prompt: '六相冰：选择一个敌人（角色或牌手）'
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        FX.gainShield(s, p, 2);
        let dmg = 3;
        // 「大于 4」即至少 5 点燃料
        if (has(s, p, 5) && pay(s, p, 4, 'six_phase_ice')) dmg = 5;
        if (ctx && ctx.pickedLeader) {
          FX.damageEnemyLeader(s, p, dmg);
        } else {
          FX.damageTarget(s, p, targetUid, dmg);
          const loc = E.findCard(s, targetUid);
          if (loc && loc.zone === 'field' && E.getDef(loc.card).type === 'follower') {
            loc.card.attack -= 1;   // -1/-0：只减攻击力，生命值不变
            E.cleanupDeaths(s);
          }
        }
      }
    },

    // -------------------------------------------------------------------------
    // 6. 姬子 + 轨道炮
    // -------------------------------------------------------------------------
    {
      id: 'himeko', name: '姬子', faction: 'star_train', type: 'follower', cost: 4,
      attack: 2, health: 3, traits: ['无名客'],
      text: '打出效果：若场上无「轨道炮」，消耗5开拓燃料，将「轨道炮」召唤至场上，反之则消耗3开拓燃料，对敌方牌手造成5点伤害。进阶效果：再次结算打出效果，并抽1张卡。',
      onEnterFromHand: function (s, p) { himekoEntrance(s, p); },
      onAdvance: function (s, p) { himekoEntrance(s, p); FX.draw(s, p, 1); }
    },
    {
      id: 'rail_cannon', token: true, name: '轨道炮', faction: 'star_train', type: 'amulet', cost: 5, duration: 3,
      text: '持续三回合。无名客角色入场时对敌方两个随机角色造成2点伤害。',
      onAllyEnter: function (s, p, ally) {
        if (!isNameless(ally)) return;
        FX.damageRandomFollower(s, p, 2);
        FX.damageRandomFollower(s, p, 2);
      }
    },

    // -------------------------------------------------------------------------
    // 7. 瓦尔特·杨
    // -------------------------------------------------------------------------
    {
      id: 'welt_yang', name: '瓦尔特·杨', faction: 'star_train', type: 'follower', cost: 5,
      attack: 0, health: 4, traits: ['无名客'],
      text: '打出效果：获得潜伏和噬血，随后消耗3开拓燃料自动进阶。在场时，每当有卡牌消耗开拓燃料时+1/+1。进阶时：获得3点开拓燃料，随后对所有敌方角色造成3点伤害。',
      onEnterFromHand: function (s, p, card) {
        card.stealth = true;
        if (card.keywords.indexOf('lifesteal') < 0) card.keywords.push('lifesteal');
        // 消耗 3 开拓燃料自动进阶：由引擎统一检查/扣除燃料。
        // 燃料不足时整个进阶不发动，也不触发「消耗开拓燃料时」的 +1/+1。
        FX.autoEvolve(s, p, card, 3);
      },
      onFuelSpentOnField: function (s, p, card) {
        card.attack += 1;
        card.health += 1;
        card.maxHealth += 1;
      },
      onEvolve: function (s, p) {
        fuel(s, p, 3, 'welt:advance');
        FX.damageAllEnemies(s, p, 3);
      }
    },

    // -------------------------------------------------------------------------
    // 8. 以开拓之志
    // -------------------------------------------------------------------------
    {
      id: 'will_of_exploration', name: '以开拓之志', faction: 'star_train', type: 'spell', cost: 7,
      text: '随机召唤三个不同的本次战斗已被击败的无名客角色，使其+1/+2并获得费用总和的开拓燃料。随后消耗10点开拓燃料，再使这些角色获得极速。',
      onPlay: function (s, p) {
        const summoned = FX.summonDefeatedNameless(s, p, 3, function (card) {
          card.attack += 1;
          card.health += 2;
          card.maxHealth += 2;
        });
        let totalCost = 0;
        for (const id of summoned) totalCost += (E.getDef({ defId: id }).cost || 0);
        if (totalCost > 0) fuel(s, p, totalCost, 'will:costSum');
        if (has(s, p, 10) && pay(s, p, 10, 'will:storm')) {
          for (const card of s.players[p].field) {
            if (summoned.indexOf(card.defId) >= 0 && card.keywords.indexOf('storm') < 0) {
              card.keywords.push('storm');
              card.canAttack = true;
            }
          }
        }
      }
    },

    // -------------------------------------------------------------------------
    // 9. 开拓之证
    // -------------------------------------------------------------------------
    {
      id: 'proof_of_exploration', name: '开拓之证', faction: 'star_train', type: 'amulet', cost: 5, duration: 2,
      fuelPay: 5,
      text: '可使用5点开拓燃料抵扣费用消耗，若使用本效果则持续时间延长一回合。打出效果：抽一张无名客卡。每回合开始时消耗2点开拓燃料，抽一张无名客卡并回复牌手2点血量。',
      onEnterFromHand: function (s, p, card) {
        // 只有真的用燃料抵扣了费用，才触发「持续时间延长一回合」；
        // 燃料不足时抵扣效果不发动，本卡仍可用能量正常打出。
        if (card.fuelPaid) card.duration += 1;
        FX.drawFromDeckByTrait(s, p, '无名客', 1);
      },
      onTurnStart: function (s, p, card) {
        if (!pay(s, p, 2, 'proof:turnStart')) return;
        FX.drawFromDeckByTrait(s, p, '无名客', 1);
        FX.healLeader(s, p, 2);
      }
    },

    // -------------------------------------------------------------------------
    // 10. 遥远地平线的长音
    // -------------------------------------------------------------------------
    {
      id: 'distant_horizon', name: '遥远地平线的长音', faction: 'star_train', type: 'spell', cost: 25,
      text: '抽2，恢复一次进阶次数并对敌方牌手造成10点伤害，对所有敌方角色造成5点伤害。消耗开拓燃料时，使在手牌的本卡减少对应数值的费用。',
      onFuelSpentInHand: function (s, p, card, amount) {
        card.costMod -= amount;
      },
      onPlay: function (s, p) {
        FX.draw(s, p, 2);
        FX.restoreEvolve(s, p);
        FX.damageEnemyLeader(s, p, 10);
        FX.damageAllEnemies(s, p, 5);
      }
    },

    // -------------------------------------------------------------------------
    // 11. 姬子·启行
    // -------------------------------------------------------------------------
    {
      id: 'himeko_departure', name: '姬子·启行', faction: 'star_train', type: 'follower', cost: 4,
      attack: 1, health: 1, traits: ['无名客'], freeAdvance: true,
      keywords: ['rush', 'untargetable'], untargetable: true,
      text: '突袭。不会被效果选中。本角色可以不消耗进阶次数进行进阶。进阶状态下，一回合一次，当我方无名客角色攻击后目标未被击败，则消耗x点开拓燃料额外对攻击目标造成x点伤害，x为姬子·启行的攻击力，若x大于目标的剩余血量，返还超出部分的开拓燃料。打出效果：获得4点开拓燃料。进阶效果：在开拓同行·裁决和开拓同行·歼破中选择一张加入手牌并使其费用减2。',
      onEnterFromHand: function (s, p) { fuel(s, p, 4, 'himeko_departure:enter'); },
      // 顺序必须和上面的选项文案一一对应
      advanceSpellOptions: ['joint_verdict', 'joint_crush'],
      needAdvanceChoice: function () {
        return {
          kind: 'option', count: 1,
          prompt: '姬子·启行进阶：在「开拓同行·裁决」和「开拓同行·歼破」中选择一张加入手牌（费用-2）',
          options: ['开拓同行·裁决（双目标伤害，见卡牌说明）', '开拓同行·歼破（强化一个姬子·启行）']
        };
      },
      onAdvance: function (s, p, card, targetUid, optionIdx) {
        const opts = E.getDef(card).advanceSpellOptions;
        const id = opts && opts[optionIdx || 0] ? opts[optionIdx || 0] : opts[0];
        FX.addToHand(s, p, id, 1, function (c) { c.costMod -= 2; });
      },
      onAllyAttack: function (s, p, card, attacker, defender, result) {
        if (!card.evolved) return;
        if (!isNameless(attacker)) return;
        if (card.attackTriggeredThisTurn) return;
        if (!defender || !result.targetAlive) return;
        const x = card.attack;
        if (!has(s, p, x)) return;
        // 燃料不足则整段追击不发动，也不消耗本回合的一次触发机会
        if (!pay(s, p, x, 'himeko_departure:followup')) return;
        card.attackTriggeredThisTurn = true;
        // 返还超出目标剩余血量的燃料：这是消耗结果的返还，排在消耗之后。
        const over = Math.max(0, x - defender.health);
        if (over > 0) fuel(s, p, Math.min(over, x), 'himeko_departure:refund');
        FX.damageTarget(s, p, defender.uid, x);
      }
    },
    {
      id: 'joint_crush', token: true, name: '开拓同行·歼破', faction: 'star_train', type: 'spell', cost: 2,
      text: '选择我方场上的一个姬子·启行，使其+1/+1，获得极速，并获得「在场时我方角色每进行两次攻击，对所有敌方角色造成3点伤害」。',
      needChoice: function (s, p) {
        return {
          kind: 'target', count: 1,
          prompt: '开拓同行·歼破：选择一个姬子·启行',
          from: function () {
            return s.players[p].field
              .filter(function (c) { return c.defId === 'himeko_departure' && !c.stealth; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (!loc || loc.player !== p || loc.zone !== 'field' || loc.card.defId !== 'himeko_departure') return;
        const h = loc.card;
        h.attack += 1; h.health += 1; h.maxHealth += 1;
        if (h.keywords.indexOf('storm') < 0) h.keywords.push('storm');
        h.canAttack = true;
        h.crushPassive = true;
        h.attackCountWhilePresent = 0;
      }
    },
    {
      id: 'joint_verdict', token: true, name: '开拓同行·裁决', faction: 'star_train', type: 'spell', cost: 4,
      text: '使场上所有角色+1/+1，无名客角色额外+1/+1。选择两个敌方角色，对其造成3点伤害。',
      needChoice: function () {
        return {
          // count=2 是上限，min=0 表示敌方角色不足两个时仍可打出（全体+1/+1 部分照常生效）
          kind: 'multi', count: 2, min: 0, from: 'enemyField',
          prompt: '开拓同行·裁决：选择至多两个敌方角色'
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        for (let i = 0; i < 2; i++) {
          const side = s.players[i];
          for (const c of side.field) {
            if (E.getDef(c).type !== 'follower') continue;
            c.attack += 1; c.health += 1; c.maxHealth += 1;
            if (isNameless(c)) { c.attack += 1; c.health += 1; c.maxHealth += 1; }
          }
        }
        const picked = (ctx && Array.isArray(ctx.targets)) ? ctx.targets : [];
        for (const uid of picked) {
          if (uid === null || uid === undefined) continue;
          FX.damageTarget(s, p, uid, 3);
        }
      }
    },

    // -------------------------------------------------------------------------
    // 12. 米沙 + 钟表把戏
    // -------------------------------------------------------------------------
    {
      id: 'misha', name: '米沙', faction: 'star_train', type: 'follower', cost: 1,
      attack: 0, health: 1, traits: ['无名客'], freeAdvance: true,
      text: '进阶时不消耗进阶次数。打出效果：获得一张「钟表把戏」。进阶效果：选择一个敌方角色，与其一起破坏，随后获得两张「钟表把戏」。',
      needAdvanceChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField',
          prompt: '米沙进阶：选择一个敌方角色与其一起破坏'
        };
      },
      onEnterFromHand: function (s, p) { FX.addToHand(s, p, 'clock_trick', 1); },
      onAdvance: function (s, p, card, targetUid) {
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (loc && loc.player !== p && loc.zone === 'field') {
          FX.mutualDestroy(s, p, card.uid, loc.card.uid);
        }
        FX.addToHand(s, p, 'clock_trick', 2);
      }
    },
    {
      id: 'clock_trick', token: true, name: '钟表把戏', faction: 'star_train', type: 'spell', cost: 0,
      text: '获得1点开拓燃料。随机一个敌方角色，使其-1/-1。',
      onPlay: function (s, p) {
        fuel(s, p, 1, 'clock_trick');
        const enemy = s.players[1 - p].field.filter(function (c) {
          return E.getDef(c).type === 'follower' && !c.stealth;
        });
        if (enemy.length === 0) return;
        const target = enemy[Math.floor(Math.random() * enemy.length)];
        target.attack -= 1;
        target.health -= 1;
        E.cleanupDeaths(s);
      }
    },

    // -------------------------------------------------------------------------
    // 翁法罗斯英雄纪 —— 星穹列车
    // -------------------------------------------------------------------------

    // 不朽的大地·丹恒：进场先把全队变守护，燃料够就补血加盾；
    // 进阶指定「同袍」，同袍一动手就全場喷 2 点。
    {
      id: 'dan_heng_earth', name: '不朽的大地·丹恒', faction: 'star_train', type: 'follower', cost: 5,
      attack: 5, health: 5, traits: ['泰坦'],
      text: '打出效果：使我方所有角色获得守护，随后消耗5开拓燃料，为牌手回复2点血量并施加5护盾。进阶效果：指定一个我方角色为「同袍」，「同袍」攻击时，若本牌在场，则对所有敌人造成2点伤害。',
      onEnterFromHand: function (s, p) {
        for (const c of s.players[p].field) {
          if (E.getDef(c).type !== 'follower') continue;
          if (c.keywords.indexOf('guard') < 0) c.keywords.push('guard');
        }
        if (pay(s, p, 5, 'danheng:earth')) {
          FX.healLeader(s, p, 2);
          FX.gainShield(s, p, 5);
        }
      },
      // 进阶要选一个我方角色当同袍：用通用目标选择
      needAdvanceChoice: function (s, p, card) {
        return {
          kind: 'target', count: 1,
          prompt: '不朽的大地·丹恒：指定一个我方角色为「同袍」',
          from: function () {
            return s.players[p].field
              .filter(function (c) { return E.getDef(c).type === 'follower' && c.uid !== card.uid; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onAdvance: function (s, p, card, targetUid) {
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (!loc || loc.player !== p || loc.zone !== 'field') return;
        loc.card.comradeOf = card.uid;
        E.emit(s, 'comrade', { player: p, uid: loc.card.uid, defId: loc.card.defId });
      },
      onAllyAttack: function (s, p, card, attacker) {
        if (!attacker || attacker.comradeOf !== card.uid) return;
        FX.damageAllEnemies(s, p, 2, true);
      }
    },

    // 智库：每回合白抽一张角色并打折，代价是烧燃料，燃料不够就打不了折。
    {
      id: 'think_tank', name: '智库', faction: 'star_train', type: 'amulet', cost: 4, duration: 3,
      text: '持续三回合。回合开始时抽取一张角色牌，并使其费用减半（向上取整）并消耗减少费用等量的开拓燃料。',
      onTurnStart: function (s, p) {
        const got = FX.drawFromDeckWhere(s, p, function (def) {
          return def.type === 'follower';
        }, 1, 'think_tank');
        if (!got) return;
        const cost = (E.getDef(got).cost || 0) + (got.costMod || 0);
        const after = Math.ceil(cost / 2);
        const cut = cost - after;
        if (cut <= 0) return;
        if (!pay(s, p, cut, 'think_tank')) return;
        got.costMod = (got.costMod || 0) - cut;
        E.emit(s, 'costReduce', {
          player: p, uid: got.uid, defId: got.defId,
          base: E.getDef(got).cost || 0, amount: cut,
          before: cost, after: after, reason: 'think_tank'
        });
      }
    },

    // 开拓强手棋：手牌里的无名客越多，燃料越多。
    {
      id: 'trailblaze_monopoly', name: '开拓强手棋', faction: 'star_train', type: 'spell', cost: 3,
      text: '获得x点开拓燃料，x为手牌中无名客数量的2倍。',
      onPlay: function (s, p) {
        const n = s.players[p].hand.filter(isNameless).length;
        if (n > 0) fuel(s, p, n * 2, 'monopoly');
      }
    },

    // 开拓力：燃料换费用，0 费法术，本质是费用调度。
    {
      id: 'trailblaze_power', name: '开拓力', faction: 'star_train', type: 'spell', cost: 0,
      text: '消耗4开拓燃料，回复2费用。',
      onPlay: function (s, p) {
        if (!pay(s, p, 4, 'trailblaze_power')) return;
        FX.gainEnergy(s, p, 2);
      }
    },

    // 拓星闪击：专抓 4 费角色，抓到姬子·启行还能再白拿一张。
    {
      id: 'star_flash', name: '拓星闪击', faction: 'star_train', type: 'spell', cost: 4,
      text: '抽取一张4费角色卡，使其费用-2，若其为姬子·启行，额外-2并使其+1/+1。',
      onPlay: function (s, p) {
        const got = FX.drawFromDeckWhere(s, p, function (def) {
          return def.type === 'follower' && (def.cost || 0) === 4;
        }, 1, 'star_flash');
        if (!got) return;
        got.costMod = (got.costMod || 0) - 2;
        if (got.defId === 'himeko_departure') {
          got.costMod -= 2;
          got.attack += 1;
          got.health += 1;
          got.maxHealth += 1;
        }
      }
    },

  ], 'star_train');
  // -------------------------------------------------------------------------
  function himekoEntrance(s, p) {
    const hasCannon = s.players[p].field.some(function (c) { return c.defId === 'rail_cannon'; });
    if (!hasCannon) {
      if (pay(s, p, 5, 'himeko:cannon')) FX.summon(s, p, 'rail_cannon', 1);
    } else {
      if (pay(s, p, 3, 'himeko:burst')) FX.damageEnemyLeader(s, p, 5);
    }
  }

  // 观察「歼破」被动：我方角色每进行两次攻击，对所有敌方角色造成 3 点伤害
  // 通过在 onAllyAttack 上挂额外观察者实现（在 joint_crush 里声明的 passive 标记）
  const originalOnAllyAttack = E.CARD_DEFS['joint_crush'].onPlay;
  E.CARD_DEFS['himeko_departure'].onAllyAttackObserver = true;

  // 40 张演示卡组：30 张星穹列车专属 + 10 张中立
  const STAR_TRAIN_DECK = [
    'trailblazer', 'trailblazer', 'misha',
    'misha', 'spark_of_exploration', 'spark_of_exploration',
    'dan_heng', 'dan_heng', 'march_7th',
    'march_7th', 'train_together', 'train_together',
    'himeko', 'himeko', 'himeko_departure',
    'himeko_departure', 'welt_yang', 'welt_yang',
    'proof_of_exploration', 'proof_of_exploration', 'will_of_exploration',
    'will_of_exploration', 'distant_horizon', 'distant_horizon',
    'neutral_scout', 'neutral_scout', 'neutral_bullet',
    'neutral_bullet', 'curio_good_cookie', 'curio_good_cookie',
    'curio_prism_dice', 'curio_prism_dice', 'curio_reveal_mirror',
    'curio_reveal_mirror', 'curio_dice_of_chaos', 'curio_dice_of_chaos',
    'dan_heng_earth', 'think_tank', 'trailblaze_monopoly',
    'curio_prism'
  ];

  root.STAR_TRAIN_DECK = STAR_TRAIN_DECK;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { deck: STAR_TRAIN_DECK };
  }
})(typeof window !== 'undefined' ? window : globalThis);
