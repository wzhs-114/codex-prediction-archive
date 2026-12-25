# Build the Windows x64 folder

Run from the repository root on Windows x64 after `npm ci --ignore-scripts`. Use a signed Windows x64 Node.js 24 binary from the OpenJS Foundation and the complete LICENSE from its matching source tag. The 2026-12-25 test used [Node.js v24.20.0](https://github.com/nodejs/node/blob/v24.20.0/LICENSE). This packaging task uses the .NET Framework 4.x compiler included with Windows.

```powershell
$license = Read-Host 'Full path to the matching Node.js LICENSE'
$dest = Join-Path $PWD '.work\windows-trial'
.\windows\build.ps1 -Destination $dest -NodeLicense $license
$check = Start-Process -FilePath "$dest\Codex Predictions.exe" -ArgumentList '--check' -WindowStyle Hidden -PassThru -Wait
$check.ExitCode
```

Use a fresh destination and keep the folder intact. Only the browser bundle, companion modules, launcher, runtime, notices and [instructions](START.md) belong in the portable folder. Local history stays under the user profile. This build does not sign the launcher or create a public release.

## Launcher icon

The compiler embeds [launcher.ico](launcher.ico) in the EXE. It contains ten sizes from 16 to 256 pixels. The portable folder needs no separate icon file. To rebuild the icon after changing [launcher.svg](launcher.svg), set `CHROME_PATH` to a local Chrome executable and run `node tools/build-icon.mjs` from the repository root. Normal builds use the checked-in ICO and do not need Chrome.

For a personal build, pass `-LauncherIcon` with the path to your own multi-size ICO. Leave this option out for distribution.

## Checks

`--check` stops before activation, does not attach, and does not access prediction history. Exit 0 means the pinned package and runtime files were found and no existing desktop was detected. Exit 2 means unsupported package, 3 an existing desktop, 4 missing files or incompatible runtime, 7 a concurrent startup, and 8 a system error. Normal launch also checks the new PID, package, path, command line, port ownership, browser identity and target page. Exit 5 or 6 means verification or panel startup could not be confirmed. The launcher never kills the official app. Quit it completely to close the debugging port, including on failure.

```powershell
npm test
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:panel
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
[void][IO.Directory]::CreateDirectory((Join-Path $PWD '.work'))
& $csc /nologo /codepage:65001 /platform:x64 /r:System.Management.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /main:LauncherTests /out:.work\launcher-tests.exe windows\Launcher.cs windows\LauncherTests.cs
if ($LASTEXITCODE -ne 0) { throw 'Test build failed' }
& .\.work\launcher-tests.exe
```

A real cold launch is a separate test. Save work, fully exit the desktop, and follow START.md. In a local thread start a draft during a reply. Check a naturally arriving prediction, preserve the draft and verify one history row. Fully quit, confirm port and companion exit, then launch from the original icon to verify the unmodified experience.

## Startup choice · 2026-12-25

- [Electron](https://www.electronjs.org/docs/latest/api/command-line-switches) documents adding the debugging switch before app readiness. A session hook can start a companion later but cannot supply the missing switch to this running build.
- [Windows activation](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-iapplicationactivationmanager-activateapplication) takes a packaged application ID and arguments. We keep the existing package identity and profile.
- [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus/blob/9598a2c556ce294cc99dffad436d474d67cc0650/README.md#L514) documents the need to relaunch a stock session. [Code-Codex](https://github.com/Rice-dog/code-codex/blob/14566a6520826b1cfcd1f0db57fa77d8f8d95401/README.md#L62-L67) documents optional desktop shortcut replacement. Our trial leaves shortcuts and Store registration untouched. These projects are references only.
