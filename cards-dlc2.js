/**
 * 卡包二「匹诺康尼」：按卡包原文分七区实装。
 * 依赖 engine.js 与所有阵营卡表，需在它们之后加载。
 *
 * 术语口径（用户确认）：
 *  - 「敌人」= 敌方角色 + 敌方牌手；「敌方角色」只指场上角色。
 *  - 费用 -n 一律是当前费用（costMod）。
 *  - 「退场时」= 一切离场（onExit）；「退场效果」= 被破坏 / 牺牲（onLeave）。
 *  - 学者卡的「本牌研究进度」按打出前计算。
 *  - 黄泉的负面状态 = 灼烧 / 裂伤 / 奥迹 / 触电 / 震荡 / 强烈震荡；死毒是词条不算。
 */
(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function def(card) { return E.getDef(card); }
  function other(p) { return 1 - p; }
  function emit(s, type, data) { E.emit(s, type, data); }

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
    notifyAdded(s, p, card, 'deckSearch');
    emit(s, 'draw', { player: p, uid: card.uid, defId: card.defId, source: 'deckSearch' });
    return card;
  }

  function notifyAdded(s, p, card, source) {
    const d = def(card);
    if (d && typeof d.onAddedToHand === 'function') d.onAddedToHand(s, p, card, source);
  }

  function drawById(s, p, id, mutate) {
    return drawBy(s, p, function (d) { return d.id === id; }, mutate);
  }

  function reduceCost(card, n) { card.costMod = (card.costMod || 0) - n; }
  function buff(card, atk, hp) {
    if (!card) return;
    card.attack += atk;
    card.health += hp;
    card.maxHealth = (card.maxHealth || card.health) + hp;
  }

  // 「所有敌人」= 场上敌方角色 + 敌方牌手。fn(target, targetPlayer)，target=null 为牌手。
  function forEachEnemy(s, p, fn) {
    const ep = other(p);
    for (const c of s.players[ep].field.slice()) {
      if (def(c).type === 'follower') fn(c, ep);
    }
    fn(null, ep);
  }

  function hasNegative(target, tp, s) {
    if (!target) {
      const side = s.players[tp];
      return (side.leaderBurn > 0) || (side.leaderWound > 0) || (side.leaderArcana > 0) ||
        (side.leaderShock > 0) || (side.leaderStagger > 0) || (side.leaderStrongStagger > 0);
    }
    return ['burn', 'wound', 'arcana', 'shock', 'stagger', 'strongStagger']
      .some(function (k) { return (target[k] || 0) > 0; });
  }

  // 统一的状态附加入口，带黄泉减费需要的负面状态通知。
  function applyStatus(s, p, target, tp, kind, n) {
    if (!target) {
      const side = s.players[tp];
      if (kind === 'stagger') {
        side.leaderStagger = (side.leaderStagger || 0) + n;
        if (side.leaderStagger >= 2) { side.leaderStagger = 0; side.leaderStrongStagger = 1; }
      } else {
        const key = 'leader' + (kind === 'shock' ? 'Shock' :
          kind === 'burn' ? 'Burn' : kind === 'wound' ? 'Wound' : 'Arcana');
        side[key] = (side[key] || 0) + n;
      }
      FX.notifyNegativeStatus(s, p, null, tp);
      return;
    }
    target[kind] = (target[kind] || 0) + n;
    if (kind === 'stagger' && target.stagger >= 2) {
      target.stagger = 0;
      target.strongStagger = 1;
    }
    FX.notifyNegativeStatus(s, p, target, tp);
  }

  // 「对所有敌人附加」是一次附加行为：多个目标只让黄泉减费一次。
  function allEnemyStatus(s, p, kind, n) {
    FX.withNegativeStatusBatch(s, function () {
      forEachEnemy(s, p, function (t, tp) { applyStatus(s, p, t, tp, kind, n); });
    });
  }

  // 「结算一次灼烧 / 裂伤」：固定 1 点伤害、层数 -1。
  function settleStatus(s, p, target, tp, kind) {
    if (!target || (target[kind] || 0) <= 0) return;
    target[kind] -= 1;
    FX.damage(s, p, tp, target, 1);
  }

  function refresh(card) { if (card) FX.refreshAttack(card); }

  function grantFreeAdvance(card) { card.freeAdvance = true; }

  function avgPower(list) {
    if (!list.length) return 0;
    let atk = 0, hp = 0;
    list.forEach(function (c) { atk += c.attack || 0; hp += c.health || 0; });
    return (atk + hp) / (2 * list.length);
  }

  E.registerCards([
    // =======================================================================
    // 中立（巡海游侠只是标签，不是阵营）
    // =======================================================================
    {
      id: 'p2_acheron', name: '虚无的自灭·黄泉', faction: 'neutral', type: 'follower', cost: 9,
      attack: 4, health: 4, traits: ['巡海游侠', '令使'], keywords: ['poison', 'rush'],
      text: '死毒 突袭。一回合至多三次：有敌人被赋予负面状态时，本牌费用-1。携带本牌时，牌组中可以携带带有持续伤害的其他职业卡牌至多4张（总和不超过40张）。通过其他效果攻击时，改为对所有敌人造成1点伤害，若其拥有负面状态则改为2点。打出效果：以上效果重复3次。进阶时：若本牌打出时为0费，获得极速。',
      onNegativeStatus: function (s, p, card) {
        if (card.acheronCuts >= 3) return;
        card.acheronCuts = (card.acheronCuts || 0) + 1;
        reduceCost(card, 1);
      },
      onTurnStartInHand: function (s, p, card) { card.acheronCuts = 0; },
      onEnterFromHand: function (s, p, card) {
        // 记录打出瞬间的实际费用，进阶时据此判断是否给极速
        card.playedAtZeroCost = E.effectiveCost(card, p) <= 0;
        for (let k = 0; k < 3; k++) {
          forEachEnemy(s, p, function (t, tp) {
            FX.damage(s, p, tp, t, hasNegative(t, tp, s) ? 2 : 1);
          });
        }
      },
      onEvolve: function (s, p, card) {
        if (!card.playedAtZeroCost) return;
        if (card.keywords.indexOf('storm') < 0) card.keywords.push('storm');
        card.canAttack = true;
      },
      attackOverride: function (s, p) {
        forEachEnemy(s, p, function (t, tp) {
          FX.damage(s, p, tp, t, hasNegative(t, tp, s) ? 2 : 1);
        });
      }
    },
    {
      id: 'p2_boothill', name: '不羁的牛仔·波提欧', faction: 'neutral', type: 'follower', cost: 5,
      attack: 3, health: 2, traits: ['巡海游侠'], keywords: ['storm'],
      text: '极速。在场时若有敌方角色被破坏，则+1/+1。打出效果：将一张「银色弹药」加入手牌。进阶时：触发一次打出效果，随后使所有手牌中的「银色弹药」费用-1。',
      onEnemyDestroyed: function (s, p, card) { buff(card, 1, 1); },
      onEnterFromHand: function (s, p) { FX.addToHand(s, p, 'p2_silver_bullet', 1); },
      onEvolve: function (s, p) {
        FX.addToHand(s, p, 'p2_silver_bullet', 1);
        s.players[p].hand.forEach(function (c) {
          if (c.defId === 'p2_silver_bullet') reduceCost(c, 1);
        });
      }
    },
    {
      id: 'p2_silver_bullet', token: true, name: '银色弹药', faction: 'neutral', type: 'spell', cost: 3,
      needChoice: function () {
        return { kind: 'target', count: 1, from: 'enemyField', prompt: '银色弹药：选择一个敌方角色' };
      },
      text: '对选择的敌方角色造成1点伤害并附着1层裂伤，并使其下回合无法攻击。',
      onPlay: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        FX.damage(s, p, loc.player, loc.card, 1);
        if (loc.card.health > 0) {
          applyStatus(s, p, loc.card, loc.player, 'wound', 1);
          loc.card.cannotAttackUntilTurn = s.turn + 1;
        }
      }
    },
    {
      id: 'p2_golden_hour', name: '「黄金的时刻」', faction: 'neutral', type: 'spell', cost: 1,
      text: '抽取一张牌，随后若手牌不少于5，获得1费用。',
      onPlay: function (s, p) {
        FX.draw(s, p, 1);
        if (s.players[p].hand.length >= 5) FX.gainEnergy(s, p, 1);
      }
    },
    {
      id: 'p2_akaruman', name: '缭乱忍侠·AKA·乱破', faction: 'neutral', type: 'follower', cost: 2,
      attack: 2, health: 2, traits: ['巡海游侠'], keywords: ['rush'],
      text: '突袭。打出效果：抽取一张巡海游侠。进阶效果：使手牌中的一张巡海游侠+1/+1和「打出效果：自动进阶」。',
      onEnterFromHand: function (s, p) { FX.drawFromDeckByTrait(s, p, '巡海游侠', 1); },
      needAdvanceChoice: function () {
        return { kind: 'target', count: 1, from: 'hand',
          prompt: '乱破进阶：选择手牌中的一张巡海游侠' };
      },
      onEvolve: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'hand') return;
        buff(loc.card, 1, 1);
        loc.card.autoEvolveOnPlay = true;
      }
    },
    {
      id: 'p2_fernand', name: '铁尔南', faction: 'neutral', type: 'follower', cost: 3,
      attack: 2, health: 3, traits: ['巡海游侠'], keywords: ['guard', 'rush'],
      text: '守护 突袭。打出效果：抽取一张卡牌。攻击时：使场上其他随机一个巡海游侠对可攻击的目标攻击。',
      onEnterFromHand: function (s, p) { FX.draw(s, p, 1); },
      onAttack: function (s, p) {
        const pool = s.players[p].field.filter(function (c) {
          return c.defId !== 'p2_fernand' && def(c).traits &&
            def(c).traits.indexOf('巡海游侠') >= 0 && E.canAttack(s, p, c.uid);
        });
        if (!pool.length) return;
        const ally = pool[Math.floor(Math.random() * pool.length)];
        const foes = s.players[other(p)].field.filter(function (c) {
          return def(c).type === 'follower' && !c.unattackable && !c.stealth;
        });
        let target = null;
        if (foes.length) target = foes[Math.floor(Math.random() * foes.length)].uid;
        try { E.attack(s, p, ally.uid, target, { viaEffect: true }); } catch (e) { /* 目标非法时跳过 */ }
      }
    },
    {
      id: 'p2_fated_death', name: '命定之死', faction: 'neutral', type: 'spell', cost: 6,
      text: '抽取三张巡海游侠，使其费用-1。',
      onPlay: function (s, p) {
        for (let i = 0; i < 3; i++) {
          const c = FX.drawFromDeckByTrait(s, p, '巡海游侠', 1);
          if (c) reduceCost(c, 1);
        }
      }
    },
    {
      id: 'p2_penacony', name: '盛会之星·匹诺康尼', faction: 'neutral', type: 'amulet', cost: 7,
      duration: 3,
      text: '持续三回合。回合开始时，根据不同阵营触发不同效果：星穹列车获得3开拓燃料并抽一张牌；流光忆庭累积3忆质并抽一张通过消耗忆质打出的卡牌；仙舟联盟协作+3并抽一张角色牌；星核猎手翻开两张牌并抽一张牌；银河学者抽一张牌并使所有手牌研究进度+2；星际和平公司获得3资本并抽取一张消耗资本的牌。',
      onTurnStart: function (s, p, card) {
        const f = s.players[p].faction;
        if (f === 'star_train') { FX.gainFuel(s, p, 3, 'p2_penacony'); FX.draw(s, p, 1); }
        else if (f === 'memoria') {
          FX.gainMemory(s, p, 3, 'p2_penacony');
          FX.drawFromDeckWhere(s, p, function (d) { return d.memoryCost !== undefined; }, 1, 'p2_penacony');
        } else if (f === 'xianzhou') {
          FX.gainCooperation(s, p, 3);
          FX.drawFromDeckWhere(s, p, function (d) { return d.type === 'follower'; }, 1, 'p2_penacony');
        } else if (f === 'starhunter') { FX.revealTop(s, p, 2); FX.draw(s, p, 1); }
        else if (f === 'scholar') { FX.draw(s, p, 1); FX.researchHand(s, p, 2); }
        else if (f === 'ipc') {
          FX.gainCapital(s, p, 3, 'p2_penacony');
          FX.drawFromDeckWhere(s, p, function (d) { return !!d.usesCapital; }, 1, 'p2_penacony');
        }
      }
    },
    {
      id: 'p2_pipipman', name: '皮皮西人', faction: 'neutral', type: 'follower', cost: 3,
      attack: 1, health: 1, traits: ['巡海游侠'],
      text: '打出效果：使所有敌方角色-1/-1。退场效果：抽一张牌。',
      onEnterFromHand: function (s, p) {
        for (const c of s.players[other(p)].field.slice()) {
          if (def(c).type === 'follower') { c.attack -= 1; c.health -= 1; }
        }
        E.cleanupDeaths(s);
      },
      onLeave: function (s, p) { FX.draw(s, p, 1); }
    },
    {
      id: 'p2_sunday', name: '橡木家主·星期日', faction: 'neutral', type: 'follower', cost: 3,
      attack: 3, health: 3, traits: ['巡海游侠'],
      text: '打出效果：召唤一个「猎犬治安官」，随后若手牌或牌组的张数为3的倍数，自动进阶。进阶时：使手牌中所有角色+1/+1。',
      onEnterFromHand: function (s, p, card) {
        FX.summon(s, p, 'p2_hound', 1);
        const side = s.players[p];
        if (side.hand.length % 3 === 0 || side.deck.length % 3 === 0) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        s.players[p].hand.forEach(function (c) {
          if (def(c).type === 'follower') buff(c, 1, 1);
        });
      }
    },
    {
      id: 'p2_hound', token: true, name: '猎犬治安官', faction: 'neutral', type: 'follower', cost: 2,
      attack: 2, health: 2, keywords: ['guard', 'rush'], text: '守护 突袭。'
    },
    {
      id: 'p2_robin', name: '同谐的歌喉·知更鸟', faction: 'neutral', type: 'follower', cost: 8,
      attack: 3, health: 3, traits: ['巡海游侠'],
      text: '在手牌中时，一回合一次：我方角色进阶时，本牌费用-1。打出效果：使其他我方场上的角色+1/+1并回复一次攻击次数。进阶效果：使我方场上未进阶的角色进阶。',
      onAllyAdvanceInHand: function (s, p, card) {
        if (card.robinDiscountTurn === s.turn) return;
        card.robinDiscountTurn = s.turn;
        reduceCost(card, 1);
      },
      onEnterFromHand: function (s, p, card) {
        for (const c of s.players[p].field.slice()) {
          if (c.uid === card.uid || def(c).type !== 'follower') continue;
          buff(c, 1, 1);
          refresh(c);
        }
      },
      onEvolve: function (s, p) {
        for (const c of s.players[p].field.slice()) {
          if (!c.evolved && c.attack !== undefined) FX.autoEvolve(s, p, c);
        }
      }
    },

    // =======================================================================
    // 流光忆庭
    // =======================================================================
    {
      id: 'p2_gallagher', name: '神秘的爪牙·加拉赫', faction: 'memoria', type: 'follower', cost: 4,
      attack: 2, health: 2, keywords: ['rush'],
      text: '突袭。打出效果：累积2点忆质，回复牌手2点血量。进阶效果：对所有敌人造成1点伤害，回复牌手1点血量，随后召唤一个「猎犬治安官」。',
      onEnterFromHand: function (s, p) {
        FX.gainMemory(s, p, 2, 'p2_gallagher');
        FX.healLeader(s, p, 2);
      },
      onEvolve: function (s, p) {
        forEachEnemy(s, p, function (t, tp) { FX.damage(s, p, tp, t, 1); });
        FX.healLeader(s, p, 1);
        FX.summon(s, p, 'p2_hound', 1);
      }
    },
    {
      id: 'p2_sleeping_death', name: '如死亡的沉眠·眠眠', faction: 'memoria', type: 'follower', cost: 6,
      attack: 6, health: 6, traits: ['迷因'], keywords: ['poison', 'rush'],
      text: '迷因 死毒 突袭。击杀敌方角色时，累积2忆质。打出效果：消耗4忆质，获得一回合可攻击三次和无法攻击敌方牌手。',
      onAfterAttack: function (s, p, card, defender, result) {
        if (defender && result && result.defenderHpBefore > 0 && defender.health <= 0) {
          FX.gainMemory(s, p, 2, 'p2_sleeping_death');
        }
      },
      onEnterFromHand: function (s, p, card) {
        if (!FX.hasMemory(s, p, 4)) return;
        FX.spendMemory(s, p, 4, 'p2_sleeping_death');
        card.extraAttacks = 2;
        card.canAttack = true;
        card.noLeaderAttack = true;
      }
    },
    {
      id: 'p2_synesthesia', name: '联觉梦境', faction: 'memoria', type: 'spell', cost: 4,
      text: '抽取2张角色牌，将一张「梦境交织」加入手牌。',
      onPlay: function (s, p) {
        FX.drawFromDeckWhere(s, p, function (d) { return d.type === 'follower'; }, 2, 'p2_synesthesia');
        FX.addToHand(s, p, 'dream_interweave', 1);
      }
    },
    {
      id: 'p2_light_incineration', name: '轻量焚化', faction: 'memoria', type: 'spell', cost: 1,
      needChoice: function () { return { kind: 'target', count: 1, from: 'hand', prompt: '轻量焚化：选择一张手牌洗回牌组' }; },
      text: '选择一张手牌洗回牌组，并获得其费用的忆质，最多4。',
      onPlay: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'hand') return;
        const c = loc.card;
        const gain = Math.min(4, E.effectiveCost(c, p));
        s.players[p].hand.splice(loc.index, 1);
        s.players[p].deck.push(c);
        emit(s, 'shuffleIntoDeck', { player: p, uid: c.uid, defId: c.defId });
        if (gain > 0) FX.gainMemory(s, p, gain, 'p2_light_incineration');
      }
    },
    {
      id: 'p2_memory_screen', name: '记忆筛选', faction: 'memoria', type: 'spell', cost: 0, memoryCost: 6,
      text: '6忆质。抽取一张指定卡牌并使其费用-1。',
      needChoice: function (s, p) {
        return { kind: 'deck', count: 1, prompt: '记忆筛选：从牌组中指定一张牌' };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'deck') return;
        const c = loc.card;
        s.players[p].deck.splice(loc.index, 1);
        if (s.players[p].hand.length < E.HAND_LIMIT) {
          s.players[p].hand.push(c);
          notifyAdded(s, p, c, 'deckChoice');
          reduceCost(c, 1);
          emit(s, 'draw', { player: p, uid: c.uid, defId: c.defId, source: 'deckChoice' });
        }
      }
    },
    {
      id: 'p2_novice_memorant', name: '新手忆者', faction: 'memoria', type: 'follower', cost: 2,
      attack: 1, health: 1, unattackable: true,
      text: '无法被攻击。打出效果：累积2忆质。',
      onEnterFromHand: function (s, p) { FX.gainMemory(s, p, 2, 'p2_novice_memorant'); }
    },
    {
      id: 'p2_memory_void', name: '忆质空洞', faction: 'memoria', type: 'amulet', cost: 3, duration: 2,
      text: '持续2回合。回合开始时消耗2忆质，抽取一张角色牌。',
      onTurnStart: function (s, p) {
        if (!FX.hasMemory(s, p, 2)) return;
        FX.spendMemory(s, p, 2, 'p2_memory_void');
        FX.drawFromDeckWhere(s, p, function (d) { return d.type === 'follower'; }, 1, 'p2_memory_void');
      }
    },

    // =======================================================================
    // 仙舟联盟
    // =======================================================================
    {
      id: 'p2_wangguiren', name: '忘归的游人·忘归人', faction: 'xianzhou', type: 'follower', cost: 6, dot: true,
      attack: 3, health: 5, keywords: ['poison'],
      text: '死毒。打出效果：为所有敌人附加1层灼烧，协作+2，随后若协作不少于10则自动进阶。进阶时：为所有敌人附加1层灼烧，使手牌中原始费用最高的角色+1/+1。',
      onEnterFromHand: function (s, p, card) {
        allEnemyStatus(s, p, 'burn', 1);
        FX.gainCooperation(s, p, 2);
        if (s.players[p].cooperation >= 10) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        allEnemyStatus(s, p, 'burn', 1);
        let best = null;
        s.players[p].hand.forEach(function (c) {
          if (def(c).type === 'follower' && (!best || (def(c).cost || 0) > (def(best).cost || 0))) best = c;
        });
        if (best) buff(best, 1, 1);
      }
    },
    {
      id: 'p2_guiwaifen', name: '街头艺人·桂乃芬', faction: 'xianzhou', type: 'follower', cost: 2, dot: true,
      attack: 1, health: 2, traits: ['捉鬼小队'], keywords: ['rush'],
      text: '捉鬼小队 突袭。入场效果：对所有敌人施加1层灼烧，随后若协作不低于12，自动进阶。进阶时：使所有敌人结算一次灼烧。',
      onEnter: function (s, p, card) {
        allEnemyStatus(s, p, 'burn', 1);
        if (s.players[p].cooperation >= 12) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        forEachEnemy(s, p, function (t, tp) { settleStatus(s, p, t, tp, 'burn'); });
      }
    },
    {
      id: 'p2_qingque', name: '太卜司“掌门”·青雀', faction: 'xianzhou', type: 'follower', cost: 4,
      attack: 2, health: 2, condition: { handSameCost: 4 },
      text: '打出效果：若手牌中有四张原始费用相同的卡牌（不包括打出的此牌）则自动进阶，随后召唤一个「鱼」并使其进阶。进阶时，将一张「帝恒琼玉」加入手牌。',
      onEnterFromHand: function (s, p, card) {
        const tally = {};
        s.players[p].hand.forEach(function (c) {
          if (c.uid === card.uid) return;
          const k = def(c).cost || 0;
          tally[k] = (tally[k] || 0) + 1;
        });
        if (Object.keys(tally).some(function (k) { return tally[k] >= 4; })) FX.autoEvolve(s, p, card);
        const fish = FX.summon(s, p, 'p2_fish', 1);
        const mine = s.players[p].field.filter(function (c) { return c.defId === 'p2_fish'; });
        if (mine.length) FX.autoEvolve(s, p, mine[mine.length - 1]);
      },
      onEvolve: function (s, p) { FX.addToHand(s, p, 'p2_jade_plate', 1); }
    },
    {
      id: 'p2_fish', token: true, name: '鱼', faction: 'xianzhou', type: 'follower', cost: 1,
      attack: 1, health: 1, untargetable: true, text: '潜伏。'
    },
    {
      id: 'p2_jade_plate', token: true, name: '帝恒琼玉', faction: 'xianzhou', type: 'spell', cost: 4,
      text: '召唤「万」「条」「饼」并使其进阶。',
      onPlay: function (s, p) {
        FX.summon(s, p, 'p2_wan', 1);
        FX.summon(s, p, 'p2_tiao', 1);
        FX.summon(s, p, 'p2_bing', 1);
        ['p2_wan', 'p2_tiao', 'p2_bing'].forEach(function (id) {
          const c = s.players[p].field.filter(function (x) { return x.defId === id; }).pop();
          if (c) FX.autoEvolve(s, p, c);
        });
      }
    },
    {
      id: 'p2_wan', token: true, name: '万', faction: 'xianzhou', type: 'follower', cost: 1,
      attack: 1, health: 1, keywords: ['lifesteal'], text: '召唤物 噬血。'
    },
    {
      id: 'p2_tiao', token: true, name: '条', faction: 'xianzhou', type: 'follower', cost: 1,
      attack: 1, health: 1, keywords: ['poison'], text: '召唤物 死毒。'
    },
    {
      id: 'p2_bing', token: true, name: '饼', faction: 'xianzhou', type: 'follower', cost: 1,
      attack: 1, health: 1, keywords: ['guard'], text: '召唤物 守护。'
    },
    {
      id: 'p2_huohuo', name: '十王判官·藿藿', faction: 'xianzhou', type: 'follower', cost: 4, dot: true,
      attack: 2, health: 2, traits: ['捉鬼小队'],
      text: '捉鬼小队。打出效果：召唤「尾巴大爷」并回复牌手4点血量，随后若协作不低于15，则自动进阶。进阶时：使场上所有角色+1/+1。',
      onEnterFromHand: function (s, p, card) {
        FX.summon(s, p, 'p2_tail_lord', 1);
        FX.healLeader(s, p, 4);
        if (s.players[p].cooperation >= 15) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        for (const c of s.players[p].field.slice()) if (def(c).type === 'follower') buff(c, 1, 1);
      }
    },
    {
      id: 'p2_tail_lord', token: true, name: '尾巴大爷', faction: 'xianzhou', type: 'follower', cost: 4,
      attack: 2, health: 2, keywords: ['rush', 'lifesteal'], traits: ['召唤物', '岁阳'],
      text: '召唤物·岁阳 突袭 噬血。攻击时：为所有敌人附加一层灼烧。',
      onAttack: function (s, p) { allEnemyStatus(s, p, 'burn', 1); }
    },
    {
      id: 'p2_wujianrenshu', name: '无间刃树', faction: 'xianzhou', type: 'spell', cost: 4,
      needChoice: function () { return { kind: 'target', count: 1, from: 'enemyField', prompt: '无间刃树：选择一个敌方角色' }; },
      text: '破坏一个敌方角色并回复x点血量，x为其原始费用。随后若协作不低于10，抽取一张角色牌。',
      onPlay: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        const cost = def(loc.card).cost || 0;
        if (FX.destroy(s, p, targetUid)) FX.healLeader(s, p, cost);
        if (s.players[p].cooperation >= 10) {
          FX.drawFromDeckWhere(s, p, function (d) { return d.type === 'follower'; }, 1, 'p2_wujianrenshu');
        }
      }
    },
    {
      id: 'p2_prison', name: '幽囚狱', faction: 'xianzhou', type: 'amulet', cost: 4, duration: 3, dot: true,
      text: '持续三回合。回合开始时召唤一个「幽囚狱武弁」。退场效果：召唤一个金人勾魂使。',
      onTurnStart: function (s, p) { FX.summon(s, p, 'p2_prison_guard', 1); },
      onLeave: function (s, p) { FX.summon(s, p, 'p2_emissary', 1); }
    },
    {
      id: 'p2_prison_guard', token: true, name: '幽囚狱武弁', faction: 'xianzhou', type: 'follower', cost: 2,
      attack: 2, health: 2, keywords: ['rush'],
      text: '突袭。攻击时：若攻击敌方角色，对其附加一层「震荡」。',
      onAttack: function (s, p, card, target) {
        if (target && target.health > 0) applyStatus(s, p, target, other(p), 'stagger', 1);
      }
    },
    {
      id: 'p2_emissary', token: true, name: '金人勾魂使', faction: 'xianzhou', type: 'follower', cost: 6,
      attack: 5, health: 5, keywords: ['rush'], traits: ['金人'],
      text: '金人 突袭。优先攻击拥有强烈震荡的敌方角色。入场时，对所有敌方角色造成2点伤害并附加一层「震荡」。',
      onEnter: function (s, p) {
        FX.withNegativeStatusBatch(s, function () {
          for (const c of s.players[other(p)].field.slice()) {
            if (def(c).type !== 'follower') continue;
            FX.damage(s, p, other(p), c, 2);
            if (c.health > 0) applyStatus(s, p, c, other(p), 'stagger', 1);
          }
        });
      }
    },
    {
      id: 'p2_golden_alley', name: '金人巷', faction: 'xianzhou', type: 'amulet', cost: 5, duration: 3, dot: true,
      text: '持续三回合。回合开始时抽取一张角色牌并回复2血量。入场效果：召唤一个金人勾魂使。',
      onTurnStart: function (s, p) {
        FX.drawFromDeckWhere(s, p, function (d) { return d.type === 'follower'; }, 1, 'p2_golden_alley');
        FX.healLeader(s, p, 2);
      },
      onEnter: function (s, p) { FX.summon(s, p, 'p2_emissary', 1); }
    },

    // =======================================================================
    // 星穹列车
    // =======================================================================
    {
      id: 'p2_clock_legacy', name: '钟表匠的遗产', faction: 'star_train', type: 'spell', cost: 5, usesFuel: true,
      text: '抽取一张费用不低于4的无名客，使其获得「在手牌中时若消耗开拓燃料，则减少等量费用」。',
      onPlay: function (s, p) {
        const c = FX.drawFromDeckWhere(s, p, function (d) {
          return d.traits && d.traits.indexOf('无名客') >= 0 && (d.cost || 0) >= 4;
        }, 1, 'p2_clock_legacy');
        if (c) c.onFuelSpentInHandLocal = true;
      }
    },
    {
      id: 'p2_clock_boy', name: '钟表小子', faction: 'star_train', type: 'follower', cost: 1,
      attack: 1, health: 1, keywords: ['rush'],
      text: '突袭。入场时：将一张钟表把戏加入手牌。退场时：将一张钟表小子洗入牌组。',
      onEnter: function (s, p, card) {
        FX.addToHand(s, p, 'clock_trick', 1);
        s.players[p].clockBoysEntered = (s.players[p].clockBoysEntered || 0) + 1;
      },
      onExit: function (s, p) { FX.shuffleNewIntoDeck(s, p, 'p2_clock_boy', 1); }
    },
    {
      id: 'p2_dream_town', name: '美梦小镇', faction: 'star_train', type: 'spell', cost: 3,
      text: '将两张钟表小子加入手牌，使其费用-1。',
      onPlay: function (s, p) {
        FX.addToHand(s, p, 'p2_clock_boy', 2, function (c) { reduceCost(c, 1); });
      }
    },
    {
      id: 'p2_silver_rail', name: '银轨铺设', faction: 'star_train', type: 'spell', cost: 2,
      text: '将一张无名客加入手牌。',
      onPlay: function (s, p) {
        const c = FX.drawFromDeckWhere(s, p, function (d) {
          return d.traits && d.traits.indexOf('无名客') >= 0;
        }, 1, 'p2_silver_rail');
        if (!c) FX.addToHand(s, p, 'p2_clock_boy', 1);
      }
    },
    {
      id: 'p2_mikhail', name: '钟表匠·米哈伊尔', faction: 'star_train', type: 'follower', cost: 5,
      attack: 3, health: 3,
      text: '打出效果：将一张钟表小子加入手牌，召唤一个「钟表小子」。进阶效果：消耗x点开拓燃料，对敌方牌手造成x点伤害，x为本场战斗中入场的钟表小子数量。',
      onEnterFromHand: function (s, p) {
        FX.addToHand(s, p, 'p2_clock_boy', 1);
        FX.summon(s, p, 'p2_clock_boy', 1);
      },
      onEvolve: function (s, p) {
        const x = Math.max(0, s.players[p].clockBoysEntered || 0);
        if (x > 0 && FX.spendFuel(s, p, x, 'p2_mikhail')) FX.damageEnemyLeader(s, p, x);
      }
    },
    {
      id: 'p2_dream_reef', name: '流梦礁', faction: 'star_train', type: 'amulet', cost: 4, duration: 3,
      text: '持续三回合。回合开始时将一张本场战斗中被破坏的无名客加入手牌。',
      onTurnStart: function (s, p) {
        const ids = s.players[p].defeatedNameless || [];
        if (!ids.length) return;
        FX.addToHand(s, p, ids[ids.length - 1], 1);
      }
    },
    {
      id: 'p2_sunday_train', name: '重新踏步·星期日', faction: 'star_train', type: 'follower', cost: 2,
      attack: 2, health: 2, traits: ['无名客'],
      text: '无名客。入场效果：将一张无名客加入手牌，随后消耗4开拓燃料自动进阶。进阶时：使手牌中所有无名客+1/+1，使场上所有召唤物+1/+1。',
      onEnter: function (s, p, card) {
        FX.drawFromDeckWhere(s, p, function (d) {
          return d.traits && d.traits.indexOf('无名客') >= 0;
        }, 1, 'p2_sunday_train');
        if (FX.spendFuel(s, p, 4, 'p2_sunday_train')) FX.autoEvolve(s, p, card);
      },
      onEvolve: function (s, p) {
        s.players[p].hand.forEach(function (c) {
          if (def(c).traits && def(c).traits.indexOf('无名客') >= 0) buff(c, 1, 1);
        });
        s.players[p].field.forEach(function (c) {
          if (def(c).traits && def(c).traits.indexOf('召唤物') >= 0) buff(c, 1, 1);
        });
      }
    },

    // =======================================================================
    // 星核猎手
    // =======================================================================
    {
      id: 'p2_oak_borer', name: '可能性·橡木鸣蛀', faction: 'starhunter', type: 'spell', cost: 4,
      traits: ['可能性'],
      text: '可能性。被翻开时将一张真蛰虫加入预见区。打出效果：召唤2个真蛰虫，使其获得极速。',
      onReveal: function (s, p) {
        FX.addToForesight(s, p, E.makeCard('true_stingbug'), false);
      },
      onPlay: function (s, p) {
        FX.summon(s, p, 'true_stingbug', 2, false, function (c) {
          if (!c.keywords.includes('storm')) c.keywords.push('storm');
        });
      }
    },
    {
      id: 'p2_mending_moment', name: '可能性·弥补的一瞬', faction: 'starhunter', type: 'spell', cost: 2,
      traits: ['可能性'],
      text: '被翻开时，将一张预见区的卡牌加入手牌。打出效果：将一张向火飞萤·流萤加入手牌并使其费用-2。',
      onReveal: function (s, p) {
        FX.requestForesightChoice(s, p, {
          count: 1, min: 1, prompt: '弥补的一瞬：选择一张预见区的牌加入手牌',
          onResolve: function (picked) {
            if (picked[0]) FX.moveForesightToHand(s, p, picked[0]);
          }
        });
      },
      onPlay: function (s, p) {
        FX.addToHand(s, p, 'firefly', 1, function (c) { reduceCost(c, 2); });
      }
    },
    {
      id: 'p2_reverse', name: '终末的逆行', faction: 'starhunter', type: 'spell', cost: 6,
      text: '抽取两张可能性，随后从牌底翻开x张，x为抽取的可能性的原始费用总和。',
      onPlay: function (s, p) {
        let sum = 0;
        for (let i = 0; i < 2; i++) {
          const c = FX.drawFromDeckByTrait(s, p, '可能性', 1);
          if (c) sum += def(c).cost || 0;
        }
        for (let i = 0; i < sum; i++) FX.revealBottom(s, p);
      }
    },
    {
      id: 'p2_doomsday', name: '末日幻影', faction: 'starhunter', type: 'amulet', cost: 6,
      duration: 24, effectProof: true,
      text: '持续24回合。无法被效果破坏。每翻开一张牌组的卡牌，持续回合-1。打出效果：抽取一张可能性，使其获得「使用后洗回牌组」。退场效果：对敌方牌手造成x点伤害，x为敌方牌手血量-1。',
      onAnyReveal: function (s, p, card) {
        card.duration = Math.max(0, card.duration - 1);
        if (card.duration <= 0) E.leaveField(s, p, card, 'expired');
      },
      onEnterFromHand: function (s, p) {
        const c = FX.drawFromDeckByTrait(s, p, '可能性', 1);
        if (c) c.reusableSpell = true;
      },
      onLeave: function (s, p) {
        const hp = s.players[other(p)].leaderHp;
        if (hp > 1) FX.damageEnemyLeader(s, p, hp - 1);
      }
    },
    {
      id: 'p2_reverse_galaxy', name: '逆行银河', faction: 'starhunter', type: 'spell', cost: 2,
      text: '将一张终末的群猫加入手牌并使其费用-1。',
      onPlay: function (s, p) {
        FX.addToHand(s, p, 'final_cats', 1, function (c) { reduceCost(c, 1); });
      }
    },
    {
      id: 'p2_omen_vanguard', name: '厄兆先锋', faction: 'starhunter', type: 'follower', cost: 2,
      attack: 2, health: 1, keywords: ['rush'],
      text: '突袭。打出效果：翻开一张牌，随后洗切卡组。进阶效果：触发一次打出效果。',
      onEnterFromHand: function (s, p) { FX.revealTop(s, p, 1); E.shuffleDeck(s, p); },
      onEvolve: function (s, p) { FX.revealTop(s, p, 1); E.shuffleDeck(s, p); }
    },
    {
      id: 'p2_funeral_attendant', name: '葬仪知宾', faction: 'starhunter', type: 'follower', cost: 7,
      attack: 2, health: 5, keywords: ['poison', 'guard'],
      text: '死毒 守护。一回合一张，有卡牌从预见区加入手牌时，使其费用变为0。打出效果：将敌方场上一张角色卡加入预见区，随后若预见区的卡牌数量不低于10，则获得进阶不消耗进阶次数。进阶效果：将一张预见区的卡牌加入手牌。',
      onTurnStart: function (s, p, card) { card.attendantUsed = false; },
      onForesightToHand: function (s, p, observer, moved) {
        if (observer.attendantUsed) return;
        observer.attendantUsed = true;
        moved.costMod = -(def(moved).cost || 0) - (moved.costMod || 0);
      },
      onEnterFromHand: function (s, p, card) {
        FX.requestHandChoice(s, p, {
          count: 1, min: 1, cards: s.players[other(p)].field.filter(function (c) {
            return def(c).type === 'follower';
          }),
          prompt: '葬仪知宾：选择一张敌方角色加入预见区',
          onResolve: function (picked) {
            if (!picked[0]) return;
            const loc = E.findCard(s, picked[0].uid);
            if (!loc || loc.zone !== 'field') return;
            s.players[loc.player].field.splice(loc.index, 1);
            FX.addToForesight(s, loc.player, picked[0], false);
            if (s.players[p].foresight.length >= 10) grantFreeAdvance(card);
          }
        });
      },
      onEvolve: function (s, p) {
        FX.requestForesightChoice(s, p, {
          count: 1, min: 1, prompt: '葬仪知宾：选择一张预见区的牌加入手牌',
          onResolve: function (picked) {
            if (picked[0]) FX.moveForesightToHand(s, p, picked[0], function (c) { c.costMod = -(def(c).cost || 0) - (c.costMod || 0); });
          }
        });
      }
    },

    // =======================================================================
    // 银河学者
    // =======================================================================
    {
      id: 'p2_chadwick_dream', name: '查德威克之梦', faction: 'scholar', type: 'spell', cost: 5, keywords: ['research'],
      costRule: function (s, p, card) { return Math.max(0, (def(card).cost || 0) - (card.research || 0)); },
      text: '费用-x，x为本牌的研究进度。对随机敌方角色造成3点伤害，随后抽一张牌。',
      onPlay: function (s, p) {
        FX.damageRandomFollower(s, p, 3);
        FX.draw(s, p, 1);
      }
    },
    {
      id: 'p2_virtual_tree', name: '虚数之树理论', faction: 'scholar', type: 'spell', cost: 1, keywords: ['research'],
      needChoice: function () { return { kind: 'target', count: 1, from: 'hand', prompt: '虚数之树理论：选择一张手牌' }; },
      text: '指定一个手牌，使其研究进度+1，随后若本牌的研究进度不低于5，抽一张牌。',
      onPlay: function (s, p, card, targetUid) {
        const researchBefore = card.research || 0;
        const loc = E.findCard(s, targetUid);
        if (loc && loc.zone === 'hand') FX.researchSelf(s, p, loc.card, 1);
        if (researchBefore >= 5) FX.draw(s, p, 1);
      }
    },
    {
      id: 'p2_wubbao_burst', name: '呜呜伯大爆发', faction: 'scholar', type: 'spell', cost: 5, keywords: ['research'],
      text: '召唤2个呜呜伯并触发其打出效果，若本牌的研究进度不低于10，额外使其进阶。',
      onPlay: function (s, p, card) {
        const researchBefore = card.research || 0;
        FX.summon(s, p, 'wubbaboo', 2);
        const wubs = s.players[p].field.filter(function (c) { return c.defId === 'wubbaboo'; });
        wubs.forEach(function (c) {
          const d = def(c);
          if (typeof d.onEnterFromHand === 'function') d.onEnterFromHand(s, p, c);
        });
        if (researchBefore >= 10) wubs.forEach(function (c) { FX.autoEvolve(s, p, c); });
      }
    },
    {
      id: 'p2_wubbao_keeper', name: '呜呜伯饲养员', faction: 'scholar', type: 'follower', cost: 3,
      attack: 2, health: 2,
      text: '在场时，若有呜呜伯入场，使所有手牌的研究进度+1。打出效果：将一张呜呜伯加入手牌，将一张呜呜伯洗入牌库。',
      onAllyEnter: function (s, p, observer, entering) {
        if (entering.defId === 'wubbaboo') FX.researchHand(s, p, 1);
      },
      onEnterFromHand: function (s, p) {
        FX.addToHand(s, p, 'wubbaboo', 1);
        FX.shuffleNewIntoDeck(s, p, 'wubbaboo', 1);
      }
    },
    {
      id: 'p2_ruan_mei_reward', name: '阮·梅的奖励', faction: 'scholar', type: 'spell', cost: 3, keywords: ['research'],
      text: '抽取2张手牌，若本牌的研究进度不低于6，则回复2费用并回复2点血量，额外使所有手牌的研究进度+1。',
      onPlay: function (s, p, card) {
        const researchBefore = card.research || 0;
        FX.draw(s, p, 2);
        if (researchBefore >= 6) {
          FX.gainEnergy(s, p, 2);
          FX.healLeader(s, p, 2);
          FX.researchHand(s, p, 1);
        }
      }
    },
    {
      id: 'p2_string_sound', name: '弦音', faction: 'scholar', type: 'spell', cost: 2, keywords: ['research'],
      text: '将一张生命的天才·阮·梅加入手牌，随后若本牌的研究进度不低于5，则使其费用-1；若不低于10，则使其研究进度+3并获得「进阶时不消耗进阶次数」。',
      onPlay: function (s, p, card) {
        const researchBefore = card.research || 0;
        const c = FX.addToHand(s, p, 'ruan_mei', 1);
        if (!c) return;
        if (researchBefore >= 5) reduceCost(c, 1);
        if (researchBefore >= 10) { FX.researchSelf(s, p, c, 3); grantFreeAdvance(c); }
      }
    },
    {
      id: 'p2_boundary', name: '划定边界', faction: 'scholar', type: 'spell', cost: 7, keywords: ['research'],
      costRule: function (s, p, card) { return Math.max(0, (def(card).cost || 0) - (card.research || 0)); },
      needChoice: function () { return { kind: 'target', count: 1, from: 'allyField', prompt: '划定边界：选择一个我方角色' }; },
      text: '费用-x，x为本牌的研究进度。选择一个场上的我方角色，使其获得极速和+1/+1。',
      onPlay: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        if (!loc.card.keywords.includes('storm')) loc.card.keywords.push('storm');
        buff(loc.card, 1, 1);
      }
    },

    // =======================================================================
    // 星际和平公司
    // =======================================================================
    {
      id: 'p2_fractured_base', name: '碎裂基石', faction: 'ipc', type: 'spell', cost: 1, usesCapital: true,
      needChoice: function (s, p) {
        return { kind: 'target', count: 1, from: function (st, pl) {
          return st.players[pl].field.filter(function (c) {
            return def(c).traits && def(c).traits.indexOf('石心十人') >= 0;
          }).map(function (c) { return c.uid; });
        }, prompt: '碎裂基石：选择一只我方石心十人' };
      },
      text: '破坏我方场上一个石心十人角色，随后获得x资本，x为被破坏角色原始费用的两倍，最高不超过6。',
      onPlay: function (s, p, card, targetUid) {
        const loc = E.findCard(s, targetUid);
        if (!loc || loc.zone !== 'field') return;
        const cost = def(loc.card).cost || 0;
        if (FX.destroy(s, p, targetUid)) FX.gainCapital(s, p, Math.min(6, cost * 2), 'p2_fractured_base');
      }
    },
    {
      id: 'p2_diamond_directive', name: '钻石的授意', faction: 'ipc', type: 'spell', cost: 4, usesCapital: true,
      text: '将随机两张本场战斗中被破坏的石心十人角色加入手牌，随后消耗5资本，使其费用-1。',
      onPlay: function (s, p) {
        const ids = s.players[p].defeated.filter(function (r) {
          const d = E.CARD_DEFS[r.defId];
          return d && d.traits && d.traits.indexOf('石心十人') >= 0;
        }).map(function (r) { return r.defId; }).slice(-2);
        const cards = ids.map(function (id) { return FX.addToHand(s, p, id, 1); }).filter(Boolean);
        if (FX.spendCapital(s, p, 5, 'p2_diamond_directive')) {
          cards.forEach(function (c) { reduceCost(c, 1); });
        }
      }
    },
    {
      id: 'p2_faith_hammer', name: '信仰的重锤', faction: 'ipc', type: 'spell', cost: 5, usesCapital: true,
      text: '消耗10资本，对所有敌人造成5点伤害并获得5点护盾。',
      onPlay: function (s, p) {
        if (!FX.spendCapital(s, p, 10, 'p2_faith_hammer')) return;
        forEachEnemy(s, p, function (t, tp) { FX.damage(s, p, tp, t, 5); });
        FX.gainShield(s, p, 5);
      }
    },
    {
      id: 'p2_jade_price', name: '典贷的代价', faction: 'ipc', type: 'spell', cost: 4, usesCapital: true,
      text: '消耗6资本，将牌组中的一张典贷翡翠·翡翠加入手牌并使其费用-1。',
      onPlay: function (s, p) {
        if (!FX.spendCapital(s, p, 6, 'p2_jade_price')) return;
        const c = drawById(s, p, 'jade', function (x) { reduceCost(x, 1); });
        if (!c) FX.addToHand(s, p, 'jade', 1, function (x) { reduceCost(x, 1); });
      }
    },
    {
      id: 'p2_credit_issue', name: '信用点发行', faction: 'ipc', type: 'spell', cost: 3, usesCapital: true,
      text: '获得4资本，抽取一张消耗资本的卡牌。',
      onPlay: function (s, p) {
        FX.gainCapital(s, p, 4, 'p2_credit_issue');
        FX.drawFromDeckWhere(s, p, function (d) { return !!d.usesCapital; }, 1, 'p2_credit_issue');
      }
    },
    {
      id: 'p2_stone_trial', name: '石心审判', faction: 'ipc', type: 'amulet', cost: 5, duration: 3, usesCapital: true,
      text: '持续三回合。回合开始时，消耗3资本并按顺序触发：抽两张牌并回复2护盾；消除3负债并回复3血量；使手牌中所有石心十人角色费用-1。',
      onTurnStart: function (s, p, card) {
        if (!FX.spendCapital(s, p, 3, 'p2_stone_trial')) return;
        // 三个回合按 1→2→3 顺序各触发一段，而不是每回合全触发
        card.trialStep = (card.trialStep || 0) + 1;
        if (card.trialStep === 1) {
          FX.draw(s, p, 2);
          FX.gainShield(s, p, 2);
        } else if (card.trialStep === 2) {
          FX.reduceDebt(s, p, 3, 'p2_stone_trial');
          FX.healLeader(s, p, 3);
        } else if (card.trialStep === 3) {
          s.players[p].hand.forEach(function (c) {
            if (def(c).traits && def(c).traits.indexOf('石心十人') >= 0) reduceCost(c, 1);
          });
        }
      }
    },
    {
      id: 'p2_aventurine', name: '诡弈砂金·砂金·解放', faction: 'ipc', type: 'follower', cost: 7,
      attack: 7, health: 7, traits: ['石心十人'], keywords: ['poison', 'ignoreGuard'],
      text: '石心十人 无视守护攻击 死毒。敌方回合结束时，若我方诡弈之骰的（攻击力总和+生命值总和）/2大于敌方的该值，对所有敌人造成差值点伤害（最大6）；随后使所有诡弈之骰退场，每退场一个获得1资本，若这次资本总和大于7且未进阶，则回合开始时自动进阶。打出效果：在双方场上召唤诡弈之骰直至战场上限，随后花费4资本，使我方场上所有角色+2/+2。进阶时：触发一次打出效果。',
      dicePhase: function (s, p) {
        const mine = s.players[p].field.filter(function (c) { return c.defId === 'p2_die'; });
        const foes = s.players[other(p)].field.filter(function (c) { return c.defId === 'p2_die'; });
        const diff = avgPower(mine) - avgPower(foes);
        if (diff > 0) {
          forEachEnemy(s, p, function (t, tp) { FX.damage(s, p, tp, t, Math.min(6, Math.ceil(diff))); });
        }
        let gained = 0;
        [p, other(p)].forEach(function (owner) {
          s.players[owner].field.filter(function (c) { return c.defId === 'p2_die'; })
            .slice().forEach(function (c) {
              E.leaveField(s, owner, c, 'vanished');
              if (owner === p) gained += 1;
            });
        });
        if (gained) FX.gainCapital(s, p, gained, 'p2_aventurine:dice');
        if (gained > 7) {
          const loc = E.findCard(s, (s.players[p].field.find(function (c) { return c.defId === 'p2_aventurine'; }) || {}).uid);
          if (loc && !loc.card.evolved) loc.card.pendingFreeAdvance = true;
        }
      },
      onEnemyTurnEnd: function (s, p, card) { card.dicePhase(s, p); },
      onTurnStart: function (s, p, card) {
        if (card.pendingFreeAdvance) { card.pendingFreeAdvance = false; FX.autoEvolve(s, p, card); }
      },
      onEnterFromHand: function (s, p) {
        [p, other(p)].forEach(function (owner) {
          while (s.players[owner].field.length < 5) FX.summon(s, owner, 'p2_die', 1);
        });
        if (FX.spendCapital(s, p, 4, 'p2_aventurine')) {
          for (const c of s.players[p].field.slice()) {
            if (def(c).type === 'follower') buff(c, 2, 2);
          }
        }
      },
      onEvolve: function (s, p, card) { card.onEnterFromHand(s, p, card); }
    },
    {
      id: 'p2_die', token: true, name: '诡弈之骰', faction: 'ipc', type: 'follower', cost: 6,
      attack: 1, health: 1, keywords: ['guard'], canAttackToken: true,
      cannotAttack: true, effectProof: true,
      text: '召唤物 守护 无法攻击 无法被效果破坏。入场时+x/+x，x为1至5的随机整数。',
      onEnter: function (s, p, card) {
        const x = 1 + Math.floor(Math.random() * 5);
        buff(card, x, x);
      }
    }
  ]);

  // 钟表匠的遗产：手牌中消耗燃料时等量减费（引擎已有 onFuelSpentInHand 钩子）
  const legacyDef = E.CARD_DEFS.p2_clock_legacy;
  if (legacyDef) {
    legacyDef.onFuelSpentInHand = function (s, p, card, n) {
      if (card.onFuelSpentInHandLocal) reduceCost(card, n);
    };
  }

  if (typeof module !== 'undefined') module.exports = {};
})(typeof window !== 'undefined' ? window : globalThis);
