using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

#pragma warning disable 0649
internal sealed class TrayState {
    public bool available, installed, pending, tray, startup, official, other, unknown;
    public bool startupBlocked, trayBlocked, startupRepair, trayRepair;
    public bool running, companion, runtimeUnknown, ownDisabled, trayDisabled;
}

// No polling timer or desktop connection. Check on startup and when the menu opens.
internal sealed class TrayMenu : ContextMenuStrip {
    internal readonly ToolStripMenuItem TrayLogin, CodexLogin, Runtime, Startup, Launch;
    readonly ToolStripMenuItem exit;
    readonly bool chinese;
    readonly Func<string,int> command;
    readonly Func<TrayState> read;
    readonly Action<string,ToolTipIcon> notify;
    internal bool Busy {get; private set;}
    string T(string en,string zh) { return chinese?zh:en; }

    internal TrayMenu(bool zh, Func<TrayState> status, Func<string,int> execute, Action<string,ToolTipIcon> balloon) {
        chinese=zh; read=status; command=execute; notify=balloon;
        Runtime=Item(T("Checking Codex…","正在检查 Codex…"),null);
        Startup=Item(T("Checking sign-in settings…","正在检查登录设置…"),null);
        Items.Add(new ToolStripSeparator());
        TrayLogin=Item(T("Run tray at sign-in","登录时启动预测托盘"),()=>Run(TrayLogin.Checked?"tray-off":"tray-on"));
        CodexLogin=Item(T("Start Codex with predictions at sign-in","登录时启动带预测的 Codex"),()=>Run(CodexLogin.Checked?"codex-off":"codex-on"));
        Items.Add(new ToolStripSeparator());
        Launch=Item(T("Launch Codex with predictions now","立即启动带预测的 Codex"),()=>Run("launch"));
        Item(T("Open Setup","打开启动设置"),OpenSetup);
        Item(T("Open Windows Startup apps","打开 Windows 启动应用"),()=>Open("ms-settings:startupapps"));
        Items.Add(new ToolStripSeparator());
        exit=Item(T("Exit tray","退出预测托盘"),Application.Exit);
        TrayLogin.Enabled=CodexLogin.Enabled=false;
        Opening+=(s,e)=>Run(null);
    }
    ToolStripMenuItem Item(string text, Action click) {
        var item=new ToolStripMenuItem(text);
        if(click==null)item.Enabled=false;
        else item.Click+=(s,e)=>click();
        Items.Add(item);
        return item;
    }
    void Open(string target) {
        try { Process.Start(new ProcessStartInfo(target){UseShellExecute=true}); }
        catch { notify(T("Could not open settings.","无法打开设置。"),ToolTipIcon.Warning); }
    }
    internal void OpenSetup() { Open(Tray.Setup); }

