using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

internal static class SetupUiTests {
    static string output;
    static void Assert(bool value, string message) {
        if (!value) throw new Exception("FAILED "+message);
        Console.WriteLine("PASS: "+message);
    }
    static void Pump(Func<bool> until) {
        var clock=System.Diagnostics.Stopwatch.StartNew();
        do {
            Dispatcher.CurrentDispatcher.Invoke(DispatcherPriority.Background, new Action(delegate{}));
            if (until()) return;
            Thread.Sleep(10);
        } while(clock.ElapsedMilliseconds<8000);
        throw new TimeoutException();
    }
    static void Click(SetupView ui, string name) {
        var b=ui.B(name);
        if (!b.IsEnabled) throw new Exception("Disabled: "+name);
        b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        Pump(()=>!ui.Busy);
    }
    static void Capture(SetupView ui,string name,int width=660,int height=727) {
        Render(ui.Root,name,width,height);
    }
    static void Render(FrameworkElement v,string name,int width,int height) {
        v.Measure(new Size(width,height));
        v.Arrange(new Rect(0,0,width,height));
        v.UpdateLayout();
        var bmp=new RenderTargetBitmap(width,height,96,96,PixelFormats.Pbgra32);
        bmp.Render(v);
        var encoder=new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bmp));
        using (var file=File.Create(Path.Combine(output,name+".png"))) encoder.Save(file);
    }
    // Read resources from the built binary. Never invoke its Main or change
    // the real user's setup. Apply only to a fresh sandbox with fake links.
    static void VerifyPackage(string folder,string dir) {
        var asm=Assembly.LoadFrom(Path.Combine(folder,Installer.SetupFile));
        var type=asm.GetType("Installer",true);
        const BindingFlags instance=BindingFlags.Instance|BindingFlags.NonPublic|BindingFlags.Public;
        var engine=type.GetMethod("SystemInstall",BindingFlags.Static|BindingFlags.NonPublic).Invoke(null,null);
        var hashes=(Dictionary<string,string>)type.GetField("Expected",instance).GetValue(engine);
        string version=(string)type.GetField("VersionText",instance).GetValue(engine);
        Installer.VerifyFiles(folder,hashes,true);
        Assert(hashes.Count==Installer.Files.Length,"all packaged files match embedded manifest v"+version);
        Assert(File.ReadLines(Path.Combine(folder,"START.md")).FirstOrDefault()==
            "# Codex Predictions · v"+version+" · Windows x64",
            "quick start matches installer version v"+version);
        var view=asm.GetType("SetupView",true);
        object setup=Activator.CreateInstance(view,instance,null,new object[]{engine,true},null);
        Render((FrameworkElement)view.GetField("Root",instance).GetValue(setup),"setup-local",680,730);
        var fixture=SetupTests.Fixture(dir,version,new SignInStatus());
        var app=new Installer(fixture.Root,folder,fixture.Desktop,fixture.Startup,fixture.Official,version,hashes,fixture.LoginProbe);
        app.Apply(app.Inspect(),true,false,false,false);
        Installer.VerifyFiles(app.Current,hashes,true);
        Assert(app.Inspect().Has("desktop") && File.Exists(app.Exe),"install real payload in isolated folder");
        app.Apply(app.Inspect(),false,false,true,false);
        Assert(!Directory.Exists(app.Current),"remove real payload from isolated folder");
    }
    static void RetryRedirects(string dir) {
        var old=SetupTests.Fixture(dir,"0.5.1",new SignInStatus());
        foreach(var name in new[]{"A.lnk","B.lnk"}) DesktopLinks.Create(Path.Combine(old.Desktop,name),old.Official,"");
        var selected=old.Inspect();
        foreach(var link in selected.Options)link.Selected=true;
        old.Apply(selected,false,false,false,false,false);
        var a=SetupTests.Fixture(dir,"0.5.2",new SignInStatus());
        var ui=new SetupView(a,true);
        ui.Box("Redirect").IsChecked=false;
        using(File.Open(a.TrayExe,FileMode.Open,FileAccess.Read,FileShare.Read)) Click(ui,"Apply");
        ui.Box("Redirect").IsChecked=true;
        var rows=ui.Get<StackPanel>("Candidates").Children.OfType<CheckBox>().ToArray();
        Assert(ui.B("Apply").IsEnabled && rows.Length==2 && rows.All(b=>b.IsChecked==true) &&
            ui.Snapshot.Options.All(o=>o.Selected),"retry preserves both visible and underlying redirect selections");
        foreach(bool value in new[]{false,true}) {
            rows[0].IsChecked=value;
            rows[0].RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
        }
        Click(ui,"Apply");
        Assert(a.Inspect().State.Links.Count(l=>l.Kind=="redirect")==2 && a.Matches(a.Inspect().State),
            "changing one row during retry leaves the second selected shortcut managed");
    }
    static void StartupHealth(string dir) {
        var flags=new SignInStatus();
        var a=SetupTests.Fixture(dir,"0.5.2",flags);
        a.Apply(a.Inspect(),true,true,true,false,false);
        var json=new System.Web.Script.Serialization.JavaScriptSerializer();
        Func<Dictionary<string,bool>> read=()=>json.Deserialize<Dictionary<string,bool>>(
            Setup.StartupStatus(a.Inspect(false),true,()=>false,()=>false));
        File.Delete(a.Exe);
        var s=read();
        Assert(s["available"] && s["startup"] && s["startupRepair"] && !s["trayRepair"],
            "missing launcher allows disabling the configured Codex startup");
        Assert(Setup.ApplyPanelStartup(a,"codex-on")==5 && Setup.ApplyPanelStartup(a,"codex-off")==0 &&
            Setup.ApplyPanelStartup(a,"codex-on")==5 && Setup.ApplyPanelStartup(a,"tray-off")==0 &&
            Setup.ApplyPanelStartup(a,"tray-on")==0,"only the broken startup cannot be enabled");
        var ui=new SetupView(a,true);
        Assert(!ui.Box("Login").IsEnabled && ui.Box("Tray").IsEnabled && ui.B("Repair").IsEnabled,
            "Setup offers repair without disabling the working switch");
        ui.Box("Tray").IsChecked=false;
        Capture(ui,"repair-missing");
        Click(ui,"Repair");
        Assert(File.Exists(a.Exe) && ui.Box("Login").IsEnabled && !ui.On("Tray") && a.Inspect().Has("tray"),
            "repair preserves unsaved choices and does not change the live switches");
        flags.OwnDisabled=true;
        ui.Box("Login").IsChecked=true;
        Click(ui,"Apply");
        Assert(ui.Get<TextBlock>("Status").Text.Contains("禁用") && !ui.Get<TextBlock>("Status").Text.Contains("生效"),
            "Setup distinguishes saving an entry from Windows enabling it");
        flags.OwnDisabled=false;
        Click(ui,"Rescan");
        Assert(!ui.Get<TextBlock>("Status").Text.Contains("禁用"),"rescan clears an outdated Windows approval message");
        foreach(var kind in new[]{"codex","tray"}) {
            bool tray=kind=="tray";
            string other=tray?"codex":"tray";
            Assert(Setup.ApplyPanelStartup(a,kind+"-on")==0,"prepare owned "+kind+" shortcut");
            string link=Path.Combine(a.Startup,tray?DesktopLinks.TrayName:DesktopLinks.Name);
            File.Delete(link);
            DesktopLinks.Create(link,Path.Combine(dir,"Other App.exe"),"");
            string foreign=Installer.Digest(link);
            var state=read();
            string key=tray?"tray":"startup";
            Assert(state["available"] && state[key+"Blocked"] && !state[key] &&
                Setup.ApplyPanelStartup(a,kind+"-on")==5 && Setup.ApplyPanelStartup(a,kind+"-off")==5,
                "an external "+kind+" replacement is never reported as ours");
            Assert(Setup.ApplyPanelStartup(a,other+"-on")==0 && Setup.ApplyPanelStartup(a,other+"-off")==0 &&
                Installer.Digest(link)==foreign,"the other switch still works without touching the replacement");
            ui.Load();
            Assert(!ui.Box(tray?"Tray":"Login").IsEnabled && ui.Box(tray?"Login":"Tray").IsEnabled,
                "Setup only disables the unowned "+kind+" shortcut");
            Capture(ui,"foreign-"+kind);
            File.Delete(link);
            Click(ui,"Rescan");
            Assert(ui.Box(tray?"Tray":"Login").IsEnabled,"rescan releases the cleared shortcut name");
        }
    }
    static void ConcurrentChanges(string dir) {
        var app=SetupTests.Fixture(dir,"0.5.2",new SignInStatus());
        app.Apply(app.Inspect(),true,true,true,false,false);
        var ui=new SetupView(app,true);
        ui.Box("Tray").IsChecked=false;
        Assert(Setup.ApplyPanelStartup(app,"codex-off")==0,"panel changes Codex sign-in while Setup is open");
        Click(ui,"Apply");
        Assert(!ui.On("Login") && !ui.On("Tray") && app.Inspect().Has("tray") && !app.Inspect().Has("login"),
            "stale save reloads the external change and keeps the unapplied tray choice");
        Capture(ui,"settings-changed");
        Click(ui,"Apply");
        Assert(!app.Inspect().Has("tray") && !app.Inspect().Has("login"),
            "retry saves only the reviewed choices without reopening Setup");
        ui.Box("Tray").IsChecked=true;
        File.Delete(Path.Combine(app.Desktop,DesktopLinks.Name));
        Click(ui,"Apply");
        Assert(!ui.On("Desktop") && ui.On("Tray") && !app.Inspect().Has("tray"),
            "a deleted link is reflected before an unrelated tray change");
        Click(ui,"Apply");
        Assert(app.Inspect().Has("tray") && !app.Inspect().Has("desktop"),
            "save preserves the deliberate desktop deletion");
        var json=new System.Web.Script.Serialization.JavaScriptSerializer();
        Func<bool> unavailable=()=>{throw new UnauthorizedAccessException();};
        var read=app.Inspect(false);
        var blocked=json.Deserialize<Dictionary<string,bool>>(Setup.StartupStatus(read,true,unavailable,()=>true));
        Assert(blocked["runtimeUnknown"] && blocked["available"] && blocked["tray"] && !blocked["startup"],
            "process lookup failure leaves both sign-in states usable");
        var partial=json.Deserialize<Dictionary<string,bool>>(Setup.StartupStatus(read,true,()=>true,unavailable));
        Assert(partial["runtimeUnknown"] && partial["running"] && !partial["companion"],
            "companion lookup failure retains known desktop state");
        var closed=json.Deserialize<Dictionary<string,bool>>(Setup.StartupStatus(read,true,()=>false,unavailable));
        Assert(!closed["runtimeUnknown"] && !closed["running"],"closed desktop needs no companion lookup");
        File.WriteAllText(app.Pending,"interrupted operation");
        Click(ui,"Apply");
        Assert(ui.Snapshot.Pending && ui.B("Apply").Content.ToString()=="恢复上次操作" &&
            ui.Get<TextBlock>("Status").Text.Contains("中断"),"a pending recovery overrides the generic stale settings hint");
    }
    [STAThread]
    static void Main(string[] args) {
        try {
            output=Path.GetFullPath(args[0]);
            Directory.CreateDirectory(output);
            var application=new Application();
            var dir=Path.Combine(output,"fixture-"+Guid.NewGuid().ToString("N"));
            RetryRedirects(Path.Combine(dir,"redirect"));
            StartupHealth(Path.Combine(dir,"health"));
            ConcurrentChanges(Path.Combine(dir,"concurrent"));
            if(args.Length>1) VerifyPackage(Path.GetFullPath(args[1]),Path.Combine(dir,"package"));
            var status=new SignInStatus();
            var a=SetupTests.Fixture(dir,"0.4.0",status);
            var ui=new SetupView(a,true);
            Capture(ui,"zh-empty");
            Assert(!ui.Box("Redirect").IsEnabled && !ui.B("Apply").IsEnabled,"no default changes or unverified shortcut");
            string path=Path.Combine(a.Desktop,"Codex.lnk");
            DesktopLinks.Create(path,a.Official,"");
            string before=Installer.Digest(path);
            ui.Load();
            ui.Box("Desktop").IsChecked=true;
            status.Official=true; Click(ui,"Rescan");
            ui.Box("Login").IsChecked=true;
            Capture(ui,"zh-conflict");
            Assert(!ui.B("Apply").IsEnabled,"native startup conflict prevents apply");
            status.Official=false; status.Other=true; Click(ui,"Rescan");
            Assert(!ui.B("Apply").IsEnabled,"second launcher is flagged");
            status.Other=false; status.Unknown=true; Click(ui,"Rescan");
            Assert(!ui.B("Apply").IsEnabled,"unknown startup needs review");
            ui.Box("Confirmed").IsChecked=true;
            Assert(ui.B("Apply").IsEnabled,"reviewed unknown startup permits sign-in");
            status.Unknown=false; Click(ui,"Rescan");
            ui.Box("Redirect").IsChecked=true;
            ui.Box("Tray").IsChecked=true;
            Capture(ui,"zh-options");
            Click(ui,"Apply");
            Assert(File.Exists(a.Exe) && ui.Snapshot.State.Links.Count==4,"install via UI controls");
            Assert(Setup.ApplyPanelLogin(a,"status")==0,"panel sees enabled sign-in");
            Assert(Setup.ApplyPanelLogin(a,"off")==1 && !a.Inspect(false).Has("login"),"panel disables sign-in");
            Assert(Setup.ApplyPanelLogin(a,"on")==0 && a.Inspect(false).Has("login"),"panel enables sign-in");
            Assert(Setup.ApplyPanelStartup(a,"status")==0,"panel reads tray and Codex startup state");
            Assert(Setup.ApplyPanelStartup(a,"tray-off")==0 && !a.Inspect(false).Has("tray"),"panel disables tray sign-in");
            Assert(Setup.ApplyPanelStartup(a,"tray-on")==0 && a.Inspect(false).Has("tray"),"panel enables tray sign-in");
            Assert(Setup.ApplyPanelStartup(a,"codex-off")==0 && a.Inspect(false).Has("tray"),"turning off Codex preserves tray");
            status.Other=true;
            Assert(Setup.ApplyPanelStartup(a,"codex-on")==3,"other startup blocks Codex");
            Assert(Setup.ApplyPanelStartup(a,"tray-off")==0 && !a.Inspect(false).Has("login"),"both can be off");
            Assert(Setup.ApplyPanelStartup(a,"tray-on")==0 && !a.Inspect(false).Has("login"),"tray alone has no conflict");
            status.Other=false;
            Assert(Setup.ApplyPanelStartup(a,"codex-on")==0,"both can be on");
            var different=SetupTests.Fixture(dir,"0.4.1",status);
            Assert(Setup.ApplyPanelStartup(different,"tray-off")==2 && a.Inspect(false).Has("tray"),
                "portable switches cannot upgrade or modify a different install");
            Assert(Setup.ApplyPanelStartup(a,"other")==4,"unknown command refused");
            status.TrayDisabled=true;
            Click(ui,"Rescan");
            Assert(ui.Get<TextBlock>("Warning").Text.Contains("预测托盘"),"disabled tray warning is visible");
            status.TrayDisabled=false;
            Click(ui,"Rescan");
            Click(ui,"Language");
            Capture(ui,"en-installed");
            Assert(ui.On("Desktop") && ui.On("Login") && ui.On("Tray") && ui.On("Redirect"),"language preserves selections");
            string opened=null;
            ui.Open=url=>{opened=url;};
            int requests=0;
            ui.Check=delegate { requests++; Thread.Sleep(120); return new ReleaseCheck {
                Version=new Version(0,5,0),Preview=true,Title="A sample Windows release"}; };
            Assert(requests==0,"no implicit network");
            var pos=ui.Box("Desktop").TranslatePoint(new Point(),ui.Root);
            Click(ui,"Check");
            Capture(ui,"checking");
            Assert(pos==ui.Box("Desktop").TranslatePoint(new Point(),ui.Root),"check preserves layout while waiting");
            Pump(()=>ui.B("Check").IsEnabled);
            Capture(ui,"en-update");
            Assert(pos==ui.Box("Desktop").TranslatePoint(new Point(),ui.Root),"check preserves layout on completion");
            Assert(requests==1 && opened==null,"check alone launches nothing");
            Click(ui,"View");
            Assert(opened=="https://github.com/wzhs-114/codex-prediction-archive/releases/tag/v0.5.0","click opens version page only");
            ui.Check=delegate{throw new IOException();};
            Click(ui,"Check"); Pump(()=>ui.B("Check").IsEnabled);
            Assert(ui.Get<TextBlock>("News").Text.Contains("0.5.0"),"failure preserves prior result");
            var b=SetupTests.Fixture(dir,"0.5.0",status);
            ui=new SetupView(b,true);
            Assert(ui.Get<TextBlock>("Heading").Text.Contains("0.4.0") && ui.B("Apply").Content.ToString()=="升级","upgrade preview");
            Capture(ui,"upgrade");
            using(File.Open(Path.Combine(a.Current,@"app\node.exe"),FileMode.Open,FileAccess.Read,FileShare.Read)){
                Click(ui,"Apply");
                Assert(ui.B("Apply").Content.ToString()=="重试" && ui.On("Login"),"busy upgrade preserves choices");
                Capture(ui,"busy");
            }
            Click(ui,"Apply");
            Assert(ui.Snapshot.State.Version=="0.5.0","explicit retry upgrades");
            ui.Confirm=message=>false;
            Click(ui,"Remove");
            Assert(File.Exists(a.Exe),"cancel remove");
            ui.Confirm=message=>true;
            Click(ui,"Remove");
            Assert(!File.Exists(a.Exe) && Installer.Digest(path)==before,"remove via UI restores original");
            Capture(ui,"removed");
            application.Shutdown();
        } catch(Exception e) {Console.Error.WriteLine(e);Environment.ExitCode=1;}
    }
}
