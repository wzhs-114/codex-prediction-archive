# Build the Windows x64 folder

Set the package version in `package.json`. The build uses that version for the installer manifest and the first line of the bundled `START.md`. Leave the source guide unversioned. The package test compares the two values.

Run from the repository root on Windows x64 after `npm ci --ignore-scripts`. Use a signed Windows x64 Node.js 24 binary from the OpenJS Foundation and the complete LICENSE from its matching source tag. The 2026-12-25 test used [Node.js v24.20.0](https://github.com/nodejs/node/blob/v24.20.0/LICENSE). This packaging task uses the .NET Framework 4.x compiler included with Windows.

```powershell
$license = Read-Host 'Full path to the matching Node.js LICENSE'
$dest = Join-Path $PWD '.work\windows-trial'
.\windows\build.ps1 -Destination $dest -NodeLicense $license
$check = Start-Process -FilePath "$dest\Codex Predictions.exe" -ArgumentList '--check' -WindowStyle Hidden -PassThru -Wait
$check.ExitCode
```

Use a fresh destination and keep the folder intact. The same package supports portable use, optional per-user setup and manual upgrades. The build embeds the file list, SHA-256 digests and version into Setup. These checks catch accidental edits or a mixed extraction. They do not authenticate a downloaded executable. Local history stays under the user profile. This build leaves all three EXEs unsigned and creates no public release.

## Launcher icon

The compiler embeds [launcher.ico](launcher.ico) in the launcher, Setup and tray EXEs. It contains ten sizes from 16 to 256 pixels. The portable folder needs no separate icon file. To rebuild the icon after changing [launcher.svg](launcher.svg), set `CHROME_PATH` to a local Chrome executable and run `node tools/build-icon.mjs` from the repository root. Normal builds use the checked-in ICO and do not need Chrome.

For a personal build, pass `-LauncherIcon` with the path to your own multi-size ICO. Leave this option out for distribution.

## Checks

`--check` stops before activation, does not attach, and does not access prediction history. Exit 0 means the pinned package and runtime files were found and no existing desktop was detected. Exit 2 means unsupported package, 3 an existing desktop, 4 missing files or incompatible runtime, 7 a concurrent startup, and 8 a system error. Normal launch also checks the new PID, package, path, command line, port ownership, browser identity and target page. Exit 5 or 6 means verification or panel startup could not be confirmed. The launcher never kills the official app. Quit it completely to close the debugging port, including on failure.

```powershell
npm test
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:panel
.\windows\test-setup.ps1 -PackageFolder $dest
```

The Windows tests use temporary shortcuts, fake desktop and startup folders and offscreen WPF and WinForms rendering. The tray tests dispatch real menu clicks against an isolated status provider and a simulated launcher. If the supported package is present, the tests create a temporary AppsFolder link without activating its target. Use only a trusted local build with `-PackageFolder`. This loads the assembly, renders the real initial screen and installs its payload into a test directory. Omit the option for source-only checks. Add `-CheckPublicReleases` to opt into a live API check. Keep screenshots private as they can contain local paths.

A real cold launch is a separate test. Save work, fully exit the desktop, and follow START.md. In a local thread start a draft during a reply. Check a naturally arriving prediction, preserve the draft and verify one history row. Fully quit, confirm port and companion exit, then launch from the original icon to verify the unmodified experience.

After a fixed installation, the panel's tray and Codex sign-in switches call the installed Setup binary with narrow private commands. The tray uses the same commands from its right-click menu. These paths do not use PowerShell, change the official Store package or update desktop shortcuts outside the journal. Setup remains the owner of the journal, startup conflict checks and shortcut ownership. Portable packages without an installed state show the Setup-first message.

The sign-in controls require the installed manifest to match the calling package, including same-version builds. Use the visible Setup for upgrades. A pre-tray manifest may omit only the tray executable. At login a detected conflicting launcher causes exit 9 without opening Codex. Both sign-in choices are independent of the current window.

## Startup choice · 2026-12-26

- [Windows Forms NotifyIcon](https://learn.microsoft.com/en-us/dotnet/desktop/winforms/controls/how-to-associate-a-shortcut-menu-with-a-windows-forms-notifyicon-component) provides the native menu without a separate UI runtime. Status refreshes on opening the menu and after actions. Companion status matches the bundled runtime and a desktop process on the same port. It does not claim that a particular editor is connected.

- [Electron](https://www.electronjs.org/docs/latest/api/command-line-switches) documents adding the debugging switch before app readiness. A session hook can start a companion later but cannot supply the missing switch to this running build.
- [Windows activation](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-iapplicationactivationmanager-activateapplication) takes a packaged application ID and arguments. We keep the existing package identity and profile.
- [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus/blob/9598a2c556ce294cc99dffad436d474d67cc0650/README.md#L514) describes restarting a stock session. [Code-Codex](https://github.com/Rice-dog/code-codex/tree/v0.7.53) informed the idea of optional shortcut replacement. This implementation uses [Windows shell links](https://learn.microsoft.com/en-us/windows/win32/shell/links), retains exact backup bytes and validates link ownership before changing them. It leaves the Store registration untouched.
- The [current user's Startup folder](https://support.microsoft.com/en-us/windows/experience/startup-boot/configure-startup-applications-in-windows) contains the optional sign-in shortcut. Store registration and startup approval values are read-only hints. Their presence and representation can change. [Startup apps](https://learn.microsoft.com/en-us/windows/apps/develop/launch/launch-settings-app) remains the place to review Windows settings.
- A manual check reads the first 30 [GitHub releases](https://docs.github.com/en/rest/releases/releases#list-releases), including previews with an uploaded Windows x64 ZIP. The helper uses [.NET Framework 4.8 network defaults](https://learn.microsoft.com/en-us/dotnet/framework/network-programming/tls) for system TLS negotiation. The link is built from the fixed repository and a validated numeric tag.
