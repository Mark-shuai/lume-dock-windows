# 0.12.15：P1 稳定性收口、高频桌面交互与开源发布合规

## 本版实现

- **P1-1 锁屏与休眠统一暂停/恢复**：新增 `power-state.js` 并在 `main.js` 接入 `powerMonitor`，合并 `lock-screen`/`unlock-screen` 与 `suspend`/`resume` 状态（唤醒仍停留在锁屏画面时保持暂停；Modern Standby 解锁或桌面托盘/快捷键交互时安全自愈）。锁屏/休眠时统一暂停自动隐藏轮询、`fullscreen-monitor.js` 常驻 PowerShell、`app-icon-reader.js` 短时图标读取器、`icon-service.js` 并发队列（递增 `epoch` 避免中断请求污染负缓存）、运行标记与电池 IPC，并通知渲染进程同步暂停 `dockMotion`、启动台图标观察、运行标记、时钟、电池与歌词轮播。解锁/唤醒后重测屏幕与设置窗口边界，自动恢复定时器与可见区缺失图标。
- **P1-2 开始菜单目录变更防抖失效**：更新 `windows-apps.js`，在 Windows 上通过原生 `fs.watch({ recursive: true, persistent: false })` 监听个人与公共开始菜单 `Programs` 目录，以 1.5 秒防抖合并事件并仅置惰性失效标记（绝不主动后台拉起 PowerShell）；已失效状态下以 O(1) 忽略后续风暴事件；目录异常时静默关闭 watcher 降级回手动刷新与 60 秒 TTL；失效重扫失败保留旧缓存；退出时释放全部句柄。
- **P1-3 产品内一键脱敏诊断导出**：新增 `diagnostics.js` 与设置底部“导出诊断”按钮，复用 `reports` 字段与 `KiB` 单位输出版本、系统、多显示器 DPI `scaleFactor`、`app.getAppMetrics()` 进程快照、电源状态、活跃辅助进程计数、非隐私偏好（含已脱敏的 `displayMode`）与各类计数；强制脱敏路径与用户名，排除私人歌词文本、应用路径、自定义图标与原始 PID，限制最大 256 KiB，完全本地保存不上传。
- **中文拼音搜索与常用频次加权**：更新 `renderer/app-search.js`、`renderer/app.js`、`renderer/launcher.js`。基于 V8/Chromium 内置 `Intl.Collator('zh-CN-u-co-pinyin')` 与 413 音节锚字表（经 20,892 个汉字验证，零外部依赖）及常用多音字表支持全拼、声母首字母、混合输入与中英混排；复用 `lume-dock-recent-v1` 记录启动次数 `count`（1..9999），在搜索时提供封顶 35 分的对数频次与近期加权，不越级破坏精确/前缀匹配。
- **拖拽打开、安全拖入回收站、轻弹动效与一键外观预设**：新增 `dock-drop.js`，支持文件拖至 `.exe`/`.lnk` 图标用该程序打开（`shell.readShortcutLink` 免 PowerShell 解析，拒绝脚本/URL）、拖至回收站图标调用 `shell.trashItem` 安全移入回收站（拦截盘符根、系统目录、桌面与用户数据根目录）；成功启动时在图片层播放单次 560ms 轻量弹跳（遵循关闭放大、减少动态效果与隐藏/锁屏清理）；设置面板新增 4 套一键苹果风外观预设（默认深灰、银灰浅色、通透玻璃、沉稳高对比）。
- **Dock 图标轻量原生右键菜单**：新增 `dock-context-menu.js` 与 `dock:context-menu` / `reveal-target` IPC，使用 Electron 原生 `Menu.popup()` 弹出（永不被透明窄窗口裁切、打开期间暂停自动隐藏、防重入、退出前主动关闭）：固定应用支持打开、在文件夹中显示（优先解析 `.lnk` 真实目标）、更改图标、取消固定（保留在全部应用）；分隔线支持移除；回收站支持打开与确认后清空；全部应用与设置提供快捷操作。
- **多显示器停靠选择**：新增 `display-target.js` 与 `dock:get-displays` / `dock:set-display-mode` / `displays:changed` 接口，设置面板新增“停靠显示器”下拉选择，支持主显示器、指定显示器（兼容左侧负坐标副屏与不同缩放比例）及跟随鼠标所在显示器；监听 `display-added` / `display-removed` / `display-metrics-changed`，外接显示器拔出时自动安全回退主屏并保留原偏好占位；展开启动台或右键菜单期间锁定当前显示器，锁屏/休眠时暂停轮询，非跟随模式且关闭自动隐藏时保持 0 定时器。
- **原创 MIT 默认图标替换与 GitHub Actions Windows CI**：将 `renderer/assets/macos/` 下全部 17 张默认 PNG 图标替换为原创 256×256 RGBA 苹果风格矢量渲染资产，更新 `NOTICE.md` 与 `sources.json` 纳入项目 MIT 许可证；新增 `.github/workflows/ci.yml`，在 `windows-latest`（Node 22）自动执行 `npm test`（含真实 Windows PowerShell C# 透明通道编译测试）与 `npm run test:upgrade`，并支持 `workflow_dispatch` 手动构建上传 Windows x64 安装包 Artifact。

