/**
 * DLC1 扩展卡表：六个阵营各 3 张新卡。
 * 依赖 engine.js，需在六个阵营卡表之后加载。
 */
(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function def(card) { return E.getDef(card); }
  function emit(s, type, data) { E.emit(s, type, data); }

  // 从牌组按条件抽一张到手牌，可选 mutate
  function drawBy(s, p, predicate, mutate) {
    const side = s.players[p];
    const idx = side.deck.findIndex(function (c) { return predicate(def(c), c); });
    if (idx < 0) return null;
    const card = side.deck.splice(idx, 1)[0];
    if (side.hand.length >= E.HAND_LIMIT) {
      side.graveyard.push(card);
      emit(s, 'burn', { player: p, defId: card.defId });
      return null;
    }
    side.hand.push(card);
    if (typeof mutate === 'function') mutate(card);
    emit(s, 'draw', { player: p, uid: card.uid, defId: card.defId, source: 'deckSearch' });
    return card;
  }

  // 把「原本那张实例」放进手牌（被翻开效果不能换成一张新卡）
  function putExactCardInHand(s, p, card) {
    const side = s.players[p];
    if (side.hand.length >= E.HAND_LIMIT) {
      side.graveyard.push(card);
      emit(s, 'burn', { player: p, defId: card.defId, reason: 'handFull' });
      return false;
    }
    side.hand.push(card);
    emit(s, 'draw', { player: p, uid: card.uid, defId: card.defId, source: 'revealToHand' });
    return true;
  }

  // 终末的拨动：翻开牌库底的一张牌，然后让玩家自己挑预见区与手牌交换。
  // 以前是自动换前两张 —— 卡面写的是「选择预见区的最多2张卡」，不能替玩家做主。
  function endShuffle(s, p) {
    FX.revealBottom(s, p);
    const side = s.players[p];
    if (!side.foresight.length || !side.hand.length) return;
    FX.requestForesightChoice(s, p, {
      count: Math.min(2, side.foresight.length),
      min: 1,
      prompt: '终末的拨动：选择预见区中最多 2 张卡与手牌交换',
      onResolve: function (picked) {
        const fs = picked.filter(function (c) { return side.foresight.indexOf(c) >= 0; }).slice(0, 2);
        if (!fs.length) return;
        FX.requestHandChoice(s, p, {
          count: fs.length,
          min: fs.length,
          prompt: '终末的拨动：选择 ' + fs.length + ' 张手牌与预见区交换',
          onResolve: function (hs) {
            const hands = hs.filter(function (c) { return side.hand.indexOf(c) >= 0; }).slice(0, fs.length);
            for (let i = 0; i < hands.length; i++) {
              const fi = side.foresight.indexOf(fs[i]);
              const hi = side.hand.indexOf(hands[i]);
              if (fi < 0 || hi < 0) continue;
              side.foresight[fi] = hands[i];
              side.hand[hi] = fs[i];
            }
            if (hands.length) {
              E.emit(s, 'swapHandForesight', { player: p, count: hands.length, chosen: true });
            }
          }
        });
      }
    });
  }

  // 拓星者：对目标及相邻角色各 1 伤，回复一次进阶次数
  function adjacentStrike(s, p, attacker, target) {
    const foe = s.players[1 - p];
    if (!target) {
      FX.damageEnemyLeader(s, p, 1);
    } else {
      const idx = foe.field.indexOf(target);
      const hits = [];
      if (idx >= 0) {
        if (idx > 0) hits.push(foe.field[idx - 1]);
        hits.push(target);
        if (idx < foe.field.length - 1) hits.push(foe.field[idx + 1]);
      } else {
        hits.push(target);
      }
      hits.forEach(function (c) {
        if (def(c).type === 'follower') FX.damage(s, p, 1 - p, c, 1);
      });
    }
    FX.restoreEvolve(s, p);
  }

  E.registerCards([
    // =========================================================================
    // 银河学者
    // =========================================================================
    {
      id: 'chadwick_notes', name: '查德威克的手记', faction: 'scholar', type: 'spell', cost: 2,
      text: '抽一张牌，使其获得2研究进度。',
      onPlay: function (s, p) {
        const before = s.players[p].hand.slice();
        FX.draw(s, p, 1);
        const drawn = s.players[p].hand.find(function (c) { return before.indexOf(c) < 0; });
        if (!drawn) return;
        if (drawn.keywords.indexOf('research') < 0) drawn.keywords.push('research');
        FX.researchSelf(s, p, drawn, 2);
      }
    },
    {
      id: 'redox_tangle', name: '燃素的纠葛', faction: 'scholar', type: 'spell', cost: 3,
      keywords: ['research'],
      text: '对所有敌方角色造成2点伤害，研究进度不低于3时，额外造成2点伤害。',
      onPlay: function (s, p, card) {
        FX.damageAllEnemies(s, p, 2);
        if (card.research >= 3) FX.damageAllEnemies(s, p, 2);
      }
    },
    {
      id: 'laigushi', name: '神礼观众·来古士', faction: 'scholar', type: 'follower', cost: 2,
      attack: 1, health: 1, traits: ['博识学会'], keywords: ['research'],
      text: '打出效果：获得一张「小小的智慧」并使其费用-1。退场效果：使所有手牌获得1研究进度。',
      onEnterFromHand: function (s, p) {
        FX.addToHand(s, p, 'little_wisdom', 1, function (c) { c.costMod -= 1; });
      },
      onLeave: function (s, p) { FX.researchHand(s, p, 1); }
    },

    // =========================================================================
    // 仙舟联盟
    // =========================================================================
    {
      id: 'jiaqiu', name: '天击幕僚·椒丘', faction: 'xianzhou', type: 'follower', cost: 3, dot: true,
      attack: 2, health: 2, traits: ['曜青'], condition: { leaderHp: 15 },
      canFreeAdvance: function (s, p) { return s.players[p].leaderHp >= 15; },
      text: '牌手血量不低于15时，进阶不消耗进阶次数。打出效果：对所有敌人施加1层灼烧，回复牌手2点血量。进阶效果：随机将牌组中的一张5费角色卡加入手牌并使其费用-1，并对所有敌人附加1层灼烧。',
      onEnterFromHand: function (s, p) {
        FX.withNegativeStatusBatch(s, function () {
          s.players[1 - p].field.forEach(function (c) {
            if (def(c).type === 'follower') FX.applyAilment(s, 1 - p, c, 'burn', 1);
          });
          FX.applyAilment(s, 1 - p, null, 'burn', 1);
        });
        FX.healLeader(s, p, 2);
      },
      onAdvance: function (s, p) {
        const idxs = [];
        s.players[p].deck.forEach(function (c, i) {
          const d = def(c);
          if (d.type === 'follower' && (d.cost || 0) === 5) idxs.push(i);
        });
        if (!idxs.length) return;
        const idx = idxs[Math.floor(Math.random() * idxs.length)];
        const card = s.players[p].deck.splice(idx, 1)[0];
        if (s.players[p].hand.length >= E.HAND_LIMIT) { s.players[p].graveyard.push(card); return; }
        card.costMod -= 1;
        s.players[p].hand.push(card);
        emit(s, 'draw', { player: p, uid: card.uid, defId: card.defId, source: 'jiaqiu' });
      },
      onEvolve: function (s, p) {
        FX.withNegativeStatusBatch(s, function () {
          s.players[1 - p].field.forEach(function (c) {
            if (def(c).type === 'follower') FX.applyAilment(s, 1 - p, c, 'burn', 1);
          });
          FX.applyAilment(s, 1 - p, null, 'burn', 1);
        });
      }
    },
    {
      id: 'moye', name: '天击暗卫·貊泽', faction: 'xianzhou', type: 'follower', cost: 3,
      attack: 2, health: 1, traits: ['曜青'], keywords: ['rush', 'lifesteal'],
      text: '突袭。噬血。退场效果：召唤一个没有退场效果的天击暗卫·貊泽并抽一张牌。',
      onLeave: function (s, p) {
        FX.summon(s, p, 'moye_token', 1);
        FX.draw(s, p, 1);
      }
    },
    {
      id: 'moye_token', token: true, name: '天击暗卫·貊泽', faction: 'xianzhou', type: 'follower', cost: 3,
      attack: 2, health: 1, traits: ['曜青'], keywords: ['rush', 'lifesteal'],
      text: '突袭。噬血。没有退场效果。'
    },
    {
      id: 'cloudfive_tale', name: '云上五骁话本', faction: 'xianzhou', type: 'spell', cost: 2,
      text: '抽一张云上五骁，并使其+1/+1。',
      onPlay: function (s, p) {
        const card = FX.drawFromDeckByTrait(s, p, '云上五骁', 1);
        if (!card) return;
        card.attack += 1;
        card.health += 1;
        card.maxHealth += 1;
      }
    },

    // =========================================================================
    // 星际和平公司
    // =========================================================================
    {
      id: 'art_pearl', name: '幻造：艺术的珍珠', faction: 'ipc', type: 'spell', cost: 1,
      traits: ['石心十人', '幻造'],
      text: '使牌手获得一点护盾，消耗3资本，恢复一次进阶次数。',
      onPlay: function (s, p) {
        FX.gainShield(s, p, 1);
        FX.spendCapital(s, p, 3, 'art_pearl');
        FX.restoreEvolve(s, p);
      }
    },
    {
      id: 'promotion', name: '职级提升', faction: 'ipc', type: 'spell', cost: 3,
      text: '抽取一张法术卡。随机选择一个我方角色，使其+1/+1，若其为石心十人，则额外消耗1资本，额外+1/+1。',
      onPlay: function (s, p) {
        drawBy(s, p, function (d) { return d.type === 'spell'; });
        const followers = s.players[p].field.filter(function (c) { return def(c).type === 'follower'; });
        if (!followers.length) return;
        const target = followers[Math.floor(Math.random() * followers.length)];
        target.attack += 1; target.health += 1; target.maxHealth += 1;
        const traits = def(target).traits || [];
        if (traits.indexOf('石心十人') >= 0) {
          FX.spendCapital(s, p, 1, 'promotion');
          target.attack += 1; target.health += 1; target.maxHealth += 1;
        }
      }
    },
    {
      id: 'scott', name: '永恒的孤狼·斯科特', faction: 'ipc', type: 'follower', cost: 4,
      attack: 2, health: 3, traits: ['石心十人'],
      text: '打出效果：抽取一张石心十人卡牌。退场效果：召唤一张「幽灵斯科特」。',
      onEnterFromHand: function (s, p) { FX.drawFromDeckByTrait(s, p, '石心十人', 1); },
      onLeave: function (s, p) { FX.summon(s, p, 'ghost_scott', 1); }
    },
    {
      id: 'ghost_scott', token: true, name: '幽灵斯科特', faction: 'ipc', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['石心十人'],
      text: '入场时，获得2资本。进阶效果：召唤一个「斯科特·具身机甲」并使其进阶。',
      onEnter: function (s, p) { FX.gainCapital(s, p, 2, 'ghost_scott'); },
      onAdvance: function (s, p) {
        FX.summon(s, p, 'scott_mech', 1);
        const mechs = s.players[p].field.filter(function (c) { return c.defId === 'scott_mech'; });
        if (mechs.length) FX.autoEvolve(s, p, mechs[mechs.length - 1]);
      }
    },
    {
      id: 'scott_mech', token: true, name: '斯科特·具身机甲', faction: 'ipc', type: 'follower', cost: 3,
      attack: 2, health: 2, traits: ['召唤物', '机甲'], keywords: ['storm', 'guard'],
      text: '召唤物·机甲。极速。守护。'
    },

    // =========================================================================
    // 星核猎手
    // =========================================================================
    {
      id: 'end_shift', name: '终末的拨动', faction: 'starhunter', type: 'spell', cost: 2,
      onReveal: function (s, p) { endShuffle(s, p); },
      onPlay: function (s, p) { endShuffle(s, p); },
      text: '被翻开时：翻开牌库底的一张牌，选择预见区的最多2张卡，使其与手牌的等量卡牌替换。'
    },
    {
      id: 'constance', name: '可能性·焚化命运·康士坦丝', faction: 'starhunter', type: 'follower', cost: 3,
      attack: 2, health: 3, traits: ['可能性'], hunter: true,
      needAdvanceChoice: function () {
        return { kind: 'target', count: 1, from: 'enemyField', prompt: '康士坦丝进阶：选择一个敌方角色洗回牌库' };
      },
      text: '可能性。被翻开时：选择1张手牌，使其加入预见区，随后将本卡加入手牌。打出效果：使两张手牌进入预见区，抽2张牌。进阶效果：将敌方场上的一个敌方角色洗回敌方牌库。',
      onReveal: function (s, p, card) {
        // 被翻开时由玩家指定一张手牌进预见区，然后把本卡放进手牌。
        // 必须等选择完成才把手牌放进来，否则新牌会混进候选里。
        if (s.players[p].hand.length === 0) {
          putExactCardInHand(s, p, card);
          return false;
        }
        FX.requestHandChoice(s, p, {
          count: 1, min: 1,
          prompt: '康士坦丝：选择 1 张手牌进入预见区',
          onResolve: function (picked) {
            picked.forEach(function (c) { FX.addToForesight(s, p, c, false); });
            putExactCardInHand(s, p, card);
          }
        });
        return false;
      },
      onEnterFromHand: function (s, p) {
        const n = Math.min(2, s.players[p].hand.length);
        if (n === 0) { FX.draw(s, p, 2); return; }
        FX.requestHandChoice(s, p, {
          count: n, min: n,
          prompt: '康士坦丝：选择 ' + n + ' 张手牌进入预见区',
          onResolve: function (picked) {
            picked.forEach(function (c) { FX.addToForesight(s, p, c, false); });
            FX.draw(s, p, 2);
          }
        });
      },
      onAdvance: function (s, p, card, targetUid) { FX.shuffleIntoDeck(s, targetUid); }
    },
    {
      id: 'tape_999', name: '999卡带', faction: 'starhunter', type: 'spell', cost: 3,
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: function (s, p) {
            return s.players[p].hand.filter(function (c) { return c.defId === 'silver_wolf'; })
              .map(function (c) { return c.uid; });
          },
          prompt: '999卡带：选择手牌中的以太骇客·银狼'
        };
      },
      text: '被翻开时：将牌组中的一张可能性加入手牌。选择一个手牌中的以太骇客·银狼，使其变为银狼·lv999，并使其费用-3。',
      onReveal: function (s, p) { FX.drawFromDeckByTrait(s, p, '可能性', 1); },
      onPlay: function (s, p, card, targetUid) {
        FX.transformHandCard(s, p, targetUid, 'silver_wolf_999', function (c) { c.costMod -= 3; });
      }
    },

    // =========================================================================
    // 星穹列车
    // =========================================================================
    {
      id: 'pammy_king', name: '合金帕姆王（手办）', faction: 'star_train', type: 'amulet', cost: 4, duration: 3,
      text: '持续三回合。每回合开始时，对所有非无名客敌方角色造成2点伤害并获得2开拓燃料。',
      onTurnStart: function (s, p) {
        s.players[1 - p].field.forEach(function (c) {
          const d = def(c);
          if (d.type !== 'follower') return;
          if ((d.traits || []).indexOf('无名客') >= 0) return;
          FX.damage(s, p, 1 - p, c, 2);
        });
        FX.gainFuel(s, p, 2, 'pammy_king');
      }
    },
    {
      id: 'pioneer_call', name: '拓星者呼唤', faction: 'star_train', type: 'spell', cost: 4,
      costRule: function (s, p) {
        const himeko = s.players[p].field.find(function (c) { return c.defId === 'himeko_departure'; });
        if (!himeko) return 4;
        return himeko.evolved ? 0 : 2;
      },
      text: '场上有姬子·启行时费用-2，若其为进阶状态，则改为-4。召唤一张拓星者并抽取一张无名客。',
      onPlay: function (s, p) {
        FX.summon(s, p, 'pioneer', 1);
        FX.drawFromDeckByTrait(s, p, '无名客', 1);
      }
    },
    {
      id: 'pioneer', token: true, name: '拓星者', faction: 'star_train', type: 'follower', cost: 4,
      attack: 3, health: 3, traits: ['无名客'], effectProof: true,
      keywords: ['rush', 'guard'],
      text: '突袭。守护。无法被效果破坏。攻击时，对目标和其相邻的角色造成1点伤害并回复一次进阶次数。',
      onAttack: function (s, p, card, target) { adjacentStrike(s, p, card, target); }
    },

    // =========================================================================
    // 流光忆庭
    // =========================================================================
    {
      id: 'repeat_miracle', name: '复现奇迹', faction: 'memoria', type: 'spell', cost: 0, memoryCost: 4,
      text: '消耗4忆质。随机召唤一个本场战斗中已被击败的角色（可能是敌方的角色），此角色的原始费用不大于4。',
      onPlay: function (s, p) {
        const pool = [];
        s.players.forEach(function (side) {
          side.defeated.forEach(function (rec) { if (rec.cost <= 4) pool.push(rec.defId); });
        });
        if (!pool.length) return;
        FX.summon(s, p, pool[Math.floor(Math.random() * pool.length)], 1);
      }
    },
    {
      id: 'memory_mirror', name: '忆庭之镜', faction: 'memoria', type: 'amulet', cost: 3, duration: 3,
      text: '持续3回合。入场时：累积4忆质。退场效果：将一张无漏净子加入手牌。',
      onEnter: function (s, p) { FX.gainMemory(s, p, 4, 'memory_mirror'); },
      onLeave: function (s, p) { FX.drawFromDeckByTrait(s, p, '无漏净子', 1); }
    },
    {
      id: 'mimi', name: '迷迷', faction: 'memoria', type: 'follower', cost: 4,
      attack: 2, health: 2, keywords: ['rush'],
      needAdvanceChoice: function () {
        return { kind: 'target', count: 1, from: 'allyField', prompt: '迷迷进阶：选择一个我方角色' };
      },
      text: '突袭。攻击时，累积2忆质，对目标造成2点伤害。进阶时：选择一个我方场上的角色，使其恢复一次攻击次数并+1/+1。',
      onAttack: function (s, p, card, target) {
        FX.gainMemory(s, p, 2, 'mimi');
        if (target) FX.damage(s, p, 1 - p, target, 2);
        else FX.damageEnemyLeader(s, p, 2);
      },
      onEvolve: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        FX.refreshAttack(loc.card);
        loc.card.attack += 1;
        loc.card.health += 1;
        loc.card.maxHealth += 1;
      }
    }
  ]);

  if (typeof module !== 'undefined') module.exports = {};
})(typeof window !== 'undefined' ? window : globalThis);
