# Codex Prediction Archive

[简体中文](#简体中文) · [Windows x64 downloads](https://github.com/wzhs-114/codex-prediction-archive/releases) · [Windows guide](windows/START.md) · [Privacy](#privacy)

**Keep typing while Codex replies.** When you type early, the suggestion in the editor can disappear. This companion shows the [prediction Codex already generated](https://help.openai.com/en/articles/20001601-composer-predictions) above your draft. Read it, copy it, or keep writing. You decide what to send.

**[Download v0.5.3 for Windows x64](https://github.com/wzhs-114/codex-prediction-archive/releases/download/v0.5.3/Codex-Prediction-Archive-v0.5.3-windows-x64.zip)** · Copy a phrase, insert at the cursor or send just the prediction. Your draft stays in view.

![Keep typing as a prediction arrives, copy a phrase, insert and undo, then send a saved prediction without losing the draft](docs/demo-en.gif)

*Offline demo with the real panel and sample text. Copying and sending are simulated.*

### What changed in v0.5.3

- **Sending** keeps track of pending requests while you copy. If insertion succeeds but sending fails, return to the draft without inserting the prediction twice. Holding Space across the end of a reply no longer turns an insert into a send.
- **History** saves predictions more reliably when you switch chats quickly. Clearing a chat now prevents its last saved prediction from returning when Codex replays the same cached result.
- **The panel** follows the editor as the sidebar moves. **Windows Setup** keeps your shortcut choices when you retry an upgrade and can restore missing files from the original build.

## Try it on Windows

**Windows x64 · Microsoft Store.** The launcher detects the installed package and checks the renderer interfaces at runtime. Major interface changes may still require an update. The ZIP includes the runtime.

> [!IMPORTANT]
> Use a trusted computer. The unsigned launcher opens a local debugging port that other programs on this computer could use to control Codex. Fully quit Codex to close it, even if the panel fails to load. New users start with **30 days of unencrypted local history**.

1. Download the **Windows x64 ZIP** from [Releases](https://github.com/wzhs-114/codex-prediction-archive/releases). Extract the whole folder, including `app`. GitHub’s source archives omit the launcher.
2. Save your work and fully quit Codex, including its tray icon. Double-click **`Codex Predictions.exe`**. Existing windows stay untouched.
3. In a local chat with predictions enabled, start typing during a reply. A new prediction opens above your draft by default. If the panel is collapsed, click the prediction button to open it.

### Choose what the button does

Click the copy icon for the whole prediction, or drag to select a phrase and press Ctrl+C or click the icon. The panel and history details share the same action.

| Action | What happens when you click |
| --- | --- |
| **Insert only** (default) | Insert at the cursor without using the clipboard. Undo with Ctrl+Z. |
| **One-click send** | Insert, then send the entire draft **including existing text and attachments**. During a reply the button only inserts. |
| **Send prediction only** | Submit the displayed prediction separately, keeping your draft and attachments. Unavailable during a reply. |

Only choose a send option if you want a click to start a real turn. Review the full prediction first. Selecting text affects copying only. If delivery is uncertain, check the conversation before trying again.

**Edit draft** returns you to text already inserted. **Re-enable** resets the button after an uncertain submission. Neither action sends a message.

After a full quit, use this launcher for the panel or the official Start menu entry for the regular app.

## Windows startup

The Windows ZIP includes all three tools. Versions before v0.4.0 are portable only.

| I want to… | Open |
| --- | --- |
| Try the panel without changing shortcuts | **`Codex Predictions.exe`** |
| Start Codex from the tray and check the companion’s status | **`Codex Predictions Tray.exe`** |
| Create a shortcut, manage sign-in or upgrade in place | **`Codex Predictions Setup.exe`** |

Setup can add a new desktop shortcut or back up and redirect one you select. Uncheck it and apply to restore the original. Pinned items and custom launchers stay unchanged.

<details>
<summary><strong>Example</strong> · Start the tray at sign-in and open Codex later</summary>

After installing with Setup, right-click the tray icon. Enable **Run tray at sign-in** and leave **Start Codex with predictions at sign-in** off. Both switches also appear in the panel’s settings and take effect at your next Windows sign-in.

![Example tray menu with only Run tray at sign-in selected](docs/signin-en.png)

If the tool detects another Codex launcher at sign-in, it skips its own Codex launch. The tray can still run. Exiting the tray leaves your current session open.

</details>

In Setup, **Check for updates** queries GitHub only when you click it. Results include Windows previews. Downloads and installation are manual.

To upgrade, exit the tray, close Setup and fully quit Codex. Extract the new ZIP to an empty folder and run **the new Setup**. Choose **Upgrade** to keep your shortcuts, settings and history. Portable users can launch from the new folder. [Recovery and removal](windows/START.md#sign-in-tray-and-updates)

## Predictions and history

- **History** lists saved predictions for this chat. Click a row for the full text or hover over the time for the date and seconds.
- In **Settings**, choose a top-right icon, a status label or an inline icon (beta). The inline icon moves to the top right when space is tight. Choose **Full width** or **Fit content** independently.
- **Automatically** opens the reader on a fresh prediction. A cached prediction stays closed. Hovering reveals a hidden button and clicking opens it. Opening never submits text.
- Predictions may arrive late or never appear. Reading predictions makes no extra model requests. It can skip background chats or predictions whose ownership it cannot verify. A saved prediction says nothing about what you actually sent or approved.

[Research note: Can a completed turn produce a second prediction event?](docs/research/composer-prediction-resume.md) Includes two anonymized datasets and a reproducible count of events after resume.

## Privacy

Hiding the panel keeps your recording preference unchanged. Under **Settings → Local history**, choose **1, 7, 30 or 90 days** or turn recording off. Turning it off keeps existing entries. To delete this chat’s history, turn recording off first, then confirm **Clear this chat**.

<details>
<summary>What is stored on my computer?</summary>

The launcher stores the first saved prediction per turn, its timestamp, settings and hashed account, user, host, chat and turn identifiers in `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite`. Keep this database and its sidecar files private. The companion does not save drafts, credentials or chat transcripts. Codex maintains its own cache.

When you clear the latest saved prediction or it expires, a hashed marker for that account and chat keeps the same cached result from reappearing in history. The marker contains no text or timestamp. Saving a new prediction in that chat removes it. Versions before v0.5.3 ignore this marker.

</details>

[Tests and manual modes](docs/development.md) · [Build for Windows](windows/BUILD.md) · [Report an issue using sample text](https://github.com/wzhs-114/codex-prediction-archive/issues)

Independent project, unaffiliated with OpenAI. The source is licensed under the [MIT License](LICENSE). For releases through v0.5.0, see the license bundled with each release. Bundled Node.js notices are in `app/NODE-LICENSE.txt`.

Community link · [LINUX DO](https://linux.do/)

---

## 简体中文

[English](#codex-prediction-archive) · [下载 Windows x64 版](https://github.com/wzhs-114/codex-prediction-archive/releases) · [启动与故障排查](windows/START.md#简体中文) · [本地记录与隐私](#本地记录与隐私)

**趁 Codex 还在回答，先把下一句话写下来。** 提前打字时，输入框里的灰字可能会消失。只要 Codex 已经生成了可读取的[自动预测](https://help.openai.com/en/articles/20001601-composer-predictions)，你就能在草稿上方展开它。想看就看，想复制就复制，不用先删掉自己写的半句话。

**[下载 v0.5.3 Windows x64 完整版](https://github.com/wzhs-114/codex-prediction-archive/releases/download/v0.5.3/Codex-Prediction-Archive-v0.5.3-windows-x64.zip)** · 边打字边看预测，可以拖选复制、在光标处插入，也可以只发预测、保留草稿。

![打字时查看新预测，拖选复制、插入撤销，再从历史中只发一条预测，保留原稿](docs/demo-zh.gif)

*真实面板的离线演示，使用示例对话，复制和发送均为模拟。*

### v0.5.3 更新内容

- **发送**过程中点复制，仍能看到发送进度。预测已插入但发送失败时，可以直接回到草稿，不会重复插入。按住空格跨过回复结束时，松手不会触发发送。
- **历史记录**在快速切换对话时更少漏记。清空后，即使 Codex 再次提供同一回合的相同缓存，最后一条已删除的预测也不会重新入库。
- **面板**在侧栏开合时保持与输入框对齐。**Windows 设置程序**在升级重试时保留快捷方式选择，还能用原安装包补齐缺失文件。

### 第一次使用

**适用于 Windows x64 微软商店版 Codex。** 自动识别当前安装包并检查桌面接口。接口发生不兼容变化时仍需适配。运行环境已随包提供。

> [!IMPORTANT]
> 请在可信电脑上使用。启动器尚未签名，会开启本机调试端口，其他本机程序可能借此控制 Codex。即使面板没加载成功，也要完全退出 Codex 才能关闭端口。新用户默认开启本地记录，**预测原文以明文保存 30 天**。

1. 从[发布页](https://github.com/wzhs-114/codex-prediction-archive/releases)下载 **Windows x64 完整 ZIP**，连同 `app` 文件夹一起解压。GitHub 自动生成的源码包不含启动器。
2. 保存工作，完全退出 Codex，包括托盘里的实例。双击 **`Codex Predictions.exe`**。如果已有窗口在运行，启动器会保留原窗口并停止启动。
3. 在启用了自动预测的本地对话里，趁回复还在进行就开始打字。默认情况下，新预测会在草稿上方自动展开。面板收起时，点预测按钮即可打开。

### 选择按钮操作

点复制图标可复制全文。拖选后按 Ctrl+C 或点复制图标可只复制一段。单击正文不会改动剪贴板。本轮预测与历史详情共用以下按钮设置。

| 按钮操作 | 点击效果 |
| --- | --- |
| **只输入**（默认） | 在光标处插入，不占用剪贴板。按 Ctrl+Z 可单独撤销。 |
| **一键发送** | 先插入预测，再发送**整个草稿和所有附件**。对话运行时只输入。 |
| **只发预测** | 单独提交显示的预测，保留草稿和附件。对话运行时不可用。 |

选区只影响复制。点击发送前请核对完整内容，这会发起真实请求。如果显示「请核对」，先检查对话再决定是否重试。

点「回到草稿」会回到已插入预测的输入框。「点此恢复」只恢复按钮。两者都不会发送消息。

完全退出后，想用预测面板就从这个入口启动，想用原版就从开始菜单打开官方应用。

### 选择启动方式

Windows 完整版包含以下三个程序。v0.4.0 之前的版本仅支持便携启动。

| 你想做什么 | 打开哪个文件 |
| --- | --- |
| 直接试用，保留现有快捷方式 | **`Codex Predictions.exe`** |
| 从托盘启动 Codex，查看预测程序运行状态 | **`Codex Predictions Tray.exe`** |
| 创建快捷方式、管理登录自启或原位升级 | **`Codex Predictions Setup.exe`** |

可以创建独立桌面入口，也可以选中受支持的原有桌面快捷方式，先备份再接管。取消勾选并应用即可还原。任务栏固定项和自定义启动器保持原样。

<details>
<summary><strong>示例</strong> · 登录时只开预测托盘，用到时再打开 Codex</summary>

用 Setup 完成固定安装后，右键托盘图标，勾选「登录时启动预测托盘」，保留「登录时启动带预测的 Codex」为关闭状态。预测面板的齿轮设置里也能调整这两个开关，下次登录 Windows 时生效。

![托盘菜单示例，只勾选了登录时启动预测托盘](docs/signin-zh.png)

登录时若检测到其他 Codex 自启入口，本工具会跳过启动 Codex，托盘仍可独立运行。单独退出预测托盘，当前 Codex 和预测面板会继续运行。

</details>

在 Setup 中点击「**检查更新**」才会查询 GitHub，结果包含 Windows 预发布版。下载和安装均需手动操作。

升级时先退出预测托盘、关闭旧设置窗口并完全退出 Codex。把新版完整 ZIP 解压到空目录，运行**新包里的 Setup**，点「升级」即可保留快捷方式、配置和历史。便携用户从新目录直接启动即可。[恢复与卸载](windows/START.md#登录自启托盘与升级)

### 查看和回看预测

- **历史**显示当前对话保存过的预测。点开一条可读全文，悬停可查看精确到秒的本地时间。
- 在**齿轮设置**里可以选右上角图标、右上角就绪或内嵌图标（Beta）。底栏空间不足时内嵌图标会移到右上角。展开宽度可单独选同宽或自适应。
- 自动展开只在新预测到达时触发。恢复缓存不会弹出，悬停只显示入口，点击才展开。展开不会触发发送。
- 自动预测可能晚到，也可能没有。读取预测不额外请求模型，不保证收齐后台对话的预测。无法确认归属时会跳过。记录中的预测不能证明你发送或认可过其中的内容。

[研究记录：恢复旧对话后，同一回合会再次出现预测事件吗？](docs/research/composer-prediction-resume.md) 附两份脱敏数据和复算示例（英文）。

### 本地记录与隐私

隐藏面板不会关闭记录。在「齿轮 → 本地历史」里可以选择保留 **1、7、30 或 90 天**，也可以关闭记录。关闭后已有记录仍会保留。想删除当前对话的记录，先关闭记录，再点「清空本线程」并确认。

<details>
<summary>电脑上会保存哪些内容？</summary>

启动器使用 `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite`。数据库保存每轮首次收录的预测、时间、设置，以及经过哈希处理的账号、用户、宿主、对话和回合标识。请勿分享数据库及其附属文件。工具不保存草稿、凭据或完整聊天记录。Codex 自身的缓存单独管理。

清空或到期删除最新记录时，会为这个账号下的这条对话留一份哈希标记，避免同一回合的相同缓存重新写回历史。标记不含原文和时间，在这条对话下次成功保存新预测时移除。v0.5.3 之前的版本会忽略这份标记。

</details>

[测试与手动连接](docs/development.md#简体中文) · [构建 Windows 版](windows/BUILD.md) · [使用模拟文本反馈问题](https://github.com/wzhs-114/codex-prediction-archive/issues)

本项目独立开发，与 OpenAI 无隶属关系。当前源码采用 [MIT 许可证](LICENSE)。v0.5.0 及更早版本的许可见各自发布包。内置 Node.js 的许可及声明见 `app/NODE-LICENSE.txt`。

友情链接 · [LINUX DO](https://linux.do/)
