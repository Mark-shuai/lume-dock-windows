# 0.12.17：专属品牌图标、竖排停靠、底座直拖排序、自定义快捷键与 SMTC 媒体控制

## 本版实现

- **原创 MIT 多分辨率品牌图标 + 便携版自动发布**：生成 7 种尺寸（16/24/32/48/64/128/256px）的 `build/icon.ico` 与 `build/icon.png`，接入 `package.json`（主程序 EXE、NSIS 安装器/卸载器/向导页图标）、独立设置窗口与 Windows 托盘，消除默认 Electron 图标；升级 `.github/workflows/ci.yml`，在 `v*` Tag 发布时同时产出 `Lume-Dock-Setup-*-x64.exe`、`Lume-Dock-Portable-*-x64.zip` 与基于 Node 生成的 `SHA256SUMS.txt` 并自动发布 GitHub Release。
- **Dock 底部 / 左侧 / 右侧停靠（竖排模式）**：升级 `auto-hide.js`、`main.js`、`renderer/dock-motion.js`、`renderer/styles.css` 与设置面板“停靠位置”下拉，支持底部横排与左侧/右侧竖排（纵轴连续放大与邻近让位、纵轴滚轮与按钮滚动、气泡朝屏幕内侧展开、侧边连续自动隐藏通道），彻底避开底部 Windows 任务栏；启动台与文件夹堆栈展开时仍居中以充裕宽度展示。
- **Dock 底座直接拖拽排序**：为底座上的固定应用与分隔线启用内部拖拽（`application/x-lume-dock-item`），支持横排左右/竖排上下实时换位并持久化同步到设置列表，按 `Esc` 或失焦自动还原；与外部 OS 文件拖入（`Files`）完全隔离，绝不误触发拖放提示。
- **自定义全局快捷键 + 按需检查更新**：新增 `update-check.js`、`dock:set-shortcut` 与 `app:check-update`；设置面板提供启动台快捷键预设（含禁用选项）与“录制”实时按键捕获（强制至少一个修饰键，防冲突提示不崩溃）；底部栏新增“检查更新”按钮，仅在用户主动点击时查询 GitHub Releases 最新版本，校验官方仓库 URL 后可一键跳转下载，绝不后台静默联网。
- **Windows 实时媒体状态与控制（SMTC）**：新增 `scripts/media-session.ps1` 与 `windows-media.js`（默认关闭，仅在用户开启“显示正在播放媒体”时于 Windows 启用），通过内置 WinRT `GlobalSystemMediaTransportControlsSessionManager` 读取当前播放歌名/歌手与状态，提供上一首/播放暂停/下一首按钮；窗口隐藏、展开面板、锁屏/休眠或退出时立即释放辅助进程，并加入 `scripts/stop-installed-app.ps1` 定向清理白名单；诊断导出不包含曲目隐私内容。

## 本机已验证

宿主：`macOS arm64`，Node `v24.14.0`，Electron `44.8.0`；**不是 Windows 11 实机验收**。

- **Node 单元测试**（`tests/*.test.cjs`）：**141 项中 138 通过、3 跳过、0 失败（283 ms）**。3 项跳过均为依赖 Windows PowerShell 的专项检查（`icon-alpha.test.ps1`、`session-monitor.ps1` C# 编译、`media-session.ps1` 语法解析），推送后由 GitHub Actions `windows-latest` CI 真实执行。
- **Electron 回归套件（逐个运行）全部通过**：`settings`（含左/右竖排、自定义快捷键、检查更新、SMTC 媒体条控制）、`drop`（含底座直拖排序）、`folder-stack`、`launcher`、`power`、`context-menu`、`auto-hide`、`categories`、`dedup`、`custom-icons`、`library`、`material`、`appearance`、`regressions`、`features`、`integration`、`ui-smoke`、`performance`（1,000 应用 × 80 次搜索 `157.8 ms`，`searchMerges: 0`，`preferenceLibrarySerializations: 0`）、`stability`（1,000 应用 40 轮 GC 堆 `1.88 -> 1.93 MiB`）、`quit`（`app` 与 `ipc` 双模式）以及 `verify:windows -- --smoke`。
- **Windows x64 交叉构建与核验**：通过指定入口 `scripts/build-windows.cjs` 构建 `dist/Lume-Dock-Setup-0.12.17-x64.exe`（`115,832,790` 字节，SHA-256 `2b6c6e1e1f7a3e4100fff573f44c6d4abbfbf2456972469aa7848b22de7cb4bd`）与 `dist/win-unpacked/`；构建日志确认自定义 `build/icon.ico` 已注入主程序与安装器（无默认 Electron 图标警告）；`app.asar` 中全部 65 个打包文件逐字节零差异，`Lume Dock.exe` 为 `0x8664`（Windows x64），详见 [构建校验](artifact-verification-0.12.17.json)。未配置代码签名证书。
- **GitHub Actions `windows-latest` CI 实测验证**：在真实 Windows Runner 上全绿通过（包含全部 141 项单元测试、PowerShell 5.1 升级/卸载脚本测试 `npm run test:upgrade`，以及由原生 `makensis.exe` 构建的 `Lume-Dock-Setup-0.12.17-x64.exe`、`Lume-Dock-Portable-0.12.17-x64.zip` 与完整两行 `SHA256SUMS.txt`；本次同时修复了 `scripts/installer.nsh` 与 `scripts/prepare-nsis.cjs` 中 Windows `makensis.exe` `File` 指令的正斜杠路径兼容性问题）。

## 尚待 Windows 11 实机验证

请将 `0.12.17` 源码或安装包放到 Windows 11 主机，按 [0.12.17 Windows 实机步骤](windows-validation-0.12.17.md) 完成实机验收。
