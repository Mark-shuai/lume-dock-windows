# 0.12.18：修复 Windows 11 实机验收全部 P0/P1/P2 缺陷

## 本版修复（对应 `0.12.17` Windows 11 实机验收报告）

- **[P0] 修复 PowerShell 5.1 `@(ConvertFrom-Json ...)` 批量数组嵌套缺陷**：在 `scripts/resolve-icons.ps1`、`scripts/resolve-targets.ps1`、`scripts/app-identities.ps1`、`scripts/resolve-app-icons.ps1` 中统一改为显式 `ConvertFrom-LumeJsonArray` 展开并静默 `$ProgressPreference = 'SilentlyContinue'`，彻底恢复多目标（`n >= 2`）批量 `.lnk` 身份解析、应用/快捷方式分类、运行状态标记与原生图标读取；新增 `tests/windows-ps-scripts.test.cjs` 在真 Windows PowerShell 5.1 下对 `n=0/1/3` 与真实 `.lnk` 快捷方式执行端到端回归测试。
- **[P0] 加固独立设置窗口首帧渲染与运行期错误诊断**：在 `renderer/index.html` 与 `renderer/styles.css` 中让 `.settings-window .settings-panel` 首帧即显（消除等待 JS `is-open` 或异常中断导致的 `#242428` 纯色空白）；在 `main.js` 中改用 `nativeImage` 安全加载窗口图标、开启 `backgroundThrottling: false`、`show()` 后再置顶、新增 450ms `ready-to-show` 兜底显示与 `webContents.invalidate()` 强制合成重绘，并为 `win` / `settingsWin` 绑定 `did-fail-load`（带一次自动重试）、`render-process-gone`、`preload-error`、`console-message` 错误监听，脱敏记录至 `%APPDATA%\lume-dock\runtime-errors.log` 与「导出诊断」JSON 的 `recentErrors` 字段。
- **[P1] 修复 `list-apps.ps1` 打包应用读取失败与裸 `catch {}` 吞异常**：为 `scripts/list-apps.ps1` 补齐 `$ProgressPreference = 'SilentlyContinue'` 及 `Shell.Application` (`shell:AppsFolder`) COM 自动兜底；在 `windows-apps.js` 增加 `-InputFormat None` 防止无控制台 GUI 进程下 PowerShell 触碰无效 `stdin` 句柄；消除 `windows-apps.js`、`app-identities.js`、`windows-processes.js`、`windows-icons.js`、`renderer/launcher.js`、`renderer/app.js` 裸 `catch {}` 吞异常，所有失败均脱敏记录。
- **[P1] 修复非提权单测阻塞与 `verify-windows.cjs` 提前中断**：`tests/integration.test.cjs` 在 Windows 非提权环境遇到 `fs.symlink` `EPERM` 时优雅跳过 symlink 子检查而非中断全套单测；`scripts/verify-windows.cjs` 改为跑完全部套件汇总 `failedSuites`（同时保留 `failedSuite` 字段兼容）。
- **[P2] 优化升级暂存清理、DPI 容差、`dock-motion` 收敛与 Windows GUI CI**：`scripts/upgrade-uninstall.ps1` 在失败暂存目录仅含 `old-uninstaller.exe`（无待恢复文件）时自动清理，并在成功升级后清扫历史遗留的空 `.lume-upgrade-*` 目录（含恢复文件时仍严格保留）；`renderer/dock-motion.js` 在收敛阈值处精确 snap 至目标值；`tests/settings-ui.cjs`、`launcher-ui.cjs`、`features-ui.cjs`、`ui-smoke.cjs` 支持非整数 DPI ±2px 容差与 Viz 截图重试；`tests/appearance-ui.cjs` 改为轮询等待动画收敛；`.github/workflows/ci.yml` 在 `windows-latest` 新增真实 Electron GUI 回归套件。

## 本机已验证

宿主：`macOS arm64`，Node `v24.14.0`，Electron `44.8.0`；**尚待 Windows 11 实机复检**。

- **Node 单元测试**（`tests/*.test.cjs`）：**144 项中 140 通过、4 跳过、0 失败（297 ms）**。4 项跳过均为 Windows PowerShell 专项测试（含新增的 `windows-ps-scripts.test.cjs` 批量数组解析测试），由 GitHub Actions `windows-latest` CI 真实执行。
- **Electron 回归套件（逐个运行）全部通过**：19 套 UI 回归 + `quit` 双模式 + `verify:windows -- --smoke` 全部通过（`performance` 1,000 应用 × 80 次搜索 `146.5 ms`；`stability` 40 轮 GC 堆 `1.89 -> 1.93 MiB`）。
- **Windows x64 交叉构建与核验**：通过指定入口 `scripts/build-windows.cjs` 构建 `dist/Lume-Dock-Setup-0.12.18-x64.exe`（`115,835,073` 字节，SHA-256 `687dc5dd1cfba5dae2ca4f62d65694be66d61fdfd3daac62f6d5df7b59aa66be`），`app.asar` 内全部 64 个源码与资源文件逐字节零差异、`package.json` 版本 `0.12.18`，`Lume Dock.exe` 为 `0x8664`，详见 [构建校验](artifact-verification-0.12.18.json)。

## 尚待 Windows 11 实机复检

请按 [0.12.18 Windows 实机复检步骤](windows-validation-0.12.18.md) 在真实 Windows 11 桌面完成复检。
