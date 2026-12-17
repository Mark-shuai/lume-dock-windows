<div align="center">

# Lume Dock

**冷静、克制、极速的 Windows 10 / 11 桌面程序坞与启动台**

**~4.3 MiB 安装包 · ~2.8 MiB 便携版 · Rust + Tauri v2 · 0 PowerShell · 原生 Win32 / DWM**

[简体中文](./README.md) · [English](./README.en.md) · [下载正式版 (Releases)](https://github.com/Mark-shuai/lume-dock-windows/releases/latest)

![Windows 10 / 11 x64](https://img.shields.io/badge/Windows%2010%20%2F%2011-x64-0A84FF?style=flat-square&logo=windows11)
![Rust + Tauri v2](https://img.shields.io/badge/Rust%20%2B-Tauri%20v2-F97316?style=flat-square&logo=tauri)
![Installer 4.3 MiB](https://img.shields.io/badge/NSIS%20%E5%AE%89%E8%A3%85%E5%8C%85-~4.3%20MiB-30D158?style=flat-square)
![Portable 2.8 MiB](https://img.shields.io/badge/%E4%BE%BF%E6%90%BA%E7%89%88-~2.8%20MiB-30D158?style=flat-square)
![Zero PowerShell](https://img.shields.io/badge/PowerShell%20%E5%AD%90%E8%BF%9B%E7%A8%8B-0-6366F1?style=flat-square)
![License MIT](https://img.shields.io/badge/License-MIT-94A3B8?style=flat-square)

</div>

<p align="center">
  <img src="./docs/macos-dock-preview.png" alt="Lume Dock 磨砂程序坞预览" width="88%" />
</p>

---

## 为什么选择 Lume Dock（`v0.14.0` Rust + Tauri v2 正式架构）

旧版 Electron 主线（`v0.13.0`）虽功能完整，但安装包超过 **110 MiB** 且需依赖多个 PowerShell 辅助脚本。
在 `v0.14.0` 正式架构中，我们将底层全面重写为 **纯 Rust + 原生 Win32 / COM / DWM / WinRT / WinHTTP + Tauri v2（复用系统内置 WebView2）**，并通过三轮 Windows 11 实机验收，在体积缩小 **96%+** 的同时补齐了旗舰级原生桌面体验：

| 对比维度 | 旧版 Electron (`v0.13.0`) | **Rust + Tauri v2 (`v0.14.0` 正式版)** |
| :--- | :--- | :--- |
| **NSIS 安装包体积** | `110.42 MiB` | **`4.21 MiB`**（缩小 **96.2%**） |
| **免安装便携版体积** | `156.57 MiB` | **`2.68 MiB`**（缩小 **98.3%**） |
| **PowerShell 辅助进程** | 7 个 `.ps1` 脚本 | **`0` 个**（100% 原生 Win32 / COM / WinRT） |
| **透明留白区点击穿透** | 否 | **像素级精准穿透**（留白不挡点击、放大/拖拽不丢焦） |
| **前窗避让与状态响应** | 750ms–3000ms 定时轮询 | **`SetWinEventHook` 事件驱动（`<80ms` 瞬时响应）** |
| **悬停窗口预览** | 文字标题列表 | **按需 `PrintWindow` 实景缩略图卡片 + 一键切窗/关闭** |
| **Windows 任务栏联动** | 手动切换 | **自动隐藏系统任务栏 + 关闭/退出无损恢复** |
| **设置窗口系统材质** | 半透明深灰 | **Win11 原生云母（Mica）/ 亚克力（Acrylic）+ 圆角** |
| **旧版配置迁移** | 手动导出/导入 JSON | **纯 Rust LevelDB + Snappy 自动检测并一键无损迁移** |
| **语言支持** | 简体中文 | **简体中文 / English / 跟随系统** |

---

## 核心特性

### 1. 原生 Win32 顺滑交互与多任务管理
- **透明留白区精准点击穿透**：动态上报真实可见玻璃胶囊包围盒，上方放大预留区与窄 Dock 两侧点击直达背后窗口；鼠标滑入胶囊瞬间捕获并在放大方向扩展防抖缓冲带，外部拖拽文件全程无阻。
- **`SetWinEventHook` 事件驱动智能避让（Dodge Window）**：空桌面常驻、仅在普通或最大化窗口遮挡可视化玻璃底座时瞬时躲避，贴边以 `SW_SHOWNOACTIVATE` 无抢焦唤出；全屏游戏/视频自动隐藏。
- **悬停窗口实景缩略图 + 动态运行区**：点击已运行应用直接聚焦/最小化/轮换多窗口（`Shift` 或中键新建）；悬停按需调用 Win32 `PrintWindow` 展示实景画面缩略图；右侧动态列出未固定但正在运行的窗口，支持右键一键固定。
- **原生任务栏自动隐藏联动**：通过 `SHAppBarMessage` 联动隐藏 Windows 任务栏，接管前持久化原始状态，关闭开关或退出 Lume Dock（含异常退出恢复）自动还原用户原设置。
- **高刷与非整数 HiDPI 适配**：基于 `MONITORINFOEXW.rcWork` 物理坐标直接对齐 `125%` / `142.5%` / `150%` 等非整数缩放与多屏负坐标；支持底部横排、左侧/右侧竖排停靠，以及主屏 / 指定屏 / 跟随鼠标所在屏幕自动切换。

### 2. 高效应用组织与启动台
- **Dock 虚拟应用分组（App Groups）**：支持把同类应用收进一个 **2×2 微缩图标方格**，继承组内运行指示点；支持右键「移入分组」、拖文件进分组、浮层内一键启动/移出/重命名/解散。
- **多场景模式（Dock Profiles）**：最多 6 套独立固定方案（办公 / 开发 / 游戏 / 日常），设置页一键切换，右键 Dock「设置」图标也可快速切换。
- **文件夹堆叠预览（Folder Stacks）**：点击固定在 Dock 上的文件夹弹出近期内容浮层，支持 **网格 / 列表** 视图切换、真实 Windows 图标异步渲染、最近修改/名称排序与子目录钻取。
- **智能启动台（默认 `Ctrl + Alt + Space`）**：读取开始菜单、已注册应用与 UWP（`AppsFolder`），内置**中文全拼/首字母搜索**、英文驼峰缩写搜索（如 `vsc`、`wt`）、常用频次加权、无 `eval` 安全算式计算器（回车复制结果）、Windows 系统快捷指令与网址直达。

### 3. 外观自定义、旧版迁移与安全克制
- **Win11 原生材质与细粒度玻璃调节**：独立悬浮设置窗口支持原生 **Mica / Acrylic** 与深浅色自动同步；4 套一键外观预设 + 圆角/透明度/模糊/高光/阴影/强调色/图标尺寸（40–72px）/放大倍率（1.20×–2.00×）实时预览。
- **零依赖旧版 Electron 一键迁移**：内置纯 Rust Snappy 解压器与 Chromium LevelDB 解析器，只读检测旧版 `%APPDATA%\Lume Dock` 数据并一键同步固定应用、外观、自定义图标及 `Shortcuts\` 收纳副本（不删除旧版原件）。
- **动态回收站 & 媒体控制**：通过 `SHQueryRecycleBinW` 动态展示空/满回收站图标与项数，拖入安全删除（拦截盘符与系统关键目录），右键二次确认清空；可选 Windows 实时播放媒体（SMTC）与系统信息栏（时间/电池/网络/蓝牙/显示/音频）。
- **严格隐私与卸载零残留**：启用严格本地 CSP、100% 离线本地存储（仅用户手动点「检查更新」时经 WinHTTP 查询 GitHub Releases）；NSIS 卸载钩子自动清理开机自启与桌面右键收纳注册表项。

<p align="center">
  <img src="./docs/floating-settings-dock.png" alt="独立浮动设置与实时预览" width="46%" />
  &nbsp;&nbsp;
  <img src="./docs/launcher-preview.png" alt="全部应用启动台预览" width="46%" />
</p>

---

## 下载与安装（Windows 10 / 11 x64）

前往 [GitHub Releases](https://github.com/Mark-shuai/lume-dock-windows/releases/latest) 下载最新 **`v0.22.0`** 正式版：

- **推荐安装版**：`Lume-Dock-Tauri-Setup-0.22.0-x64.exe`（`~4.5 MiB`，含开始菜单快捷方式、WebView2 自动引导、应用内一键静默更新重启与卸载零残留钩子）
- **免安装便携版**：`Lume-Dock-Tauri-Portable-0.22.0-x64.zip`（`~3.0 MiB`，解压运行 `Lume Dock.exe`，同样支持应用内一键原地更新）
- **校验文件**：每次 Release 均附带 `SHA256SUMS.txt`，可在 PowerShell 中用 `Get-FileHash <文件> -Algorithm SHA256` 核对。

### Windows 10 适配说明

- **支持版本**：**Windows 10 1809 及以上 x64**（如常见的 20H2 / 21H2 / 22H2）与 **Windows 11 x64**，底层 Win32 / COM / WinRT / WinHTTP 接口均兼容。
- **安装包建议**：Win10 精简版或旧系统可能未预装 WebView2，**建议优先下载安装版（`Setup.exe`）**（内置引导器会自动补装 WebView2）；便携版需系统已安装 Microsoft Edge 或 WebView2 Runtime。
- **与 Win11 的唯一视觉差异**：设置窗口的原生 **Mica / Acrylic** 材质与系统圆角属于 Win11 专属 DWM 能力，在 Win10 下会自动安全降级为深色/浅色纯色背景，程序坞本体的毛玻璃 / 液态玻璃、自动隐藏、智能避让、窗口缩略图预览、未读红点、任务栏联动等核心功能均一致可用。
- **实机验证说明**：目前主线已完成多轮 Windows 11 实机验收，Windows 10 若遇到任何细节兼容问题欢迎在 Issues 反馈。

> **关于 Windows SmartScreen 提示**：由于开源个人项目尚未购买商业代码签名证书，首次运行 `.exe` 时 Windows 可能提示「已保护你的电脑」，核对 SHA-256 一致后点击 **「更多信息 → 仍要运行」** 即可。

---

## 从源码构建与测试

### 1. 构建 Rust + Tauri v2 精简版（推荐）

需要 Rust stable 工具链（含 `x86_64-pc-windows-msvc`）与 Node.js 22+（仅用于调用 `@tauri-apps/cli`）：

```powershell
# 运行 Rust 单元测试（48 项，跨平台可跑）
cd src-tauri
cargo test --lib

# 在 Windows x64 上构建精简 NSIS 安装包
cd ..
npx --yes @tauri-apps/cli@2 build --bundles nsis
```

### 2. 运行前端与 Electron 防回归测试套件

```powershell
npm ci
npm test                 # 163 项 Node 单元测试
npm run test:windows     # 智能避让、切窗、动态运行区、场景模式、虚拟分组
npm run test:stacks      # 文件夹堆叠排序、钻取与网格/列表切换
npm run test:context-menu
npm run test:settings
npm run test:launcher
npm run test:drop
```

---

## 项目目录概览

```text
├── src-tauri/                     # Rust + Tauri v2 原生后端（~4MB 精简架构）
│   ├── tauri.conf.json            # 透明主窗、严格 CSP、NSIS 配置与钩子
│   ├── nsis/hooks.nsh             # 卸载自动清理开机启动与桌面右键注册表
│   └── src/
│       ├── lib.rs                 # Tauri 命令桥接、双窗管理、托盘菜单与退出恢复
│       ├── state.rs               # 布局/DPI 计算、点击穿透、自动隐藏与全屏状态机
│       ├── win_events.rs          # Win32 SetWinEventHook 事件驱动引擎（零 DLL 注入）
│       ├── win_monitor.rs         # 光标穿透调度、多屏跟随、智能避让与 SMTC 轮询
│       ├── win_windows.rs         # 顶层窗口枚举、切窗控制与 PrintWindow 实景缩略图
│       ├── win_taskbar.rs         # SHAppBarMessage 系统任务栏自动隐藏联动与恢复
│       ├── win_tray_proxy.rs      # 零注入 UI Automation 第三方系统托盘图标聚合代理（含高清图标匹配）
│       ├── win_desktop.rs         # 原生 COM 主音量、DDC/CI 硬件亮度、定时关机、防息屏、取色、日夜深浅色同步与壁纸取色
│       ├── win_files.rs           # 按需本机高频目录快速文件瞬搜（零常驻索引服务）
│       ├── win_migration.rs       # 零依赖 Snappy + LevelDB 旧版 Electron 配置迁移
│       ├── win_backdrop.rs        # Win11 DWM Mica / Acrylic 原生材质与圆角
│       ├── win_power.rs           # WTS 锁屏与 WM_POWERBROADCAST 休眠监听
│       ├── win_apps.rs            # Start Menu / 注册表 / AppsFolder 应用目录扫描
│       ├── win_icons.rs           # IShellItemImageFactory 透明通道原生图标提取
│       ├── win_shell.rs           # ShellExecute、SHQueryRecycleBinW、WinHTTP 更新
│       ├── folder_stack.rs        # 文件夹堆叠枚举与噪点过滤
│       └── context_menu.rs        # 原生 Win32 右键菜单（窗口列表/分组/场景）
├── renderer/                      # 零框架原生 HTML/CSS/JS 前端（双端共用）
│   ├── boot-view.js               # 首帧视图标记（兼容严格 CSP）
│   ├── i18n.js                    # 轻量中英双语（zh-CN / en-US / 跟随系统）
│   ├── tauri-bridge.js            # Tauri v2 window.dockAPI 薄适配层
│   ├── app.js / launcher.js       # 程序坞主逻辑、分组/堆叠/场景/设置与启动台
│   ├── dock-motion.js             # 悬停放大与邻近让位物理动效
│   └── assets/macos/              # 原创 MIT 矢量渲染图标资产（含空/满回收站）
├── main.js / preload.js           # 旧版 Electron 稳定主线入口与 IPC 回归基准
└── tests/                         # Node 单测与 Electron GUI 自动化测试套件
```

---

<details>
<summary><strong>查看历史版本演进（v0.12.1 – v0.22.0）</strong></summary>

- **`v0.22.0`（控制中心完全体 & U 盘安全弹出 & 窗口瞬切版）**：继续坚持零 DLL 注入、免管理员权限、0 PowerShell 与体积克制，一次性落地 3 大旗舰能力升级：① **控制中心完全体**：在原外接屏 DDC/CI 亮度基础上新增纯 Rust COM WMI 笔记本内置屏亮度（`WmiMonitorBrightnessMethods`），实现**台式外接屏 + 笔记本自带屏全覆盖**；并接入微软官方 COM `IAudioSessionManager2` **单应用独立音量混音器**，在控制中心内直接为浏览器、游戏、音乐等正在发声的应用单独拉条或静音；② **网页快捷固定 + 可移动 U 盘动态挂载与安全弹出**：设置页新增「+ 网页快捷」弹窗（含常用站点快捷填入、纯域名自动补全 `https://`、按需 WinHTTP 提取网站 Favicon 并离线优雅回退彩色矢量站点徽标）；插上 U 盘 / 移动硬盘时 Dock 右侧自动亮起对应盘符图标，左键打开、右键通过原生 PnP 设备树 `CM_Request_Device_EjectW`（兜底卷锁卸出 IOCTL）一键安全弹出；③ **启动台运行中窗口瞬切 + 自定义文本片段（Snippets）**：启动台输入 `w` / `w 关键词` 或直接搜窗口标题即可秒切外部窗口至前台；设置页可维护常用短语/邮箱/地址片段（`缩写=标题=正文`），启动台输入 `s` 或缩写回车直接复制到剪贴板。
- **`v0.21.0`（合一控制中心 & 离线万能换算版）**：继续坚持零 DLL 注入、免管理员权限与零体积膨胀，落地 3 项高频效率升级：① **macOS 风格合一「控制中心」玻璃轻浮层**：在原音量滑块基础上整合原生 Win32 `Win32_Devices_Display` DDC/CI 硬件显示器亮度滑块（自动检测支持、防抖调光，不支持时优雅隐藏）、4 宫格快捷控制砖（防息屏 / 日夜深浅色 / Wi-Fi / 蓝牙）以及系统定时关机（15 / 30 / 60 / 120 分钟与一键取消）；② **启动台 0KB 离线万能换算与定时命令**：新增长度/重量/温度/存储单位中英文互转（如 `100cm to inch`、`37c to f`、`256gb mb`、`5kg 斤`）、程序员进制互转（`0xff`、`0b101010`、`255 to hex`）、带色块实时预览的颜色互转（`#0A84FF` ↔ `rgb` ↔ `hsl`）、Unix 时间戳互转（`ts`/`now`/10或13位时间戳）以及定时关机命令（`关机 30`/`取消关机`）；③ **一键还原全部默认图标**：设置页新增「还原默认图标」按钮（带二次确认），与图标包批量导入形成完整闭环。
- **`v0.20.0`（本机文件瞬搜 & 渐变底座桌搭版）**：① **纯 Rust 按需本机文件瞬搜（`win_files.rs`）**：启动台输入 `f 关键词` 或直接搜即可极速查找桌面/文档/下载/图片/视频等高频目录文件（回车直开、辅助操作定位目录），无后台常驻索引服务；② **启动台常用网址与命令收藏夹**：输入 `bm` / `收藏` 秒查常用网址、文件夹与系统命令，支持设置页维护与一键导入导出；③ **6 种 0KB 底座渐变纹理槽 + 自定义双色渐变 + 10 套桌搭预设**：零图片体积膨胀，支持极光/落日/深海/森林/樱雾/液态玻璃等 10 套一键桌搭方案。
- **`v0.19.0`（防闪桌面自愈 & 专注生产力套件版）**：① **防闪桌面 / `Win+D` 置顶保活与锁屏唤醒自愈**：后台低耗守卫消除切桌面、锁屏解锁后 Dock 闪现消失或失位；② **2–4 窗并排平铺与专注最小化其他**：窗口悬停预览卡新增一键平铺全部窗口与专注单窗按钮；③ **线程安全咖啡因防息屏 + 屏幕像素取色器 + 番茄专注钟/离线随手便签双合一轻浮层**：纯 Win32 `SetThreadExecutionState` / `GetDC`+`GetPixel` 实现，退出程序 100% 释放防息屏状态。
- **`v0.18.0`（桌面窗口整理 & 深度自定义版）**：① 悬停窗口预览卡新增卡左半屏/右半屏/居中/置顶 4 项原生分屏控制；② 新增 7 套系统快捷指令图标、图标包批量导入、统一图标外框、0KB Web Audio 微音效；③ 新增纯内存安全剪贴板历史（`cb`）、自定义启动台直搜前缀、老板键、触控板双指防抖切桌面以及按前台应用自动切换 Dock 场景（Auto-Profile）。
- **`v0.17.0`（顶栏完全体 & 桌搭视觉升级版）**：继续坚守零 DLL 注入、免管理员与零广告底线，落地 3 大旗舰级任务栏替代与桌搭质感升级：① **顶栏 / Dock 信息栏三合一内置玻璃轻浮层**：告别点一下跳出系统设置大窗，点击日期时间弹出 **零体积离线中国农历迷你月历**（完整农历初一至三十、干支纪年、春节/除夕/端午/中秋/国庆等传统与公历节日高亮、上下月翻页与一键回今天）；点击音量弹出 **真实系统主音量滑块浮层**（纯 Rust COM `IAudioEndpointVolume` 精准读取并实时显示系统真实音量百分比与静音态，告别盲调）；点击 CPU/网速弹出 **实时性能与近 30 秒上传/下载微折线图小卡**（同步修复顶栏网速字段显示）；② **零注入托盘盒升级真实高清软件图标**：将 UIA 零注入扫描到的第三方托盘名称自动与运行进程、开始菜单应用库及本地图标缓存智能匹配，直接亮出微信 / QQ / Clash / Steam / 网易云等真实高清透明图标（未匹配项平滑回退首字母徽章），既精致又无惧 Windows 大更新；③ **一键壁纸离线取色 + 一键同步切换 Windows 深浅色**：设置页强调色区新增「壁纸取色」，纯 Rust 调用 `SPI_GETDESKWALLPAPER` 离线提取当前壁纸的 4 组和谐主题色一键套用；顶部状态栏新增「☾/☀」按钮、设置页新增「切换系统日夜」，写入 `HKCU\...\Personalize` 并广播 `WM_SETTINGCHANGE("ImmersiveColorSet")`，一键同步切换整个 Windows 10/11 与 Lume Dock 的深浅色模式。
- **`v0.16.3`（实机反馈体验修复版）**：根治小黑盒网友实机反馈的两项隐藏任务栏与贴底布局痛点：① **彻底释放隐藏原生任务栏后的屏幕底部工作区**：在「彻底隐藏原生任务栏」模式中，等待 Explorer 响应自动隐藏的同时检测 `MONITORINFO.rcWork`，若原任务栏占用的 `~48px` 区域仍未释放，自动持久化原工作区并调用零注入原生 `SystemParametersInfoW(SPI_SETWORKAREA | SPIF_SENDCHANGE)` 将对应边精准释放到物理屏边（保留其他边第三方 AppBar 不误伤），让最大化后的浏览器/网页/软件真正铺满到底边不留壁纸缝隙；后台 900ms 温和守卫如发现工作区被系统回缩也会自动重新释放并同步 Dock 位置，切回关闭或退出程序时 100% 无损恢复原任务栏与工作区；并将任务栏切换命令全面改为异步非阻塞；② **让 Dock 更贴近屏幕最底边**：将程序坞容器内置底距从 `8px` 收紧至 `2px`（顶边停靠同步收紧），并在「无背景浮空」及「浮空倒影」模式下进一步压低底部留白（图标整体再下沉 `10–16px`），配合设置页「边缘边距」拉到 `0px` 即可紧贴屏幕最底边。
- **`v0.16.2`（P0 紧急修复版）**：根治 Windows 实机中点击「独立顶部状态栏」无响应并连带导致整个应用主线程卡死（含点「检查更新」卡死、关不了设置、打不开软件）的严重死锁问题：① **消除 `topbar` 窗口创建的 Win32 主线程 WebView2 COM 死锁**：将 `cmd_set_top_bar` 升级为异步命令并通过 `spawn_blocking` 在工作线程创建/销毁独立顶部状态栏窗口（`apply_all_dock_bounds` 亦改为异步派发），并加入 `TOPBAR_SYNCING`/`TOPBAR_PENDING` 防重入并发协调，彻底杜绝开关顶栏锁死主线程；② **补齐 Tauri v2 窗口能力授权**：在 `capabilities/default.json` 中为 `topbar` 与多屏镜像窗 `dock-mirror-*` 开放完整原生 IPC 与事件权限，确保顶部状态栏内所有按钮与遥测正常生效；③ **全面非阻塞化启动与更新检查**：将 `cmd_open_target` / `cmd_open_target_with` / `cmd_reveal_target` 迁至 `spawn_blocking` 防止慢速快捷方式阻塞 UI 线程，收紧检查更新 WinHTTP 超时（`8s/12s`）并新增前端 18s 兜底超时与「已是最新」状态自动复位，退出程序时同步清理 `topbar` 窗口。
- **`v0.16.1`（实机反馈极速修复版）**：快速根治小黑盒社区最新三条一线实机细节反馈：① **修复从底部停靠切换至左侧竖排时 Dock 比例异常**：原生 Rust 窗口尺寸变更改为在主 UI 线程同步 Tauri/WebView2 控制器边界（`set_size(PhysicalSize)` + `SetWindowPos(..., SWP_FRAMECHANGED)`）并向前端派发 `dock:resized` 事件，同时 `dock-motion.js` 扩展监听 `.dock-shell` 容器与 `window.resize`、在横竖切换时清零滚动与旧内联尺寸并防止在窗口尚未翻转完成的中间帧误锁溢出高度，切任何方向均一步到位不崩比例；② **彻底消除打开应用后唤醒自动隐藏 Dock 残留软件名 Tooltip**：将图标名称提示从 `:focus-within` 升级为仅键盘 `:focus-visible` 触发，并在鼠标点击图标、窗口失焦及自动隐藏/唤醒时主动清理 `#dockRow` 焦点与悬停状态，保留键盘无障碍导航的同时杜绝关掉软件前提示框一直粘住的问题；③ **大幅收紧系统信息栏与 Dock 毛玻璃底座间距**：将信息栏由原先固定悬在透明窗口最顶端（与底座间距 `54–60px`）改为紧随 `--shelf-top` 动态贴合在玻璃底座上方/下方约 `10px` 处，悬停放大图标时丝滑避让上移 `22px`，兼顾紧凑精致感与不遮挡不裁切。
- **`v0.16.0`（重磅特性版）**：坚持零 DLL 注入、免管理员、不 Hook `explorer.exe` 底线，一次性落地 6 大旗舰级桌面效率与美化能力：① **零注入系统托盘聚合图标盒**：纯 Rust Windows UI Automation 自动枚举微信 / Clash / 网易云等第三方系统托盘图标（自动排除系统杂项与自身），Dock 与顶部状态栏均可点击「托盘」弹出图标盒，支持左键唤起、右键直接呼出原软件右键菜单，并提供原生隐藏溢出托盘（`Win+B`）一键兜底；② **独立 macOS 风格顶部极简状态栏（Top Bar）**：可选开启的 32px 独立通栏窗口，集成 `⊞`（`Win+X`）、启动台、当前活跃应用名、多桌面切换、日期星期时间与歌词、媒体控制、实时网速/CPU、Wi-Fi/蓝牙/音频（支持滚轮调音与中键静音）/电池、托盘聚合盒与设置入口，全屏游戏/视频自动同步避让隐藏；③ **动态实时图标**：内置「日历」自动绘制当天真实星期+日期矢量图标，设置页固定应用区一键添加「动态时钟」（实时走针模拟表盘）与「迷你黑胶唱片」（随 SMTC 播放状态自动旋转）；④ **隐私安全「主题一键分享码」**：设置页新增一键复制 / 粘贴导入 `LUME1:` 紧凑主题分享码，严格白名单仅含视觉、材质、圆角、悬停/点击动效与布局参数，零软件路径与个人隐私，轻松在小黑盒/小红书互抄桌搭；⑤ **Windows 虚拟桌面联动 + 启动台前缀网页直搜**：新增原生 `Win+Tab` 任务视图入口与 `Ctrl+Win+←/→` 多桌面切换（支持开启「程序坞空白处滚轮切换虚拟桌面」），启动台新增 `b`/`g`/`bd`/`gh`/`zh`/`xhs` 前缀直搜 B站/Google/百度/GitHub/知乎/小红书及截图、任务视图、资源监视器快捷指令；⑥ **补齐「屏幕顶部停靠」+ 精细桌搭微调**：全面支持上/下/左/右四边停靠（含顶边自动隐藏与托盘快捷切换），并新增图标间距（`0–20px`）、倒影浓度（`10%–80%`）以及 4 种悬停特效风格（`流畅放大 / 轻盈上浮 / 主题光晕 / 无动效`）。
- **`v0.15.7`（正式版）**：为极简桌搭与 Nexus 平替玩家新增三项桌面视觉与交互质感升级：① **无背景浮空模式（隐藏底座背景）**：新增「隐藏底座背景」一键开关并将底座透明度下限放宽至 `0%`，彻底隐藏毛玻璃胶囊、边框与投影，让图标直接悬浮在壁纸上（拖放文件悬浮时仍自动亮起提示框）；② **应用图标实时镜面倒影**：开启后在底部横排每个图标及虚拟分组下方渲染柔和渐隐的桌面镜面倒影，实时跟随悬停放大与点击动画同步律动；③ **5 种图标点击反馈动效 + 「浮空倒影」一键外观预设**：支持自由切换「经典弹跳 / 水波涟漪 / 果冻 Q 弹 / 高光脉冲 / 关闭」（且不受关闭悬停放大限制，切换下拉框即时预览），并在外观预设区新增第 6 张 **「浮空倒影」** 预设卡片一键启用无底座 + 镜面倒影 + 主题光效。
- **`v0.15.6`（正式版）**：紧急根治侧边竖排（停靠屏幕左侧 / 右侧）在图标触发可滚动状态时毛玻璃底座与图标列严重水平错位的问题：将底部横排可滚动规则 `.dock:has(.dock-row.is-scrollable)::before` 限定为非侧边模式并在左右竖排规则中显式锁定 `left: 4px; right: auto` / `right: 4px; left: auto`（消除此前因 CSS 选择器特异性高于竖排规则导致底座右移 `70px` 的位移），同时统一 `::before`/`::after` 的 `box-sizing: border-box` 消除液态玻璃 1px 边框偏心，并将侧边上下翻页箭头精确居中于任意图标尺寸中轴线。
- **`v0.15.5`（正式版）**：新增 **macOS Launchpad 风格全屏启动台 + 按屏幕比例自适应规整分格 + `20%–80%` 格内图标缩放**（响应社区建议）：① **双模式一键切换**：在「全部应用」右上角与设置页均可随时切换「悬浮面板 / 全屏启动台」，全屏模式铺满整个屏幕工作区（不干扰文件夹栈、分组弹窗与图标编辑器）；② **按显示器比例自动平分网格**：自动识别 `16:9`、`16:10`、`21:9` 带鱼屏、`32:9`、`4:3`、`9:16` 竖屏等比例，自动计算贴近屏幕比例的规整行列数（如 `16:9 → 9×5`/`7×4`、`16:10 → 8×5`、`21:9 → 12×5`）占满全屏，亦支持自定义行列（`4–16` 列 × `3–9` 行）；③ **格内图标 `20%–80%` 自由缩放**：每个网格单元均匀占满全屏，图标在格子内部按 `20%–80%` 比例居中平滑缩放并自动保护应用名称不裁切；④ **macOS 风格分页与翻页体验**：超出单页的应用自动分页，支持底部圆点点击、滚轮/触控板双指翻页、`PageUp`/`PageDown` 与方向键跨页导航，以及点击全屏空白玻璃区域优雅关闭。
- **`v0.15.4`（正式版）**：快速落地社区实机高频需求四连发：① **移除设置窗口强制置顶**：打开设置窗口时正常置前聚焦，切去其他软件时自然让出顶层不再遮挡工作窗口；② **首次启动自动导入 Windows 任务栏已固定应用 + 顶部轻量隐藏引导**：自动读取 `%APPDATA%\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar` 中用户原本固定在原生任务栏的图标并直接加入 Dock，同时在设置页固定应用区提供「导入任务栏」按钮，首次启动未隐藏任务栏时展示可一键开启或关闭的顶部轻量提示条；③ **升级为三档零注入 Windows 任务栏联动**：支持「保留原生任务栏 / 自动隐藏原生任务栏 / 彻底隐藏原生任务栏（推荐）」三档切换——彻底隐藏模式通过 `SHAppBarMessage(ABS_AUTOHIDE)` 释放工作区并配合 `ShowWindow(SW_HIDE)` 隐藏主副屏任务栏窗口，杜绝鼠标贴边时同时唤起原生任务栏的冲突（后台 900ms 温和守卫并在开始菜单/搜索/快速设置打开时主动让行），退出程序或切回关闭时无损自动还原，设置图标右键亦提供紧急「恢复显示 Windows 任务栏」入口；④ **增强系统信息栏日期/星期与原生 `Win+X` 快捷菜单**：状态条升级显示 `MM/DD 周X HH:mm`（点击直达系统日期时间设置），新增 `⊞ 系统` 快捷按钮以及「全部应用」/「设置」右键菜单项，一键通过 `SendInput(Win+X)` 呼出原生 Windows 徽标右键系统菜单。
- **`v0.15.3`（正式版）**：一次性根治小黑盒社区最新四项实机反馈：① **修复侧边竖排 Dock 滚轮无法滚动与底部截断**：补齐竖排 `.dock-row.is-scrollable` 高度约束（`calc(100% - 148px)`），将滚轮监听覆盖整个 Dock 底座并避免多窗切窗劫持可滚动 Dock，同时新增**贴近首尾边缘自动平滑滚屏**，图标再多也能顺畅滑到底；② **统一内置图标与 Windows 第三方程序图标视觉大小**：在 `win_icons.rs` 新增 84% 光学画布归一化（`normalize_icon_canvas`，紧裁透明留白并等比居中至 `108/128px`），无论满铺大图标（Edge/Chrome/VS Code）还是带大边距的老式 `.exe` 图标都与内置圆角图标齐平；③ **彻底消除悬停窗口预览闪烁**：首次弹出等待原生窗口扩展并排版稳定后再平滑淡入（消除窗体撑高跳帧），实时窗口状态刷新改为原地 DOM 增量更新（不再重建销毁缩略图节点），命中缓存缩略图零占位符直出；④ **置顶并增强「联动隐藏系统任务栏」与小屏紧凑模式**：系统托盘菜单新增「联动隐藏系统任务栏」一键勾选，设置页将其置顶至前三位，并在「程序坞尺寸」新增「14寸紧凑」一键预设，释放小屏笔记本纵向空间。
- **`v0.15.2`（正式版）**：快速响应社区实机建议：① **修复系统信息栏在 Windows 11 下显示不全/顶部与左右裁切**：改为顶部安全区水平居中定位（`top: -12px`，紧贴透明窗口顶部 `4px` 内安全留白，彻底消除任何图标尺寸与高 DPI 下的顶部裁切），约束 `max-width: calc(100vw - 24px)` 与弹性截断保护，避免窄 Dock 或同时开启网速/媒体/歌词时越界截断，并同步刷新点击穿透热区；② **新增「全部应用」启动台面板自定义尺寸与透明背景调节**：设置页新增「全部应用界面」分组，支持自由调节面板宽度（`45%–96%`）、面板高度（`440px–900px`，自动适配屏幕可用高度）、背景不透明度（`25%–98%`）与背景模糊（`0px–48px`），兼容浅色/深色/液态玻璃主题并支持一键恢复默认。
- **`v0.15.1`（正式版）**：快速修复小黑盒社区实机反馈的两处高频问题：① **修复开启「自动隐藏 Dock」后样式设置失效/不同步**：新增跨窗口 Tauri IPC `dock:state-sync` 直推通道（摆脱隐藏态 WebView2 吞并或延迟 DOM `storage` 事件的问题），在 `show_sync_no_activate` 真正显示窗口后再派发 `dock:visibility`，每次呼出与恢复可见自动重刷主题/毛玻璃/液态玻璃与布局，并在重复打开设置窗或切换自动隐藏时确保主屏与副屏 Dock 保持预览可见，同时修复竖排液态玻璃高光层 CSS 选择器；② **修复右键关闭程序偶发无响应**：底层关闭逻辑升级为与 Windows 任务栏一致的 `WM_SYSCOMMAND(SC_CLOSE)` 优先 + `WM_CLOSE` 回退双保险，自动检测并置顶「是否保存」模态确认框，遇管理员权限程序被 UIPI 拦截时明确 Toast 提示原因，并将原生右键菜单事件接收窗口从 `160ms` 放宽至 `600ms` 防止高负载丢点击。
- **`v0.15.0`（正式版）**：一次性落地 4 项重磅零注入体验升级：① **未读消息红点与 Shell Flash 实时提醒**（通过 `RegisterShellHookWindow` + `HSHELL_FLASH` 与标题未读数解析在 Dock 图标右上角显示红点/数字角标与单次轻弹跳，切入应用自动消除）；② **真·液态玻璃（Liquid Glass）与极光液态预设**（高透光学双层镜面折射边缘、悬停水滴微光与浮层材质联动，并支持单独开关）；③ **实时网速 + CPU/内存迷你胶囊 & 滚轮微交互**（纯 Win32 `GetSystemTimes`/`GlobalMemoryStatusEx`/`GetIfTable` 默认关闭按需采集，点击开任务管理器；图标上滚轮丝滑轮切多窗口，音频/媒体区滚轮调音量、中键静音）；④ **多屏「全部显示器每屏独立显示 Dock」+ 原生右键最近文档（Jump List）**（为副屏动态生成同步镜像 Dock，各屏独立穿透/避让/自动隐藏；右键应用自动通过 `Recent` 与 `AssocQueryStringW` 呈现最近打开的项目/文档子菜单）。
- **`v0.14.5`（正式版）**：彻底根治微信 4.x（Qt）/ 3.x 隐藏到托盘后通过 Dock 唤起卡死在旧画面的架构难题：全面废弃对 Qt / 微信隐藏句柄的强制 `ShowWindow`，改用验证式 3 级原生唤醒链（Windows 11/10 UI Automation 静默点击系统托盘图标 → 微信官方默认全局热键 `Ctrl+Alt+W` → 自动展开隐藏溢出托盘图标点击后还原鼠标），并补全本地 `.exe` 启动工作目录；同时进一步消除「全部应用」软件库残余重复条目（剥离桌面/开始菜单快捷方式无害来源埋点参数如 `--from=desktop`、支持全量 KnownFolder GUID 动态展开、修复 MSI/Store 快捷方式缺失 `AppUserModelID` 与 `TargetParsingPath` 链路、收敛微信/QQ/WPS 版本号子目录并合并双开始菜单与用户收录入口）。
- **`v0.14.4`（正式版）**：彻底优化 3 项 Windows 11 实机深度体验：将 `cmd_window_action` 改为异步非阻塞并用完整恢复消息链（`SW_SHOWNORMAL` + `SW_RESTORE` + `WM_SYSCOMMAND(SC_RESTORE)` + `WM_ACTIVATEAPP` + `SWP_FRAMECHANGED` + `InvalidateRect`，移除易死锁的跨进程 `AttachThreadInput`）解决微信从托盘唤起卡住不重绘问题；新增前台切换与最小化前自动快照预热（64 窗持久缩略图缓存 + 右下角「已最小化」徽章），最小化后悬停 Dock 依然直接展示窗口画面预览；升级「全部应用」软件库 3 层跨来源身份去重（展开 `AppsFolder` 的 `TargetParsingPath` 与 KnownFolder GUID、读取 `.lnk` 的 `AppUserModelID`、自动桥接不透明 AppID 与同目录启动器），彻底消除开始菜单 / 已安装应用 / 已收录入口重复显示。
- **`v0.14.3`（正式版）**：新增**应用内一键更新**（保持平时后台零联网，仅点击设置页「检查更新」时触发）：自动读取 Windows 系统代理（`WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY`），强制校验同 Release 的 `SHA256SUMS.txt` 完整哈希并提供实时下载进度条与取消能力；安装版静默 `/S` 覆盖后自动重启，便携版纯 Rust 解压并原地热替换重启，并保留浏览器手动下载入口；同时修复此前 Tauri 检查更新结果字段名 `updateAvailable` / `hasUpdate` 不一致的问题。
- **`v0.14.2`（正式版）**：修复 Windows Tauri v2 WebView2 开启原生拖放后导致 Dock 与设置页固定应用列表拖拽排序失效的问题（全面改用 Pointer Events 拖拽，并保留桌面文件外部拖入功能）；新增后台托盘隐藏主窗口精准唤起（`reveal-app`），微信 / QQ / 网易云等点 `×` 隐藏进系统托盘后，点击 Dock 图标直接唤回原已登录窗口而不再重开扫码界面。
- **`v0.14.1`（正式版）**：全面响应小黑盒社区一线反馈：修复 `.lnk` 快捷方式（含长路径 / 环境变量 / Squirrel `--processStart` / 启动器壳与 `GW_OWNER` 隐藏父窗）亮小蓝点却点击重开的问题；修复混合 DPI 多屏「跟随鼠标所在屏幕」错跳变形与设置窗期间切屏受阻；解除 Dock 宽度 `1080px/960px` 硬编码上限支持超宽屏拉满；新增右键收纳「收纳后清理桌面原快捷方式」开关（默认关闭保留桌面图标）；新增数字快捷键切换第 1~9 个固定应用（支持 `Alt + 1~9`、`Ctrl + Alt + 1~9` 及实验性 `Win + 1~9` 接管任务栏）；开机自启升级为免 UAC `ONLOGON` 0 秒延迟计划任务并优化冷启动首帧。
- **`v0.14.0`（正式版）**：Rust + Tauri v2 全面转正为主线架构，完成三轮 Windows 11 实机验收（冷启动 `~1.13s`、静置 CPU `0.16%`、0 PowerShell、`recentErrors=[]`）；包含原生 `GWL_EXSTYLE` 像素级透明点击穿透、异步设置窗与 Win11 Mica/Acrylic、全链路中英双语、多场景模式、虚拟分组、文件夹堆叠子目录钻取、任务栏自动隐藏校验联动、非阻塞诊断接口与设置页赞赏支持弹窗。
- **`v0.14.0-tauri.5`**：新增 NSIS 卸载注册表零残留钩子、Win32 `SHQueryRecycleBinW` 回收站满/空动态状态与图标、启用严格本地 CSP（零内联脚本）。
- **`v0.14.0-tauri.4`**：新增透明留白区像素级点击穿透、Win32 `SetWinEventHook` 事件驱动引擎、悬停窗口 `PrintWindow` 实景缩略图卡片预览。
- **`v0.14.0-tauri.3`**：新增 Dock 虚拟应用分组（2×2 缩略图标 + 浮层管理）、文件夹堆叠网格/列表视图与真实系统图标、Win32 任务栏自动隐藏联动与退出无损恢复、零依赖 Snappy+LevelDB 旧版 Electron 一键迁移、托盘快捷控制增强。
- **`v0.14.0-tauri.2`**：新增多场景模式（Dock Profiles）、原生 Win32 锁屏/休眠监听、Win11 设置窗口原生 Mica/Acrylic 材质、`SW_SHOWNOACTIVATE` 无抢焦显示、非整数 HiDPI 物理坐标对齐与纯净标签 CI 隔离。
- **`v0.14.0-tauri.1`**：完成 Rust + Tauri v2 底层重构，NSIS 安装包由 `110.42 MiB` 缩至 `4.09 MiB`，彻底清零 PowerShell 子进程。
- **`v0.13.0`**：Electron 主线补齐智能避让窗口（Dodge Window）、窗口级聚焦/切换卡片与右侧未固定运行中应用动态区。
- **`v0.12.15 – v0.12.19`**：完成原创 MIT 矢量图标、中文全拼/首字母搜索、计算器、文件夹堆叠、SMTC 实时媒体栏、多屏与侧边停靠及两轮 Windows 11 实机验收收口。

</details>

---

## 支持作者

Lume Dock 完全免费且开源。如果它让你的 Windows 桌面更顺手，欢迎请作者喝杯咖啡 ☕（也可在软件 **设置 → 支持作者** 中打开）：

<div align="center">
<table>
  <tr>
    <td align="center">
      <img src="./renderer/assets/sponsor-wechat.png" width="180" alt="微信支付赞赏码" /><br />
      <strong>微信支付</strong>
    </td>
    <td align="center">
      <img src="./renderer/assets/sponsor-alipay.png" width="180" alt="支付宝收款码" /><br />
      <strong>支付宝</strong>
    </td>
  </tr>
</table>
</div>

---

## 开源许可

本项目采用 [MIT License](./LICENSE) 开源，所有默认图标均为原创矢量渲染资产，可放心商用与二次分发。
