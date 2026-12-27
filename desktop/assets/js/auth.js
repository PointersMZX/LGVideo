// auth.js — LGVideo 账号系统与权限体系（v1.2.1，对齐 Account-Offline 规范 v1.0）
// 规格：D:\Agent\Account-Offline\SPEC.md
//   · 本地多账号（用户名不限 / 账号 [a-z0-9]3-20 / 密码与密保答案不限字符·可含中文，
//     指纹=盐+SHA-256 不落明文；中文走 UTF-8 编码，与英文同等处理）
//   · 密保问题与账号找回（§1.5 规范新增：问题明文、答案独立盐指纹）
//   · 字母头像（§1.6 规范新增：26 字母 + 预设色/R,G,B/#RRGGBB，默认红 A；桌面可传图片头像）
//   · 登录页：记住账号（预填）+ 冷启自动登入（lastLogin 免密直入）+ 忘记密码入口
//   · 权限四级（开发者 > Alpha > VIP > Beta）+ 组合徽章 Root/SVIP/MAX + 单权限色标
//   · Alpha/Beta 激活：passwords.mcx（passwords 格式，PWS1 字段）当期密码验证，14 天激活窗
//   · VIP：vip.mcx 名单匹配 account 命中即提权（每月轮换=发布新文件）
//   · 安装版本含 -Alpha/-Beta 后缀 → 首启引导追加「激活权限」强制步骤
// 远程件：https://api.pointers-box.cc.cd/key/{passwords,vip}.mcx（MCX v1 容器，LGVMCX 解码）
// 数据全存 settings.json（双端同步）：accounts / lastLogin / remembered / remoteCache
;(function initAuth() {
  'use strict';

  const KEY_URL = 'https://api.pointers-box.cc.cd/key/passwords.mcx';
  const VIP_URL = 'https://api.pointers-box.cc.cd/key/vip.mcx';
  const VIP_APPLY_EMAIL = '466620751@qq.com';
  const PERM_WINDOW_DAYS = 14; // 每次激活权限时长
  const CACHE_KEY = 'lgv-account'; // 防闪变快存（最后登录账号名，themes.js 同款模式）

  // 字母头像（§1.6）
  const AVATAR_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const AVATAR_DEFAULT_LETTER = 'A';
  const AVATAR_DEFAULT_COLOR = '红';
  const AVATAR_PRESET_COLORS = [
    { name: '红', value: '#e5484d' },
    { name: '橙', value: '#f76b15' },
    { name: '黄', value: '#d4a72c' },
    { name: '绿', value: '#30a46c' },
    { name: '青', value: '#12a594' },
    { name: '蓝', value: '#3e82f7' },
    { name: '紫', value: '#7c5cff' },
    { name: '粉', value: '#e659a8' },
    { name: '棕', value: '#9e6b4a' },
    { name: '灰', value: '#8a8a8a' },
  ];

  const PERM_ORDER = ['dev', 'alpha', 'vip', 'beta']; // 权限级别从高到低
  const PERM_LABEL = { dev: '开发者模式', alpha: 'Alpha', vip: 'VIP', beta: 'Beta' };
  const BADGE_STYLE = {
    Root: { bg: 'rgba(139, 48, 214, 0.22)', fg: '#b06fe6', border: 'rgba(139, 48, 214, 0.55)' }, // 紫
    Alpha: { bg: 'rgba(66, 153, 225, 0.18)', fg: '#4d9fe8', border: 'rgba(66, 153, 225, 0.5)' }, // 蓝
    Beta: { bg: 'rgba(154, 154, 154, 0.22)', fg: '#bdbdbd', border: 'rgba(154, 154, 154, 0.5)' }, // 银
    VIP: { bg: 'rgba(237, 100, 166, 0.18)', fg: '#ed64a6', border: 'rgba(237, 100, 166, 0.5)' }, // 粉
    SVIP: { bg: 'rgba(212, 176, 111, 0.22)', fg: '#d4b06f', border: 'rgba(212, 176, 111, 0.6)' }, // 金
    MAX: { bg: 'rgba(255, 103, 104, 0.2)', fg: '#ff6768', border: 'rgba(255, 103, 104, 0.55)' }, // 红
  };

  // ═══════════════ 纯 JS SHA-256（E22/Android WebView 零依赖；指纹=盐+密码） ═══════════════
  // K=cbrt(素数) 小数前32位、H=sqrt(素数) 小数前32位。固化字面量（node:crypto 308 例交叉验证全绿）；
  // 不用运行时 Math.pow 生成，避免浏览器/node libm 浮点末位差导致常数漂移。所有 32 位加法走 safeAdd。
  function safeAdd(x, y) {
    const lsw = (x & 0xffff) + (y & 0xffff);
    const msw = (x >>> 16) + (y >>> 16) + (lsw >>> 16);
    return (msw << 16) | (lsw & 0xffff);
  }
  function rotR(v, n) { return (v >>> n) | (v << (32 - n)); }
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

  function sha256hex(str) {
    // utf8 编码
    const data = [];
    for (const ch of str) {
      const b = new TextEncoder().encode(ch);
      for (const x of b) data.push(x);
    }
    const bitLen = data.length * 8;
    data.push(0x80);
    while (data.length % 64 !== 56) data.push(0);
    for (let i = 7; i >= 0; i--) data.push((bitLen / Math.pow(2, i * 8)) & 0xff);
    const h = [...H];
    for (let off = 0; off < data.length; off += 64) {
      const w = new Array(64);
      for (let i = 0; i < 16; i++) w[i] = (data[off + i * 4] << 24) | (data[off + i * 4 + 1] << 16) | (data[off + i * 4 + 2] << 8) | data[off + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rotR(w[i - 15], 7) ^ rotR(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotR(w[i - 2], 17) ^ rotR(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = safeAdd(safeAdd(safeAdd(w[i - 16], s0), w[i - 7]), s1);
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = rotR(e, 6) ^ rotR(e, 11) ^ rotR(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = safeAdd(safeAdd(safeAdd(safeAdd(hh, S1), ch), K[i]), w[i]);
        const S0 = rotR(a, 2) ^ rotR(a, 13) ^ rotR(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = safeAdd(S0, maj);
        hh = g; g = f; f = e; e = safeAdd(d, t1); d = c; c = b; b = a; a = safeAdd(t1, t2);
      }
      h[0] = safeAdd(h[0], a); h[1] = safeAdd(h[1], b); h[2] = safeAdd(h[2], c); h[3] = safeAdd(h[3], d);
      h[4] = safeAdd(h[4], e); h[5] = safeAdd(h[5], f); h[6] = safeAdd(h[6], g); h[7] = safeAdd(h[7], hh);
    }
    return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  // 自检向量（多组，含空串与多字节中文）
  const SHA_VECTORS = [
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['The quick brown fox jumps over the lazy dog', 'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592'],
    ['盐:a8f3:密码', '331d5a597b4f8e46e46e929f68421fbafe6472f1498d5f91e5ce0cad189cb41c'],
  ];
  for (const [s, expect] of SHA_VECTORS) {
    const got = sha256hex(s);
    if (expect && got !== expect) throw new Error('sha256 self-test failed: ' + s);
  }

  function randomSaltHex() {
    let buf = null;
    try {
      if (window.crypto && window.crypto.getRandomValues) buf = Array.from(window.crypto.getRandomValues(new Uint8Array(16)));
    } catch (e) { /* 回落 */ }
    if (!buf) buf = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    return buf.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // ═══════════════ 数据模型（settings.json：accounts / lastLogin / remoteCache） ═══════════════
  const state = { current: null, channel: 'release', accounts: [] };

  const ACCOUNT_RE = /^[a-z0-9]{3,20}$/;

  function freshPerms() {
    return { dev: false, alpha: { active: false, activatedAt: 0 }, beta: { active: false, activatedAt: 0 }, vip: false };
  }

  // ═══════════════ 字母头像（§1.6：字母 + 颜色，默认红 A） ═══════════════
  function normalizeAvatarLetter(v) {
    if (typeof v === 'string') {
      const t = v.trim().toUpperCase();
      if (/^[A-Z]$/.test(t)) return t;
    }
    return AVATAR_DEFAULT_LETTER;
  }

  // 颜色写法三选一：预设色名 / R,G,B（各 3 位 000-255）/ #RRGGBB
  function isAvatarColorValid(v) {
    if (typeof v !== 'string') return false;
    const t = v.trim();
    if (AVATAR_PRESET_COLORS.some((c) => c.name === t)) return true;
    const rgb = /^(\d{3}),(\d{3}),(\d{3})$/.exec(t);
    if (rgb) return [rgb[1], rgb[2], rgb[3]].every((n) => parseInt(n, 10) <= 255);
    return /^#[0-9a-fA-F]{6}$/.test(t);
  }

  // 颜色代码 → CSS 颜色（非法回落默认红色）
  function avatarColorToCss(v) {
    if (typeof v !== 'string') return AVATAR_PRESET_COLORS[0].value;
    const t = v.trim();
    const preset = AVATAR_PRESET_COLORS.find((c) => c.name === t);
    if (preset) return preset.value;
    const rgb = /^(\d{3}),(\d{3}),(\d{3})$/.exec(t);
    if (rgb && [rgb[1], rgb[2], rgb[3]].every((n) => parseInt(n, 10) <= 255)) {
      // R,G,B 三通道各 3 位十进制 → 还原成 CSS rgb()
      return 'rgb(' + [rgb[1], rgb[2], rgb[3]].map((n) => parseInt(n, 10)).join(',') + ')';
    }
    if (/^#[0-9a-fA-F]{6}$/.test(t)) return t.toLowerCase();
    return AVATAR_PRESET_COLORS[0].value;
  }

  function normAccount(raw, fallbackName) {
    const a = {
      username: String((raw && raw.username) || ''),
      account: String((raw && raw.account) || ''),
      passSalt: String((raw && raw.passSalt) || randomSaltHex()),
      passHash: String((raw && raw.passHash) || ''),
      secQuestion: String((raw && raw.secQuestion) || ''),
      secSalt: String((raw && raw.secSalt) || ''),
      secHash: String((raw && raw.secHash) || ''),
      avatarLetter: normalizeAvatarLetter(raw && raw.avatarLetter),
      avatarColor: String((raw && raw.avatarColor) || AVATAR_DEFAULT_COLOR),
      avatar: (raw && raw.avatar) || '',
      signature: (raw && raw.signature) || '',
      perms: Object.assign(freshPerms(), (raw && raw.perms) || {}),
    };
    a.perms.alpha = Object.assign({ active: false, activatedAt: 0 }, raw && raw.perms && raw.perms.alpha);
    a.perms.beta = Object.assign({ active: false, activatedAt: 0 }, raw && raw.perms && raw.perms.beta);
    if (!a.account) a.account = String(fallbackName || 'user');
    return a;
  }

  // 旧数据迁移（一次性，幂等）：global devMode → 末个账号 perms.dev；localUser 资料 → 首账号
  // （无账号时不建占位——空账号=首启引导的触发条件）
  function migrate() {
    const patch = {};
    if (_settings.localUser && _settings.localUser.username && state.accounts.length && !state.accounts[0].username) {
      state.accounts[0].username = _settings.localUser.username;
      state.accounts[0].avatar = _settings.localUser.avatar || '';
      state.accounts[0].signature = _settings.localUser.signature || '';
      patch.localUser = null;
    }
    if (_settings.devMode === true && state.accounts.length) {
      state.accounts[state.accounts.length - 1].perms.dev = true;
      patch.devMode = null;
    }
    _settings = saveSettingsRaw(patch); // 回写 accounts（含空数组）+ 旧键清理
    return _settings;
  }

  // 直接写 settings（不经 save 包装：auth 层负责全量回写 accounts）
  // lastLogin=冷启自动登入账号（logout 即清空 → 下次进登录页）；remembered=登录页预填账号
  // writeLastLogin：仅登录态变化（createAccount/login/logout）时传 true 才覆写 lastLogin；
  //   migrate/fetchRemote 等路径传 undefined，保留盘上已有 lastLogin（否则迁移在自动登入前把它抹成 null）
  let _settings = null;
  function saveSettingsRaw(patch, writeLastLogin) {
    _settings = Object.assign({}, _settings, patch);
    _settings.accounts = state.accounts;
    if (writeLastLogin) _settings.lastLogin = state.current ? state.current.account : null;
    _settings.remoteCache = getRemoteCache();
    window.voidAPI.setSettings(_settings).catch(() => {});
    return _settings;
  }

  function getRemoteCache() {
    return _settings && _settings.remoteCache ? _settings.remoteCache : { keyText: '', vipText: '', at: 0 };
  }

  // ═══════════════ 指纹 / 校验 ═══════════════

  function fingerprint(saltHex, password) {
    return sha256hex(saltHex + ':' + password);
  }

  // 创建校验（§1.2）：密码不限字符（可含中文、空格、符号；指纹走 UTF-8 编码）
  function validateCreate(username, account, password) {
    if (!String(username).trim()) return '请输入用户名';
    const acc = String(account).trim().toLowerCase();
    if (!ACCOUNT_RE.test(acc)) return '账号只能用小写字母和数字（3-20 位），不能含特殊符号或中文';
    if (!password) return '请输入密码';
    if (state.accounts.some((a) => a.account === acc)) return '账号已存在';
    return '';
  }

  // ═══════════════ 远程拉取（passwords.mcx / vip.mcx；桌面 IPC / Android 插件；失败走缓存） ═══════════════
  async function fetchRemote() {
    if (!window.voidAPI || typeof window.voidAPI.fetchMuxed !== 'function') return { key: null, vip: null, fresh: false };
    const cache = getRemoteCache();
    let keyText = cache.keyText || null, vipText = cache.vipText || null, fresh = false;
    const results = await Promise.all([
      window.voidAPI.fetchMuxed(KEY_URL).catch(() => null),
      window.voidAPI.fetchMuxed(VIP_URL).catch(() => null),
    ]);
    if (results[0] && typeof results[0].text === 'string' && results[0].text.length < 512 * 1024) {
      keyText = results[0].text; fresh = true;
    }
    if (results[1] && typeof results[1].text === 'string' && results[1].text.length < 512 * 1024) {
      vipText = results[1].text; fresh = true;
    }
    if (fresh) {
      _settings = saveSettingsRaw({ remoteCache: { keyText: keyText || '', vipText: vipText || '', at: Date.now() } });
    }
    return { key: keyText, vip: vipText, fresh };
  }

  // ═══════════════ 权限计算 ═══════════════

  function permLive(a, level) {
    // alpha/beta 在 14 天窗内才算有效；dev/vip 持久
    if (level === 'dev') return !!a.perms.dev;
    if (level === 'vip') return !!a.perms.vip;
    const p = a.perms[level];
    if (!p || !p.active || !p.activatedAt) return false;
    return Date.now() < p.activatedAt + PERM_WINDOW_DAYS * 86400000;
  }

  function permInfo(a, level) {
    const p = a.perms[level];
    const info = { live: permLive(a, level) };
    if (level === 'alpha' || level === 'beta') {
      info.explicit = !!(p && p.active && p.activatedAt);
      info.daysLeft = p && p.activatedAt ? Math.max(0, Math.ceil((p.activatedAt + PERM_WINDOW_DAYS * 86400000 - Date.now()) / 86400000)) : 0;
      info.expired = info.explicit && !info.live;
    }
    return info;
  }

  /** 徽章组合（规格 2.txt，★12-09 二次拍板）：
   *  dev 激活时：Root 紫 + 其余所有已激活权限各一枚并排排放，完全不合并
   *    （原实现 dev 分支只补一枚 alpha，导致 dev+Beta 时 Beta 不显示，已修）
   *  非 dev 时按合并设定组合：alpha/beta+vip=SVIP 金；alpha+beta=MAX 红；否则单权限色标 */
  function badgeList(a) {
    const has = (l) => permLive(a, l);
    if (has('dev')) {
      const out = ['Root'];
      if (has('alpha')) out.push('Alpha');
      if (has('beta')) out.push('Beta');
      if (has('vip')) out.push('VIP');
      return out;
    }
    if (has('vip') && (has('alpha') || has('beta'))) return ['SVIP'];
    if (has('alpha') && has('beta')) return ['MAX'];
    if (has('alpha')) return ['Alpha'];
    if (has('beta')) return ['Beta'];
    if (has('vip')) return ['VIP'];
    return [];
  }

  function renderBadges(el) {
    if (!el || !state.current) return;
    el.innerHTML = '';
    for (const b of badgeList(state.current)) {
      const s = BADGE_STYLE[b] || BADGE_STYLE.Alpha;
      const span = document.createElement('span');
      span.className = 'user-badge perm-badge';
      span.textContent = b;
      span.style.background = s.bg;
      span.style.color = s.fg;
      span.style.boxShadow = 'inset 0 0 0 1px ' + s.border;
      el.appendChild(span);
    }
  }

  // ═══════════════ 账号操作 ═══════════════

  function persist() {
    _settings = saveSettingsRaw({}, true);
    const acc = state.current ? state.current.account : null;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        lastLogin: acc,
        remembered: _settings.remembered || null,
      }));
    } catch (e) { /* 忽略 */ }
  }

  function createAccount({ username, account, password }) {
    const err = validateCreate(username, account, password);
    if (err) return { ok: false, err };
    const a = normAccount({ username: String(username).trim(), account: String(account).trim().toLowerCase() });
    a.passHash = fingerprint(a.passSalt, password);
    state.accounts.push(a);
    state.current = a;
    persist();
    return { ok: true, account: a };
  }

  function login(accountName, password, remember) {
    const a = state.accounts.find((x) => x.account === String(accountName).trim());
    if (!a) return { ok: false, err: '账号不存在' };
    if (!a.passHash) return { ok: false, err: '该账号未设置密码，无法登录' };
    if (fingerprint(a.passSalt, password) !== a.passHash) return { ok: false, err: '密码不正确' };
    state.current = a;
    _settings = saveSettingsRaw({ remembered: remember ? a.account : null }, true);
    persist();
    return { ok: true, account: a };
  }

  function logout() {
    state.current = null;
    persist();
  }

  // ═══════════════ 账号管理（★12-09 二次拍板：账号管理独立子页） ═══════════════

  /** 切换账号：验目标账号的密码 → 成为当前登录态并写 lastLogin（冷启自动登入随之切换） */
  function switchAccount(accountName, password) {
    const a = state.accounts.find((x) => x.account === String(accountName).trim());
    if (!a) return { ok: false, err: '账号不存在' };
    if (state.current && state.current.account === a.account) return { ok: false, err: '该账号已处于登录状态' };
    if (!a.passHash) return { ok: false, err: '该账号未设置密码，无法切换' };
    if (fingerprint(a.passSalt, password) !== a.passHash) return { ok: false, err: '密码不正确' };
    state.current = a;
    _settings = saveSettingsRaw({ remembered: a.account }, true);
    persist();
    return { ok: true, account: a };
  }

  /** 删除账号：须核对该账号的账号 + 密码双字段（★12-09 二次拍板，防误删/防拿错账号）。
   *  删的若是当前登录账号，返回 loggedOut=true，调用方须回登录页。 */
  function removeAccount(accountName, password) {
    const a = state.accounts.find((x) => x.account === String(accountName).trim());
    if (!a) return { ok: false, err: '账号不存在' };
    if (!a.passHash) return { ok: false, err: '该账号未设置密码，无法校验身份' };
    if (fingerprint(a.passSalt, password) !== a.passHash) return { ok: false, err: '账号或密码不正确' };
    const wasCurrent = !!(state.current && state.current.account === a.account);
    state.accounts = state.accounts.filter((x) => x.account !== a.account);
    if (wasCurrent) state.current = null; // persist(writeLastLogin=true) 会把 lastLogin 抹空 → 下次进登录页
    persist();
    return { ok: true, loggedOut: wasCurrent, remain: state.accounts.length };
  }

  // ═══════════════ 密保问题与账号找回（§1.5） ═══════════════

  /** 设置/修改密保问题（问题明文、答案独立盐指纹；首启必设，账号管理可改） */
  function setSecurityQuestion(question, answer) {
    const a = state.current;
    if (!a) return { ok: false, err: '未登录' };
    if (!String(question).trim()) return { ok: false, err: '请输入密保问题' };
    if (!answer) return { ok: false, err: '请输入密保答案' };
    a.secQuestion = String(question).trim();
    a.secSalt = randomSaltHex();
    a.secHash = fingerprint(a.secSalt, answer);
    persist();
    return { ok: true };
  }

  /** 账号找回：核对密保答案 → 重置密码（只改密码，不动账号/用户名/密保） */
  function resetPasswordViaSecurity(accountName, answer, newPassword) {
    const a = state.accounts.find((x) => x.account === String(accountName).trim());
    if (!a) return { ok: false, err: '账号不存在' };
    if (!a.secHash) return { ok: false, err: '该账号未设置密保问题' };
    if (fingerprint(a.secSalt, answer) !== a.secHash) return { ok: false, err: '密保答案不正确' };
    if (!newPassword) return { ok: false, err: '请输入新密码' };
    a.passSalt = randomSaltHex();
    a.passHash = fingerprint(a.passSalt, newPassword);
    persist();
    return { ok: true };
  }

  async function activate(level, code) {
    // 拉取 passwords.mcx（优先缓存）→ 按 name 取当期 PWS1 密码 → 比对输入
    const r = await fetchRemote();
    const keyText = r.key;
    if (!keyText) return { ok: false, err: '无法获取激活密码文件（离线且无本地缓存），请联网后重试' };
    const parsed = window.LGVMCX.parseKeyMuxed(keyText);
    if (!parsed || !parsed[level]) return { ok: false, err: '激活密码文件缺少 ' + level + ' 密码条目' };
    if (code !== parsed[level]) return { ok: false, err: '激活密码不正确' };
    const a = state.current;
    a.perms[level].active = true;
    a.perms[level].activatedAt = Date.now();
    if (level === 'dev') a.perms.dev = true;
    persist();
    return { ok: true };
  }

  async function matchVip() {
    const r = await fetchRemote();
    const list = r.vip ? window.LGVMCX.parseVipMuxed(r.vip) : null;
    if (!list) { return { ok: false, reason: 'vip 名单不可用（离线且无缓存）' }; }
    if (state.current) {
      state.current.perms.vip = list.includes(state.current.account.toLowerCase());
      persist();
    }
    return { ok: true, list };
  }

  // ═══════════════ 引导 / 自动登入流程（DOM：index.html #auth-modal） ═══════════════

  const $ = (id) => document.getElementById(id);

  // 整屏登录页：品牌副标题随面板切（★12-09；v1.2.1 加密保/忘记密码面板）
  const PANELS = ['auth-create', 'auth-security', 'auth-login', 'auth-forgot', 'auth-perms'];
  const PANEL_SUB = {
    'auth-create': '创建新账号',
    'auth-security': '设置密保问题（用于账号找回）',
    'auth-login': '登录你的账号',
    'auth-forgot': '忘记密码（经密保找回）',
    'auth-perms': '请激活此版本对应的权限',
  };
  function showPanel(name) {
    PANELS.forEach((p) => {
      const el = $(p);
      if (el) el.hidden = p !== name;
    });
    const sub = $('auth-brand-sub');
    if (sub) sub.textContent = PANEL_SUB[name] || '';
  }

  function openAuth() {
    const m = $('auth-modal');
    if (!m) return;
    m.style.display = 'flex';
  }
  function closeAuth() {
    const m = $('auth-modal');
    if (m) m.style.display = 'none';
  }

  function authError(panel, msg) {
    const el = $(panel + '-error');
    if (el) { el.textContent = msg || ''; el.hidden = !msg; }
  }

  // 激活步骤面板渲染：四权限从高到低，可完成项打勾；dev 走两步弹窗，alpha/beta 输密码，vip 自动匹配
  async function renderPermStep() {
    const rows = $('auth-perm-rows');
    if (!rows) return;
    rows.innerHTML = '';
    for (const level of PERM_ORDER) {
      const row = document.createElement('div');
      row.className = 'auth-perm-row';
      const label = document.createElement('span');
      label.className = 'auth-perm-label';
      label.textContent = PERM_LABEL[level];
      const status = document.createElement('span');
      status.className = 'auth-perm-status';
      const mark = document.createElement('span');
      mark.className = 'auth-perm-check';
      mark.textContent = '✓';
      mark.hidden = true;

      if (level === 'dev') {
        if (state.current.perms.dev) { mark.hidden = false; status.textContent = '已激活'; }
        else {
          const btn = document.createElement('button');
          btn.className = 'action-button compact small';
          btn.textContent = '激活';
          btn.addEventListener('click', async () => {
            const ok = await window.XVDevActivation.openDevActivation();
            if (ok) { state.current.perms.dev = true; persist(); renderPermStep(); }
          });
          row.appendChild(btn);
        }
      } else if (level === 'alpha' || level === 'beta') {
        const info = permInfo(state.current, level);
        if (info.live) {
          mark.hidden = false;
          status.textContent = '已激活（' + info.daysLeft + ' 天有效）';
        } else if (info.expired) {
          const input = document.createElement('input');
          input.className = 'field-input auth-perm-input';
          input.placeholder = '输入当期激活密码';
          const btn = document.createElement('button');
          btn.className = 'action-button compact small';
          btn.textContent = '重新激活';
          btn.addEventListener('click', async () => {
            const r = await activate(level, input.value.trim());
            if (!r.ok) showToast(r.err, 'error');
            else { showToast('已激活（' + PERM_WINDOW_DAYS + ' 天有效）', 'success'); renderPermStep(); }
          });
          row.appendChild(input);
          row.appendChild(btn);
          status.textContent = '已到期，请重新激活';
        } else {
          const input = document.createElement('input');
          input.className = 'field-input auth-perm-input';
          input.placeholder = '输入激活密码';
          const btn = document.createElement('button');
          btn.className = 'action-button compact small';
          btn.textContent = '激活';
          btn.addEventListener('click', async () => {
            const r = await activate(level, input.value.trim());
            if (!r.ok) showToast(r.err, 'error');
            else { showToast('已激活（' + PERM_WINDOW_DAYS + ' 天有效）', 'success'); renderPermStep(); }
          });
          row.appendChild(input);
          row.appendChild(btn);
        }
      } else if (level === 'vip') {
        const doMatch = async () => {
          status.textContent = '匹配中…';
          const r = await matchVip();
          if (!r.ok) { status.textContent = '名单不可用：' + r.reason; return; }
          if (state.current.perms.vip) {
            mark.hidden = false;
            status.textContent = '已在 VIP 名单';
          } else {
            const btn = document.createElement('a');
            btn.className = 'inline-btn';
            btn.textContent = '邮件申请 VIP';
            btn.href = 'mailto:' + VIP_APPLY_EMAIL +
              '?subject=' + encodeURIComponent('VIP 申请 - ' + state.current.account) +
              '&body=' + encodeURIComponent('账号：' + state.current.account + '\n申请 VIP 名额。');
            row.appendChild(btn);
            status.textContent = '未在名单（满群 21 天活跃，每月 10 位轮换）';
          }
        };
        if (state.current.perms.vip) { mark.hidden = false; status.textContent = '已在 VIP 名单'; }
        else {
          const btn = document.createElement('button');
          btn.className = 'action-button compact small';
          btn.textContent = '对照名单';
          btn.addEventListener('click', doMatch);
          row.appendChild(btn);
        }
      }

      row.appendChild(label);
      row.appendChild(status);
      row.appendChild(mark);
      rows.appendChild(row);
    }
    syncPermGate();
  }

  // 激活步骤门控：「强制激活对应或更高权限」
  //   alpha 版 → dev 或 alpha 任一激活；beta 版 → 四级任一激活；正式版无此步骤
  function permStepPass() {
    const a = state.current;
    if (state.channel === 'alpha') return permLive(a, 'dev') || permLive(a, 'alpha');
    if (state.channel === 'beta') return PERM_ORDER.some((l) => permLive(a, l));
    return true;
  }

  function syncPermGate() {
    const next = $('auth-perms-next');
    if (!next) return;
    const pass = permStepPass();
    next.disabled = !pass;
    const tip = $('auth-perms-tip');
    if (tip) tip.textContent = pass
      ? '权限激活完成，点击进入应用。'
      : (state.channel === 'alpha' ? '本版本为 Alpha 内测版，请激活 Alpha 或更高级权限后继续。'
        : '本版本为 Beta 公测版，请激活任一权限后继续。');
  }

  // ★12-09 修「刚建号权限板块显示未登录」：建号/登入后统一回刷用户卡+权限子页
  function refreshAccountUI() {
    renderBadges($('user-perm-badges'));
    if (window.XVSettings && typeof window.XVSettings.refreshUser === 'function') window.XVSettings.refreshUser();
  }

  // 首启引导（§2.2）：无账号 → 创建 → 密保问题（必设）→（alpha/beta 版）激活步骤 → 完成
  // 从登录页「创建新账号」也走同一流程（已有账号时可返回登录）
  function startCreateFlow() {
    openAuth();
    showPanel('auth-create');
    authError('auth-create', '');
    const needActivate = !!(window.XVAuthChannel && window.XVAuthChannel.needActivate);
    $('auth-username').value = '';
    $('auth-account').value = '';
    $('auth-password').value = '';
    $('auth-create-next').textContent = '下一步';
    const back = $('auth-create-back');
    if (back) back.hidden = !state.accounts.some((a) => a.passHash);
    let pending = null;

    $('auth-create-next').onclick = () => {
      const username = $('auth-username').value;
      const account = $('auth-account').value.trim().toLowerCase();
      const password = $('auth-password').value;
      const err = validateCreate(username, account, password);
      if (err) { authError('auth-create', err); return; }
      pending = { username, account, password };
      showPanel('auth-security');
      authError('auth-security', '');
      $('auth-sec-question').value = '';
      $('auth-sec-answer').value = '';
      $('auth-security-next').textContent = needActivate ? '下一步' : '完成';
    };
    $('auth-security-next').onclick = async () => {
      if (!pending) { showPanel('auth-create'); return; }
      const q = $('auth-sec-question').value;
      const answer = $('auth-sec-answer').value;
      if (!String(q).trim()) { authError('auth-security', '请输入密保问题'); return; }
      if (!answer) { authError('auth-security', '请输入密保答案'); return; }
      const r = createAccount(pending);
      if (!r.ok) { showPanel('auth-create'); authError('auth-create', r.err); return; }
      setSecurityQuestion(q, answer);
      pending = null;
      if (needActivate) {
        showPanel('auth-perms');
        await renderPermStep();
        $('auth-perms-next').onclick = async () => {
          if (!permStepPass()) return;
          // ★12-10 修 VIP 误自动激活：首启建号/激活完成不再自动 matchVip 提权，VIP 仅由用户主动「核对/申请」授予
          closeAuth();
          refreshAccountUI();
        };
        syncPermGate();
      } else {
        closeAuth();
        refreshAccountUI();
      }
    };
    $('auth-sec-answer').onkeydown = (e) => { if (e.key === 'Enter') $('auth-security-next').click(); };
    $('auth-create-back').onclick = () => { startLogin(); };
  }

  // 登录页：多账号 + 记住账号（预填 remembered；未记住才手填账号）+ 忘记密码（密保找回）
  function startLogin() {
    openAuth();
    showPanel('auth-login');
    let pre = '';
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
      pre = c.remembered || c.lastLogin || '';
    } catch (e) { /* 忽略 */ }
    if (!pre && _settings && _settings.remembered) pre = _settings.remembered;
    if (!pre && _settings && _settings.lastLogin) pre = _settings.lastLogin;
    if (!pre && state.accounts.length === 1) pre = state.accounts[0].account;
    $('auth-login-account').value = pre;
    $('auth-login-password').value = '';
    $('auth-remember').checked = !!pre;
    authError('auth-login', '');
    const doLogin = () => {
      const r = login($('auth-login-account').value, $('auth-login-password').value, $('auth-remember').checked);
      if (!r.ok) { authError('auth-login', r.err); return; }
      // ★12-10：登录不再自动 matchVip 提权（VIP 仅由用户主动申请/核对授予）
      closeAuth();
      refreshAccountUI();
    };
    $('auth-login-btn').onclick = doLogin;
    $('auth-login-password').onkeydown = (e) => { if (e.key === 'Enter') doLogin(); };

    // 忘记密码（§1.5）：输入账号 → 展示该账号的密保问题 → 输入答案 → 重置密码
    const showQuestion = () => {
      const name = $('auth-forgot-account').value.trim().toLowerCase();
      const q = $('auth-forgot-question');
      if (!q) return;
      if (!name) { q.textContent = ''; q.hidden = true; return; }
      const a = state.accounts.find((x) => x.account === name);
      if (!a) { q.textContent = '账号不存在'; q.hidden = false; return; }
      if (!a.secHash) { q.textContent = '该账号未设置密保问题'; q.hidden = false; return; }
      q.textContent = '密保问题：' + a.secQuestion;
      q.hidden = false;
    };
    const forgotBtn = $('auth-forgot-btn');
    if (forgotBtn) forgotBtn.onclick = () => {
      showPanel('auth-forgot');
      authError('auth-forgot', '');
      $('auth-forgot-account').value = $('auth-login-account').value.trim();
      $('auth-forgot-answer').value = '';
      $('auth-forgot-new').value = '';
      showQuestion();
    };
    $('auth-forgot-account').oninput = showQuestion;
    $('auth-forgot-back').onclick = () => { showPanel('auth-login'); authError('auth-login', ''); };
    const doForgot = () => {
      const acc = $('auth-forgot-account').value.trim().toLowerCase();
      const r = resetPasswordViaSecurity(acc, $('auth-forgot-answer').value, $('auth-forgot-new').value);
      if (!r.ok) { authError('auth-forgot', r.err); return; }
      showPanel('auth-login');
      authError('auth-login', '');
      $('auth-login-account').value = acc;
      $('auth-login-password').value = '';
      showToast('密码已重置，请用新密码登录', 'success');
    };
    $('auth-forgot-submit').onclick = doForgot;
    $('auth-forgot-new').onkeydown = (e) => { if (e.key === 'Enter') doForgot(); };
    const createBtn = $('auth-login-create-btn');
    if (createBtn) createBtn.onclick = () => { startCreateFlow(); };
  }

  function startOnboarding() { startCreateFlow(); }

  // 启动入口（renderer.js settings init 后调用）
  async function boot() {
    // 首启引导条件：无任何已创建账号（无 passHash）
    if (!state.accounts.some((a) => a.passHash)) {
      startOnboarding();
      return;
    }
    // 冷启自动登入：lastLogin 在（已登录过且未退出）且账号仍存在，直接进
    if (_settings.lastLogin) {
      const a = state.accounts.find((x) => x.account === _settings.lastLogin);
      if (a) {
        state.current = a;
        persist();
        // ★12-10：冷启自动登入不再自动 matchVip 提权（VIP 仅由用户主动申请/核对授予）
        refreshAccountUI();
        return;
      }
    }
    startLogin();
  }

  // ═══════════════ 对外 ═══════════════
  window.XVAuth = {
    // settings 就绪后调用（迁移旧数据 + 渠道判定 + 缓存快存；不弹 UI）
    async init(settings) {
      _settings = settings;
      const m = await window.voidAPI.getSettings(); // 以最新 settings.json 为准（含旧端写入）
      _settings = m;
      state.accounts = (m.accounts || []).map(normAccount);
      migrate(); // 旧 localUser/devMode 一次性并入 accounts（幂等）
      // 版本 → 渠道判定（-Alpha/-Beta 后缀 = 内测/公测版需激活）
      let ver = '';
      try { ver = await window.voidAPI.getVersion(); } catch (e) { ver = ''; }
      if (String(ver).includes('-Alpha')) state.channel = 'alpha';
      else if (String(ver).includes('-Beta')) state.channel = 'beta';
      else state.channel = 'release';
      window.XVAuthChannel = {
        channel: state.channel,
        needActivate: state.channel !== 'release',
      };
      return { channel: state.channel };
    },
    // 决定引导/登录/直入（弹 UI）
    boot,
    startLogin,
    current: () => state.current,
    channel: () => state.channel,
    logout,
    login,
    createAccount,
    switchAccount,
    removeAccount,
    persist,
    badges: () => (state.current ? badgeList(state.current) : []),
    renderBadges,
    permInfo,
    activate,
    matchVip,
    fetchRemote,
    keys: { KEY_URL, VIP_URL, VIP_APPLY_EMAIL, PERM_WINDOW_DAYS, PERM_ORDER, PERM_LABEL },
    // 设置页权限节用
    accountList: () => state.accounts,
    // 资料内页字段（用户名/头像/签名）→ 当前账号 → 落盘
    updateProfile(patch) {
      if (!state.current) return;
      const a = state.current;
      if (patch.username !== undefined) a.username = String(patch.username);
      if (patch.signature !== undefined) a.signature = String(patch.signature);
      if (patch.avatarLetter !== undefined) a.avatarLetter = normalizeAvatarLetter(patch.avatarLetter);
      if (patch.avatarColor !== undefined) a.avatarColor = String(patch.avatarColor);
      if (patch.avatar !== undefined) a.avatar = String(patch.avatar);
      persist();
    },
    // 密保问题（§1.5）：设置/修改 + 账号找回（重置密码）
    setSecurityQuestion,
    resetPasswordViaSecurity,
    // 字母头像（§1.6）：资料页编辑用
    avatar: {
      normalizeLetter: normalizeAvatarLetter,
      isColorValid: isAvatarColorValid,
      colorToCss: avatarColorToCss,
      letters: AVATAR_LETTERS,
      presets: AVATAR_PRESET_COLORS,
      defaultLetter: AVATAR_DEFAULT_LETTER,
      defaultColor: AVATAR_DEFAULT_COLOR,
    },
    // 权限节/登录页用：某账号的 permInfo 视图（含过期态）
    permView(level) {
      if (!state.current) return { live: false };
      return permInfo(state.current, level);
    },
  };
})();