    internal void ApplyState(TrayState s) {
        if(s==null) {
            if(Runtime.Text==T("Starting Codex…","正在启动 Codex…") || Runtime.Text==T("Checking Codex…","正在检查 Codex…"))
                Runtime.Text=T("Codex status unknown","Codex 状态未知");
            Startup.Text=T("Refresh failed · reopen this menu","刷新失败 · 请重新打开菜单");
            TrayLogin.Enabled=CodexLogin.Enabled=false;
            return;
        }
        TrayLogin.Checked=s.tray;
        CodexLogin.Checked=s.startup;
        TrayLogin.Enabled=s.available && !s.trayBlocked && (s.tray || !s.trayRepair);
        CodexLogin.Enabled=s.available && !s.startupBlocked && (s.startup || !s.startupRepair);
        Runtime.Text=s.runtimeUnknown ? (s.running
                ? T("Codex running · companion status unknown","Codex 运行中 · 伴随程序状态未知")
                : T("Codex status unknown","Codex 状态未知"))
            : s.companion ? T("Prediction companion running","预测伴随程序运行中")
            : s.running ? T("No companion detected · restart Codex to connect","未检测到伴随程序 · 需重启 Codex 接入")
            : T("Codex is closed · ready to launch","Codex 未启动 · 可从这里打开");
        string info=s.pending ? T("Recover in Setup","请在启动设置中恢复")
            : !s.installed ? T("Install with Setup to manage sign-in","请先安装，再管理登录自启")
            : !s.available ? T("Build mismatch · review in Setup","安装版本不同 · 请打开启动设置核对")
            : T("Sign-in settings available","可管理登录自启");
        if(s.official||s.other) info=(s.available?"":info+" · ")+(s.official
            ? T("Official Codex starts at sign-in","原版 Codex 已设自启")
            : T("Another Codex startup entry detected","检测到其他 Codex 自启入口"));
        else if(s.unknown && s.available) info=T("Review sign-in settings in Setup","自启状态不确定 · 请在启动设置中核对");
        Startup.Text=info;
        TrayLogin.Text=T("Run tray at sign-in","登录时启动预测托盘")+
            Hint(s.trayBlocked,s.trayRepair,s.tray && s.trayDisabled,false);
        CodexLogin.Text=T("Start Codex with predictions at sign-in","登录时启动带预测的 Codex")+
            Hint(s.startupBlocked,s.startupRepair,s.startup && s.ownDisabled,s.startup && (s.official||s.other));
    }
    string Hint(bool blocked,bool repair,bool disabled,bool conflict) {
        if(blocked)return T(" (shortcut occupied · review in Setup)","（快捷方式被占用，请核对）");
        if(repair)return T(" (repair in Setup)","（需在启动设置中修复）");
        if(disabled)return T(" (disabled by Windows)","（已被系统禁用）");
        return conflict ? T(" (conflict · skipped)","（冲突时跳过）") : "";
    }
    string Saved(string action,TrayState s) {
        if(s==null)return T("Saved. Reopen this menu to check the result.","已保存，请重新打开菜单核对状态。");
        if((action=="tray-on" && s.trayDisabled) || (action=="codex-on" && s.ownDisabled))
            return T("Saved. Windows still disables this entry. Enable it in Startup apps.",
                "已保存。Windows 仍禁用了这一项，请在系统启动应用中启用。");
        return T("Windows sign-in settings saved.","已保存登录 Windows 时的启动设置。");
    }
    internal void Run(string action) {
        if(Busy || IsDisposed) return;
        Busy=true;
        TrayLogin.Enabled=CodexLogin.Enabled=false;
        Launch.Enabled=false;
        exit.Enabled=action==null;
        if(action=="launch")Runtime.Text=T("Starting Codex…","正在启动 Codex…");
        if(!IsHandleCreated)CreateHandle();
        var thread=new Thread(delegate() {
            int code=4;
            TrayState state=null;
            try {
                if(action!=null) code=command(action);
                state=read();
            } catch {}
            try {
                BeginInvoke(new Action(delegate {
                    if(IsDisposed)return;
                    Busy=false;
                    Launch.Enabled=exit.Enabled=true;
                    ApplyState(state);
                    if(action==null)return;
                    string message=action=="launch" ? (code==0
                        ? T("Codex started with predictions.","已通过预测入口启动 Codex。") : Launcher.Message(code))
                        : code==0 ? Saved(action,state)
                        : code==3 ? T("Review other Codex launchers in Startup apps first.","请先到系统启动应用核对其他 Codex 自启入口。")
                        : code==5 ? T("Review this shortcut and missing files in Setup.","请在启动设置中核对该入口及缺失文件。")
                        : T("Could not save. Review the installation in Setup.","未能保存，请在启动设置中检查安装状态。");
                    notify(message,code==0?ToolTipIcon.Info:ToolTipIcon.Warning);
                }));
            } catch(InvalidOperationException) {} // Tray exited during a read.
        });
        thread.IsBackground=true;
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
    }
}

internal static class Tray {
    internal static readonly string Setup=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,Installer.SetupFile);
    static int Call(string action,out string output) {
        output=null;
        var info=new ProcessStartInfo(Setup,"--startup "+action) {
            UseShellExecute=false, CreateNoWindow=true, WindowStyle=ProcessWindowStyle.Hidden,
            RedirectStandardOutput=true, StandardOutputEncoding=Encoding.UTF8
        };
        using(var process=Process.Start(info)) {
            var result=process.StandardOutput.ReadToEndAsync();
            if(!process.WaitForExit(10000) || !result.Wait(1000))return 4;
            output=result.Result;
            return process.ExitCode;
        }
    }
    static int Execute(string command) {
        if(command=="launch")return Launcher.StartFromTray();
        string ignored;
        return Call(command,out ignored);
    }
    static TrayState Read() {
        string text;
        return Call("status",out text)==0 ? new JavaScriptSerializer().Deserialize<TrayState>(text) : null;
    }
    [STAThread]
    public static int Main() {
        bool first;
        using(var gate=new Mutex(true,@"Local\CodexPredictionArchive.Tray",out first)) {
            if(!first)return 0;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using(var icon=new NotifyIcon())
            using(var menu=new TrayMenu(CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="zh",
                    Read,Execute,(text,kind)=>icon.ShowBalloonTip(3500,"Codex Predictions",text,kind))) {
                icon.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath)??SystemIcons.Application;
                icon.Text="Codex Predictions";
                icon.ContextMenuStrip=menu;
                icon.DoubleClick+=(s,e)=>menu.OpenSetup();
                icon.Visible=true;
                menu.Run(null);
                Application.Run();
                icon.Visible=false;
            }
            return 0;
        }
    }
}
