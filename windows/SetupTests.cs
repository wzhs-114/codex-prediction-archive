using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

internal static class SetupTests {
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int SHParseDisplayName(string name, IntPtr context, out IntPtr pidl, uint mask, out uint attributes);
    static void PackageLink(Installer app) {
        string official = Launcher.DesktopPath();
        if (official == null) { Console.WriteLine("SKIP: supported Store installation unavailable"); return; }
        string path = Path.Combine(app.Source,"store.lnk");
        IntPtr pidl;
        uint attributes;
        Marshal.ThrowExceptionForHR(SHParseDisplayName(@"shell:AppsFolder\"+DesktopLinks.AppId,
            IntPtr.Zero,out pidl,0,out attributes));
        var link = (DesktopLinks.Link)new DesktopLinks.ShellLink();
        try {
            link.SetIDList(pidl);
            ((IPersistFile)link).Save(path,true);
            Test(DesktopLinks.Eligible(path,official)!=null,"real AppsFolder link recognized without activation");
        } finally {
            Marshal.ReleaseComObject(link);
            Marshal.FreeCoTaskMem(pidl);
            File.Delete(path);
        }
    }
    static int count;
    static void Test(bool ok,string name) {
        if (!ok) throw new Exception("FAILED: "+name);
        count++; Console.WriteLine("PASS: "+name);
    }
    static void Fails(Action task,string name) {
        try { task(); } catch (Exception e) {
            if (e is IOException || e is InstallProblem || e is InvalidDataException) { Test(true,name); return; }
            throw;
        }
        Test(false,name);
    }
    internal static Installer Fixture(string temp, string version, SignInStatus status) {
        string source=Path.Combine(temp,"extracted " + version), desktop=Path.Combine(temp,"桌面"), startup=Path.Combine(temp,"Startup");
        foreach (string p in new[]{desktop,startup,source}) Directory.CreateDirectory(p);
        string official=Path.Combine(temp,"Store example","ChatGPT.exe");
        Directory.CreateDirectory(Path.GetDirectoryName(official));
        if (!File.Exists(official)) File.WriteAllText(official,"dummy exe, never executed");
        var hashes=new Dictionary<string,string>();
        foreach(string f in Installer.Files) {
            string path=Path.Combine(source,f);
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            File.WriteAllText(path,version+" "+f);
            hashes.Add(f,Installer.Digest(path));
        }
        return new Installer(Path.Combine(temp,"Install"),source,desktop,startup,official,version,hashes,()=>status);
    }
    static string Release(string version,string platform,bool preview) {
        return "{\"name\":\"Example\",\"tag_name\":\"v"+version+"\",\"prerelease\":"+(preview?"true":"false")+
            ",\"assets\":[{\"name\":\"Codex-Prediction-Archive-v"+version+"-"+platform+".zip\",\"state\":\"uploaded\"}]}";
    }
    static void Releases() {
        string a=Release("0.9.0","windows-x64",false);
        string b=Release("0.10.0","windows-x64-icon",true);
        string c=Release("1.0.0","macos",false);
        string d=Release("2.0.0","windows-x64",true).Replace("\"name\":\"Example\"","\"draft\":true");
        var r=ReleaseCheck.Parse("["+a+","+d+","+c+","+b+"]");
        Test(r.Version.ToString()=="0.10.0" && r.Preview,"semantic versions + Windows preview, skip drafts and other platforms");
        Test(r.Link=="https://github.com/wzhs-114/codex-prediction-archive/releases/tag/v0.10.0","fixed GitHub destination");
        Fails(()=>ReleaseCheck.Parse("["+c+"]"),"no Windows asset is not a false up-to-date result");
        Fails(()=>ReleaseCheck.Parse("["+a.Replace("0.9.0","0.9.0/../evil")+"]"),"reject malformed release paths");
        Test(SignInStatus.StoreEnabled(2) && SignInStatus.StoreEnabled(4) && !SignInStatus.StoreEnabled(1),"official startup state hints");
        Test(SignInStatus.Related(@"C:\Demo\Codex.exe") && !SignInStatus.Related("editor.exe"),"competing launcher hint");
    }
    internal static void Exercise(string temp) {
        var login=new SignInStatus();
        var a=Fixture(temp,"0.4.0",login);
        PackageLink(a);
        string direct=Path.Combine(a.Desktop,"Work.lnk"), withArgs=Path.Combine(a.Desktop,"Codex profile.lnk");
        string other=Path.Combine(a.Desktop,"Codex.lnk"), pinned=Path.Combine(a.Desktop,DesktopLinks.Name);
        string auto=Path.Combine(a.Startup,DesktopLinks.Name);
        DesktopLinks.Create(direct,a.Official,"");
        DesktopLinks.Create(withArgs,a.Official,"--profile other");
        DesktopLinks.Create(other,Path.Combine(temp,"ChatGPT.exe"),"");
        var original=Installer.Digest(direct);
        var alt=Installer.Digest(other);
        var options=a.Inspect();
        Test(!Directory.Exists(a.Root) && !options.Has("desktop") && !options.Has("login"),"inspect is read-only, defaults off");
        Test(options.Options.Count==1 && options.Options[0].Path==direct,"eligible target by exact path, not filename or arguments");
        Test(DesktopLinks.PackageTarget(@"shell:AppsFolder\"+DesktopLinks.AppId) &&
            !DesktopLinks.PackageTarget(@"shell:AppsFolder\"+DesktopLinks.AppId+"2"),"exact Store shell identity");
        Fails(()=>a.Apply(options,false,false,false,false),"empty selection keeps portable mode");
        options.Options[0].Selected=true;
        login.Official=true;
        Fails(()=>a.Apply(options,true,true,false,false),"cannot enable login alongside native startup");
        login.Official=false; login.Other=true;
        Fails(()=>a.Apply(options,true,true,false,false),"other startup needs explicit review");
        File.WriteAllText(pinned,"user owned");
        Fails(()=>a.Apply(options,true,false,false,false),"same-name user shortcut protected");
        Test(File.ReadAllText(pinned)=="user owned","foreign bytes retained");
        File.Delete(pinned);
        login.Other=false;
        a.Checkpoint=point=>{if(point=="link")throw new IOException("simulated interruption");};
        Fails(()=>a.Apply(options,true,true,false,false),"mid-install error");
        Test(!File.Exists(auto)&&!File.Exists(pinned)&&Installer.Digest(direct)==original&&!Directory.Exists(a.Current),
            "first-install rollback leaves all original shortcuts intact");
        a.Checkpoint=delegate{};
        a.Apply(options,true,true,false,false);
        Test(a.Inspect().State.Links.Count==3 && File.Exists(a.Exe),"all three user-selected options applied");
        string args; bool simple;
        Test(DesktopLinks.Read(auto,out args,out simple)==a.Exe && args=="--login","login shortcut points to stable target with explicit mode");
        Test(DesktopLinks.Read(pinned,out args,out simple)==a.Exe && simple,"independent shortcut launch");
        Test(DesktopLinks.Read(direct,out args,out simple)==a.Exe && simple && Installer.Digest(other)==alt,"only selected shortcut replaced");
        Fails(()=>a.Apply(options,true,true,false,false),"stale settings snapshot refused");
        var taken=a.Inspect().State.Links.Single(x=>x.Kind=="redirect");
        Test(taken.Before==original,"first backup saved");
        var pending=new InstallJournal { Previous=a.Inspect().State, Next=a.Inspect().State, Id=Guid.NewGuid().ToString("N") };
        pending.Next.Transaction=pending.Id;
        pending.Next.Links.RemoveAll(x=>x.Kind=="login");
        File.WriteAllText(a.Pending,new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(pending));
        File.Delete(auto);
        Test(a.Inspect().Pending,"detect interrupted shortcut change");
        a.Recover();
        Test(!a.Inspect().Pending && Installer.Digest(auto)==pending.Previous.Links.Single(x=>x.Kind=="login").After,
            "recovery undoes only uncommitted link change");
        var same=a.Inspect();
        a.Apply(same,true,true,false,false);
        Test(Installer.Digest(direct)==taken.After,"idempotent apply does not rewrite links");
        var newer=Fixture(temp,"0.5.0",login);
        var next=newer.Inspect();
        Test(next.Has("desktop") && next.Has("login") && next.Options.Single().Selected,"new package imports all choices");
        string runtime=Path.Combine(a.Current,@"app\node.exe");
        using (File.Open(runtime,FileMode.Open,FileAccess.Read,FileShare.Read)) {
            Fails(()=>newer.Apply(next,true,true,false,false),"running companion defers upgrade");
        }
        string payload=Path.Combine(newer.Source,@"app\attach.mjs");
        string value=File.ReadAllText(payload);
        File.AppendAllText(payload,"bad");
        Fails(()=>newer.Apply(next,true,true,false,false),"source checksum mismatch");
        File.WriteAllText(payload,value);
        foreach(string fail in new[]{"old","new","commit"}) {
            newer.Checkpoint=point=>{if(point==fail)throw new IOException("injected failure");};
            Fails(()=>newer.Apply(next,true,false,false,false),"upgrade failure at "+fail);
            Test(File.Exists(auto) && a.Inspect().State.Version=="0.4.0" && Installer.Digest(direct)==taken.After &&
                File.ReadAllText(runtime).StartsWith("0.4.0"),"rollback restores payload and login at "+fail);
        }
        newer.Checkpoint=delegate{};
        newer.Apply(next,true,true,false,false);
        Test(File.ReadAllText(runtime).StartsWith("0.5.0") && Installer.Digest(direct)==taken.After &&
            newer.Inspect().State.Links.Single(x=>x.Kind=="redirect").Before==original,"in-place upgrade keeps original backup");
        Fails(()=>a.Apply(a.Inspect(),true,true,false,false),"old package cannot downgrade installed app");
        var modified=File.ReadAllBytes(direct);
        File.WriteAllText(direct,"changed externally");
        Fails(()=>newer.Apply(newer.Inspect(),false,false,true,false),"changed target protected");
        Test(File.ReadAllText(direct)=="changed externally","external edit untouched");
        newer.Apply(newer.Inspect(false),true,false,false,false);
        Test(!File.Exists(auto) && File.ReadAllText(direct)=="changed externally",
            "can disable sign-in even if desktop shortcut changed externally");
        File.WriteAllBytes(direct,modified);
        newer.Apply(newer.Inspect(false),true,true,false,false);
        string backup=Path.Combine(a.Backups,original+".bin");
        var bytes=File.ReadAllBytes(backup);
        File.WriteAllText(backup,"damaged");
        Fails(()=>newer.Apply(newer.Inspect(),false,false,true,false),"damaged backup blocks destructive changes");
        File.WriteAllBytes(backup,bytes);
        var disable=newer.Inspect();
        newer.Apply(disable,true,false,false,false);
        Test(!File.Exists(auto) && File.Exists(pinned),"disable only our own sign-in entry");
        newer.Apply(newer.Inspect(),false,false,true,false);
        Test(Installer.Digest(direct)==original && Installer.Digest(other)==alt &&
            !Directory.Exists(a.Current) && !File.Exists(pinned) && !File.Exists(auto),"remove restores exact link bytes and leaves unrelated targets");
        var trayApp=Fixture(temp,"0.4.1",new SignInStatus());
        var trayOptions=trayApp.Inspect();
        trayApp.Apply(trayOptions,false,false,true,false,false);
        string trayLink=Path.Combine(trayApp.Startup,DesktopLinks.TrayName);
        Test(trayApp.Inspect().Has("tray") && File.Exists(trayLink),"tray sign-in link is independent");
        Test(DesktopLinks.Read(trayLink,out args,out simple)==trayApp.TrayExe && simple,
            "tray link points to the installed tray process");
        trayApp.Apply(trayApp.Inspect(),false,false,false,true,false);
        Test(!Directory.Exists(trayApp.Current) && !File.Exists(trayLink),"tray install removes cleanly");
        var legacy=Fixture(temp,"0.4.0",new SignInStatus());
        legacy.Apply(legacy.Inspect(),true,false,false,false);
        var legacyState=legacy.Inspect().State;
        legacyState.Files.Remove(Installer.TrayFile);
        File.Delete(Path.Combine(legacy.Current,Installer.TrayFile));
        File.WriteAllText(legacy.StatePath,new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(legacyState));
        var upgradeLegacy=Fixture(temp,"0.4.0",new SignInStatus());
        Test(!upgradeLegacy.Matches(upgradeLegacy.Inspect().State),"pre-tray build with same version requires explicit update");
        var bad=new Dictionary<string,string>(legacyState.Files);
        bad.Remove("START.md");
        Fails(()=>Installer.VerifyFiles(legacy.Current,bad,false),"manifest missing another mandatory file rejected");
        bad.Add("../outside.exe",legacyState.Files["LICENSE"]);
        Fails(()=>Installer.VerifyFiles(legacy.Current,bad,false),"unexpected manifest path rejected");
        upgradeLegacy.Checkpoint=point=>{if(point=="new")throw new IOException("test");};
        Fails(()=>upgradeLegacy.Apply(upgradeLegacy.Inspect(),true,false,true,false,false),"same-version upgrade interrupted");
        Test(!File.Exists(legacy.TrayExe) && legacy.Inspect().Has("desktop"),"same-version rollback preserves the old installation");
        upgradeLegacy.Checkpoint=delegate {};
        upgradeLegacy.Apply(upgradeLegacy.Inspect(),true,false,false,false);
        Test(File.Exists(upgradeLegacy.TrayExe) && upgradeLegacy.Inspect().State.Files.ContainsKey(Installer.TrayFile),
            "upgrade adds the tray to a legacy package");
        using(File.Open(upgradeLegacy.TrayExe,FileMode.Open,FileAccess.Read,FileShare.Read))
            Fails(()=>upgradeLegacy.Apply(upgradeLegacy.Inspect(),false,false,true,false),"tray in use protects installation");
        Test(!SignInStatus.Related("Codex Predictions Tray.exe"),"standalone tray never conflicts with Codex");
    }

    [STAThread]
    public static void Main(string[] args) {
        if (args.Length==1 && args[0]=="--check-public-releases") {
            try {
                var item=ReleaseCheck.Fetch();
                Console.WriteLine(item.Version+" "+item.Link+" preview="+item.Preview);
            } catch(Exception e) { Console.WriteLine(e); Environment.ExitCode=1; }
            return;
        }
        string dir=Directory.CreateDirectory(Path.Combine(Path.GetFullPath(".work"),"setup-test-"+Guid.NewGuid().ToString("N"))).FullName;
        Console.WriteLine(dir);
        try {
            foreach(var version in new[]{"26.1218.6710.0","26.1218.14179.0","27.101.9999.0"})
                Test(Launcher.StoreIdentity("OpenAI.Codex_"+version+"_x64__2p2nqsd0c76g0"),"Store update "+version);
            foreach(var bad in new[]{null,"OpenAI.Codex_26.1.2.3_x64__other","OpenAI.Codex_26.1.2.3_arm64__2p2nqsd0c76g0",
                "OpenAI.Codex_26.1.2.3_x64_resources_2p2nqsd0c76g0","Other.Codex_26.1.2.3_x64__2p2nqsd0c76g0"})
                Test(!Launcher.StoreIdentity(bad),"reject unrelated package");
            Releases();
            Exercise(dir);
            Console.WriteLine("Windows setup checks: "+count);
        } catch (Exception e) { Console.Error.WriteLine(e); Environment.ExitCode=1; }
    }
}
