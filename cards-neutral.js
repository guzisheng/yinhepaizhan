/**
 * 中立卡表（20 张）
 *
 * 取材：差分宇宙的「奇物」。奇物是谁捡到都能用的通用物件，在设定上不隶属任何势力，
 * 因此是真正的中立卡，而不是某个派系的卡。
 *
 * 中立角色卡的处理：人一定有归属，所以中立角色不用人，而用奇物表里的机械造物
 * （真实机兵 / 虚构机兵 / 绑架机器人）—— 它们是物件，不属于任何势力。
 *
 * 奇物名与原始效果（可在奇物一览核对）：
 *  好运饼干 / 银河大乐透 / 闪耀的偏方三八面骰 / 神启石镜 / 万象无常骰 / 丰裕滚石
 *  永不停嘴的羊皮卷 / 换境桂冠 / 时空棱镜 / 水上书
 *  博士之袍 / 不眠鸱鸮 / 真实机兵 / 虚构机兵 / 绑架机器人
 *
 * 负面奇物（有代价的收益）取材自差分宇宙的负面奇物：
 *  麦高芬 / 强者竞技 / 绝对失败处方 / 捕梦网 / 破碎咕咕钟
 *  它们在星铁里本就是「拿收益换沉重代价」的物件，棋牌化后统一标为「负面奇物」。
 *  定价原则见卡表内「五、负面奇物」段落的注释：代价不缩水，纯收益压到同费普通卡附近。
 *
 * 机制上只用六阵营共享的四层：费用 / 手牌 / 牌组、进阶次数、场面、触电与灼烧，
 * 不触碰任何阵营专属资源。
 */

