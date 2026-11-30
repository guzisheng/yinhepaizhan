/**
 * 流光忆庭阵营卡表
 *
 * 阵营能力：开场获得「空光锥」（不占格子、不可被效果破坏/消失）。
 * 空光锥：回合结束时，每点未使用费用累积 1 点忆质；我方手牌消失时累积等量忆质。
 * 依赖 engine.js。faction: 'memoria'
 *
 * 标签约定（总表见 engine.js 头部）：
 * - 泰坦 / 无漏净子：风味标签（长夜月 / 昔涟），当前无规则效果。
 */

(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function mem(s, p, n) { return s.players[p].memory; }
  function addMem(s, p, n, why) { return FX.gainMemory(s, p, n, why); }
  function payMem(s, p, n, why) { return FX.spendMemory(s, p, n, why); }
  function find(s, uid) { return uid ? E.findCard(s, uid) : null; }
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
  function emitCostReduce(s, p, card, amount, reason) {
    const def = E.getDef(card);
    const after = E.effectiveCost(card, p);
    const before = after + amount;
    E.emit(s, 'costReduce', {
      player: p, uid: card.uid, defId: card.defId, name: def.name,
      base: def.cost || 0, amount: amount,
      before: before, after: after, reason: reason
    });
  }

  function originalCost(defId) {
    const def = E.CARD_DEFS[defId];
    return (def && def.cost) || 0;
  }

  E.registerCards([
    // -------------------------------------------------------------------------
    // 1. 模因化
    // -------------------------------------------------------------------------
    {
      id: 'memeticize', name: '模因化', faction: 'memoria', type: 'spell', cost: 1,
      text: '选择一个场上的我方角色，使空光锥累积x点忆质。x为该角色的原始费用，不超过6。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'allyField',
          prompt: '模因化：选择一个我方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (!loc || loc.player !== p || loc.zone !== 'field') return;
        addMem(s, p, Math.min(6, originalCost(loc.card.defId)), 'memeticize');
      }
    },

    // -------------------------------------------------------------------------
    // 2. 记忆抽取（x 费，x 为目标费用）
    // -------------------------------------------------------------------------
    {
      id: 'memory_extraction', name: '记忆抽取', faction: 'memoria', type: 'spell', cost: 0,
      text: '选择一个敌方角色，使其消失并消耗x点将其复制加入手牌。x为该角色的费用。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField',
          prompt: '记忆抽取：选择一个敌方角色'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (!loc || loc.player === p || loc.zone !== 'field') return;
        const x = E.effectiveCost(loc.card, loc.player);
        if (s.players[p].energy < x) return;
        s.players[p].energy -= x;
        const defId = loc.card.defId;
        FX.vanishCard(s, loc.player, loc.card.uid);
        FX.copyToHand(s, p, defId);
      }
    },

    // -------------------------------------------------------------------------
    // 3. 优雅之忆·黑天鹅
    // -------------------------------------------------------------------------
    {
      id: 'black_swan', name: '优雅之忆·黑天鹅', faction: 'memoria', type: 'follower', cost: 2, dot: true,
      attack: 1, health: 2, unattackable: true,
      text: '无法被攻击。入场时：获得一张「梦境交织」和「塔奥牌」。通过其他卡牌效果攻击时，为空光锥累积4点忆质，并对所有敌方角色附加1层奥迹。进阶时：为所有敌方角色和敌方牌手附加2层奥迹并累计4点忆质。',
      onEnter: function (s, p) {
        FX.addToHand(s, p, 'dream_interweave', 1);
        FX.addToHand(s, p, 'tao_card', 1);
      },
      onEffectAttack: function (s, p) {
        addMem(s, p, 4, 'black_swan');
        FX.applyArcana(s, p, 1, { leader: false });
      },
      onEvolve: function (s, p) {
        FX.applyArcana(s, p, 2, { leader: true });
        addMem(s, p, 4, 'black_swan:evolve');
      }
    },
    {
      id: 'dream_interweave', token: true, name: '梦境交织', faction: 'memoria', type: 'spell', memoryCost: 2,
      text: '选择2个我方角色，使其进入双人舞状态，此状态下，其中一个角色攻击时，若攻击目标未死亡，则使另一角色对其攻击一次。',
      needChoice: function () {
        return {
          kind: 'multi', count: 2, min: 2, from: 'allyField',
          prompt: '梦境交织：选择两个我方角色'
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        let a = null, b = null;
        const picked = (ctx && Array.isArray(ctx.targets)) ? ctx.targets.filter(function (u) { return u !== null; }) : [];
        if (picked.length >= 2) { a = picked[0]; b = picked[1]; }
        else if (picked.length === 1) {
          // 兼容只传一个目标：自动配对场上另一个角色
          a = picked[0];
          const otherF = s.players[p].field.find(function (c) { return c.uid !== a; });
          b = otherF ? otherF.uid : null;
        } else if (Array.isArray(targetUid)) { a = targetUid[0]; b = targetUid[1]; }
        else if (targetUid) {
          a = targetUid;
          const otherF = s.players[p].field.find(function (c) { return c.uid !== a; });
          b = otherF ? otherF.uid : null;
        }
        if (!a || !b) return;
        FX.linkDuet(s, p, a, b);
      }
    },
    {
      id: 'tao_card', token: true, name: '塔奥牌', faction: 'memoria', type: 'amulet', memoryCost: 2, duration: 3,
      text: '在场时使所有敌方角色和牌手获得「揭示命运」效果，此效果下受到的dot伤害+1。退场效果：消耗2点忆质，抽一张牌。',
      onEnter: function (s, p) {
        for (const c of s.players[1 - p].field) {
          if (E.getDef(c).type === 'follower') c.dotBonus = (c.dotBonus || 0) + 1;
        }
        s.players[1 - p].leaderDotBonus = (s.players[1 - p].leaderDotBonus || 0) + 1;
      },
      onLeave: function (s, p) {
        for (const c of s.players[1 - p].field) {
          if (E.getDef(c).type === 'follower') c.dotBonus = Math.max(0, (c.dotBonus || 0) - 1);
        }
        s.players[1 - p].leaderDotBonus = Math.max(0, (s.players[1 - p].leaderDotBonus || 0) - 1);
        if (payMem(s, p, 2, 'tao_card:leave')) FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 4. 体验之忆·大丽花
    // -------------------------------------------------------------------------
    {
      id: 'dahlia', name: '体验之忆·大丽花', faction: 'memoria', type: 'follower', cost: 2,
      attack: 1, health: 2, unattackable: true,
      text: '无法被攻击。打出效果：获得一张「梦境交织」和「焚化」。通过其他卡牌效果攻击时，额外对一个随机敌方角色造成1点伤害，重复两次，随后随机使一张手牌消失。进阶时：使所有手牌获得「在手牌中消失时，对敌方牌手造成1点伤害」。',
      onEnterFromHand: function (s, p) {
        FX.addToHand(s, p, 'dream_interweave', 1);
        FX.addToHand(s, p, 'incinerate', 1);
      },
      onEffectAttack: function (s, p) {
        FX.damageRandomFollower(s, p, 1);
        FX.damageRandomFollower(s, p, 1);
        FX.vanishRandomHand(s, p);
      },
      onEvolve: function (s, p) {
        for (const c of s.players[p].hand) c.vanishPing = true;
      }
    },
    {
      id: 'incinerate', token: true, name: '焚化', faction: 'memoria', type: 'spell', cost: 2,
      text: '选择两张手牌消失，若成功消失，则使空光锥累积x点忆质，x为消失的卡牌的原始费用总和。',
      needChoice: function () {
        return {
          // 手牌里至少还有1张可选才允许打出（本卡已不在手牌中）
          kind: 'multi', count: 2, min: 1, from: 'hand',
          prompt: '焚化：选择至多两张手牌消失'
        };
      },
      onPlay: function (s, p, card, targetUid, ctx) {
        let uids = [];
        if (ctx && Array.isArray(ctx.targets)) uids = ctx.targets.filter(function (u) { return u !== null; });
        else if (Array.isArray(targetUid)) uids = targetUid;
        else if (targetUid) uids = [targetUid];
        let total = 0;
        for (const uid of uids.slice(0, 2)) {
          const loc = find(s, uid);
          if (!loc || loc.zone !== 'hand') continue;
          const cost = originalCost(loc.card.defId);
          if (FX.vanishHandCard(s, p, loc.card, 'incinerate')) total += cost;
        }
        if (total > 0) addMem(s, p, total, 'incinerate');
      }
    },

    // -------------------------------------------------------------------------
    // 5. 璀璨的结晶
    // -------------------------------------------------------------------------
    {
      id: 'crystal_of_radiance', name: '璀璨的结晶', faction: 'memoria', type: 'spell', memoryCost: 4,
      text: '抽一张无漏净子，回复一点进阶次数。',
      onPlay: function (s, p) {
        FX.drawFromDeckByTrait(s, p, '无漏净子', 1);
        FX.restoreEvolve(s, p);
      }
    },

    // -------------------------------------------------------------------------
    // 6. 至暗之谜·长夜月 + 长夜 + 至暗之谜
    // -------------------------------------------------------------------------
    {
      id: 'night_moon', name: '至暗之谜·长夜月', faction: 'memoria', type: 'follower', cost: 10,
      attack: 6, health: 5, traits: ['无漏净子', '泰坦'], effectProof: true, canPayWithMemory: true,
      text: '忆质足够时，可使用忆质代替费用支付。无法被效果破坏。在场时若我方角色被效果破坏，+1/+1。打出效果：召唤2个「长夜」，将一张「至暗之谜」加入手牌。进阶效果：召唤2个长夜，抽2张牌。',
      onAllyLeave: function (s, p, card, left, reason) {
        if (reason === 'destroyed' || reason === 'vanished') {
          card.attack += 1;
          card.health += 1;
          card.maxHealth += 1;
        }
      },
      onEnterFromHand: function (s, p) {
        FX.summon(s, p, 'long_night', 2);
        FX.addToHand(s, p, 'mystery_of_night', 1);
      },
      onAdvance: function (s, p) {
        FX.summon(s, p, 'long_night', 2);
        FX.draw(s, p, 2);
      }
    },
    {
      id: 'long_night', token: true, name: '长夜', faction: 'memoria', type: 'follower', cost: 2,
      attack: 1, health: 1, traits: ['召唤物', '忆灵'], keywords: ['guard'],
      text: '守护。回合结束时，消耗一点忆质自动进阶。退场效果：对敌方牌手造成1点伤害。',
      onTurnEnd: function (s, p, card) {
        if (!card.evolved && payMem(s, p, 1, 'long_night:autoEvolve')) {
          FX.autoEvolve(s, p, card);
        }
      },
      onLeave: function (s, p) { FX.damageEnemyLeader(s, p, 1); }
    },
    {
      id: 'mystery_of_night', token: true, name: '至暗之谜', faction: 'memoria', type: 'spell', cost: 5,
      text: '若场上有至暗之谜·长夜月，选定其中一个，使其获得极速。破坏场上所有角色，每破坏一个，使空光锥累积2忆质。',
      needChoice: function (s, p) {
        // 只有场上存在长夜月时才需要选；一个都没有就无需选择，破坏效果照常结算
        const moons = s.players[p].field.filter(function (c) {
          return c.defId === 'night_moon' && !c.stealth;
        });
        if (moons.length === 0) return null;
        return {
          kind: 'target', count: 1,
          prompt: '至暗之谜：选择一个至暗之谜·长夜月',
          from: function () { return moons.map(function (c) { return c.uid; }); }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const target = find(s, targetUid);
        if (target && target.zone === 'field' && target.card.defId === 'night_moon') {
          if (target.card.keywords.indexOf('storm') < 0) target.card.keywords.push('storm');
          target.card.canAttack = true;
        }
        let destroyed = 0;
        for (let i = 0; i < 2; i++) {
          for (const c of s.players[i].field.slice()) {
            if (E.getDef(c).type === 'follower' && !c.effectProof) {
              c.health = 0;
              destroyed++;
            }
          }
        }
        E.cleanupDeaths(s);
        if (destroyed > 0) addMem(s, p, destroyed * 2, 'mystery_of_night');
      }
    },

    // -------------------------------------------------------------------------
    // 7. 最初的或是最末的·昔涟 + 德谬歌 + 「■■」之诗
    // -------------------------------------------------------------------------
    {
      id: 'xilian', name: '最初的或是最末的·昔涟', faction: 'memoria', type: 'follower', cost: 24,
      attack: 1, health: 13, traits: ['无漏净子', '泰坦'],
      keywords: ['guard', 'rush'], noVanishInHand: true,
      text: '守护。突袭。在手牌中时无法被效果消失。消耗忆质时，使本牌减少双倍的费用。生命值变动时，德谬歌的生命值相应变动。入场时召唤「德谬歌」，并与其进入双人舞状态。进阶时：获得一张「■■」之诗。',
      onMemorySpendInHand: function (s, p, card, amount) {
        // 「使本牌减少双倍的费用」：手牌中的昔涟按本次消耗的 2 倍减费。
        card.costMod = (card.costMod || 0) - amount * 2;
        emitCostReduce(s, p, card, amount * 2, 'xilian:costReduce');
      },
      onEnter: function (s, p, card) {
        FX.summon(s, p, 'demigod_song', 1);
        const demi = s.players[p].field.find(function (c) { return c.defId === 'demigod_song'; });
        if (demi) FX.linkDuet(s, p, card.uid, demi.uid);
      },
      onHpChanged: function (s, p, card, delta) {
        const demi = s.players[p].field.find(function (c) { return c.defId === 'demigod_song'; });
        if (demi) {
          demi.health = Math.max(0, demi.health + delta);
          demi.maxHealth = Math.max(demi.maxHealth, demi.health);
        }
      },
      onEvolve: function (s, p) { FX.addToHand(s, p, 'poem_of_void', 1); }
    },
    {
      id: 'demigod_song', token: true, name: '德谬歌', faction: 'memoria', type: 'follower', cost: 13,
      attack: 13, health: 13, traits: ['召唤物', '忆灵'], unattackable: true, cannotAttack: true,
      text: '无法被攻击，无法受到伤害，不受敌方效果选中/破坏/消失/控制。常态无法攻击。由于其他卡牌效果攻击时，改为对所有敌方角色和敌方牌手造成5点伤害。',
      damageImmune: true,
      attackOverride: function (s, p) {
        FX.damageAllEnemies(s, p, 5);
        FX.damageEnemyLeader(s, p, 5);
      }
    },
    {
      id: 'poem_of_void', token: true, name: '「■■」之诗', faction: 'memoria', type: 'spell', cost: 13,
      text: '累积忆质时，减少等量费用。随机召唤本场战斗中已被击败的我方角色卡直至战场上限，随后将所有手牌消失，并随机加入本场战斗中已被消失的卡牌直至手牌上限。',
      onMemoryGainInHand: function (s, p, card, amount) {
        card.costMod -= amount;
      },
      onPlay: function (s, p) {
        // 召唤被击败的我方角色
        const pool = s.players[p].defeatedNameless.slice();
        while (s.players[p].field.length < 5 && pool.length > 0) {
          const idx = Math.floor(Math.random() * pool.length);
          const defId = pool.splice(idx, 1)[0];
          const def = E.getDef({ defId: defId });
          if (def.type === 'follower') FX.summon(s, p, defId, 1);
        }
        // 手牌全消失
        for (const c of s.players[p].hand.slice()) FX.vanishHandCard(s, p, c, 'poem');
        // 随机加入本场被消失的卡牌
        const vanished = s.players[p].vanishedCards.slice();
        const limit = Math.min(E.HAND_LIMIT, vanished.length);
        for (let i = 0; i < limit; i++) {
          if (s.players[p].hand.length >= E.HAND_LIMIT) break;
          const idx = Math.floor(Math.random() * vanished.length);
          const defId = vanished.splice(idx, 1)[0];
          FX.copyToHand(s, p, defId);
        }
      }
    },

    // 世纪导演·芮克先生（编号 8）
    {
      id: 'director_reyk', name: '世纪导演·芮克先生', faction: 'memoria', type: 'follower', cost: 3,
      attack: 2, health: 3, unattackable: true,
      text: '无法被攻击。打出效果：将一张手牌洗回牌库，随后将1张「底片」加入手牌。进阶效果：将一张「焚化」和「底片」加入手牌。',
      onEnterFromHand: function (s, p) {
        shuffleChosenHand(s, p, '芮克先生：选择一张手牌洗回牌库', function () {
          FX.addToHand(s, p, 'negative_film', 1);
        });
      },
      onAdvance: function (s, p) {
        FX.addToHand(s, p, 'incinerate', 1);
        FX.addToHand(s, p, 'negative_film', 1);
      }
    },
    {
      id: 'negative_film', token: true, name: '底片', faction: 'memoria', type: 'spell', cost: 2,
      text: '消失时使用。累积一点忆质，抽一张卡。',
      onPlay: function (s, p) {
        addMem(s, p, 1, 'negative_film');
        FX.draw(s, p, 1);
      },
      onVanish: function (s, p) {
        addMem(s, p, 1, 'negative_film:vanish');
        FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 9. 以太填充
    // -------------------------------------------------------------------------
    {
      id: 'ether_fill', name: '以太填充', faction: 'memoria', type: 'spell', memoryCost: 5,
      text: '回复2点费用，恢复2点血量，抽1张卡。',
      onPlay: function (s, p) {
        FX.gainEnergy(s, p, 2);
        FX.healLeader(s, p, 2);
        FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 10. 金血忆灵·裁定忘却之形 + 雏形 + 翼蛇形
    // -------------------------------------------------------------------------
    {
      id: 'golden_blood', name: '金血忆灵·裁定忘却之形', faction: 'memoria', type: 'follower', cost: 8,
      attack: 8, health: 8, traits: ['忆灵'], keywords: ['rush', 'damageReduce'], damageReduce: 1,
      text: '突袭。受到的伤害-1。打出效果：消耗6忆质，召唤2个「金血忆灵·雏形」。进阶效果：消耗6忆质，召唤1个「金血忆灵·翼蛇形」。',
      onEnterFromHand: function (s, p) {
        if (payMem(s, p, 6, 'golden_blood')) FX.summon(s, p, 'golden_blood_hatchling', 2);
      },
      onAdvance: function (s, p) {
        if (payMem(s, p, 6, 'golden_blood:advance')) FX.summon(s, p, 'golden_blood_serpent', 1);
      }
    },
    {
      id: 'golden_blood_hatchling', token: true, name: '金血忆灵·雏形', faction: 'memoria', type: 'follower', cost: 3,
      attack: 2, health: 2, traits: ['召唤物', '忆灵'], keywords: ['guard'],
      text: '守护。退场效果：消耗1点忆质，对随机敌人造成2点伤害，随后若我方场上有「金血忆灵·裁定忘却之形」，则使其受到2点伤害，无视减伤。',
      onLeave: function (s, p) {
        if (!payMem(s, p, 1, 'hatchling:leave')) return;
        FX.damageRandomEnemy(s, p, 2);
        const parent = s.players[p].field.find(function (c) { return c.defId === 'golden_blood'; });
        if (parent) {
          parent.health -= 2;
          E.cleanupDeaths(s);
        }
      }
    },
    {
      id: 'golden_blood_serpent', token: true, name: '金血忆灵·翼蛇形', faction: 'memoria', type: 'follower', cost: 5,
      attack: 4, health: 6, traits: ['召唤物', '忆灵'], keywords: ['guard'],
      text: '守护。交战时，对所有敌人造成1点伤害，累积一点忆质。',
      onClash: function (s, p) {
        FX.damageAllEnemies(s, p, 1);
        FX.damageEnemyLeader(s, p, 1);
        addMem(s, p, 1, 'golden_blood_serpent');
      }
    },

    // -------------------------------------------------------------------------
    // 11. 光锥折射（消失时免费自动使用）
    // -------------------------------------------------------------------------
    {
      id: 'lightcone_refraction', name: '光锥折射', faction: 'memoria', type: 'spell', memoryCost: 6,
      text: '消失时免费自动使用。对所有敌方角色和牌手分配x点伤害，x为剩余忆质的一半。',
      onPlay: function (s, p) {
        const x = Math.floor(s.players[p].memory / 2);
        if (x > 0) FX.distributeDamage(s, p, x, true);
      },
      onVanish: function (s, p) {
        const x = Math.floor(s.players[p].memory / 2);
        if (x > 0) FX.distributeDamage(s, p, x, true);
      }
    },

    // -------------------------------------------------------------------------
    // 12. 神秘的噤声
    // -------------------------------------------------------------------------
    {
      id: 'mysterious_silence', name: '神秘的噤声', faction: 'memoria', type: 'spell', cost: 2,
      text: '消耗2点忆质，对选择的敌人造成2点伤害并抽取一张以忆质为费用的卡。',
      needChoice: function () {
        return {
          kind: 'target', count: 1, from: 'enemyField', allowLeader: true,
          prompt: '神秘的噤声：选择一个敌人'
        };
      },
      onPlay: function (s, p, card, targetUid) {
        if (!payMem(s, p, 2, 'silence')) return;
        if (targetUid === undefined || targetUid === null) {
          FX.damageEnemyLeader(s, p, 2);
        } else {
          FX.damageTarget(s, p, targetUid, 2);
        }
        FX.drawFromDeckWhere(s, p, function (def) {
          return def.memoryCost !== undefined && def.memoryCost !== null;
        }, 1, 'silence');
      }
    },

    // -------------------------------------------------------------------------
    // 翁法罗斯英雄纪 —— 流光忆庭
    // -------------------------------------------------------------------------

    // 遐蝶：牌手掉血就自己变便宜（单次掉血量的一半，向下取整，各自独立）。
    // 死毒 = 影之诗的「必杀」：交战后无论是否击杀，都效果破坏交战角色。
    {
      id: 'char_titan_xiadie', name: '死亡的葬仪·遐蝶', faction: 'memoria', type: 'follower', cost: 4,
      attack: 4, health: 4, traits: ['泰坦'], keywords: ['rush', 'poison'],
      text: '死毒。突袭。我方牌手血量下降时，本牌的费用下降血量下降值的一半（向下取整）。打出效果：召唤「波吕刻斯」并与其进入双人舞状态，随后累计4忆质。进阶效果：对所有敌人造成2点伤害，消耗4忆质使场上的一个波吕刻斯进阶。',
      onLeaderHpDown: function (s, p, card, amount) {
        const cut = Math.floor(amount / 2);
        if (cut <= 0) return;
        const before = E.effectiveCost(card, p);
        card.costMod -= cut;
        const after = E.effectiveCost(card, p);
        E.emit(s, 'costReduce', {
          player: p, uid: card.uid, defId: card.defId, name: E.getDef(card).name,
          base: E.getDef(card).cost || 0, amount: cut,
          before: before, after: after, reason: 'xiadie'
        });
      },
      onEnterFromHand: function (s, p, card) {
        let wisp = null;
        FX.summon(s, p, 'pollux', 1, false, function (c) { wisp = c; });
        if (wisp) FX.linkDuet(s, p, card.uid, wisp.uid);
        addMem(s, p, 4, 'xiadie:enter');
      },
      onAdvance: function (s, p) {
        FX.damageAllEnemies(s, p, 2, true);
        const target = s.players[p].field.find(function (c) { return c.defId === 'pollux'; });
        if (!target) return;
        if (!payMem(s, p, 4, 'xiadie:advance')) return;
        FX.autoEvolve(s, p, target);
      }
    },
    {
      id: 'pollux', token: true, name: '波吕刻斯', faction: 'memoria', type: 'follower', cost: 4,
      attack: 4, health: 4, traits: ['召唤物', '忆灵'], keywords: ['guard'], cannotAttack: true,
      text: '常态无法攻击。守护。入场时，三回合后自我破坏。通过其他卡牌效果攻击或进阶时：对所有敌方角色造成2点伤害，累积2忆质。退场时：对所有敌人分配4点伤害，优先分配给敌方角色。',
      onEnter: function (s, p, card) { card.turnsAlive = 0; },
      onTurnStart: function (s, p, card) {
        card.turnsAlive = (card.turnsAlive || 0) + 1;
        if (card.turnsAlive >= 3) FX.destroy(s, p, card.uid);
      },
      onEffectAttack: function (s, p) {
        FX.damageAllEnemies(s, p, 2);
        addMem(s, p, 2, 'pollux:attack');
      },
      onEvolve: function (s, p) {
        FX.damageAllEnemies(s, p, 2);
        addMem(s, p, 2, 'pollux:advance');
      },
      onExit: function (s, p) { FX.distributeDamage(s, p, 4, true, true); }
    },

    // 阿格莱雅：衣匠就是她的攻击次数与火力，本体负责把它们养起来。
    {
      id: 'aglaea', name: '裁断的金织·阿格莱雅', faction: 'memoria', type: 'follower', cost: 7,
      attack: 2, health: 6, traits: ['泰坦'], keywords: ['storm'],
      text: '泰坦。极速。衣匠入场时，与其进入双人舞状态。打出效果：消耗2忆质，召唤一个衣匠。进阶效果：消耗2忆质，召唤一个衣匠。退场时：使所有衣匠消失，每消失一个衣匠累积2忆质。攻击时：对所有敌方角色造成x点伤害，x为场上的衣匠数量。',
      onAllyEnter: function (s, p, entering, self) {
        if (!entering || !self || entering.defId !== 'dressmaker') return;
        FX.linkDuet(s, p, self.uid, entering.uid);
      },
      onEnterFromHand: function (s, p) {
        if (!payMem(s, p, 2, 'aglaea:enter')) return;
        FX.summon(s, p, 'dressmaker', 1);
      },
      onAdvance: function (s, p) {
        if (!payMem(s, p, 2, 'aglaea:advance')) return;
        FX.summon(s, p, 'dressmaker', 1);
      },
      onAttack: function (s, p) {
        const n = s.players[p].field.filter(function (c) { return c.defId === 'dressmaker'; }).length;
        if (n > 0) FX.damageAllEnemies(s, p, n);
      },
      onExit: function (s, p) {
        const all = s.players[p].field.filter(function (c) { return c.defId === 'dressmaker'; });
        for (const c of all) {
          FX.vanishCard(s, p, c.uid);
          addMem(s, p, 2, 'aglaea:leave');
        }
      }
    },
    {
      id: 'dressmaker', token: true, name: '衣匠', faction: 'memoria', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['召唤物', '忆灵'], keywords: ['storm'],
      text: '极速。通过其他卡牌效果攻击时：+1/+1，若场上有裁断的金织·阿格莱雅，使其+1/+1。',
      onEffectAttack: function (s, p, card) {
        card.attack += 1;
        card.health += 1;
        card.maxHealth += 1;
        const owner = s.players[p].field.find(function (c) { return c.defId === 'aglaea'; });
        if (owner) {
          owner.attack += 1;
          owner.health += 1;
          owner.maxHealth += 1;
        }
      }
    },

    // 万帷网：召唤忆灵就送突进 + 忆质，是忆灵铺场的加速器。
    {
      id: 'myriad_veil', name: '万帷网', faction: 'memoria', type: 'amulet', cost: 3, duration: 2,
      text: '持续2回合。我方角色召唤忆灵时，使其获得突进并累积2忆质。',
      onAllySummon: function (s, p, watcher, summoned) {
        const def = E.getDef(summoned);
        if (!def.traits || def.traits.indexOf('忆灵') < 0) return;
        summoned.canAttack = true;
        addMem(s, p, 2, 'myriad_veil');
      }
    },

    // 死亡，敬请安眠：双向清场，自己也要吃 4 点。
    {
      id: 'death_sleep_well', name: '死亡，敬请安眠', faction: 'memoria', type: 'spell', cost: 4,
      text: '对场上所有角色造成4点伤害。抽取一张4费角色牌。受到4点伤害，累积4忆质。',
      onPlay: function (s, p) {
        for (let side = 0; side < 2; side++) {
          for (const c of s.players[side].field.slice()) {
            if (E.getDef(c).type !== 'follower') continue;
            FX.damage(s, p, side, c, 4);
          }
        }
        E.cleanupDeaths(s);
        FX.drawFromDeckWhere(s, p, function (def) {
          return def.type === 'follower' && (def.cost || 0) === 4;
        }, 1, 'death_sleep_well');
        FX.damage(s, p, p, null, 4);
        addMem(s, p, 4, 'death_sleep_well');
      }
    },

    // 你好，世界：直接从牌库里捞最贵的那张，费用减半。
    {
      id: 'hello_world', name: '你好，世界', faction: 'memoria', type: 'spell', memoryCost: 10,
      text: '抽取一张牌组中费用最高的卡牌，使其费用减半。',
      onPlay: function (s, p) {
        const side = s.players[p];
        if (!side.deck.length) return;
        let best = null;
        let bestCost = -1;
        for (const c of side.deck) {
          const cost = E.getDef(c).cost || 0;
          if (cost > bestCost) { bestCost = cost; best = c; }
        }
        if (!best) return;
        const idx = side.deck.indexOf(best);
        if (idx < 0) return;
        if (side.hand.length >= 9) return;
        side.deck.splice(idx, 1);
        side.hand.push(best);
        E.emit(s, 'draw', { player: p, uid: best.uid, defId: best.defId, source: 'hello_world' });
        const cut = Math.floor(bestCost / 2);
        if (cut > 0) {
          best.costMod = (best.costMod || 0) - cut;
          emitCostReduce(s, p, best, cut, 'hello_world');
        }
      }
    },

  ], 'memoria');

  // 手牌消失时若带 vanishPing，对敌方牌手造成 1 点伤害
  // 通过包装 vanishHandCard 的 onVanish 机制实现：改名后在引擎里已调 onVanish，
  // 这里补一个全局监听：在 vanish 时检查 vanishPing。
  const originalVanish = E.FX.vanishHandCard;
  // 引擎的 vanishHandCard 内部已触发 onVanish；vanishPing 需要在引擎层处理，故此处不改。
  void originalVanish;

  const MEMORIA_DECK = [
    'memory_extraction', 'memory_extraction', 'crystal_of_radiance',
    'crystal_of_radiance', 'ether_fill', 'ether_fill',
    'lightcone_refraction', 'lightcone_refraction', 'memeticize',
    'memeticize', 'black_swan', 'black_swan',
    'dahlia', 'dahlia', 'mysterious_silence',
    'mysterious_silence', 'director_reyk', 'director_reyk',
    'golden_blood', 'golden_blood', 'night_moon',
    'night_moon', 'xilian', 'xilian',
    'neutral_scout', 'neutral_scout', 'neutral_bullet',
    'neutral_bullet', 'curio_good_cookie', 'curio_good_cookie',
    'curio_prism_dice', 'curio_prism_dice', 'curio_reveal_mirror',
    'curio_reveal_mirror', 'curio_dice_of_chaos', 'curio_dice_of_chaos',
    'char_titan_xiadie', 'aglaea', 'myriad_veil',
    'curio_prism'
  ];

  root.MEMORIA_DECK = MEMORIA_DECK;
  if (typeof module !== 'undefined' && module.exports) module.exports = { deck: MEMORIA_DECK };
})(typeof window !== 'undefined' ? window : globalThis);
