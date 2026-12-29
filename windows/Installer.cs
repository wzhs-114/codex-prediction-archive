using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

internal sealed class ShortcutRecord {
    public string Kind, Path, Before, After;
}
internal sealed class InstalledState {
    public int Schema = 1;
    public string Version, Transaction;
    public Dictionary<string,string> Files = new Dictionary<string,string>();
    public List<ShortcutRecord> Links = new List<ShortcutRecord>();
}
internal sealed class InstallJournal {
    public string Id;
    public InstalledState Previous, Next;
    public bool Swap;
}
internal sealed class EntryChoice {
    internal string Kind, Path, Original, Target;
    internal bool Selected;
}
internal sealed class SetupSnapshot {
    internal string Stamp;
    internal InstalledState State;
    internal List<EntryChoice> Options = new List<EntryChoice>();
    internal SignInStatus Login;
    internal bool Pending;
    internal readonly HashSet<string> Blocked = new HashSet<string>();
    internal readonly HashSet<string> Missing = new HashSet<string>();
    internal bool Has(string kind) { return !Blocked.Contains(kind) && State.Links.Any(l => l.Kind == kind); }
    internal bool NeedsRepair(string kind) { return Missing.Overlaps(Installer.RequiredFiles(kind)); }
    internal SetupSnapshot ForSave(bool redirect) {
        // Hidden checkboxes keep their own selections through errors and retries.
        var copy=(SetupSnapshot)MemberwiseClone();
        copy.Options=Options.Where(o=>redirect && o.Selected).ToList();
        return copy;
    }
}

internal sealed class InstallProblem : Exception {
    public string Chinese;
    internal readonly bool Reload;
    public InstallProblem(string en, string zh, bool reload=false) : base(en) { Chinese = zh; Reload = reload; }
}

internal sealed class Installer {
    internal const string LauncherFile = DesktopLinks.LauncherFile;
    internal const string TrayFile = "Codex Predictions Tray.exe";
    internal const string SetupFile = "Codex Predictions Setup.exe";
    static readonly string[] CodexFiles = new[]{LauncherFile}.Concat(Launcher.RuntimeFiles.Select(f=>Path.Combine("app",f))).ToArray();
    static readonly string[] TrayFiles = { TrayFile, SetupFile };
    internal static readonly string[] Files = CodexFiles.Concat(TrayFiles)
        .Concat(new[]{"LICENSE","START.md",@"app\NODE-LICENSE.txt"}).ToArray();
    internal static IEnumerable<string> RequiredFiles(string kind) { return kind=="tray" ? TrayFiles : CodexFiles; }
    internal readonly string Root, Source, Desktop, Startup, Official, VersionText;
    internal readonly Dictionary<string,string> Expected;
    internal readonly Func<SignInStatus> LoginProbe;
    internal string Current { get { return Path.Combine(Root, "Current"); } }
    internal string Exe { get { return Path.Combine(Current, LauncherFile); } }
    internal string TrayExe { get { return Path.Combine(Current, TrayFile); } }
    internal string Backups { get { return Path.Combine(Root, "Backups"); } }
    internal string StatePath { get { return Path.Combine(Root, "settings.json"); } }
    internal string Pending { get { return Path.Combine(Root, "pending.json"); } }
    internal bool InPlace { get { return DesktopLinks.Same(Source, Current); } }
    static readonly StringComparer CI = StringComparer.OrdinalIgnoreCase;
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    internal Action<string> Checkpoint = delegate {};

