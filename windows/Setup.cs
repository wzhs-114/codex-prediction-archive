using System;
using System.ComponentModel;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal sealed class SetupView {
    readonly Installer app;
    internal FrameworkElement Root;
    internal SetupSnapshot Snapshot;
    internal bool Busy, Chinese;
    internal Func<ReleaseCheck> Check = ReleaseCheck.Fetch;
    internal Action<string> Open = path=>Process.Start(new ProcessStartInfo(path) {UseShellExecute=true});
    internal Func<string,bool> Confirm = text=>MessageBox.Show(text,"Codex Predictions",
        MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)==MessageBoxResult.Yes;
    internal Action Close = delegate {};
    ReleaseCheck news;
    bool updateFailed, editing, retry;
    internal T Get<T>(string id) where T:class { return (T)Root.FindName(id); }
    internal Button B(string id) { return Get<Button>(id); }
    internal CheckBox Box(string id) { return Get<CheckBox>(id); }
    internal bool On(string id) { return Box(id).IsChecked==true; }
    string T(string en,string zh) { return Chinese ? zh : en; }
    void Text(string id,string value) { Get<TextBlock>(id).Text=value; }
    void Show(string id,bool value) { Get<UIElement>(id).Visibility=value ? Visibility.Visible : Visibility.Collapsed; }
    void Status(string text, bool error) {
        Text("Status",text);
        Get<TextBlock>("Status").ToolTip=text;
        Get<TextBlock>("Status").Foreground=error ? Brushes.Firebrick : Brushes.DarkSlateGray;
        Show("Status",!String.IsNullOrEmpty(text));
    }
    internal SetupView(Installer installer, bool chinese) {
        app=installer; Chinese=chinese;
        var asm=Assembly.GetExecutingAssembly();
        using (var data=asm.GetManifestResourceStream("SetupLayout")) Root=(FrameworkElement)XamlReader.Load(data);
        using (var data=asm.GetManifestResourceStream("SetupLogo")) {
            var decoder=new IconBitmapDecoder(data,BitmapCreateOptions.PreservePixelFormat,BitmapCacheOption.OnLoad);
            Get<Image>("Logo").Source=decoder.Frames.First(f=>f.PixelWidth==96);
        }
        B("Cancel").Click+=(s,e)=>Close();
        B("Language").Click+=(s,e)=>{ Chinese=!Chinese; Status("",false); Labels(); };
        B("StartupApps").Click+=(s,e)=>Navigate("ms-settings:startupapps");
        B("Folder").Click+=(s,e)=>{ if (Directory.Exists(app.Current)) Navigate(app.Current); };
        B("Rescan").Click+=(s,e)=>RefreshLogin();
        B("Repair").Click+=(s,e)=>Save(false,true);
        B("Check").Click+=(s,e)=>CheckUpdates();
        B("View").Click+=(s,e)=>Navigate(news!=null?news.Link:ReleaseCheck.Releases);
        B("Apply").Click+=(s,e)=>Save(false);
        B("Remove").Click+=(s,e)=>Save(true);
        foreach (var key in new[]{"Desktop","Redirect","Login","Tray","Confirmed"}) {
            Box(key).Checked+=OptionChanged;
            Box(key).Unchecked+=OptionChanged;
        }
        Load();
    }
    internal void Load(bool preserve=false) {
        var prior=Snapshot;
        Snapshot=app.Inspect();
        bool keep=preserve && prior!=null && !Snapshot.Pending && prior.State.Version==Snapshot.State.Version;
        editing=true;
        // Panel and tray writes can race an open Setup window. Keep local
        // edits only on unchanged choices and always require a new Save click.
        foreach (var key in new[]{"Desktop","Login","Tray"}) {
            string kind=key.ToLowerInvariant();
            bool selected=Snapshot.Has(kind);
            Box(key).IsEnabled=!Snapshot.Blocked.Contains(kind) && (selected || !Snapshot.NeedsRepair(kind));
            if (!keep || !Box(key).IsEnabled || prior.Has(kind)!=selected) Box(key).IsChecked=selected;
        }
        if (keep && prior.Options.Count==Snapshot.Options.Count &&
            Snapshot.Options.Zip(prior.Options,(a,b)=>DesktopLinks.Same(a.Path,b.Path) &&
                a.Original==b.Original && a.Target==b.Target).All(same=>same)) {
            for(int i=0;i<prior.Options.Count;i++) Snapshot.Options[i].Selected=prior.Options[i].Selected;
        } else Box("Redirect").IsChecked=Snapshot.Has("redirect");
        Box("Confirmed").IsChecked=false;
        editing=false;
        retry=false;
        Status("",false);
        Labels();
    }
    void Labels() {
        string installed=Snapshot.State.Version;
        bool upgrading=installed!=null && new Version(app.VersionText)>new Version(installed);
        bool replacing=installed==app.VersionText && !app.Matches(Snapshot.State);
        Text("Build","v"+app.VersionText+"   ·   Windows x64");
        B("Language").Content=T("中文","English");
        B("Check").Content=B("Check").IsEnabled?T("Check for updates","检查更新"):T("Checking…","检查中…");
        B("Check").ToolTip=T("Check public GitHub releases only when clicked. No downloads.",
                              "仅点击时检查 GitHub 公开版本，不下载安装包。");
        B("View").Content=T("View on GitHub","打开发布页");
        B("Folder").Content=T("Open folder","打开目录");
        Show("Folder",installed!=null);
        B("StartupApps").Content=T("Open Startup apps","打开系统启动应用");
        B("Rescan").Content=T("Check again","重新检测");
        B("Cancel").Content=T("Close","关闭");
        B("Remove").Content=app.InPlace ? T("Restore shortcuts","恢复快捷方式") : T("Restore and remove","恢复并卸载");
        Show("Remove",installed!=null && !Snapshot.Pending);
        bool missing=Snapshot.Missing.Count>0 && !Snapshot.Pending;
        bool repairable=missing && !app.InPlace && app.Matches(Snapshot.State);
        Show("RepairBox",missing);
        Show("Repair",repairable);
        B("Repair").IsEnabled=repairable;
        B("Repair").Content=T("Restore missing files","补齐缺失文件");
        Text("RepairHint",repairable ?
            T("Installation files are missing. Restore only the absent files from this package. Your choices will stay unchanged.",
              "安装文件有缺失，可从这个包补齐。保留现有文件和入口选择。") :
            T("Files are missing. Run Setup from the exact original package to restore them before upgrading or removing.",
              "安装文件有缺失。请用原安装包中的设置程序补齐，再升级或卸载。"));
        Get<TextBlock>("RepairHint").ToolTip=String.Join("\n",Snapshot.Missing);
        Text("Heading",upgrading ? T("Upgrade","升级")+"  v"+installed+"  →  v"+app.VersionText :
            replacing ? T("Update installed build","更新已安装的构建") : T("Launch settings","启动设置"));
        Text("Intro",installed==null ?
            T("Optional for this Windows account. For portable use, close this window and run Codex Predictions.exe.",
              "仅为当前 Windows 用户设置。想用便携版，关闭此窗口后直接打开 Codex Predictions.exe 即可。") :
            T("Installed v","已安装 v")+installed+T(". Your choices and local history carry over.","。现有选项和本地历史会保留。"));
        Box("Desktop").Content=T("Create a desktop shortcut","创建独立桌面快捷方式");
        Text("DesktopHint",T("Add Codex Predictions alongside your existing shortcuts.","在桌面添加 Codex Predictions，保留已有入口。"));
        Box("Redirect").Content=T("Use an existing Codex desktop shortcut","使用原有 Codex 桌面快捷方式");
        Box("Redirect").IsEnabled=Snapshot.Options.Count>0;
        Text("RedirectHint",Snapshot.Options.Count==0 ?
            T("No eligible Codex shortcut on your desktop. Custom launchers and pinned apps stay unchanged.",
              "没有可接管的官方桌面快捷方式。自定义启动器和任务栏固定项保持不变。") :
            T("Select the links to back up and redirect. Uncheck to restore the originals.",
              "勾选要备份并接管的入口，取消勾选可还原原件。"));
        Box("Login").Content=T("Start Codex with predictions when I sign in","登录后自动启动带预测的 Codex");
        Text("LoginHint",Snapshot.NeedsRepair("login") ?
            T("Restore missing launcher files before enabling this entry. You can still turn it off.",
              "请先补齐预测启动器所需文件。已经开启的自启项仍可关闭。") :
            T("Starts Codex with predictions at Windows sign-in. It never closes an open window.",
              "登录 Windows 时通过预测入口启动 Codex。不会强制关闭已经打开的窗口。"));
        Box("Tray").Content=T("Run the prediction tray when I sign in","登录 Windows 时自动启动预测托盘");
        Text("TrayHint",Snapshot.NeedsRepair("tray") ?
            T("Restore missing tray files before enabling this entry. You can still turn it off.",
              "请先补齐托盘所需文件。已经开启的自启项仍可关闭。") :
            T("Keep the status and startup switches in the notification area. This can run without opening Codex.",
              "在通知区域保留状态和自启开关。它可以独立运行，不会自动打开 Codex。"));
        Box("Confirmed").Content=T("I checked that other launchers are off.","我已确认其他启动入口已关闭。");
        Text("Location",T("Fixed install location","固定安装位置"));
        Text("Destination",app.Current);
        Text("Privacy",T("Use on a trusted PC. The launcher opens a local debugging port until Codex fully exits. New users start with 30 days of unencrypted local history.",
            "请仅在可信电脑上使用。启动器会开启本机调试端口，完全退出 Codex 后关闭。新用户默认保留 30 天明文历史。"));
        var rows=Get<StackPanel>("Candidates");
        rows.Children.Clear();
        foreach (var option in Snapshot.Options) {
            var opt=option;
            var prior=Snapshot.State.Links.Find(l=>DesktopLinks.Same(l.Path,opt.Path));
            var label=new TextBlock {Text=Path.GetFileNameWithoutExtension(opt.Path), TextWrapping=TextWrapping.Wrap};
            var cb=new CheckBox {Content=label, IsChecked=opt.Selected, Margin=new Thickness(1,10,0,0), FontSize=13};
            cb.Click+=(s,e)=>{opt.Selected=cb.IsChecked==true; Refresh();};
            rows.Children.Add(cb);
            var path=opt.Path+"\n"+(prior!=null?T("Managed","已接管"):opt.Target)+"  →  "+app.Exe+
                "\n"+T("Backup: ","备份位置 ")+Path.Combine(app.Backups,(prior!=null?prior.Before:opt.Original)+".bin");
            cb.ToolTip=path;
            rows.Children.Add(new Expander { Header=T("Shortcut and backup paths","快捷方式与备份路径"),
                Margin=new Thickness(23,4,0,1),Foreground=Brushes.SlateGray,FontSize=12,
                Content=new TextBlock {Text=path,Margin=new Thickness(4),TextWrapping=TextWrapping.Wrap} });
        }
        UpdateNews();
        Refresh();
    }
    void RefreshLogin() {
        try { Load(true); }
        catch(Exception e) { Status(T("Could not refresh. ","刷新失败。")+e.Message,true); }
    }
    void OptionChanged(object sender,RoutedEventArgs e) {
        if (editing) return;
        if (sender==Box("Login")) {
            editing=true; Box("Confirmed").IsChecked=false; editing=false;
        }
        if (sender==Box("Redirect") && On("Redirect") && Snapshot.Options.Count==1) {
            Snapshot.Options[0].Selected=true;
            Labels();
        } else Refresh();
    }
    void Refresh() {
        var login=Snapshot.Login;
        bool adding=On("Login") && !Snapshot.Has("login");
        bool problem=login.Conflict || login.Unknown || login.OwnDisabled;
        Show("Candidates",On("Redirect"));
        Show("Conflict",Snapshot.Blocked.Count!=0 || (On("Login") && problem) || (On("Tray") && login.TrayDisabled));
        Show("Confirmed",adding && !login.Conflict && login.Unknown);
        string text=login.Official ?
            T("The official app starts at sign-in. Turn off ChatGPT in Startup apps, then check again. The original takes priority.",
              "检测到原版自启。请先在启动应用中关闭 ChatGPT，再重新检测。原版开启时将优先启动。") :
            login.Other ? T("Another Codex entry takes priority. Disable it in Startup apps, then check again.",
              "检测到其他 Codex 自启入口，本工具将跳过自动启动 Codex。请先关闭冲突项，再重新检测。") :
            login.Unknown ? T("Windows did not report all startup settings. Check ChatGPT and other launchers first.",
              "部分自启状态无法确认，请先检查 ChatGPT 和其他启动器。") : "";
        if(login.OwnDisabled) text+=" "+T("Windows has disabled this entry. Re-enable it in Startup apps.",
            "Windows 已禁用本工具的启动项，需要在系统启动应用中重新开启。");
        if(!On("Login")) text="";
        if(On("Tray") && login.TrayDisabled) text+=" "+T("Windows disabled the prediction tray. Enable it in Startup apps.",
            "Windows 已禁用预测托盘，请在系统启动应用中重新开启。");
        if(Snapshot.Blocked.Count!=0) {
            var names=Snapshot.Blocked.Select(k=>k=="tray" ? T("Tray","托盘自启") :
                k=="login" ? T("Codex sign-in","Codex 自启") : T("Desktop","桌面入口"));
            text+=" "+String.Join(" / ",names)+T(" shortcut occupied or unreadable. Review it, then check again.",
                "的快捷方式被占用或无法核对。请检查同名文件后重新检测。");
        }
        Text("Warning",text.Trim());
        bool hasSelection=On("Desktop") || On("Login") || On("Tray") || On("Redirect");
        bool valid=(!On("Redirect") || Snapshot.Options.Any(o=>o.Selected)) &&
            (!adding || (!login.Conflict && (!login.Unknown || On("Confirmed"))));
        bool installed=Snapshot.State.Version!=null;
        bool update=installed && !app.Matches(Snapshot.State);
        bool older=installed && new Version(app.VersionText)<new Version(Snapshot.State.Version);
        Get<Border>("Options").IsEnabled=!Snapshot.Pending && !older;
        B("Apply").Content=Snapshot.Pending ? T("Recover","恢复上次操作") :
            retry ? T("Retry","重试") : update ? T("Upgrade","升级") :
            installed ? T("Save changes","保存设置") : T("Install and apply","安装并应用");
        B("Apply").IsEnabled=Snapshot.Pending || (valid && !older && (hasSelection||installed) && (app.Official!=null||installed));
        if(Snapshot.Pending) Status(T("A previous change was interrupted. Recover before continuing.",
            "上一次设置被中断，请先恢复。"),true);
        else if(older) Status(T("This package is older. Open Setup in the installed folder.",
            "这是旧安装包，请从安装目录打开新版设置。"),true);
        else if(app.Official==null) Status(T("Requires a unique x64 Codex Store installation. Existing shortcuts can still be restored.",
            "需要可唯一识别的 x64 Codex 商店版，已接管的入口仍可还原。"),true);
    }
    void Navigate(string path) {
        try { Open(path); }
        catch { Status(T("Cannot open ","无法打开 ")+path,true); }
    }
    void UpdateNews() {
        Show("View",news!=null || updateFailed);
        string text=T("Check GitHub only when you click. Download and install updates yourself.",
            "仅在点「检查更新」时查询 GitHub，下载和安装都由你决定。");
        if (news!=null) {
            var baseline = new Version(Snapshot.State.Version ?? app.VersionText);
            text=(news.Version>baseline ? T("Update available","有可用更新") : T("No newer Windows release","未发现更新的 Windows 版本"))+
                "  ·  v"+news.Version+(news.Preview?T(" preview"," 预发布"):"");
            if (news.Version>baseline && news.Title.Length>0) text+="\n"+news.Title;
        }
        if (updateFailed) text=T("Check failed. Try again later.","检查失败，请稍后重试。")+
            (news==null ? "" : T("  Last result: ","  上次结果 ")+text);
        Text("News",text);
        Get<TextBlock>("News").ToolTip=text;
    }
    void CheckUpdates() {
        Get<ScrollViewer>("Scroll").ScrollToTop();
        B("Check").IsEnabled=false;
        B("Check").Content=T("Checking…","检查中…");
        var worker=new Thread(delegate() {
            ReleaseCheck result=null;
            try { result=Check(); } catch (Exception) {}
            Root.Dispatcher.BeginInvoke(new Action(delegate {
                B("Check").IsEnabled=true;
                B("Check").Content=T("Check for updates","检查更新");
                updateFailed=result==null;
                if (result!=null) news=result;
                UpdateNews();
            }));
        });
        worker.IsBackground=true;
        worker.Start();
    }
    void Save(bool remove,bool repair=false) {
        if (Busy) return;
        if (remove && !Confirm(app.InPlace ?
            T("Restore original shortcuts and turn off managed entries? To remove the installed files, run Setup from the extracted ZIP.",
              "还原原有入口并关闭本工具的所有快捷方式？若还需卸载程序文件，请从解压包运行设置。") :
            T("Remove the installed copy and its shortcuts, and restore the original links? Your local history is kept.",
              "卸载固定目录中的程序、移除本工具的快捷方式并恢复原件？本地历史会保留。"))) return;
        bool recover=Snapshot.Pending;
        bool desktop=!remove && On("Desktop"), login=!remove && On("Login"), tray=!remove && On("Tray"), confirmed=On("Confirmed");
        var request=Snapshot.ForSave(!remove && On("Redirect"));
        Busy=true;
        Root.IsEnabled=false;
        Status(repair ? T("Checking and restoring missing files…","正在校验并补齐缺失文件…") :
            T("Checking files and applying your choices…","正在校验文件并应用设置…"),false);
        var worker=new Thread(delegate() {
            Exception problem=null;
            try {
                if (recover) app.Recover();
                else if(repair) app.Repair(request);
                else app.Apply(request,desktop,login,tray,remove && !app.InPlace,confirmed);
            } catch (Exception e) { problem=e; }
            Root.Dispatcher.BeginInvoke(new Action(delegate {
                Busy=false; Root.IsEnabled=true;
                var known=problem as InstallProblem;
                try {
                    if (repair || (known!=null && known.Reload)) {
                        Load(!remove);
                        // A recovery or newer installation needs its own instructions.
                        if (!Get<Border>("Options").IsEnabled) return;
                    }
                    else if (problem==null || File.Exists(app.Pending) || remove) Load();
                    else { retry=true; Snapshot.Login=app.LoginProbe(); Refresh(); }
                } catch (Exception ex) {
                    B("Apply").IsEnabled=B("Remove").IsEnabled=false;
                    Get<Border>("Options").IsEnabled=false;
                    Status(T("Close and reopen Setup to review the current state. ",
                        "请关闭后重新打开设置，核对当前状态。")+ex.Message,true);
                    return;
                }
                if (problem!=null) {
                    Status(known!=null ? T(known.Message,known.Chinese) :
                        T("Could not apply changes. Check the files and retry. ","操作未完成，请检查文件后重试。")+problem.Message,true);
                    return;
                }
                string msg=recover ? T("Recovery complete. Review the settings.","恢复完成，请检查设置。") :
                    repair ? T("Missing files restored. Entry choices are unchanged.","缺失文件已补齐，入口选择未更改。") :
                    remove ? (app.InPlace ? T("Original shortcuts restored.","已还原原有快捷方式。") :
                        T("Removed. Your history is unchanged.","已卸载，本地历史未更改。")) :
                    Snapshot.Missing.Count>0 ? T("Settings saved. Installation files are still missing.","已保存入口设置，仍有安装文件缺失。") :
                    (login && Snapshot.Login.OwnDisabled || tray && Snapshot.Login.TrayDisabled) ?
                        T("Saved. Windows still disables a selected entry.","已保存。Windows 仍禁用了选中的启动项。") :
                    T("Settings saved.","设置已保存。");
                if(!repair && app.CleanupLeft!=null) msg+=" "+T("Files still in use: ","仍有文件占用 ")+app.CleanupLeft;
                Status(msg,false);
            }));
        });
        worker.SetApartmentState(ApartmentState.STA);
        worker.Start();
    }
}

