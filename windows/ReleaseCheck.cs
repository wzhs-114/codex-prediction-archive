using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// The Windows in-box compiler otherwise selects pre-4.7 networking defaults.
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

// Metadata only. Even a hostile release body cannot choose a launch URL.
internal sealed class ReleaseCheck {
    const string Repo = "wzhs-114/codex-prediction-archive";
    const string List = "https://api.github.com/repos/" + Repo + "/releases?per_page=30";
    internal const string Releases = "https://github.com/" + Repo + "/releases";
    const int MaxBytes = 1024 * 1024;
    internal class Asset { public string name { get; set; } public string state { get; set; } }
    internal class Release {
        public string tag_name { get; set; }
        public string name { get; set; }
        public bool draft { get; set; }
        public bool prerelease { get; set; }
        public Asset[] assets { get; set; }
    }
    internal Version Version;
    internal bool Preview;
    internal string Title;
    internal string Link { get { return Releases + "/tag/v" + Version; } }
    internal static ReleaseCheck Parse(string json) {
        if (String.IsNullOrEmpty(json) || json.Length > MaxBytes) throw new InvalidDataException();
        var releases = new JavaScriptSerializer().Deserialize<Release[]>(json);
        ReleaseCheck newest = null;
        foreach (var r in releases ?? new Release[0]) {
            Version v;
            if (r == null || r.draft || r.assets == null ||
                !Regex.IsMatch(r.tag_name ?? "", @"\Av(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\z") ||
                !System.Version.TryParse(r.tag_name.Substring(1),out v) || (newest != null && newest.Version >= v)) continue;
            string stem = "Codex-Prediction-Archive-" + r.tag_name + "-windows-x64";
            if (!r.assets.Any(a=>a != null && a.state=="uploaded" && (a.name==stem+".zip" || a.name==stem+"-icon.zip"))) continue;
            string title = Regex.Replace(r.name ?? "",@"[\p{C}\s]+"," ").Trim();
            newest = new ReleaseCheck { Version=v,Preview=r.prerelease,Title=title.Length>140 ? title.Substring(0,139)+"…" : title };
        }
        if (newest == null) throw new InvalidDataException("No Windows releases");
        return newest;
    }
    internal static ReleaseCheck Fetch() {
        var request = (HttpWebRequest)WebRequest.Create(List);
        request.UserAgent = "Codex-Prediction-Archive-Setup";
        request.Accept = "application/vnd.github+json";
        request.AllowAutoRedirect = false;
        request.Timeout = request.ReadWriteTimeout = 9000;
        using (var response = (HttpWebResponse)request.GetResponse())
        using (var input = response.GetResponseStream())
        using (var data = new MemoryStream()) {
            if (response.StatusCode != HttpStatusCode.OK || response.ContentLength > MaxBytes) throw new InvalidDataException();
            var buf = new byte[16384];
            int n;
            while ((n = input.Read(buf,0,buf.Length)) != 0) {
                if (data.Length+n > MaxBytes) throw new InvalidDataException();
                data.Write(buf,0,n);
            }
            return Parse(Encoding.UTF8.GetString(data.ToArray()));
        }
    }
}
