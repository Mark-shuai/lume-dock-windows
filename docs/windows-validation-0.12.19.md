# Windows 11 实机验证：0.12.19

本版本收口 `0.12.18` 实机复检中暴露的剩余 1 项 P1（`running-processes.ps1` 退出码 5）及全部 P2 细节。

## 重点验证项

1. **运行中应用圆点与 `runtime-errors.log` 零错误**：
   - 启动 `0.12.19`，打开任意已固定到 Dock 的桌面应用（如终端、浏览器、编辑器），等待 12 秒内确认 Dock 对应图标下方出现运行中圆点；
   - 检查 `%APPDATA%\lume-dock\runtime-errors.log`：不再出现每 12 秒一次的 `running-processes` `code: "5"` 报错。
2. **原生非整数 DPI（如 `142.5%`）下的全套自动化验证**：
   - 非提权终端执行 `Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue; npm run verify:windows -- --quick`：`stacks`（含 ±2px 容差）与 `soak`（6 秒轮询等待空闲释放）与全部 11 套件应全绿；
   - 原生 142.5% DPI 下执行 `test:settings`（动态非整数 DPI 窗口容差）与 `test:launcher`（公共 `safeCaptureToFile` 重试）均应直接通过。
3. **安装说明**：
   - 图形安装向导（双击 `Lume-Dock-Setup-0.12.19-x64.exe`）可正常安装与原目录覆盖升级到含空格路径（如 `E:\Software\Lume Dock`）；
   - 若使用 NSIS 静默命令行 `/S /D=...`，按 NSIS 内置规则 `/D=` 必须位于最后且不要加引号、路径建议不含空格。