internal static class Setup {
    // Keep the previous panel exit-code convention on the same transaction path.
    internal static int ApplyPanelLogin(Installer app, string command) {
        if(command!="status" && command!="on" && command!="off") return 4;
        try {
            if(command!="status") {
                int result=ApplyPanelStartup(app,"codex-"+command);
                if(result!=0) return result==5 ? 4 : result;
            }
            var snapshot=app.Inspect(false);
            if(!app.Matches(snapshot.State) || snapshot.Pending) return 2;
            if(snapshot.Blocked.Contains("login"))return 4;
            return snapshot.Has("login") ? 0 : 1;
        } catch { return 4; }
    }
    internal static string StartupStatus(SetupSnapshot snapshot, bool available,
        Func<bool> runningProbe, Func<bool> companionProbe) {
        // Process inspection can be unavailable independently of the user's
        // shortcuts. An unknown runtime must never look like a closed desktop.
        bool running=false, companion=false, runtimeUnknown=false;
        try {
            running=runningProbe();
            companion=running && companionProbe();
        } catch (Exception) { runtimeUnknown=true; }
        var login=snapshot.Login;
        return new JavaScriptSerializer().Serialize(new {
            available, installed=snapshot.State.Version!=null, pending=snapshot.Pending,
            tray=snapshot.Has("tray"), startup=snapshot.Has("login"),
            startupBlocked=snapshot.Blocked.Contains("login"), trayBlocked=snapshot.Blocked.Contains("tray"),
            startupRepair=snapshot.NeedsRepair("login"), trayRepair=snapshot.NeedsRepair("tray"),
            official=login.Official, other=login.Other, unknown=login.Unknown,
            ownDisabled=login.OwnDisabled, trayDisabled=login.TrayDisabled,
            running, companion, runtimeUnknown
        });
    }
    internal static int ApplyPanelStartup(Installer app, string command) {
        try {
            var snapshot=app.Inspect(false);
            bool available=!snapshot.Pending && app.Matches(snapshot.State);
            var login=snapshot.Login;
            if(command=="status") {
                Console.WriteLine(StartupStatus(snapshot,available,Launcher.IsCodexRunning,Launcher.CompanionRunning));
                return 0;
            }
            if(!available) return 2;
            bool tray=snapshot.Has("tray"), startup=snapshot.Has("login");
            switch(command) {
                case "tray-on": tray=true; break;
                case "tray-off": tray=false; break;
                case "codex-on": startup=true; break;
                case "codex-off": startup=false; break;
                default: return 4;
            }
            // A local entry problem does not make the other switch unavailable.
            string kind=command.StartsWith("tray-") ? "tray" : "login";
            if(snapshot.Blocked.Contains(kind) || (command.EndsWith("-on") && snapshot.NeedsRepair(kind)))return 5;
            if(tray==snapshot.Has("tray") && startup==snapshot.Has("login")) return 0;
            if(startup && !snapshot.Has("login") && (login.Conflict || login.Unknown)) return 3;
            app.Apply(snapshot,snapshot.Has("desktop"),startup,tray,false,false);
            return 0;
        } catch { return 4; }
    }

