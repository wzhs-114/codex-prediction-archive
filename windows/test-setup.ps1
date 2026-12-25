param(
    [string]$PackageFolder,
    [string]$Output = '.work\setup-tests',
    [switch]$CheckPublicReleases
)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    $fw = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
    $out = [IO.Directory]::CreateDirectory([IO.Path]::GetFullPath($Output)).FullName
    $test = Join-Path $out 'setup-tests.exe'
    $compiler = Join-Path $fw 'csc.exe'
    $flags = @('/nologo','/codepage:65001','/platform:x64','/target:exe',
        '/r:System.Management.dll','/r:System.Web.Extensions.dll','/r:System.Windows.Forms.dll')
    $core = @('windows\Launcher.cs','windows\DesktopIntegration.cs')
    & $compiler @flags /main:LauncherTests "/out:$out\launcher-tests.exe" @core windows\LauncherTests.cs
    if ($LASTEXITCODE -ne 0) {throw 'Launcher test build failed'}
    & "$out\launcher-tests.exe"
    if ($LASTEXITCODE -ne 0) {throw 'Launcher checks failed'}
    $core += @('windows\Installer.cs','windows\ReleaseCheck.cs','windows\SetupTests.cs')
    & $compiler @flags /main:SetupTests "/out:$test" @core
    if ($LASTEXITCODE -ne 0) {throw 'Setup test build failed'}
    & $test
    if ($LASTEXITCODE -ne 0) {throw 'Setup checks failed'}
    if ($CheckPublicReleases) {
        & $test --check-public-releases
        if ($LASTEXITCODE -ne 0) {throw 'Public release check failed'}
    }
    & $compiler @flags /r:System.Drawing.dll /main:TrayTests "/out:$out\tray-tests.exe" @core windows\Tray.cs windows\TrayTests.cs
    if ($LASTEXITCODE -ne 0) {throw 'Tray test build failed'}
    & "$out\tray-tests.exe" (Join-Path $out 'ui')
    if ($LASTEXITCODE -ne 0) {throw 'Tray menu checks failed'}
    $flags += @('/r:System.Xaml.dll',"/r:$fw\WPF\WindowsBase.dll","/r:$fw\WPF\PresentationCore.dll",
        "/r:$fw\WPF\PresentationFramework.dll",'/resource:windows\launcher.ico,SetupLogo',
        '/resource:windows\Setup.xaml,SetupLayout')
    & $compiler @flags /main:SetupUiTests "/out:$out\ui-tests.exe" @core windows\Setup.cs windows\SetupUiTests.cs
    if ($LASTEXITCODE -ne 0) {throw 'Setup UI test build failed'}
    $options = @( (Join-Path $out 'ui') )
    if ($PackageFolder) { $options += (Get-Item -LiteralPath $PackageFolder).FullName }
    & "$out\ui-tests.exe" @options
    if ($LASTEXITCODE -ne 0) {throw 'Setup UI checks failed'}
} finally { Pop-Location }
