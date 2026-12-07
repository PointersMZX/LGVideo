// mcx.js — LGVideo 数据容器（MCX）与密码字段（PWS）解码，零依赖 vanilla
// ★12-07 账号系统：从 Pointers-Tools 移植（算法与密钥逐字节一致，跨应用共享）
//
// MCX 文件格式（v1）：.mcx = 单行 base64 文本，解码后为
//   偏移 0..2 "MCX" 魔数 / 偏移 3 版本 0x01 / 偏移 4..19 16B 随机盐 / 偏移 20+ 密文
//   密钥流 = FNV1a(key ‖ salt) 播种的 mulberry32 PRNG 输出（32 位大端字流，每字 4 字节）
//   明文 = JSON 文本 UTF-8 字节 XOR 密钥流
//
// PWS 字段加密（v1）：值 = "PWS1." + base64(salt[16] ‖ 帧字节 XOR 密钥流)
//   帧字节 = MAGIC[4]("PWS\x01") ‖ 明文 UTF-8；解密先校验魔数帧，不符=密钥不对/损坏→null
//
// 安全定位（与源项目一致）：挡「改后缀直接看」，不防逆向提钥。
// 密钥 = KEY_A[i] ^ KEY_B[i] 运行时合成（源码无明文可 grep）。
// 换密钥时必须同步：本文件 + Pointers-Tools/Pointers-BOX 的 MCX 模块 + 已发布的 .mcx 文件。
;(function initMuxed() {
  'use strict';

  const MAGIC = [0x4d, 0x43, 0x58]; // "MCX"
  const VERSION = 1;
  const SALT_LEN = 16;

  const KEY_A = [
    0x5d, 0x97, 0xfc, 0x2e, 0xe7, 0xfe, 0x17, 0x40, 0xba, 0xf2, 0x03, 0x0c, 0x8a, 0x60, 0x44, 0x63,
    0x54, 0xa9, 0x9f, 0x51, 0x11, 0xf6, 0x8c, 0xe7, 0x38, 0xec, 0x9e, 0x72, 0x2b, 0x54, 0x3e, 0x0d,
  ];
  const KEY_B = [
    0x16, 0x25, 0x5d, 0xa7, 0xe1, 0x61, 0xcf, 0x01, 0x21, 0x1b, 0x2b, 0xcb, 0x71, 0x36, 0x63, 0xec,
    0x52, 0x01, 0x34, 0x3b, 0x9b, 0x79, 0xac, 0x31, 0x07, 0x69, 0xf6, 0xb6, 0x3e, 0xdb, 0x18, 0x31,
  ];
  const keyBytes = KEY_A.map((b, i) => b ^ KEY_B[i]);

  // ── PWS 字段加密（独立密钥，与 MCX 容器密钥分离） ──
  const PWS_PREFIX = 'PWS1.';
  const PWS_MAGIC = [0x50, 0x57, 0x53, 0x01];
  const PWS_KEY_A = [
    0x06, 0xd4, 0x07, 0x2d, 0xd8, 0x0b, 0x99, 0xc5, 0xb8, 0xaa, 0xdd, 0xd5, 0xcf, 0xcb, 0x5d, 0xcd,
    0x9f, 0x61, 0xa0, 0x3e, 0x9d, 0x56, 0xcf, 0x7c, 0x9a, 0xa0, 0xe7, 0xdd, 0x40, 0x3e, 0x58, 0xfb,
  ];
  const PWS_KEY_B = [
    0xe0, 0xca, 0x61, 0xcc, 0x54, 0xc8, 0x93, 0x17, 0x19, 0x35, 0xd4, 0xb0, 0xf4, 0xdd, 0x03, 0x4f,
    0x4e, 0x03, 0xcb, 0xfd, 0x56, 0x92, 0xfe, 0x78, 0x8e, 0xa1, 0xe1, 0x39, 0x5d, 0x9a, 0x9c, 0x95,
  ];
  const pwsKeyBytes = PWS_KEY_A.map((b, i) => b ^ PWS_KEY_B[i]);

  // FNV-1a 32 位
  function fnv1a(bytes) {
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i] | 0;
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  // mulberry32：确定性 PRNG（同 seed 必同输出）
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0);
    };
  }

  // 密钥流：seed 播种的 PRNG 输出 32 位大端字流（每字取 4 字节）
  function keystream(seed, length) {
    const rng = mulberry32(seed);
    const out = new Array(length);
    for (let i = 0; i < length; i += 4) {
      const w = rng();
      out[i] = (w >>> 24) & 0xff;
      if (i + 1 < length) out[i + 1] = (w >>> 16) & 0xff;
      if (i + 2 < length) out[i + 2] = (w >>> 8) & 0xff;
      if (i + 3 < length) out[i + 3] = w & 0xff;
    }
    return out;
  }

  // ── base64（宽容解码：忽略空白/换行；非法返回 null） ──
  function b64Decode(text) {
    const clean = String(text).replace(/[^A-Za-z0-9+/=]/g, '');
    if (clean.length === 0 || clean.length % 4 !== 0) return null;
    try {
      if (typeof window !== 'undefined' && typeof window.atob === 'function') {
        const bin = window.atob(clean);
        const out = new Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      if (typeof Buffer !== 'undefined') {
        return Array.from(Buffer.from(clean, 'base64'));
      }
    } catch (e) { /* fallthrough */ }
    return null;
  }

  function b64Encode(bytes) {
    if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
      let s = '';
      const u = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
      for (let i = 0; i < u.length; i += 0x8000) {
        s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000)));
      }
      return window.btoa(s);
    }
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    throw new Error('缺少 base64 编码能力');
  }

  function randomSalt(length, rng) {
    try {
      if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
        return Array.from(window.crypto.getRandomValues(new Uint8Array(length)));
      }
    } catch (e) { /* 回落 */ }
    if (rng) {
      const out = new Array(length);
      for (let i = 0; i < length; i++) out[i] = Math.floor((rng() % 1) * 256);
      return out;
    }
    const out = new Array(length);
    for (let i = 0; i < length; i++) out[i] = Math.floor(Math.random() * 256);
    return out;
  }

  function toUtf8(text) {
    try {
      if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(text));
    } catch (e) { /* 回落 */ }
    const out = [];
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function fromUtf8(bytes) {
    try {
      if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(Uint8Array.from(bytes));
    } catch (e) { /* 回落 */ }
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i] | 0);
    return decodeURIComponent(escape(s));
  }

  // ── MCX 容器 ──
  /** 明文 JSON → .mcx 文件内容（单行 base64）。测试/工具用。 */
  function encryptMuxed(plainText, rng) {
    const salt = randomSalt(SALT_LEN, rng);
    const pt = toUtf8(plainText);
    const ks = keystream(fnv1a(keyBytes.concat(salt)), pt.length);
    const ct = pt.map((b, i) => (b | 0) ^ (ks[i] | 0));
    return b64Encode([...MAGIC, VERSION, ...salt, ...ct]);
  }

  /** 解密 .mcx 文件内容 → 明文 JSON 文本；非 mcx/损坏返回 null（不抛错） */
  function decryptMuxed(raw) {
    if (typeof raw !== 'string') return null;
    const bytes = b64Decode(raw);
    if (!bytes || bytes.length < MAGIC.length + 1 + SALT_LEN + 1) return null;
    for (let i = 0; i < MAGIC.length; i++) if ((bytes[i] | 0) !== MAGIC[i]) return null;
    if ((bytes[MAGIC.length] | 0) !== VERSION) return null;
    const salt = bytes.slice(MAGIC.length + 1, MAGIC.length + 1 + SALT_LEN);
    const ct = bytes.slice(MAGIC.length + 1 + SALT_LEN);
    if (ct.length === 0) return null;
    const ks = keystream(fnv1a(keyBytes.concat(salt)), ct.length);
    return fromUtf8(ct.map((b, i) => (b | 0) ^ (ks[i] | 0)));
  }

  // ── PWS 字段 ──
  /** PWS 密文字段 → 明文；解不开（无魔数帧=密钥不对/外来值/损坏）返回 null；空串=空密码 */
  function pwDecrypt(cipher) {
    if (typeof cipher !== 'string') return null;
    if (cipher === '') return '';
    if (cipher.indexOf(PWS_PREFIX) !== 0) return null;
    const bytes = b64Decode(cipher.slice(PWS_PREFIX.length));
    if (!bytes || bytes.length < SALT_LEN + PWS_MAGIC.length) return null;
    const salt = bytes.slice(0, SALT_LEN);
    const ct = bytes.slice(SALT_LEN);
    const ks = keystream(fnv1a(pwsKeyBytes.concat(salt)), ct.length);
    const pt = ct.map((b, i) => (b | 0) ^ (ks[i] | 0));
    for (let i = 0; i < PWS_MAGIC.length; i++) if ((pt[i] | 0) !== PWS_MAGIC[i]) return null;
    return fromUtf8(pt.slice(PWS_MAGIC.length));
  }

  /** 明文 → PWS 密文字段（空串直通）。工具用。 */
  function pwEncrypt(plain, rng) {
    if (plain === '') return '';
    const salt = randomSalt(SALT_LEN, rng);
    const pt = PWS_MAGIC.concat(toUtf8(plain));
    const ks = keystream(fnv1a(pwsKeyBytes.concat(salt)), pt.length);
    const ct = pt.map((b, i) => (b | 0) ^ (ks[i] | 0));
    return PWS_PREFIX + b64Encode(salt.concat(ct));
  }

  // ── 远程拉取件解析（passwords.mcx / vip.mcx，线上 200 实测） ──
  /** passwords.mcx（{passwords:[{name,password}]}，PWS1 字段）→ 各权限当期密码
   *  返回 { alpha: "明文密码"|null, beta: "明文密码"|null }；解析失败返回 null */
  function parseKeyMuxed(raw) {
    const text = decryptMuxed(raw);
    if (text == null) return null;
    let j;
    try { j = JSON.parse(text); } catch (e) { return null; }
    const arr = (j && j.passwords) || [];
    const out = { alpha: null, beta: null };
    for (const it of arr) {
      if (!it || typeof it.name !== 'string') continue;
      const k = it.name.toLowerCase();
      if (k === 'alpha' || k === 'beta') out[k] = pwDecrypt(it.password);
    }
    return out;
  }

  /** vip.mcx（{vip:[{name,account}]}）→ 账号名单数组；解析失败返回 null */
  function parseVipMuxed(raw) {
    const text = decryptMuxed(raw);
    if (text == null) return null;
    let j;
    try { j = JSON.parse(text); } catch (e) { return null; }
    const arr = (j && j.vip) || [];
    const accounts = [];
    for (const it of arr) {
      if (it && typeof it.account === 'string' && it.account) accounts.push(it.account.toLowerCase());
    }
    return accounts;
  }

  window.LGVMCX = {
    decryptMuxed,
    encryptMuxed,
    openMuxed: (raw) => decryptMuxed(raw) || raw, // 明文 JSON 直通（兼容旧格式）
    pwDecrypt,
    pwEncrypt,
    parseKeyMuxed,
    parseVipMuxed,
    b64Decode,
  };
})();
