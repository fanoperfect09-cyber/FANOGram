# Compile l'APK de FANOGram (debug). Nécessite : Node.js, JDK 21 (JAVA_HOME), SDK Android.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Test-Path ".env")) { throw "Créez d'abord le fichier .env (voir ANDROID.md) avec VITE_TG_API_ID et VITE_TG_API_HASH." }
if (-not $env:JAVA_HOME) { throw "JAVA_HOME n'est pas défini : installez un JDK 21." }
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
npm install
npm run android:sync
Set-Location android
"sdk.dir=$($env:ANDROID_HOME -replace '\','/')" | Out-File local.properties -Encoding ascii
.\gradlew.bat assembleDebug
Copy-Item app\build\outputs\apk\debug\app-debug.apk ..\FANOGram.apk -Force
Write-Host "APK prêt : FANOGram.apk"
