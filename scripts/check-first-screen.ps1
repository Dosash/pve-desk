# Run with PowerShell 7 on Windows after npm run dist.
using namespace System.Windows.Automation

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -Raw -LiteralPath "$project/package.json" | ConvertFrom-Json).version
$zip = "$project/dist/PVE-Desk-Portable-$version-x64.zip"
$setup = "$project/dist/PVE-Desk-Setup-$version-x64.exe"

function Stop-TestApp($app) {
    if ($app -and !$app.HasExited) {
        $app.Kill($true)
        if (!$app.WaitForExit(10000)) { throw 'PVE Desk did not exit.' }
    }
}

function Start-VerifiedApp($directory, $profile, $serverLabel) {
    node "$PSScriptRoot/check-package.cjs" $directory | Out-Host
    if ($LASTEXITCODE) { throw 'Packaged application check failed.' }
    if (Test-Path -LiteralPath $profile) { throw 'Expected a clean profile.' }
    $arguments = @('--force-renderer-accessibility')
    if ($serverLabel) { $arguments += "--user-data-dir=`"$profile`"" }
    # UI Automation checks visible controls in a real top-level Electron window.
    $app = Start-Process -FilePath "$directory/PVE Desk.exe" -ArgumentList $arguments -PassThru
    try {
        $timer = [Diagnostics.Stopwatch]::StartNew()
        do {
            $app.Refresh()
            if ($app.HasExited) { throw "PVE Desk exited before the first screen (code $($app.ExitCode))." }
            if ($app.MainWindowHandle -ne [IntPtr]::Zero) {
                $window = [AutomationElement]::FromHandle($app.MainWindowHandle)
                $type = if ($serverLabel) { [ControlType]::Edit } else { [ControlType]::Button }
                $condition = [PropertyCondition]::new([AutomationElement]::ControlTypeProperty, $type)
                $names = $window.FindAll([TreeScope]::Descendants, $condition) | ForEach-Object {
                    if ($_.Current.IsEnabled -and !$_.Current.IsOffscreen) { $_.Current.Name }
                }
                if (($serverLabel -and $serverLabel -in $names) -or
                    (!$serverLabel -and 'English' -in $names -and 'Deutsch' -in $names)) {
                    if (!(Test-Path -LiteralPath "$profile/Local Storage")) { throw 'Renderer profile was not created in the test directory.' }
                    if ($serverLabel) { Write-Host "Installed first screen: '$serverLabel' address field." }
                    else { Write-Host 'Portable first screen: English and Deutsch language buttons.' }
                    return $app
                }
            }
            Start-Sleep -Milliseconds 200
        } while ($timer.Elapsed.TotalSeconds -lt 45)
        throw "Timed out waiting for the first screen (window title: '$($app.MainWindowTitle)')."
    } catch {
        Stop-TestApp $app
        throw
    }
}

# NSIS updates a registered copy even with a different /D. Refuse to
# overwrite existing registrations, shortcuts or installer cache.
$guid = '3175b80d-74ce-5957-bbb6-0d580c319df4' # NSIS UUID for local.pvedesk.windows
$registrations = foreach ($hive in 'HKCU:', 'HKLM:') {
    foreach ($software in 'SOFTWARE', 'SOFTWARE/WOW6432Node') {
        "$hive/$software/$guid"
        "$hive/$software/Microsoft/Windows/CurrentVersion/Uninstall/$guid"
    }
}
$cacheDirectory = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'pve-desk-updater'
$cacheInstaller = Join-Path $cacheDirectory 'installer.exe'
$cacheExisted = Test-Path -LiteralPath $cacheDirectory
$shortcuts = foreach ($folder in 'DesktopDirectory','CommonDesktopDirectory','Programs','CommonPrograms') {
    Join-Path ([Environment]::GetFolderPath($folder)) 'PVE Desk.lnk'
}
foreach ($entry in ($registrations + $shortcuts + $cacheInstaller)) {
    if (Test-Path -LiteralPath $entry) { throw "Existing PVE Desk installation state detected. Run the smoke test in a clean Windows account." }
}

function Assert-IsolatedHost($allowedExe) {
    # A regression in the installer must only be able to affect our test copy.
    # Allow its Electron subprocesses and wait for the installed test app to exit.
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $others = Get-Process -Name 'PVE Desk' -ErrorAction SilentlyContinue |
            Where-Object { !$allowedExe -or $_.Path -ne $allowedExe }
        if (!$others) { return }
        Start-Sleep -Milliseconds 200
    } while ($timer.Elapsed.TotalSeconds -lt 5)
    throw 'A PVE Desk process outside the test fixture is running.'
}

function Assert-PortableWindow($app, $stage) {
    $app.Refresh()
    if ($app.HasExited -or !$app.Responding -or $app.MainWindowHandle -eq [IntPtr]::Zero) {
        throw "Portable PID $($app.Id) lost its window during $stage."
    }
    $window = [AutomationElement]::FromHandle($app.MainWindowHandle)
    $condition = [PropertyCondition]::new([AutomationElement]::NameProperty, 'English')
    $choice = $window.FindFirst([TreeScope]::Descendants, $condition)
    if (!$choice -or !$choice.Current.IsEnabled -or $choice.Current.IsOffscreen) {
        throw "Portable language chooser unavailable after $stage."
    }
    Write-Host "Portable PID $($app.Id) still shows the language chooser after $stage."
}

function Uninstall-TestApp {
    Assert-IsolatedHost $portableExe
    # Keep shortcuts until we verify their targets, also preserving the shell's
    # AppUserModelId state for portable copies used by this account.
    $result = Start-Process -FilePath $uninstall -ArgumentList '/S', '/currentuser', '--keep-shortcuts', "_?=$installDir" -WindowStyle Hidden -PassThru -Wait
    if ($result.ExitCode -ne 0) { throw "Uninstaller exited with $($result.ExitCode)." }
    if (Test-Path -LiteralPath $installedExe) { throw 'Uninstaller left the installed executable behind.' }
}

$temp = [IO.Directory]::CreateTempSubdirectory('pve-desk-smoke-')
# A sibling whose name starts with the installation path also catches prefix matches.
$portable = Join-Path $temp.FullName 'installed-portable'
$portableExe = Join-Path $portable 'PVE Desk.exe'
$portableApp = $null
$installedApp = $null
$installDir = Join-Path $temp.FullName 'installed'
$installedExe = Join-Path $installDir 'PVE Desk.exe'
$uninstall = Join-Path $installDir 'Uninstall PVE Desk.exe'
try {
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $portable)
    if (Test-Path -LiteralPath "$portable/resources/installer-language") { throw 'Unexpected installer marker in ZIP.' }
    Assert-IsolatedHost
    $portableApp = Start-VerifiedApp $portable "$portable/data" ''

    Assert-IsolatedHost $portableExe
    $installer = Start-Process -FilePath $setup -ArgumentList '/S', '/currentuser', '--no-desktop-shortcut', "/D=$installDir" -WindowStyle Hidden -Wait -PassThru
    if ($installer.ExitCode -ne 0) { throw "Installer exited with $($installer.ExitCode)." }
    Assert-PortableWindow $portableApp 'installation'
    $language = (Get-Content -Raw -LiteralPath "$installDir/resources/installer-language").Trim()
    $code = @{'1033'='en'; '1049'='ru'; '1031'='de'; '3082'='es'; '2052'='zh-CN'}[$language]
    if (!$code) { throw "Invalid installer language: $language" }
    $label = 'Server address'
    if ($code -ne 'en') { $label = (Get-Content -Raw -LiteralPath "$project/app/i18n/$code.json" | ConvertFrom-Json -AsHashtable)[$label] }
    $installedApp = Start-VerifiedApp $installDir "$($temp.FullName)/installed-profile" $label
    Stop-TestApp $installedApp
    Uninstall-TestApp
    Assert-PortableWindow $portableApp 'uninstall'
} finally {
    if ($temp.Parent.FullName -ne [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath()) -or
        !$temp.Name.StartsWith('pve-desk-smoke-')) { throw 'Unexpected smoke test directory.' }
    Stop-TestApp $installedApp
    Stop-TestApp $portableApp
    if ((Test-Path -LiteralPath $installedExe) -and (Test-Path -LiteralPath $uninstall)) { Uninstall-TestApp }
    foreach ($shortcut in $shortcuts) {
        if (Test-Path -LiteralPath $shortcut) {
            $shell = New-Object -ComObject WScript.Shell
            if ($shell.CreateShortcut($shortcut).TargetPath -eq $installedExe) { Remove-Item -LiteralPath $shortcut }
        }
    }
    if ((Test-Path -LiteralPath $cacheInstaller) -and (Get-FileHash $cacheInstaller).Hash -eq (Get-FileHash $setup).Hash) {
        Remove-Item -LiteralPath $cacheInstaller
        if (!$cacheExisted -and !(Get-ChildItem -Force -LiteralPath $cacheDirectory)) { [IO.Directory]::Delete($cacheDirectory) }
    }
    foreach ($entry in $registrations) {
        if (Test-Path -LiteralPath $entry) { throw 'Test install registration remains after uninstall.' }
    }
    Remove-Item -Recurse -Force -LiteralPath $temp.FullName
}