## 本机已验证

宿主：`macOS arm64`，Node `v24.14.0`，Electron `44.8.0`；**不是 Windows 11 实机验收**。

- **Node 单元测试**（`tests/*.test.cjs`）：**123 项中 122 通过、1 跳过、0 失败（203 ms）**。跳过项为依赖 Windows PowerShell 编译 C# 透明通道转换器的既有 `icon-alpha` 用例（转换器未改动，推送后将由 GitHub Actions `windows-latest` 自动执行验证）。
- **Electron 回归套件（逐个运行）全部通过**：`power`、`drop`、`context-menu`、`settings`、`launcher`、`auto-hide`、`categories`、`dedup`、`custom-icons`、`library`、`material`、`appearance`、`regressions`、`features`、`integration`、`ui-smoke`、`performance`（1,000 应用 × 80 次搜索 `158.2 ms`，`searchMerges: 0`，`preferenceLibrarySerializations: 0`）、`stability`（1,000 应用 40 轮 GC 堆 `1.80 -> 1.84 MiB`）、`quit`（`app` 与 `ipc` 双模式）以及 `verify:windows -- --smoke`。
- **Windows x64 交叉构建与核验**：通过指定入口 `scripts/build-windows.cjs`（保留 `scripts/prepare-nsis.cjs` 升级补丁）构建 `dist/Lume-Dock-Setup-0.12.15-x64.exe`（`115,207,767` 字节，SHA-256 `1e13a594d88c2590d368d1c582e0af49cc290518defc64415696992687cf3058`）与 `dist/win-unpacked/`；`app.asar` 中全部 58 个打包文件（含新增 `power-state.js`、`dock-drop.js`、`diagnostics.js`、`dock-context-menu.js`、`display-target.js` 及 17 张原创 MIT 默认 PNG）逐字节比对零差异，主程序 `Lume Dock.exe` PE 架构为 `0x8664`（Windows x64），详见 [构建校验](artifact-verification-0.12.15.json)。未配置代码签名证书。

## 尚待 Windows 11 实机验证

请将 `0.12.15` 源码及构建产物拷贝到 Windows 11 主机，按照 [0.12.15 Windows 实机步骤](windows-validation-0.12.15.md) 完成：

1. `npm run verify:windows -- --quick`（已纳入新增 `power`、`drop`、`context-menu` 套件与全部 123 项单元/原生测试）及默认 60 分钟常驻采样；
2. 真实安装版原目录升级（`dist/Lume-Dock-Setup-0.12.15-x64.exe`）、`Win+L`/睡眠唤醒、开始菜单新增快捷方式自动失效、中文软件拼音搜索与输入法组合态、Explorer 拖拽到 `.exe`/`.lnk`/回收站、Dock 图标原生右键菜单定位 `.lnk` 目标、多显示器停靠与热插拔回退、一键诊断导出脱敏核对与托盘彻底退出。
