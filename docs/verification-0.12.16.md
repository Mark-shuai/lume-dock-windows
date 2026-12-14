# 0.12.16：Windows CI 修复、多屏全屏避让、文件夹堆栈与启动台快捷工具

## 本版实现

- **修复 Windows CI 升级脚本路径并支持 Tag 自动发布 GitHub Release**：修复 `scripts/upgrade-uninstall.ps1` 两项 Windows PowerShell 5.1 兼容性缺陷——① 默认参数 `[scriptblock]$StopApp` 点源调用时 `$PSScriptRoot` 解析到调用方目录（改为顶层捕获 `$script:UpgradeScriptRoot`）；② 装有 PowerShell 7 或 `PSModulePath` 被修改时模块脚本函数 `Get-FileHash` 无法自动加载（改为内置 `.NET` `System.Security.Cryptography.SHA256` 流式计算 `Get-LumeFileSha256`）。同时升级 `.github/workflows/ci.yml`，支持推送 `v*` Tag 时自动构建 `Lume-Dock-Setup-*-x64.exe`、生成 `SHA256SUMS.txt` 并发布 GitHub Release。
- **多显示器全屏自动隐藏**：更新 `scripts/session-monitor.ps1`、`fullscreen-monitor.js` 与 `main.js`，新增 Win32 `MonitorFromPoint` 比对逻辑，每次探测传入 Dock 当前停靠显示器的物理中心坐标（经 `screen.dipToScreenPoint` 转换兼容混合 DPI），仅当前台无边框全屏窗口位于 Dock 所在显示器时自动隐藏；切换显示器时立即 `probeNow()`，并向后兼容无参 `probe`。
- **Dock 文件夹堆栈预览（macOS Stacks 风格）**：新增 `folder-stack.js`、`dock:list-folder` IPC 与 `#folderStackPanel` 悬浮预览面板；点击固定在 Dock 上的本地文件夹在底座上方展开近期文件列表，自动过滤 `desktop.ini` / `Thumbs.db` / `.DS_Store` / `~$*` 噪点，支持按“最近修改 / 名称”排序、子文件夹钻取与返回、点击文件直接打开并收起堆栈、一键“打开文件夹”及 `Esc` / 点击外部关闭；右键菜单选择“打开”仍直接打开资源管理器。
- **Dock 细节调节与系统信息栏快捷入口**：在设置“程序坞尺寸”中新增 **放大倍率**（`1.20×–2.00×`，默认 `1.62×`）与 **底部边距**（`0–32px`，默认 `8px`，保留 0 值），通过 `dock-motion.js` 与 `dock:set-layout` 实时预览且不改变独立设置窗口边界；“恢复默认”同步恢复全部 4 项。在默认关闭的系统信息栏中补充 `Wi-Fi`、`蓝牙`、`显示` 三个轻量 `ms-settings:` 快捷入口，并确保仅开启状态栏歌词时自动隐藏系统信息芯片。
- **启动台快捷计算与系统指令**：新增无 `eval` 递归下降算式解析器与快捷指令模块 `renderer/quick-tools.js`（支持 `+ - * / % ^`、括号、全角符号与精度去噪，拒绝纯数字、除零、超大幂次与危险字符），在启动台搜索框输入算式即时显示结果并回车复制；支持 `任务管理器` / `rwglq`、`Windows 设置`、`控制面板`、`显示器`、`声音`、`Wi-Fi`、`蓝牙`、`卸载`、`系统计算器`、`程序坞设置` 与 `http(s)://` 网址直达，不影响应用浏览列表与分类计数；主进程 `open-target` 精确白名单放行 `taskmgr.exe`、`control.exe`、`calc.exe`。

## 本机已验证

宿主：`macOS arm64`，Node `v24.14.0`，Electron `44.8.0`；**不是 Windows 11 实机验收**。

- **Node 单元测试**（`tests/*.test.cjs`）：macOS 本机 **132 项中 130 通过、2 跳过、0 失败（287 ms）**；GitHub Actions `windows-latest` CI（[Run #49201767228](https://github.com/Mark-shuai/lume-dock-windows/actions/runs/49201767228)）已实测通过 **全部 132 项单元测试**（含真实 Windows PowerShell `icon-alpha.test.ps1` 与 `session-monitor.ps1` C# 编译检查）及 `npm run test:upgrade`（`upgrade-uninstall.test.ps1` + `stop-installed-app.test.ps1`）。
- **Electron 回归套件（逐个运行）全部通过**：`folder-stack`、`launcher`、`settings`、`power`、`drop`、`context-menu`、`auto-hide`、`categories`、`dedup`、`custom-icons`、`library`、`material`、`appearance`、`regressions`、`features`、`integration`、`ui-smoke`、`performance`（1,000 应用 × 80 次搜索 `151.1 ms`，`searchMerges: 0`，`preferenceLibrarySerializations: 0`）、`stability`（1,000 应用 40 轮 GC 堆 `1.84 -> 1.89 MiB`）、`quit`（`app` 与 `ipc` 双模式）以及 `verify:windows -- --smoke`。
- **Windows x64 交叉构建与核验**：通过指定入口 `scripts/build-windows.cjs` 构建 `dist/Lume-Dock-Setup-0.12.16-x64.exe`（`115,215,604` 字节，SHA-256 `a8450807d400dd18c53a3a79018545a8118abe7eb8b69ef96b17489cfe9fdae8`）与 `dist/win-unpacked/`；`app.asar` 中全部 60 个打包文件（含新增 `folder-stack.js`、`renderer/quick-tools.js`）逐字节比对零差异，主程序 `Lume Dock.exe` PE 架构为 `0x8664`（Windows x64），详见 [构建校验](artifact-verification-0.12.16.json)。未配置代码签名证书。

## 尚待 Windows 11 实机验证

请将 `0.12.16` 源码或安装包放到 Windows 11 主机，按 [0.12.16 Windows 实机步骤](windows-validation-0.12.16.md) 完成 `npm run verify:windows -- --quick`（已纳入 `stacks` 套件）、60 分钟常驻采样及真实桌面交互验收。
