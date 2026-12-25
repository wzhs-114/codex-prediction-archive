# Codex Predictions · Windows x64 test build

1. Save your work. Fully quit Codex, including its tray icon. Closing the last window can leave it running.
2. Extract the entire folder and double-click **Codex Predictions.exe**. Keep the adjacent `app` directory. You can create a shortcut to the EXE anywhere.
3. Use the official desktop as usual. The panel appears above the composer in a supported local thread. If the desktop is already running, the launcher leaves it alone.
4. To go back, fully quit and start from the original Store icon. No hooks, auto-start tasks, or shortcuts are installed.

This local test targets Store package **26.1218.6710.0** only. It starts the official app with a random loopback debugging port. Other local programs can potentially control that window through the port. Use only on a trusted machine. The port can remain open if panel startup fails or the panel disconnects, until you fully quit Codex.

The companion uses the existing local history at `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite`. New identities default to 30 days of local recording. Use the gear to disable recording. History is plaintext SQLite. No model requests are made by the companion. No theme or separate Node installation is required. The signed Node.js runtime is covered by `app/NODE-LICENSE.txt`.

## 简体中文

1. 保存工作并完全退出 Codex。若关闭窗口后仍在托盘，请从托盘退出。
2. 解压整个文件夹，保留旁边的 `app` 目录，双击 **Codex Predictions.exe**。也可以自行给这个 EXE 创建快捷方式。
3. 在官方客户端的本地对话中，预测面板会出现在输入框上方。若已有窗口在运行，启动器会停下并保留窗口。
4. 要恢复原版，完全退出后点原来的官方图标即可。工具不会注册钩子、开机启动或改动已有图标。

本机测试仅适配微软商店版 **26.1218.6710.0**。启动时会开启一个随机本机调试端口，仅限可信电脑使用。其他本地程序也可能通过它控制该窗口。面板启动失败或断开后端口仍可能存在，完全退出 Codex 才能关闭。

沿用 `%LOCALAPPDATA%\CodexPredictionArchive\prediction-archive.sqlite` 的本地历史。新身份默认记录 30 天，可在齿轮设置里关闭。SQLite 明文保存。伴随程序不额外请求模型，无需安装主题或 Node.js。包内运行时许可见 `app/NODE-LICENSE.txt`。
