using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using Microsoft.Win32;

// Only the current user's ordinary Desktop links are eligible for replacement.
// Read shell metadata without calling Resolve, following URLs, or running targets.
internal static class DesktopLinks {
    internal const string AppId = Launcher.Family + "!App";
    internal const string Name = "Codex Predictions.lnk";
    internal const string TrayName = "Codex Predictions Tray.lnk";
    internal const string LauncherFile = "Codex Predictions.exe";
    internal static string InstallRoot {
        get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                  "Programs", "Codex Prediction Archive"); }
    }
    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    internal class ShellLink {}
    [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface Link {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n, IntPtr data, int flags);
        void GetIDList(out IntPtr pidl);
        void SetIDList(IntPtr pidl);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetHotkey(out short key);
        void SetHotkey(short key);
        void GetShowCmd(out int cmd);
        void SetShowCmd(int cmd);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n, out int index);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string s, int index);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string s, int r);
        void Resolve(IntPtr hwnd, int flags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string s);
    }
    [DllImport("shell32.dll")]
    static extern int SHGetNameFromIDList(IntPtr pidl, uint kind, out IntPtr name);
    internal static bool Same(string a, string b) {
        return String.Equals(a, b, StringComparison.OrdinalIgnoreCase);
    }
    internal static void Create(string path, string target, string args) {
        if (File.Exists(path)) throw new IOException(path);
        var link = (Link)new ShellLink();
        try {
            link.SetPath(target);
            link.SetWorkingDirectory(Path.GetDirectoryName(target));
            link.SetIconLocation(target, 0);
            link.SetDescription("Codex Predictions");
            link.SetArguments(args);
            ((IPersistFile)link).Save(path, true);
        } finally { Marshal.FinalReleaseComObject(link); }
    }
    static string ParseTarget(Link link) {
        var text = new StringBuilder(32768);
        link.GetPath(text, text.Capacity, IntPtr.Zero, 4);
        if (text.Length != 0) return text.ToString();
        IntPtr pidl, name;
        link.GetIDList(out pidl);
        if (pidl == IntPtr.Zero) return "";
        try {
            if (SHGetNameFromIDList(pidl, 0x80028000, out name) != 0) return "";
            try {
                // Some shell builds return only the AUMID for a packaged PIDL.
                string id = Marshal.PtrToStringUni(name);
                return Same(id, AppId) ? @"shell:AppsFolder\" + id : id ?? "";
            }
            finally { Marshal.FreeCoTaskMem(name); }
        } finally { Marshal.FreeCoTaskMem(pidl); }
    }
    internal static string Read(string path, out string args, out bool simple) {
        var link = (Link)new ShellLink();
        try {
            ((IPersistFile)link).Load(path, 0);
            var text = new StringBuilder(32768);
            link.GetArguments(text, text.Capacity);
            args = text.ToString();
            short key;
            int show;
            link.GetHotkey(out key);
            link.GetShowCmd(out show);
            simple = key == 0 && show == 1 && args.Length == 0;
            return ParseTarget(link);
        } finally { Marshal.FinalReleaseComObject(link); }
    }
    internal static bool PackageTarget(string value) {
        return Same(value, @"shell:AppsFolder\" + AppId)
            || Same(value, @"::{4234d49b-0245-4df3-b780-3893943456e1}\" + AppId);
    }
    internal static string Eligible(string path, string official) {
        if (String.IsNullOrEmpty(official) || !Same(Path.GetExtension(path), ".lnk")) return null;
        try {
            var f = new FileInfo(path);
            if (f.Length < 76 || f.Length > 1024 * 1024 ||
                (f.Attributes & (FileAttributes.ReadOnly | FileAttributes.System |
                  FileAttributes.ReparsePoint | FileAttributes.Hidden | FileAttributes.Offline)) != 0) return null;
            var bytes = File.ReadAllBytes(path);
            if (BitConverter.ToUInt32(bytes, 0) != 76 || (BitConverter.ToUInt32(bytes, 20) & 0x2000) != 0) return null;
            string args;
            bool simple;
            string target = Read(path, out args, out simple);
            if (!simple) return null;
            return Same(target, official) || PackageTarget(target) ? target : null;
        } catch (Exception) { return null; }
    }
}

// The package exposes no cross-package public switch. Treat the OS state
// as a read-only hint. Leave all changes to other publishers to Windows.
internal sealed class SignInStatus {
    public bool Official, Unknown, Other, OwnDisabled;
    public bool TrayDisabled;
    internal bool Conflict { get { return Official || Other; } }
    public static bool StoreEnabled(int state) { return state == 2 || state == 4; }
    static int PackageState() {
        const string key = @"HKEY_CURRENT_USER\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\SystemAppData\";
        object value = Registry.GetValue(key + Launcher.Family + @"\App", "State", null);
        return value is int ? (int)value : -1;
    }
    static bool Disabled(string folder, string name) {
        const string key = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\";
        var data = Registry.GetValue(key + folder, name, null) as byte[];
        return data != null && data.Length > 0 && (data[0] == 3 || data[0] == 7);
    }
    internal static bool Related(string s) {
        foreach (string hint in new[] { DesktopLinks.AppId, "ChatGPT.exe", "Codex.exe", DesktopLinks.LauncherFile, "Codex Launcher.exe" })
            if (s.IndexOf(hint, StringComparison.OrdinalIgnoreCase) >= 0) return true;
        return false;
    }
    internal void CheckFolder(string dir, bool personal, string installedLauncher, Func<string,bool> disabled) {
        if (!Directory.Exists(dir)) return;
        foreach (string file in Directory.GetFiles(dir, "*.lnk")) {
            string name = Path.GetFileName(file);
            try {
                if (disabled(name)) continue;
                bool simple;
                string args;
                string target = DesktopLinks.Read(file, out args, out simple);
                // A foreign login shortcut can use either of our filenames.
                // Only exclude the exact personal launcher and its login mode.
                if (personal && DesktopLinks.Same(name,DesktopLinks.Name) &&
                    DesktopLinks.Same(target,installedLauncher) && args=="--login") continue;
                if (Related(target) || Related(args)) Other = true;
            } catch { Unknown = true; }
        }
    }
    internal static SignInStatus Check(string startup) {
        var result = new SignInStatus();
        try {
            int state = PackageState();
            result.Official = StoreEnabled(state);
            result.Unknown = state < 0 || state > 4;
            result.OwnDisabled = Disabled("StartupFolder", DesktopLinks.Name);
            result.TrayDisabled = Disabled("StartupFolder", DesktopLinks.TrayName);
            string installed=Path.Combine(DesktopLinks.InstallRoot,"Current",DesktopLinks.LauncherFile);
            foreach (string dir in new[] { startup, Environment.GetFolderPath(Environment.SpecialFolder.CommonStartup) }) {
                result.CheckFolder(dir,DesktopLinks.Same(dir,startup),installed,name=>Disabled("StartupFolder",name));
            }
            foreach (var hive in new[] {Registry.CurrentUser, Registry.LocalMachine}) {
                using (var key = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")) {
                    if (key == null) continue;
                    foreach (string name in key.GetValueNames()) {
                        if (Related(Convert.ToString(key.GetValue(name))) && !Disabled("Run", name))
                            result.Other = true;
                    }
                }
            }
        } catch { result.Unknown = true; }
        return result;
    }
}
