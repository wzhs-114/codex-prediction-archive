using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Threading;
using System.Windows.Forms;

internal static class TrayTests {
    static void Check(bool ok,string name) {
        if(!ok)throw new Exception(name);
        Console.WriteLine("PASS: tray "+name);
    }
    static void Wait(TrayMenu menu) {
        var watch=Stopwatch.StartNew();
        while(menu.Busy && watch.ElapsedMilliseconds<5000) {
            Application.DoEvents();
            Thread.Sleep(10);
        }
        if(menu.Busy)throw new TimeoutException();
    }
    static void Draw(TrayMenu menu,string path) {
        menu.PerformLayout();
        menu.Size=menu.GetPreferredSize(Size.Empty);
        using(var image=new Bitmap(menu.Width,menu.Height)) {
            menu.DrawToBitmap(image,new Rectangle(Point.Empty,menu.Size));
            image.Save(path,ImageFormat.Png);
        }
    }
    [STAThread]
    static int Main(string[] args) {
        try {
            Application.EnableVisualStyles();
            Directory.CreateDirectory(args[0]);
            var state=new TrayState {available=true,installed=true,running=true,other=true};
            var ready=new ManualResetEvent(true);
            string last="",message="";
            using(var menu=new TrayMenu(true,()=>{ready.WaitOne(3000);return state;},command=>{
                last=command;
                if(command=="launch")return 3;
                if(command=="codex-on" && state.other)return 3;
                if(command.StartsWith("tray-"))state.tray=command=="tray-on";
                else state.startup=command=="codex-on";
                return 0;
            },(text,kind)=>message=text)) {
                menu.Run(null); Wait(menu);
                Check(menu.Runtime.Text.Contains("重启") && menu.Startup.Text.Contains("其他"),"concurrent restart and conflict hints");
                menu.CodexLogin.PerformClick(); Wait(menu);
                Check(last=="codex-on" && !menu.CodexLogin.Checked && message.Contains("核对"),"Codex startup blocked by conflict");
                menu.TrayLogin.PerformClick(); Wait(menu);
                Check(last=="tray-on" && menu.TrayLogin.Checked && !menu.CodexLogin.Checked,"tray independent");
                Draw(menu,Path.Combine(args[0],"tray-zh.png"));
                ready.Reset();
                state.other=false; state.companion=true;
                menu.Run(null);
                Check(menu.TrayLogin.Checked && !menu.TrayLogin.Enabled && menu.Runtime.Text.Contains("重启"),"last reading held while refreshing");
                ready.Set(); Wait(menu);
                Check(menu.Runtime.Text.Contains("运行中"),"companion detected");
                menu.CodexLogin.PerformClick(); Wait(menu);
                Check(menu.CodexLogin.Checked && menu.TrayLogin.Checked && message.Contains("登录 Windows"),"both enabled");
                menu.TrayLogin.PerformClick(); Wait(menu);
                Check(last=="tray-off" && !menu.TrayLogin.Checked && menu.CodexLogin.Checked,"Codex only");
                menu.CodexLogin.PerformClick(); Wait(menu);
                Check(last=="codex-off" && !menu.CodexLogin.Checked && !menu.TrayLogin.Checked,"both off");
                menu.Launch.PerformClick(); Wait(menu);
                Check(last=="launch" && message==Launcher.Message(3),"existing Codex message");
                state.available=false;
                menu.Run(null); Wait(menu);
                Check(!menu.TrayLogin.Enabled && !menu.CodexLogin.Enabled && menu.Startup.Text.Contains("安装版本"),"build mismatch disables writes");
                menu.ApplyState(null);
                Check(!menu.TrayLogin.Enabled && menu.Startup.Text.Contains("刷新失败"),"status failure disables writes");
                menu.ApplyState(new TrayState{installed=true,available=true,tray=true,runtimeUnknown=true});
                Check(menu.TrayLogin.Enabled && menu.CodexLogin.Enabled && menu.TrayLogin.Checked &&
                    menu.Runtime.Text.Contains("未知"),"process status failure does not disable sign-in controls");
                menu.ApplyState(new TrayState{installed=true,available=true,running=true,runtimeUnknown=true});
                Check(menu.Runtime.Text.Contains("运行中") && menu.Runtime.Text.Contains("未知"),
                    "unavailable companion probe is distinct from a disconnected companion");
                state=new TrayState{installed=true,available=true,startupBlocked=true,trayDisabled=true};
                menu.ApplyState(state);
                Check(!menu.CodexLogin.Enabled && menu.TrayLogin.Enabled && menu.CodexLogin.Text.Contains("占用"),
                    "an occupied Codex link leaves tray startup editable");
                menu.TrayLogin.PerformClick(); Wait(menu);
                Check(menu.TrayLogin.Checked && message.Contains("禁用") && !message.Contains("生效"),
                    "saving a disabled tray entry never promises it will run");
                state=new TrayState{installed=true,available=true,trayBlocked=true,startupRepair=true,startup=true};
                menu.ApplyState(state);
                Check(menu.CodexLogin.Enabled && !menu.TrayLogin.Enabled && menu.CodexLogin.Text.Contains("修复"),
                    "a broken Codex startup can be turned off");
                menu.CodexLogin.PerformClick(); Wait(menu);
                Check(!menu.CodexLogin.Enabled && !menu.CodexLogin.Checked,
                    "a missing launcher cannot be re-enabled before repair");
            }
            using(var menu=new TrayMenu(false,()=>state,command=>0,(text,kind)=>{})) {
                menu.ApplyState(new TrayState{installed=true,available=true,tray=true,trayDisabled=true,startup=true,ownDisabled=true});
                Check(menu.TrayLogin.Text.Contains("disabled") && menu.CodexLogin.Text.Contains("disabled"),"Windows disable flags are separate");
                Draw(menu,Path.Combine(args[0],"tray-en.png"));
            }
            return 0;
        } catch(Exception e) {Console.Error.WriteLine(e);return 1;}
    }
}
