// themes.js — LG Video 主题系统 v3（Material 3 Expressive token 体系）
// 纯黑/纯白基底（★11-22 用户定案：深色=#000、浅色=#fff，紫色只出现在可自定义强调色）
// + M3 色彩角色（surfaceContainer 分层 / primary 容器色由强调色运行时衍生）
// 持久化：settings.json 的 theme / themeAccent（localStorage 同步快取防闪变）
// ★11-30 M3E 换代：液态玻璃材质链整体退役（glass-svg/liquid-glass.css/流动光斑已删）
;(function initThemes() {

  const DEFAULT_ACCENT = '#8b30d6';

  const hexToRgba = (hex, alpha) => {
    let h = String(hex || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    if (isNaN(n)) return `rgba(0,0,0,${alpha})`;
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  };

  // RGB 线性混色（t = b 的占比）：容器色/容器 on 色由强调色衍生用
  const mix = (hexA, hexB, t) => {
    const pa = hexToRgb(hexA), pb = hexToRgb(hexB);
    const ch = (i) => Math.round(pa[i] + (pb[i] - pa[i]) * t);
    return `rgb(${ch(0)}, ${ch(1)}, ${ch(2)})`;
  };
  function hexToRgb(hex) {
    let h = String(hex || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    if (isNaN(n)) return [0, 0, 0];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // 旧主题键 → 新双主题（对齐 Pointers-BOX migrateThemeKey 语义）
  function migrateThemeKey(raw) {
    const k = String(raw || '');
    if (k === 'dark' || k === 'light') return k;
    if (k === 'white') return 'light';
    // xingyu 紫金黑 / black 纯黑 / glass / custom-* 及未知 → dark
    return 'dark';
  }

  function normalizeAccent(raw) {
    let h = String(raw || '').trim().replace('#', '').toLowerCase();
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/.test(h)) return DEFAULT_ACCENT;
    return '#' + h;
  }

  // ---------- M3 色彩角色表（纯黑白基底；容器色 = 强调色衍生 + 中性灰分层） ----------
  // ★11-22 用户定案：深色=纯黑、浅色=纯白，基底零紫调。
  const SURFACES = {
    dark: {
      surface: '#000000',
      surfaceLow: '#0b0b0b',
      surfaceC: '#121212',
      surfaceHigh: '#1a1a1a',
      surfaceHighest: '#242424',
      onSurface: '#f2f2f2',
      onSurfaceVariant: '#9a9a9a',
      outline: '#8a8a8a',
      outlineVariant: 'rgba(255, 255, 255, 0.14)',
      secondaryContainer: '#2e2e2e',
      onSecondaryContainer: '#e8e8e8',
      error: '#ffb4ab',
      onError: '#5c1109',
      inverseSurface: '#e8e8e8',
      inverseOnSurface: '#141414',
      scrim: 'rgba(0, 0, 0, 0.50)',
      navIdle: 'rgba(242, 242, 242, 0.55)',
      navHover: 'rgba(242, 242, 242, 0.92)',
      stateHover: 'rgba(255, 255, 255, 0.08)',
      statePress: 'rgba(255, 255, 255, 0.14)',
      elev1: '0 1px 3px rgba(0, 0, 0, 0.45)',
      elev2: '0 4px 14px rgba(0, 0, 0, 0.50)',
      elev3: '0 14px 36px rgba(0, 0, 0, 0.55)',
      containerBase: '#1a1a1a', // primaryContainer 调和基底（深色取 high 容器）
    },
    light: {
      surface: '#ffffff',
      surfaceLow: '#f6f6f6',
      surfaceC: '#efefef',
      surfaceHigh: '#e6e6e6',
      surfaceHighest: '#dcdcdc',
      onSurface: '#141414',
      onSurfaceVariant: '#6f6f6f',
      outline: '#7a7a7a',
      outlineVariant: 'rgba(0, 0, 0, 0.14)',
      secondaryContainer: '#d9d9d9',
      onSecondaryContainer: '#1d1d1d',
      error: '#b3261e',
      onError: '#ffffff',
      inverseSurface: '#1d1d1d',
      inverseOnSurface: '#f0f0f0',
      scrim: 'rgba(0, 0, 0, 0.35)',
      navIdle: 'rgba(20, 20, 20, 0.60)',
      navHover: 'rgba(20, 20, 20, 0.95)',
      stateHover: 'rgba(0, 0, 0, 0.06)',
      statePress: 'rgba(0, 0, 0, 0.12)',
      elev1: '0 1px 3px rgba(0, 0, 0, 0.10)',
      elev2: '0 4px 14px rgba(0, 0, 0, 0.12)',
      elev3: '0 14px 36px rgba(0, 0, 0, 0.16)',
      containerBase: '#ffffff',
    },
  };

  // ---------- CSS 变量注入（一个出口） ----------
  let domStyle = null;
  const setThemeVars = (body) => {
    if (!domStyle) {
      domStyle = document.createElement('style');
      domStyle.id = 'lgv-theme-style';
      document.head.appendChild(domStyle);
    }
    domStyle.innerText = body;
  };

  let state = { theme: 'dark', accent: DEFAULT_ACCENT };

  function applyTheme(theme, accent) {
    const t = SURFACES[theme] || SURFACES.dark;
    state.theme = SURFACES[theme] ? theme : 'dark';
    state.accent = normalizeAccent(accent || DEFAULT_ACCENT);
    const a = state.accent;
    const isDark = state.theme === 'dark';
    const v = [];
    const put = (k, val) => v.push(`${k}:${val};`);

    // M3 色彩角色（style.css 消费的唯一来源）
    put('--surface', t.surface);
    put('--surface-low', t.surfaceLow);
    put('--surface-c', t.surfaceC);
    put('--surface-high', t.surfaceHigh);
    put('--surface-highest', t.surfaceHighest);
    put('--on-surface', t.onSurface);
    put('--on-surface-variant', t.onSurfaceVariant);
    put('--outline', t.outline);
    put('--outline-variant', t.outlineVariant);
    put('--secondary-container', t.secondaryContainer);
    put('--on-secondary-container', t.onSecondaryContainer);
    put('--error', t.error);
    put('--on-error', t.onError);
    put('--inverse-surface', t.inverseSurface);
    put('--inverse-on-surface', t.inverseOnSurface);
    put('--scrim', t.scrim);
    put('--nav-idle', t.navIdle);
    put('--nav-hover', t.navHover);
    put('--state-hover', t.stateHover);
    put('--state-press', t.statePress);
    put('--elev-1', t.elev1);
    put('--elev-2', t.elev2);
    put('--elev-3', t.elev3);

    // primary 链（强调色 = 用户自定义；容器色运行时衍生）
    put('--primary', a);
    put('--on-primary', '#ffffff');
    put('--primary-container', mix(a, t.containerBase, isDark ? 0.30 : 0.16));
    put('--on-primary-container', isDark ? mix(a, '#ffffff', 0.45) : mix(a, '#000000', 0.45));
    put('--accent-soft', hexToRgba(a, 0.35));
    put('--lgv-accent-soft', hexToRgba(a, 0.35));
    put('--accent-dim', hexToRgba(a, 0.14));
    put('--lgv-accent-dim', hexToRgba(a, 0.14));

    // 旧变量名兼容层（settings.js/browser.js 少量引用 + 主题预览 tile）
    put('--primary-bg', t.surface);
    put('--secondary-bg', t.surfaceC);
    put('--accent-color', t.surfaceHigh);
    put('--highlight-color', a);
    put('--gold-color', a);
    put('--lgv-accent', a);
    put('--accent-dim', hexToRgba(a, 0.14));
    put('--lgv-accent-dim', hexToRgba(a, 0.14));
    put('--text-color', t.onSurface);
    put('--text-secondary-color', t.onSurfaceVariant);
    put('--snackbar-bg', t.inverseSurface);
    put('--snackbar-fg', t.inverseOnSurface);

    setThemeVars(`:root{${v.join('')}}`);
    document.documentElement.dataset.theme = state.theme;
  }

  // 同步快取（settings 加载前防闪变；桌面 dev 刷新/Android 冷启各一次）
  const CACHE_KEY = 'lgv-appearance';
  const readCache = () => {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (e) { return {}; }
  };
  const writeCache = (theme, accent) => {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ theme, accent })); } catch (e) {}
  };

  const cached = readCache();
  applyTheme(migrateThemeKey(cached.theme), cached.accent);

  window.XVThemes = {
    DEFAULT_ACCENT,
    getState() { return { theme: state.theme, accent: state.accent }; },
    // 从 settings 同步（含旧键迁移；customThemes 旧档丢弃）
    hydrate(settings) {
      const theme = migrateThemeKey(settings.theme || settings.themeId);
      const accent = normalizeAccent(settings.themeAccent);
      writeCache(theme, accent);
      applyTheme(theme, accent);
      // 迁移结果回写（一次性；主进程/原生把旧键清掉）
      if (settings.themeId || settings.customThemes) {
        window.voidAPI.setSettings({
          theme, themeAccent: accent,
          themeId: null, customThemes: null,
        }).catch(() => {});
      }
    },
    select(theme, accent) {
      const t = migrateThemeKey(theme);
      const a = normalizeAccent(accent || state.accent);
      writeCache(t, a);
      applyTheme(t, a);
      // ★11-30 M3E：Android 页面内切主题即时同步系统状态栏/导航栏（桌面 preload 无此方法）
      if (window.voidAPI && typeof window.voidAPI.syncSystemBars === 'function') {
        window.voidAPI.syncSystemBars(t).catch(() => {});
      }
      return window.voidAPI.setSettings({ theme: t, themeAccent: a });
    },
    setAccent(accent) {
      const a = normalizeAccent(accent);
      writeCache(state.theme, a);
      applyTheme(state.theme, a);
      return window.voidAPI.setSettings({ themeAccent: a });
    },
  };
})();
