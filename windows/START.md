# Codex Predictions · v0.4.0 · Windows x64

1. Save your work. Fully quit Codex, including its tray icon. Closing the last window can leave it running.
2. Extract the entire folder and double-click **Codex Predictions.exe**. Keep the adjacent `app` directory. You can create a shortcut to the EXE anywhere.
3. Use the official desktop as usual. The panel appears above the composer in a supported local thread. If the desktop is already running, the launcher leaves it alone.
4. To go back, fully quit and start from the original Start menu entry. Portable launch alone leaves Windows startup and the desktop untouched.

## Optional shortcuts

Run **Codex Predictions Setup.exe** to add a separate desktop link, or select an existing Codex link to back up and redirect. All choices start off. Only simple shortcuts to the supported app on your own desktop are eligible. Pinned items, custom arguments and other launchers stay unchanged. Review the paths under the selected item before applying. Uncheck it and save to restore the original.

Managed entries use `%LOCALAPPDATA%\Programs\Codex Prediction Archive\Current`. Keep the adjacent `Backups` folder and `settings.json`. A modified or missing shortcut can prevent restoration. Keep the backup and review the file before retrying. Setup never changes the Store installation.

## Sign-in and updates

After a fixed install, use the prediction panel's **Settings → Windows sign-in** switch for routine changes. It updates this tool's own sign-in entry without reopening Setup. In **Codex Predictions Setup.exe**, the same option is available for first setup and recovery. Clear it and save to remove this tool's sign-in entry. Selecting only this option is enough for a fixed installation.

Click **Check for updates** to query public GitHub releases, including Windows previews. Click **View on GitHub** separately to open the page. There is no scheduled check, automatic download or automatic installation. No history or drafts are sent.

Keep just one Codex launcher active in **Windows Settings → Apps → Startup**. The official app may appear as **ChatGPT**. Detection is best effort. This tool leaves other launchers alone. If it detects the official startup option at sign-in or an existing desktop, it steps aside.

For a managed upgrade, fully quit Codex including the tray, extract the new full ZIP to an empty folder and run the **new** Setup. Check the version and existing options, then click **Upgrade**. If files are in use, close the running copy and retry. If a previous operation was interrupted, use **Recover** before continuing. Portable users can run the launcher in the new folder directly.

This release targets Store package **26.1218.6710.0** only. The launcher is unsigned. It starts the official app with a random loopback debugging port. Other local programs can potentially control that window through the port. Use only on a trusted machine. The port can remain open if panel startup fails or the panel disconnects, until you fully quit Codex.

The companion uses the existing local history at `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite`. New identities default to 30 days of local recording. Use the gear to disable recording. History is plaintext SQLite. No model requests are made by the companion. No theme or separate Node installation is required. The signed Node.js runtime is covered by `app/NODE-LICENSE.txt`.

If the launcher reports code 2, check the Store version. For code 3, fully quit before retrying. For code 4, extract the complete ZIP into a fresh directory. For other errors, fully quit and check compatibility. Never disable system protections to run this tool.

To remove a managed install, fully quit Codex and use **Restore and remove** from the extracted ZIP. Setup inside the installed folder can restore links but cannot remove itself. You can then delete the extracted folder. Portable users only need to delete their extracted folder after quitting. History remains in the separate location above. To clear a chat, turn recording off and choose **Clear this chat** before removing the app. Deleting the database removes history and settings for all identities stored there.

## 简体中文

1. 保存工作并完全退出 Codex。若关闭窗口后仍在托盘，请从托盘退出。
2. 解压整个文件夹，保留旁边的 `app` 目录，双击 **Codex Predictions.exe**。也可以自行给这个 EXE 创建快捷方式。
3. 在官方客户端的本地对话中，预测面板会出现在输入框上方。若已有窗口在运行，启动器会停下并保留窗口。
4. 要恢复原版，完全退出后从开始菜单打开官方应用。直接使用便携入口不会改动桌面或自启设置。

### 可选的桌面快捷方式

打开 **Codex Predictions Setup.exe**，可创建独立快捷方式，或选中已有的 Codex 桌面快捷方式进行备份和接管。首次打开默认都不勾选。仅支持当前用户桌面上直接指向受支持应用的普通快捷方式。固定项、带自定义参数的快捷方式和其他启动器保持原样。应用前可展开核对路径，取消勾选并保存可还原原件。

固定目录为 `%LOCALAPPDATA%\Programs\Codex Prediction Archive\Current`。请保留旁边的 `Backups` 和 `settings.json`。如果快捷方式被改动或移除，恢复可能暂停，请保留备份并核对文件后重试。Setup 不改商店版客户端文件。

### 登录自启与升级

完成固定安装后，日常可直接在预测面板「设置 → 登录 Windows」里开关本工具的自启，不必再次打开 Setup。首次安装或面板不可用时，仍可打开 **Codex Predictions Setup.exe**，勾选「登录 Windows 时自动启动」并应用。单独选这一项也可以使用固定目录。取消勾选并保存后会移除本工具的自启项。

点击「检查更新」才会查询 GitHub 公开版本，结果包含 Windows 预发布版。另点「打开发布页」才会跳转。没有定时检查、自动下载或自动安装，也不会发送历史或草稿。

在「Windows 设置 → 应用 → 启动」中只保留一个 Codex 入口。原版可能显示为 **ChatGPT**。工具只能检测部分冲突，其他启动器需要自行管理。登录时若检测到原版自启已开启或客户端已运行，本工具会让行。

已使用固定目录时，先完全退出 Codex（包括托盘），再把新版完整 ZIP 解压到空目录，运行**新包里**的 Setup，核对版本与原有选项后点「升级」。若提示文件占用，请关闭运行中的版本后重试。若上次操作中断，先点「恢复上次操作」。仅用便携版时，直接从新目录启动即可。

仅适配微软商店版 **26.1218.6710.0**。启动器尚未签名。启动时会开启一个随机本机调试端口，仅限可信电脑使用。其他本地程序也可能通过它控制该窗口。面板启动失败或断开后端口仍可能存在，完全退出 Codex 才能关闭。

沿用 `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite` 的本地历史。新身份默认记录 30 天，可在齿轮设置里关闭。SQLite 明文保存。伴随程序不额外请求模型，无需安装主题或 Node.js。包内运行时许可见 `app/NODE-LICENSE.txt`。

遇到代码 2，请核对商店版本。代码 3 表示有实例在运行，完全退出后再试。代码 4 请重新完整解压到新目录。其他错误请先完全退出，再核对兼容性。请勿为了启动工具关闭系统防护。

卸载固定目录中的版本时，完全退出 Codex，从解压包打开 Setup，选择「恢复并卸载」。安装目录中的 Setup 可以恢复入口，无法移除自身。完成后可删除解压目录。仅使用便携版时，完全退出后删除解压目录即可。历史保存在上面的独立位置。只想删除本对话的记录，请在移除前关闭记录并选择「清空本线程」。直接删除数据库会一并移除其中所有身份的历史与设置。