    [STAThread]
    public static int Main(string[] args) {
        if(args.Length==2 && args[0]=="--panel-login") return ApplyPanelLogin(Installer.SystemInstall(),args[1]);
        if(args.Length==2 && args[0]=="--startup") return ApplyPanelStartup(Installer.SystemInstall(),args[1]);
        if(args.Length!=0)return 1;
        bool chinese=CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="zh";
        try {
            var app=new Application();
            var view=new SetupView(Installer.SystemInstall(),chinese);
            var window=new Window {Title="Codex Predictions Setup", Content=view.Root,
                Width=Math.Min(680,SystemParameters.WorkArea.Width),
                Height=Math.Min(770,SystemParameters.WorkArea.Height),
                MinWidth=490,MinHeight=420,WindowStartupLocation=WindowStartupLocation.CenterScreen};
            window.Closing+=(s,e)=>{ if(view.Busy)e.Cancel=true; };
            view.Close=()=>window.Close();
            return app.Run(window);
        } catch(Exception e) {
            MessageBox.Show((chinese?"无法打开设置。请检查安装文件与备份。\n":"Could not open Setup. Check the installation and backups.\n")+
                e.Message,"Codex Predictions",MessageBoxButton.OK,MessageBoxImage.Error);
            return 1;
        }
    }
}
