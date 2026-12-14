# 0.12.19：收口 Windows 11 实机复检剩余 P1/P2 瑕疵

## 本版修复（对应 `0.12.18` Windows 11 实机复检报告）

- **[P1] 修复 `running-processes.ps1` 部分 Windows 11 环境下退出码 5（`ERROR_ACCESS_DENIED`）**：`scripts/running-processes.ps1` 改为优先使用零 WMI、零 `Add-Type` 的 `.NET` `[System.Diagnostics.Process]::GetProcesses()` 逐进程 `try/catch` 读取 `MainModule.FileName` 并及时 `Dispose()`（约 15ms），彻底规避非提权或受限 WMI 环境下 `Get-CimInstance Win32_Process` 权限报错；仅当返回 0 条时再 `try/catch` 兜底 `Get-CimInstance`。同时在 `windows-processes.js` 为无 stdin 调用补齐 `-InputFormat None`，并在 `windows-processes.js`、`app-identities.js`、`windows-icons.js` 完整透传 `stderr` / `signal` / `killed`；在 `tests/windows-ps-scripts.test.cjs` 新增 `running-processes.ps1` 静态检查与真 Windows PowerShell 5.1 实测断言。
- **[P2] 修复 `runtime-errors.log` 与导出诊断被 Base64 `-EncodedCommand` 截断**：`diagnostics.js` 的 `redactText()` 先将 `-EncodedCommand <base64>` 折叠为 `-EncodedCommand <base64>` 再截断长度，避免 1000+ 字符命令参数淹没真正报错原因；`sanitizeRecentErrors()` 与 `main.js` 的 `recordRuntimeError()` 独立保留脱敏后的 `stderr`（最多 400 字符）、`signal` 与 `killed` 字段，并在 `tests/diagnostics.test.cjs` 补充单测回归。
- **[P2] 加固 Electron 截图重试与非整数 DPI / 空闲回收回归测试**：新增共用 `tests/safe-capture.cjs`（`invalidate()` + 最多 3 次重试 + 遇到瞬时 `UnknownVizError` 告警跳过不致死），统一接入 `ui-smoke`、`launcher-ui`、`settings-ui`、`appearance-ui`、`features-ui`；补齐 `tests/folder-stack-ui.cjs` 遗漏的 Dock 高度 ±2px DPI 容差；`tests/settings-ui.cjs` 针对非整数 DPI（如 `142.5%`）无边框窗口往返微膨胀采用自适应容差（整数 DPI 维持严格 ±2px）；`tests/windows-soak.cjs` 将 2300ms 固定等待改为最长 6 秒轮询 `waitForIdleRelease(6000)`。
- **[文档] 补充 NSIS `/S /D=...` 静默安装路径提示**：在 `README.md` 注明 NSIS 静默命令行参数 `/D=` 需置于末尾、不带引号，且目标路径含空格时建议使用图形向导或不含空格路径，避免覆盖安装偏移。

## 本机已验证

宿主：`macOS arm64`，Node `v24.14.0`，Electron `44.8.0`。

- **Node 单元测试**（`tests/*.test.cjs`）：**144 项中 140 通过、4 跳过、0 失败（289 ms）**。4 项跳过均为 Windows PowerShell 专项测试（含新增的 `running-processes.ps1` 与批量脚本 PS 5.1 实测），由 GitHub Actions `windows-latest` CI 真实执行。
- **Electron 回归套件（逐个运行）全部通过**：19 套本机可执行 UI 回归（另 `test:windows-icons` 仅 Windows 跳过）+ `quit` 双模式 + `verify:windows -- --smoke` 全部通过（`performance` 1,000 应用 × 80 次搜索 `164.3 ms`；`stability` 40 轮 GC 堆 `1.89 -> 1.92 MiB`）。
- **Windows x64 交叉构建与核验**：通过指定入口 `scripts/build-windows.cjs` 构建 `dist/Lume-Dock-Setup-0.12.19-x64.exe`（`115,835,352` 字节，SHA-256 `46ca070ba935c65f1d8ebfaaa664ad6cf6fb8a25a34541d698f9696035f22736`），`app.asar` 内全部 64 个源码与资源文件逐字节零差异、`package.json` 版本 `0.12.19`，`Lume Dock.exe` 为 `0x8664`，详见 [构建校验](artifact-verification-0.12.19.json)。

## Windows 11 复检清单

详见 [0.12.19 Windows 复检说明](windows-validation-0.12.19.md)。
