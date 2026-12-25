# Codex Prediction Archive

**Read a Codex suggestion without losing the draft you’ve already started.**

[简体中文](#简体中文) · [Try it offline](#try-it-offline) · [Privacy](#privacy) · [License](#license)

When you start typing, a suggestion in the composer can disappear. This unofficial companion gives the prediction its own panel above the editor. Read it, copy it, or keep writing. If you choose archive mode, you can also revisit earlier predictions in the same thread.

**Source preview · 0.2.0-rc.1 · Windows**

The panel follows Codex's light or dark theme. It uses English by default and switches to Simplified Chinese when Codex is in Chinese. No custom desktop theme is required. It only displays predictions the client has already received. It never requests a new prediction, inserts text into your draft, or sends a message.

![The full-width prediction panel shows a sample suggestion above a separate, unchanged draft](docs/panel.png)

*Actual panel in an offline browser fixture. Both the suggestion and draft are synthetic.*

## Try it offline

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

## Windows launcher trial

See [Windows test instructions](windows/START.md). With Codex fully closed, double-click **Codex Predictions.exe** to start the official Store app and the archive companion. The launcher keeps your normal profile and opens a random loopback debugging port. **Local programs can use this port to control the window.** Use a trusted computer and fully quit Codex to close the port. The launcher leaves existing windows and shortcuts alone. No theme, hooks or scheduled tasks are installed.

To [build the Windows folder](windows/BUILD.md) use the matching signed Node runtime and its license. This route targets Store package `26.1218.6710.0` on Windows x64. The same desktop build checks apply below.

## Manually connect to a test window

This preview targets the **local main window** of Codex for Windows, app version `26.1218.51550` (build `48034`, entry `/assets/348410.ae13680dc4.js`). It depends on private desktop interfaces. A client update can break compatibility. An unsupported build or ambiguous target prevents installation.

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

## Using the panel

- **Prediction** opens the current suggestion. **Ready** means a suggestion is available. While Codex is responding, **Previous** identifies a previous suggestion. A blank panel can simply mean that no matching suggestion has arrived.
- **Copy** or a click on the text copies the full suggestion. Drag to select text without triggering a copy. Use **History** to browse saved entries for this thread.
- **⚙** opens settings. Pick a visibility rule (always visible, hide during replies, or reveal on hover) independently of the layout (minimal, standard, or composer width). The choices take effect immediately.
- Under **Language**, choose **Follow Codex**, **English** or **中文**. The panel saves this preference locally and leaves prediction text unchanged.
- The control stays at the upper right in all layouts. Only hovering over the button reveals a hidden control. In full-width mode this also previews the prediction. Click the control to keep the panel open. You can also use **Tab**, **Enter** and **Esc**.
- Settings fit their contents. History scrolls inside the panel. Only expanding a long prediction uses the full available height.

## Privacy

Preview mode stores only display preferences in the app’s local storage. The manual archive command creates `prediction-archive.sqlite` beside `companion.mjs`. The Windows launcher uses `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite` across updates. **Prediction text is stored in plain text.** Use a private folder outside synced drives. Never share the database, its journal files or real prediction text in a bug report.

The database keeps hashed identity, host/thread and turn keys, timestamps, settings and the first recorded suggestion per turn. The companion does not read your draft, conversation transcript, login credentials or the official client database. It communicates with the specified loopback endpoint. Treat suggestions as untrusted text.

- Recording and retention settings apply to the current account and user. Retention options are **1, 7, 30 or 90 days**. Expiry runs when the database is opened, during access and periodically while the companion runs.
- Disabling recording keeps existing records. To remove the current thread’s history, choose **Clear this chat** and confirm. This leaves the desktop cache untouched. To prevent later reads from recording an available suggestion again, disable recording before clearing.

## Preview limits

The Node tests and standalone browser test use synthetic data. They do not establish live compatibility with your signed-in client, input method, system clipboard or theme.

- A prediction available only in the host cache may be omitted when its account and user cannot be verified.
- In a simulated editor hidden and then shown by a CSS class change, a pending prediction could still appear or be saved. The intended behavior for that transition is under discussion. Use preview mode if you do not want local history.

For reproducible issues, include your app build, mode, a short sequence of actions and the expected result. Use made-up text and remove personal details.

## License

Source available under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE). Section 2 specifies excluded parties and uses. This is an independent project with no affiliation with OpenAI.

---

## 简体中文

