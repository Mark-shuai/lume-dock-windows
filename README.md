<div align="center">

# Lume Dock

**冷静、克制、极速的 Windows 10 / 11 桌面程序坞与启动台**

**~4.7 MiB 安装包 · ~3.2 MiB 便携版 · Rust + Tauri v2 · 0 PowerShell · 原生 Win32 / DWM**

[简体中文](./README.md) · [English](./README.en.md) · [下载正式版 (Releases)](https://github.com/Mark-shuai/lume-dock-windows/releases/latest) · [🎨 主题分享码广场](https://github.com/Mark-shuai/lume-dock-windows/issues/2)

![Windows 10 / 11 x64](https://img.shields.io/badge/Windows%2010%20%2F%2011-x64-0A84FF?style=flat-square&logo=windows11)
![Rust + Tauri v2](https://img.shields.io/badge/Rust%20%2B-Tauri%20v2-F97316?style=flat-square&logo=tauri)
![Installer 4.7 MiB](https://img.shields.io/badge/NSIS%20%E5%AE%89%E8%A3%85%E5%8C%85-~4.7%20MiB-30D158?style=flat-square)
![Portable 3.2 MiB](https://img.shields.io/badge/%E4%BE%BF%E6%90%BA%E7%89%88-~3.2%20MiB-30D158?style=flat-square)
![Zero PowerShell](https://img.shields.io/badge/PowerShell%20%E5%AD%90%E8%BF%9B%E7%A8%8B-0-6366F1?style=flat-square)
![License PolyForm-Noncommercial-1.0.0](https://img.shields.io/badge/License-PolyForm--Noncommercial--1.0.0-E11D48?style=flat-square)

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
- **桌面快捷方式快速导入**：启动台工具栏新增「导入桌面快捷方式」，一次读取桌面全部 `.lnk` / `.url` 快捷方式，支持搜索筛选、全选/清空、已固定项自动禁用防重复，勾选后一键批量固定到程序坞（可恢复被隐藏的入口）。
- **全部应用可移除、可恢复**：启动台任意应用/快捷方式右上角新增 `✕` 从列表隐藏（已固定的同时取消固定），筛选栏自动出现「已隐藏 N」分类，可一键 `↩` 恢复到列表，隐藏列表持久化并随配置同步/导出。
- **Dock 虚拟应用分组（App Groups）**：支持把同类应用收进一个 **2×2 微缩图标方格**，继承组内运行指示点；新建/编辑分组对话框内置**可搜索的多选成员列表**（已选计数、最多 32 个、支持一次性勾选与取消多个成员），同时保留右键「移入分组」、拖文件进分组、浮层内一键启动/移出/解散。
- **浮窗点击空白处自动关闭**：点击程序坞窗口外的空白桌面或其他应用（窗口失焦）以及面板透明留白区，自动收起启动台面板、文件夹堆叠、分组浮层、窗口预览浮层；模态对话框打开期间不会误关。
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

前往 [GitHub Releases](https://github.com/Mark-shuai/lume-dock-windows/releases/latest) 下载最新 **`v0.35.16`** 正式版：

- **推荐安装版**：`Lume-Dock-Tauri-Setup-0.35.16-x64.exe`（`~5.3 MiB`，含开始菜单快捷方式、WebView2 自动引导、应用内一键静默更新重启与卸载零残留钩子）
- **免安装便携版**：`Lume-Dock-Tauri-Portable-0.35.16-x64.zip`（`~4.0 MiB`，解压运行 `Lume Dock.exe`，同样支持应用内一键原地更新）
- **校验文件**：每次 Release 均附带 `SHA256SUMS.txt`，可在 PowerShell 中用 `Get-FileHash <文件> -Algorithm SHA256` 核对。
- **🎨 主题分享码广场**：前往 [Lume Dock 主题分享码广场 (Issue #2)](https://github.com/Mark-shuai/lume-dock-windows/issues/2) 可直接复制 6 套官方精选 `LUME1:...` 桌搭分享码，也欢迎贴出你的桌面截图与分享码互相抄作业！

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
# 运行 Rust 单元测试（54 项，跨平台可跑）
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
│   └── assets/macos/              # 原创矢量渲染图标资产（含空/满回收站）
├── main.js / preload.js           # 旧版 Electron 稳定主线入口与 IPC 回归基准
└── tests/                         # Node 单测与 Electron GUI 自动化测试套件
```

---

<details>
<summary><strong>查看历史版本演进（v0.12.1 – v0.35.16）</strong></summary>

- **`v0.35.16`（程序坞时间模块等比缩放防顶出、「全部应用」收起零卡顿重构、120Hz 零回流与副窗省电、设置页页签微角标与内联复位、Rust 避让快筛与再拆 3 大模块）**：① **时间模块随图标尺寸等比缩放防顶出**：在 `dock-clock-menu.js` 新增 `computeEffectiveClockMetrics()`，以默认 `64px` 图标为 `1.0x` 基准对时间方块的宽/高/字号/圆角/偏移同步等比缩放，内嵌胶囊高度严格钳制在玻璃胶囊内径之内（即使缩小到 `24–28px` 且拉满 `84px` 时钟高度也绝不顶出程序坞），浮窗时钟同步联动，小尺寸自动切换短日期或单行大字显示；② **「全部应用」启动台收起零卡顿重构**：将 `@keyframes launcher-out / launcher-out-fs` 升级为单段平滑 GPU `translate3d + scale` 曲线（彻底消除原 `65%` 节点加减速顿挫），收起瞬间暂停图标解码队列并释放实时 `backdrop-filter` / `box-shadow` 与子图标 `drop-shadow` 重绘以单纹理直推合成器；改用 `animationend` 精准落帧衔接单次 `SetWindowPos` 折叠，将重 DOM 销毁、4MB 图标缓存清理与后台轮询 IPC 全部延后至程序坞淡入完成之后；③ **120Hz 零回流与多窗口省电**：`dock-motion.js` 升级为先读后写 + `cachedMaxScroll` 缓存，`topbar-page.js` / `widgets-page.js` 接入脏签名门控与卸载清理，`desktop-widgets.js` / `dynamic-island-ui.js` 拖拽与进度条全面切为 GPU `translate3d` / `scaleX`；④ **设置页微交互与全量英文收口**：为 6 个页签新增已修改计数微角标（`.settings-tab-mod-badge`）及每行内联 `↺` 一键复位按钮（`.row-reset-btn`），补齐最后 3 组下拉英文翻译、优化侧栏 2 列预设网格与 Dock Toast 避让；⑤ **Win11 后台避让快筛与再拆 3 模块**：Rust 新增 `coarse_rect_might_intersect()` 零分配快筛、独立预览窗失焦/节能降频与自启健康体检（`autostart-clean-sync`），并抽离 `renderer/dock-context-menu-ui.js`、`renderer/config-io-ui.js` 与 `src-tauri/src/win_monitor_probe.rs`（继续保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.15`（修复开机自启托盘退回旧样/固定隐藏列表重置、自启旧键抢跑清理与冷启动托盘收敛）**：① **开机自启残留清理与路径自动同步**：主程序开启「开机自动运行」启动时静默同步 `LumeDockAutoStart` 计划任务至当前 `exe` 路径，并无条件清理 `HKCU\Run` 下遗留的 `Lume Dock / LumeDock / com.lumedock.app / electron.app.Lume Dock` 旧项以防止 `t=0s` 旧版抢跑单实例锁；为 Task Scheduler 1.2 XML 补全 `<WorkingDirectory>` 避免从 `System32` 启动，并在高权限任务指向旧路径时给出无打扰提示；② **冷启动托盘固定/隐藏精准匹配**：在 `tray-status-popovers-ui.js` 新增 `trayEntryMatchInfo` 与 `trayStoredKeyMatchesEntry`，当开机早期 UIA 托盘按钮尚未解析出 `target` 路径时仍可通过 `.exe` 词干、标题分词、中英品牌别名组及本地应用列表准确命中 `pinnedTrayApps` / `hiddenTrayApps`（彻底消除冷启动出现无数字 `⌃` 或隐藏项集体回弹，同时避免 `qq.exe` 误匹配 `QQ音乐`），并修复切换托盘布局时未同步 `data-tray-full-size` 的问题；③ **冷启动缓存防锁定与阶梯收敛**：应用候选少于 8 项时缓存 TTL 缩短为 `5s`（常态 `45s`），托盘含未解析 `target`/`icon` 时缓存 TTL 缩短为 `700ms`（常态 `2200ms`），前端启动新增 `2.5s / 6s / 12s / 22s` 一次性收敛刷新并联动窗口去重与图标就绪自动升级高清图标。

- **`v0.35.14`（灵动岛自由拖拽与一键隐藏、Win11 26H2 隐形边框补偿/防速览/系统强调色与透明降级、120Hz 热路径零回流、设置页全量英文与搜索快捷词、前后端再拆 2 大模块）**：① **灵动岛交互胶囊全面可移不挡视线**：支持鼠标左键直接按住灵动岛自由拖拽至任意位置并持久记忆（拖动自动抑制误触展开）、双击或点击 `↺` 复位默认位置；右侧新增 `×` 一键隐藏按钮并支持右键直接秒关；在灵动岛本体补齐滚轮上下微调系统音量与中键静音；并在「模块与启动台 → 灵动岛」新增 **靠左侧 / 居中 / 靠右侧** 停靠位置预设与「复位位置」按钮；② **Win11 24H2–26H2 DWM 深度适配**：在 `win_snap.rs` 与 `win_workspace_ops.rs` 接入 `DWMWA_EXTENDED_FRAME_BOUNDS` 隐形 7px 边框自动补偿（钳制 0–24px），分屏与工作区排版边缘严丝合缝零缝隙；为主 Dock、主/副屏顶栏与桌面小组件启用 `DWMWA_EXCLUDED_FROM_PEEK`，悬停「显示桌面 / Peek」时不再闪烁变透明；扩展 `SystemThemeState` 读取 `DWM\AccentColor` 与 `Personalize\EnableTransparency`，外观页新增「系统强调色」一键同步按钮并支持 `prefers-reduced-transparency: reduce` 透明降级；③ **120Hz 高频热路径压榨**：`paintRunningIndicators()` 引入缓存节点映射与脏检查、`measureRestingDockMetrics()` 新增静止单趟快速路径免去逐图标 `getComputedStyle()`、`positionFloatClock()` 升级为先读后写加样式脏检查消除强制同步回流；④ **设置页体验与全量英文打磨**：补齐设置页全部 6 个页签的剩余标题、按钮、34 条设置项（含紧凑开关瓷贴）、38 条滑块与 13 组下拉选项英文翻译（完整保留 `#addArgsField` 输入框）；搜索框聚焦弹出高对比度快捷词胶囊（`透明 / 任务栏 / 快捷键 / 托盘 / 启动台`）并新增 `.is-modified` 标题悬停高亮提示；⑤ **前后端继续模块化**：前端抽离 `renderer/window-popover-ui.js`（`app.js` 降至 `12,262` 行），Rust 抽离 `src-tauri/src/win_net_tools.rs`（`win_desktop.rs` 降至 `1,712` 行，继续保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.13`（设置页全局联动修复与重置补齐、Win11 26H2 COM 壁纸/节能降频/预览窗原生圆角与顶栏协同、全库零布局 CSS 动画与按需小组件渲染、托盘浮窗与工作区模块拆离）**：① **设置页逻辑彻底收口**：将已修改蓝点与分页重置计数统一收口至 `commitPreferencesNow()`，一次修复 41 个独立开关/下拉监听器的延迟同步问题；扩展 `TAB_RESET_GROUPS` 补全行为、外观、动效与模块设置覆盖（同时保护语言、开机自启、城市与自定义快捷数据不被误重置）；修复边框/标签/指示器 3 组复合颜色选择器与 `#snapZonesToggle` 的键位映射、「已修改」筛选视图紧凑磁贴展示与双击取色恢复默认；② **Win11 24H2–26H2 深度适配**：壁纸取色接入官方 COM `IDesktopWallpaper` 主屏壁纸读取与第 4 层 DWM `Progman`/`WorkerW` 抓取，全面兼容 Windows 聚焦、多屏独立壁纸与 HDR `.jxr` 壁纸；解析 `SYSTEM_POWER_STATUS.SystemStatusFlag` 识别 Win11 26H2 节能模式（含插电台式机场景不误显假电量），节能开启时自动降频音频频谱、系统监控与时钟小组件轮询；为独立预览窗启用 Win11 原生 `DWMWCP_ROUND` 圆角，并优化顶部 Dock 自动隐藏逻辑在存在原生顶部任务栏时沿 `work_area.y` 顺滑呼出不抢焦点；③ **120Hz 流畅度与零克隆**：将最后一处布局动画 `@keyframes eq-bounce` 及音频律动条升级为纯 GPU 合成 `transform: scaleY(...)` 实现全库 **0 布局 CSS 动画**；`updateDockWidgetVisuals(onlyKinds)` 引入缓存 Map 按需局部重绘（1Hz 时钟仅重绘时钟图标，减少 ~85% 无关 SVG 重建）；Rust `dodge_exclude_apps` 切换为 `Arc<Vec<String>>` 消除前景探测热路径堆克隆；④ **前后端再拆 2 大模块**：前端抽离 `tray-status-popovers-ui.js`（顺手修复暂存架外部拖放辅助函数，`app.js` 降至 `12,824` 行），Rust 抽离 `win_workspace_ops.rs`（`win_windows.rs` 降至 `3,489` 行，保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.12`（Windows 11 26H2 原生顶置任务栏深度适配与防抢权、120Hz 热区与滑块压榨、设置页跨页直达与滚动记忆、前后端再拆 4 大模块）**：① **最新 Win11 24H2–26H2 顶置任务栏与 TranslucentTB 零冲突**：检测到 Win11 XAML 任务栏后自动跳过 `SetWindowCompositionAttribute` 写入及 600ms 周期覆盖，彻底避免与 TranslucentTB 抢权闪烁；Drop Notch 拖放感应带锚定至主屏物理工作区 `work_phys`，适配 26H2 原生顶置任务栏下沿不再误撞系统栏；新增原生任务栏停靠边（`top/bottom/left/right`）自动识别，当系统任务栏位于顶部且同时开启 Lume 独立顶部状态栏时自动提示并提供一键隐藏原生任务栏按钮；设置窗原生材质新增 Win11 官方 **深色云母（Mica Alt / `DWMSBT_TABBEDWINDOW`）** 并完整联动蓝色已修改圆点与按页重置；② **120Hz 流畅度与零回流压榨**：重构 `reportHitRectsNow()`，以 `.isConnected` 缓存替代每次 23 次 `querySelector` 并将 `#dockRow` 改为 O(1) 首尾端点测量；连续拖动滑块期间跳过 60–120fps 全量 136 行 DOM 扫描并于松手/失焦一次刷回；为中转架、玻璃开始菜单与可移动磁盘 SVG 接入有界缓存并给动态图标定时器增加签名去重；③ **设置页交互细节打磨**：在「已修改」筛选视图中调回默认不再让该行原地消失，仅同步刷新计数与蓝点；进出跨页搜索或已修改筛选自动记忆并恢复原分栏 `scrollTop`；搜索与已修改卡片右上角新增可点击页签直达胶囊（如 `位置与行为 ↗`），点击一键清除筛选、切入原页签并高亮定位；④ **前后端持续模块化**：前端从 `app.js` 拆出 `group-ui.js` 与 `dynamic-island-ui.js`（净减 `999` 行，降至 `13,656` 行）；Rust 后端从 `win_windows.rs` 与 `lib.rs` 拆出 `win_taskbar_uia.rs` 与 `cmd_config_io.rs`（合计净减 `1,280` 行，继续保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.11`（Windows 11 22H2–26H2 新版 XAML 原生任务栏透明接口自动探测与诚实说明）**：在 Rust 后端 `win_taskbar.rs` 新增 `is_win11_xaml_taskbar()`（零注入检测 `Shell_TrayWnd` 内的 `Windows.UI.Composition.DesktopWindowContentBridge` 子窗）并随状态/操作接口返回 `xamlTaskbar` 标志；在设置页「位置与行为 → Windows 原生任务栏材质」明确注明仅 Win10 / 经典 Win32 任务栏支持零注入材质，在 Win11 22H2–26H2 XAML 任务栏环境自动展示清晰的兼容性提示条与 Toast 说明（不再静默误报“已开启全透明”），并引导用户搭配微软商店开源工具 TranslucentTB 或启用 Lume Dock 自带的「彻底隐藏任务栏 + 透明顶部状态栏」，同步完整支持中英双语（保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.10`（核心运行时零回流与跨窗 O(1) 短路、外观预设 5.2 秒一键撤销、搜索防抖与滑块无缝高亮、前后端再拆出 5 大模块并实现 Windows MSVC 零编译警告）**：① **核心运行时流畅度再提速**：为 `syncSharedState()`、`commitPreferencesNow()`、`writeSharedState()` 与 `customIconStore.sync()` 增加 O(1) 原始串比对短路和媒体字段脏检查，拖动滑块时跳过未变更应用库/场景配置/大体积底图的反复解析，并仅在主题真正变化时调用 `applyTheme()`；悬停放大引擎 `dock-motion.js` 缓存 `cachedRowRect` 消除每帧 `getBoundingClientRect()` 强制同步布局，分段浮岛 `dock-islands.js` 升级为单趟「先读后写」批处理零布局抖动；启动台本地文件扫描增加 `140ms` 防抖（同时保持内存应用过滤零延迟同步响应），每秒时钟滴答改用 `clockDomRefs` 缓存与分钟级脏值短路；② **设置页体验与 120Hz 滚动打磨**：为全部内置外观预设与收藏主题接入 5.2 秒磨砂玻璃**一键撤销 Toast**（`restoreVisualSnapshot`），放手试肤零顾虑；设置搜索对真实键入接入 `45ms` 合并防抖与中文 IME `compositionend` 适配（清空保持 `0ms` 即时响应），并通过 `.range-label-text` 彻底消除滑块行 `<mark>` 高亮（如 `背景[模糊]`、`[托盘]任务图标大小`）的 flex 拆分缝隙；迷你 Dock 预览升级 `$pref` + `setCssVar` 脏值缓存，设置卡片与折叠组启用 `contain: layout style` 重排隔离（不加 `paint` 确保弹窗与聚焦环零裁切）；③ **前后端持续模块化 + Windows 零警告**：前端从 `app.js` 再拆出 `folder-stack-ui.js`、`focus-hub-ui.js`、`weather-ui.js` 与 `top-bar-ui.js`（净减 `808` 行，降至 `14,509` 行）；Rust 后端从 `win_monitor.rs` 拆出 `win_window_layout.rs`（净减 `907` 行，降至 `3,043` 行）统一负责多窗口物理边界与浮层同步，并清零 8 个 Rust 模块的 Windows MSVC 冗余导入与不可达代码警告（保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.9`（设置页拼音/双语行级搜索与开关圆点还原、多窗口 DOM 裁剪与运行时提速、前后端再瘦身 2,750+ 行）**：① **设置页深度交互升级**：为所有被修改的开关与下拉框补齐与滑块统一的蓝色发光修改圆点，并支持双击标题单行还原出厂默认；设置搜索接入零依赖中文拼音引擎（`findPinyinSpan`）与 40+ 组英文设置别名（如搜 `blur` 命中并高亮中文「模糊」、搜 `tuopan` 行级过滤并直接高亮「托盘」），同时全面升级为行级精准过滤、排除配置代码预览区误命中并强化置灰态高亮对比度；模块页快捷导航新增滚动联动 Scroll-Spy 高亮，支持 `Ctrl/Cmd/Alt + 1..6` 快捷切页；消除滑块拖动时 `syncPreferenceControls()` 60fps 冗余重建时光机/快照/场景列表与多余 DOM 查询；② **多窗口低内存与流畅度优化**：新增 `pruneIdleWindowDom()` 按窗口角色自动裁剪无关视图的隐藏 DOM 子树（覆盖主 Dock、顶部状态栏、桌面小组件、分屏热区与设置窗）；文本与多行配置输入框接入防抖合并落盘与 `blur` 刷盘；顶部栏遥测按 CPU/网速（2.5s）、音量（10s）、电池（60s）分频轮询；悬停放大引擎 `dock-motion.js` 增加每格 CSSOM 脏值短路跳过静止图标写入；③ **前后端持续模块化**：前端从 `app.js` 再拆出 `manage-apps-ui.js`（固定应用管理与拼音筛选）、`workspace-scenes-ui.js`（布局快照与场景编排）与 `snap-zones-ui.js`（净减 423 行）；Rust 后端从 `win_windows.rs`（`-1,082` 行）拆出 `win_tray_heuristics.rs`，从 `win_shell.rs`（`-1,248` 行）拆出 `win_media.rs` 与 `win_autostart.rs`（继续保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.8`（设置页已修改筛选与工具栏瘦身、英文界面全补齐、运行时与启动瘦身、前后端深度模块化与音频 COM 复用）**：① **设置页体验四项升级**：顶栏新增跨标签页**「已修改 (N)」筛选胶囊**（一键筛选出全部异于出厂默认值的设置项并自动展开折叠组，同时修复按 `Esc` 清除搜索/筛选/下拉菜单时误关设置窗的问题）；补齐 v0.35.5–v0.35.8 全部英文界面翻译（模块跳转胶囊、模块卡片标题、托盘排布选项、互斥提示条、玻璃确认弹窗与工具栏菜单），并将设置窗内 Toast 抬升至底栏上方防止遮挡底栏按钮；「应用与场景」页顶部 16 个平铺按钮整合为「高频主按钮 + 3 个玻璃下拉菜单（`+ 快捷组件` / `导入与换肤` / `备份与恢复`）」并在列表上方新增实时搜索筛选栏；设置页分页改为 `localStorage` 跨次记忆；② **运行时渲染与启动瘦身**：`applyDockPreferences()` 与 `applyGlassSettings()` 引入 `WeakMap` 脏值缓存跳过无效 CSS 变量与 `dataset` 覆写，拖动滑块时合并单帧 rAF 布局同步；新增 `renderer/lazy-loader.js` 按需懒加载重型弹窗脚本（`share-card.js`、`theme-gallery.js`、`welcome-studio.js`）；回收站轮询按需门控并去重；③ **前后端深度拆分与音频 COM 复用**：前端从 `app.js` 拆出 `renderer/dock-clock-menu.js` 与 `renderer/theme-studio-ui.js`（净减 413 行）；Rust 后端新增共享 `win_common.rs`（UTF-16 助手与 RAII `ComApartmentGuard`），将 `win_audio.rs` 音频峰值表升级为按需常驻 STA COM 线程复用音频端点（空闲 6s 自动退出释放），并将 `win_desktop.rs`（`-2,095` 行）与 `win_windows.rs`（`-578` 行）拆分为 `win_wallpaper.rs`、`win_lume_pack.rs`、`win_snap.rs` 与 `win_thumbnail.rs`（保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.7`（设置页易用性、存储渲染瘦身与前后端架构模块化全面升级）**：① **设置页体验四项打磨**：为「模块与启动台」页顶部新增 5 组快捷锚点跳转栏（点击平滑滚动并柔和光晕高亮，搜索时自动收起）；全量 51 个滑块支持**修改小圆点提示 + 双击一键恢复默认值**，并在设置底栏新增**「恢复本页默认 (N)」**按钮（统一液态玻璃确认弹窗 + 5.2 秒可撤回 Toast，不动固定应用与自定义图标）；开启「隐藏底座背景」时自动展示主题色互斥说明并平滑置灰暂不生效的底座外观选项；同时通过 DOM 缓存、脏值短路与签名记忆化大幅加速 `syncPreferenceControls()` 跨窗口同步；② **运行与存储轻量化**：将底座背景图与自定义音效等大体积 Base64 资源拆离至独立键 `lume-dock-media-assets-v1`（自动兼容旧配置无感迁移），热设置 JSON 体积从最高 ~1 MB 骤降至 ~4 KB；`renderDock()` 新增终态 HTML 签名短路与 `requestAnimationFrame` 同帧合批；全部 3 处常驻匿名定时器升级为按需启停并在退窗时统一清理；③ **前后端代码模块化瘦身**：前端抽离 `renderer/settings-schema.js` 与 `renderer/settings-ui.js`（`app.js` 净减 261 行，主 Dock 窗跳过无用绑定）；Rust 后端从 `win_desktop.rs` 拆分独立子模块 `win_desktop_icons.rs` 与 `win_audio.rs`（`win_desktop.rs` 净减 1,198 行，保持 0 同步命令、0 非测试 `.lock().unwrap()`、0 DLL 注入与 0 编译警告）。

- **`v0.35.6`（高频实用交互四项升级：Dock 图标垂直拖出移除带撤销、双击桌面空白处显隐桌面图标与演示护盾联动、窗口预览卡单应用一键静音、拖图直换背景图与自定义图标）**：① **Dock 图标垂直拖出即移除（带 5 秒原位撤销）**：将固定图标垂直拖离程序坞（底/顶/左/右四向自适应 `>= 68px`）即显示红调毛玻璃提示胶囊与图标红晕，松手移出并在底部弹出 5.2 秒带可点击「撤销」按钮的毛玻璃 Toast，一键还原到原索引位置（`Esc`/拉回零误删）；② **双击桌面空白处显隐桌面图标 + 演示护盾模式自动隐藏桌面图标**（均默认关闭、100% 零 DLL 注入）：按需启停轻量低级鼠标双击检测（自动过滤拖拽/抖动/三击与选中桌面图标，仅双击桌面空白区触发 `SHELLDLL_DefView` 切换），同时支持开启演示/录屏护盾时自动藏起桌面图标、退出护盾或软件时自动无损恢复；③ **悬停窗口实时缩略图卡片单应用一键静音**：在独立实时预览窗（`preview.html`）与内置窗口浮层的关闭 `×` 按钮左侧为有音频会话的应用显示单应用静音喇叭（PID 优先 + 进程名兜底兼容浏览器多进程音频），点击秒静音/取消静音且不关闭预览卡；④ **拖拽图片直换底座背景图与自定义图标**：在「外观 → 高级皮肤定制 → 自定义底座背景图片」与自定义图标弹窗新增虚线高亮拖放区，同步支持 HTML5 文件拖放与 Tauri 原生文件拖放路径解码，拖入 PNG/JPG/WebP/ICO 松手即刻生效，并顺手修正图标弹窗蓝底主按钮白字对比度。

- **`v0.35.5`（性能与交互体验五项打磨：滑块拖动防抖落盘、主 Dock 窗口闲置 DOM 瘦身、U 盘原生热插拔事件驱动、全套毛玻璃确认弹窗替换原生白框、设置搜索高亮与快捷键升级）**：① **滑块防抖合并落盘 + 跨窗口防覆写保护**：拖动任意连续滑块与取色器时保持 120fps 实时预览同时将磁盘持久化与 IPC 广播按 `32ms` 前沿+尾沿合并（松手、切后台或关窗零丢失刷盘，离散开关保持即时落盘），消除低配机滑块微掉帧并加固跨窗口旧快照防覆盖；② **Tauri 主程序坞窗口闲置设置 DOM 瘦身**：独立 Dock 渲染进程启动后自动裁剪无用的 `#settingsWorkspace` 隐藏表单节点并短路跳空设置控件写入，显著降低主窗口内存与重排开销；③ **U 盘 `WM_DEVICECHANGE` 原生事件驱动 + 托盘空闲降频**：在 Rust 既有隐藏事件窗口捕获 `WM_DEVICECHANGE` 并节流推送 `dock:drives-dirty` 实现 `<150ms` 瞬时响应，同时在事件通道在线时将 U 盘兜底轮询拉长至 `45s`、托盘轮询拉长至 `15s`；④ **统一 Lume 毛玻璃确认弹窗**：新增 `#glassConfirmDialog` / `window.lumeConfirm()` 并替换前端全部 4 处阻塞式原生 `window.confirm()`（关机/重启/注销、强制结束进程、重置全部自定义图标），沿用当前皮肤与壁纸取色且支持红色危险按钮与 `Esc` 快捷键；⑤ **设置页搜索体验升级**：支持 `Ctrl+F` / `Cmd+F` 快捷聚焦、`Esc` 优先清空搜索、命中组数徽标、`20×20px` 一键清空 `×` 按钮，以及安全文本节点 `<mark>` 主题色关键词高亮（含预设卡片与全部开关/滑块行）。

- **`v0.35.4`（新增「显隐桌面图标」零注入系统快捷指令，一键纯净欣赏桌面壁纸）**：在 Rust 后端 `win_desktop.rs` 实现 `toggle-desktop-icons` 系统指令，自动兼容标准 `Progman`、Win11 24H2/25H2 嵌套 `WorkerW` 与动态壁纸顶层 `WorkerW` 层级，通过 Explorer 官方内置 `SHELLDLL_DefView` `WM_COMMAND 0x7402`（带 500ms 防卡死超时）原子切换 Windows 桌面全部图标与文件夹显隐（与系统桌面右键菜单状态完全同步、零 DLL 注入）；同步接入「设置 → 应用与场景 → + 系统指令」可固定青蓝渐变矢量图标到程序坞单击切换，并支持在全部应用启动台直接搜索「显隐桌面图标 / 桌面图标 / 壁纸」一键触发。

- **`v0.35.3`（托盘任务图标 1:1 等大对齐主图标、移除平铺无数字箭头并入 Dock 右键菜单、新增图标悬停圆角背景框开关且默认关闭）**：① **托盘任务图标真正 1:1 缩放并可与主图标完全等大**：将「托盘任务图标大小」上限改为动态跟随主图标尺寸（最高 `128px`）并新增一键「与主图标同大」按钮；竖向模式 `24–36px` 保持紧凑双行叠排（单槽最高 `34px` 且收紧至 `1px` 内边距更清晰），滑块拉过 `36px` 自动展开单行大图并支持直达主图标同大（`data-tray-full-size="on"` 时采用与左侧主图标一致的占位、投影、悬浮波浪缩放与统一图标形状），同时托盘浮窗继续保留竖排开关列表；② **移除平铺模式下没有数字的孤立 `⌃` 箭头并入 Dock 右键菜单**：平铺模式下当可见托盘图标无溢出时彻底取消空白 `⌃` 圆圈按钮，并在程序坞空白处右键菜单与托盘图标右键菜单新增「后台托盘管理（已收起 N 个）…」，随时一键呼出托盘开关浮窗；③ **新增「图标悬停圆角背景框」开关（默认关闭）**：在「设置 → 图标与标签」新增 `iconHoverBgToggle`，将液态玻璃、亚克力、经典玻璃与托盘图标悬停时背后的半透明圆角方形高光框改为可选开启，默认悬停圆形及异形图标四角纯净无框。

- **`v0.35.2`（系统托盘图标大小自定义、雷神加速器等国产应用多源图标识别去重、托盘浮窗顶栏与双行悬停标签重叠修复）**：① **新增「托盘图标大小」实时调节（`24px–56px`，默认 `36px`）**：在「设置 → 模块与启动台 → 托盘按钮排列方式」下方新增独立滑块并实时联动 Dock 宽度；横向单行托盘图标支持直接放大至 `56px`（轻松点击），并随尺寸自适应调整内联数量上限（`≤38px` 显示 8 个、`40–46px` 显示 6 个、`≥48px` 显示 5 个，其余自动收纳进 `+N`）确保右侧 `+N` 与时钟完整不裁切；竖向双行叠排槽位等比缩放并严格齐平主图标高度，保持上下玻璃留白；② **修复雷神加速器等应用托盘图标缺失（仅显示首字）与重复项问题**：在 `win_windows.rs` 与 `win_tray_proxy.rs` 建立统一品牌别名组 `tray_alias_group`（覆盖雷神加速器、火绒安全、微信输入法、UU 加速器/远程、迅雷、向日葵、ToDesk、CrossDesk、百度/阿里/夸克网盘、Sunshine、Lossless Scaling、Everything 等，并严格隔离微信与微信输入法），同步升级运行中进程名候选、开始菜单 `.lnk` 图标兜底提取与前端 `resolveLocalTrayIcon` 同组/文件名兜底匹配，消除白字占位与重复托盘项；③ **修复两处实机托盘界面重叠**：放宽「更多托盘」浮窗宽度并优化标题弹性截断，彻底解决 5 个操作按钮同时显示时数量角标压住布局切换按钮的问题；将 `.dock-item:hover > .dock-label` 严格约束为直接子代选择器并拉大双行叠排标签上浮留白，彻底解决竖向双行悬停时上下两项标签同时弹出重叠的问题。

- **`v0.35.1`（全界面统一毛玻璃皮肤体系、设置页侧边栏/顶栏一键切换与深度减负、系统托盘多布局与逐应用 Dock 显示开关、实时壁纸染色与动态壁纸取色修复）**：① **全表面统一视觉体系**：将 Dock 底座、分段浮岛、时间方块、托盘浮窗、所有状态浮层、底部提示胶囊与设置窗口统一接入同一套玻璃材质（经典 / 亚克力 / 液态折射）、比例圆角、6 套渐变纹理（极光 / 落日 / 深海 / 赛博 / 暖白纸感 / 自定义双色）及实时壁纸染色令牌，同步消除实时预览舞台硬编码紫光与浅色滑块暗轨违和感；② **设置页「左侧竖排侧边栏 ↔ 顶部横排导航」自由切换与全面减负**：标题栏新增 `[横排 | 竖排]` 一键分段切换（默认清爽左侧竖排侧边栏 + 自适应单/双栏内容区，同时修复 6 项分类矢量图标缺失、暗色激活态紫偏与下拉框左缘不齐）；默认隐藏 Dock 上的设置齿轮图标（改为右键程序坞任意位置直达设置，可随时开关恢复），6 个设置页移除重复项、以极简分隔线取代套娃卡片并折叠高阶配置（搜索自动展开）；③ **系统托盘悬浮玻璃升级 + 逐应用「在 Dock 栏上显示」独立开关**：支持横向单行玻璃胶囊、竖向双行微列叠排/开关列表、紧凑 4 列宫格三种布局自由切换，在折叠收纳与平铺模式下均可对任意后台托盘应用单独开关是否直显到 Dock 栏（托盘浮窗竖排列表、右键菜单与设置页三端实时联动）；④ **实时壁纸取色与玻璃染色修复**：修正染色错误铺在外部 `#dock` 容器导致圆角胶囊外围出现深色大矩形框的 Bug（精准约束至 `.dock::before` 与 `.dock-island-pill`）；升级 Rust 端三层零注入取色链路，支持直接捕获 `Progman` / `WorkerW` 动态壁纸实时画面（含 90ms 卡死防抖与黑帧过滤）、动态壁纸软件预览图回退、无后缀 `TranscodedWallpaper` 魔数解码以及暗调自然壁纸低明度保真取色。

- **`v0.35.0`（五大体验与底层升级：安全试玩模式与崩溃看门狗守护、壁纸实时取色自适应玻璃皮肤、顶部拖拽自动张开灵动岛文件托盘、悬停多窗口实时画面缩略图预览、Rust 按需订阅引擎与全界面纯净品牌焕新）**：① **安全试玩模式（`--try`）与独立崩溃看门狗守护（`win_watchdog.rs`）**：支持携带 `--try` / `--safe-try` 零风险试玩（禁止写入开机自启与右键菜单，界面顶部弹出可一键「退出并还原」胶囊条）；开启任务栏联动隐藏/透明、顶部状态栏或安全试玩时自动启动极轻量无窗守护进程（内核态 `OpenProcess(PROCESS_SYNCHRONIZE)` + `WaitForSingleObject`），即使遇到异常闪退或任务管理器强杀也能毫秒级自动恢复 Windows 原生任务栏与工作区；② **壁纸实时取色自适应玻璃皮肤（默认关闭）**：监听顶层 `WM_SETTINGCHANGE`（`SPI_SETDESKWALLPAPER`）与解锁事件，新增零解码壁纸文件签名比对与柔和双层玻璃染色叠加，切换 Windows 壁纸时自动同步 Dock 与分段玻璃岛的主色调与边框微光；③ **顶部拖拽自动张开灵动岛文件托盘（Drop Notch）**：内置 `TopNotchDragDetector` 状态机精准区分桌面文件拖拽与常规标题栏拖动，拖文件至屏幕顶部中央时灵动岛自动张开虚线发光接收托盘，松手直接存入暂存架并弹出「打开暂存架 / 打包 ZIP / 复制路径」快捷芯片；④ **悬停多窗口实时画面缩略图预览升级（LIVE）**：新增单次批量抓取最多 8 窗的高清 `320×200` 接口 `cmd_capture_window_thumbnails_batch`，独立预览浮窗支持 `0.9s` 无闪烁实时刷新（带翠绿 `LIVE` 徽标、隐藏即停）、中键卡片直关窗口、滚轮横滑与方向键切换；⑤ **Rust 无锁按需订阅引擎（`providers.rs`）与界面纯净命名**：通过 `AtomicU32` 位掩码注册表按当前开启功能精准启停 10 大后台数据引擎（未订阅模块零轮询、0% 待机开销），并在设置页「位置与行为」实时展示运行/事件/休眠状态与采样计数；同步清理全站界面与文档中的第三方对标文案并加入自动化回归守护。

- **`v0.34.1`（底层性能、真事件驱动与模块化架构重构：零 `.lock().unwrap()`、Win32 事件驱动剪贴板、自适应监控休眠、通知/OTP 单生产者广播、前端 rAF 批处理与巨型文件拆分）**：① **防毒锁雪崩加固**：引入 `MutexExt::lock_ok()` 并替换全仓 76 处非测试 `.lock().unwrap()`，彻底消除 `panic = "abort"` 模式下的连锁崩溃风险；② **真 Win32 事件驱动剪贴板**：在 `win_clipboard.rs` 实现 `HWND_MESSAGE` + `AddClipboardFormatListener` + `WM_CLIPBOARDUPDATE` 系统事件监听与退出释放，彻底移除主监控循环内的 400ms 剪贴板轮询；③ **自适应监控休眠与通知/OTP 单生产者合并**：`win_monitor.rs` 引入 `compute_monitor_sleep_ms()`（暂停/隐藏 `400ms`、交互活跃 `45ms`、桌面静止 `140ms`），通知与 OTP 探测改由 `spawn_blocking` + 未授权 60s 退避 + 有界 FIFO `BoundedSeenIds` 统一读取并双广播 `dock:notifications-sync` 与 `dock:notification-arrived`，全屏游戏期间自动跳过且静默前端非关键定时器；④ **分段玻璃岛 rAF 批处理**：新增 `scheduleSyncDockIslandsBackdrop` 与 `< 0.5px` 几何 diff 缓存，消除高刷鼠标（500Hz–1000Hz）移动导致的同步布局回流；⑤ **巨型文件高内聚模块化拆分**：`lib.rs` 抽离 `cmd_glass_ui.rs`、`cmd_productivity.rs`、`cmd_system_tools.rs` 三个零平台分支异步命令模块（精简 30%）；`styles.css` 拆出 `overlays.css`（精简 47%）；`app.js` 拆出 `windhawk-ui.js`、`glass-start-menu.js`、`clipboard-ui.js` 三个独立 UMD 控制器（精简 664 行）。

- **`v0.34.0`（模块化灵动岛统一事件中枢 + 五大生产力与视觉大升级：分段玻璃浮岛形态、截图/下载零轮询飞入灵动岛、通知验证码自动提取、玻璃 `Alt+Tab` 切换器、剪贴板 2.0 色块/二维码/离线 OCR）**：① **统一事件中枢与高内聚模块化架构**：新建 `island-hub.js`（优先级状态机：`OTP > 截图/下载飞入 > 提示/音量 > 媒体`，支持悬停保活与全屏游戏/演示护盾自动静默）、`otp-parser.js`、`qr-code.js`、`dock-islands.js`、`alt-tab-switcher.js`、`v034-controller.js` 6 个独立前端模块与 `win_downloads.rs`、`win_ocr.rs`、`win_switcher.rs` 3 个零注入 Rust 后端模块，全仓维持 0 同步 `#[tauri::command]`；② **分段玻璃浮岛 Dock 形态（可选，默认仍保持原有单条悬浮胶囊）**：在「外观与皮肤 → 底座形态结构」新增 `分段玻璃浮岛`，自动将固定应用、运行中应用、内置模块、系统与托盘、时钟切分为多座独立呼吸毛玻璃岛并完整继承深浅色/液态/亚克力/纹理皮肤；③ **截图与下载零轮询飞入灵动岛**：采用 Win32 `ReadDirectoryChangesW` + `OVERLAPPED` 内核异步挂起（空闲 0% CPU）自动过滤 `.crdownload`/`.part`/`.tmp` 临时文件，下载完成或截屏瞬间弹入灵动岛卡片（支持一键打开、定位、离线识字、存桌面或加入暂存架）；④ **通知验证码自动捕获（OTP Auto-Copy）**：中英文短信/微信/邮件 4–8 位验证码与 Steam/AWS 动态码智能识别，严格过滤年份/金额/尾号/手机号/版本号防误报，高优弹至灵动岛一键复制；⑤ **玻璃质感 `Alt+Tab` 窗口切换器（默认关闭）**：沿用当前 Dock 玻璃皮肤与实时窗口缩略图，支持松开 `Alt` 极速切窗、直接打字模糊筛选、`1–9` 直达与 `Delete`/`Ctrl+W` 关窗，全屏游戏自动静默；⑥ **剪贴板历史 2.0 升级**：内置 CSS 色块芯片预览（`#HEX`/`rgb`/`hsl`/`oklch`）、零依赖纯 JS ISO 离线二维码生成，以及基于 `Windows.Media.Ocr::OcrEngine`（MTA COM + 有界超时）的零联网纯内存图片离线 OCR 识字，并将操作栏统一为 14px 单色线性 SVG 图标。

- **`v0.33.3`（内置多节点 GitHub 国内加速更新通道，无梯子也能顺畅检查更新并高速一键升级，全程强制 SHA-256 校验）**：① **多节点自动加速与智能容错（`win_updater.rs`）**：内置 `gh-proxy.com`、`gh-proxy.org`、`hk.gh-proxy.com`、`ghproxy.net` 四条实测加速节点，同时覆盖「检查最新版本」与「下载安装/便携包」全链路；默认启用「智能加速（直连超时 3.5s 自动切换国内镜像）」，若遇公共节点 API 限流（HTTP 403）则自动切入 `cdn.jsdelivr.net` / `fastly.jsdelivr.net` 无速率限制版本发现并二次核验目标版本 `SHA256SUMS.txt` 已正式发布；② **不降级的安全边界**：原始下载地址仍强制限定官方仓库 Release 链接，下载任一镜像超时、断流或 SHA-256 不匹配会自动删除临时文件并切换下一节点重试，安装前必须通过 FIPS 180-4 SHA-256 与便携版 PE 头校验；支持填写自定义 HTTPS 反代前缀并严格拦截 `http://` 与内网/回环 SSRF 地址；③ **双入口更新通道选择**：在「设置 → 位置与行为 → 软件更新 GitHub 加速通道」与更新弹窗内提供 `智能加速（默认） / 国内镜像优先 / 仅直连 GitHub / 自定义加速前缀` 4 档实时双向联动选择，并在更新弹窗与进度条展示当前命中的加速节点。

- **`v0.33.2`（内置 Windows 11 原生开始菜单与通知/日历中心 Windhawk Styler 玻璃配置引擎，零注入、实时同步 Dock 皮肤且默认关闭）**：① **实时 Dock 皮肤 → Windhawk 玻璃配置生成器（`windhawk-styler.js`）**：位于「设置 → 外观与皮肤」，将当前程序坞的深/浅色、经典/亚克力/液态玻璃、纹理、模糊度、透明度、圆角、高光描边与强调色实时翻译为 Windhawk 官方 **YAML 文本模式（Textual mode）** 与 **JSON 高级模式**配置，提供「自动沿用当前 Dock 皮肤 / 液态玻璃高光 / 极简透明磨砂 / 厚重亚克力磨砂」4 档风格；② **全量覆盖 Win11 24H2/25H2 新版原生界面**：完整适配 `windows-11-start-menu-styler`（新版单页与经典开始菜单 `Border#AcrylicBorder` / `AcrylicOverlay` / 搜索栏 / 分类卡片 / 悬停高光 / 阴影清理）与 `windows-11-notification-center-styler`（原生通知中心 `Grid#NotificationCenterGrid`、农历日历 `Grid#CalendarCenterGrid`、专注计时栏 `FocusGrid`、控制中心与右键菜单）；③ **零注入本机检测、安全备份直写与一键还原（`win_windhawk.rs`）**：全部 4 项命令均为 `async fn` + `spawn_blocking` 且严格白名单校验 Mod 与键名，自动检测本机 Windhawk 及两大 Mod 安装状态，首次写入前自动备份原注册表配置并在写入后刷新 `SettingsChangeTime` 触发热重载，关闭开关或点击「恢复原配置」即可还原；普通权限下自动复制 YAML 引导粘贴，并附直达 Windhawk 与 Mod 页面入口及本地配置文件导出；④ **CI 稳定性加固**：修复 `tests/settings-ui.cjs` 在 1024px 环境下托盘弹窗重置锚点对齐的偶发抖动。

- **`v0.33.1`（彻底根治 Windows 开机自启偶发「`Lume Dock (未响应)`」深层 ABBA 死锁与登录壳层抢跑）**：① **消灭 `tray_controls` 与快捷键锁 ABBA 死锁**：`TrayControls` 派生 `Clone`，`apply_tray_language` 与 `sync_tray_checks` 克隆句柄后立刻离锁再以非阻塞 `app.run_on_main_thread(...)` 更新托盘菜单（避免工作线程持锁调 `set_checked()` 阻塞等主线程、同时主线程等同一把锁互锁）；同步修复所有快捷键先离锁再 `unregister`；② **全仓 0 同步 `#[tauri::command]` 架构**：将剩余全部 39 个同步命令统一迁入 `async fn`（涉 Win32/热键/窗口布局的统一入 `spawn_blocking`），杜绝任何指令在 WebView2 `WebMessageReceived` 回调内阻塞或重入死锁；③ **后台监控零主线程阻塞**：在 `win_monitor.rs` 引入 `HWND_CACHE` 与直连内核的 `is_window_visible_fast()`（`IsWindowVisible` 零主线程往返），并将 `apply_window_z_order` 与 `hide_sync_non_blocking` 全部改为非阻塞主线程派发；④ **开机登录壳层就绪保护**：新增 `wait_for_explorer_shell_ready()`（日常启动 `<1ms` 零延迟；开机冷启时等待 `Shell_TrayWnd` 创建且响应 `WM_NULL` 最多 8 秒再建窗）、计划任务 XML 增加 `<Delay>PT3S</Delay>` 登录缓冲、已匹配任务跳过重复 `schtasks /Create` 并将前端自启同步延后 3.5 秒。

- **`v0.33.0`（新增 4 项可选系统界面玻璃与透明质感开关：玻璃通知、玻璃开始菜单、透明顶部状态栏、透明 Windows 任务栏，默认全部关闭、零入侵且实时沿用 Dock 皮肤）**：① **通知玻璃质感（`glassNotifications`，默认关闭）**：基于 Windows 官方 WinRT `UserNotificationListener`（`async fn` + `spawn_blocking` + MTA COM + 有界超时 `wait_winrt_info` 零死锁）打造独立右上角玻璃通知浮窗（`notifications.html`），完整沿用当前 Dock 的深/浅色、经典/亚克力/液态玻璃、全部 6 种纹理、圆角/模糊/透明度/强调色，自动避开顶部状态栏与顶/右侧程序坞，支持悬停暂停、通知中心抽屉、清空/单条清除、测试预览、隐私权限引导、全屏游戏/演示模式自动静默与非卡片区像素级穿透；② **开始菜单玻璃质感（`glassStartMenu`，默认关闭）**：零 DLL 注入的自绘玻璃开始菜单，实时同步 Dock 皮肤与四向停靠定位，开启后在程序坞左侧新增 `⊞` 入口并接管顶部状态栏 `⊞` 左键（右键仍呼出原生系统菜单），内置实时搜索、6 列固定应用网格、2 列最近使用、常用文件夹胶囊、当前用户名与带二次点击确认保护的锁屏/睡眠/重启/关机电源栏；③ **双透明状态栏开关（默认均关闭）**：在「设置 → 外观与皮肤 → 系统界面玻璃与透明质感」新增 **透明顶部状态栏**（`topBarTransparent`，兼容经典通栏与悬浮分段）与 **透明 Windows 任务栏**（与「原生任务栏外观：全透明」双向联动）。

- **`v0.32.13`（「全部应用」启动台新增标准 / 紧凑 / 多列列表三档视图密度切换，单屏空间利用率最高提升近 3 倍）**：① **启动台顶部一键三档视图切换（自动持久化并同步设置页）**：在「全部应用」右上角新增 `标准 | 紧凑 | 列表` 玻璃分段切换器（同步支持「设置 → 模块与启动台 → 启动台视图密度」与中英文双语）；② **紧凑网格模式（Compact）**：收紧顶部搜索与工具栏留白，卡片最小宽 `76px`、行高 `80px`、图标 `32px`、悬浮角标缩小为 `18×18px` 并采用内描边焦点框防裁切，同尺寸面板单屏容量由约 19 项跃升至 55 项（近 3 倍），全屏启动台下也自动按比例加密行列；③ **多列列表模式（List）**：`36px` 横向紧凑行（`22px` 图标 + 单行省略名称），悬停/聚焦时右侧 `⋯ / ✕ / ☆` 居中排布并自动避让长名称，全屏模式下自动转为满屏多列虚拟滚动列表，快速浏览 300+ 应用零翻页摩擦。

- **`v0.32.12`（彻底根治开机自启 / 冷启动「`Lume Dock (未响应)`」白框幽灵窗口与主 UI 线程死锁）**：① **消除开机登录瞬间 STA 主 UI 线程 WinRT 死锁**：将每次启动立刻触发的 `cmd_set_media_enabled` 与 `cmd_control_media` 改为 `async fn` + `spawn_blocking` 后台执行，并在 `win_shell.rs` 用带硬超时（1.0–1.2s）与主动 `Cancel()` 的 `wait_winrt_info()` 彻底替换全部 7 处无超时 `WaitForSingleObject(INFINITE)` 的 WinRT `.get()` 调用，同时在独立线程启用 `COINIT_MULTITHREADED`（MTA）与单飞守卫 `MEDIA_IN_FLIGHT`，杜绝开机系统媒体代理未就绪时把主消息泵永久卡死；② **消除 WebView2 `WebMessageReceived` 回调内重入 `set_zoom(1.0)` / `SetWindowPos` COM 卡死风险**：新增异步事件循环派发的 `schedule_zoom_reset()` 替代所有直接 `.set_zoom(1.0)` 调用，并将 `cmd_set_layout`、`cmd_set_height`（同时将 `is_visible()` 移出互斥锁外杜绝 ABBA 互锁）、`cmd_set_popover_open`、`cmd_set_window_backdrop` 全部改为 `async fn`；③ **全面清扫主线程阻塞命令**：将 `cmd_taskbar_status`（`SHAppBarMessage` 同步发消息到任务栏）、`cmd_get_default_targets`、`cmd_integration_status`、`cmd_set_desktop_integration`、`cmd_set_login_item`、`cmd_adjust_volume`（CoreAudio COM）、`cmd_run_health_check`、`cmd_get_diagnostics`、`cmd_detect_legacy_config`、`cmd_migrate_legacy_config`、`cmd_open_recycle_bin`、`cmd_trash_files`、`cmd_copy_clipboard_image`、`cmd_sample_cursor_pixel`、`cmd_set_keep_awake` 全部迁入 `async fn` + `spawn_blocking`，确保主 UI 线程在冷启动与日常使用中零阻塞。

- **`v0.32.11`（根治新用户首次启动「选风格」向导无响应死锁 + 彻底修复托盘移位乱跳串应用与空框/EVR白框）**：① **修复新用户首次启动卡在「1. 选桌搭风格」无响应**：自 `v0.32.5` 紧贴休眠窗口上线后，首次启动 900ms 在主 Dock 窗口弹出的 30 秒桌搭向导未先扩容主窗口且 `dialog[open]` 未纳入命中热区，导致弹窗本身被底层设成鼠标穿透而背后 Dock 又被模态锁死（重装/重启必现）；现新增主窗口全站 `<dialog>` 统一自动扩容/退出恢复托管与 `dialog[open]` 点击热区上报、支持 `Esc` / 点外部安全关闭并持久化完成标记、向导自动悬浮于真实 Dock 上方零遮挡实时预览风格，同步修复主题广场/添加入口/更新提示等主窗口弹窗；② **根治 Dock 系统托盘点击乱跳别的应用（`CrossDesk` → `Everything`、`Filee` → `微信输入法`、`Lossless Scaling` → `火绒安全`）**：将托盘节点标识由位置下标 `dock-tray-${idx}` 改为稳定的 `target|pid|name` 唯一键并纳入 `dock-patch.js` 增量签名，彻底消除托盘软件退出左移复用旧 DOM 下标导致的错位，同时收紧 `win_tray_proxy` 模糊匹配的词边界/字符数阈值并阻断「微信输入法」误配「微信」；③ **修复点雷神加速器弹半透明空框、点 `Lossless Scaling` 弹 `EVR Fullscreen Window` 白框**：托盘唤起顺序调整为「已开窗聚焦（兼容多进程）→ 官方热键/协议 → 官方单实例原地 IPC 唤起 → 静默零跳 UIA → 底层隐窗直显兜底」，并在隐窗筛选中严格过滤 `EVR Fullscreen Window`、`VideoRenderer`、`D3DWindow`、`DXGI`、`BorderWnd`、`HaloWnd` 与透明分层窗（`WS_EX_LAYERED` 且 `alpha < 20`）；同时移除 Dock 托盘图标多余原生 `title`，消除悬停黑+白双重 Tooltip。

- **`v0.32.10`（Dock 系统托盘 100% 零跳转原地直唤 + 极简可拖拽锚定「更多托盘」宫格浮窗）**：① **彻底根治点击 Dock 托盘图标跳去系统任务栏 / 弹原生 5×3 溢出框**：修复因传入 `entry.pid` 导致所有单实例托盘软件被误判为多开账号（`specific_account_req = true`）进而短路零跳转直唤路径的根因，重构唤醒顺序为「已开窗聚焦 → 官方热键/协议 → Win32 隐窗直显（兼容 `WS_EX_TOOLWINDOW` 与管理员模式直放行）→ 全量安全单实例原地 IPC 直唤（覆盖 `CrossDesk` / `Everything` / `ToDesk` / `Clash` / `Argus Monitor` 等并严格排除多窗浏览器与编辑器）→ 零光标移动隐藏态 UIA `InvokePattern`（补齐 `ArgusMonitor`/`CrossDesk` 驼峰拆词匹配）」；普通左键与右键彻底不再瞬移光标或展开系统原生溢出框，仅当用户右键菜单主动选择「呼出原软件托盘菜单」时才触达原托盘，同时消除前端失败二次重调；② **重构「更多托盘（`+N`）」浮窗**：修复写死 `right: 18px` 导致浮窗飘到屏幕最右下角盖住桌面组件的问题，改为精准锚定在 `+N` 按钮正上方（四向停靠自适应 + 渲染后复校坐标与 Win32 点击热区 + 清理残留 tooltip）；按住顶栏可自由拖拽调整位置并持久化记忆（双击顶栏或点 `↺` 一键归位）；从 `+N` 打开时仅显示折叠的其余溢出项（零重复 Dock 已有 8 个图标），砍掉冗长副标题与厚重底栏，瘦身为极简 22px 顶栏 + 无边框 4 列 26px 图标宫格。

- **`v0.32.9`（免提权原生任务栏 UIA 代理唤醒管理员游戏窗口 + 可选一键管理员重启与高权限静默开机自启）**：① **普通权限优先借道原生任务栏 UIA 代理唤醒高权限窗口**：针对《燕云十六声》等以管理员权限运行、受 Windows UIPI 隔离且未驻留系统托盘的游戏与系统工具，在直连 `focus_hwnd` 被拦截后优先通过官方 `IUIAutomationInvokePattern` 扫描主/副屏任务栏（兼容 Windows 11 XAML `Appid:` 按钮与 Windows 10 `MSTaskListWClass`，自动剥离中英文运行窗数量后缀、区分同名 `launcher.exe`、支持多窗缩略图条目命中并兼容全隐藏任务栏零闪烁唤醒），实现免 UAC 直接切出与前台点击最小化；② **设置页新增「管理员权限模式」与「高权限静默开机自启」**：在「设置 → 位置与行为」新增当前运行权限状态徽章（`普通权限` / `管理员运行中`）、一键「以管理员身份重启」（采用 `--relaunch-wait-pid` 内核态等待旧进程释放单实例锁，杜绝重开竞态，取消 UAC 原样保留）以及「开机以管理员权限静默自启（免弹 UAC）」开关（生成标准 UTF-16LE Task Scheduler 1.2 XML：`HighestAvailable`、不限电池与 `PT0S` 无时长上限，仅手动开关时经一次 UAC 授权，开机与后台冷启动绝不弹盾牌）。

- **`v0.32.8`（根治打开新应用及调节模块位置/大小/圆角时 Dock 抽搐乱跳与闪屏）**：① **无状态视口比例取代滞后测宽反馈回路**：将视口比例计算由容易受 `wry` 异步 `SWP_ASYNCWINDOWPOS` 延迟触发滚雪球正反馈的 `appliedSpan / window.innerWidth`，改为严格无状态恒等式 `window.devicePixelRatio / scaleFactor`，并增加单调序号 `layoutRequestSeq` 丢弃乱序回包与 `280ms` 静置溢出复核，彻底杜绝打开其他应用（新增运行中图标）或拖动滑块时 Dock 瞬间拉爆跳向屏幕左下角浮空再弹回；② **修复悬浮时钟 60Hz 左右横跳**：`positionFloatClock()` 改为基于未偏移的自然居中 Dock 宽度计算 `.is-crowded-float`，调节时间方块圆角/大小/间距不再逐帧来回跳动；③ **消除跨窗双发与模块切换双倍计宽**：主 Dock 窗作为唯一权威布局上报源，`syncSharedState()` 在即将 `renderDock()` 时延后合并一次原子上报；④ **按需锁定缩放与 `SWP_NOCOPYBITS`**：每个 Dock 窗仅在首次布局与跨屏 DPI 切换时锁定 `set_zoom(1.0)`，小幅增宽/滑块拖动不再携带 `SWP_NOCOPYBITS` 清空上一帧 DWM 画面。

- **`v0.32.7`（新增「自动展开显示全部图标（不滚动）」开关 + 彻底根治 WebView2 缩放/DPI 偏差引起的误滚动）**：① **新增全量自动展开选项（默认开启）**：在「设置 → 图标与标签 → 程序坞与图标尺寸」新增「自动展开显示全部图标（不滚动）」开关，开启后只要总长度不超过屏幕工作区（`work_area - 16`）即按实际内容自动拉长 Dock 全部显示且保持紧贴胶囊的窄截图边界；关闭后严格按「最大宽度（%）」限制并允许滚轮滑动，拉动宽度滑块即时生效；② **锁定 WebView2 100% 缩放 + 真实视口比例自愈**：显式禁用 Dock 缩放热键并在启动/布局同步/跨屏 DPI 切换时调用 `set_zoom(1.0)` 清除历史残留缩放；`cmd_set_layout` 回传真实落地的 `appliedSpan / maxAllowedSpan`，前端实时复核 `appliedSpan / window.innerWidth` 与 `dockRow.scrollWidth` 并在系统文字缩放或跨屏 DPI 偏差下自动拉齐、退出滚动态自动归零 `scrollLeft / scrollTop`，彻底解决「拉满 100% 宽度仍然要滚动且末尾时钟看不全」的问题。

- **`v0.32.6`（内置模块自动扩展 Dock 保留空间：默认 56% 宽度下开启托盘与时钟也不再被裁）**：前端实时测量已开启的内置扩展模块占宽（内置系统托盘条/分隔线、内置与悬浮时钟、Dock 实时仪表盘、文件暂存架、可移动磁盘）并通过 `dockModuleSpan` 上报给 Rust/Electron 布局引擎；横/竖屏 `compute_dock_bounds` 在用户设定的应用区「最大宽度（`dockWidth`）」基础上自动叠加模块预留空间（并严格钳制在屏幕工作区 `-16 DIP` 内），既保证所有内置模块完整显示、左右留白对称，又保持静息原生窗口紧贴可见 Dock 胶囊本体不留多余截图透明框；关闭模块后自动回缩。

- **`v0.32.5`（修复紧致窗口下右侧内置时钟/托盘边缘裁剪与左右不对称）**：① **消除精简动效下的布局过渡误测**：将 `@media (prefers-reduced-motion: reduce)` 的 `transition-duration` 改为 `0s`（此前 `.01ms` 在 Windows 关闭系统动画时会触发 `width` / `padding` 假过渡，导致刚启动测量 `measureRestingDockSpan()` 读到旧默认尺寸、把原生窗口缩窄并裁掉右侧带秒时钟的一半）；② **移除窄窗口 `<= 760px` 强压 `gap: 2px` 规则**：防止托盘加载前窗口较窄时低估图标间距；③ **亚像素精确测宽 + DPI 整像素对齐 + 自愈重测**：`measureRestingDockSpan()` 与 `dock-motion.js` 均改用亚像素 CSS 宽度及静息首尾 `getBoundingClientRect()` 交叉校验（过滤隐藏项、实测 `.dock-clock-btn`），预留 `+12 DIP` 并按 8 的倍数向上对齐（100%/125%/150%/175%/200% DPI 均为整物理像素），同步补齐 `onResized` / `fonts.ready` / `dockClockFontSize` / 启动台关闭与横竖轴切换时的尺寸校核，保证左右玻璃留白完全对称、绝不误触发横向滚动裁剪。

- **`v0.32.4`（系统托盘唤醒专项修复：彻底根治 Win11 原生 5×3 溢出浮层错位弹出、卡死与半透明幽灵残影）**：① **优先静默单实例唤起 + 隐藏态 UIA 静默 `Invoke`**：针对 `Everything`、`ToDesk`、`AnyDesk`、`RustDesk`、`向日葵`、`Clash`、`Snipaste`、`PixPin`、`Discord`、`Spotify`、`uTools`、`Listary` 等已知非管理员单实例托盘软件，在走原生溢出浮层之前直接静默唤起主窗口（约 `60ms`，零系统弹窗；严格避开管理员程序 `HoYoPlay` 及多开 `QQ/TIM`，绝不弹 UAC）；必须走 UIA 通道的提权软件也会先对隐藏态 `TopLevelWindowForOverflowXamlIsland` 直接调用 `InvokePattern`；② **RAII 暂停隐藏任务栏守卫 + 4 步强力关闭 + 孤儿残影自动清扫**：在托盘唤醒期间暂停后台 350ms `enforce_full_hide` 守卫以防中途隐藏 `Shell_TrayWnd` 冻僵 Win11 XAML 淡出动画；无论唤醒成功或失败均在隐藏 `Shell_TrayWnd` 之前按「仅前台发 Esc（绝不误关已唤醒软件）→ `WM_CANCELMODE`/`WM_ACTIVATE` → UIA 折回箭头 → `SW_HIDE` 兜底」4 步彻底关闭溢出浮层并把焦点交回应用窗口；隐藏任务栏守卫同步新增失焦孤儿溢出弹窗自动清扫（保留主动打开的溢出窗与 `#32768` 右键菜单）。

- **`v0.32.3`（紧致程序坞原生窗口边界 + 独立悬停预览覆盖层：截图识别选区缩小 85%+ 且彻底零闪动）**：① **空闲态原生窗口紧贴可见 Dock 本体**：取消常驻 540px 透明预览留白，按无缩放静态图标实际占宽（自动计入独立悬浮时钟）、动态侧留白 `--dock-side-pad`（关闭波浪放大时仅保留阴影留白）以及当前图标大小/放大倍率/标签/状态条可见状态动态收紧原生窗口 `GetWindowRect`，使微信/QQ/PixPin/Snipaste 等截图工具识别框面积直降 **82%–88%**，不再覆盖上方桌面与右侧便签组件，仅在打开启动台、文件夹栈、分组或状态面板时按需临时展开；② **独立超轻量悬停窗口预览覆盖层 (`preview.html`)**：将运行中应用的缩略图悬停预览抽离为独立无焦点覆盖窗口（后台线程初始化防 WebView2 COM 死锁），空闲时完全 `SW_HIDE`（截图工具零可见），悬停时精准贴附图标弹出且支持缩略图缓存/置顶/透明度/四分屏/平铺/新建/关闭，主 Dock 窗口全程零 resize、零 DWM 闪动。

- **`v0.32.2`（全链路原生图标提取引擎升级：彻底解决大批应用/游戏图标变成同一张默认方块的问题）**：① **独立 STA 专用线程池 + 5 级原生图标提取管线**：彻底隔离 Tokio/WinRT MTA 线程导致的 `IShellItemImageFactory` 偶发失败（`RPC_E_CHANGED_MODE`），并将负缓存改为 15 秒短期 TTL（前端启动台同步取消 `null` 永久负缓存、并发升至 8）；针对 **Steam / Epic / Ubisoft `.url` 游戏快捷方式**直接解析 `IconFile`/`IconIndex` 读取真实游戏图标，针对 **`.lnk` 快捷方式**优先读取 `IShellLinkW::GetIconLocation`（保留 Edge/Chrome PWA、游戏启动器与绿色软件独立图标）并回退真实目标 `.exe`，针对 **微软商店 / UWP / MSIX 应用**增加去 `SIIGBF_ICONONLY` 与 64px 回退避免白块/失败，最后补齐 `PrivateExtractIconsW` / `ExtractIconExW` / `SHGetFileInfoW` 多级兜底、PARGB 反预乘防黑边与老 24-bit `HICON` 蒙版透明还原；② **补齐导入弹窗与设置页分组真实图标加载 + 12 色首字圆角徽标兜底**：修复「导入桌面快捷方式」弹窗未异步加载真实图标导致满屏相同方块的问题，设置页「应用管理」同步复用缓存并水合分组 2×2 小图标；极端无原生图标入口改按应用名生成 12 套渐变配色首字圆角徽标（文件夹/脚本自动配对应图标），彻底告别成排相同的 `generic.png`。

- **`v0.32.1`（启动台开合防闪动形变 + 第三方文件管理器 Arke 精准定位专项修复）**：① **彻底消除启动台点击外部关闭/打开的 1 帧闪动与形变**：将收起时的 `cmd_set_layout` + `cmd_set_height` 合并为单次原子窗口收缩，隐藏 Dock 期间保持 WebView2 透明帧直至新尺寸合成就绪再柔和淡入（彻底消除 `SWP_NOCOPYBITS` 42ms 闪白/跳动），并把收起动画升级为居中对称、沿直线飞向 Dock 启动台图标的纯 GPU 缩放曲线（`cubic-bezier(.22, 1, .36, 1)`，无偏心扭曲与模糊卡顿）；② **全面适配 Arke 等第三方文件管理器 & 修复带空格路径定位失败**：新增注册表默认文件夹处理器识别（覆盖 `HKCU/HKCR` `Folder`/`Directory` 动词及自定义 `DelegateExecute`），已运行 **Arke** 时直连官方 `--api` 接口直达准确目录并高亮目标文件，冷启动或使用 **Files / OneCommander / Total Commander** 等第三方管理器时直接走系统目录动词打开，彻底消除“先弹原生 Explorer 再闪切 Arke、跳进错目录”；原生资源管理器路径升级为官方 Win32 `SHOpenFolderAndSelectItems`（兼容 Directory Opus 钩子与窗口复用），兜底命令行改用 `CommandExt::raw_arg` 严格转义 `/select,"<path>"` 根治带空格路径失效。

- **`v0.32.0`（macOS 启动台丝滑缩放收拢 + 时钟 2.0 单行秒数与 7+1 字体 + 纯 Win32 耳机/音箱秒切 + 极光律动光带 / 录屏护盾 + 副屏顶栏瘦身与一键工作区场景大版本）**：① **丝滑微交互 & 时钟小方块 2.0**：根治点击启动台窗口外 / `Escape` / 启动应用时连续多次原生 `resize` 引起的闪烁变形，改为以 Dock 启动台图标为圆心的 `185ms` 双向缩放收拢并在动画及合成帧结束后一次性原子收缩窗口，同步补齐文件夹堆叠与分组浮层柔和进场动效；修复横向 Dock 开启「时间 + 实时秒数」时秒数折行截断问题，升级为连续单行 `HH:mm:ss` 自动展宽与下方日期居中；新增 **7 套内置离线时钟字体**（系统默认 / 极客等宽 / 修长紧凑 / 圆润现代 / 优雅衬线 / 赛博霓虹发光 / 手写随笔）与 **本机已安装字体自定义输入**（右键菜单与设置页双入口并同步进 `LUME1:` 分享码）；② **纯 Win32 CoreAudio 音频输出秒切 + 启动台 3.0 开发工具与高阶快捷键**：基于原生 `IMMDeviceEnumerator` + `IPolicyConfig::SetDefaultEndpoint` 实现零进程一键切换耳机 / 音箱 / 显示器音频输出（同时覆盖控制中心浮窗与启动台 `audio`/`耳机`/`音箱`/`声卡`，且优化控制中心防裁切与避让灵动岛）；启动台新增 `Ctrl+Shift+Enter`（`runas` 管理员提权运行）、`Ctrl+Enter`（定位安装目录），以及离线 `json` / `jsonmin` 格式化压缩校验与 `re /正则/标志 文本` 实时匹配测试；③ **Dock 底部音乐极光律动光带 + 一键「纯净录屏 / 演示护盾模式」**：复用零录音权限 WASAPI 电平（游戏模式 0% 占用）在 Dock 玻璃底缘亮起 2.5px 柔光极光波形条；顶栏 `🛡`、设置页或启动台 `演示`/`录屏`/`shield` 一键开启演示护盾，即时隐藏未读红点、桌面私密待办、悬浮/状态栏歌词、剪贴板、暂存架与灵动岛弹窗；④ **副屏顶栏极简瘦身 + 一键「工作区场景」引擎**：新建零 `app.js` 负担的独立 `topbar.html` 专供多屏副顶栏（内存直降约 45%–60%）；新增 `workspace-scenes.js` 与原生 `cmd_run_workspace_scene`，支持将 1～4 个应用与分屏模板/比例打包成最多 8 组场景，在设置页或启动台输 `场景`/`scene` 一键启动并自动铺满窗口。

- **`v0.31.0`（副窗独立极简瘦身 + 真·逐句实时 LRC 歌词与桌面小组件 2.5 + 带鱼/竖屏分屏热区与快捷键体检 + 离线时光机/晒图海报 + 贴边唤起专项修复大版本）**：① **底层极致瘦身与模块化**：为桌面小组件与 Shift 分屏热区新建零 `app.js` 负担的独立极简入口 `widgets.html` / `snapzones.html`（副窗 WebView2 内存直降约 40%–60%，热区呼出 <15ms），同步抽离 `lrc-sync.js`、`config-timemachine.js`、`share-card.js` 独立模块；② **真·逐句实时滚动桌面歌词 + 桌面小组件 2.5**：Rust SMTC 接入 `GetTimelineProperties()`（精确读取 `Position`/`EndTime`/`LastUpdatedTime` WinRT 时间戳并配稳定锚点缓存，零多余 IPC 广播），支持本地 `.lrc` 文件夹离线优先匹配与默认关闭的按需 `LRCLIB` 在线同步，驱动悬浮歌词双行高亮（当前行 + 下一句预告）、灵动岛实时歌词与桌面黑胶卡联动；桌面小组件扩至 7 张卡，新增**桌面黑胶唱片控制卡**与**桌面番茄专注卡**以及 **3 套视觉皮肤**（液态玻璃 / 极简无框纯排版 / 赛博霓虹边框）；③ **分屏热区进阶 + 外接屏快照提醒 + 快捷键冲突体检**：Shift 拖拽热区扩展至 6 套模板（新增带鱼屏 `25/50/25`、竖屏上下二分/三分）并支持 `40%–80%` 自定义主分区占比滑块；外接显示器热插拔拓扑变化时自动弹出「一键恢复窗口快照」横幅（智能避让双行悬浮歌词）；设置页新增 5 组全局快捷键实时冲突状态体检面板（`已生效` / `有冲突` / `未启用`）；④ **离线配置时光机 + 一键桌搭分享海报卡 + 全量双语**：切换预设/导入主题或 `.lumepack` 前自动留存最近 5 份回滚点支持 1 秒回滚；内置 `1200×630` 高清桌搭分享海报 Canvas 生成器（含实时 Dock 预览、色板、徽章与 `LUME1:` 码，原生另存 PNG）；补齐全量 `en-US` 双语译文；⑤ **关键修复：隐藏 Dock 贴边唤起全面加固**：彻底修复 `200%` 高分屏（4K/2.8K/2.5K）底/右边 DPI 舍入越界、隐藏任务栏后最大化无边框应用（QQNT/微信/Steam/Discord/Electron）被误判全屏游戏、`QUNS_BUSY`（勿扰模式/Wallpaper Engine）全局误杀贴边、以及 `GetClipCursor` 缺 DPI 感知与多屏误判，并将触边响应带扩至 6 DIP、支持停靠侧全边快速唤起。

- **`v0.30.0`（桌面小组件 2.0 自由拖拽独立层 + 30 秒桌搭向导与社区主题直连 + 144Hz 增量零闪烁与游戏态 0% 占用 + Shift 拖拽玻璃分屏热区与多屏跨屏扔窗大版本）**：① **桌面小组件 2.0 & 悬浮歌词自由拖拽独立层**：新增独立 `HWND_BOTTOM` 桌面壁纸层窗口 `widgets` 与像素级按卡精准点击穿透，提供 5 张自由拖拽液态玻璃卡片（大字时钟、桌面可勾选/内联新增的交互式随手待办、实时 CPU/RAM/GPU 进度条监测、天气卡片、迷你月历），支持 **16px 磁吸网格对齐**、位置持久化、锁定穿透、80%–135% 缩放、35%–100% 透明度与一键重置；独立悬浮桌面歌词胶囊同步升级自由指针拖拽、坐标记忆与双击回中；② **30 秒桌搭向导（Welcome Studio）+ 社区在线主题广场直连**：全新安装首次启动自动弹出 3 步定制向导（4 套旗舰风格实时预览 → 模块开关 → 一键导入任务栏应用，老用户升级零打扰且可在设置页随时重开）；内置主题广场新增「社区投稿」分类与「同步社区 ↻」按钮，按需经原生 WinHTTP 直连 GitHub 主题广场解析并校验 `LUME1:` 分享码，断网自动回退本地 12 套离线精选；③ **144Hz+ Keyed 增量渲染零闪烁 + 模块化拆分 + 游戏态 0% CPU 深度休眠**：将 `renderDock()` 升级为 Keyed 增量 DOM 协调引擎，高刷屏下重绘原位复用未变图标、已水合图标与旋转音乐黑胶零闪烁不重置动画；拆分 `dock-patch.js` / `desktop-widgets.js` / `welcome-studio.js` 独立模块；严格全屏游戏态同步发出 `dock:game-mode` 挂起 SMTC 与前端全部轮询定时器，并为顶栏/小组件/分屏热区辅助窗口彻底屏蔽冗余桌面扫描；④ **Shift 拖拽液态玻璃分屏热区 + 多屏独立顶栏 + 跨屏扔窗**：默认关闭零开销，开启后按住 `Shift` 拖动任意普通窗口即在光标所在屏弹出液态玻璃分屏热区（65%+35% / 三等分 / 2×2 四宫格），松手即吸附；新增「多显示器副屏独立顶栏」同步生成副屏顶栏；新增按目标屏比例自动缩放的**跨屏扔窗**（全局热键 `Ctrl+Alt+Shift+←/→`、悬浮顶栏前台菜单「⇇ 移到左屏 / ⇉ 移到右屏」、启动台 `跨屏`/`副屏`/`monitor` 三端直达）。

- **`v0.29.0`（灵动岛 2.0 音频节拍与悬浮歌词 + 窗口工作区布局与快照 + 剪贴板 2.0 图片/置顶/热键 + `.lumepack` 整套皮肤包与极简桌面小组件大版本）**：① **灵动岛 2.0 & 独立悬浮桌面歌词胶囊**：纯 Rust Win32 WASAPI `IAudioMeterInformation`（零录音权限）按需读取系统实时输出电平，驱动灵动岛 4 柱 EQ 频谱与 Dock 旋转黑胶光环节拍脉动；点击灵动岛丝滑展开大岛播放卡（大图封面、快捷音量滑条、静音与收起）；新增可调字号/透明度且支持一键锁定鼠标穿透的独立悬浮桌面歌词胶囊；② **窗口布局工作区（Workspaces）+ 全局分屏热键 + 布局快照**：内置 4 套多窗排版模板（左 65%+右 35% / 三等分 / 2×2 四宫格 / 居中专注），在悬浮顶栏前台菜单、设置页与启动台（`layout`/`排版`）三端直达；新增一键保存/恢复当前桌面窗口坐标快照（最多 8 套，外接屏切换免重排）与可选全局原生分屏热键 `Ctrl+Alt+←/→/↑/↓`；③ **剪贴板历史 2.0 + 启动台效率全家桶**：剪贴板历史支持纯内存 `CF_DIB` 截图缩略图（不落盘、最多 8 张）、`📌` 收藏置顶防清空、图片一键重新复制 / 另存 PNG / 丢入暂存架，以及独立迷你浮窗（支持 `全部/置顶/图片` 筛选与可选 `Alt+V` 全局热键呼出）；启动台新增纯 Win32 `powrprof.dll` 电源计划切换（`高性能`/`平衡`/`节能`）、离线世界时区（`tz`/`时区`）、离线 48 枚双语 Emoji 速查（`emoji`/`:词`）与带参数自定义快捷命令（`cmd`）；④ **`.lumepack` 整套皮肤包 + 极简桌面小组件层 + 全量 `en-US` 双语**：纯 Rust 零外部依赖 ZIP 一键导出/导入 `.lumepack`（含外观 + 自定义底图 + 音效 + 脱敏图标包，严格剥离个人路径并自动备份原图标）；新增可选极简液态玻璃桌面小组件层（大字时钟、实时同步待办、CPU/RAM/GPU 监控条）；补齐 `v0.26–v0.29` 全量英文界面。

- **`v0.28.0`（灵动岛胶囊 HUD + 悬浮分段顶栏与 GPU 遥测 + 拖叠建组 / 文件暂存中转架 + 内置主题广场与环境体检大版本）**：① **灵动岛胶囊 HUD & SMTC 真实专辑封面旋转唱片**：Rust 原生 SMTC 新增专辑封面缩略图读取与 96×96 居中裁剪 PNG 缓存；切歌、调音量/静音及番茄专注开始/完成时在顶栏或 Dock 上方自动弹出毛玻璃灵动岛（含真实封面、4 柱律动均衡器、播放控制与悬停保活），Dock 上的音乐播放器图标同步变身带圆形专辑封面的旋转黑胶唱片；② **悬浮分段式顶栏 + 前台应用菜单 + GPU 遥测**：新增 `topBarStyle: 'classic' | 'floating'`（支持窄屏自适应防碰撞并同步进 `LUME1:` 主题分享码），顶栏左侧前台应用胶囊点击展开 12 格快捷菜单（半屏/四分屏/居中/置顶/透明/专注/最小化/强退）；Rust 性能监控新增按需 Win32 PDH 3D GPU 占用率采集，并修复顶栏电量读数字段兼容；③ **图标拖叠自动建组 + 文件暂存中转架（Drop Shelf）+ 启动台 `kill`/`tr`/`stats`**：拖拽图标悬停于另一应用或分组中心 480ms 自动合并建组或移入分组；新增 Dock 文件暂存图标与中转浮窗，支持拖入文件暂存、打开/定位/一键复制全部路径与纯 Rust 零依赖原生打包 ZIP；启动台新增 `kill <应用名>` 安全强退（内置系统核心进程保护黑名单）、`tr`/`翻译 <文本>` 中英自动方向直达 DeepL/必应/有道，以及 `stats`/`时长` 今日离线应用使用时长排行；④ **内置 12 套精选主题广场 + `.zip` 图标包一键换肤与还原 + 环境体检向导**：设置页内置 5 分类 12 套精选桌搭广场（搜索/悬停迷你 Dock 对比/一键套用/复制码）；支持 `.zip` 图标包解析批量换肤并自动快照备份支持一键还原；新增「环境体检与自修向导」一键检测引擎/多屏 DPI/任务栏/全屏护盾并提供一键修复入口。

- **`v0.27.0`（硬核痛点专修 + 8 枚实时仪表盘 + Sub-Dock 拖拽与扇形栈 + 主题工作室与窗口四分屏透明度大版本）**：① **痛点与稳定性专修**：为 UIA 托盘唤醒显式注入 `PerMonitorV2` DPI 感知并消除二次点击回缩，新增 Steam 协议直唤与 QQNT 安全唤起路径；修复提权应用（如米哈游启动器 HoYoPlay）在 `tray_hint` / `uipi_blocked` 下回落 `openTarget` 反复弹 UAC 的前端根因；在窗口扫描与托盘读取路径加入 `IsHungAppWindow` 防挂起守卫并将脏事件节流至 `350ms`；独立顶栏工作区预留改用静默更新消除 Edge 最大化跳动；同步修复 ICU 73+（现代 WebView2 / Node 20+）中文拼音检索锚点漂移并加入运行时单调性守卫；② **新增 4 枚实时仪表盘图标（共 8 枚）+ Sub-Dock 进化 + 扇形文件夹栈**：新增电量、音量滚轮旋钮（支持图标上滚轮调音量与中键静音）、磁盘空间（Win32 `GetDiskFreeSpaceExW`）、模拟指针时钟 4 枚实时 SVG 微件；Sub-Dock 子坞条支持成员拖拽重排与直接拖入外部文件（添加入组或“用该应用打开”）；文件夹栈新增弧线「扇形（`fan`）」视图与两行紧凑头部栏；③ **主题工作室与昼夜智能切换**：设置页 Tab 1 顶部新增 Dock 实时迷你预览条（悬停任意预设或收藏主题瞬时对比）、本地「我的收藏主题」槽位（最多 16 套，支持一键应用/内联改名/复制 `LUME1:` 分享码/删除）以及「昼夜智能外观切换」（支持跟随 Windows 系统深浅色或按自定义早晚整点自动切换方案）；④ **窗口管理与生产力升级**：窗口预览卡升级两段式工具栏，新增左上/右上/左下/右下四分屏（`◰◳◱◲`）与 4 档窗口透明度循环（`100%/85%/70%/55%`，原生 `WS_EX_LAYERED` + `SetLayeredWindowAttributes`）；应用管理与添加弹窗支持单个应用自定义启动参数（`launchArgs`）；启动台新增离线开发者工具（`uuid`、`pwd [8..64]`、`b64`/`b64d`、`url`/`urld`、`len`）。

- **`v0.26.0`（全维度自定义引擎 + 6 标签页现代设置中心 + 实时仪表盘与子坞条大版本）**：① **全新 6 标签页设置中心与实时搜索**：重构设置窗口为「外观与皮肤 / 图标与标签 / 动效与音效 / 位置与行为 / 模块与启动台 / 应用与场景」6 栏结构，内置顶部跨 Tab 实时搜索框与高级折叠区（`<details>`），新增 3 套精选预设共 15 套；② **底座皮肤与 3D 台面自由度**：新增经典 3D 透视玻璃台面（`shelf-3d`）、贴边长条（`bar`）、本地自定义底图皮肤（自动压缩 WebP + 铺陈/透明度）、自定义边框粗细与颜色、左右/上下内边距、5 种分隔线样式；③ **图标、滤镜、常驻标签与运行指示器**：图标尺寸扩至 `24–128px`、间距 `0–28px`，支持自定义圆角/阴影、5 种全局着染滤镜 + 饱和度/亮度调节、可调倒影高度与间距、图标下方常驻文字标签（字号/颜色/透明度）以及 5 种运行指示器（圆点/横条/发光条/描边环/隐藏）；④ **4 通道动效与自定义本地音效**：悬停动效增至 13 种（最高 `2.5×` 放大 + 3 种曲线 + 3D 翻转/轻旋/波浪/涟漪/果冻/微震）、点击特效增至 8 种（含 3D 旋转/星芒爆散/双连跳）、新增 5 种持续提醒动效，并支持悬停与点击双通道独立音效及本地 `.wav`/`.mp3`/`.ogg` 音频导入；⑤ **对齐、偏移与窗口层级**：Rust Win32 与 Electron 同步支持靠左/居中/靠右（竖排上/中/下）对齐、`±400px` X/Y 自由像素偏移与置顶/普通/贴桌面底层（`HWND_BOTTOM`）三档 Z-Order；⑥ **Dock 实时仪表盘图标（CPU / 内存 / 网速 / 天气）**：4 枚原生矢量 SVG 实时监控与天气图标直接嵌入程序坞（3 种表盘风格 + 2 秒就地无闪烁刷新 + 左键性能/天气曲线浮层 + 独立右键菜单）；⑦ **分组子坞条（Sub-Dock）与自定义分组封面**：应用分组新增悬浮迷你子坞条展开模式（锚定父分组、独立图标尺寸、悬停上浮放大与气泡、可选悬停自动展开），并内置 12 套渐变矢量分组封面图标库（新建/编辑分组与右键换图标均可一键选用或上传本地图片），全部非隐私视觉参数同步接入 `LUME1:` 主题分享码。

- **`v0.25.11`（QQ / 微信等多账号多开独立显示 & 精准托盘唤起版）**：① **多账号进程独立呈现（零单账号干扰）**：支持 QQ / QQNT、TIM、微信、企业微信、钉钉、飞书与 Telegram 同时登录多个账号时按进程 PID 拆分显示——开启「运行中应用」时固定栏图标锚定 1 号账号，第 2、3 个账号在运行区各自独立显示并在左下角附带紧凑编号胶囊（`2`、`3`，不遮挡未读角标与运行蓝点），单账号及 Chrome / Edge / VS Code 多窗口保持零变化；② **多账号系统托盘不再被合并吞掉**：后端托盘常驻扫描改为按 PID 判定可见性与去重，前端检测到多开实例时在托盘区完整保留每个最小化到托盘的账号入口；③ **UIA 精准打分唤起与按 PID 安全退出**：为托盘按钮匹配引入精准评分（完整标题 / 首行 / 账号后缀严格区分）并透传目标 `pid`，点击「QQ: 账号B」不再误唤起「账号A」或误发全局快捷键，右键退出托盘程序也只结束所选账号进程。

- **`v0.25.10`（系统托盘精准去重计数 & 全图标光学等大统一版）**：① **系统托盘数量精准不虚高**：后台常驻扫描增加 `DWMWA_CLOAKED` 过滤并屏蔽挂起 UWP 商店应用（`WindowsApps` / `ApplicationFrameWindow`）、显卡覆盖层及外设/办公辅助进程，同时按 `.lnk` 解析目标、程序身份、唯一 `.exe` 名与安装目录对已固定在 Dock 上的应用（如 QQ）彻底去重，并让 Dock 托盘条与抽屉弹窗实时同步计数；② **`+N` 溢出按钮与托盘槽位精修**：修复 `+10` 等两位数因内边距过大导致的偏右溢出裁切，托盘按钮改用 `0.68×` 等比圆角方形（`border-radius: 26%`、`padding: 3px`、常驻蓝点精修为 `4.5px`），视觉清晰度显著提升且不被统一图标形状选项重复套框；③ **全图标光学面积均衡**：升级 `normalize_icon_canvas` 为实心体双阈值检测（`alpha >= 96` 忽略柔和外阴影）+ 光学面积均衡算法，自动协调实心方标、圆角方标、圆形图标、宽矩形文件夹与不规则图标的视觉体量并按实心几何中心严格居中，彻底消除主 Dock 与托盘图标大小不一。

- **`v0.25.9`（游戏防误弹 & 窗口预览零闪动 & 电源关机全入口 & 回收站尾置版）**：① **打游戏视角下拉不再误弹 Dock**：区分独占/无边框全屏游戏、Direct3D 全屏（`SHQueryUserNotificationState`）、3D 游戏隐藏指针（`GetCursorInfo`）、`ClipCursor` 鼠标锁区与按住鼠标拖拽镜头，游戏内视角拉到底部不再把程序坞顶出来（普通最大化浏览器/办公软件继续保留贴边唤出）；② **划过窗口预览彻底告别整个 Dock 闪动**：Windows Tauri 默认常驻透明预览高度（上方空白 100% 鼠标穿透），打开与离开窗口预览或控制中心/月历等浮层均不再调整原生 HWND 尺寸或触发 `SWP_NOCOPYBITS` 重绘；③ **全入口电源操作（隐藏任务栏也能一键关机）**：新增关机、重启、睡眠、锁屏、注销指令，支持从右键 Dock「设置」图标、系统托盘菜单、控制中心浮层、快捷启动台（搜「关机/gj」「重启/cq」）或固定到 Dock 的「一键关机/重启电脑」图标触发，所有破坏性操作带二次确认并在关机/重启/注销前自动恢复 Windows 原生任务栏；④ **回收站移至 Dock 末尾**：按 macOS 习惯移至设置与托盘之后的程序坞尾端。

- **`v0.25.8`（Dock 图标与时间方块精确居中 & 运行蓝点贴合精修版）**：① **静止态严格垂直居中**：修正底部 Dock 原先因给运行圆点留位导致的上下不对称（上 `8px` / 下 `16px`），现调整为上 `12px` / 下 `12px` 完全等距居中，并同步垂直居中启动台与设置旁的竖分隔线；② **运行蓝点更利落贴近图标**：将运行指示点精修为 `4px`（多窗口胶囊 `11px × 4px`），与图标间距由 `-10px` 收紧至 `-6px`（四向停靠与镜面倒影同步收紧），贴合图标又不挤占布局；③ **时间方块全场景零偏差居中**：内嵌时间方块改为 `flex` 对称居中（彻底修复紧凑图标 `48px` 等小于方块高度时向下溢出的错位），独立悬浮时间方块改用稳定底座底边中线公式并在切换图标大小后自动复校，默认开启即与程序坞和图标严格对齐。

- **`v0.25.7`（自定义 Dock 大字时间方块版）**：① **大字时间方块**：可在设置中开启醒目的大字数字时间小方块（等宽防跳动），提供「时间 + 日期星期（默认）」「时间 + 实时秒数」「大字纯时间」3 种样式，左键直接弹出内置农历迷你月历；② **5 种显示位置**：支持嵌在程序坞最右侧 / 设置旁（托盘前）/ 最左侧，或脱离底座作为「程序坞外右侧 / 外左侧独立悬浮毛玻璃方块」，自动适配底部/顶部/左右四向停靠与点击穿透；③ **全维度实时微调**：圆角（0–36px）、宽度（56–180px）、高度（36–84px）、字号（12–34px）、背景浓度（0% 纯透明–95%）、独立间距（4–64px）与上下微调（±20px）均支持拖动实时预览，同步纳入右键菜单与 `LUME1:` 主题分享码；④ **农历月历浮层四向防裁切**：加大 Dock 浮层窗口余量并补全顶部与左右竖排的浮层定位。

- **`v0.25.6`（彻底隐藏任务栏 & 顶部/侧边任务栏工作区修复版）**：① **彻底隐藏不再留白**：在 Windows 11 26H2 等顶部 / 侧边任务栏系统上选择「彻底隐藏（防贴边冲突）」后，任务栏隐藏的同时工作区真正扩展到整块屏幕，不再空出原任务栏条带；② **不再抽搐**：改用不触发 Explorer 重算的静默工作区扩展，并主动通知除 Explorer 外的各顶层窗口重新铺满，最大化 / 全屏的浏览器、游戏与桌面应用一次性稳定铺满，不再反复「顶上去又掉下来」；③ **模式回退更安全**：顶部 / 侧边任务栏不支持系统自动隐藏时，保持原有彻底隐藏状态并提示，不再弄乱任务栏或丢弃接管状态；④ **退出更可靠**：退出程序或应用内更新前先停止后台强制隐藏，再恢复任务栏与工作区，修复偶发退出后任务栏不回来的问题。
- **`v0.25.5`（macOS 全屏自动隐藏与边缘唤出 & 交互细节修复版）**：① **全屏 / 最大化自动隐藏**：当前台的游戏、视频、浏览器或任意窗口最大化铺满工作区时，Dock 自动收起到停靠的屏幕边缘（底部 / 左侧 / 右侧 / 顶部对应各自边缘）；鼠标停在隐藏边缘约 0.12 秒即弹出，移开后约 0.4 秒自动收起，悬停图标、文件夹栈、分组、启动台与右键菜单期间不会误隐藏；顶栏仅在严格全屏下隐藏；② **悬停窗口预览默认关闭**：新增「关闭（默认）/ 停留 3 秒后显示 / 悬停即显示（约 0.3 秒）」三档，默认划过图标不再弹出预览遮挡页面，直接点击即可切换应用；③ **设置页排版加固**：强调色圆点样式不再误伤「壁纸取色 / 屏幕取色」按钮，修复文字被压成竖排、压到其他行的问题，窄列时设置行整组换行而非逐字折行；④ **Dock 视觉与稳定性**：移除左右翻页箭头（保留滚轮与边缘自动平移）、滚动条带随玻璃放大同步扩张不再截断边缘图标、修复点击文件夹 / 下载时窗口宽度变化导致的 Dock 重排闪动、修复系统托盘浮层顶部被窗口截断；⑤ **重复图标去重**：按解析后的程序身份识别同一应用（如桌面 `.lnk` 与 `msedge.exe` 同时固定），自动合并重复固定项，含不同启动参数的快捷方式不会被误合并。
- **`v0.25.4`（设置窗口原生材质失效时不再灰底白字）**：设置窗口「设置窗口原生材质」为云母/亚克力时，面板原本仅有 62% 不透明度；在虚拟显示器 / 远程会话等 DWM 未合成原生材质的场景下，半透明深色面板直接叠在白色底层上，变成灰底白字、可读性很差。现将半透明面板底色提高到 90%（深色 `rgb(26 27 31 / .9)`，浅色 `rgb(247 248 251 / .93)`），即使原生材质不生效也保持深色底与清晰对比，同时保留若隐若现的材质透感。
- **`v0.25.3`（设置页布局重排版）**：优化「程序坞设置」窗口的排版观感：① **固定应用工具条**：原先挤在标题右侧的 15 个操作按钮改为独立分组工具条（整理 / 添加 / 结构 / 备份四组圆角芯片，自动换行、不再挤压标题与描述）；② **场景模式标题栏**：标题与「+ 新建场景 / 重命名 / 删除」改为分段胶囊按钮，单行不换行；③ **双列独立滚动**：左右两列各自滚动，移除固定应用列表的内嵌二次滚动条，窄窗口（≤760px）自动回落为单列整页滚动；④ **细节**：设置列表项悬停高亮与圆角、禁用按钮弱化；并修正 NSIS 静默安装后重启时误写 `Lume Dock.exe` 导致无法自动拉起的问题（改为 `lume-dock.exe`）。
- **`v0.25.2`（桌面快捷方式快速导入 & 全部应用可移除恢复 & 分组多选成员版）**：响应 GitHub Issue #3 的四项组织痛点：① **启动台一键导入桌面快捷方式**：工具栏新增「导入桌面快捷方式」对话框，支持搜索筛选、全选/清空、已固定项自动禁用防重复，勾选后批量固定并自动排除已隐藏状态；② **全部应用/快捷方式可移除并恢复**：条目新增 `✕` 隐藏按钮（隐藏已固定项时同步取消固定），筛选栏新增「已隐藏」分类与 `↩` 恢复按钮，隐藏列表独立持久化（`lume-dock-hidden-v1`）并随共享状态同步、导入导出；③ **分组对话框多选成员**：新建/重命名分组内置可搜索成员选择器，实时显示已选数量并强制 32 个上限，创建/编辑时可一次性批量增删成员，自动将所选目标从顶层或其它分组迁移去重；④ **点击空白处自动关闭浮窗**：Rust 侧为主窗口与镜像 Dock 监听窗口失焦事件并广播 `dock:dismiss-floating`，前端自动关闭启动台面板、文件夹堆叠、分组浮层与窗口预览浮层（模态对话框打开时不误关），面板透明留白区点击同样收起。
- **`v0.25.1`（Edge 最大化防跳动 & 游戏/模拟器卡死及 Dock 上下跳动根治版）**：针对社区实机复测中仍残留的两项底层 Win32/WebView2 疑难杂症彻底排雷：① **根治打开程序坞设置后 Edge 最大化页面鬼畜跳动**：`nudge_maximized_windows_for_work_area` 严格跳过 Chromium/Edge (`Chrome_WidgetWin_*`) 窗口并移除破坏最大化帧计算的 `SWP_FRAMECHANGED`，为隐藏任务栏工作区扩充加入 PerMonitorV2 DPI 上下文与防振荡退避守卫（`WorkAreaExpandGuard`，彻底杜绝 `350ms` 循环广播 `SPI_SETWORKAREA`），同步引入基于焦点/操作宽限期的 `is_settings_preview_active`（切回最大化 Edge 后后台设置窗不再强占置顶/干扰避让），并移除点击穿透切换中的非客户区 `SWP_FRAMECHANGED` 闪烁与设置窗冗余 `setLayout` / `DwmSetWindowAttribute` 触发；② **根治同时打开 LOL 客户端 + MuMu 模拟器卡死及关闭后图标卡顿与 Dock 上下跳动**：将阻塞监控线程的 WinRT SMTC / `audiosrv` 媒体轮询迁出为独立异步单飞任务（并跳过空闲僵尸会话），将仍在主 UI 线程同步执行的 `cmd_get_icon` / `cmd_get_battery` 迁至 `spawn_blocking`，为 UIA 系统托盘扫描加入单飞锁与 `2.2s` 缓存并消除其内部双倍冗余 `EnumWindows` / `Toolhelp32` 枚举与 JS `dockIconCache` 重复回源；为窗口尺寸变化补齐 `SWP_NOCOPYBITS`（彻底防止 Windows DWM 将旧 `188px` Dock 画面向上错位拷贝 `210px` 造成肉眼可见的上下跳动）并新增 `260ms` 预览窗防抖缩回缓冲。
- **`v0.25.0`（深度触碰动画自定义 & 全域 Win11 亚克力磨砂材质版）**：响应社区高自由度定制呼声，一次落地两大桌面手感与视觉升级：① **7 种图标触碰动画 + 独立物理微调区**：悬停特效扩展至 **7 种风格**（经典波浪放大 / 弹跳波浪放大 / 轻柔上浮 / 轻盈摇摆 / 柔光呼吸 / 主题微光高亮 / 关闭），并在设置页新增「触碰动画调节」面板，实时调节**波浪范围（60%–160%）**、**响应速度（50%–180%）**、**悬停上浮高度（0–22px）**与**二阶弹性回弹物理**开关，全部自动同步至 `LUME1:` 主题分享码；② **双域亚克力磨砂覆盖（零 DLL 注入、退出 100% 无损恢复）**：程序坞玻璃材质升级为三档（经典毛玻璃 / **Win11 亚克力磨砂** / 液态折射玻璃，含 0KB 细腻颗粒噪点纹理与统一顶栏/浮层/启动台材质，并新增「Win11 亚克力」「深邃亚克力」两套一键预设）；同时新增 **Windows 原生任务栏材质**独立选项，通过标准 Win32 `SetWindowCompositionAttribute` 零注入直接为系统任务栏叠加**亚克力磨砂（Acrylic）/ 高斯模糊（Blur）/ 极简全透明（Clear）**，自动随系统深浅色切换并在关闭或退出软件时 100% 恢复原生任务栏。
- **`v0.24.6`（QQ/米哈游托盘唤醒 & Edge 防跳动 & 游戏/模拟器防卡死专项版）**：集中根治两批社区一线实机反馈：① **彻底修复 QQ 左键无反应与米哈游启动器 (`HYP.exe`) 反复弹 UAC**：修复失败提示 `tray_hint` 被误吞为静默成功的问题，统一系统托盘 / Win11 隐藏溢出区唤醒管线（在正常、系统自动隐藏、彻底隐藏三种任务栏模式下均可自动呼出溢出区并依次尝试 UIA Invoke / 单击 / 双击唤醒 QQ、TIM、Steam 与高权限程序），同时自动识别管理员高权限常驻进程（如米哈游启动器）直接走系统托盘无 UAC 唤醒并禁止回退 `ShellExecuteW` 重开；② **消除开启设置 + 顶栏后 Edge 最大化页面鬼畜跳动与 Dock 纵向跳动**：拦截隐藏任务栏退化矩形（`0×0`）误清独立顶栏顶部工作区导致的 350ms 往复拉扯，改为先 `SetWindowPos` 原子移动缩放再按需同步尺寸、位置未变时跳过重绘，2.5s 置顶守卫仅在丢失 `WS_EX_TOPMOST` 或最小化时介入，并让独立设置窗不再屏蔽 Dock 透明留白区点击穿透；③ **根治同时打开英雄联盟客户端 + MuMu 模拟器导致的 Dock 卡死与关闭后图标卡顿**：移除后台监控线程同步 `PrintWindow` 预热并在按需截图中增加 `IsHungAppWindow` + `90ms SendMessageTimeoutW` 探活与重 GPU 模拟器/反作弊进程跳过（取消阻塞型 `WM_PRINT` 回退），同时将 `cmd_list_windows`、`cmd_get_running_targets`、`cmd_list_apps` 等全部 Win32 枚举命令迁出主 UI 线程改为异步 `spawn_blocking`，并为 `dock:windows-dirty` 与 UIA 托盘扫描加入防风暴节流缓存。
- **`v0.24.5`（浮空倒影悬停稳定 & 顶栏适配 Edge 全屏修复版）**：精准解决两项实机交互冲突：① **根治开启设置 + 浮空倒影风格下悬停图标「弹起后自动缩回」**：修复悬停弹出预览卡引起窗口高度变化、后台状态刷新及设置页常驻时误清空 `dockMotion` 指针导致的图标瞬间回缩；同步在切换浮空/倒影样式时立即重算物理点击穿透包围盒，并扩展悬停期间的倒影与外侧放大防抖缓冲带，悬停放大全程丝滑不抖；② **彻底消除独立顶部极简状态栏与 Microsoft Edge 全屏冲突**：重构全屏几何判定（兼容 Edge/Chromium F11 与网页视频全屏在保留 `WS_CAPTION`/`WS_MAXIMIZE` 时的贴边铺满检测，且绝不误判普通最大化窗口），为独立顶栏拆分独立全屏避让状态机与 `220ms` 轻量全屏探测（抢在 `2.5s` 置顶保活前立即隐藏顶栏，不再被后台设置窗或置顶守卫强拉回前台），并保护全屏 Edge 窗口不被工作区避让误下移。
- **`v0.24.4`（折叠托盘角标可控 & PolyForm 非商用协议版）**：折叠收纳托盘按钮 `⌃` 右上角程序数量角标改为**默认隐藏**（不再误看成消息红点，彻底治愈强迫症），同时在设置页与托盘按钮右键菜单均提供「显示 / 隐藏数量角标」一键切换；同步正式启用 `PolyForm Noncommercial License 1.0.0` 非商业源码公开协议。
- **`v0.24.3`（实机反馈 6 项集中修复与托盘折叠版）**：① 修复 QQ/TIM 缩进托盘后左键误重开启动程序的问题，剔除多开客户端重启动并新增原生 `Ctrl+Alt+Z` 唤醒、多行 tooltip 精准匹配与托盘双击兜底；② 修复 Dock 尾部及二级/顶栏托盘图标右键失效问题，右键统一可靠呼出原生/Lume 菜单（含呼出原软件托盘菜单、退出后台程序、从托盘区隐藏）；③ Dock 尾部托盘区升级为三档模式（平铺直显 / 折叠收纳单按钮带数量角标 / 关闭）并支持一键屏蔽老板键与杂项；④ 翻页方向键移至玻璃底座外侧独立耳翼区并提升层级，悬停时冻结邻近图标放大彻底防误触；⑤ 全屏隐藏与智能避让自动排除透明叠加层与 Unity 透明桌宠（如角色屋、DesktopMate、VPet），设置页新增自定义排除名单；⑥ 补齐 `ShellExecuteW` STA COM 初始化、KnownFolder GUID 展开与 UAC `runas` 三级兜底，并修复任务管理器等管理员窗口被 UIPI 拦截点不开的问题。
- **`v0.24.2`（主题分享码广场直达入口版）**：在设置页「外观预设」栏与「导入主题分享码」弹窗内新增「主题广场 ↗」按钮，按需打开官方 [GitHub 主题分享码广场 (Issue #2)](https://github.com/Mark-shuai/lume-dock-windows/issues/2)（内置 6 套官方精选 `LUME1:...` 桌搭分享码，方便一键复制导入与社区晒图交流），继续保持零后台联网。
- **`v0.24.1`（顶栏不遮挡窗口 & 网易云/QQ音乐全覆盖专项版）**：精准解决两项社区高频实机反馈：① **独立顶部状态栏真正预留屏幕顶部 `32px` 工作区**：开启顶栏时通过标准 Win32 `SPI_SETWORKAREA` 自动在对应屏幕预留顶栏物理高度，并温和下移当前已最大化的 Chrome / Edge / 应用窗口，彻底告别顶栏遮挡浏览器标签页与右上角 `— □ ×` 按钮；关闭顶栏或退出程序 100% 无损恢复原工作区（持久化防崩溃残留、绝不与底部隐藏任务栏冲突）；② **双引擎零注入媒体显示与切歌全覆盖**：WinRT SMTC 改为遍历全会话优先锁定 `Playing` 音乐（不再被后台暂停的浏览器网页抢占），并新增针对网易云音乐、QQ 音乐、酷狗、酷我、汽水音乐、落雪音乐、Spotify 等桌面客户端的窗口标题 + 音频会话零注入兜底识别与全局媒体键（`VK_MEDIA_*`）切歌兜底；同步修复开启独立顶栏或主 Dock 自动隐藏时媒体不轮询的问题，切歌后 280ms 即时刷新曲目。
- **`v0.24.0`（液态玻璃极光全新品牌图标 & Dock 尾部直显后台托盘区版）**：继续坚持零 DLL 注入、免管理员权限与 0 PowerShell 子进程，落地两项高频呼声大升级：① **全新液态玻璃极光品牌视觉体系**：重绘多分辨率 `build/icon.ico`（16–256px，小尺寸托盘专属满幅锐化）与 `build/icon.png`（极光折光棱镜 L 主图标），并同步换新 Dock 内置「深空极光九宫格启动台」与「深空极光水晶齿轮设置」图标，统一 `n=5.0` Apple Squircle 透明圆角比例；② **Dock 尾部直显后台托盘区 + 五级零注入唤起引擎**：针对小黑盒、微信、QQ、Steam、网易云等关闭窗口后缩进系统托盘/Win11 `^` 溢出区的常见软件，新增「隐藏主窗口 + 托盘常驻进程」零注入扫描，直接紧跟在 Dock 栏最右侧以紧凑玻璃微胶囊横排直显（默认开启、可自由开关，无需再点二级弹窗，支持左键一键唤起与右键原软件菜单 / Lume 快捷操作菜单）；同步强化 5 级后台唤起管线（可见托盘 UIA → 微信 `Ctrl+Alt+W` → 溢出区 → 非 Qt 隐藏窗异步恢复校验 → 单实例安全重激活），即便在**彻底隐藏原生任务栏**状态下也能稳定拉回前台。
- **`v0.23.1`（Windows 实机验收专项修复版）**：基于 Windows 11 笔记本真机深度验收报告精准根治 3 项核心体验与 3 项细节问题：① **根治独立顶栏浮层自动缩回**：后台 `sync_top_bar_window` 严格保留当前展开中的浮层高度（`32–520px`）不再被任务栏守卫或布局同步拍扁回 `32px`，并增加控制中心 `460px` 完整高度与 `140ms` 点击防抖，确保控制中心、月历、天气与托盘盒稳定停留可交互；② **笔记本内置屏亮度双通道加固**：为 WMI `IEnumWbemClassObject` 枚举器补齐 `CoSetProxyBlanket` 安全代理并兼容 `Active` 属性查询，同时新增零 COM 依赖的 `\\.\LCD` 内核 IOCTL 亮度读写兜底通道，覆盖更多 OEM 笔记本面板；③ **加固 `--quit` 优雅退出与细节抛光**：统一退出管线确保清理全局状态、还原任务栏、销毁全部 WebView2 窗口并兜底终止无僵尸残留；当系统任务栏置顶且未隐藏时顶栏自动避让 `work_area.y` 防止重叠；彻底隐藏任务栏守卫周期收紧至 `350ms`；优化系统托盘盒空态引导文案。
- **`v0.23.0`（完整本地备份还原 & 可选极简天气胶囊版）**：继续坚持零 DLL 注入、免管理员、0 PowerShell 与隐私优先，补齐两项日常换机与桌搭高频刚需：① **完整本地配置一键备份 / 无损恢复（v2 格式）**：导出前自动同步最新多场景方案，一次性打包固定应用、全部多场景（Profiles）、自定义图标库、启动台书签/直搜前缀/文本片段、离线随手便签与全部外观行为偏好（上限提升至 `16 MiB` 以容纳整套自定义图标包，导出时展示清晰明细摘要）；导入恢复时自动同步顶栏、老板键、剪贴板历史、天气等全部原生后端状态并兼容旧版导出文件；脱敏诊断报告同步严格过滤书签、文本片段与城市名；② **可选状态栏极简天气胶囊（默认关闭、严格按需零偷跑）**：纯 Rust WinHTTP 经由免 Key 开源 Open-Meteo HTTPS 接口（自动走系统代理并缓存城市坐标），仅在用户手动开启并填入城市名后才按 30 分钟低频刷新，支持 `°C / °F` 一键切换，在顶部状态栏与 Dock 信息栏显示 `⛅ 23°C` 胶囊，点击弹出极简天气玻璃轻浮层（实况温度、体感、湿度、风速、今日高低温区间与一键刷新/切换城市）。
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
- **`v0.15.7`（正式版）**：为极简桌搭玩家新增三项桌面视觉与交互质感升级：① **无背景浮空模式（隐藏底座背景）**：新增「隐藏底座背景」一键开关并将底座透明度下限放宽至 `0%`，彻底隐藏毛玻璃胶囊、边框与投影，让图标直接悬浮在壁纸上（拖放文件悬浮时仍自动亮起提示框）；② **应用图标实时镜面倒影**：开启后在底部横排每个图标及虚拟分组下方渲染柔和渐隐的桌面镜面倒影，实时跟随悬停放大与点击动画同步律动；③ **5 种图标点击反馈动效 + 「浮空倒影」一键外观预设**：支持自由切换「经典弹跳 / 水波涟漪 / 果冻 Q 弹 / 高光脉冲 / 关闭」（且不受关闭悬停放大限制，切换下拉框即时预览），并在外观预设区新增第 6 张 **「浮空倒影」** 预设卡片一键启用无底座 + 镜面倒影 + 主题光效。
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

Lume Dock 源码公开，个人非商业使用完全免费。如果它让你的 Windows 桌面更顺手，欢迎请作者喝杯咖啡 ☕（也可在软件 **设置 → 支持作者** 中打开）：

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

## 许可协议

本项目采用 **[PolyForm Noncommercial License 1.0.0](./LICENSE)**（非商业源码公开协议），所有内置图标均为原创矢量渲染资产：

- **允许（免费）**：个人在家庭或办公电脑上日常自用、学习研究、非商业二次修改，以及在保留原作者版权声明（`Required Notice`）和完整许可条款的前提下进行非商业分享。
- **禁止（未经作者书面授权）**：任何形式的商业用途，包括但不限于**换皮/套壳售卖、闲鱼/淘宝等平台付费打包搬运、去除版权声明二次分发、商业产品集成或面向企业的商业分发**。
- **商业授权**：如需商业使用或定制授权，请通过 GitHub Issues 联系作者。
- *说明：本许可协议自更新之日起适用于后续全部源码与新发布版本。*
