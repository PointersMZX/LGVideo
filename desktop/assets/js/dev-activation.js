// dev-activation.js — 开发者模式（Root 权限）两步激活
// 第 1 步：输入数据文件 passwords.mcx 里的 Root 当期密码（服务端可轮换，非写死）。
// 第 2 步：随机填空「X 代表哪一位？请输入完整姓名」（9 题池，故意不做选择题避免送答案）。
// 必须答对第 1 步才能看到第 2 步。验证通过 resolve(true)；dev 权限一次永久、可由开发者手动关闭。
;(function initDevActivation() {

  // 九个成员（第 2 步随机题池；「邓」在「甘」后，全名 邓雨嘉）
  const DEV_ROLES = [
    { char: '罗', label: '罗以澄' },
    { char: '曹', label: '曹芷荧' },
    { char: '甘', label: '甘晞彤' },
    { char: '邓', label: '邓雨嘉' },
    { char: '李', label: '李文馨' },
    { char: '王', label: '王雨欣' },
    { char: '胡', label: '胡清瑶' },
    { char: '周', label: '周紫蕊' },
    { char: '戴', label: '戴千珺' },
  ];

  const $ = (id) => document.getElementById(id);
  let active = null; // { resolve, step, expectedLabel, devPwd, passwordOk }

  // 预取 Root 当期密码（离线走 remoteCache；拿不到则第 1 步无法通过）
  async function fetchDevPwd() {
    try {
      const r = await window.XVAuth.fetchRemote();
      const p = r && r.key ? window.LGVMCX.parseKeyMuxed(r.key) : null;
      return p ? p.root : null;
    } catch (e) { return null; }
  }

  // 对外：返回 Promise<true|false>（与旧契约一致）
  async function openDevActivation() {
    const devPwd = await fetchDevPwd();
    active = { resolve: null, step: 1, expectedLabel: '', devPwd, passwordOk: false };
    $('dev-step-input').value = '';
    $('dev-step-error').hidden = true;
    $('dev-step-input').placeholder = '输入 Root 当期激活密码';
    $('dev-steps').textContent = '第 1 / 2 步';
    $('dev-step-tip').textContent = devPwd == null ? '无法获取激活密码（离线且无本地缓存）' : '请输入 Root 当期激活密码。';
    $('dev-activation-modal').style.display = 'flex';
    setTimeout(() => $('dev-step-input').focus(), 60);
    return new Promise((resolve) => { active.resolve = resolve; });
  }

  function close(result) {
    $('dev-activation-modal').style.display = 'none';
    const r = active;
    active = null;
    if (r && r.resolve) r.resolve(!!result);
  }

  function setError(msg) {
    const el = $('dev-step-error');
    if (msg) { el.textContent = msg; el.hidden = false; } else { el.hidden = true; }
  }

  function goNext() {
    if (!active) return;
    const value = $('dev-step-input').value.trim();
    if (active.step === 1) {
      if (active.devPwd == null) { setError('无法获取激活密码（离线且无本地缓存），请联网后重试'); return; }
      if (value !== active.devPwd) { setError('激活密码不正确'); return; }
      active.passwordOk = true;
      // 进入第 2 步：重新随机抽题（9 题池）
      const r = DEV_ROLES[Math.floor(Math.random() * DEV_ROLES.length)];
      active.expectedLabel = r.label;
      active.step = 2;
      $('dev-steps').textContent = '第 2 / 2 步';
      $('dev-step-tip').textContent = `「${r.char}」代表哪一位？请输入完整姓名。`;
      $('dev-step-input').value = '';
      $('dev-step-input').placeholder = '输入完整姓名';
      setError('');
      setTimeout(() => $('dev-step-input').focus(), 60);
      return;
    }
    // 第 2 步：第 1 题已对 + 姓名正确才通过
    if (!active.passwordOk || value !== active.expectedLabel) {
      setError('答案不正确');
      return;
    }
    close(true);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const input = $('dev-step-input');
    $('dev-step-next').addEventListener('click', goNext);
    $('dev-step-cancel').addEventListener('click', () => close(false));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') goNext();
    });
    // 非强制弹窗：点遮罩取消（未激活）
    $('dev-activation-modal').addEventListener('click', (e) => {
      if (e.target === $('dev-activation-modal')) close(false);
    });
  });

  window.XVDevActivation = { openDevActivation };
})();
