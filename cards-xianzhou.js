/**
 * 仙舟联盟阵营卡表
 *
 * 阵营能力：有角色进入战场时，获得 1 协作。
 * 部分角色在达到协作条件时强化或获取收益；强回血与铺场。
 * 依赖 engine.js。
 */

(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function coop(s, p) { return s.players[p].cooperation; }
  function addCoop(s, p, n) { return FX.gainCooperation(s, p, n); }
  function find(s, uid) { return uid ? E.findCard(s, uid) : null; }

  E.registerCards([
    // -------------------------------------------------------------------------
    // 1. 云骑军，集结！
    // -------------------------------------------------------------------------
    {
      id: 'cloudriders_assemble', name: '云骑军，集结！', faction: 'xianzhou', type: 'spell', cost: 2,
      text: '召唤2个云骑军。',
      onPlay: function (s, p) { FX.summon(s, p, 'cloudrider', 2); }
    },
    {
      id: 'cloudrider', name: '云骑军', faction: 'xianzhou', type: 'follower', cost: 1,
      attack: 1, health: 1, keywords: ['rush'],
      text: '突袭。攻击时：若协作不低于5，回复牌手1点血量。',
      onAttack: function (s, p) {
        if (coop(s, p) >= 5) FX.healLeader(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 2. 云骑军骁卫·彦卿
    // -------------------------------------------------------------------------
    {
      id: 'yanqing', name: '云骑军骁卫·彦卿', faction: 'xianzhou', type: 'follower', cost: 3,
      attack: 3, health: 1, keywords: ['rush'],
      text: '突袭。打出效果：召唤1个云骑军。进阶效果：将一张「飞剑」加入手牌，若协作不少于10，额外加入一张「飞剑」，若不少于20，获得极速。',
      onEnterFromHand: function (s, p) { FX.summon(s, p, 'cloudrider', 1); },
      onAdvance: function (s, p, card) {
        FX.addToHand(s, p, 'flying_sword', 1);
        if (coop(s, p) >= 10) FX.addToHand(s, p, 'flying_sword', 1);
        if (coop(s, p) >= 20) {
          if (card.keywords.indexOf('storm') < 0) card.keywords.push('storm');
          card.canAttack = true;
        }
      }
    },
    {
      id: 'flying_sword', token: true, name: '飞剑', faction: 'xianzhou', type: 'spell', cost: 0,
      text: '对选定敌方角色或牌手造成1点，若协作不低于10，改为3点。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField', allowLeader: true,
          prompt: '飞剑：选择一个敌方角色或牌手'
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        const dmg = coop(s, p) >= 10 ? 3 : 1;
        if (ctx && ctx.pickedLeader) { FX.damageEnemyLeader(s, p, dmg); return; }
        const loc = find(s, targetUid);
        if (loc && loc.zone === 'field') FX.damageTarget(s, p, targetUid, dmg);
        else FX.damageEnemyLeader(s, p, dmg);
      }
    },

    // -------------------------------------------------------------------------
    // 3. 神策将军·景元 + 神君
    // -------------------------------------------------------------------------
    {
      id: 'jingyuan', name: '神策将军·景元', faction: 'xianzhou', type: 'follower', cost: 4,
      attack: 3, health: 3, traits: ['帝弓七天将', '云上五骁'],
      text: '打出效果：召唤2个云骑军，抽1张卡，使我方所有角色+1/+1。进阶效果：召唤一个「神君」并使其+x/+0，x为协作数。',
      onEnterFromHand: function (s, p) {
        FX.summon(s, p, 'cloudrider', 2);
        FX.draw(s, p, 1);
        for (const c of s.players[p].field) {
          if (E.getDef(c).type !== 'follower') continue;
          c.attack += 1; c.health += 1; c.maxHealth += 1;
        }
      },
      onAdvance: function (s, p) {
        const x = coop(s, p);
        FX.summon(s, p, 'shenjun', 1, false, function (card) {
          card.attack += x;
        });
      }
    },
    {
      id: 'shenjun', token: true, name: '神君', faction: 'xianzhou', type: 'follower', cost: 10,
      attack: 0, health: 1, traits: ['召唤物', '威灵'],
      text: '回合结束时消失，对所有敌方角色和敌方牌手分配x点伤害，x为本牌的攻击力。',
      onTurnEnd: function (s, p, card) {
        const x = card.attack;
        FX.distributeDamage(s, p, x, true);
        FX.destroy(s, p, card.uid);
      }
    },

    // -------------------------------------------------------------------------
    // 4. 云骑军新秀·素裳 + 轩辕剑斩
    // -------------------------------------------------------------------------
    {
      id: 'sushang', name: '云骑军新秀·素裳', faction: 'xianzhou', type: 'follower', cost: 2,
      attack: 2, health: 3, keywords: ['rush'],
      text: '突袭。打出效果：协作加1。攻击时：协作加1。进阶效果：将一张「轩辕剑斩」加入手牌。',
      onEnterFromHand: function (s, p) { addCoop(s, p, 1); },
      onAttack: function (s, p) { addCoop(s, p, 1); },
      onAdvance: function (s, p) { FX.addToHand(s, p, 'xuanyuan_slash', 1); }
    },
    {
      id: 'xuanyuan_slash', token: true, name: '轩辕剑斩', faction: 'xianzhou', type: 'spell', cost: 3,
      text: '选择一个敌方角色，对其造成3点伤害，若击杀，则对另一个随机敌方角色造成5点伤害。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField',
          prompt: '轩辕剑斩：选择一个敌方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        const before = loc.card.health;
        FX.damageTarget(s, p, targetUid, 3);
        const killed = before > 0 && (loc.card.health <= 0 || E.findCard(s, targetUid) === null);
        if (killed) FX.damageRandomFollower(s, p, 5);
      }
    },

    // -------------------------------------------------------------------------
    // 5. 天击将军·飞霄 + 飞黄
    // -------------------------------------------------------------------------
    {
      id: 'feixiao', name: '天击将军·飞霄', faction: 'xianzhou', type: 'follower', cost: 4,
      attack: 2, health: 4, traits: ['帝弓七天将'], keywords: ['storm'],
      text: '极速。在场时，若我方角色攻击，则协作加1，并使本卡牌+1/+0且受到1点伤害。打出效果：召唤2个云骑军。进阶效果：协作不低于12时召唤一个「飞黄」。',
      onEnterFromHand: function (s, p) { FX.summon(s, p, 'cloudrider', 2); },
      onAdvance: function (s, p, card) {
        if (coop(s, p) >= 12) FX.summon(s, p, 'feihuang', 1);
      },
      onAllyAttack: function (s, p, card) {
        addCoop(s, p, 1);
        card.attack += 1;
        FX.selfDamage(s, p, card, 1);
      }
    },
    {
      id: 'feihuang', token: true, name: '飞黄', faction: 'xianzhou', type: 'follower', cost: 5,
      attack: 5, health: 1, traits: ['召唤物', '威灵'],
      ignoreGuard: true,
      keywords: ['storm', 'lifesteal'],
      text: '极速，嗜血。可无视守护攻击。'
    },

    // -------------------------------------------------------------------------
    // 6. 丰饶的诅咒
    // -------------------------------------------------------------------------
    {
      id: 'abundance_curse', name: '丰饶的诅咒', faction: 'xianzhou', type: 'spell', cost: 3,
      text: '回复我方牌手5点血量。使我方所有角色+0/+2。',
      onPlay: function (s, p) {
        FX.healLeader(s, p, 5);
        for (const c of s.players[p].field) {
          if (E.getDef(c).type !== 'follower') continue;
          c.health += 2; c.maxHealth += 2;
        }
      }
    },

    // -------------------------------------------------------------------------
    // 7. 焰轮八叶·云璃
    // -------------------------------------------------------------------------
    {
      id: 'yunli', name: '焰轮八叶·云璃', faction: 'xianzhou', type: 'follower', cost: 3,
      attack: 1, health: 3, effectProof: true, keywords: ['guard'],
      text: '守护。不会被效果消失。受击时，对攻击者造成2点伤害，若攻击者已死亡，则改为对随机敌人造成2点伤害。进阶时：选择手牌中的一张角色牌，使其+1/+0，若协作不低于8，改为+1/+1。',
      onHit: function (s, p, card, attacker) {
        if (attacker && E.findCard(s, attacker.uid)) {
          FX.damageTarget(s, p, attacker.uid, 2);
        } else {
          FX.damageRandomEnemy(s, p, 2);
        }
      },
      needAdvanceChoice: function (s, p) {
        return {
          kind: 'target', count: 1,
          prompt: '云璃进阶：选择手牌中的一张角色牌（+1/+0，协作≥8 时改为 +1/+1）',
          from: function (st, pl) {
            return st.players[pl].hand
              .filter(function (c) { return E.getDef(c).type === 'follower'; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onEvolve: function (s, p, card, targetUid) {
        const boostAtk = 1;
        const boostHp = coop(s, p) >= 8 ? 1 : 0;
        const loc = find(s, targetUid);
        if (!loc || loc.zone !== 'hand') return;
        loc.card.attack += boostAtk;
        loc.card.health += boostHp;
        loc.card.maxHealth += boostHp;
      }
    },

    // -------------------------------------------------------------------------
    // 8. 饮月龙尊·丹恒 + 云吟术
    // -------------------------------------------------------------------------
    {
      id: 'dan_heng_imbibitor', name: '饮月龙尊·丹恒', faction: 'xianzhou', type: 'follower', cost: 5,
      attack: 4, health: 6, traits: ['龙尊', '云上五骁'], keywords: ['rush'],
      text: '突袭。在场时，使用「云吟术」时额外生效一次。打出效果：将2张云吟术加入手牌。进阶效果：使手牌中所有「云吟术」减少2费。',
      onEnterFromHand: function (s, p) { FX.addToHand(s, p, 'cloud_melody', 2); },
      onAdvance: function (s, p) { FX.reduceCostByDefId(s, p, 'cloud_melody', 2); },
      onSpellExtra: function (s, p, card, spell) { return spell.defId === 'cloud_melody'; }
    },
    {
      id: 'cloud_melody', name: '云吟术', faction: 'xianzhou', type: 'spell', cost: 2,
      text: '选择一个敌方角色，对其造成3点伤害并使牌手回复2点血量。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField',
          prompt: '云吟术：选择一个敌方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        FX.damageTarget(s, p, targetUid, 3);
        FX.healLeader(s, p, 2);
      }
    },

    // -------------------------------------------------------------------------
    // 9. 无罅飞光·镜流 + 转魄
    // -------------------------------------------------------------------------
    {
      id: 'jingliu', name: '无罅飞光·镜流', faction: 'xianzhou', type: 'follower', cost: 6,
      attack: 3, health: 3, traits: ['剑首', '云上五骁'], keywords: ['rush'],
      text: '突袭。入场时：若协作不低于10，攻击力提高2。攻击时，消耗2点牌手血量，本回合攻击力+2。进阶效果：将一张「转魄」加入手牌。',
      onEnter: function (s, p, card) {
        if (coop(s, p) >= 10) card.attack += 2;
      },
      onAttack: function (s, p, card) {
        s.players[p].leaderHp -= 2;
        FX.tempAttack(card, 2);
      },
      onAdvance: function (s, p) { FX.addToHand(s, p, 'zhuanpo', 1); }
    },
    {
      id: 'zhuanpo', token: true, name: '转魄', faction: 'xianzhou', type: 'spell', cost: 2,
      text: '选择我方场上的一个无罅飞光·镜流，使其获得极速和「攻击敌方牌手时，对敌方牌手造成2点伤害」。',
      needChoice: function (s, p) {
        return {
          kind: 'target', count: 1,
          prompt: '转魄：选择一个无罅飞光·镜流',
          from: function () {
            return s.players[p].field
              .filter(function (c) { return c.defId === 'jingliu' && !c.stealth; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (!loc || loc.zone !== 'field' || loc.card.defId !== 'jingliu') return;
        if (loc.card.keywords.indexOf('storm') < 0) loc.card.keywords.push('storm');
        loc.card.canAttack = true;
        loc.card.leaderBonusDamage = 2;
      }
    },

    // -------------------------------------------------------------------------
    // 10. 全军听令！
    // -------------------------------------------------------------------------
    {
      id: 'all_units_obey', name: '全军听令！', faction: 'xianzhou', type: 'spell', cost: 6,
      text: '召唤3个云骑军，随后使场上所有云骑军+1/+1并获得极速。',
      onPlay: function (s, p) {
        FX.summon(s, p, 'cloudrider', 3);
        for (const c of s.players[p].field) {
          if (c.defId === 'cloudrider') {
            c.attack += 1; c.health += 1; c.maxHealth += 1;
            if (c.keywords.indexOf('storm') < 0) c.keywords.push('storm');
            c.canAttack = true;
          }
        }
      }
    },

    // -------------------------------------------------------------------------
    // 11. 翁法罗斯英雄纪 —— 泰坦
    // -------------------------------------------------------------------------
    {
      id: 'wang_qi', token: true, name: '王棋', faction: 'xianzhou', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['召唤物'], keywords: ['rush'],
      text: '突袭。退场时：抽一张牌并回复1点费用。',
      onExit: function (s, p) {
        FX.draw(s, p, 1);
        FX.gainEnergy(s, p, 1);
      }
    },
    {
      id: 'char_titan_ceridra', name: '征服的凯撒·刻律德菈', faction: 'xianzhou', type: 'follower', cost: 2,
      attack: 1, health: 1, traits: ['泰坦'],
      noEvolve: true,
      text: '常态无法进阶。打出效果：若协作不低于10，自动进阶，并将一张「王棋」加入手牌。进阶时：召唤一张「王棋」，抽取一张不高于2费的角色牌，并使其获得「一回合可以攻击2次」。',
      onEnterFromHand: function (s, p, card) {
        if (coop(s, p) < 10) return;
        if (!FX.autoEvolve(s, p, card)) return;
        FX.addToHand(s, p, 'wang_qi', 1);
      },
      onEvolve: function (s, p, card) {
        FX.summon(s, p, 'wang_qi', 1);
        const got = FX.drawFromDeckWhere(s, p, function (def) {
          return def.type === 'follower' && (def.cost || 0) <= 2;
        }, 1, 'titan');
        if (got) got.extraAttacks = (got.extraAttacks || 0) + 1;
      }
    },
    {
      id: 'char_titan_heserion', name: '锐利的剑旗·海瑟音', faction: 'xianzhou', type: 'follower', cost: 2, dot: true,
      attack: 1, health: 1, traits: ['泰坦'], keywords: ['rush', 'lifesteal'],
      text: '突袭。噬血。由于其他卡牌效果加入手牌时，+1/+1。打出效果：使所有敌方角色附加1层裂伤；若协作不低于10，再+1/+1。进阶效果：抽取一张2费角色卡，若其为征服的凯撒·刻律德菈，本牌获得极速。',
      onAddedToHand: function (s, p, card) {
        card.attack += 1;
        card.health += 1;
        card.maxHealth += 1;
      },
      onEnterFromHand: function (s, p, card) {
        FX.withNegativeStatusBatch(s, function () {
          s.players[1 - p].field.slice().forEach(function (c) {
            if (E.getDef(c).type === 'follower') FX.grantWound(s, p, c.uid, 1);
          });
        });
        if (coop(s, p) >= 10) {
          card.attack += 1;
          card.health += 1;
          card.maxHealth += 1;
        }
      },
      onAdvance: function (s, p, card) {
        const got = FX.drawFromDeckWhere(s, p, function (def) {
          return def.type === 'follower' && (def.cost || 0) === 2;
        }, 1, 'titan');
        if (got && got.defId === 'char_titan_ceridra') {
          if (card.keywords.indexOf('storm') < 0) card.keywords.push('storm');
          card.canAttack = true;
        }
      }
    },
    {
      id: 'titan_fire_chess', name: '王火铸棋', faction: 'xianzhou', type: 'spell', cost: 4,
      text: '选择一个敌方场上的角色，使其消失；随后将1张「王棋」加入手牌。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, allowLeader: false, from: 'enemyField',
          prompt: '王火铸棋：选择一个敌方角色，使其消失'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        if (!targetUid) return;
        if (FX.vanishCard(s, p, targetUid)) FX.addToHand(s, p, 'wang_qi', 1);
      }
    },
    {
      id: 'titan_joy_of_fish', name: '游鱼之乐', faction: 'xianzhou', type: 'spell', cost: 3,
      text: '选择我方场上一个角色，使其+1/+1；若协作不低于x，则使其进阶（x = 该角色的原始费用×2）。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, allowLeader: false, from: 'allyField',
          prompt: '游鱼之乐：选择一个我方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        if (!targetUid) return;
        const loc = find(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        const t = loc.card;
        const need = (E.getDef(t).cost || 0) * 2;
        t.attack += 1;
        t.health += 1;
        t.maxHealth += 1;
        E.emit(s, 'buff', { player: p, uid: t.uid, attack: t.attack, health: t.health });
        if (coop(s, p) >= need) FX.autoEvolve(s, p, t);
      }
    },
    {
      id: 'titan_clear_wind', name: '清风伴曳石', faction: 'xianzhou', type: 'spell', cost: 5,
      text: '抽取2张2费角色卡，并使其费用-1。',
      onPlay: function (s, p) {
        for (let i = 0; i < 2; i++) {
          const got = FX.drawFromDeckWhere(s, p, function (def) {
            return def.type === 'follower' && (def.cost || 0) === 2;
          }, 1, 'titan');
          if (!got) break;
          const before = E.effectiveCost(got, p);
          got.costMod -= 1;
          E.emit(s, 'costReduce', {
            player: p, uid: got.uid, defId: got.defId,
            base: E.getDef(got).cost || 0, amount: 1,
            before: before, after: E.effectiveCost(got, p), reason: 'titan'
          });
        }
      }
    },

  ], 'xianzhou');

  // 40 张演示卡组
  const XIANZHOU_DECK = [
    'cloudrider', 'cloudrider', 'cloudriders_assemble',
    'cloudriders_assemble', 'sushang', 'sushang',
    'cloud_melody', 'cloud_melody', 'yanqing',
    'yanqing', 'abundance_curse', 'abundance_curse',
    'yunli', 'yunli', 'jingyuan',
    'jingyuan', 'feixiao', 'feixiao',
    'dan_heng_imbibitor', 'dan_heng_imbibitor', 'jingliu',
    'jingliu', 'all_units_obey', 'all_units_obey',
    // 翁法罗斯英雄纪：协作铺场线
    'char_titan_ceridra', 'char_titan_ceridra',
    'char_titan_heserion', 'titan_fire_chess',
    'titan_joy_of_fish', 'titan_clear_wind',
    'neutral_scout', 'neutral_scout', 'neutral_bullet',
    'neutral_bullet', 'curio_good_cookie', 'curio_good_cookie',
    'curio_prism_dice', 'curio_prism_dice', 'curio_prism',
    'curio_prism'
  ];

  root.XIANZHOU_DECK = XIANZHOU_DECK;
  if (typeof module !== 'undefined' && module.exports) module.exports = { deck: XIANZHOU_DECK };
})(typeof window !== 'undefined' ? window : globalThis);
