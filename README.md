<div align="center">

<img src="icon/app-256.png" width="120" alt="甘露影视" />

# 甘露影视 · LG Video

**影视源解析浏览 + 本地影视库 + 精雕播放 —— Windows / Android / Linux / macOS / 鸿蒙 多端免费的影视应用**

内置多标签浏览器，影视源站点与解析选项一站直达；本地视频文件扫描成列表、点开即播；自建影视库，网络链接与本地文件都能按剧集收藏；
进度记忆、倍速、A-B 循环、上下集自动续播；浅色/深色双主题 + 自定义强调色，全界面液态玻璃质感。

</div>

---

> 本仓库为甘露影视的**统一仓库**：`desktop/` 为 Windows 桌面端，`android/` 为 Android 端，最终发布产物统一放在根目录 `release/`（安装目录 / 便携 7z / APK / 签名密钥都在这里）。

## 功能一览

- **解析&浏览器** —— 内置多标签浏览器，顶行解析选项 + 第三方导航站点（默认空白，可自行添加），影视源站点一站直达
- **本地视频** —— 扫描本地视频文件成列表，点开即播
- **我的影视** —— 自建影视库：创建条目、管理剧集，网络链接与本地文件都能收
- **精雕播放器** —— 进度记忆与自动续播、倍速、A-B 循环、上一/下一集、全屏与全套快捷键；页面叠层与独立窗口两种形态
- **主题外观** —— 浅色/深色双主题 + 用户自定义强调色，全界面零染色液态玻璃质感
- **更新** —— GitHub 官方渠道，应用内检查并安装；Win7 兼容版自动匹配对应资源
- **账号与权限** —— 本地多账号、密保问题找回、字母头像；开发者 / Alpha / VIP / Beta 四级权限与组合徽章
- **托盘** —— 关窗缩进托盘防误关，托盘菜单直接跳页

左侧导航切换页面，Ctrl+1~4 快捷键直达。

## 目录结构

```
LGVideo/
├── desktop/            Windows / Linux / macOS 桌面端（静态前端 + 桌面壳）
├── android/            Android 端（Capacitor 壳 + 原生多标签浏览器）
├── harmony/            鸿蒙端（ArkWeb 壳：手机 / 平板 + 鸿蒙 PC）
├── scripts/            各端构建脚本（Windows / Android / Linux / 鸿蒙）
├── .github/            macOS 产物 CI
├── icon/               应用图标资源
└── release/vX.X.X/     最终发布产物（安装目录 / 便携 7z / APK / 安装包 / 鸿蒙 HAP；keystore 在 release/keystore）
```

## 下载与安装

**官网直装（推荐）**：[lgvideo.pointers-box.cc.cd](https://lgvideo.pointers-box.cc.cd) 下载页，提供安装版、便携版与 Android APK。

也可在 [GitHub 仓库 Releases 页面](https://github.com/PointersMZX/LGVideo/releases) 下载（`vX.X.X` 为版本号）：

| 版本 | 文件 | 系统要求 |
| --- | --- | --- |
| 常规版 | `LGVideo_vX.X.X_x64`（安装目录）/ `LGVideo_vX.X.X_x64_Portable.7z`（便携版） | Win10 / Win11（64 位） |
| Win7 兼容版 | `LGVideo_vX.X.X_win7`（安装目录）/ `LGVideo_vX.X.X_win7_Portable.7z`（便携版） | Win7（64 位） |
| Android 版 | `LGVideo_vX.X.X_universal.apk`（通用）/ `_arm64-v8a` / `_armeabi-v7a` / `_x86` / `_x86_64`（按 ABI） | Android 手机 / 平板 |
| Linux 版 | `LGVideo_vX.X.X_linux-x64.tar.xz` | Linux x64（解压后运行 `lgvideo`） |
| macOS 版 | `LGVideo_vX.X.X_x64.dmg` / `LGVideo_vX.X.X_arm64.dmg` | macOS（Intel / Apple 芯片） |
| 鸿蒙版 | `LGVideo_vX.X.X_harmony-phone.hap` / `LGVideo_vX.X.X_harmony-pc.hap` | HarmonyOS 5.0 及以上（需开发者签名后侧载） |

- 便携版（7z）：解压即用，无需安装。
- macOS 版未做公证签名，首次打开若提示「已损坏」，在「系统设置 → 隐私与安全性」选择仍要打开，或执行 `xattr -dr com.apple.quarantine /Applications/LGVideo.app`。
- 设置、影视库与播放进度自动保存在安装目录旁的 userData 文件夹，搬家时连同该文件夹一起移动即可带走全部数据。

## 应用内更新

设置 → **更新检查** 检查最新版本（GitHub 渠道），Win7 兼容版会自动下载对应资源。

## 交流

- 官网：https://lgvideo.pointers-box.cc.cd
- GitHub：https://github.com/PointersMZX/LGVideo

发现问题或有建议，欢迎开 [Issue](https://github.com/PointersMZX/LGVideo/issues)。

## 版权

Copyright © 2026 LGVideo All Rights Reserved
