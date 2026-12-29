// Build with the .NET Framework compiler on Windows. No elevation, shell
// replacement, persistent hooks, or writes to the desktop installation.
using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Collections.Generic;

internal static class Launcher {
    internal const string Family = "OpenAI.Codex_2p2nqsd0c76g0";
    static readonly string Folder = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
    static readonly string Node = Path.Combine(Folder, "node.exe");
    internal static readonly string[] RuntimeFiles = {
        "node.exe", "attach.mjs", "archive.mjs", "companion.mjs", "preview.mjs", @"dist\archive.js"
    };
    static readonly string Data = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "CodexPredictionArchive");
    static readonly bool Chinese = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";

    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int GetPackagePathByFullName(string name, ref uint length, StringBuilder path);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int GetPackageFullName(IntPtr process, ref uint length, StringBuilder name);
    [ComImport, Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Activation {
        [PreserveSig] int ActivateApplication(
            [MarshalAs(UnmanagedType.LPWStr)] string appId,
            [MarshalAs(UnmanagedType.LPWStr)] string args, uint options, out int pid);
    }

    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int GetPackagesByPackageFamily(string family, ref uint count,
        [Out] IntPtr[] names, ref uint length, IntPtr buffer);

    internal static bool StoreIdentity(string name) {
        return name!=null && Regex.IsMatch(name,@"\AOpenAI\.Codex_(?:[0-9]{1,5}\.){3}[0-9]{1,5}_x64__2p2nqsd0c76g0\z");
    }

    // Resolve on each launch. Family, publisher and architecture stay fixed.
    // Reject ambiguous registrations and package changes during discovery.
    static string RegisteredPackage() {
        uint count=0, size=0;
        if(GetPackagesByPackageFamily(Family,ref count,null,ref size,IntPtr.Zero)!=122 ||
           count==0 || count>128 || size==0 || size>65536)return null;
        var names=new IntPtr[count];
        IntPtr buffer=Marshal.AllocHGlobal(checked((int)size*2));
        try {
            if(GetPackagesByPackageFamily(Family,ref count,names,ref size,buffer)!=0)return null;
            string result=null;
            for(int i=0;i<count;i++) {
                string item=Marshal.PtrToStringUni(names[i]);
                if(!StoreIdentity(item))continue;
                if(result!=null)return null;
                result=item;
            }
            return result;
        } finally {Marshal.FreeHGlobal(buffer);}
    }

    internal static string DesktopPath() {
        return PackageExe(RegisteredPackage());
    }

    static string PackageExe(string fullName) {
        if(!StoreIdentity(fullName))return null;
        var path = new StringBuilder(4096);
        uint length = (uint)path.Capacity;
        if (GetPackagePathByFullName(fullName, ref length, path) != 0) return null;
        string exe = Path.Combine(path.ToString(), "app", "ChatGPT.exe");
        return File.Exists(exe) ? exe : null;
    }

    internal static bool IsMain(string command) {
        return String.IsNullOrWhiteSpace(command) || !Regex.IsMatch(command, @"(?:^|\s)--type=");
    }

    internal static bool IsCodexRunning() {
        using (var query = new ManagementObjectSearcher(
            "SELECT CommandLine FROM Win32_Process WHERE Name='ChatGPT.exe' AND SessionId=" +
            Process.GetCurrentProcess().SessionId))
        using (var rows = query.Get()) {
            foreach (var row in rows) if (IsMain((string)row["CommandLine"])) return true;
            return false;
        }
    }

    // Only report a matching local process pair. A running companion is not
    // proof that any particular thread currently has a prediction.
    internal static bool CompanionRunning() {
        string session=Process.GetCurrentProcess().SessionId.ToString();
        string expected=DesktopPath();
        if (expected==null) return false;
        using (var query=new ManagementObjectSearcher(
                "SELECT CommandLine, ExecutablePath FROM Win32_Process WHERE Name='node.exe' AND SessionId="+session))
        using (var rows=query.Get()) {
            foreach (var row in rows) {
                if (!DesktopLinks.Same((string)row["ExecutablePath"],Node)) continue;
                var match=Regex.Match((string)row["CommandLine"]??"",
                    @"\sattach\.mjs (\d{4,5}) ([\da-fA-F-]{36})$");
                Guid id;
                if (!match.Success || !Guid.TryParseExact(match.Groups[2].Value,"D",out id)) continue;
                using (var apps=new ManagementObjectSearcher(
                        "SELECT CommandLine, ExecutablePath FROM Win32_Process WHERE Name='ChatGPT.exe' AND SessionId="+session))
                using (var items=apps.Get())
                    foreach (var item in items)
                        if (DesktopLinks.Same((string)item["ExecutablePath"],expected) &&
                            ExactCommand((string)item["CommandLine"],int.Parse(match.Groups[1].Value))) return true;
            }
        }
        return false;
    }

    internal static string Arguments(int port) {
        if (port < 1024 || port > 65535) throw new ArgumentOutOfRangeException("port");
        return "--remote-debugging-address=127.0.0.1 --remote-debugging-port=" + port;
    }

    static int Port() {
        var socket = new TcpListener(IPAddress.Loopback, 0);
        try {
            socket.ExclusiveAddressUse = true;
            socket.Start();
            return ((IPEndPoint)socket.LocalEndpoint).Port;
        } finally { socket.Stop(); }
    }

    static int Activate(int port) {
        var cls = Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"), true);
        var manager = (Activation)Activator.CreateInstance(cls);
        try {
            int pid;
            int result = manager.ActivateApplication(Family + "!App", Arguments(port), 2, out pid);
            Marshal.ThrowExceptionForHR(result);
            return pid;
        } finally { Marshal.FinalReleaseComObject(manager); }
    }

    internal static bool ExactCommand(string command, int port) {
        return IsMain(command) && !String.IsNullOrEmpty(command)
            && Regex.IsMatch(command, @"(?:^|\s)--remote-debugging-address=127\.0\.0\.1(?:\s|$)")
            && Regex.IsMatch(command, @"(?:^|\s)--remote-debugging-port=" + port + @"(?:\s|$)")
            && Regex.Matches(command, "--remote-debugging-").Count == 2
            && !Regex.IsMatch(command, "--(user-data-dir|profile-directory)", RegexOptions.IgnoreCase);
    }

    static bool SameInstance(Process desktop, string exe, int port) {
        if (desktop.HasExited || desktop.SessionId != Process.GetCurrentProcess().SessionId) return false;
        uint length = 512;
        var package = new StringBuilder((int)length);
        if (GetPackageFullName(desktop.Handle, ref length, package) != 0 ||
            !StoreIdentity(package.ToString()) || String.IsNullOrEmpty(exe) ||
            !String.Equals(PackageExe(package.ToString()),exe,StringComparison.OrdinalIgnoreCase)) return false;
        using (var row = new ManagementObject("Win32_Process.Handle='" + desktop.Id + "'")) {
            return String.Equals((string)row["ExecutablePath"], exe, StringComparison.OrdinalIgnoreCase)
                && ExactCommand((string)row["CommandLine"], port);
        }
    }

    internal static bool OwnerMatches(int count, string address, int owner, int pid) {
        return count == 1 && address == "127.0.0.1" && owner == pid;
    }

    internal static bool Listening(int port, int pid) {
        using (var query = new ManagementObjectSearcher(@"root\StandardCimv2",
            "SELECT LocalAddress, OwningProcess FROM MSFT_NetTCPConnection WHERE State=2 AND LocalPort=" + port))
        using (var rows = query.Get()) {
            int count = 0, owner = 0;
            string address = null;
            foreach (var row in rows) {
                ++count;
                owner = Convert.ToInt32(row["OwningProcess"]);
                address = (string)row["LocalAddress"];
            }
            if (count == 0) return false;
            if (!OwnerMatches(count, address, owner, pid)) throw new InvalidOperationException();
            return true;
        }
    }

    static string Browser(int port) {
        var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/json/version");
        req.Proxy = null;
        req.AllowAutoRedirect = false;
        req.Timeout = req.ReadWriteTimeout = 1200;
        using (var reply = (HttpWebResponse)req.GetResponse())
        using (var reader = new StreamReader(reply.GetResponseStream())) {
            if (reply.StatusCode != HttpStatusCode.OK) throw new InvalidOperationException();
            char[] buf = new char[16384];
            int n = reader.ReadBlock(buf, 0, buf.Length);
            if (n == buf.Length) throw new InvalidOperationException();
            var obj = new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(new string(buf,0,n));
            string endpoint = obj["webSocketDebuggerUrl"] as string;
            string prefix = "ws://127.0.0.1:" + port + "/devtools/browser/";
            Guid id;
            if (endpoint == null || !endpoint.StartsWith(prefix, StringComparison.Ordinal)
                || !Guid.TryParseExact(endpoint.Substring(prefix.Length), "D", out id))
                throw new InvalidOperationException();
            return id.ToString("D");
        }
    }

    static bool StartCompanion(int port, string browser) {
        var info = new ProcessStartInfo(Node, "attach.mjs " + port + " " + browser) {
            WorkingDirectory = Folder, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true
        };
        info.EnvironmentVariables.Remove("NODE_OPTIONS");
        info.EnvironmentVariables.Remove("NODE_PATH");
        info.EnvironmentVariables["NODE_USE_ENV_PROXY"] = "0";
        info.EnvironmentVariables["CPA_STORAGE"] = Data;
        info.EnvironmentVariables["CPA_SETUP"] = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,
            "Codex Predictions Setup.exe");
        using (var child = Process.Start(info)) {
            var result = child.StandardOutput.ReadLineAsync();
            return result.Wait(35000) && result.Result == "READY" && !child.HasExited;
        }
    }

    static int Run(bool check) {
        string exe = DesktopPath();
        if (exe == null) return 2;
        foreach (var item in RuntimeFiles)
            if (!File.Exists(Path.Combine(Folder,item))) return 4;
        if (FileVersionInfo.GetVersionInfo(Node).FileMajorPart != 24) return 4;
        if (IsCodexRunning()) return 3;
        if (check) return 0;

        int port = Port();
        if (IsCodexRunning()) return 3;
        using (var desktop = Process.GetProcessById(Activate(port))) {
            var clock = Stopwatch.StartNew();
            while (clock.Elapsed < TimeSpan.FromSeconds(35)) {
                if (!SameInstance(desktop,exe,port)) return 5;
                if (Listening(port,desktop.Id)) {
                    string browser;
                    try { browser = Browser(port); }
                    catch (WebException) { Thread.Sleep(300); continue; }
                    if (!SameInstance(desktop,exe,port) || !Listening(port,desktop.Id)) return 5;
                    return StartCompanion(port,browser) ? 0 : 6;
                }
                Thread.Sleep(300);
            }
            return 5;
        }
    }

    // The tray uses the same guarded launcher path as a shortcut. It never
    // closes an existing Codex process and receives the same status code.
    internal static int StartFromTray() { return Guarded(false); }
    static int Guarded(bool check) {
        try {
            using (var gate = new Mutex(false, @"Local\CodexPredictionArchive.Boot")) {
                try { if (!gate.WaitOne(0)) return 7; }
                catch (AbandonedMutexException) {}
                try { return Run(check); }
                finally { gate.ReleaseMutex(); }
            }
        } catch { return 8; }
    }

    internal static string Message(int code) {
        switch (code) {
            case 2: return Chinese ? "无法确认唯一的 Windows x64 商店版 Codex。请检查安装或等待更新完成。"
                : "Could not identify a unique x64 Codex Store installation. Check the installation or wait for the update to finish.";
            case 3: return Chinese ? "Codex 已在运行，当前窗口保持不变。若已看到预测面板，直接使用即可。否则请保存工作，完全退出 Codex（包括托盘），再双击此入口。"
                : "Codex is already running. If the panel is present, keep using it. Otherwise save your work, fully quit Codex (including the tray), then open this launcher.";
            case 7: return Chinese ? "另一项启动或设置操作正在进行，请稍后重试。"
                : "Another launch or setup is in progress. Please retry shortly.";
            case 4: return Chinese ? "文件缺失或运行时不匹配。请解压整个文件夹后重试。"
                : "Missing files or incompatible runtime. Extract the whole folder before starting.";
            default: return Chinese ? "未能确认预测面板已就绪。不会关闭你的窗口。请完全退出 Codex 以关闭可能已开启的本地调试端口。"
                : "Could not confirm that the panel is ready. No windows were closed. Fully quit Codex to close any local debugging port opened during startup.";
        }
    }

    [STAThread]
    public static int Main(string[] args) {
        bool check = args.Length == 1 && args[0] == "--check";
        bool login = args.Length == 1 && args[0] == "--login";
        if (!check && !login && args.Length != 0) return 1;
        // Recheck at sign-in in case another launcher was enabled after setup.
        if (login) {
            var signals=SignInStatus.Check(Environment.GetFolderPath(Environment.SpecialFolder.Startup));
            if (signals.Conflict) return 9;
        }
        int status=Guarded(check);
        if (!check && status != 0 && !(login && (status == 3 || status == 7)))
            MessageBox.Show(Message(status), "Codex Predictions (" + status + ")",
                            MessageBoxButtons.OK, MessageBoxIcon.Information);
        return status;
    }
}
