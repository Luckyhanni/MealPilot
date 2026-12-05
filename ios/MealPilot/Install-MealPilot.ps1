[CmdletBinding()]
param(
    [string]$LauncherPath,
    [string]$Distribution = 'Ubuntu-24.04'
)

function Protect-DeviceOutput {
    process {
        $line = [string]$_
        if ($line -match '^\s*Installing to device:') {
            'Installiere Meal Pilot auf dem verbundenen iPhone.'
        } else {
            $line -replace '(?i)\b(?:[a-f0-9]{8}-[a-f0-9]{16}|[a-f0-9]{40})\b', '[Geräte-ID ausgeblendet]' `
                  -replace '(?i)\bXTL-[a-z0-9]{10}\.', '[Signaturpräfix].' `
                  -replace '(?i)[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}', '[Apple-Account ausgeblendet]' `
                  -replace '^(\s*- Team ID:\s*).+$', '$1[ausgeblendet]'
        }
    }
}

if (!$LauncherPath) {
    $LauncherPath = (Get-Command pymobiledevice3.exe -ErrorAction SilentlyContinue).Source
}
if (!$LauncherPath -or !(Test-Path -LiteralPath $LauncherPath -PathType Leaf)) {
    throw 'Gib mit -LauncherPath den Pfad zur pymobiledevice3.exe an.'
}

$config = Join-Path $PSScriptRoot 'xtool.yml'
$bundleConfig = Select-String -LiteralPath $config -Pattern '^bundleID:\s*(?<bundle>[A-Za-z0-9.-]+)\s*$'
if (!$bundleConfig) {
    throw 'Die Bundle-ID fehlt in xtool.yml.'
}
$bundleId = $bundleConfig.Matches[0].Groups['bundle'].Value

$route = (& wsl.exe -d $Distribution --exec ip -4 route show default 2>$null) -join "`n"
if ($LASTEXITCODE -ne 0 -or $route -notmatch '(?m)^default via (?<gateway>[0-9.]+)\s') {
    throw 'Das Gateway für die USB-Weiterleitung in WSL ist nicht erreichbar.'
}
$usbRelay = 'USBMUXD_SOCKET_ADDRESS={0}:27015' -f $Matches.gateway

$devices = @(& wsl.exe -d $Distribution --exec env $usbRelay timeout 10s xtool devices --usb --no-wait 2>$null)
$deviceExit = $LASTEXITCODE
$usbDevices = @($devices | Where-Object { $_ -match '\[usb\]:' })
if ($deviceExit -ne 0 -or $usbDevices.Count -ne 1 -or
    $usbDevices[0] -notmatch '\[usb\]:\s*(?<id>[a-fA-F0-9]{8}-[a-fA-F0-9]{16}|[a-fA-F0-9]{40})\s*$') {
    throw 'xtool muss genau ein Gerät per USB erkennen. Schließe dein iPhone entsperrt an.'
}
$deviceId = $Matches.id
$deviceClass = & wsl.exe -d $Distribution --exec env $usbRelay timeout 8s ideviceinfo -u $deviceId -k DeviceClass 2>$null
if ($LASTEXITCODE -ne 0 -or $deviceClass -ne 'iPhone') {
    throw 'Die USB-Verbindung zum iPhone ließ sich nicht bestätigen.'
}

# Keep the signed package and its provisioning profile outside the repository.
$tempParent = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath()) -ErrorAction Stop).ProviderPath.TrimEnd('\')
$tempName = 'mealpilot-ios-' + [guid]::NewGuid().ToString('N')
$tempDir = (New-Item -ItemType Directory -Path (Join-Path $tempParent $tempName) -ErrorAction Stop).FullName
$tempDir = (Resolve-Path -LiteralPath $tempDir -ErrorAction Stop).ProviderPath
if ((Split-Path -Parent $tempDir) -ne $tempParent) {
    throw 'Der temporäre Build-Ordner liegt außerhalb des erwarteten Arbeitsverzeichnisses.'
}

try {
    $buildDir = Join-Path $tempDir 'ios\MealPilot'
    $assetDir = Join-Path $tempDir 'frontend\public'
    $repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    New-Item -ItemType Directory -Path $buildDir, $assetDir -Force -ErrorAction Stop | Out-Null
    foreach ($item in 'Package.swift', 'xtool.yml', 'Info.plist', 'Resources', 'Sources') {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $item) -Destination $buildDir -Recurse -ErrorAction Stop
    }
    Copy-Item -LiteralPath (Join-Path $repo 'frontend\public\icons') -Destination $assetDir -Recurse -ErrorAction Stop

    Write-Output 'Baue und signiere Meal Pilot mit xtool.'
    & wsl.exe -d $Distribution --cd $buildDir --exec bash -c `
        'exec timeout --kill-after=10s 240s xtool dev build --sign --ipa </dev/null' 2>&1 | Protect-DeviceOutput
    if ($LASTEXITCODE -ne 0) {
        throw 'xtool konnte die signierte iOS-App nicht bauen.'
    }
    $ipa = Join-Path $buildDir 'xtool\MealPilot.ipa'
    if (!(Test-Path -LiteralPath $ipa -PathType Leaf)) {
        throw 'Das signierte Installationspaket fehlt.'
    }

    Write-Output 'Installiere Meal Pilot auf dem verbundenen iPhone.'
    & $LauncherPath apps install --developer --no-mobdev2 --usbmux '127.0.0.1:27015' `
        --udid $deviceId $ipa 2>&1 | Protect-DeviceOutput
    if ($LASTEXITCODE -ne 0) {
        throw 'Die USB-Installation ließ sich nicht abschließen.'
    }
} finally {
    Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction Stop
}

for ($attempt = 0; $attempt -lt 3; $attempt++) {
    if ($attempt -gt 0) { Start-Sleep -Seconds 1 }
    $list = & wsl.exe -d $Distribution --exec env $usbRelay timeout 10s ideviceinstaller `
        -u $deviceId -l -o list_user -o xml 2>$null
    if ($LASTEXITCODE -eq 0 -and $list -match '^\s*<\?xml') { break }
}
if ($LASTEXITCODE -ne 0 -or -not ($list -match '^\s*<\?xml')) {
    throw 'Meal Pilot wurde installiert. Die App-Liste für den Start ließ sich nicht lesen.'
}

[xml]$apps = $list -join "`n"
$matchingIds = @($apps.SelectNodes('//dict/key[.="CFBundleIdentifier"]/following-sibling::*[1]') |
    ForEach-Object { $_.InnerText } |
    Where-Object { $_ -eq $bundleId -or $_ -match ('^XTL-[a-z0-9]{10}\.' + [regex]::Escape($bundleId) + '$') })
if ($matchingIds.Count -ne 1) {
    throw 'Die installierte Bundle-ID von Meal Pilot ließ sich nicht eindeutig bestimmen.'
}

Write-Output 'Starte Meal Pilot auf dem iPhone.'
& $LauncherPath developer dvt launch --userspace --no-mobdev2 --usbmux '127.0.0.1:27015' `
    --udid $deviceId --no-kill-existing $matchingIds[0] 2>&1 | Protect-DeviceOutput
if ($LASTEXITCODE -ne 0) {
    throw 'Meal Pilot ist installiert. Der Entwicklerdienst konnte den Start nicht abschließen.'
}