    internal Installer(string root, string source, string desktop, string startup, string official,
        string version, Dictionary<string,string> expected, Func<SignInStatus> probe) {
        Root = root; Source = source; Desktop = desktop; Startup = startup;
        Official = official; VersionText = version; Expected = expected; LoginProbe = probe;
    }
    internal static Installer SystemInstall() {
        string source = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string startup = Environment.GetFolderPath(Environment.SpecialFolder.Startup);
        string root = DesktopLinks.InstallRoot;
        var hashes = new Dictionary<string,string>();
        string version;
        using (var reader = new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("Payload"))) {
            version = reader.ReadLine();
            string line;
            while ((line = reader.ReadLine()) != null) hashes.Add(line.Substring(65),line.Substring(0,64));
        }
        hashes.Add(SetupFile, Digest(Path.Combine(source, SetupFile)));
        return new Installer(root, source, Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
            startup, Launcher.DesktopPath(), version, hashes, () => SignInStatus.Check(startup));
    }
    static string Hex(byte[] data) { return BitConverter.ToString(data).Replace("-", ""); }
    internal static string Digest(string path) {
        using (var data = File.OpenRead(path))
        using (var hash = SHA256.Create()) return Hex(hash.ComputeHash(data));
    }
    static void Require(bool ok, string en, string zh) {
        if (!ok) throw new InstallProblem(en, zh);
    }
    static void SafePath(string path) {
        for (string dir = Path.GetFullPath(path); !String.IsNullOrEmpty(dir); dir = Path.GetDirectoryName(dir)) {
            try {
                Require((File.GetAttributes(dir) & FileAttributes.ReparsePoint) == 0,
                    "A linked folder or file needs review: " + dir, "检测到重定向文件或目录，请检查 " + dir);
            } catch (FileNotFoundException) {} catch (DirectoryNotFoundException) {}
        }
    }
    static string Fingerprint(string path) {
        SafePath(path);
        Require(!Directory.Exists(path), "Name already in use: " + path, "名称已占用 " + path);
        if (!File.Exists(path)) return null;
        if (new FileInfo(path).Length > 1024 * 1024) throw new InvalidDataException(path);
        return Digest(path);
    }
    static void Write(string path, byte[] bytes, string expected) {
        string temp = Path.Combine(Path.GetDirectoryName(path), Guid.NewGuid().ToString("N") + ".tmp");
        try {
            if (bytes != null) {
                using (var file = new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                    file.Write(bytes,0,bytes.Length); file.Flush(true);
                }
            }
            Require(Fingerprint(path) == expected, "File changed. Refresh first: " + path, "文件已变化，请先刷新 " + path);
            if (bytes == null) File.Delete(path);
            else if (expected == null) File.Move(temp,path);
            else File.Replace(temp,path,null);
        } finally { if (File.Exists(temp)) File.Delete(temp); }
    }
    static byte[] Encode(object value) { return Encoding.UTF8.GetBytes(Json.Serialize(value)); }
    string ImagePath(string digest) {
        if (digest == null || digest.Length != 64 || !digest.All(Uri.IsHexDigit)) throw new InvalidDataException();
        return Path.Combine(Backups, digest + ".bin");
    }
    void SaveImage(string path, string hash) {
        string dest = ImagePath(hash);
        if (!File.Exists(dest)) {
            Require(Fingerprint(path) == hash, "Shortcut changed. Refresh first.", "快捷方式已变化，请刷新。");
            Write(dest, File.ReadAllBytes(path), null);
        }
        VerifyImage(hash);
    }
    void VerifyImage(string hash) {
        if (hash != null) Require(Fingerprint(ImagePath(hash)) == hash,
            "Shortcut backup missing or damaged. Check " + Backups, "快捷方式备份丢失或损坏，请检查 " + Backups);
    }
    static bool IsHash(string s) { return s != null && s.Length == 64 && s.All(Uri.IsHexDigit); }
    void Validate(InstalledState state) {
        if (state == null || state.Schema != 1 || state.Links == null || state.Files == null) throw new InvalidDataException();
        Version v;
        if (state.Version == null) {
            if (state.Links.Count != 0 || state.Files.Count != 0) throw new InvalidDataException();
        } else {
            if (!Version.TryParse(state.Version,out v)) throw new InvalidDataException();
            CheckManifest(state.Files);
            if (!state.Files.ContainsKey(TrayFile) && state.Links.Any(l=>l.Kind=="tray"))
                throw new InvalidDataException();
        }
        var used = new HashSet<string>(CI);
        foreach (var a in state.Links) {
            string dir = a.Kind == "login" || a.Kind == "tray" ? Startup : Desktop;
            if (a.Kind != "login" && a.Kind != "tray" && a.Kind != "desktop" && a.Kind != "redirect") throw new InvalidDataException();
            if (String.IsNullOrEmpty(dir) || !CI.Equals(Path.GetDirectoryName(a.Path),dir) ||
                !CI.Equals(Path.GetFullPath(a.Path),a.Path) || !CI.Equals(Path.GetExtension(a.Path),".lnk")
                || Path.GetFileName(a.Path).IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || !used.Add(a.Path)
                || !IsHash(a.After)) throw new InvalidDataException();
            if (a.Kind == "redirect") {
                if (!IsHash(a.Before)) throw new InvalidDataException();
            } else if (!CI.Equals(Path.GetFileName(a.Path),a.Kind=="tray" ? DesktopLinks.TrayName : DesktopLinks.Name)
                       || a.Before != null)
                throw new InvalidDataException();
        }
    }
    InstalledState Load() {
        if (Fingerprint(StatePath) == null) return new InstalledState();
        var state = Json.Deserialize<InstalledState>(File.ReadAllText(StatePath));
        Validate(state);
        return state;
    }
    string GeneratedPath(string kind) {
        return Path.Combine(kind=="desktop" ? Desktop : Startup,kind=="tray" ? DesktopLinks.TrayName : DesktopLinks.Name);
    }
    // Only forget a definite deletion. Keep an occupied or unreadable entry in
    // the ownership ledger, but never report it as a working managed shortcut.
    void InspectLink(SetupSnapshot s,string kind) {
        string dir=kind=="desktop" ? Desktop : Startup;
        if(String.IsNullOrEmpty(dir)) { s.Blocked.Add(kind); return; }
        string path=GeneratedPath(kind);
        var link=s.State.Links.Find(l=>l.Kind==kind);
        try {
            File.GetAttributes(path);
            if(link!=null && Fingerprint(path)==link.After) return;
        } catch(FileNotFoundException) {
            if(link!=null)s.State.Links.Remove(link);
            return;
        } catch(IOException) {} catch(UnauthorizedAccessException) {} catch(InstallProblem) {} catch(InvalidDataException) {}
        s.Blocked.Add(kind);
    }
    SetupSnapshot ReadSnapshot() {
        SafePath(Root);
        var s=new SetupSnapshot {Stamp=Fingerprint(StatePath),State=Load(),Pending=Fingerprint(Pending)!=null};
        foreach(string kind in new[]{"desktop","login","tray"}) InspectLink(s,kind);
        // Status is read whenever a menu opens. Never hash the runtime here.
        foreach(string file in s.State.Files.Keys)
            if(!File.Exists(Path.Combine(Current,file))) s.Missing.Add(file);
        return s;
    }
    SetupSnapshot Reviewed(SetupSnapshot shown) {
        var live=ReadSnapshot();
        if(live.Pending || live.Stamp!=shown.Stamp || !live.Blocked.SetEquals(shown.Blocked) ||
            !live.State.Links.Select(l=>l.Path).SequenceEqual(shown.State.Links.Select(l=>l.Path),CI))
            throw new InstallProblem("Settings or shortcuts changed. Review the refreshed choices before saving.",
                "设置或快捷方式已变化，请核对刷新后的选项再保存。",true);
        return live;
    }
    internal SetupSnapshot Inspect(bool discoverDesktop = true) {
        var s=ReadSnapshot();
        s.Login=LoginProbe();
        foreach (var a in s.State.Links.Where(x => x.Kind == "redirect"))
            s.Options.Add(new EntryChoice {Kind=a.Kind,Path=a.Path,Selected=true,Original=a.After,Target=Exe});
        if (discoverDesktop && !String.IsNullOrEmpty(Desktop) && Directory.Exists(Desktop)) {
            foreach (string path in Directory.GetFiles(Desktop,"*.lnk").OrderBy(x=>x,CI)) {
                if (s.State.Links.Any(l=>CI.Equals(l.Path,path))) continue;
                var target = DesktopLinks.Eligible(path, Official);
                if (target != null) s.Options.Add(new EntryChoice {Kind="redirect",Path=path,Original=Digest(path),Target=target});
            }
        }
        return s;
    }
    static void CheckManifest(Dictionary<string,string> hashes) {
        // A pre-tray installation has exactly the previous eleven files.
        var allowed = Files.Where(f=>f!=TrayFile || hashes.ContainsKey(TrayFile));
        if (!new HashSet<string>(allowed,StringComparer.Ordinal).SetEquals(hashes.Keys)
            || hashes.Values.Any(v=>!IsHash(v))) throw new InvalidDataException();
    }
    internal bool Matches(InstalledState state) {
        return state.Version==VersionText && state.Files.Count==Expected.Count &&
            Expected.All(p=>state.Files.ContainsKey(p.Key) && state.Files[p.Key]==p.Value);
    }
    static void VerifyFile(string path,string hash) {
        SafePath(path);
        Require(File.Exists(path) && hash==Digest(path),
            "File missing or changed: " + path, "文件缺失或已改变 " + path);
    }
    internal static void VerifyFiles(string dir, Dictionary<string,string> hashes, bool exact) {
        CheckManifest(hashes);
        foreach (var file in hashes) VerifyFile(Path.Combine(dir,file.Key),file.Value);
        if (exact) {
            foreach (string sub in new[] { "", "app", @"app\dist" }) {
                foreach (string item in Directory.GetFileSystemEntries(Path.Combine(dir,sub))) {
                    SafePath(item);
                    string rel = Path.Combine(sub,Path.GetFileName(item));
                    Require(rel == "app" || rel == @"app\dist" || hashes.ContainsKey(rel),
                        "Unexpected item, left untouched: " + item, "存在额外文件，已保留 " + item);
                }
            }
        }
    }
    internal void Repair(SetupSnapshot snapshot) {
        WithLock(delegate {
            var live=Reviewed(snapshot);
            Require(!InPlace && Matches(live.State),
                "Run Setup from the original, fully extracted package to restore missing files.",
                "请从原安装包完整解压后的目录打开设置，补齐缺失文件。");
            Require(live.Missing.SetEquals(snapshot.Missing),
                "The missing files have changed. Review the installation again.","缺失文件已变化，请重新核对。");
            VerifyFiles(Source,Expected,false);
            foreach (var file in Expected)
                if(!live.Missing.Contains(file.Key))VerifyFile(Path.Combine(Current,file.Key),file.Value);
            // Repair never swaps the tree or rewrites settings. Each verified
            // addition is atomic, so an interruption leaves a smaller repair.
            foreach(string file in live.Missing) {
                string dest=Path.Combine(Current,file);
                SafePath(dest);
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                string temp=Path.Combine(Root,Guid.NewGuid().ToString("N")+".tmp");
                File.Copy(Path.Combine(Source,file),temp);
                try {
                    VerifyFile(temp,Expected[file]);
                    SafePath(dest);
                    File.Move(temp,dest);
                } finally { if(File.Exists(temp)) File.Delete(temp); }
                Checkpoint("repair");
            }
        });
    }
    void RemoveOwned(string dir, Dictionary<string,string> hashes) {
        if (!Directory.Exists(dir)) return;
        VerifyFiles(dir,hashes,true);
        foreach (string f in hashes.Keys) File.Delete(Path.Combine(dir,f));
        Directory.Delete(Path.Combine(dir,@"app\dist"));
        Directory.Delete(Path.Combine(dir,"app"));
        Directory.Delete(dir);
    }
    ShortcutRecord Prepare(EntryChoice c) {
        Require(Fingerprint(c.Path) == c.Original, "Shortcut changed or name occupied: " + c.Path,
            "快捷方式已变化或名称已被占用 " + c.Path);
        if (c.Kind == "redirect") {
            Require(c.Original != null && DesktopLinks.Eligible(c.Path,Official) == c.Target,
                "This shortcut no longer points to the supported app.", "原快捷方式不再指向受支持的应用。");
            SaveImage(c.Path,c.Original);
        }
        string args = c.Kind == "login" ? "--login" : "";
        string target = c.Kind == "tray" ? TrayExe : Exe;
        string temp = Path.Combine(Root,Guid.NewGuid().ToString("N")+".lnk");
        try {
            DesktopLinks.Create(temp,target,args);
            string saved;
            bool simple;
            if (!CI.Equals(DesktopLinks.Read(temp,out saved,out simple),target) || args != saved)
                throw new InvalidDataException(temp);
            string hash = Digest(temp);
            SaveImage(temp,hash);
            return new ShortcutRecord {Kind=c.Kind,Path=c.Path,Before=c.Original,After=hash};
        } finally { if (File.Exists(temp)) File.Delete(temp); }
    }
    // Changes use the exact byte snapshots recorded before the transaction.
    // Do not recreate a user-deleted shortcut or overwrite somebody else's file.
    void ChangeLinks(InstalledState from, InstalledState to, bool rollback, HashSet<string> written) {
        foreach (string path in from.Links.Concat(to.Links).Select(x=>x.Path).Distinct(CI)) {
            // A live rollback knows which writes finished. A restarted recovery
            // has only the journal and must verify the recorded snapshots.
            if (rollback && written!=null && !written.Contains(path)) continue;
            var old = from.Links.Find(x=>CI.Equals(x.Path,path));
            var next = to.Links.Find(x=>CI.Equals(x.Path,path));
            string expected = old != null ? old.After : next.Before;
            string replacement = next != null ? next.After : old.Before;
            if (expected == replacement) continue;
            if (rollback && Fingerprint(path) == replacement) continue;
            VerifyImage(replacement);
            Write(path, replacement == null ? null : File.ReadAllBytes(ImagePath(replacement)), expected);
            if (!rollback) written.Add(path);
            if (Fingerprint(path) != replacement) throw new IOException(path);
            if (!rollback) Checkpoint("link");
        }
    }
    string Stage(InstallJournal j) { return Path.Combine(Root,"new-"+j.Id); }
    string Old(InstallJournal j) { return Path.Combine(Root,"old-"+j.Id); }
    void Finish(InstallJournal j, bool committed, HashSet<string> written=null) {
        if (!committed) {
            if (j.Swap) {
                // Verify both sides before changing either tree. A rollback
                // interrupted before or after the move must also be repeatable.
                bool moved=Directory.Exists(Old(j));
                if (j.Previous.Version!=null)
                    VerifyFiles(moved ? Old(j) : Current,j.Previous.Files,true);
                if (moved || j.Previous.Version == null) {
                    if (Directory.Exists(Current)) {
                        VerifyFiles(Current,j.Next.Files,true);
                        Directory.Move(Current,Stage(j));
                    }
                    if (j.Previous.Version != null) Directory.Move(Old(j),Current);
                }
            }
            ChangeLinks(j.Next,j.Previous,true,written);
        }
        File.Delete(Pending);
        // An antivirus scanner or other open handle can delay cleanup. Never
        // roll back a committed install or recursively delete an unknown tree.
        string extra = committed ? Old(j) : Stage(j);
        try { RemoveOwned(extra,committed ? j.Previous.Files : j.Next.Files); }
        catch (Exception) { CleanupLeft = extra; }
    }
    internal string CleanupLeft;
    internal void Recover() {
        WithLock(delegate {
            if (Fingerprint(Pending) == null) return;
            var j = Json.Deserialize<InstallJournal>(File.ReadAllText(Pending));
            Guid id;
            if (!Guid.TryParseExact(j.Id,"N",out id) || j.Next.Transaction != j.Id) throw new InvalidDataException();
            Validate(j.Previous);
            Validate(j.Next);
            var state = Load();
            bool committed = state.Transaction == j.Id;
            if (!committed && state.Transaction != j.Previous.Transaction) throw new InvalidDataException();
            if (committed && j.Swap && j.Next.Version!=null)
                VerifyFiles(Current,j.Next.Files,true);
            Finish(j,committed);
        });
    }
    static void WithLock(Action run) {
        using (var gate = new Mutex(false,@"Local\CodexPredictionArchive.Boot")) {
            try {
                Require(gate.WaitOne(0),"Another launch or update is in progress. Try again.",
                    "另一个启动或更新正在进行，请稍后重试。");
            } catch (AbandonedMutexException) {}
            try { run(); } finally { gate.ReleaseMutex(); }
        }
    }
    internal void Apply(SetupSnapshot snapshot, bool desktop, bool login, bool remove, bool checkedOther) {
        Apply(snapshot, desktop, login, snapshot.Has("tray"), remove, checkedOther);
    }
    internal void Apply(SetupSnapshot snapshot, bool desktop, bool login, bool tray, bool remove, bool checkedOther) {
        WithLock(delegate {
            CleanupLeft = null;
            var live=Reviewed(snapshot);
            var before=live.State;
            var after = new InstalledState { Transaction=Guid.NewGuid().ToString("N") };
            var wanted = new List<EntryChoice>();
            if (!remove) {
                if (desktop) wanted.Add(new EntryChoice {Kind="desktop",Path=GeneratedPath("desktop")});
                if (login) wanted.Add(new EntryChoice {Kind="login",Path=GeneratedPath("login")});
                if (tray) wanted.Add(new EntryChoice {Kind="tray",Path=GeneratedPath("tray")});
                wanted.AddRange(snapshot.Options.Where(c=>c.Selected));
                Require(!wanted.Any(c=>live.Blocked.Contains(c.Kind)),
                    "An existing shortcut needs review. It was left untouched.","同名快捷方式已被占用或无法核对，已保留原件。");
                Require(wanted.Count != 0 || before.Version != null,
                    "Choose at least one option or use the portable launcher.", "请至少选择一项，或直接使用便携入口。");
                if (login && !live.Has("login")) {
                    var signals = LoginProbe();
                    Require(!signals.Official,"Turn off ChatGPT in Startup apps and refresh.",
                        "请先在启动应用中关闭原版 ChatGPT，再刷新。");
                    Require(!signals.Other && (checkedOther || !signals.Unknown),
                        "Check for other launchers before enabling sign-in.", "请先核对其他自启入口。");
                }
                Require(before.Version != null || Official != null,
                    "This version requires the supported Codex Store package.", "本版本需要受支持的 Codex 商店包。");
                Require(before.Version == null || new Version(VersionText) >= new Version(before.Version),
                    "An older package cannot replace the installed version. Use the installed setup.",
                    "旧包不能覆盖已安装的新版，请使用安装目录里的设置程序。");
                after.Version = VersionText;
                after.Files = Expected;
            }
            bool swap = remove ? before.Version!=null : !Matches(before);
            if (swap) {
                Require(!InPlace,"Run Setup from a freshly extracted ZIP to replace or remove the installed files.",
                    "要替换或移除安装文件，请从解压的完整包中打开设置程序。");
                if (before.Version == null) Require(!Directory.Exists(Current) && !File.Exists(Current),
                    "The destination already exists. Nothing was replaced.", "目标目录已有其他内容，未覆盖。");
                else {
                    VerifyFiles(Current,before.Files,true);
                    try {
                        foreach (string file in new[]{@"app\node.exe",TrayFile,SetupFile,LauncherFile})
                            if (before.Files.ContainsKey(file))
                                using (File.Open(Path.Combine(Current,file),FileMode.Open,FileAccess.Read,FileShare.None)) {}
                    } catch (IOException) {
                        throw new InstallProblem("Exit the installed Predictions tray, close its Setup and fully quit Codex, then retry.",
                            "请退出已安装的预测托盘、关闭旧设置窗口并完全退出 Codex，再点重试。");
                    }
                }
                if (!remove) VerifyFiles(Source,Expected,false);
            } else if(!remove) {
                // Check payloads only when adding an entry. Turning a broken
                // entry off never depends on the health of its target.
                var added=wanted.Where(c=>!before.Links.Any(l=>CI.Equals(l.Path,c.Path)));
                foreach(string file in added.SelectMany(c=>RequiredFiles(c.Kind)).Distinct())
                    VerifyFile(Path.Combine(Current,file),Expected[file]);
            }
            // An unrelated, externally changed desktop icon must not trap
            // the user into keeping a sign-in link. Swaps affect every entry.
            foreach (var l in before.Links) {
                if (!swap && live.Blocked.Contains(l.Kind)) {
                    after.Links.Add(l);
                    continue;
                }
                if (!swap && wanted.Any(c=>c.Kind==l.Kind && CI.Equals(c.Path,l.Path))) continue;
                Require(Fingerprint(l.Path) == l.After, "Shortcut changed or missing. Original preserved: " + l.Path,
                    "快捷方式已更改或被删除，保留现场 " + l.Path);
                VerifyImage(l.Before);
                VerifyImage(l.After);
            }
            Require(wanted.Select(c=>c.Path).Distinct(CI).Count() == wanted.Count,
                "Two choices would overwrite the same shortcut.", "两个选项将使用同名快捷方式，请只选一项。");
            if (remove && before.Version == null) return;
            Directory.CreateDirectory(Backups);
            SafePath(Backups);
            foreach (var c in wanted) {
                var l = before.Links.Find(x=>CI.Equals(x.Path,c.Path));
                if (l != null) {
                    Require(l.Kind == c.Kind,"Restore the original shortcut first.", "请先恢复原来的快捷方式。");
                    after.Links.Add(l);
                } else {
                    string parent = c.Kind == "login" || c.Kind == "tray" ? Startup : Desktop;
                    if (String.IsNullOrEmpty(parent) || !CI.Equals(parent,Path.GetDirectoryName(c.Path)) ||
                        !Directory.Exists(parent)) throw new DirectoryNotFoundException(parent);
                    after.Links.Add(Prepare(c));
                }
            }
            Validate(after);
            var j = new InstallJournal { Id=after.Transaction, Previous=before, Next=after, Swap=swap };
            if (swap && !remove) {
                foreach (string f in Files) {
                    string dest = Path.Combine(Stage(j),f);
                    Directory.CreateDirectory(Path.GetDirectoryName(dest));
                    File.Copy(Path.Combine(Source,f),dest);
                }
                VerifyFiles(Stage(j),Expected,true);
            }
            var written=new HashSet<string>(CI);
            Write(Pending,Encode(j),null);
            try {
                if (swap && before.Version != null) Directory.Move(Current,Old(j));
                Checkpoint("old");
                if (swap && !remove) Directory.Move(Stage(j),Current);
                Checkpoint("new");
                ChangeLinks(before,after,false,written);
                Checkpoint("commit");
                Write(StatePath,Encode(after),snapshot.Stamp);
            } catch {
                Finish(j,false,written);
                throw;
            }
            Finish(j,true);
        });
    }
}
