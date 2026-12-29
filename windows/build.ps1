param(
    [Parameter(Mandatory=$true)][string]$Destination,
    [Parameter(Mandatory=$true)][string]$NodeLicense,
    [string]$Runtime = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source,
    [string]$LauncherIcon = (Join-Path $PSScriptRoot 'launcher.ico')
)
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$icon = (Get-Item -LiteralPath $LauncherIcon -ErrorAction Stop).FullName
$out = [IO.Path]::GetFullPath($Destination)
if (Test-Path -LiteralPath $out) {throw 'Choose a new output directory.'}
$signature = Get-AuthenticodeSignature -LiteralPath $Runtime
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=OpenJS Foundation,' -or
    (Get-Item -LiteralPath $Runtime).VersionInfo.FileMajorPart -ne 24) {throw 'Use a signed OpenJS Node.js 24 Windows runtime.'}
if ((& $Runtime -p 'process.arch') -ne 'x64') {throw 'Use an x64 runtime.'}
if (!(Test-Path -LiteralPath $NodeLicense -PathType Leaf) -or
    !(Select-String -LiteralPath $NodeLicense -Pattern 'Copyright Node.js contributors' -Quiet)) {throw 'Provide the corresponding Node.js LICENSE.'}
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
Push-Location -LiteralPath $source
try {
    & $Runtime build.mjs
    if ($LASTEXITCODE -ne 0) {throw 'Build failed.'}
    $app = Join-Path $out 'app'
    [void][IO.Directory]::CreateDirectory((Join-Path $app 'dist'))
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /r:System.Management.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll "/win32icon:$icon" "/out:$out\Codex Predictions.exe" windows\Launcher.cs windows\DesktopIntegration.cs
    if ($LASTEXITCODE -ne 0) {throw 'Launcher build failed.'}
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /main:Tray /r:System.Management.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll "/win32icon:$icon" "/out:$out\Codex Predictions Tray.exe" windows\Tray.cs windows\Launcher.cs windows\DesktopIntegration.cs windows\Installer.cs
    if ($LASTEXITCODE -ne 0) {throw 'Tray build failed.'}
    Copy-Item -LiteralPath $Runtime -Destination (Join-Path $app 'node.exe')
    Copy-Item -LiteralPath $NodeLicense -Destination (Join-Path $app 'NODE-LICENSE.txt')
    Copy-Item -LiteralPath 'archive.mjs','preview.mjs','companion.mjs','attach.mjs' -Destination $app
    Copy-Item -LiteralPath 'dist/archive.js' -Destination (Join-Path $app 'dist')
    Copy-Item -LiteralPath 'LICENSE' -Destination $out
    $fw = Split-Path -Parent $compiler
    $version = (Get-Content -Raw -LiteralPath 'package.json' | ConvertFrom-Json).version
    # Stamp the guide from the same version as the embedded installer manifest.
    $guide = [IO.File]::ReadAllText((Join-Path $source 'windows/START.md'))
    $guide = $guide -replace '^# Codex Predictions ', "# Codex Predictions $([char]0xB7) v$version "
    [IO.File]::WriteAllText((Join-Path $out 'START.md'),$guide,[Text.UTF8Encoding]::new($false))
    $payload = Join-Path $out 'payload.txt'
    $rows = @($version) + @(Get-ChildItem -LiteralPath $out -File -Recurse | ForEach-Object {
        (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash + ' ' + $_.FullName.Substring($out.TrimEnd('\').Length+1)
    })
    [IO.File]::WriteAllLines($payload,[string[]]$rows,[Text.UTF8Encoding]::new($false))
    try {
        & $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /main:Setup `
            /r:System.Management.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Xaml.dll `
            "/r:$fw\WPF\WindowsBase.dll" "/r:$fw\WPF\PresentationCore.dll" "/r:$fw\WPF\PresentationFramework.dll" `
            "/win32icon:$icon" /win32manifest:windows\setup.manifest "/resource:$payload,Payload" `
            "/resource:$icon,SetupLogo" /resource:windows\Setup.xaml,SetupLayout "/out:$out\Codex Predictions Setup.exe" `
            windows\Launcher.cs windows\DesktopIntegration.cs windows\Installer.cs windows\ReleaseCheck.cs windows\Setup.cs
        if ($LASTEXITCODE -ne 0) {throw 'Setup build failed.'}
    } finally { Remove-Item -LiteralPath $payload -Force }
    Write-Output "Built $out"
} finally { Pop-Location }
