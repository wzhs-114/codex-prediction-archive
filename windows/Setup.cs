using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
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
        B("Check").Click+=(s,e)=>CheckUpdates();
        B("View").Click+=(s,e)=>Navigate(news!=null?news.Link:ReleaseCheck.Releases);
        B("Apply").Click+=(s,e)=>Save(false);
        B("Remove").Click+=(s,e)=>Save(true);
        foreach (var key in new[]{"Desktop","Redirect","Login","Confirmed"}) {
            Box(key).Checked+=OptionChanged;
            Box(key).Unchecked+=OptionChanged;
        }
        Load();
    }
    internal void Load() {
        Snapshot=app.Inspect();
        editing=true;
        Box("Desktop").IsChecked=Snapshot.Has("desktop");
        Box("Login").IsChecked=Snapshot.Has("login");
        Box("Redirect").IsChecked=Snapshot.Has("redirect");
        Box("Confirmed").IsChecked=false;
        editing=false;
        retry=false;
        Labels();
    }
    void Labels() {
        string installed=Snapshot.State.Version;
        bool upgrading=installed!=null && new Version(app.VersionText)>new Version(installed);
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
        Text("Heading",upgrading ? T("Upgrade","升级")+"  v"+installed+"  →  v"+app.VersionText :
            T("Launch settings","启动设置"));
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
        Box("Login").Content=T("Start when I sign in to Windows","登录 Windows 时自动启动");
        Text("LoginHint",T("Start Codex with the prediction panel. An open Codex window always takes priority.",
            "登录后启动带预测面板的 Codex。已有窗口时不重复启动，也不会强制退出。"));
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
        Snapshot.Login=app.LoginProbe();
        Box("Confirmed").IsChecked=false;
        Refresh();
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
        bool problem=login.Official || login.Other || login.Unknown || login.OwnDisabled;
        Show("Candidates",On("Redirect"));
        Show("Conflict",On("Login") && problem);
        Show("Confirmed",adding && !login.Official && (login.Other || login.Unknown));
        string text=login.Official ?
            T("The official app starts at sign-in. Turn off ChatGPT in Startup apps, then check again. The original takes priority.",
              "检测到原版自启。请先在启动应用中关闭 ChatGPT，再重新检测。原版开启时将优先启动。") :
            login.Other ? T("Another Codex launcher may start at sign-in. Keep just one active, then check again.",
              "检测到可能同时启动的其他 Codex 入口。建议只保留一个自启项，再重新检测。") :
            login.Unknown ? T("Windows did not report all startup settings. Check ChatGPT and other launchers first.",
              "部分自启状态无法确认，请先检查 ChatGPT 和其他启动器。") : "";
        if(login.OwnDisabled) text+=" "+T("Windows has disabled this entry. Re-enable it in Startup apps.",
            "Windows 已禁用本工具的启动项，需要在系统启动应用中重新开启。");
        Text("Warning",text.Trim());
        bool hasSelection=On("Desktop") || On("Login") || On("Redirect");
        bool valid=(!On("Redirect") || Snapshot.Options.Any(o=>o.Selected)) &&
            (!adding || (!login.Official && (!(login.Unknown || login.Other) || On("Confirmed"))));
        bool installed=Snapshot.State.Version!=null;
        bool newer=installed && new Version(app.VersionText)>new Version(Snapshot.State.Version);
        bool older=installed && new Version(app.VersionText)<new Version(Snapshot.State.Version);
        Get<Border>("Options").IsEnabled=!Snapshot.Pending && !older;
        B("Apply").Content=Snapshot.Pending ? T("Recover","恢复上次操作") :
            retry ? T("Retry","重试") : newer ? T("Upgrade","升级") :
            installed ? T("Save changes","保存设置") : T("Install and apply","安装并应用");
        B("Apply").IsEnabled=Snapshot.Pending || (valid && !older && (hasSelection||installed) && (app.Official!=null||installed));
        if(Snapshot.Pending) Status(T("A previous change was interrupted. Recover before continuing.",
            "上一次设置被中断，请先恢复。"),true);
        else if(older) Status(T("This package is older. Open Setup in the installed folder.",
            "这是旧安装包，请从安装目录打开新版设置。"),true);
        else if(app.Official==null) Status(T("Requires Codex Store package 26.1218.6710.0. Existing shortcuts can still be restored.",
            "需要 Codex 商店包 26.1218.6710.0，已接管的入口仍可还原。"),true);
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
    void Save(bool remove) {
        if (Busy) return;
        if (remove && !Confirm(app.InPlace ?
            T("Restore original shortcuts and turn off managed entries? To remove the installed files, run Setup from the extracted ZIP.",
              "还原原有入口并关闭本工具的所有快捷方式？若还需卸载程序文件，请从解压包运行设置。") :
            T("Remove the installed copy and its shortcuts, and restore the original links? Your local history is kept.",
              "卸载固定目录中的程序、移除本工具的快捷方式并恢复原件？本地历史会保留。"))) return;
        bool recover=Snapshot.Pending;
        bool desktop=!remove && On("Desktop"), login=!remove && On("Login"), confirmed=On("Confirmed");
        if (!On("Redirect") || remove) foreach (var c in Snapshot.Options) c.Selected=false;
        Busy=true;
        Root.IsEnabled=false;
        Status(T("Checking files and applying your choices…","正在校验文件并应用设置…"),false);
        var worker=new Thread(delegate() {
            Exception problem=null;
            try {
                if (recover) app.Recover();
                else app.Apply(Snapshot,desktop,login,remove && !app.InPlace,confirmed);
            } catch (Exception e) { problem=e; }
            Root.Dispatcher.BeginInvoke(new Action(delegate {
                Busy=false; Root.IsEnabled=true;
                try {
                    if (problem==null || File.Exists(app.Pending) || remove) Load();
                    else { retry=true; Snapshot.Login=app.LoginProbe(); Refresh(); }
                } catch (Exception ex) {
                    B("Apply").IsEnabled=B("Remove").IsEnabled=false;
                    Get<Border>("Options").IsEnabled=false;
                    Status(T("Close and reopen Setup to review the current state. ",
                        "请关闭后重新打开设置，核对当前状态。")+ex.Message,true);
                    return;
                }
                if (problem!=null) {
                    var known=problem as InstallProblem;
                    Status(known!=null ? T(known.Message,known.Chinese) :
                        T("Could not apply changes. Check the files and retry. ","操作未完成，请检查文件后重试。")+problem.Message,true);
                    return;
                }
                string msg=recover ? T("Recovery complete. Review the settings.","恢复完成，请检查设置。") :
                    remove ? (app.InPlace ? T("Original shortcuts restored.","已还原原有快捷方式。") :
                        T("Removed. Your history is unchanged.","已卸载，本地历史未更改。")) :
                    T("Saved. Use your chosen entry the next time you open Codex.","已保存，下次启动请使用设置好的入口。");
                if(app.CleanupLeft!=null) msg+=" "+T("Files still in use: ","仍有文件占用 ")+app.CleanupLeft;
                Status(msg,false);
            }));
        });
        worker.SetApartmentState(ApartmentState.STA);
        worker.Start();
    }
}

internal static class Setup {
    // Called by the panel through the already installed Setup binary. It uses
    // the same journal and shortcut ownership checks as the visible screen.
    internal static int ApplyPanelLogin(Installer app, string command) {
        try {
            var snapshot=app.Inspect(false);
            if(snapshot.State.Version==null) return 2;
            bool current=snapshot.Has("login");
            if(command=="status") return current ? 0 : 1;
            if(command!="on" && command!="off") return 4;
            bool wanted=command=="on";
            if(current==wanted) return current ? 0 : 1;
            if(wanted) {
                var signals=app.LoginProbe();
                if(signals.Official || signals.Other || signals.Unknown) return 3;
            }
            foreach(var option in snapshot.Options) option.Selected=true;
            app.Apply(snapshot,snapshot.Has("desktop"),wanted,false,false);
            return app.Inspect(false).Has("login") ? 0 : 1;
        } catch { return 4; }
    }
    static int PanelLogin(string command) {
        return ApplyPanelLogin(Installer.SystemInstall(),command);
    }

    [STAThread]
    public static int Main(string[] args) {
        if(args.Length==2 && args[0]=="--panel-login") return PanelLogin(args[1]);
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