**草稿已经写到一半，还想看看刚才那条灰字建议？** Codex Prediction Archive 把客户端已经收到的预测放在输入框上方。你可以读完继续写，点击复制，或开启本地历史，稍后回到同一线程查阅。

当前发布的是 **Windows 源码预览版 0.2.0-rc.1**。面板跟随 Codex 的深浅色主题，默认英文，识别到中文界面后使用简体中文。可独立运行，无需安装罗德岛等主题。它只展示客户端自然收到的预测，不请求额外生成，不自动填入草稿，也不代你发送消息。上图使用真实面板，建议和草稿均为合成示例。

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

### Windows 轻量启动器试用

参阅[启动说明](windows/START.md)。完全退出 Codex 后双击 **Codex Predictions.exe**，即可启动商店版客户端和预测伴随程序。保留原有配置，使用随机的本机调试端口。**其他本地程序也可能通过该端口控制窗口。** 仅在可信电脑上使用，完全退出 Codex 后端口才会关闭。启动器不会替换旧图标、结束已有窗口或安装主题、钩子和计划任务。

[构建说明](windows/BUILD.md)中列出了所需运行时和许可。试用版仅适配 Windows x64 商店包 `26.1218.6710.0`，还需通过下方的桌面构建检查。

### 手动连接测试窗口

当前仅面向 Windows 版 Codex 的**本地主窗口**，应用版本 `26.1218.51550`，构建号 `48034`，入口为 `/assets/348410.ae13680dc4.js`。工具依赖桌面客户端内部接口，升级后可能失效。版本不匹配或无法唯一确定目标页面时，工具会拒绝挂载。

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

### 怎么用

- 点击「本轮预测」查看原文。「就绪」表示已有可读建议。回答进行时，「上轮」表示正在查看上一轮的内容。未收到符合条件的预测时，面板会留空。
- 点击正文或「复制」复制完整原文。拖选文字不会触发整段复制。「历史」用于查阅当前线程的记录。
- 点右上角齿轮，将「一直常驻、智能隐藏、始终默认隐藏」与「极简、标准、同宽」自由组合。设置即时生效。智能隐藏只在回答进行时默认收起。
- 在「界面语言」里选「跟随 Codex」「English」或「中文」。选择保存在本机，预测原文保持不变。
- 三种样式的按钮都在输入框右上方。隐藏时只有移到按钮本身才会唤出。同宽模式下悬停还会预览预测，移出后约 0.3 秒收起，点击按钮可固定展开。也可以用 **Tab** 聚焦、**Enter** 展开、**Esc** 收起。
- 设置页按内容调整高度，历史记录在面板内滚动。只有点开长预测的「展开全文」才会使用全部可用高度。

### 数据与隐私

一次性预览只在应用本地存储中保存显示偏好。手动历史命令在 `companion.mjs` 旁创建 `prediction-archive.sqlite`，Windows 启动器跨版本沿用 `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite`。**预测原文以明文保存在本机。** 请放在不会自动同步的私人目录，反馈问题时不要上传数据库及其附属文件或真实预测内容。

数据库保存身份、宿主与线程、来源轮次的组合摘要，以及时间、设置和每轮首次收录的预测。工具不读取草稿、完整对话、登录凭据或官方数据库。它只与指定的本机调试端点通信。预测内容始终按普通文本看待。

- 记录开关和保留期按当前账号与用户分别管理。可选 **1、7、30、90 天**。打开数据库、访问记录及运行期间会清理到期内容。
- 关闭记录不会删除已有数据。「清空本线程」需要再次确认，只清理当前线程的本地历史，宿主缓存仍会保留。若不希望后续重新读取时再次收录，先关闭记录再清空。

### 预览版的边界

Node 测试和独立浏览器测试均使用合成数据。实际登录环境、系统输入法、系统剪贴板和主题兼容性仍需实机验证。

- 仅存在于宿主缓存里的预测，如果无法核对所属账号和用户，可能不会显示或保存。
- 在模拟环境里，如果 CSS 类名变化让编辑器先隐藏再显示，之前发出的预测请求仍可能返回并显示或写入历史。这个场景的预期行为还在讨论中。如果不希望本地留存预测，请使用一次性预览。

反馈问题时，请附上客户端构建号、使用模式、操作步骤与预期结果。使用虚构文本，去掉个人信息。

### 许可

本项目采用 [MIT + NO CLAUDE License（MITNC-1.0）](LICENSE)，以源码可用方式发布。排除对象和使用限制见许可第 2 条。本项目由社区独立开发，与 OpenAI 无隶属关系。
