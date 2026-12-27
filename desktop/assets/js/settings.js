// settings.js — 设置页 v2（对齐 Pointers-BOX v2.6.0 卡片流形态）
// 本地用户卡片置顶 + 点入资料内页 / 关于 / 主题（dark·light+强调色） / 解析接口 / 影视导航 /
// 浏览器 / 播放器 / 更新检查（自动检测+渠道：Android 固定 GitHub+网盘手动入口） / 开发者模式置底。
// 控件规则：命名选项一律下拉、开关一律 Switch、禁折叠全平铺。
;(function initSettings() {

  const $ = (id) => document.getElementById(id);
  let settings = null;
  const IS_ANDROID = document.documentElement.classList.contains('platform-android');
  // 网盘手动下载入口（甘露影视分享页；检测渠道不受影响）
  const NETDISK_URL = 'https://share.feijipan.com/s/dgzZYGJw';

  const parseInput = (text) =>
    text.split('\n').map(l => l.trim()).filter(l => l.includes('|')).map(l => {
      const i = l.indexOf('|');
      return { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
    }).filter(x => x.label || x.value);

  const formatForInput = (list) => (list || []).map(x => `${x.label}|${x.value}`).join('\n');

  const updateLineCount = (textarea, display) => {
    display.textContent = String(textarea.value.split('\n').filter(l => l.trim() !== '').length);
  };

  const save = async (patch) => {
    const s2 = await window.voidAPI.setSettings(patch);
    settings = s2;
    window.XVThemes.hydrate(s2);
    return s2;
  };

  // ---------- 本地用户（★12-07 账号系统：资料字段落在当前账号上，经 XVAuth 读写） ----------
  // 旧 localUser 由 auth.js 迁移（首账号承接 username/avatar/signature）；此处兼容未登录态占位
  // v1.2.1（规范 §1.6）：头像 = 字母 + 颜色（默认红 A）；桌面端仍可上传图片头像，图片优先显示
  function currentProfile() {
    const a = (window.XVAuth && window.XVAuth.current()) || null;
    if (a) {
      return {
        username: a.username || 'admin',
        avatar: a.avatar || '',
        avatarLetter: a.avatarLetter || 'A',
        avatarColor: a.avatarColor || '红',
        signature: a.signature || '',
      };
    }
    // 未登入（登录页未通过）：回落旧 localUser 占位，避免空卡片
    const u = settings.localUser;
    return {
      username: (u && u.username) || 'admin',
      avatar: (u && u.avatar) || '',
      avatarLetter: (u && u.avatarLetter) || 'A',
      avatarColor: (u && u.avatarColor) || '红',
      signature: (u && u.signature) || '',
    };
  }

  // 字母头像绘制（§1.6）：有图片 → 图片铺满；无图片 → 彩色底 + 一个字母（默认红 A）
  function paintAvatar(el, p) {
    if (!el || !window.XVAuth) return;
    const A = window.XVAuth.avatar;
    if (p.avatar) {
      el.classList.remove('placeholder');
      el.style.background = 'transparent';
      el.style.backgroundImage = `url(${p.avatar})`;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.textContent = '';
      return;
    }
    el.classList.add('placeholder');
    el.style.backgroundImage = 'none';
    el.style.background = A.colorToCss(p.avatarColor || A.defaultColor);
    el.style.color = '#ffffff';
    el.textContent = A.normalizeLetter(p.avatarLetter || A.defaultLetter);
  }

  function renderUserCard() {
    const u = currentProfile();
    paintAvatar($('user-avatar'), u);
    $('user-name').textContent = u.username;
    // 状态位 = 签名或引导文案；权限徽章（Root/SVIP/MAX/单权限）由 XVAuth 渲染多徽章行
    $('user-status').textContent = u.signature || '点击编辑个人资料';
    if (window.XVAuth) window.XVAuth.renderBadges($('user-perm-badges'));
  }

  // 资料页草稿：图片头像（桌面端）pendingAvatar = null 未改 / 字符串新图 / '' 清除
  let profileDraft = null; // 进入资料页时的快照（撤回基准）
  let pendingAvatar = null;
  function draftAvatar() {
    if (pendingAvatar !== null) return pendingAvatar;
    return profileDraft ? profileDraft.avatar : '';
  }

  function renderPresetColors(selected) {
    const row = $('user-avatar-presets');
    if (!row || !window.XVAuth) return;
    const A = window.XVAuth.avatar;
    row.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'about-text small';
    label.textContent = '预设色';
    row.appendChild(label);
    for (const c of A.presets) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'avatar-color-dot' + (c.name === selected ? ' active' : '');
      dot.title = c.name;
      dot.style.background = c.value;
      dot.addEventListener('click', () => {
        $('user-avatar-color').value = c.name;
        refreshAvatarPreview();
      });
      row.appendChild(dot);
    }
  }

  function updateColorHint() {
    if (!window.XVAuth) return;
    const A = window.XVAuth.avatar;
    const v = $('user-avatar-color').value.trim();
    const hint = $('user-avatar-color-hint');
    if (!v) { hint.textContent = ''; return; }
    if (A.isColorValid(v)) {
      hint.textContent = '';
    } else {
      hint.textContent = '颜色格式：预设名 / R,G,B（各 3 位 000-255）/ #RRGGBB';
      hint.style.color = 'var(--error)';
    }
  }

  function refreshAvatarPreview() {
    if (!window.XVAuth) return;
    const p = {
      avatar: draftAvatar(),
      avatarLetter: $('user-avatar-letter').value,
      avatarColor: $('user-avatar-color').value,
    };
    paintAvatar($('user-avatar-edit'), p);
    renderPresetColors($('user-avatar-color').value.trim());
    updateColorHint();
    $('user-avatar-remove').hidden = !draftAvatar();
  }

  function fillUserForm() {
    const u = currentProfile();
    paintAvatar($('user-avatar-edit'), u);
    $('user-username').value = u.username;
    $('user-signature').value = u.signature;
    $('user-avatar-letter').value = u.avatarLetter || 'A';
    $('user-avatar-color').value = u.avatarColor || '红';
    renderPresetColors(u.avatarColor || '红');
    updateColorHint();
    // 图片头像：桌面端可上传；Android（桥接方法恒返回空）/鸿蒙（无该方法）→ 隐藏整行，只用字母头像
    const canPick = typeof window.voidAPI.pickAvatar === 'function' && !IS_ANDROID;
    $('avatar-image-row').hidden = !canPick;
    $('avatar-hint').textContent = canPick ? '' : '当前平台不支持图片头像，使用字母头像';
    $('user-avatar-remove').hidden = !u.avatar;
  }

  // ★12-09 三次轮：资料页「撤回/保存」两按钮所需的状态（profileDraft/pendingAvatar 见上）
  function snapshotProfile() {
    const u = currentProfile();
    profileDraft = {
      username: u.username,
      signature: u.signature,
      avatar: u.avatar,
      avatarLetter: u.avatarLetter,
      avatarColor: u.avatarColor,
    };
    pendingAvatar = null;
  }

  async function compressAvatar(filePath) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        // 居中裁方
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve('');
      img.src = 'file:///' + String(filePath).replace(/\\/g, '/');
    });
  }

  function initUserCard() {
    const card = $('user-card');
    card.addEventListener('click', () => {
      fillUserForm();
      snapshotProfile();
      $('settings-main').hidden = true;
      $('user-page').hidden = false;
    });
    $('user-page-back').addEventListener('click', () => {
      $('user-page').hidden = true;
      $('settings-main').hidden = false;
      renderUserCard();
    });

    const saveUser = async (patch) => {
      // 资料字段落当前账号（auth.js 统一 persist）
      if (window.XVAuth && window.XVAuth.current()) {
        window.XVAuth.updateProfile(patch);
      } else {
        await save({ localUser: patch }); // 未登录兜底（不应到达）
      }
    };

    // 字母头像编辑：字母 / 颜色改动即时反映到预览（不落盘；「保存」才写回账号）
    $('user-avatar-letter').addEventListener('input', () => refreshAvatarPreview());
    $('user-avatar-color').addEventListener('input', () => refreshAvatarPreview());

    // ★12-09 三次轮：用户要求「撤回、保存」两个按钮避免误操作。
    // 输入即时反映到界面但不落盘；「保存」才写盘，「撤回」回到进入本页时的快照。
    $('user-save-btn').addEventListener('click', async () => {
      if (!window.XVAuth) return;
      const A = window.XVAuth.avatar;
      const color = $('user-avatar-color').value.trim();
      if (!A.isColorValid(color) && !draftAvatar()) {
        showToast('颜色格式：预设名 / R,G,B / #RRGGBB', 'error');
        return;
      }
      const patch = {
        username: $('user-username').value.trim() || 'admin',
        signature: $('user-signature').value,
        avatarLetter: A.normalizeLetter($('user-avatar-letter').value),
        avatarColor: A.isColorValid(color) ? color : A.defaultColor,
      };
      if (pendingAvatar !== null) patch.avatar = pendingAvatar;
      await saveUser(patch);
      snapshotProfile();
      fillUserForm();
      renderUserCard();
      showToast('资料已保存', 'success');
    });
    $('user-revert-btn').addEventListener('click', () => {
      $('user-username').value = profileDraft ? profileDraft.username : '';
      $('user-signature').value = profileDraft ? profileDraft.signature : '';
      $('user-avatar-letter').value = profileDraft ? profileDraft.avatarLetter : 'A';
      $('user-avatar-color').value = profileDraft ? profileDraft.avatarColor : '红';
      pendingAvatar = null;
      fillUserForm();
      showToast('已撤回修改', 'info');
    });

    $('user-avatar-btn').addEventListener('click', async () => {
      if (typeof window.voidAPI.pickAvatar !== 'function') return;
      const filePath = await window.voidAPI.pickAvatar();
      if (!filePath) return;
      const dataURL = await compressAvatar(filePath);
      if (!dataURL) { showToast('头像读取失败', 'error'); return; }
      pendingAvatar = dataURL; // 只改预览，等「保存」才落盘
      refreshAvatarPreview();
      showToast('已选择头像，点「保存」生效', 'info');
    });
    $('user-avatar-remove').addEventListener('click', () => {
      pendingAvatar = '';
      refreshAvatarPreview();
      showToast('已移除图片头像，点「保存」生效', 'info');
    });
  }

  // ---------- 关于 ----------
  async function initAbout() {
    try {
      $('about-version').textContent = 'v' + await window.voidAPI.getVersion();
    } catch (e) {}

    // ★12-09 三次轮：删除全部开源协议内容（pact-modal/许可协议入口/首启同意检查）
    // 关于页描述=应用版本号 + 简短介绍；链接外跳（外链走系统浏览器）
    document.querySelectorAll('.link-open').forEach(a => {
      a.addEventListener('click', (ev) => {
        ev.preventDefault();
        window.voidAPI.openExternalLink(a.href);
      });
    });
  }

  // ---------- 主题（dark/light 预览卡 + 强调色） ----------
  const ACCENT_PRESETS = ['#8b30d6', '#d4b06f', '#4fd1c5', '#ed64a6', '#4299e1', '#48bb78'];

  function renderThemeTiles() {
    const tiles = $('theme-tiles');
    tiles.innerHTML = '';
    const st = window.XVThemes.getState();
    const previews = [
      { key: 'dark', name: '深色', bg: 'linear-gradient(150deg, #000000 55%, var(--primary) 55%)' },
      { key: 'light', name: '浅色', bg: 'linear-gradient(150deg, #ffffff 55%, var(--primary) 55%)' },
    ];
    for (const p of previews) {
      const wrap = document.createElement('div');
      wrap.className = 'theme-tile' + (st.theme === p.key ? ' active' : '');
      const tile = document.createElement('div');
      tile.className = 'tile';
      tile.style.background = p.bg;
      const name = document.createElement('div');
      name.className = 'tile-name';
      name.textContent = p.name;
      wrap.appendChild(tile);
      wrap.appendChild(name);
      wrap.addEventListener('click', () => {
        window.XVThemes.select(p.key);
        renderThemeTiles();
        renderAccentRow();
      });
      tiles.appendChild(wrap);
    }
  }

  function renderAccentRow() {
    const row = $('accent-row');
    row.innerHTML = '';
    const st = window.XVThemes.getState();
    for (const c of ACCENT_PRESETS) {
      const dot = document.createElement('span');
      dot.className = 'accent-dot' + (st.accent === c ? ' active' : '');
      dot.style.background = c;
      dot.addEventListener('click', () => {
        window.XVThemes.setAccent(c);
        renderAccentRow();
      });
      row.appendChild(dot);
    }
    $('accent-color-input').value = st.accent;
    $('accent-hex-input').value = st.accent;
  }

  function initThemes() {
    renderThemeTiles();
    renderAccentRow();
    $('accent-color-input').addEventListener('input', (e) => window.XVThemes.setAccent(e.target.value));
    $('accent-hex-input').addEventListener('change', (e) => window.XVThemes.setAccent(e.target.value));
  }

  // ---------- 解析接口 / 影视导航 ----------
  function initLists() {
    const parsingInput = $('parsing-list-input');
    const dramaInput = $('drama-list-input');
    parsingInput.value = formatForInput(settings.apiList);
    dramaInput.value = formatForInput(settings.dramaSites);
    updateLineCount(parsingInput, $('parsing-line-count'));
    updateLineCount(dramaInput, $('drama-line-count'));
    parsingInput.addEventListener('input', () => updateLineCount(parsingInput, $('parsing-line-count')));
    dramaInput.addEventListener('input', () => updateLineCount(dramaInput, $('drama-line-count')));

    $('parsing-save').addEventListener('click', async () => {
      const list = parseInput(parsingInput.value);
      if (!list.length) { showToast('至少保留一个接口（名称|接口URL 格式）', 'error'); return; }
      const s2 = await save({ apiList: list });
      window.BrowserX.refreshLists(s2);
      showToast('解析接口已保存', 'success');
    });
    $('parsing-reset').addEventListener('click', async () => {
      const ok = await showConfirm('恢复默认解析接口？自定义接口将被清除。');
      if (!ok) return;
      const s2 = await save({ apiList: defaultApiList() });
      parsingInput.value = formatForInput(s2.apiList);
      updateLineCount(parsingInput, $('parsing-line-count'));
      window.BrowserX.refreshLists(s2);
    });

    $('nav-save').addEventListener('click', async () => {
      const list = parseInput(dramaInput.value);
      if (list.length > 4) { showToast('影视导航最多 4 个站点', 'error'); return; }
      const s2 = await save({ dramaSites: list });
      window.BrowserX.refreshLists(s2);
      showToast('影视导航已保存', 'success');
    });
    $('nav-reset').addEventListener('click', async () => {
      const s2 = await save({ dramaSites: [] });
      dramaInput.value = '';
      updateLineCount(dramaInput, $('drama-line-count'));
      window.BrowserX.refreshLists(s2);
    });
  }

  // 默认接口（与主进程 DEFAULT_SETTINGS.apiList 一致，重置用）
  function defaultApiList() {
    return [
      { value: "https://jx.xmflv.com/?url=", label: "虾米视频解析" },
      { value: "https://jx.77flv.cc/?url=", label: "七七云解析" },
      { value: "https://jx.playerjy.com/?url=", label: "Player-JY" },
      { value: "https://jiexi.789jiexi.icu:4433/?url=", label: "789解析" },
      { value: "https://jx.2s0.cn/player/?url=", label: "极速解析" },
      { value: "https://bd.jx.cn/?url=", label: "冰豆解析" },
      { value: "https://jx.973973.xyz/?url=", label: "973解析" },
      { value: "https://www.ckplayer.vip/jiexi/?url=", label: "CK" },
      { value: "https://jx.nnxv.cn/tv.php?url=", label: "七哥解析" },
      { value: "https://www.yemu.xyz/?url=", label: "夜幕" },
      { value: "https://www.pangujiexi.com/jiexi/?url=", label: "盘古" },
      { value: "https://www.playm3u8.cn/jiexi.php?url=", label: "playm3u8" },
      { value: "https://video.isyour.love/player/getplayer?url=", label: "芒果TV1" },
      { value: "https://im1907.top/?jx=", label: "芒果TV2" },
      { value: "https://jx.hls.one/?url=", label: "HLS解析" },
    ];
  }

  // ---------- 浏览器 / 播放器 ----------
  function initBrowserPlayer() {
    const sleepSel = $('browser-sleep');
    sleepSel.value = String((settings.browser && settings.browser.sleepMinutes) || 0);
    sleepSel.addEventListener('change', async () => {
      await save({ browser: { ...settings.browser, sleepMinutes: Number(sleepSel.value) } });
      showToast('标签休眠已更新', 'success');
    });

    const modeSel = $('player-mode');
    const autoNext = $('player-autonext');
    const remember = $('player-remember');
    modeSel.value = (settings.player && settings.player.mode) || 'overlay';
    autoNext.checked = !!(settings.player && settings.player.autoNext);
    remember.checked = !!(settings.player && settings.player.rememberPos);
    const savePlayer = async () => {
      await save({
        player: {
          ...(settings.player || {}),
          mode: modeSel.value, autoNext: autoNext.checked, rememberPos: remember.checked,
        },
      });
    };
    modeSel.addEventListener('change', savePlayer);
    autoNext.addEventListener('change', savePlayer);
    remember.addEventListener('change', savePlayer);
  }

  // ---------- 更新检查（自动检测 + 渠道固定 GitHub + 网盘手动入口） ----------
  function initUpdate() {
    // Android：显示网盘手动按钮（检测渠道固定 GitHub）
    if (IS_ANDROID) $('netdisk-update-btn').hidden = false;

    const autoSwitch = $('update-auto-check');
    autoSwitch.checked = !!settings.autoCheckUpdate;
    autoSwitch.addEventListener('change', async () => {
      await save({ autoCheckUpdate: autoSwitch.checked });
      showToast(autoSwitch.checked ? '已开启自动检测更新（启动 5 秒后检查）' : '已关闭自动检测更新', 'success');
    });

    $('netdisk-update-btn').addEventListener('click', () => {
      window.voidAPI.openExternalLink(NETDISK_URL);
    });

    const area = $('update-area');
    let downloaded = false;

    window.voidAPI.onUpdateEvent((p) => {
      if (!p) return;
      if (p.type === 'progress') {
        const pct = Math.floor((p.percent || 0) * 100);
        area.innerHTML = `<div style="background:var(--primary);color:var(--on-primary)">下载进度：${pct}%${p.total ? `（${(p.transferred / 1048576).toFixed(1)} / ${(p.total / 1048576).toFixed(1)} MB）` : ''}</div>`;
      } else if (p.type === 'downloaded') {
        downloaded = true;
        area.innerHTML = `<div style="background:rgba(76,175,80,.18);color:#85c43b">更新已下载。点「重启并安装」。</div>`;
        $('update-check-btn').textContent = '重启并安装';
      } else if (p.type === 'result') {
        downloaded = false;
        $('update-check-btn').textContent = '检查更新';
        if (p.hasUpdate) {
          area.innerHTML = `<div style="background:rgba(139,48,214,.16);color:var(--gold-color)">发现新版本 v${p.latest}（当前 v${p.current}）。</div>`;
        } else {
          area.innerHTML = `<div style="background:var(--surface-high);color:var(--on-surface)">已是最新版本 v${p.current}</div>`;
        }
      } else if (p.type === 'error') {
        area.innerHTML = `<div style="background:rgba(255,103,104,.15);color:#ff8f8f">更新失败：${p.message}</div>`;
      }
    });

    $('update-check-btn').addEventListener('click', async () => {
      if (downloaded) {
        window.voidAPI.installUpdate();
        return;
      }
      $('update-check-btn').disabled = true;
      try {
        const r = await window.XVUpdatePrompt.manualCheck();
        // 桌面：有更新且未弹窗（桌面也弹统一 UpdatePrompt），同时保留区域展示
        if (r && r.hasUpdate && !IS_ANDROID) await window.voidAPI.downloadUpdate();
      } catch (e) { /* 错误经 update-event 展示 */ }
      $('update-check-btn').disabled = false;
    });

    // 侧栏「检查更新」按钮（桌面）→ 跳设置页并触发检查
    const sideBtn = $('check-update-button');
    if (sideBtn) {
      sideBtn.addEventListener('click', () => {
        window.XVApp.switchPage('settings');
        setTimeout(() => {
          const card = $('card-update');
          if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          $('update-check-btn').click();
        }, 120);
      });
    }
  }

  // ---------- 开发者模式（置底；开=两步验证，关=直写；★12-07 状态挂当前账号 perms.dev） ----------
  // ---------- 权限节（★12-09：收进权限子页；dev=Root 两步激活、可手动关闭；VIP 申请=邮件+名单匹配） ----------
  function initPerms() {
    const rows = $('perm-rows');
    if (!rows || !window.XVAuth) return;
    const PERM = window.XVAuth.keys;

    function renderPerms() {
      rows.innerHTML = '';
      const a = window.XVAuth.current();
      if (!a) {
        const p = document.createElement('div');
        p.className = 'about-text small';
        p.textContent = '未登录，登录后可查看与激活权限';
        rows.appendChild(p);
        return;
      }
      for (const level of PERM.PERM_ORDER) {
        const info = window.XVAuth.permView(level);
        const row = document.createElement('div');
        row.className = 'perm-row';
        const label = document.createElement('span');
        label.className = 'perm-label';
        label.textContent = PERM.PERM_LABEL[level];
        const status = document.createElement('span');
        status.className = 'perm-status';
        const actions = document.createElement('div');
        actions.className = 'perm-actions';

        if (level === 'dev') {
          status.textContent = info.live ? '已激活（永久，可手动关闭）' : '未激活（Root 两步验证）';
          const btn = document.createElement('button');
          btn.className = 'action-button compact small';
          btn.textContent = info.live ? '关闭' : '激活';
          btn.addEventListener('click', async () => {
            if (info.live) {
              a.perms.dev = false;
              window.XVAuth.persist();
              showToast('已关闭开发者模式', 'success');
            } else {
              const ok = await window.XVDevActivation.openDevActivation();
              if (ok) { a.perms.dev = true; window.XVAuth.persist(); showToast('开发者模式已开启（永久）', 'success'); }
            }
            renderPerms();
            renderUserCard();
          });
          actions.appendChild(btn);
        } else if (level === 'alpha' || level === 'beta') {
          if (info.live) status.textContent = `已激活（剩 ${info.daysLeft} 天）`;
          else if (info.expired) status.textContent = '已到期，请重新激活';
          else status.textContent = '未激活';
          if (!info.live) {
            const input = document.createElement('input');
            input.className = 'field-input auth-perm-input';
            input.placeholder = '当期激活码';
            const btn = document.createElement('button');
            btn.className = 'action-button compact small';
            btn.textContent = info.expired ? '重新激活' : '激活';
            btn.addEventListener('click', async () => {
              const r = await window.XVAuth.activate(level, input.value.trim());
              if (!r.ok) { showToast(r.err, 'error'); return; }
              showToast(`已激活（${PERM.PERM_WINDOW_DAYS} 天有效）`, 'success');
              renderPerms();
              renderUserCard();
            });
            actions.appendChild(input);
            actions.appendChild(btn);
          }
        } else if (level === 'vip') {
          status.textContent = info.live ? '已在 VIP 名单' : '未在当期名单（满群 21 天活跃，每月 10 位轮换）';
          const apply = document.createElement('button');
          apply.className = 'secondary-button small';
          apply.textContent = '申请 VIP';
          apply.addEventListener('click', async () => {
            // ★12-09 二次拍板：发邮件是用户自己的动作，应用内不代做——原先 shell.openExternal('mailto:')
            // 在无默认邮件客户端的机器上会被浏览器接走、误开新标签页。点「申请」只核对线上名单。
            const r = await window.XVAuth.matchVip();
            if (!r.ok) { showToast('名单暂不可用：' + r.reason, 'error'); return; }
            showToast(a.perms.vip ? '已在 VIP 名单，权限已生效' : '未在当期名单，下轮轮换后再申请', a.perms.vip ? 'success' : 'info');
            renderPerms();
            renderUserCard();
          });
          actions.appendChild(apply);
        }
        row.appendChild(label);
        row.appendChild(status);
        row.appendChild(actions);
        rows.appendChild(row);
      }
      if (window.XVAuth.renderBadges) window.XVAuth.renderBadges($('perm-badge-preview'));
      // 入口卡徽章摘要 + 状态（未登录/已登录）
      const cardBadges = $('perms-card-badges');
      const cardStatus = $('perms-card-status');
      if (cardBadges && window.XVAuth.renderBadges) {
        cardBadges.innerHTML = '';
        window.XVAuth.renderBadges(cardBadges);
      }
      if (cardStatus) cardStatus.textContent = a ? '查看与激活权限' : '未登录，登录后可进入';
    }

    renderPerms();
    window.__lgvRenderPerms = renderPerms;
  }

  // ---------- 权限子页导航（★12-09：入口卡→子页，照抄 #user-page 的 hidden 互斥范式） ----------
  function initPermsPage() {
    const entry = $('perms-card');
    if (!entry) return;
    entry.addEventListener('click', () => {
      $('user-page').hidden = true;
      $('settings-main').hidden = true;
      $('perms-page').hidden = false;
      if (window.__lgvRenderPerms) window.__lgvRenderPerms();
    });
    $('perms-page-back').addEventListener('click', () => {
      $('perms-page').hidden = true;
      $('settings-main').hidden = false;
      renderUserCard();
      if (window.__lgvRenderPerms) window.__lgvRenderPerms();
    });
  }

  // ---------- 账号管理子页（★12-09 二次拍板：与用户资料彻底分离） ----------
  // 账号列表：当前登录账号打「当前登录」标记；其余显示 切换 / 删除
  function renderAccountList() {
    const list = $('account-list');
    if (!list || !window.XVAuth) return;
    list.innerHTML = '';
    const all = window.XVAuth.accountList();
    const cur = window.XVAuth.current();
    if (!all.length) {
      const p = document.createElement('p');
      p.className = 'about-text small';
      p.textContent = '尚无账号，先创建新账号。';
      list.appendChild(p);
    }
    for (const acc of all) {
      const isCurrent = !!(cur && cur.account === acc.account);
      const row = document.createElement('div');
      row.className = 'account-row' + (isCurrent ? ' current' : '');
      const main = document.createElement('span');
      main.className = 'account-main';
      const name = document.createElement('span');
      name.className = 'account-username';
      name.textContent = acc.username || acc.account;
      const sub = document.createElement('span');
      sub.className = 'account-sub';
      sub.textContent = acc.account + (isCurrent ? '　● 当前登录' : '　未登录');
      main.appendChild(name);
      main.appendChild(sub);
      const actions = document.createElement('div');
      actions.className = 'account-actions';
      if (isCurrent) {
        const out = document.createElement('button');
        out.className = 'secondary-button small';
        out.textContent = '退出登录';
        out.addEventListener('click', () => {
          window.XVAuth.logout();
          renderUserCard();
          renderAccountList();
          if (window.__lgvRenderPerms) window.__lgvRenderPerms();
          showToast('已退出登录', 'success');
          setTimeout(() => window.XVAuth.startLogin(), 600);
        });
        actions.appendChild(out);
      } else {
        const sw = document.createElement('button');
        sw.className = 'secondary-button small';
        sw.textContent = '切换';
        sw.addEventListener('click', () => openAccountConfirm(acc.account, 'switch'));
        actions.appendChild(sw);
        const del = document.createElement('button');
        del.className = 'danger-button small';
        del.textContent = '删除';
        del.addEventListener('click', () => openAccountConfirm(acc.account, 'delete'));
        actions.appendChild(del);
      }
      row.appendChild(main);
      row.appendChild(actions);
      list.appendChild(row);
    }
    const cardStatus = $('accounts-card-status');
    if (cardStatus) cardStatus.textContent = all.length + ' 个账号' + (cur ? ' · 当前 ' + cur.account : ' · 未登录');
  }

  // 账号操作确认弹窗（切换=验密码；删除=账号+密码双字段核对）
  let acfState = null;
  function openAccountConfirm(account, mode) {
    const isDelete = mode === 'delete';
    acfState = { account, mode };
    $('account-confirm-title').textContent = isDelete ? '删除账号' : '切换账号';
    $('account-confirm-desc').textContent = isDelete
      ? '删除「' + account + '」后不可恢复。请输入该账号的账号与密码核对。'
      : '切换到「' + account + '」。请输入该账号的密码。';
    $('acf-account').value = account;
    $('acf-account').disabled = !isDelete;
    $('acf-password').value = '';
    $('acf-confirm').textContent = isDelete ? '确认删除' : '确认切换';
    $('acf-error').hidden = true;
    $('account-confirm-modal').style.display = 'flex';
    setTimeout(() => $('acf-password').focus(), 60);
  }
  function closeAccountConfirm() {
    $('account-confirm-modal').style.display = 'none';
    acfState = null;
  }

  function initAccountsPage() {
    const entry = $('accounts-card');
    if (!entry || !window.XVAuth) return;
    entry.addEventListener('click', () => {
      $('user-page').hidden = true;
      $('perms-page').hidden = true;
      $('settings-main').hidden = true;
      $('accounts-page').hidden = false;
      renderAccountList();
      if (window.__lgvFillSecModify) window.__lgvFillSecModify();
    });
    $('accounts-page-back').addEventListener('click', () => {
      $('accounts-page').hidden = true;
      $('settings-main').hidden = false;
      if (window.__lgvRenderPerms) window.__lgvRenderPerms();
    });
    // 新建账号 inline 表单（v1.2.1：密保问题必设，用于账号找回）
    const form = $('newacc-form');
    $('account-add-btn').addEventListener('click', () => {
      form.hidden = !form.hidden;
      if (!form.hidden) {
        $('na-username').value = '';
        $('na-account').value = '';
        $('na-password').value = '';
        $('na-sec-question').value = '';
        $('na-sec-answer').value = '';
        $('na-error').hidden = true;
      }
    });
    $('na-cancel').addEventListener('click', () => { form.hidden = true; });
    $('na-save').addEventListener('click', () => {
      const naErr = (msg) => { $('na-error').textContent = msg; $('na-error').hidden = false; };
      const q = $('na-sec-question').value;
      const answer = $('na-sec-answer').value;
      if (!String(q).trim()) { naErr('请输入密保问题'); return; }
      if (!answer) { naErr('请输入密保答案'); return; }
      const r = window.XVAuth.createAccount({
        username: $('na-username').value,
        account: $('na-account').value.trim().toLowerCase(),
        password: $('na-password').value,
      });
      if (!r.ok) { naErr(r.err); return; }
      window.XVAuth.setSecurityQuestion(q, answer);
      form.hidden = true;
      fillUserForm();
      renderUserCard();
      renderAccountList();
      if (window.__lgvRenderPerms) window.__lgvRenderPerms();
      showToast('已创建并登入 ' + r.account.account, 'success');
    });

    // 修改密保问题（§1.5/§8.8：当前登录账号，问题与答案一并更新）
    const fillSecModify = () => {
      const cur = window.XVAuth.current();
      $('sec-mod-question').value = cur && cur.secQuestion ? cur.secQuestion : '';
      $('sec-mod-answer').value = '';
      $('sec-mod-error').hidden = true;
    };
    window.__lgvFillSecModify = fillSecModify;
    $('sec-mod-save').addEventListener('click', () => {
      const r = window.XVAuth.setSecurityQuestion($('sec-mod-question').value, $('sec-mod-answer').value);
      if (!r.ok) {
        $('sec-mod-error').textContent = r.err;
        $('sec-mod-error').hidden = false;
        return;
      }
      $('sec-mod-error').hidden = true;
      $('sec-mod-answer').value = '';
      showToast('密保问题已更新', 'success');
    });

    // 账号找回（§1.5/§8.8：经密保重置密码；输入账号后展示该账号的密保问题）
    const showRecQuestion = () => {
      const name = $('rec-account').value.trim().toLowerCase();
      const q = $('rec-question');
      if (!name) { q.hidden = true; return; }
      const a = window.XVAuth.accountList().find((x) => x.account === name);
      if (!a) { q.textContent = '账号不存在'; q.hidden = false; return; }
      if (!a.secHash) { q.textContent = '该账号未设置密保问题'; q.hidden = false; return; }
      q.textContent = '密保问题：' + a.secQuestion;
      q.hidden = false;
    };
    $('rec-account').addEventListener('input', showRecQuestion);
    $('rec-submit').addEventListener('click', () => {
      const r = window.XVAuth.resetPasswordViaSecurity(
        $('rec-account').value, $('rec-answer').value, $('rec-new').value);
      if (!r.ok) {
        $('rec-error').textContent = r.err;
        $('rec-error').hidden = false;
        return;
      }
      $('rec-error').hidden = true;
      $('rec-answer').value = '';
      $('rec-new').value = '';
      showToast('密码已重置', 'success');
    });
    // 确认弹窗
    $('acf-cancel').addEventListener('click', closeAccountConfirm);
    $('account-confirm-modal').addEventListener('click', (e) => {
      if (e.target === $('account-confirm-modal')) closeAccountConfirm();
    });
    const doConfirm = () => {
      const s = acfState;
      if (!s) return;
      const acc = $('acf-account').value.trim();
      const pwd = $('acf-password').value;
      if (s.mode === 'delete') {
        const r = window.XVAuth.removeAccount(acc, pwd);
        if (!r.ok) { $('acf-error').textContent = r.err; $('acf-error').hidden = false; return; }
        closeAccountConfirm();
        renderUserCard();
        renderAccountList();
        if (window.__lgvRenderPerms) window.__lgvRenderPerms();
        showToast('已删除账号 ' + acc, 'success');
        if (r.loggedOut) setTimeout(() => window.XVAuth.startLogin(), 600);
        return;
      }
      const r = window.XVAuth.switchAccount(acc, pwd);
      if (!r.ok) { $('acf-error').textContent = r.err; $('acf-error').hidden = false; return; }
      closeAccountConfirm();
      fillUserForm();
      renderUserCard();
      renderAccountList();
      if (window.__lgvRenderPerms) window.__lgvRenderPerms();
      showToast('已切换到 ' + acc, 'success');
    };
    $('acf-confirm').addEventListener('click', doConfirm);
    $('acf-password').addEventListener('keydown', (e) => { if (e.key === 'Enter') doConfirm(); });
  }

  // ---------- 对外 ----------
  window.XVSettings = {
    getSettings: () => settings,
    applySettings: (s) => { settings = s; window.XVThemes.hydrate(s); },
    // 账号登入/切换后刷新用户卡与权限节（auth.js 调用）
    refreshUser() {
      renderUserCard();
      if (!$('user-page').hidden) fillUserForm();
      const ap = $('accounts-page');
      if (ap && !ap.hidden) {
        renderAccountList();
        if (window.__lgvFillSecModify) window.__lgvFillSecModify();
      }
      if (window.__lgvRenderPerms) window.__lgvRenderPerms();
    },
    async init() {
      settings = await window.voidAPI.getSettings();
      window.XVThemes.hydrate(settings);
      await initAbout();
      initUserCard();
      renderUserCard();
      initThemes();
      initLists();
      initBrowserPlayer();
      initUpdate();
      initPermsPage();
      initPerms();
      initAccountsPage();
      // ★12-07 账号系统：迁移旧数据 + 渠道判定 + 首启引导/登录/冷启自动登入
      if (window.XVAuth) {
        await window.XVAuth.init(settings);
        settings = await window.voidAPI.getSettings(); // 迁移后同步
        await window.XVAuth.boot();
        renderUserCard();
        if (window.__lgvRenderPerms) window.__lgvRenderPerms();
      }
    },
    refresh: (s) => { settings = s; },
  };
  function applySettings(s) { window.XVSettings.applySettings(s); }
})()
