# Codex Prediction Archive

**Keep typing while Codex replies. Read the prediction without clearing your draft.**

[简体中文](#简体中文) · [Windows downloads](https://github.com/wzhs-114/codex-prediction-archive/releases) · [Privacy](#privacy) · [Build from source](windows/BUILD.md)

Ever started typing a follow-up before Codex finished? The suggestion can disappear from the editor, or never show up there at all. This unofficial companion puts the prediction Codex already generated in a separate panel above your draft. Open it, copy the exact text, or keep writing. You decide what to send.

![A draft stays visible as the user opens, copies and revisits a prediction](docs/demo-en.gif)

*The real panel running in an offline sample conversation. The draft, predictions and clipboard are simulated. The demo uses Smart hide and Full width.*

## Start on Windows

**v0.4.0 · Windows x64 · Microsoft Store package `26.1218.6710.0` only.** The supported desktop build is `26.1218.51550` (48034). This tool depends on private desktop interfaces. An app update may require a new compatible build.

> [!IMPORTANT]
> Use a trusted computer. The launcher opens a random debugging port on `127.0.0.1`. Other programs on the same computer could use it to control the window. Fully quit Codex to close the port, even if the panel failed to load. Local history starts **on for 30 days** for a new user and stores prediction text **unencrypted**.

1. Get the Windows x64 ZIP from [Releases](https://github.com/wzhs-114/codex-prediction-archive/releases). Check the version on the release page. Versions before v0.4.0 are portable only. Extract the whole ZIP, keeping the included `app` folder beside the EXEs.
2. Save your work and fully quit Codex, including the tray icon. Double-click **`Codex Predictions.exe`**. It starts the official desktop using your normal profile. It leaves existing windows alone.
3. Open a local chat with [composer predictions](https://help.openai.com/en/articles/20001601-composer-predictions) enabled. Type your next thought while Codex is replying. When **Ready** appears, click **Prediction**. Your draft stays in the editor.

Use this launcher whenever you want the panel after a full quit. The optional **Codex Predictions Tray.exe** provides a right-click menu without opening Codex. To return to stock, quit completely and open Codex from the Start menu. The portable launchers leave shortcuts and the official installation alone. The three EXEs are unsigned.

### Optional Windows shortcuts and upgrades

- **Codex Predictions Setup.exe** can add a separate desktop shortcut or back up and redirect an eligible Codex desktop shortcut you select. Uncheck it and apply to restore the original. Pinned apps and custom launchers stay as they are.
- Managed shortcuts point to a fixed per-user installation. For an upgrade, exit the prediction tray and fully quit Codex, extract the new full ZIP into a fresh folder and run its Setup. Review your existing choices and click **Upgrade**. Portable users can launch directly from the new folder. Both modes keep the same local history.
- After a fixed install, the prediction panel's **Settings** page has separate switches for the tray and for starting Codex with predictions at Windows sign-in. The tray also exposes both switches from its right-click menu. Both apply at the next Windows sign-in. A detected competing Codex entry takes priority. If Codex is already running without the panel, save your work, fully quit, then launch it from the prediction tray. Setup remains the recovery path when the panel or tray is unavailable. Only **Check for updates** contacts the GitHub API. Opening the release page is a separate click. Nothing is downloaded or installed automatically. See [START](windows/START.md) for conflicts, status messages, troubleshooting and removal.

## What you can do

| Action | Result |
| --- | --- |
| Click the text or **Copy** | Copies the full prediction. Drag to select instead. Nothing is pasted or sent. |
| Open **History** | Today’s entries show `10:47`. Earlier days include the date, and other years include the year. Hover for the full local timestamp or click to read the prediction. |
| Choose **Visibility** | Always, Smart hide during replies, or Hover only. Hover over the button to reveal it. |
| Choose **Layout** | Compact, Standard, or Full width. In Full width, hovering over a hidden button previews the prediction. Click to keep it open. |
| Choose **Language** | Follow Codex, English or 中文. The panel follows the desktop color scheme. Prediction text stays in its original language. |

A prediction can arrive late or never arrive. The companion makes no extra model requests and does not recover every suggestion from every background chat. **Previous** refers to an earlier turn while a reply is in progress. A suggestion is not evidence that the user sent or approved it.

## Privacy

The launcher uses `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite`. It keeps the first saved prediction per turn, its timestamp, settings and hashed account, user, host, thread and turn identifiers. Keep the database and its sidecar files private. The companion does not save your draft, credentials or chat transcript.

- **Hide** controls visibility. Predictions can still be recorded while the panel is hidden.
- **Settings → Local history** controls future recording for the current identity. Choose **1, 7, 30 or 90 days**. Expired entries are removed on database access and periodically while running.
- **Turning recording off keeps existing entries.** To remove this chat’s saved entries, turn recording off, choose **Clear this chat** and confirm. The desktop’s own cache is separate. This order avoids saving a cached prediction again.

## Compatibility and development

One signed-in Windows desktop was tested with a draft written during a reply, a later prediction and one corresponding history entry. The automated tests use synthetic data. Another build, input method or window arrangement can behave differently. Predictions with unverifiable ownership may be skipped. If a page reloads or the connection drops, fully quit and relaunch. Report issues with the app build, launch mode and made-up steps. Omit private text and local data files.

[Offline tests and manual modes](docs/development.md) · [Build the Windows folder](windows/BUILD.md) · [License](LICENSE)

Independent project, unaffiliated with OpenAI. Source available under **MIT + NO CLAUDE (MITNC-1.0)**. See section 2 for restrictions. The bundled Node.js runtime has its own notices in `app/NODE-LICENSE.txt`.

---

## 简体中文

**趁 Codex 还在回答，先把下一句话写下来。想看自动预测，也不用删草稿。**

有时你已经打了半句话，输入框里的灰字却消失了。有时你提前开始打字，灰字甚至没出现过。只要客户端已经收到可读取的自动预测，这个小工具就能把它单独显示在输入框上方。读完可以复制，也可以继续按自己的想法写。发什么，由你决定。

![输入草稿后展开自动预测，复制原文，再从历史中找回之前的预测](docs/demo-zh.gif)

*真实面板的离线演示。对话、预测、草稿和剪贴板均为模拟数据，演示选择了「智能隐藏」和「同宽」。*

### 在 Windows 上使用

**v0.4.0 仅适配 Windows x64 微软商店包 `26.1218.6710.0`**，对应客户端 `26.1218.51550`、构建号 `48034`。工具依赖客户端内部接口，官方更新后可能需要等待适配。

> [!IMPORTANT]
> 请在可信电脑上使用。启动器会在 `127.0.0.1` 开启随机调试端口，其他本机程序也可能借此控制窗口。即使面板没有加载成功，也要完全退出 Codex 才能关闭端口。新身份默认开启本地记录，**预测原文以明文保存 30 天**。

1. 从[发布页](https://github.com/wzhs-114/codex-prediction-archive/releases)下载 Windows x64 完整 ZIP，核对版本。v0.4.0 之前的版本只有便携入口。完整解压，保留 EXE 旁边的 `app` 目录，运行时已包含在内。
2. 保存工作，完全退出 Codex，包括托盘里的实例。双击 **`Codex Predictions.exe`**。它会沿用原有配置打开官方客户端，遇到已经运行的窗口会停下。
3. 在已启用[自动预测](https://help.openai.com/en/articles/20001601-composer-predictions)的本地对话中，趁回复还在进行，先写下一句话。出现「就绪」后，点击「本轮预测」即可查看，草稿留在原处。

完全退出后，想使用面板就从这个 EXE 启动。可选的 **Codex Predictions Tray.exe** 在通知区域提供右键菜单。启动托盘本身不会打开 Codex。想恢复原版可从开始菜单打开官方应用。便携启动保留原有快捷方式和客户端文件。三个 EXE 均未签名。

### 可选的快捷方式与升级

- **Codex Predictions Setup.exe** 可以创建独立桌面快捷方式，也可以备份并接管你选中的官方桌面快捷方式。取消勾选并应用即可恢复原件。任务栏固定项和自定义启动器保持原样。
- 托管的快捷方式指向当前 Windows 用户的固定安装目录。升级时退出预测托盘并完全退出 Codex，把新版完整 ZIP 解压到新目录，打开里面的 Setup，核对沿用的选项后点「升级」。便携用户直接从新目录启动即可。两种方式沿用同一份本地历史。
- 完成固定安装后，预测面板「设置」里分别提供「登录后启动预测托盘」和「登录后启动 Codex」两个开关。托盘右键菜单也能切换这两项。两个开关在下次登录 Windows 时生效。检测到其他 Codex 自启入口时，本工具会让它优先启动。已经打开的 Codex 若没有预测面板，请保存工作并完全退出，再从预测托盘启动。面板或托盘不可用时，Setup 仍是恢复入口。点击「检查更新」才会查询 GitHub，另点「打开发布页」才会跳转，不自动下载或安装。[启动说明](windows/START.md)提供冲突提示、状态说明、异常处理和卸载方法。

### 面板怎么用

| 操作 | 效果 |
| --- | --- |
| 点击正文或「复制」 | 复制完整原文。拖选可选中文字。不会粘贴或发送。 |
| 打开「历史」 | 今天只显示 `10:47`，往日加上月日，跨年再显示年份。悬停查看精确到秒的本地时间，点击查看预测全文。 |
| 调整「显示时机」 | 一直常驻、回复时智能隐藏、始终默认隐藏。悬停按钮可唤出。 |
| 调整「展示样式」 | 极简、标准、同宽。同宽时悬停隐藏按钮可预览，点击可固定展开。 |
| 调整「界面语言」 | 跟随 Codex、English 或中文。配色跟随客户端深浅模式，预测原文不翻译。 |

自动预测可能晚到，也可能没有。「上轮」表示回复期间可查看的上一轮预测。工具不会额外请求模型，也不保证收齐所有后台对话的预测。预测内容不能证明你发送或同意过其中的意思。

### 本地历史与隐私

启动器使用 `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite`。数据库保存每轮首次收录的预测、时间、设置，以及经过哈希处理的账号、用户、宿主、对话和回合标识。请勿分享数据库及其附属文件。工具不保存草稿、凭据或完整聊天记录。

- **隐藏**只改变面板的显示时机。隐藏时仍可记录。
- **齿轮 → 本地历史**控制当前身份之后是否记录，保留期可选 **1、7、30、90 天**。打开、访问数据库及程序定期检查时会清理过期内容。
- **关闭记录会保留已有内容**。如果想删除当前对话的记录，先关闭记录，再点「清空本线程」并确认。这样可以避免客户端缓存里的预测再次被收录。

### 兼容性与开发

已在一台登录后的 Windows 电脑上验证提前打字、预测随后到达、面板与草稿同时显示，以及对应回合写入一条记录。自动化测试使用模拟数据，不同版本、输入法及多窗口行为仍可能有差异。无法核对账号与用户归属的预测可能被跳过。页面刷新或断开后，请完全退出并重新启动。反馈问题时提供版本、启动方式和虚构复现步骤即可，请勿上传私人内容。

[离线测试与手动连接](docs/development.md) · [构建 Windows 目录](windows/BUILD.md) · [许可](LICENSE)

本项目由社区独立开发，与 OpenAI 无隶属关系。源码按 **MIT + NO CLAUDE（MITNC-1.0）** 提供，限制见许可第 2 条。内置 Node.js 运行时的许可及声明见 `app/NODE-LICENSE.txt`。
