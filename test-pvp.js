/**
 * 房间号 PvP 同步测试：用内存版云数据库模拟创建 → 加入 → 房主开局 → 动作钩子。
 */
const crypto = require('crypto');
const assert = require('assert');

const rows = [];
const db = {
  from: function () {
    const b = {
      mode: null, filters: [], row: null, patch: null, returning: false,
      select: function () { if (!this.mode) this.mode = 'select'; this.returning = true; return this; },
      insert: function (row) { this.mode = 'insert'; this.row = row; return this; },
      update: function (patch) { this.mode = 'update'; this.patch = patch; return this; },
      eq: function (k, v) { this.filters.push([k, v]); return this; },
      match: function (obj) {
        Object.keys(obj).forEach(k => this.filters.push([k, obj[k]]));
        return this;
      },
      maybeSingle: async function () {
        const found = this.exec();
        return { data: found[0] || null, error: null };
      },
      exec: function () {
        let found = rows.slice();
        this.filters.forEach(([k, v]) => {
          found = found.filter(r => JSON.stringify(r[k]) === JSON.stringify(v));
        });
        if (this.mode === 'insert') {
          const row = Object.assign({}, this.row);
          rows.push(row);
          return [row];
        }
        if (this.mode === 'update') {
          found.forEach(r => Object.assign(r, this.patch));
          return found;
        }
        return found;
      },
      then: function (res, rej) {
        return Promise.resolve({ data: this.exec(), error: null }).then(res, rej);
      }
    };
    return b;
  }
};

const store = new Map();
globalThis.localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
globalThis.WorkBuddyCloud = {
  createWorkBuddyCloud: function () { return { database: db }; }
};

const E = require('./engine.js');
['cards', 'cards-train', 'cards-xianzhou', 'cards-memoria', 'cards-ipc',
  'cards-starhunter', 'cards-neutral', 'cards-dlc1', 'cards-dlc2']
  .forEach(f => require('./' + f));
const PvP = require('./pvp.js');

function log(msg) { console.log('  ok - ' + msg); }

