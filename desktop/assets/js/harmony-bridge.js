// harmony-bridge.js — 鸿蒙 ArkWeb 壳端 voidAPI 适配层
// 壳在页面脚本执行前注入 window.__lgvHarmony（手机/平板）或 window.__lgvHarmonyPc（鸿蒙 PC）。
// 数据持久层 = localStorage（ArkWeb domStorageAccess，形状与 settings.json 一致）；
// 跨域请求 / 外链走原生 proxy window.__lgvNative（fetchText / openUrl）。
// 桌面 preload 已注入 voidAPI、Android platform-bridge 已接管时本文件零动作。
;(function initHarmonyBridge() {
  'use strict';
  if (!window.__lgvHarmony) return; // 非鸿蒙壳
  if (window.voidAPI) return; // 桌面 preload 已就位

  const KEY = 'lgv-settings';
  const LIB_KEY = 'lgv-library';
  const POS_KEY = 'lgv-positions';

  // 与 desktop/main.js DEFAULT_SETTINGS 保持一致
  const DEFAULTS = {
    localDirs: [],
    theme: 'dark',
    themeAccent: '#8b30d6',
    localUser: {},
    devMode: false,
    autoCheckUpdate: false,
    player: { mode: 'overlay', autoNext: true, rememberPos: true },
    browser: { sleepMinutes: 0, startUrl: 'https://v.qq.com' },
    apiList: [
      { value: 'https://jx.xmflv.com/?url=', label: '虾米视频解析' },
      { value: 'https://jx.77flv.cc/?url=', label: '七七云解析' },
      { value: 'https://jx.playerjy.com/?url=', label: 'Player-JY' },
      { value: 'https://jiexi.789jiexi.icu:4433/?url=', label: '789解析' },
      { value: 'https://jx.2s0.cn/player/?url=', label: '极速解析' },
      { value: 'https://bd.jx.cn/?url=', label: '冰豆解析' },
      { value: 'https://jx.973973.xyz/?url=', label: '973解析' },
      { value: 'https://www.ckplayer.vip/jiexi/?url=', label: 'CK' },
      { value: 'https://jx.nnxv.cn/tv.php?url=', label: '七哥解析' },
      { value: 'https://www.yemu.xyz/?url=', label: '夜幕' },
      { value: 'https://www.pangujiexi.com/jiexi/?url=', label: '盘古' },
      { value: 'https://www.playm3u8.cn/jiexi.php?url=', label: 'playm3u8' },
      { value: 'https://video.isyour.love/player/getplayer?url=', label: '芒果TV1' },
      { value: 'https://im1907.top/?jx=', label: '芒果TV2' },
      { value: 'https://jx.hls.one/?url=', label: 'HLS解析' },
    ],
    dramaSites: [],
  };

  const readJson = (k, fb) => {
    try {
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      return v === null || v === undefined ? fb : v;
    } catch (e) { return fb; }
  };
  const writeJson = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 忽略 */ }
    return v;
  };
  const readSettings = () => {
    const stored = readJson(KEY, {});
    const m = Object.assign({}, DEFAULTS, stored);
    m.player = Object.assign({}, DEFAULTS.player, stored.player || {});
    m.browser = Object.assign({}, DEFAULTS.browser, stored.browser || {});
    return m;
  };

  // 平台标识：手机/平板沿用 Android 移动布局（底栏 + 触屏尺寸）；鸿蒙 PC 走桌面布局
  const root = document.documentElement;
  root.classList.add('platform-harmony');
  if (!window.__lgvHarmonyPc) root.classList.add('platform-android');

  const native = window.__lgvNative || null;
  const VERSION = String(window.__lgvVersion || '1.2.1');
  const KEY_URL = 'https://api.pointers-box.cc.cd/key/passwords.mcx';
  const VIP_URL = 'https://api.pointers-box.cc.cd/key/vip.mcx';

  window.voidAPI = {
    // --- 窗口控制（鸿蒙壳无窗口概念）---
    showWindow: () => {},
    minimizeWindow: () => {},
    maximizeWindow: () => {},
    closeWindow: () => {},

    // --- 页面（首启恢复 = 解析&浏览器页）---
    onInitPage: (cb) => { setTimeout(() => { try { cb('browser'); } catch (e) { /* 忽略 */ } }, 80); },
    onPageNavigate: () => {},

    // --- 设置 / 影视库 / 播放进度（localStorage 持久层，形状同桌面 settings.json）---
    getSettings: async () => readSettings(),
    setSettings: async (patch) => {
      const s = Object.assign(readSettings(), patch || {});
      writeJson(KEY, s);
      return s;
    },
    getLibrary: async () => readJson(LIB_KEY, []),
    setLibrary: async (items) => writeJson(LIB_KEY, items || []),
    getPosition: async (file) => { const p = readJson(POS_KEY, {}); return p[file] || 0; },
    setPosition: async (file, pos) => { const p = readJson(POS_KEY, {}); p[file] = pos; writeJson(POS_KEY, p); },
    clearPosition: async (file) => { const p = readJson(POS_KEY, {}); delete p[file]; writeJson(POS_KEY, p); },

    // --- 本地视频（鸿蒙壳无本地目录扫描：空结果）---
    scanDir: async () => [],
    scanDirs: async () => [],
    openFileDialog: async () => null,
    openDirsDialog: async () => null,
    checkLocalDirPermission: async () => ({ required: false, granted: false, privateDir: '' }),

    // --- 其它 ---
    getVersion: async () => VERSION,
    // 无图片头像选择（settings.js 据此隐藏上传入口，使用字母头像）
    openExternalLink: (url) => {
      if (native && native.openUrl) { try { native.openUrl(String(url)); } catch (e) { /* 忽略 */ } }
    },

    // --- 浏览器会话（无原生内嵌浏览器会话）---
    resetBrowserSession: () => {},

    // --- 播放器独立窗口（鸿蒙壳不单开窗口：回退为主界面叠层播放）---
    openPlayerWindow: (payload) => {
      const s = readSettings();
      if (s.player) s.player.mode = 'overlay';
      writeJson(KEY, s);
      const live = window.XVSettings && window.XVSettings.getSettings ? window.XVSettings.getSettings() : null;
      if (live && live.player) live.player.mode = 'overlay';
      if (window.XVPlayer) window.XVPlayer.open(payload);
    },

    // --- 内嵌浏览器（鸿蒙壳：系统浏览器打开解析后的地址）---
    openBrowser: (opts) => {
      const url = (opts && opts.url) || 'https://v.qq.com';
      if (native && native.openUrl) { try { native.openUrl(String(url)); } catch (e) { /* 忽略 */ } }
    },
    getBrowserSession: async () => null,
    syncSystemBars: async () => {},

    // --- 账号系统远程 MCX（规范 §6.6：白名单 + 原生 http 绕 CORS）---
    fetchMuxed: async (url) => {
      const u = String(url || '');
      if (u !== KEY_URL && u !== VIP_URL) return { ok: false, error: 'blocked' };
      if (!native || !native.fetchText) return { ok: false, error: 'unavailable' };
      try {
        const text = await native.fetchText(u);
        if (typeof text !== 'string' || !text) return { ok: false, error: 'empty' };
        return { ok: true, text };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e) };
      }
    },

    // --- 更新（鸿蒙侧载分发：不做应用内下载更新）---
    checkForUpdates: async () => ({ hasUpdate: false, current: VERSION, latest: VERSION }),
    downloadUpdate: async () => {},
    installUpdate: () => {},
    onUpdateEvent: () => {},
  };
})();
