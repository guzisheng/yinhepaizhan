/**
 * 对战 AI（启发式）
 *
 * 不做搜索，只按优先级逐步决策：出牌 → 攻击 → 进阶 → 结束。
 * nextAction 每次只返回一个动作，由外层执行后再问下一步，
 * 这样状态变化（手牌减少、角色已攻击、进阶点耗尽）都能被下一轮看到，不会出现失效的 uid。
 *
 * 需要选择的牌：出牌前调用 E.describeChoice 拿到选择描述，按启发式算好 chosen 随动作一起返回。
 * 动作形如 { type:'play', uid, chosen:{ option } | { targets:[uid|null] } }、
 * { type:'evolve', uid, advanceTarget?, advanceOption? }。
 */
(function (root) {
  'use strict';

  var E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);

  function costOf(card, player) { return E.effectiveCost(card, player); }

  function guardList(state, foe) {
    return state.players[foe].field.filter(function (c) {
      return c.keywords.indexOf('guard') >= 0 && !c.stealth;
    });
  }

  function ignoresGuard(card) {
    return card.keywords.indexOf('ignoreGuard') >= 0 || !!card.ignoreGuard;
  }

  // 某个攻击者当前能打的所有合法目标（已排除潜伏、无法被攻击、以及道具）
  function legalPlan(state, attacker, foe) {
    var guards = guardList(state, foe);
    var ignores = ignoresGuard(attacker);
    var mustHitGuard = guards.length > 0 && !ignores;
    var pool = mustHitGuard
      ? guards
      : state.players[foe].field.filter(function (c) { return !c.stealth; });
    pool = pool.filter(function (c) {
      // 只有角色能被攻击，道具（护符）不行
      return !c.unattackable && E.getDef(c).type === 'follower';
    });
    // 本回合入场的角色（突袭 / 进阶突进）只能攻击敌方角色
    var canFace = !mustHitGuard && !attacker.noLeaderAttack &&
      E.canHitLeader(state, 1 - foe, attacker.uid);
    return { pool: pool, canFace: canFace };
  }

  // ---------------------------------------------------------------------------
  // 选择决策
  // ---------------------------------------------------------------------------

  // 从卡面文本粗估伤害（用于判断能否击杀目标）
  function estimateDamage(card) {
    var def = E.getDef(card);
    var m = /造成\s*(\d+)\s*点/.exec(def.text || '');
    return m ? parseInt(m[1], 10) : 0;
  }

  // 出牌优先级：基础分是费用，这里给「引擎牌 / 联动核心」额外加权。
  // 姬子·启行不是 4 费 1/1，她是星穹列车免费的进阶引擎 + 燃料追击核心。
  function playScore(state, player, card) {
    var def = E.getDef(card);
    var score = costOf(card, player) * 10;
    if (card.defId === 'himeko_departure') score += 45;
    if (def.advanceWithFuel) score += 12;
    if (typeof def.onEnterFromHand === 'function' && /燃料|忆质|资本|协作/.test(def.text || '')) {
      score += 10;
    }
    // 手上有姬子时，给她本体的强化法术优先打出；没有姬子时 needChoice 会挡住。
    if (card.defId === 'joint_crush' &&
      state.players[player].field.some(function (c) { return c.defId === 'himeko_departure'; })) {
      score += 25;
    }
    return score;
  }

  // 进阶优先级：免费 / 燃料进阶、带进阶收益的卡优先于白板高攻。
  function evolveScore(state, player, card) {
    var def = E.getDef(card);
    var score = card.attack * 3 + card.health;
    if (def.freeAdvance || card.freeAdvance) score += 60;
    if (def.advanceWithFuel) score += 18;
    if (def.advanceSpellOptions) score += 50;
    if (def.onAdvance) score += 15;
    if (def.onEvolve) score += 8;
    if (card.defId === 'himeko_departure') score += 80;
    return score;
  }

  // 进阶选项偏好：姬子优先「歼破」把本体变成持续输出核心；
  // 只有场面明显需要群 buff / 双目标伤害时才退而选「裁决」。
  var ADVANCE_OPTION_PREF = {
    himeko_departure: function (state, player, card, spec) {
      var allyCount = state.players[player].field.length;
      var foeCount = state.players[1 - player].field.length;
      if (allyCount >= 3 && foeCount >= 2) return [0, 1];
      return [1, 0];
    },
    trailblazer: function () { return [0]; }
  };

  function planEvolve(state, player, card) {
    var act = { type: 'evolve', uid: card.uid };
    var spec = E.describeAdvanceChoice(state, player, card.uid);
    if (!spec || !spec.legal) return act;
    if (spec.kind === 'option') {
      var pref = ADVANCE_OPTION_PREF[card.defId]
        ? ADVANCE_OPTION_PREF[card.defId](state, player, card, spec)
        : null;
      var order = [];
      if (pref) {
        for (var i = 0; i < pref.length; i++) {
          if (pref[i] >= 0 && pref[i] < spec.options.length && order.indexOf(pref[i]) < 0) {
            order.push(pref[i]);
          }
        }
      }
      for (var j = 0; j < spec.options.length; j++) {
        if (order.indexOf(j) < 0) order.push(j);
      }
      if (order.length) act.advanceOption = order[0];
      return act;
    }
    if (spec.candidates.length) {
      var sorted = spec.candidates.slice().sort(function (a, b) {
        return (b.attack - a.attack) || (b.health - a.health);
      });
      act.advanceTarget = sorted[0].uid;
    } else if (spec.allowLeader) {
      act.advanceTarget = null;
    }
    return act;
  }

  // 特定卡牌的选项偏好（按意愿从高到低排列）
  var OPTION_PREF = {
    // 双轨难题：残血优先治疗分支，否则优先抽牌堆研究
    dual_track_problem: function (state, player) {
      return state.players[player].leaderHp <= 10 ? [0, 1] : [1, 0];
    },
    // 观测命运：手牌少优先抽牌，手牌多优先翻牌
    observe_fate: function (state, player) {
      return state.players[player].hand.length <= 4 ? [2, 0, 1] : [0, 2, 1];
    }
  };

  function pickOptions(state, player, card, spec) {
    var want = spec.count || 1;
    var avail = spec.options.length;
    if (avail < want) return null;
    var pref = OPTION_PREF[card.defId]
      ? OPTION_PREF[card.defId](state, player, spec)
      : null;
    var order = [];
    if (pref) {
      for (var i = 0; i < pref.length; i++) {
        if (pref[i] >= 0 && pref[i] < avail && order.indexOf(pref[i]) < 0) order.push(pref[i]);
      }
    }
    for (var j = 0; j < avail; j++) {
      if (order.indexOf(j) < 0) order.push(j);
    }
    var picks = order.slice(0, want);
    if (picks.length < want) return null;
    return picks;
  }

  function pickTargets(state, player, card, spec) {
    var foe = 1 - player;
    var pool = spec.candidates.slice();
    var picks = [];
    // 候选够就选满 count，不够就把能选的都选上（与 UI 的 mustPick 语义一致）
    var need = Math.min(spec.count || 1, pool.length);

    if (pool.length === 0) {
      if (spec.allowLeader) return [null];
      return null;
    }

    var sample = pool[0];
    if (sample.zone === 'hand') {
      // 焚化这类「烧手牌换资源」：烧掉费用最高的，收益最大
      pool.sort(function (a, b) { return b.cost - a.cost; });
    } else if (sample.side === 'ally') {
      // 我方增益：给攻击力最高的角色
      pool.sort(function (a, b) {
        return (b.attack - a.attack) || (b.health - a.health);
      });
    } else {
      // 敌方：能一击打死的优先，其次攻击力最高，再次血量最低
      var dmg = estimateDamage(card);
      pool.sort(function (a, b) {
        var ka = (dmg > 0 && dmg >= a.health) ? 1 : 0;
        var kb = (dmg > 0 && dmg >= b.health) ? 1 : 0;
        if (ka !== kb) return kb - ka;
        if (b.attack !== a.attack) return b.attack - a.attack;
        return a.health - b.health;
      });
      // 场上没有值得打的角色、而牌手可打时，改打牌手
      if (spec.allowLeader && spec.count === 1) {
        var bestToKill = (dmg > 0 && dmg >= pool[0].health);
        var faceWorth = state.players[foe].leaderHp <= Math.max(dmg, 3);
        if (faceWorth && !bestToKill) return [null];
      }
    }

    if (need === 0) {
      if (spec.allowLeader) return [null];
      return null;
    }

    for (var i = 0; i < need; i++) picks.push(pool[i].uid);
    return picks;
  }

  // 给一张可打出的牌算好选择；返回动作或 null（表示这张牌现在不该打）
  function planPlay(state, player, card) {
    var act = { type: 'play', uid: card.uid };
    var spec = E.describeChoice(state, player, card.uid);
    if (!spec) return act;

    if (spec.kind === 'option') {
      var opts = pickOptions(state, player, card, spec);
      if (!opts) return null;
      act.chosen = { options: opts, option: opts[0] };
      return act;
    }

    var targets = pickTargets(state, player, card, spec);
    if (!targets) return null;
    act.chosen = { targets: targets };
    return act;
  }

  /**
   * 返回下一个动作：
   *  { type: 'play', uid, chosen? }
   *  { type: 'attack', uid, targetUid | null }
   *  { type: 'evolve', uid }
   *  { type: 'end' }
   */
  function nextAction(state, player) {
    if (!state || state.phase === 'over' || state.active !== player) return { type: 'end' };
    var side = state.players[player];
    var foe = 1 - player;
    var foeSide = state.players[foe];

    // --- 1. 出牌：费用为主，但把「引擎牌 / 联动核心」提前 ---
    var playable = side.hand.filter(function (c) { return E.canPlay(state, player, c.uid); });
    if (playable.length > 0) {
      playable.sort(function (a, b) {
        return playScore(state, player, b) - playScore(state, player, a);
      });
      for (var i = 0; i < playable.length; i++) {
        // 决策过程中若有其他效果改了费用/手牌，这里再确认一次，
        // 不允许把当前无法支付的牌交给外层执行。
        if (!E.canPlay(state, player, playable[i].uid)) continue;
        var act = planPlay(state, player, playable[i]);
        // 这张牌算不合法选择（例如没有合适目标）时换下一张
        if (act) return act;
      }
    }

    // --- 2. 进阶：在攻击前完成，让 +1/+1 与进阶收益当回合就能用上 ---
    // 姬子·启行这类免费进阶核心尤其关键：先进阶再让无名客攻击，追击才会发动。
    var candidates = side.field.filter(function (c) { return E.canEvolve(state, player, c.uid); });
    if (candidates.length > 0) {
      candidates.sort(function (a, b) {
        return evolveScore(state, player, b) - evolveScore(state, player, a);
      });
      return planEvolve(state, player, candidates[0]);
    }

    // --- 3. 攻击 ---
    var attackers = side.field.filter(function (c) { return E.canAttack(state, player, c.uid); });
    if (attackers.length > 0) {
      attackers.sort(function (a, b) { return b.attack - a.attack; });

      // 斩杀：全部可攻击角色的攻击力总和足够时，直接打脸
      var total = attackers.reduce(function (a, c) { return a + c.attack; }, 0);
      var firstPlan = legalPlan(state, attackers[0], foe);
      if (firstPlan.canFace && total >= foeSide.leaderHp) {
        return { type: 'attack', uid: attackers[0].uid, targetUid: null };
      }

      for (var k = 0; k < attackers.length; k++) {
        var atk = attackers[k];
        var plan = legalPlan(state, atk, foe);
        if (plan.pool.length > 0) {
          var kill = plan.pool.filter(function (t) { return atk.attack >= t.health; })
            .sort(function (a, b) { return b.attack - a.attack; })[0];
          if (kill) return { type: 'attack', uid: atk.uid, targetUid: kill.uid };
          if (plan.canFace) return { type: 'attack', uid: atk.uid, targetUid: null };
          var wall = plan.pool.slice().sort(function (a, b) { return a.health - b.health; })[0];
          return { type: 'attack', uid: atk.uid, targetUid: wall.uid };
        }
        if (plan.canFace) return { type: 'attack', uid: atk.uid, targetUid: null };
        // 这个角色没有合法目标，换下一个
      }
    }

    return { type: 'end' };
  }

  var api = {
    nextAction: nextAction, planPlay: planPlay, planEvolve: planEvolve,
    playScore: playScore, evolveScore: evolveScore, estimateDamage: estimateDamage
  };
  root.CardAI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