(async function () {
  assert(PvP.ready, '云服务客户端初始化成功');
  log('云服务客户端初始化成功');

  const deck = new Array(40).fill('neutral_scout');
  const hostSetup = { deck: deck, faction: 'scholar', name: '房主', ready: true };
  const host = await PvP.createRoom(hostSetup);
  assert(/^\d{6}$/.test(host.code), '房间号是 6 位数字');
  assert(host.seat === 0, '房主坐 0 号位');
  log('创建房间生成 6 位房间号，房主坐 0 号位');

  // 模拟朋友第一次打开这个链接：本地没有任何该房间的缓存。
  localStorage.removeItem('hsr_pvp_' + host.code);
  const guest = await PvP.joinRoom(host.code, { deck: deck, faction: 'star_train', name: '客人', ready: true });
  assert(guest.seat === 1, '加入者坐 1 号位');
  let room = await PvP.getRoom(host.code);
  assert(room.status === 'ready', '客人加入后房间进入 ready');
  assert(room.guest_setup.name === '客人', '客人的牌组配置已写入房间');
  log('加入房间：1 号位、房间状态 ready、客人配置入库');

  // 测试里房主与客人共用同一个 JS 上下文；把本地座位恢复成房主再轮询。
  localStorage.setItem('hsr_pvp_' + host.code,
    JSON.stringify({ seat: 0, token: host.token, setup: hostSetup }));

  const states = [];
  const errors = [];
  const stop = PvP.watch(host.code, {
    onState: s => states.push(s),
    onError: e => errors.push(e)
  });
  await new Promise(r => setTimeout(r, 1500));
  stop();

  assert(errors.length === 0, '轮询期间没有同步错误');
  assert(states.length >= 1, '房主轮询后产生对局状态');
  const state = states[0];
  assert(state.players.length === 2, '状态包含双方玩家');
  assert(state.players[0].faction === 'scholar' && state.players[1].faction === 'star_train',
    '双方阵营按各自配置建立');
  assert(state.phase === 'playing', '状态已进入正式对局');
  log('房主自动开局：双方牌组/阵营写入同一份状态');

  room = await PvP.getRoom(host.code);
  assert(room.status === 'playing' && room.version >= 1, '房间状态与版本号已推进');
  log('状态上传后房间里是 playing + version >= 1');

  const hookCalls = [];
  PvP.installHooks(function (s, name) { hookCalls.push(name); });
  state.active = 0;
  state.players[0].energy = 99;
  state.players[0].memory = 99;
  state.players[0].fuel = 99;
  state.players[0].capital = 99;
  E.bindState(state);
  const card = state.players[0].hand.find(c => E.canPlay(state, 0, c.uid));
  assert(!!card, '房主起手至少有一张可打出的牌');
  E.playCard(state, 0, card.uid);
  assert(hookCalls.includes('playCard'), '出牌后触发状态上传钩子');
  PvP.uninstallHooks();
  log('动作钩子：出牌后自动上传新状态');

  // 房主页面关掉/掉线时，只有客人在线也必须能把对局开起来。
  const host2 = await PvP.createRoom({ deck: deck, faction: 'scholar', name: '房主2', ready: true });
  localStorage.removeItem('hsr_pvp_' + host2.code);
  const guest2 = await PvP.joinRoom(host2.code, { deck: deck, faction: 'ipc', name: '客人2', ready: true });
  assert(guest2.seat === 1, '第二个房间加入者坐 1 号位');
  const states2 = [];
  const errors2 = [];
  const stop2 = PvP.watch(host2.code, {
    onState: s => states2.push(s),
    onError: e => errors2.push(e)
  });
  await new Promise(r => setTimeout(r, 1500));
  stop2();
  assert(errors2.length === 0, '客人独立开局期间没有同步错误');
  assert(states2.length >= 1, '房主不在线时客人也能自动开局');
  assert(states2[0].players[0].faction === 'scholar' &&
         states2[0].players[1].faction === 'ipc', '客人开局时双方阵营正确');
  room = await PvP.getRoom(host2.code);
  assert(room.status === 'playing' && room.state && room.state.players, '客人开局的房间落在 playing');
  log('客人独立开局：房主不轮询也能从 ready 推进到 playing');

  // starting 是抢锁状态：别人正在建局时不要重复建；锁超时后才能接管。
  const host3 = await PvP.createRoom({ deck: deck, faction: 'scholar', name: '房主3', ready: true });
  localStorage.removeItem('hsr_pvp_' + host3.code);
  await PvP.joinRoom(host3.code, { deck: deck, faction: 'ipc', name: '客人3', ready: true });
  let r3 = await PvP.getRoom(host3.code);
  await db.from('pvp_rooms').update({
    status: 'starting', starting_at: Date.now(), version: (r3.version || 0) + 1
  }).eq('code', host3.code).select();
  const states3 = [];
  const stop3a = PvP.watch(host3.code, { onState: s => states3.push(s) });
  await new Promise(r => setTimeout(r, 1500));
  stop3a();
  assert(states3.length === 0, '对方刚抢到 starting 锁时不重复建局');
  log('开局互斥：starting 锁有效期内不会重复建局');

  r3 = await PvP.getRoom(host3.code);
  assert(r3.status === 'starting' && !r3.state.players, '超时前房间仍停在 starting');
  await db.from('pvp_rooms').update({
    starting_at: Date.now() - 30000
  }).eq('code', host3.code).select();
  const stop3b = PvP.watch(host3.code, { onState: s => states3.push(s) });
  await new Promise(r => setTimeout(r, 1500));
  stop3b();
  assert(states3.length >= 1, 'starting 锁超时后另一方能接管开局');
  log('开局接力：starting 锁超时后客人接管并建局');

  // 私人房间：两方都点「准备」并确认卡组后才开局
  const host4 = await PvP.createRoom({ deck: deck, faction: 'scholar', name: '房主4' });
  localStorage.removeItem('hsr_pvp_' + host4.code);
  await PvP.joinRoom(host4.code, { deck: deck, faction: 'ipc', name: '客人4' });
  const states4 = [];
  const stop4a = PvP.watch(host4.code, { onState: s => states4.push(s) });
  await new Promise(r => setTimeout(r, 1500));
  stop4a();
  assert(states4.length === 0, '双方未准备时停在大厅，不开局');
  room = await PvP.getRoom(host4.code);
  assert(room.status === 'ready' && !(room.state && room.state.players),
    '未准备时房间保持 ready（实际 ' + room.status + ' / ' +
    JSON.stringify(room.state || {}).slice(0, 80) + '）');

  // 客人先准备（当前 seat = 1）
  const readyGuest = await PvP.setReady(true, {
    deck: deck, faction: 'ipc', name: '客人4', playerId: 'GUEST123'
  });
  assert(readyGuest.ready === true && readyGuest.playerId === 'GUEST123',
    'setReady 写入准备状态与玩家 ID');
  const stop4b = PvP.watch(host4.code, { onState: s => states4.push(s) });
  await new Promise(r => setTimeout(r, 1500));
  stop4b();
  assert(states4.length === 0, '只有一方准备时仍不开局');

  // 切回房主座位再准备
  localStorage.setItem('hsr_pvp_' + host4.code,
    JSON.stringify({ seat: 0, token: host4.token, setup: { deck: deck, faction: 'scholar', name: '房主4' } }));
  const stopSeat = PvP.watch(host4.code, {});
  await new Promise(r => setTimeout(r, 150));
  stopSeat();
  await PvP.setReady(true, {
    deck: deck, faction: 'scholar', name: '房主4', playerId: 'HOST1234'
  });
  const stop4c = PvP.watch(host4.code, { onState: s => states4.push(s) });
  await new Promise(r => setTimeout(r, 1500));
  stop4c();
  assert(states4.length >= 1, '双方都准备后自动开局');
  room = await PvP.getRoom(host4.code);
  assert(room.status === 'playing', '双方准备后房间进入 playing');
  log('私人房间：未准备不开局，双方准备后自动开局');

  console.log('PvP 同步测试全部通过');
})().catch(function (err) {
  console.error('FAIL:', err && err.stack ? err.stack : err);
  process.exit(1);
});
