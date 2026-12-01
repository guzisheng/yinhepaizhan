/**
 * 房间号 PvP：云数据库轮询 + 全状态快照同步。
 *
 * 设计要点：
 * - 房间号即入口；创建者坐 0 号位，加入者坐 1 号位。
 * - 双方只上传自己的牌组配置；房主在客人加入后创建唯一一份对局状态。
 * - 状态由「当前行动方」本地结算后整份上传，另一方轮询覆盖渲染，避免随机数分叉。
 */
(function (root) {
  'use strict';

  const E = root.CardEngine;
  const CFG = {
    endpoint: 'https://hsr-card-battle.app.workbuddy.host',
    oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
    publishableKey: 'wbpk_0n3MYYImoHuWzc816d5ann_GgcGU6RU05PzT77QwZFZ3otgNzPWCUyp'
  };
  const TABLE = 'pvp_rooms';
  // 抢到开局权后超过这个时间还没写出对局状态，就认为抢锁的一方掉线，允许接管。
  const START_CLAIM_TTL = 6000;

  let cloud = null;
  try {
    cloud = root.WorkBuddyCloud.createWorkBuddyCloud(CFG);
  } catch (err) {
    console.error('PvP 云服务初始化失败', err);
  }

  const session = {
    code: null, token: null, seat: null, status: null,
    version: -1, lastStateJson: '', timer: null,
    setup: null, hooked: false, originals: {}, onChange: null
  };

  function unwrap(env) {
    if (env && env.error) throw env.error;
    return env ? env.data : null;
  }

  function randomId() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function makeCode() {
    const bytes = new Uint32Array(1);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(bytes);
    const n = (bytes[0] % 900000) + 100000;
    return String(n);
  }

  function normalizeCode(code) { return String(code || '').replace(/\D/g, '').slice(0, 6); }

  function storeKey(code) { return 'hsr_pvp_' + code; }

  function saveLocal(code, seat, token, setup) {
    try {
      localStorage.setItem(storeKey(code), JSON.stringify({ seat: seat, token: token, setup: setup }));
    } catch (e) { /* 隐私模式忽略 */ }
  }

  function loadLocal(code) {
    try { return JSON.parse(localStorage.getItem(storeKey(code)) || 'null'); }
    catch (e) { return null; }
  }

  async function getRoom(code) {
    if (!cloud) throw new Error('云服务未就绪');
    return unwrap(await cloud.database.from(TABLE).select('*').eq('code', code).maybeSingle());
  }

  async function insertRoom(row) {
    return unwrap(await cloud.database.from(TABLE).insert(row).select());
  }

  async function updateRoom(code, patch, expectedVersion) {
    let q = cloud.database.from(TABLE).update(patch).eq('code', code);
    if (expectedVersion !== undefined && expectedVersion !== null) {
      q = q.eq('version', expectedVersion);
    }
    const rows = unwrap(await q.select());
    return rows && rows[0];
  }

  async function createRoom(setup) {
    if (!cloud) throw new Error('云服务未就绪，无法创建房间');
    if (!setup || !Array.isArray(setup.deck) || setup.deck.length !== 40) {
      throw new Error('需要一套 40 张牌组才能创建房间');
    }
    let room = null;
    for (let tries = 0; tries < 6 && !room; tries++) {
      const code = makeCode();
      const token = randomId();
      try {
        const rows = await insertRoom({
          code: code,
          host_token: token,
          host_setup: setup,
          host_name: setup.name || '房主',
          status: 'waiting',
          state: {},
          version: 0
        });
        room = rows && rows[0];
        if (room) {
          session.code = code;
          session.token = token;
          session.seat = 0;
          session.setup = setup;
          session.status = 'waiting';
          session.version = 0;
          saveLocal(code, 0, token, setup);
          return { code: code, seat: 0, token: token };
        }
      } catch (err) {
        if (err && err.code === '23505') continue; // 房间号撞了，换一个
        throw err;
      }
    }
    throw new Error('房间号生成失败，请再试一次');
  }

  async function joinRoom(code, setup) {
    if (!cloud) throw new Error('云服务未就绪，无法加入房间');
    code = normalizeCode(code);
    if (code.length !== 6) throw new Error('请输入 6 位房间号');
    if (!setup || !Array.isArray(setup.deck) || setup.deck.length !== 40) {
      throw new Error('需要一套 40 张牌组才能加入房间');
    }
    const room = await getRoom(code);
    if (!room) throw new Error('房间不存在');
    if (room.status !== 'waiting') throw new Error('房间已经开始或关闭');
    const saved = loadLocal(code);
    if (room.guest_setup && (!saved || saved.token !== room.guest_token)) {
      throw new Error('房间已满');
    }
    const token = room.guest_token || (saved && saved.token) || randomId();
    const updated = await updateRoom(code, {
      guest_token: token,
      guest_setup: setup,
      guest_name: setup.name || '客人',
      status: 'ready',
      version: (room.version || 0) + 1
    }, room.version);
    if (!updated) throw new Error('加入失败，请重试');
    session.code = code;
    session.token = token;
    session.seat = 1;
    session.setup = setup;
    session.status = 'ready';
    session.version = updated.version;
    saveLocal(code, 1, token, setup);
    return { code: code, seat: 1, token: token };
  }

  function setupDeck(setup) {
    return setup && Array.isArray(setup.deck) ? setup.deck.slice() : new Array(40).fill('neutral_scout');
  }

  /** 更新本人在房间里的准备状态；可顺带提交刚改好的卡组 / ID。 */
  async function setReady(ready, setup) {
    if (!cloud || !session.code) throw new Error('尚未进入房间');
    const room = await getRoom(session.code);
    if (!room) throw new Error('房间已消失');
    const key = session.seat === 0 ? 'host_setup' : 'guest_setup';
    const prev = room[key] || session.setup || {};
    const extra = setup && typeof setup === 'object' ? setup : {};
    const next = Object.assign({}, prev, extra, { ready: !!ready });
    const patch = {};
    patch[key] = next;
    patch.version = (room.version || 0) + 1;
    const updated = await updateRoom(session.code, patch, room.version);
    if (!updated) throw new Error('准备状态更新失败，请重试');
    session.setup = next;
    session.version = updated.version;
    session.status = updated.status;
    saveLocal(session.code, session.seat, session.token, next);
    return next;
  }

  /** 大厅里点「开始对战」：双方都已准备时立刻建局。 */
  async function startNow() {
    if (!session.code) throw new Error('尚未进入房间');
    const room = await getRoom(session.code);
    if (!room) throw new Error('房间已消失');
    return autoStartIfNeeded(room);
  }

  async function commitState(code, state, extraPatch) {
    const room = await getRoom(code);
    if (!room) throw new Error('房间已消失');
    const patch = Object.assign({}, extraPatch || {}, {
      state: JSON.parse(JSON.stringify(state))
    });
    let next = (room.version || 0) + 1;
    let updated = await updateRoom(code, Object.assign({ version: next }, patch), room.version);
    if (!updated) {
      const retry = await getRoom(code);
      next = (retry.version || 0) + 1;
      updated = await updateRoom(code, Object.assign({ version: next }, patch), retry.version);
    }
    if (!updated) throw new Error('状态同步失败，请重试当前操作');
    session.version = next;
    session.lastStateJson = JSON.stringify(patch.state);
    session.status = patch.status || session.status;
    return next;
  }

  async function autoStartIfNeeded(room) {
    if (room.status !== 'ready' && room.status !== 'starting') return false;
    if (room.state && room.state.players) return false;
    const fresh = await getRoom(room.code);
    if (!fresh || (fresh.state && fresh.state.players)) return false;
    if (fresh.status !== 'ready' && fresh.status !== 'starting') return false;

    // 双方都能抢开局权，不再依赖房主在线。抢锁用 version 做乐观锁：
    // 只有一个人能把 ready -> starting，同时推进 version，避免两个人各建一份对局。
    // 先确认两方都已准备再抢锁。检查放在抢锁之后会让未准备的房间被写成 starting，
    // 之后每一轮轮询都重复抢锁，房间就卡在大厅进不去了。
    const host = fresh.host_setup || session.setup;
    const guest = fresh.guest_setup;
    if (!host || !guest) return false;
    if (!host.ready || !guest.ready) return false;

    if (fresh.status === 'starting') {
      const age = Date.now() - Number(fresh.starting_at || 0);
      if (age >= 0 && age < START_CLAIM_TTL) return false; // 对方正在建局，等它写完
    }
    const claim = {
      status: 'starting',
      starting_at: Date.now(),
      version: (fresh.version || 0) + 1
    };
    if (!(await updateRoom(room.code, claim, fresh.version))) return false;

    const deckA = setupDeck(host);
    const deckB = setupDeck(guest);
    E.shuffleArray(deckA);
    E.shuffleArray(deckB);

    const state = E.createGame(deckA, deckB, {
      nameA: host.name || '房主', nameB: guest.name || '客人',
      factionA: host.faction, factionB: guest.faction
    });
    state.players[0].factionKey = host.factionKey || host.faction;
    state.players[1].factionKey = guest.factionKey || guest.faction;
    // PvP 双方都要能操作自己的 0/1 号位；UI 用动态座位映射。
    state.players[0].interactive = true;
    state.players[1].interactive = true;
    state.active = Math.random() < 0.5 ? 0 : 1;
    state.firstPlayer = state.active;
    E.beginGame(state, { shuffle: false });
    await commitState(room.code, state, { status: 'playing', starting_at: null });
    return true;
  }

  function installHooks(onChange) {
    if (session.hooked) return;
    session.hooked = true;
    session.onChange = onChange;
    const names = [
      'playCard', 'attack', 'evolve', 'endTurn',
      'resolvePendingReveal', 'resolvePendingPick',
      'resolveHandChoice', 'resolveForesightChoice', 'resolveDeckChoice'
    ];
    names.forEach(function (name) {
      const original = E[name];
      if (typeof original !== 'function') return;
      session.originals[name] = original;
      E[name] = function () {
        const result = original.apply(E, arguments);
        if (onChange) onChange(arguments[0], name);
        return result;
      };
    });
  }

  function uninstallHooks() {
    if (!session.hooked) return;
    Object.keys(session.originals).forEach(function (name) { E[name] = session.originals[name]; });
    session.originals = {};
    session.hooked = false;
    session.onChange = null;
  }

  function watch(code, handlers) {
    handlers = handlers || {};
    code = normalizeCode(code);
    if (session.timer) clearInterval(session.timer);
    session.code = code;
    session.version = -1;
    session.lastStateJson = '';
    const tick = async function () {
      if (session.code !== code) return;
      try {
        const room = await getRoom(code);
        if (!room) { if (handlers.onError) handlers.onError('房间不存在'); return; }
        const saved = loadLocal(code);
        if (saved && saved.seat !== null) session.seat = saved.seat;
        session.status = room.status;
        if (handlers.onStatus) handlers.onStatus(room);

        if ((room.status === 'ready' || room.status === 'starting') &&
            room.state && !room.state.players) {
          const started = await autoStartIfNeeded(room);
          if (started && handlers.onState) {
            const fresh = await getRoom(code);
            if (fresh && fresh.state && fresh.state.players) {
              session.version = fresh.version;
              session.lastStateJson = JSON.stringify(fresh.state);
              handlers.onState(fresh.state, fresh.version);
            }
          }
          return;
        }
        if (room.status === 'playing' && room.state && room.state.players &&
            room.version > session.version) {
          const json = JSON.stringify(room.state);
          session.version = room.version;
          if (json !== session.lastStateJson) {
            session.lastStateJson = json;
            if (handlers.onState) handlers.onState(room.state, room.version);
          }
        }
      } catch (err) {
        if (handlers.onError) handlers.onError(err.message || '同步失败');
      }
    };
    tick();
    session.timer = setInterval(tick, 1200);
    return function stop() {
      if (session.timer) clearInterval(session.timer);
      session.timer = null;
    };
  }

  function stop() {
    if (session.timer) clearInterval(session.timer);
    session.timer = null;
    uninstallHooks();
    session.code = null;
    session.seat = null;
    session.status = null;
    session.version = -1;
    session.lastStateJson = '';
  }

  function active() { return !!(session.code && session.status === 'playing'); }
  function mySeat() { return session.seat === null ? 0 : session.seat; }

  function pushState(state) {
    if (!active() || !session.code) return Promise.resolve(0);
    return commitState(session.code, state, { status: 'playing' }).catch(function (err) {
      if (typeof console !== 'undefined' && console.warn) console.warn('PvP 上传失败', err);
      throw err;
    });
  }

  const api = {
    ready: !!cloud,
    createRoom: createRoom,
    joinRoom: joinRoom,
    setReady: setReady,
    startNow: startNow,
    watch: watch,
    getRoom: getRoom,
    installHooks: installHooks,
    uninstallHooks: uninstallHooks,
    pushState: pushState,
    stop: stop,
    active: active,
    mySeat: mySeat,
    makeCode: makeCode,
    normalizeCode: normalizeCode
  };
  root.PvP = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