(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function shuffleChosenHand(s, p, prompt, next) {
    FX.requestHandChoice(s, p, {
      count: 1, min: 1, prompt: prompt,
      onResolve: function (picked) {
        if (!picked || picked.length === 0) return;
        picked.forEach(function (c) { FX.shuffleIntoDeck(s, c.uid); });
        if (next) next();
      }
    });
  }

  // 降费时把「降费前 / 降费后」一起写进事件，UI 才能解释
  // 「为什么敌方 3 费打出了 6 费牌」这类看起来像作弊的情况。
  function reduceHandCost(s, p, card, amount, reason) {
    const before = E.effectiveCost(card, p);
    card.costMod -= amount;
    const after = E.effectiveCost(card, p);
    const def = E.getDef(card);
    E.emit(s, 'costReduce', {
      player: p, uid: card.uid, defId: card.defId,
      name: def.name, base: def.cost || 0,
      amount: amount, before: before, after: after, reason: reason
    });
  }

  // ---- 负面奇物共用工具：代价与收益都走同一套公开 FX / 事件 ----
  function hurtSelfLeader(s, p, n) {
    FX.damage(s, p, p, null, n);
  }
  function hurtBothLeaders(s, p, n) {
    hurtSelfLeader(s, p, n);
    FX.damage(s, p, 1 - p, null, n);
  }
  function damageAllFollowers(s, p, n) {
    [0, 1].forEach(function (side) {
      s.players[side].field.slice().forEach(function (c) {
        if (E.getDef(c).type === 'follower') FX.damage(s, p, side, c, n);
      });
    });
  }
  function randomDestroyFollower(s, p, side) {
    const targets = s.players[side].field.filter(function (c) {
      return E.getDef(c).type === 'follower' && !c.effectProof;
    });
    if (targets.length === 0) return false;
    return FX.destroy(s, p, targets[Math.floor(Math.random() * targets.length)].uid);
  }
  function randomEnemyHandToDeck(s, p) {
    const hand = s.players[1 - p].hand;
    if (hand.length === 0) return false;
    const c = hand.splice(Math.floor(Math.random() * hand.length), 1)[0];
    s.players[1 - p].deck.push(c);
    E.emit(s, 'kidnap', { player: p, uid: c.uid, defId: c.defId });
    return true;
  }
  function discardRandomHand(s, p) {
    const hand = s.players[p].hand;
    if (hand.length === 0) return false;
    const c = hand.splice(Math.floor(Math.random() * hand.length), 1)[0];
    s.players[p].graveyard.push(c);
    E.emit(s, 'discard', { player: p, uid: c.uid, defId: c.defId, reason: 'curio' });
    return true;
  }
  function loseEvolve(s, p, n) {
    const side = s.players[p];
    const before = side.evolveLeft;
    side.evolveLeft = Math.max(0, before - n);
    if (side.evolveLeft !== before) {
      E.emit(s, 'evolveLost', { player: p, amount: before - side.evolveLeft, left: side.evolveLeft });
    }
  }
  function countSameName(s, p, defId) {
    return s.players[p].field.filter(function (c) { return c.defId === defId; }).length;
  }

  E.registerCards([
    // -------------------------------------------------------------------------
    // 基础中立填充卡（各职业牌组公用的 1 费曲线）
    // -------------------------------------------------------------------------
    {
      id: 'neutral_scout',
      name: '星际和平公司职员',
      type: 'follower',
      cost: 1,
      attack: 1,
      health: 1,
      text: '入场时，将一张手牌洗回牌库，抽一张牌。',
      onEnter: function (s, p) {
        shuffleChosenHand(s, p, '星际和平公司职员：选择一张手牌洗回牌库', function () {
          FX.draw(s, p, 1);
        });
      }
    },
    {
      id: 'neutral_bullet',
      name: '虚数弹丸',
      type: 'spell',
      cost: 1,
      text: '对一个敌方角色或敌方牌手造成 1 点伤害。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, allowLeader: true,
          prompt: '虚数弹丸：选择一个敌方角色或敌方牌手',
          from: 'enemyField'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        if (targetUid) FX.damageTarget(s, p, targetUid, 1);
        else FX.damageEnemyLeader(s, p, 1);
      }
    },


    // -------------------------------------------------------------------------
    // 一、牌组与手牌（5）
    // -------------------------------------------------------------------------
    {
      id: 'curio_good_cookie', name: '好运饼干', faction: 'neutral', type: 'spell', cost: 1,
      traits: ['奇物'],
      text: '恢复牌手 2 点生命，抽一张牌。',
      onPlay: function (s, p) {
        FX.healLeader(s, p, 2);
        FX.draw(s, p, 1);
      }
    },
    {
      id: 'curio_galactic_lottery', name: '银河大乐透', faction: 'neutral', type: 'spell', cost: 2,
      traits: ['奇物'],
      text: '抽一张牌。然后随机获得一项：你手牌中随机一张牌的费用 -2；或再抽一张牌；或恢复牌手 4 点生命。',
      onPlay: function (s, p) {
        FX.draw(s, p, 1);
        const hand = s.players[p].hand;
        const roll = Math.floor(Math.random() * 3);
        if (roll === 0 && hand.length > 0) {
          const pick = hand[Math.floor(Math.random() * hand.length)];
          reduceHandCost(s, p, pick, 2, 'lottery');
        } else if (roll === 1) {
          FX.draw(s, p, 1);
        } else {
          FX.healLeader(s, p, 4);
        }
      }
    },
    {
      id: 'curio_prism_dice', name: '闪耀的偏方三八面骰', faction: 'neutral', type: 'spell', cost: 2,
      traits: ['奇物'],
      text: '选择一张手牌，使其原始费用 -2（最低 0）；若其为角色，额外使其获得 +1/+1。',
      needChoice: function (s, p) {
        return {
          kind: 'target', count: 1, min: 0,
          prompt: '闪耀的偏方三八面骰：选择一张手牌（费用 -2，角色额外 +1/+1）',
          from: 'hand'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = targetUid ? E.findCard(s, targetUid) : null;
        if (!loc || loc.zone !== 'hand') return;
        reduceHandCost(s, p, loc.card, 2, 'prism_dice');
        if (E.getDef(loc.card).type === 'follower') {
          loc.card.attack += 1;
          loc.card.health += 1;
          loc.card.maxHealth += 1;
          E.emit(s, 'buff', {
            player: p, uid: loc.card.uid,
            attack: loc.card.attack, health: loc.card.health
          });
        }
      }
    },
    {
      id: 'curio_reveal_mirror', name: '神启石镜', faction: 'neutral', type: 'spell', cost: 1,
      traits: ['奇物'],
      text: '查看你牌组顶部的 3 张牌，将其中 1 张加入手牌，其余置于牌组底部。',
      onPlay: function (s, p) {
        FX.pickFromTop(s, p, 3, { source: '神启石镜', prompt: '神启石镜：从牌组顶的 3 张里选 1 张加入手牌' });
      }
    },

    // -------------------------------------------------------------------------
    // 二、场面与伤害（4）
    // -------------------------------------------------------------------------
    {
      id: 'curio_dice_of_chaos', name: '万象无常骰', faction: 'neutral', type: 'spell', cost: 3,
      traits: ['奇物'],
      text: '掷一次骰子（1~6）：对敌方所有角色造成「点数÷2，向上取整」点伤害，并对敌方牌手造成「点数÷2，向下取整」点伤害。',
      onPlay: function (s, p) {
        const roll = 1 + Math.floor(Math.random() * 6);
        const aoe = Math.ceil(roll / 2);
        const face = Math.floor(roll / 2);
        E.emit(s, 'diceRoll', { player: p, roll: roll });
        FX.damageAllEnemies(s, p, aoe);
        if (face > 0) FX.damageEnemyLeader(s, p, face);
      }
    },
    {
      id: 'curio_parchment', name: '永不停嘴的羊皮卷', faction: 'neutral', type: 'spell', cost: 4,
      traits: ['奇物'],
      text: '对所有敌方角色造成 3 点伤害。每有一个角色因此退场，抽一张牌。',
      onPlay: function (s, p) {
        const enemy = s.players[1 - p];
        const before = enemy.field.length;
        for (const c of enemy.field.slice()) {
          if (E.getDef(c).type === 'follower') FX.damageTarget(s, p, c.uid, 3);
        }
        const kills = before - s.players[1 - p].field.length;
        if (kills > 0) FX.draw(s, p, kills);
      }
    },
    {
      id: 'curio_prism', name: '时空棱镜', faction: 'neutral', type: 'amulet', cost: 2, duration: 3,
      traits: ['奇物'],
      text: '持续3回合。打出效果：我方所有角色 +1/+1。每回合开始时，随机一个我方角色 +1/+1。',
      onEnterFromHand: function (s, p) {
        for (const c of s.players[p].field) {
          if (c.uid === undefined) continue;
          if (E.getDef(c).type !== 'follower') continue;
          c.attack += 1;
          c.health += 1;
          c.maxHealth += 1;
        }
        E.emit(s, 'buffAll', { player: p });
      },
      onTurnStart: function (s, p) {
        const mine = s.players[p].field.filter(function (c) { return E.getDef(c).type === 'follower'; });
        if (mine.length === 0) return;
        const t = mine[Math.floor(Math.random() * mine.length)];
        t.attack += 1;
        t.health += 1;
        t.maxHealth += 1;
        E.emit(s, 'buff', { player: p, uid: t.uid, attack: t.attack, health: t.health });
      }
    },

    // -------------------------------------------------------------------------
    // 三、续航与免死（3）
    // -------------------------------------------------------------------------
    {
      id: 'curio_bountiful_rock', name: '丰裕滚石', faction: 'neutral', type: 'spell', cost: 3,
      traits: ['奇物'],
      text: '恢复 1 点进阶次数，抽一张牌。',
      onPlay: function (s, p) {
        FX.restoreEvolve(s, p);
        FX.draw(s, p, 1);
      }
    },
    {
      id: 'curio_crown', name: '换境桂冠', faction: 'neutral', type: 'amulet', cost: 3, duration: 3,
      traits: ['奇物'],
      text: '持续3回合。我方牌手将要受到致命伤害时，本卡破坏并免除此次伤害。退场效果：恢复5点血量。',
      preventLeaderLethal: true,
      onLeave: function (s, p) { FX.healLeader(s, p, 5); }
    },
    {
      id: 'curio_water_book', name: '水上书', faction: 'neutral', type: 'amulet', cost: 4, duration: 3,
      traits: ['奇物'],
      text: '持续3回合。打出效果：恢复牌手 4 点生命，抽一张牌。每回合结束时，恢复牌手 2 点生命。',
      onEnterFromHand: function (s, p) {
        FX.healLeader(s, p, 4);
        FX.draw(s, p, 1);
      },
      onTurnEnd: function (s, p) { FX.healLeader(s, p, 2); }
    },

    // -------------------------------------------------------------------------
    // 四、机械造物（4）—— 中立角色，不隶属任何势力
    // -------------------------------------------------------------------------
    {
      id: 'curio_doctor_robe', name: '博士之袍', faction: 'neutral', type: 'amulet', cost: 1, duration: 5,
      traits: ['奇物'],
      text: '持续5回合。我方场上有角色入场时，本卡持续时间-1回合。退场效果：抽两张牌。',
      onAllyEnter: function (s, p, entering, self) {
        if (!self || !(self.duration > 0)) return;
        self.duration -= 1;
        E.emit(s, 'durationReduce', { player: p, uid: self.uid, defId: self.defId, left: self.duration });
        if (self.duration <= 0) E.leaveField(s, p, self, 'expired');
      },
      onLeave: function (s, p) { FX.draw(s, p, 2); }
    },
    {
      id: 'curio_owl', name: '不眠鸱鸮', faction: 'neutral', type: 'follower', cost: 4,
      traits: ['奇物'],
      attack: 3, health: 5, keywords: ['guard'],
      text: '守护。被攻击时抽一张牌（每回合至多一次）。',
      onHit: function (s, p, card) {
        if (card.owlTurn === s.turn) return;
        card.owlTurn = s.turn;
        FX.draw(s, p, 1);
      }
    },
    {
      id: 'curio_true_mech', name: '真实机兵', faction: 'neutral', type: 'follower', cost: 5,
      traits: ['奇物'],
      attack: 5, health: 5,
      text: '打出效果：若我方场上还有其他角色，本角色获得突击。',
      onEnterFromHand: function (s, p, card) {
        const others = s.players[p].field.filter(function (c) {
          return c.uid !== card.uid && E.getDef(c).type === 'follower';
        });
        if (others.length === 0) return;
        if (card.keywords.indexOf('rush') < 0) card.keywords.push('rush');
        card.canAttack = true;
      }
    },
    {
      id: 'curio_fake_mech', name: '虚构机兵', faction: 'neutral', type: 'follower', cost: 4,
      traits: ['奇物'],
      attack: 3, health: 4,
      text: '打出效果：随机复制一张你手牌中的角色卡，复制品获得 +1/+1 且费用 -1。',
      onEnterFromHand: function (s, p) {
        const roles = s.players[p].hand.filter(function (c) { return E.getDef(c).type === 'follower'; });
        if (roles.length === 0) return;
        const src = roles[Math.floor(Math.random() * roles.length)];
        FX.copyToHand(s, p, src.defId, function (c) {
          c.costMod -= 1;
          c.attack += 1;
          c.health += 1;
          c.maxHealth += 1;
        });
      }
    },
    {
      id: 'curio_kidnap_bot', name: '绑架机器人', faction: 'neutral', type: 'follower', cost: 3,
      traits: ['奇物'],
      attack: 2, health: 3,
      text: '打出效果：随机将一张敌方手牌洗回其牌组，然后抽一张牌。',
      onEnterFromHand: function (s, p) {
        const hand = s.players[1 - p].hand;
        if (hand.length > 0) {
          const idx = Math.floor(Math.random() * hand.length);
          const c = hand.splice(idx, 1)[0];
          s.players[1 - p].deck.push(c);
          E.emit(s, 'kidnap', { player: p, uid: c.uid, defId: c.defId });
        }
        FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 五、负面奇物（5）—— 有代价的收益
    //
    // 平衡线：负面奇物必须是「先付代价、才拿到略微超标一点的收益」，而不是
    // 「代价可以忽略、收益白拿」。所以每一张都按下面两条约束收敛：
    //   1. 代价（自伤 / 破坏自家角色 / 弃牌 / 升费 / 失去进阶）一律不动；
    //   2. 纯收益（抽牌、能量、打脸伤害）压到与同费普通卡接近的水平，
    //      超额部分只体现在「一次性爆发」，不体现在「持续滚雪球」。
    // -------------------------------------------------------------------------
    {
      id: 'curio_negative_macguffin', name: '麦高芬', faction: 'neutral', type: 'spell', cost: 3,
      traits: ['负面奇物'],
      text: '打出效果：随机破坏一个敌方角色和一个我方角色，对敌方牌手造成4点伤害，我方牌手受到3点伤害，抽2张牌。',
      onPlay: function (s, p) {
        randomDestroyFollower(s, p, 1 - p);
        randomDestroyFollower(s, p, p);
        FX.damageEnemyLeader(s, p, 4);
        hurtSelfLeader(s, p, 3);
        FX.draw(s, p, 2);
      }
    },
    {
      id: 'curio_negative_strong_arena', name: '强者竞技', faction: 'neutral', type: 'amulet', cost: 4, duration: 2,
      traits: ['负面奇物'],
      text: '持续2回合。打出效果：对所有角色造成2点伤害，双方牌手各受到2点伤害，抽2张牌并获得2点能量。每回合开始时：对所有角色造成2点伤害，双方牌手各受到2点伤害。',
      onEnterFromHand: function (s, p) {
        damageAllFollowers(s, p, 2);
        hurtBothLeaders(s, p, 2);
        FX.draw(s, p, 2);
        FX.gainEnergy(s, p, 2);
      },
      onTurnStart: function (s, p) {
        damageAllFollowers(s, p, 2);
        hurtBothLeaders(s, p, 2);
      }
    },
    {
      id: 'curio_negative_failure_rx', name: '绝对失败处方', faction: 'neutral', type: 'spell', cost: 2,
      traits: ['负面奇物'],
      text: '我方牌手受到6点伤害并失去1次进阶次数，随机破坏一个我方角色。抽2张牌，获得2点能量，对所有敌方角色造成3点伤害并对敌方牌手造成3点伤害。',
      onPlay: function (s, p) {
        hurtSelfLeader(s, p, 6);
        loseEvolve(s, p, 1);
        randomDestroyFollower(s, p, p);
        FX.draw(s, p, 2);
        FX.gainEnergy(s, p, 2);
        FX.damageAllEnemies(s, p, 3);
        FX.damageEnemyLeader(s, p, 3);
      }
    },
    {
      id: 'curio_negative_dreamcatcher', name: '捕梦网', faction: 'neutral', type: 'amulet', cost: 2, duration: 3,
      traits: ['负面奇物'],
      text: '持续3回合。打出效果：随机将一张敌方手牌洗回其牌库，抽2张牌并获得1点能量。每回合开始时：我方牌手受到2点伤害，随机弃1张手牌。',
      onEnterFromHand: function (s, p) {
        randomEnemyHandToDeck(s, p);
        FX.draw(s, p, 2);
        FX.gainEnergy(s, p, 1);
      },
      onTurnStart: function (s, p) {
        hurtSelfLeader(s, p, 2);
        discardRandomHand(s, p);
      }
    },
    {
      id: 'curio_negative_broken_clock', name: '破碎咕咕钟', faction: 'neutral', type: 'amulet', cost: 1, duration: 3,
      traits: ['负面奇物'],
      text: '持续3回合。打出效果：抽2张牌，获得2点能量，恢复1次进阶次数。每回合开始时：我方牌手受到2点伤害，随机使1张手牌费用+1。退场效果：对敌方牌手造成4点伤害。',
      onEnterFromHand: function (s, p) {
        FX.draw(s, p, 2);
        FX.gainEnergy(s, p, 2);
        FX.restoreEvolve(s, p);
      },
      onTurnStart: function (s, p) {
        hurtSelfLeader(s, p, 2);
        const hand = s.players[p].hand;
        if (hand.length === 0) return;
        reduceHandCost(s, p, hand[Math.floor(Math.random() * hand.length)], -1, 'broken_clock');
      },
      onLeave: function (s, p) { FX.damageEnemyLeader(s, p, 4); }
    },

    // -------------------------------------------------------------------------
    // 六、翁法罗斯英雄纪 —— 泰坦（中立）
    // -------------------------------------------------------------------------
    {
      id: 'titan_prince_mydei', name: '不死的王储·迈德漠斯', faction: 'neutral', type: 'follower', cost: 3,
      attack: 2, health: 2, traits: ['泰坦'], keywords: ['rush'],
      text: '突击。在场时：我方牌手回血时，本牌+1/+1（每回合最多3次）。打出效果：回复牌手1点血量。退场效果：下下个回合开始时，召唤一个「不死的王储·迈德漠斯」（本效果同时只存在一个）。进阶效果：获得极速，回复牌手1点血量。',
      onLeaderHeal: function (s, p, card) {
        if (card.healBuffTurn !== s.turn) {
          card.healBuffTurn = s.turn;
          card.healBuffTimes = 0;
        }
        if (card.healBuffTimes >= 3) return;
        card.healBuffTimes += 1;
        card.attack += 1;
        card.health += 1;
        card.maxHealth += 1;
        E.emit(s, 'buff', { player: p, uid: card.uid, attack: card.attack, health: card.health });
      },
      onEnterFromHand: function (s, p) { FX.healLeader(s, p, 1); },
      onLeave: function (s, p) {
        const side = s.players[p];
        // 同名「复活」同时只存在一个：场上已有本体、或队列里已经预约过，就不再叠
        const onField = side.field.some(function (c) { return c.defId === 'titan_prince_mydei'; });
        const queued = side.delayedSummons.some(function (d) { return d.defId === 'titan_prince_mydei'; });
        if (onField || queued) return;
        const at = side.turnsTaken + 2;
        side.delayedSummons.push({ defId: 'titan_prince_mydei', atTurn: at, count: 1 });
        E.emit(s, 'delayedSummon', { player: p, defId: 'titan_prince_mydei', atTurn: at });
      },
      onAdvance: function (s, p, card) {
        if (card.keywords.indexOf('storm') < 0) card.keywords.push('storm');
        card.canAttack = true;
        FX.healLeader(s, p, 1);
      }
    },
    {
      id: 'titan_tribbie', name: '门径之三叉·缇宝&缇安&缇宁', faction: 'neutral', type: 'follower', cost: 3,
      attack: 1, health: 1, traits: ['泰坦'],
      text: '打出效果：召唤2个「门径之三叉·缇宝&缇安&缇宁」。场上的同名不足3个时无法进阶；达到3个时进阶不消耗进阶次数。回合开始时：回复牌手1点血量。进阶效果：若场上的同名不少于3个，使我方所有同名进阶，随后从牌组抽取一张指定卡牌。',
      onEnterFromHand: function (s, p) { FX.summon(s, p, 'titan_tribbie', 2); },
      canEvolveAddon: function (s, p) { return countSameName(s, p, 'titan_tribbie') >= 3; },
      canFreeAdvance: function (s, p) { return countSameName(s, p, 'titan_tribbie') >= 3; },
      onTurnStart: function (s, p) { FX.healLeader(s, p, 1); },
      onAdvance: function (s, p) {
        if (countSameName(s, p, 'titan_tribbie') < 3) return;
        s.players[p].field.slice().forEach(function (c) {
          if (c.defId === 'titan_tribbie' && !c.evolved) FX.autoEvolve(s, p, c);
        });
        FX.requestDeckChoice(s, p, {
          prompt: '门径之三叉：从牌组中选择一张卡加入手牌',
          onResolve: function (target) {
            if (!target) return;
            const side = s.players[p];
            const at = side.deck.indexOf(target);
            if (at < 0) return;
            side.deck.splice(at, 1);
            if (side.hand.length < E.HAND_LIMIT) {
              side.hand.push(target);
              E.emit(s, 'draw', { player: p, uid: target.uid, defId: target.defId, source: 'tribbie' });
            } else {
              side.graveyard.push(target);
              E.emit(s, 'burn', { player: p, defId: target.defId });
            }
          }
        });
      }
    },
    {
      id: 'neutral_crimson_brew', name: '绯红之酿', faction: 'neutral', type: 'spell', cost: 3,
      text: '回复牌手2点血量；若手牌数量不大于5，则额外回复2点并抽2张牌。',
      onPlay: function (s, p) {
        FX.healLeader(s, p, 2);
        if (s.players[p].hand.length <= 5) {
          FX.healLeader(s, p, 2);
          FX.draw(s, p, 2);
        }
      }
    },
    {
      id: 'neutral_undelivered_oracle', name: '未送达的神谕', faction: 'neutral', type: 'spell', cost: 3,
      text: '将牌组中的一张指定卡牌置于牌库顶；随后若进阶已解锁，抽一张牌。',
      onPlay: function (s, p) {
        FX.requestDeckChoice(s, p, {
          prompt: '未送达的神谕：选择一张置于牌库顶',
          onResolve: function (card) {
            const side = s.players[p];
            if (card) {
              const at = side.deck.indexOf(card);
              if (at >= 0) {
                side.deck.splice(at, 1);
                side.deck.unshift(card);
              }
              E.emit(s, 'toDeckTop', { player: p, uid: card.uid, defId: card.defId });
            }
            if (E.evolveGateOpen(s, p)) FX.draw(s, p, 1);
          }
        });
      }
    },
    {
      id: 'neutral_spear_of_strife', name: '「纷争」·天谴之矛', faction: 'neutral', type: 'amulet', cost: 5, duration: 2,
      text: '持续2回合。在场时：我方所有角色+1/+1。打出效果：选择一个拥有极速的我方角色，使其获得「一回合可以攻击2次」。退场效果：抽一张牌。',
      onEnterFromHand: function (s, p, card) {
        card.auraUids = [];
        s.players[p].field.slice().forEach(function (c) {
          if (c.uid === card.uid) return;
          if (E.getDef(c).type !== 'follower') return;
          c.attack += 1; c.health += 1; c.maxHealth += 1;
          card.auraUids.push(c.uid);
        });
        // 场上没有可选目标时就不发动；有多个极速角色时取攻击力最高的一个
        const fast = s.players[p].field.filter(function (c) {
          return E.getDef(c).type === 'follower' && c.keywords.indexOf('storm') >= 0;
        });
        if (!fast.length) return;
        const t = fast.reduce(function (a, b) { return b.attack > a.attack ? b : a; });
        t.extraAttacks = (t.extraAttacks || 0) + 1;
        E.emit(s, 'extraAttack', { player: p, uid: t.uid, defId: t.defId, total: 1 + t.extraAttacks });
      },
      onAllyEnter: function (s, p, entering, self) {
        if (!self || !self.auraUids) return;
        if (E.getDef(entering).type !== 'follower') return;
        if (self.auraUids.indexOf(entering.uid) >= 0) return;
        entering.attack += 1; entering.health += 1; entering.maxHealth += 1;
        self.auraUids.push(entering.uid);
      },
      onLeave: function (s, p) { FX.draw(s, p, 1); },
      onExit: function (s, p, card) {
        // 光环离场：把发给出去的那份身材收回来（到期也算，所以挂在 onExit 而不是 onLeave）
        if (!card.auraUids) return;
        s.players[p].field.slice().forEach(function (c) {
          if (card.auraUids.indexOf(c.uid) >= 0) {
            c.attack -= 1; c.health -= 1; c.maxHealth -= 1;
          }
        });
        E.cleanupDeaths(s);
      }
    },
    {
      id: 'titan_caeslana', name: '残破的烈阳·卡厄斯兰那', faction: 'neutral', type: 'follower', cost: 12,
      attack: 12, health: 12, traits: ['泰坦'], onlyAtZeroCost: true,
      text: '仅能在0费时打出。我方泰坦角色退场时，本牌费用-1。入场时：对所有敌人造成3点伤害。退场时：召唤「新生的烈阳·卡厄斯兰那」。',
      onTitanAllyLeave: function (s, p, card) {
        if ((card.costMod || 0) <= -12) return;
        const before = E.effectiveCost(card, p);
        card.costMod -= 1;
        E.emit(s, 'costReduce', {
          player: p, uid: card.uid, defId: card.defId,
          base: E.getDef(card).cost || 0, amount: 1,
          before: before, after: E.effectiveCost(card, p), reason: 'titan'
        });
      },
      onEnter: function (s, p) { FX.damageAllEnemies(s, p, 3, true); },
      onExit: function (s, p) { FX.summon(s, p, 'titan_newborn_caeslana', 1); }
    },
    {
      id: 'titan_newborn_caeslana', token: true, name: '新生的烈阳·卡厄斯兰那', faction: 'neutral', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['泰坦'],
      text: '入场时：抽取一张泰坦。退场时：召唤「残破的烈阳·卡厄斯兰那」。',
      onEnter: function (s, p) { FX.drawFromDeckByTrait(s, p, '泰坦', 1); },
      onExit: function (s, p) { FX.summon(s, p, 'titan_caeslana', 1); }
    }
  ], 'neutral');

  const NEUTRAL_DECK = [
    'curio_good_cookie', 'curio_good_cookie',
    'curio_galactic_lottery', 'curio_galactic_lottery',
    'curio_prism_dice', 'curio_prism_dice',
    'curio_reveal_mirror', 'curio_reveal_mirror',
    'curio_dice_of_chaos', 'curio_dice_of_chaos',
    'curio_negative_macguffin', 'curio_negative_strong_arena',
    'curio_negative_failure_rx', 'curio_negative_dreamcatcher',
    'curio_negative_broken_clock',
    // 翁法罗斯英雄纪：泰坦
    'titan_prince_mydei', 'titan_tribbie', 'titan_tribbie',
    'neutral_crimson_brew', 'neutral_undelivered_oracle',
    'neutral_spear_of_strife', 'titan_caeslana',
    'curio_bountiful_rock', 'curio_bountiful_rock',
    'curio_crown', 'curio_crown', 'curio_crown',
    'curio_prism', 'curio_prism',
    'curio_doctor_robe', 'curio_doctor_robe',
    'curio_kidnap_bot', 'curio_kidnap_bot',
    'curio_parchment', 'curio_parchment',
    'curio_owl',
    'curio_true_mech',
    'curio_fake_mech',
    'curio_water_book', 'curio_water_book'
  ];

  root.NEUTRAL_DECK = NEUTRAL_DECK;
  root.NEUTRAL_CARDS = [
    'curio_good_cookie', 'curio_galactic_lottery', 'curio_prism_dice', 'curio_reveal_mirror',
    'curio_dice_of_chaos', 'curio_parchment', 'curio_prism',
    'curio_bountiful_rock', 'curio_crown', 'curio_water_book',
    'curio_doctor_robe', 'curio_owl', 'curio_true_mech', 'curio_fake_mech', 'curio_kidnap_bot'
  ];
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { deck: NEUTRAL_DECK, cards: root.NEUTRAL_CARDS };
  }
})(typeof window !== 'undefined' ? window : globalThis);
