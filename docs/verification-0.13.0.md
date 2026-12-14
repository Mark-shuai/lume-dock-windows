# 0.13.0：智能避让窗口（Dodge Window）与窗口聚焦 / 动态运行中应用区

## 本版新增与架构要点

- **智能避让窗口（Dodge Window）**：
  - 复用既有常驻前景监控 `scripts/session-monitor.ps1` 与 `fullscreen-monitor.js`（零额外后台进程），新增 `ProbeWithDodge`：在 Per-Monitor V2 DPI 感知下使用 `DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)` 与 `DWMWA_CLOAKED` 过滤隐藏/跨虚拟桌面/工具窗口，精准检测可视窗口是否与 Dock 可视玻璃底座（由 `computeDockVisualRect` 剔除上方放大留白与两侧 96px 透明留白）重叠。
  - 开启「智能避让窗口」且关闭「自动隐藏」时：空桌面或无遮挡窗口时程序坞常驻可见；普通或最大化窗口遮挡底座时自动进入避让隐藏（750ms 探测间隔 + 复用 `auto-hide.js` 贴边唤出与停留走廊）；窗口移开或最小化后立即自动恢复。
- **窗口级交互与悬停窗口列表浮层**：
  - 新增轻量按需常驻 Win32 辅助脚本 `scripts/window-manager.ps1` 与主进程服务 `windows-windows.js`（纳入 `helper-processes.js` 生命周期、支持 `powerMonitor` 锁屏/休眠暂停释放与 30 秒空闲自动退出；通过 `OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION)` + `QueryFullProcessImageNameW` 与 `ApplicationFrameHost` 子 `CoreWindow` 解析兼容 UWP 应用）。
  - `windows-processes.js` 返回 `.lnk` 到真实可执行路径的 `resolved` 映射，固定快捷方式可直接匹配运行中窗口；多窗口应用显示宽胶囊指示条。
  - 点击已运行应用图标优先聚焦/最小化（单窗口在前台再点即最小化，在后台或最小化则拉起聚焦）/ 多窗口轮换；按住 `Shift`、鼠标中键或右键「新建窗口」强制开启新实例。
  - 鼠标悬停在有窗口的图标约 260ms 弹出不抢焦点的 `#windowPopover` 窗口列表卡片（支持底部/左侧/右侧三向停靠自动延展窗口边界且底座像素零偏移），可直达任意窗口、单行优雅关闭（`WM_CLOSE`）或 `+ 新建`；右键菜单同步支持窗口直达与「关闭全部窗口」。
- **未固定运行中应用动态区**：
  - 在程序坞右侧新增可开关的动态运行应用区（按首次出现顺序稳定排列不跳动，最多 16 项），自动加载并缓存 Windows 原生图标，支持点击切窗、悬停看窗、拖入文件直接打开，以及右键一键「固定到程序坞」。

## 本机已验证

宿主：`macOS arm64`，Node `v24.14.0`，Electron `44.8.0`。

- **Node 单元测试**（`tests/*.test.cjs`）：**152 项中 147 通过、5 跳过、0 失败（293 ms）**。5 项跳过均为 Windows PowerShell 5.1 原生测试（含新增的 `window-manager.ps1` 编译实测与 `session-monitor.ps1` `ProbeWithDodge` 实测），由 GitHub Actions `windows-latest` CI 真实执行。
- **Electron 回归套件（逐个运行）全部通过**：20 套本机可执行 UI 回归（含新增 `test:windows`，另 `test:windows-icons` 仅 Windows 跳过）+ `quit` 双模式 + `verify:windows -- --smoke` 全部通过（`performance` 1,000 应用 × 80 次搜索 `167.6 ms`；`stability` 40 轮 GC 堆 `1.93 -> 1.98 MiB`）。
- **Windows x64 交叉构建与核验**：通过指定入口 `scripts/build-windows.cjs` 构建 `dist/Lume-Dock-Setup-0.13.0-x64.exe`（`115,846,447` 字节，SHA-256 `7aece8c33d2a6e3fd3fac34e1f78b1e0d4a7b5f9c14d32e95ec06d5d04cd7cf6`），`app.asar` 内全部 66 个源码与资源文件（含新增 `windows-windows.js` 与 `scripts/window-manager.ps1`）逐字节零差异、`package.json` 版本 `0.13.0`，`Lume Dock.exe` 为 `0x8664`，详见 [构建校验](artifact-verification-0.13.0.json)。

## Windows 11 实机验收指引

详见 [0.13.0 Windows 实机验收指引](windows-validation-0.13.0.md)。
