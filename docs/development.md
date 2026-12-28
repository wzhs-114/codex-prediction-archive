# Developer guide

Use **Node.js 24** with npm. Run these commands from the repository root. The build and tests do not need a Codex account, a running desktop app or an API key.

```powershell
npm ci --ignore-scripts
npm run build
npm test
```

For the separate, headless UI test, point `CHROME_PATH` at an installed Chromium-based browser. The test opens an isolated page with synthetic data.

```powershell
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:panel
```

## Manually connect to a test window

The Windows launcher resolves the registered x64 package under the official Codex family and checks the running process against its registered executable. The top-level app must have one loaded `348410.<hash>.js` entry and compatible prediction, identity, connection and turn exports. Hashes may change. A new entry ID, missing export, ambiguous registration or ambiguous page requires inspection. Passing the probe cannot guarantee unchanged behavior.

> [!IMPORTANT]
> The manual commands below require a verified debugging endpoint for your own trusted test window, bound to `127.0.0.1`. Debugging access gives control of the page. These commands do not launch Codex or open a port.

After building, choose **one** mode. In PowerShell, enter your verified port once (1024–65535).

```powershell
$port = Read-Host 'Local Codex test port'
```

| Mode | Command | What happens |
| --- | --- | --- |
| Preview | `node preview.mjs preview $port` | Attaches once and exits. The panel stays on the page without a history database. |
| Archive | `node companion.mjs $port` | Keeps a local process running. **Recording starts enabled for a new identity**, with 30 days of retention. |
| Detach | `node preview.mjs detach $port` | Removes the panel. Existing history and preferences stay on disk. |

Detach before switching modes. Use **Ctrl+C** in the archive terminal to stop it and request removal. If the connection drops, the panel tries to detach after about 15 seconds without a heartbeat. Suspended page timers can delay this. After a page reload, attach again.

The manual archive command stores `prediction-archive.sqlite` beside `companion.mjs`. Preview mode uses only the app’s local display preferences. For the portable launcher, see [Windows startup](../windows/START.md).

## Rebuild the demo

With FFmpeg (libx264 and GIF) on PATH and the browser path set as above, run `node tools/render-demo.mjs`. The recorder drives the bundled panel in an isolated sample chat. It verifies new predictions over a draft, partial copying, insertion and undo, history lookup in an in-memory SQLite database, and standalone submission to a local test callback. No real clipboard, desktop profile or message transport is used.

Review the GIF and silent MP4 under `.work/demo-panel/{en,zh}/` before replacing `docs/demo-en.gif` and `docs/demo-zh.gif`. Use `--en` or `--zh` for one language, `--proof` for just the key frames under `proof-en` or `proof-zh`, or `--stills` to skip encoding. Keep all examples synthetic.

## 简体中文

### 离线体验

使用带 npm 的 **Node.js 24**，在仓库根目录执行以下命令。构建和测试无需登录 Codex、启动桌面客户端或提供 API Key。

```powershell
npm ci --ignore-scripts
npm run build
npm test
```

如需运行独立界面测试，将 `CHROME_PATH` 指向本机已安装的 Chromium 系浏览器。测试使用无头浏览器和隔离的合成页面。

```powershell
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:panel
```

### 手动连接测试窗口

Windows 启动器按官方包家族解析已注册的 x64 版本，并核对运行进程与商店包路径。主页面必须有唯一已加载的 `348410.<哈希>.js` 入口，且预测、身份、连接与回合接口可用。资源哈希可以变化。入口编号变化、接口缺失、安装身份或页面不唯一时停止接入。通过接口检查不能保证后续行为完全相同。

> [!IMPORTANT]
> 下方手动命令要求你自己的可信测试窗口已经提供仅绑定到 `127.0.0.1` 的本机调试端口。调试连接具有页面控制权限。这些命令不会启动 Codex 或开启端口。

完成构建后，在 PowerShell 中输入已核实的端口号，范围为 1024 至 65535。随后选择一种模式。

```powershell
$port = Read-Host '本机 Codex 测试端口'
```

| 模式 | 命令 | 效果 |
| --- | --- | --- |
| 一次性预览 | `node preview.mjs preview $port` | 挂载后命令退出，面板继续显示，不打开历史数据库。 |
| 本地历史 | `node companion.mjs $port` | 保持本地进程运行。**新身份首次使用默认开启记录**，保留 30 天。 |
| 卸载面板 | `node preview.mjs detach $port` | 移除面板，保留已有历史和显示偏好。 |

切换模式前先卸载。在历史模式的终端按 **Ctrl+C** 可停止运行并请求卸载。断线后约 15 秒没有心跳时，面板会尝试自行卸载，页面计时器暂停可能使它延后。刷新页面后需要重新挂载。

手动历史命令在 `companion.mjs` 旁创建 `prediction-archive.sqlite`。一次性预览只保存显示偏好。便携版的存储路径见[启动说明](../windows/START.md)。

### 重新录制演示

安装支持 libx264 和 GIF 的 FFmpeg，沿用上方的浏览器路径，在仓库根目录运行 `node tools/render-demo.mjs`。脚本在隔离的示例对话里操作真实面板，检查草稿上方出现的新预测、拖选复制、插入和撤销、内存 SQLite 历史回看以及只发预测时保留草稿。剪贴板和提交使用模拟回调，不连接真实桌面或发送消息。

中英文动图和无声视频在 `.work/demo-panel/{en,zh}/`。确认效果后再替换 `docs/demo-en.gif` 和 `docs/demo-zh.gif`。可用 `--en` 或 `--zh` 单独录制，`--proof` 只在 `proof-en` 或 `proof-zh` 下预览关键帧，`--stills` 可跳过编码。请使用虚构示例。
