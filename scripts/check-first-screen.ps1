# Run with PowerShell 7 after building the Windows portable ZIP.
using namespace System.Windows.Automation

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -Raw -LiteralPath "$project/package.json" | ConvertFrom-Json).version
$zip = Join-Path $project "dist/PVE-Desk-Portable-$version-x64.zip"
$unpacked = [IO.Directory]::CreateTempSubdirectory('pve-desk-smoke-')
$app = $null
try {
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $unpacked.FullName)
    $profile = Join-Path $unpacked.FullName 'data'
    $marker = Join-Path $unpacked.FullName 'resources/installer-language'
    if ((Test-Path -LiteralPath $profile) -or (Test-Path -LiteralPath $marker)) {
        throw 'Expected a portable ZIP with a clean first-run profile.'
    }
    $exe = Join-Path $unpacked.FullName 'PVE Desk.exe'
    $app = Start-Process -FilePath $exe -ArgumentList '--force-renderer-accessibility' -PassThru
    $button = [PropertyCondition]::new([AutomationElement]::ControlTypeProperty, [ControlType]::Button)
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $app.Refresh()
        if ($app.HasExited) { throw "PVE Desk exited before the first screen (code $($app.ExitCode))." }
        if ($app.MainWindowHandle -ne [IntPtr]::Zero) {
            $window = [AutomationElement]::FromHandle($app.MainWindowHandle)
            $choices = $window.FindAll([TreeScope]::Descendants, $button) | ForEach-Object {
                if ($_.Current.IsEnabled -and !$_.Current.IsOffscreen) { $_.Current.Name }
            }
            if ('English' -in $choices -and 'Deutsch' -in $choices) {
                if (!(Test-Path -LiteralPath $profile -PathType Container)) { throw 'Missing portable profile.' }
                Write-Host 'First screen verified: English and Deutsch buttons are visible in the language chooser.'
                return
            }
        }
        Start-Sleep -Milliseconds 250
    } while ($timer.Elapsed.TotalSeconds -lt 45)
    throw "Timed out waiting for the language chooser (window title: '$($app.MainWindowTitle)')."
} finally {
    if ($app -and !$app.HasExited) {
        $app.Kill($true)
        if (!$app.WaitForExit(10000)) { throw 'PVE Desk did not exit.' }
    }
    if ($unpacked.Parent.FullName -ne [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath()) -or
        !$unpacked.Name.StartsWith('pve-desk-smoke-')) { throw 'Unexpected smoke test directory.' }
    Remove-Item -Recurse -Force -LiteralPath $unpacked.FullName
}
