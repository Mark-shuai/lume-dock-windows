# Windows 11 实机复检：0.12.18

本版本针对 `0.12.17` 实机验收暴露的全部 P0/P1/P2 问题完成集中修复，请在 Windows 11 主机上按以下重点复检。

## 第一步：源码自动化检查（无需管理员权限）

1. 拉取 `v0.12.18` 源码（Node.js `>=22.12.0`），确保清除 `ELECTRON_RUN_AS_NODE` 环境变量并退出正在运行的 Lume Dock。
2. 执行：

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
npm ci
npm run verify:windows -- --quick
```

3. 核对 `reports\windows-*\summary.json`：
   - 非提权普通用户环境下 `unit` 套件（含真 Windows PowerShell 5.1 批量脚本解析测试 `windows-ps-scripts.test.cjs`）全部通过，不再因 `fs.symlink` 报 `EPERM` 中断；
   - `native-icons`、`performance`、`power`、`drop`、`context-menu`、`stacks`、`stability`、`quit`、`upgrade-logic`、`soak` 全部通过；
   - 补跑 `test:settings`、`test:launcher`、`test:features`、`test:appearance`、`test:ui` 在非整数缩放（如 `142.5%`）下也应全部通过。

## 第二步：0.12.18 重点回归验收

1. **「程序坞设置」独立窗口完整渲染**：安装 `Lume-Dock-Setup-0.12.18-x64.exe`（或运行便携版）后点击 Dock 最右侧齿轮图标，确认设置窗口立即显示全部控件、顶部标题栏与关闭按钮（不再出现 `#242428` 纯色空白）；若有任何运行期异常，检查 `%APPDATA%\lume-dock\runtime-errors.log` 与「导出诊断」JSON 中的 `recentErrors`。
2. **启动台全部应用与分类去重**：按 `Ctrl + Alt + Space` 打开启动台，确认不再出现「Windows 应用列表暂时无法读取」告警，「应用」分类正常收录本机全部系统注册应用（Win32 + UWP）与 `.lnk` 识别出的真实桌面程序，而非大量退化为「快捷方式」。
3. **之前被设置窗口空白阻塞的全部 `0.12.17` 功能**：
   - 左/右侧竖排停靠 + 自动隐藏；
   - 底部/竖排 Dock 直接拖拽排序 + 外部文件拖入；
   - 自定义快捷键录制 + 按需「检查更新」；
   - 开启「显示正在播放媒体」（SMTC）并验证真实播放器切歌与锁屏/退出零残留；
   - 导出脱敏诊断报告（验证不含隐私路径且包含 `recentErrors` 字段）。
4. **原目录覆盖升级与历史暂存清理**：从旧版原目录直接运行 `Lume-Dock-Setup-0.12.18-x64.exe` 覆盖升级，确认原有配置/固定列表保留且安装目录同级残留的空 `.lume-upgrade-*` 目录被自动清理。
