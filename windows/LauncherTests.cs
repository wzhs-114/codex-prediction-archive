using System;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;

internal static class LauncherTests {
    static void Assert(bool ok) {
        if (!ok) throw new Exception("Launcher test failed");
    }

    public static void Main() {
        const int port = 56681;
        var args = Launcher.Arguments(port);
        var cmd = "\"C:\\Program Files\\Example\\ChatGPT.exe\" " + args;
        Assert(Launcher.IsMain(null) && Launcher.IsMain(cmd));
        Assert(!Launcher.IsMain(cmd + " --type=renderer"));
        Assert(Launcher.ExactCommand(cmd,port));
        Assert(Launcher.ExactCommand(cmd + " --no-first-run",port));
        Assert(!Launcher.ExactCommand(cmd + "1",port));
        Assert(!Launcher.ExactCommand(cmd,port+1));
        Assert(!Launcher.ExactCommand("--user-data-dir=temp " + cmd,port));
        Assert(!Launcher.ExactCommand("--remote-debugging-port=1234 " + cmd,port));
        Assert(!Launcher.ExactCommand(cmd.Replace("127.0.0.1","0.0.0.0"),port));
        Assert(!Launcher.OwnerMatches(2,"127.0.0.1",103,103));
        Assert(!Launcher.OwnerMatches(1,"0.0.0.0",103,103));
        Assert(!Launcher.OwnerMatches(1,"127.0.0.1",104,103));
        Assert(Launcher.OwnerMatches(1,"127.0.0.1",103,103));
        var local = new TcpListener(IPAddress.Loopback,0);
        try {
            local.Start();
            var actual = ((IPEndPoint)local.LocalEndpoint).Port;
            Assert(Launcher.Listening(actual,Process.GetCurrentProcess().Id));
            bool denied = false;
            try { Launcher.Listening(actual,0); }
            catch (InvalidOperationException) { denied = true; }
            Assert(denied);
        } finally { local.Stop(); }
        Console.WriteLine("Windows launch rules and live loopback owner checks passed");
    }
}
