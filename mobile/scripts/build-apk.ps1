# Builds the APK to give to parents and staff.
#
#   .\scripts\build-apk.ps1                      (uses http://34.45.239.162, the CUITA demo server)
#   .\scripts\build-apk.ps1 -Server https://...  (another server)
#
# Result in mobile\release\:
#   CuitaSchool-<version>.aab          <- UPLOAD THIS ONE to the Google Play Console (Play needs an app bundle, not an APK)
#   CuitaSchool-<version>.apk          <- SEND THIS ONE. Works on every phone (32-bit and 64-bit), Android 7.0 or newer.
#   CuitaSchool-<version>-64bit.apk    smaller, only for 64-bit phones
#   CuitaSchool-<version>-32bit.apk    smaller, only for 32-bit phones (many older / cheaper phones)
#
# Never send only the 64-bit file: 32-bit phones say "App not installed".
# Raise "version:" in pubspec.yaml (e.g. 1.0.3+4 -> 1.0.4+5) before each release, or phones refuse the update and the
# Play Console refuses the upload ("Version code 4 has already been used"). The number after + must always go up.
param([string]$Server = "http://34.45.239.162")
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Test-Path "android\key.properties")) {
  Write-Warning "android\key.properties not found: signing with this computer's DEBUG key. Phones that installed a copy built on another computer will refuse this update. See README (Release signing)."
}

$version = ((Get-Content pubspec.yaml | Select-String '^version:\s*(.+)$').Matches[0].Groups[1].Value).Trim() -replace '\+', '-'
$out = "release"
New-Item -ItemType Directory -Force $out | Out-Null

Write-Host "Building the app bundle for the Google Play Store..." -ForegroundColor Cyan
flutter build appbundle --release --dart-define=API_BASE_URL=$Server
if ($LASTEXITCODE -ne 0) { throw "flutter build appbundle failed" }
Copy-Item "build\app\outputs\bundle\release\app-release.aab" "$out\CuitaSchool-$version.aab" -Force

Write-Host "Building the universal APK (all phones)..." -ForegroundColor Cyan
flutter build apk --release --dart-define=API_BASE_URL=$Server
if ($LASTEXITCODE -ne 0) { throw "flutter build failed" }
Copy-Item "build\app\outputs\flutter-apk\app-release.apk" "$out\CuitaSchool-$version.apk" -Force

Write-Host "Building the smaller per-processor APKs..." -ForegroundColor Cyan
flutter build apk --release --split-per-abi --dart-define=API_BASE_URL=$Server
if ($LASTEXITCODE -ne 0) { throw "flutter build (split) failed" }
Copy-Item "build\app\outputs\flutter-apk\app-arm64-v8a-release.apk" "$out\CuitaSchool-$version-64bit.apk" -Force
Copy-Item "build\app\outputs\flutter-apk\app-armeabi-v7a-release.apk" "$out\CuitaSchool-$version-32bit.apk" -Force

Write-Host ""
Write-Host "Play Store: upload $out\CuitaSchool-$version.aab in the Play Console" -ForegroundColor Green
Write-Host "Send parents: $out\CuitaSchool-$version.apk  (works on all phones, Android 7.0 or newer)" -ForegroundColor Green
Get-ChildItem $out -Filter "CuitaSchool-$version*.a*" | Format-Table Name, @{n = "MB"; e = { [math]::Round($_.Length / 1MB, 1) } }
