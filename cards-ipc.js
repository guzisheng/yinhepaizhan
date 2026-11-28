/**
 * 星际和平公司阵营卡表
 *
 * 阵营能力：
 *  - 费用可转化为「资本」；消耗资本不足时，不足部分转为等量「负债」
 *  - 回合开始：每有 5 点负债 / 5 点资本，各获得 1 点
 *  - 获得负债时受到等量伤害；获得资本时回复等量血量
 *  - 负债只能通过卡牌效果消除
 *  - 多张卡可提高费用上限
 * 依赖 engine.js。faction: 'ipc'
 */

(function (root) {
  'use strict';

  const E = root.CardEngine || (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) throw new Error('请先加载 engine.js');
  const FX = E.FX;

  function isIPC(s, p) { return s.players[p].faction === 'ipc'; }
  function isStoneheart(card) {
    const def = E.getDef(card);
    return !!(def.traits && def.traits.indexOf('石心十人') >= 0);
  }
  function isStoneheartFollower(card) {
    const def = E.getDef(card);
    return !!(def.type === 'follower' && def.traits && def.traits.indexOf('石心十人') >= 0);
  }
  function find(s, uid) { return uid ? E.findCard(s, uid) : null; }
  function origCost(defId) { const d = E.CARD_DEFS[defId]; return (d && d.cost) || 0; }

  // 托帕的打出效果：召唤账账、消1负债，再消耗2资本给场上所有账账 +1/+0。
  // 进阶时会重触发，因此抽成公共函数。
  function topazEntrance(s, p) {
    FX.summon(s, p, 'numby', 1);
    FX.reduceDebt(s, p, 1, 'topaz:enter');
    FX.spendCapital(s, p, 2, 'topaz:enter');
    for (const c of s.players[p].field) {
      if (c.defId === 'numby') {
        c.attack += 1;
        c.health += 0;
      }
    }
  }

  // 「美学底本」：鉴知赋予的常驻效果。
  // 触发时机只有「攻击敌方牌手」——攻击角色不触发，这一点必须写进卡面：
  // 玩家以前最容易踩的坑就是拿账账去撞对面角色，然后以为效果坏了。
  // 另外无论有没有真珠都要发一个 events，日志里得看得见「发动了」，
  // 否则「场上没有真珠 → 什么都没发生」和「根本没挂上效果」在界面上长得一模一样。
  function giveAesthetics(card) {
    card.aesthetics = true;
    card.onAttackLeader = function (s, p, self) {
      const field = s.players[p].field;
      const pearls = field.filter(function (c) { return c.defId === 'pearl'; });
      const fresh = pearls.filter(function (c) { return !c.evolved; });
      let advanced = 0;
      if (fresh.length > 0) {
        FX.spendCapital(s, p, 1, 'aesthetics');
        const pick = fresh[Math.floor(Math.random() * fresh.length)];
        if (FX.autoEvolve(s, p, pick)) advanced += 1;
      }
      // 刚被自动进阶的那一个也要算进来
      const evolved = s.players[p].field.filter(function (c) {
        return c.defId === 'pearl' && c.evolved;
      }).length;
      let gained = 0;
      if (evolved > 0) {
        FX.gainCapital(s, p, evolved, 'aesthetics');
        gained = evolved;
      }
      FX.emit(s, 'aesthetics', {
        player: p,
        uid: self ? self.uid : null,
        defId: self ? self.defId : null,
        pearlCount: pearls.length,
        advanced: advanced,
        capital: gained
      });
    };
    return card;
  }

  E.registerCards([
    // -------------------------------------------------------------------------
    // 1. 鉴映真珠·真珠 + 鉴知
    // -------------------------------------------------------------------------
    {
      id: 'pearl', name: '鉴映珍珠·真珠', faction: 'ipc', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['石心十人'], keywords: ['guard'],
      text: '守护。打出效果：将一张「鉴知」加入手牌，若剩余的费用不低于2，消耗1费，获得1点资本并自动进阶。进阶时：召唤一张未进阶的鉴映珍珠·真珠，对所有敌方角色造成1点伤害，获得1点资本。',
      onEnterFromHand: function (s, p, card) {
        FX.addToHand(s, p, 'insight', 1);
        if (s.players[p].energy >= 2) {
          s.players[p].energy -= 1;
          FX.gainCapital(s, p, 1, 'pearl:enter');
          FX.autoEvolve(s, p, card);
        }
      },
      onEvolve: function (s, p) {
        FX.summon(s, p, 'pearl', 1);
        FX.damageAllEnemies(s, p, 1);
        FX.gainCapital(s, p, 1, 'pearl:advance');
      }
    },
    {
      id: 'insight', token: true, name: '鉴知', faction: 'ipc', type: 'spell', cost: 1,
      text: '使牌手获得1点资本。选择一个真珠以外的我方角色，使其获得「美学底本」：该角色攻击敌方牌手时，若我方有未进阶的鉴映珍珠·真珠，消耗1点资本使其中1个自动进阶；随后每有1个已进阶的真珠，获得1点资本。',
      needChoice: function (s, p) {
        return {
          kind: 'target', count: 1,
          prompt: '鉴知：选择一个真珠以外的我方角色',
          from: function () {
            return s.players[p].field
              .filter(function (c) { return c.defId !== 'pearl' && !c.stealth; })
              .map(function (c) { return c.uid; });
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        FX.gainCapital(s, p, 1, 'insight');
        const loc = find(s, targetUid);
        if (!loc || loc.player !== p || loc.zone !== 'field' || loc.card.defId === 'pearl') return;
        giveAesthetics(loc.card);
      }
    },

    // -------------------------------------------------------------------------
    // 2. 催讨黄玉·托帕 + 账账
    // -------------------------------------------------------------------------
    {
      id: 'topaz', name: '催讨黄玉·托帕', faction: 'ipc', type: 'follower', cost: 2,
      attack: 2, health: 1, traits: ['石心十人'], keywords: ['rush'],
      text: '突击。打出效果：召唤一张「账账」，消除一点负债；随后消耗2资本，使所有账账获得+1/+0。进阶效果：触发一次打出效果。',
      onEnterFromHand: function (s, p) { topazEntrance(s, p); },
      onAdvance: function (s, p) { topazEntrance(s, p); }
    },
    {
      id: 'numby', token: true, name: '账账', faction: 'ipc', type: 'follower', cost: 2,
      attack: 1, health: 1, traits: ['召唤物'], keywords: ['rush'],
      text: '突击。攻击时：获得1点资本。退场效果：抽一张牌。',
      onAttack: function (s, p) { FX.gainCapital(s, p, 1, 'numby'); },
      onLeave: function (s, p) { FX.draw(s, p, 1); }
    },

    // -------------------------------------------------------------------------
    // 3. 不良资产清算
    // -------------------------------------------------------------------------
    {
      id: 'bad_asset_liquidation', name: '不良资产清算', faction: 'ipc', type: 'spell', cost: 2,
      text: '消除2点负债，获得2点资本。随后，若场上有石心十人，额外抽一张牌。',
      onPlay: function (s, p) {
        FX.reduceDebt(s, p, 2, 'liquidation');
        FX.gainCapital(s, p, 2, 'liquidation');
        if (s.players[p].field.some(isStoneheart)) FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 4. 一切献给琥珀王
    // -------------------------------------------------------------------------
    {
      id: 'all_for_amber', name: '一切献给琥珀王', faction: 'ipc', type: 'spell', cost: 0,
      text: '消耗所有费用，每消耗一点费用获得2资本，本牌获取的资本优先偿还负债。随后抽取一张石心十人。',
      onPlay: function (s, p) {
        const energy = s.players[p].energy;
        s.players[p].energy = 0;
        let total = energy * 2;
        if (total > 0) {
          const payOff = Math.min(s.players[p].debt, total);
          if (payOff > 0) {
            FX.reduceDebt(s, p, payOff, 'amber');
            total -= payOff;
          }
          if (total > 0) FX.gainCapital(s, p, total, 'amber');
        }
        FX.drawFromDeckByTrait(s, p, '石心十人', 1);
      }
    },

    // -------------------------------------------------------------------------
    // 5. 远期合约
    // -------------------------------------------------------------------------
    {
      id: 'forward_contract', name: '远期合约', faction: 'ipc', type: 'spell', cost: 3,
      text: '消耗3点资本，费用上限提高一点。',
      onPlay: function (s, p) {
        FX.spendCapital(s, p, 3, 'forward_contract');
        FX.raiseMaxEnergy(s, p, 1, 'forward_contract');
      }
    },

    // -------------------------------------------------------------------------
    // 6. 强制合作
    // -------------------------------------------------------------------------
    {
      id: 'forced_cooperation', name: '强制合作', faction: 'ipc', type: 'spell', cost: 5,
      text: '敌我双方的费用上限各提高一点。将一半的负债（向下取整）转移至敌方牌手，并使其抽取x张牌并受到x点伤害（若其为星际和平公司玩家，则不受到此伤害），x为转移的负债。',
      onPlay: function (s, p) {
        FX.raiseMaxEnergy(s, p, 1, 'forced_cooperation');
        FX.raiseMaxEnergy(s, 1 - p, 1, 'forced_cooperation');
        const x = Math.floor(s.players[p].debt / 2);
        if (x <= 0) return;
        FX.reduceDebt(s, p, x, 'forced_cooperation');
        // 转移负债：不计入「获得负债」的伤害，改由卡面单独结算
        s.players[1 - p].debt += x;
        E.emit(s, 'debtGain', { player: 1 - p, amount: x, total: s.players[1 - p].debt, reason: 'transfer' });
        FX.draw(s, 1 - p, x);
        if (!isIPC(s, 1 - p)) FX.damageEnemyLeader(s, p, x);
      }
    },

    // -------------------------------------------------------------------------
    // 7. 资产剥离
    // -------------------------------------------------------------------------
    {
      id: 'asset_stripping', name: '资产剥离', faction: 'ipc', type: 'spell', cost: 4,
      text: '获得2资本。使敌方牌手下回合的可用费用-2。我方有石心十人在场时，额外抽一张牌。',
      onPlay: function (s, p) {
        FX.gainCapital(s, p, 2, 'asset_stripping');
        s.players[1 - p].energyPenaltyNextTurn += 2;
        if (s.players[p].field.some(isStoneheart)) FX.draw(s, p, 1);
      }
    },

    // -------------------------------------------------------------------------
    // 8. 典贷翡翠·翡翠
    // -------------------------------------------------------------------------
    {
      id: 'jade', name: '典贷翡翠·翡翠', faction: 'ipc', type: 'follower', cost: 8,
      attack: 1, health: 4, traits: ['石心十人'],
      text: '入场时，抽取一张石心十人角色卡，随后使手牌中的所有石心十人角色卡费用-1。在场时若我方有角色入场，消耗z资本使其被破坏，对所有敌方角色造成一点伤害并使翡翠获得+x/+y（x/y为该角色的攻击力/生命值），随后使牌手获得1费用（z为该角色原始费用的一半）。进阶效果：获得极速，噬血和一回合可攻击2次。触发在场时效果时额外使敌方牌手获得1负债并受到1点伤害（若其为星际和平公司玩家，则不受到此伤害）。',
      onEnter: function (s, p) {
        FX.drawFromDeckWhere(s, p, function (def) {
          return def.type === 'follower' && !!(def.traits && def.traits.indexOf('石心十人') >= 0);
        }, 1, 'jade:enter');
        for (const c of s.players[p].hand) {
          if (isStoneheartFollower(c)) c.costMod -= 1;
        }
      },
      onAllyEnter: function (s, p, entering, self) {
        if (!entering || !self || entering.uid === self.uid) return;
        if (E.getDef(entering).type !== 'follower') return;
        const z = Math.floor(origCost(entering.defId) / 2);
        FX.spendCapital(s, p, z, 'jade');
        const atk = entering.attack;
        const hp = entering.health;
        FX.destroy(s, p, entering.uid);
        FX.damageAllEnemies(s, p, 1);
        self.attack += atk;
        self.health += hp;
        self.maxHealth += hp;
        FX.gainEnergy(s, p, 1);
        if (self.evolved) {
          FX.gainDebt(s, 1 - p, 1, 'jade:evolved', { noDamage: true });
          if (!isIPC(s, 1 - p)) FX.damageEnemyLeader(s, p, 1);
        }
      },
      onAdvance: function (s, p, card) {
        if (card.keywords.indexOf('storm') < 0) card.keywords.push('storm');
        if (card.keywords.indexOf('lifesteal') < 0) card.keywords.push('lifesteal');
        card.extraAttacks = (card.extraAttacks || 0) + 1;
        card.canAttack = true;
      }
    },

    // -------------------------------------------------------------------------
    // 9. 征敛舒俱·舒俱
    // -------------------------------------------------------------------------
    {
      id: 'sugilite', name: '征敛舒俱·舒俱', faction: 'ipc', type: 'follower', cost: 5,
      attack: 2, health: 3, traits: ['石心十人'], effectProof: true, ignoreGuard: true,
      text: '可无视守护发起攻击。不会被效果破坏。打出效果：消耗3资本，使敌人获得3负债，其因阵营能力受到等量伤害。进阶效果：获得极速和+x/+0，x为敌方拥有负债的一半（向下取整）。',
      onEnterFromHand: function (s, p) {
        FX.spendCapital(s, p, 3, 'sugilite');
        // 负债由 gainDebt 按阵营能力造成一次等量伤害（公司玩家也一样），
        // 不再额外 damageEnemyLeader，避免重复扣血。
        FX.gainDebt(s, 1 - p, 3, 'sugilite');
      },
      onAdvance: function (s, p, card) {
        if (card.keywords.indexOf('storm') < 0) card.keywords.push('storm');
        const x = Math.floor(s.players[1 - p].debt / 2);
        card.attack += x;
        card.canAttack = true;
      }
    },

    // -------------------------------------------------------------------------
    // 10. 诡弈砂金·砂金 + 所有，或一无所有
    // -------------------------------------------------------------------------
    {
      id: 'aventurine', name: '诡弈砂金·砂金', faction: 'ipc', type: 'follower', cost: 3,
      attack: 2, health: 3, traits: ['石心十人'], effectProof: true, keywords: ['guard'],
      text: '守护。无法被效果破坏。在场时，每获得2点资本或消除2点负债，使我方牌手获得一点护盾。打出效果：获得2点资本。交战时：对攻击方造成一点伤害并获得2点资本。进阶效果：消除2点负债并获得「所有，或一无所有」。',
      onCapitalGain: function (s, p, card, amount) {
        card.capAccum = (card.capAccum || 0) + amount;
        while (card.capAccum >= 2) {
          card.capAccum -= 2;
          FX.gainShield(s, p, 1);
        }
      },
      onDebtReduce: function (s, p, card, amount) {
        card.debtAccum = (card.debtAccum || 0) + amount;
        while (card.debtAccum >= 2) {
          card.debtAccum -= 2;
          FX.gainShield(s, p, 1);
        }
      },
      onEnterFromHand: function (s, p) { FX.gainCapital(s, p, 2, 'aventurine'); },
      // 交战时：无论主动攻击还是被攻击都发动，opponent 是本次交战的对手
      onClash: function (s, p, card, opponent) {
        if (opponent) FX.damageTarget(s, p, opponent.uid, 1);
        FX.gainCapital(s, p, 2, 'aventurine:clash');
      },
      onAdvance: function (s, p) {
        FX.reduceDebt(s, p, 2, 'aventurine:advance');
        FX.addToHand(s, p, 'all_or_nothing', 1);
      }
    },
    {
      id: 'all_or_nothing', token: true, name: '所有，或一无所有', faction: 'ipc', type: 'spell', cost: 0,
      text: '消耗所有资本，并从以下效果中随机发动x次，x为消耗的资本数。',
      onPlay: function (s, p) {
        const x = s.players[p].capital;
        if (x <= 0) return;
        s.players[p].capital = 0;
        E.emit(s, 'capitalSpend', { player: p, amount: x, total: 0, reason: 'all_or_nothing' });
        for (let i = 0; i < x; i++) {
          const roll = Math.floor(Math.random() * 6);
          if (roll === 0) {
            for (const c of s.players[p].field.slice()) {
              if (E.getDef(c).type === 'follower') FX.damage(s, p, p, c, 1);
            }
          } else if (roll === 1) {
            FX.gainDebt(s, 1 - p, 1, 'all_or_nothing', { noDamage: true });
            if (!isIPC(s, 1 - p)) FX.damageEnemyLeader(s, p, 1);
          } else if (roll === 2) {
            FX.draw(s, p, 1);
          } else if (roll === 3) {
            FX.draw(s, 1 - p, 1);
          } else if (roll === 4) {
            FX.gainDebt(s, p, 2, 'all_or_nothing');
          } else {
            FX.gainCapital(s, p, 2, 'all_or_nothing');
            for (const c of s.players[p].field) {
              if (E.getDef(c).type !== 'follower') continue;
              c.attack += 1; c.health += 1; c.maxHealth += 1;
            }
          }
        }
      }
    },

    // -------------------------------------------------------------------------
    // 11. 戏浪沙金·砂金 + All in
    // -------------------------------------------------------------------------
    {
      id: 'aventurine_summer', name: '戏浪沙金·砂金', faction: 'ipc', type: 'follower', cost: 2,
      attack: 2, health: 2, traits: ['石心十人'],
      text: '在场时，我方角色攻击时或被攻击时，消耗1点资本，使牌手获得1点热意。打出效果：使我方场上所有角色获得突击，消耗4点资本，使牌手获得2点热意并获得潜伏。进阶效果：在场时效果获得的热意提高一点并获得「All in！敬炽烈一夏」。',
      onEnterFromHand: function (s, p, card) {
        for (const c of s.players[p].field) {
          if (E.getDef(c).type === 'follower' && c.keywords.indexOf('rush') < 0) c.keywords.push('rush');
        }
        FX.spendCapital(s, p, 4, 'summer:enter');
        FX.gainHeat(s, p, 2, 'summer:enter');
        card.stealth = true;
      },
      onAllyAttack: function (s, p, card) {
        FX.spendCapital(s, p, 1, 'summer');
        FX.gainHeat(s, p, card.evolved ? 2 : 1, 'summer');
      },
      onAllyAttacked: function (s, p, card) {
        FX.spendCapital(s, p, 1, 'summer');
        FX.gainHeat(s, p, card.evolved ? 2 : 1, 'summer');
      },
      onAdvance: function (s, p) { FX.addToHand(s, p, 'all_in_summer', 1); }
    },
    {
      id: 'all_in_summer', token: true, name: 'All in！敬炽烈一夏', faction: 'ipc', type: 'spell', cost: 0,
      text: '消耗所有热意。对所有敌方角色和牌手分配总计x点伤害（优先分配角色），x为消耗热意的2倍。',
      onPlay: function (s, p) {
        const heat = s.players[p].heat;
        if (heat <= 0) return;
        FX.spendHeat(s, p, heat, 'all_in');
        FX.distributeDamage(s, p, heat * 2, true, true);
      }
    },

    // -------------------------------------------------------------------------
    // 12. 高回报（风险）投资
    // -------------------------------------------------------------------------
    {
      id: 'high_return_investment', name: '高回报（风险）投资', faction: 'ipc', type: 'spell', cost: 1,
      text: '获得3负债，抽2张卡。',
      onPlay: function (s, p) {
        FX.gainDebt(s, p, 3, 'investment');
        FX.draw(s, p, 2);
      }
    },

    // -------------------------------------------------------------------------
    // 13. 翁法罗斯英雄纪 —— 星际和平公司
    // -------------------------------------------------------------------------

    // 赛法利娅：把「通过卡牌效果回费」直接转成资本，配合复制金币/开拓力这类回费卡滚雪球。
    {
      id: 'sephira', name: '诡计的侠盗·赛法利娅', faction: 'ipc', type: 'follower', cost: 3,
      attack: 3, health: 2, traits: ['泰坦'], keywords: ['storm'],
      text: '极速。在场时，我方牌手通过卡牌效果获得费用时，获得等量资本。攻击时：回复一点费用，抽一张牌。进阶时：召唤「贼灵」。',
      onAllyEnergyGain: function (s, p, card, amount) {
        FX.gainCapital(s, p, amount, 'sephira');
      },
      onAttack: function (s, p) {
        FX.gainEnergy(s, p, 1);
        FX.draw(s, p, 1);
      },
      onEvolve: function (s, p) { FX.summon(s, p, 'sprite_thief', 1); }
    },
    {
      id: 'sprite_thief', token: true, name: '贼灵', faction: 'ipc', type: 'follower', cost: 1,
      attack: 1, health: 1, traits: ['召唤物'],
      text: '入场时，回复一点费用并使敌方牌手下回合的可用费用-1。',
      onEnter: function (s, p) {
        FX.gainEnergy(s, p, 1);
        s.players[1 - p].energyPenaltyNextTurn += 1;
      }
    },

    // 翻飞之币：抽到的角色几费就换几点资本，本质是「用牌库换资本」。
    {
      id: 'flipping_coin', name: '翻飞之币', faction: 'ipc', type: 'spell', cost: 2,
      text: '抽取一张角色牌，并获得x点资本，x为此角色牌的费用。',
      onPlay: function (s, p) {
        const got = FX.drawFromDeckWhere(s, p, function (def) {
          return def.type === 'follower';
        }, 1, 'flipping_coin');
        if (got) FX.gainCapital(s, p, origCost(got.defId), 'flipping_coin');
      }
    },

    // 多重身：召唤一张同名卡，是全新实例（身材重置），不复制任何 buff。
    {
      id: 'multiplicity', name: '多重身', faction: 'ipc', type: 'spell', cost: 3,
      text: '消耗3资本，选择一个场上的角色，召唤一张同名卡。',
      needChoice: function () {
        return {
          kind: 'target', count: 1,
          prompt: '多重身：选择一个场上的角色（召唤一张同名卡）',
          from: function (s) {
            const out = [];
            for (let side = 0; side < 2; side++) {
              for (const c of s.players[side].field) {
                if (E.getDef(c).type === 'follower') out.push(c.uid);
              }
            }
            return out;
          }
        };
      },
      onPlay: function (s, p, card, targetUid) {
        const loc = find(s, targetUid);
        if (!loc || loc.zone !== 'field' || E.getDef(loc.card).type !== 'follower') return;
        // 资本不足的部分按阵营能力转为负债（spendCapital 内部处理）
        FX.spendCapital(s, p, 3, 'multiplicity');
        FX.summon(s, p, loc.card.defId, 1);
      }
    },

    // 复制金币：永久道具，每回合白给 2 费，是标准的资本滚利引擎。
    {
      id: 'counterfeit_gold', name: '复制金币', faction: 'ipc', type: 'amulet', cost: 6,
      text: '持续永久。入场时获得4资本，使费用上限+1。回合开始时获得2点额外费用。',
      onEnterFromHand: function (s, p) {
        FX.gainCapital(s, p, 4, 'counterfeit_gold');
        FX.raiseMaxEnergy(s, p, 1, 'counterfeit_gold');
      },
      onTurnStart: function (s, p) { FX.gainEnergy(s, p, 2); }
    },

    {
      id: 'talent_policy', name: '人才激励政策', faction: 'ipc', type: 'spell', cost: 4,
      text: '抽取2张角色牌，使其+1/+1。',
      onPlay: function (s, p) {
        for (let i = 0; i < 2; i++) {
          const got = FX.drawFromDeckWhere(s, p, function (def) {
            return def.type === 'follower';
          }, 1, 'talent_policy');
          if (!got) break;
          got.attack += 1;
          got.health += 1;
          got.maxHealth += 1;
        }
      }
    },

  ], 'ipc');

  const IPC_DECK = [
    'all_for_amber', 'all_for_amber', 'pearl',
    'pearl', 'topaz', 'topaz',
    'bad_asset_liquidation', 'bad_asset_liquidation', 'forward_contract',
    'forward_contract', 'asset_stripping', 'asset_stripping',
    'aventurine', 'aventurine', 'aventurine_summer',
    'aventurine_summer', 'high_return_investment', 'high_return_investment',
    'forced_cooperation', 'forced_cooperation', 'jade',
    'jade', 'sugilite', 'sugilite',
    'neutral_scout', 'neutral_scout', 'neutral_bullet',
    'neutral_bullet', 'curio_good_cookie', 'curio_good_cookie',
    'curio_prism_dice', 'curio_prism_dice', 'curio_reveal_mirror',
    'curio_reveal_mirror', 'curio_dice_of_chaos', 'curio_dice_of_chaos',
    'sephira', 'counterfeit_gold', 'flipping_coin',
    'curio_prism'
  ];

  root.IPC_DECK = IPC_DECK;
  if (typeof module !== 'undefined' && module.exports) module.exports = { deck: IPC_DECK };
})(typeof window !== 'undefined' ? window : globalThis);
