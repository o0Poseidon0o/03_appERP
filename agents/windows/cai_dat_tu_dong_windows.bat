@echo off
setlocal EnableExtensions
REM =============================================================================
REM BO CAI DAT TU DONG TOWA ITAM AGENT (WINDOWS 7 / 8 / 10 / 11 / SERVER)
REM Chuc nang:
REM   1. Tu dong xin quyen Administrator (UAC) khi nhap dup chuot
REM   2. Dung ngay IP may chu mac dinh (bam Enter) hoac nhap IP moi ngay luc cai
REM   3. Luu cau hinh ben vung vao C:\ProgramData\TowaITAM\agent.conf
REM   4. Kiem tra ket noi toi may chu va dang ky Task Scheduler chay ngam
REM   5. Dong bo ngay lap tuc lan dau tien ve may chu
REM
REM Chay tu dong khong hoi (cho GPO / trien khai hang loat):
REM   cai_dat_tu_dong_windows.bat 192.168.1.50:90 /S
REM =============================================================================

set "DEFAULT_SERVER_URL=http://192.168.20.17:90"
set "DEFAULT_SERVER_IP=192.168.20.17"
set "DEFAULT_WEB_PORT=90"
set "DEFAULT_API_PORT=3000"
set "DEFAULT_AGENT_SECRET=@Towa2026!#Secure_Agent_998811_AbCdEf"
set "INSTALL_DIR=C:\ProgramData\TowaITAM"
set "CONF_FILE=%INSTALL_DIR%\agent.conf"

REM --- 1. KIEM TRA VA TU DONG NANG QUYEN ADMINISTRATOR ---
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] Dang yeu cau quyen Administrator de dang ky Task chay ngam...
    if "%~1"=="" (
        powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    ) else (
        powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList '%*' -Verb RunAs"
    )
    exit /b
)

echo =====================================================================
echo   CAI DAT TU DONG TOWA ITAM AGENT (WINDOWS 7 / 10 / 11 - WORKGROUP)
echo =====================================================================

REM --- 1B. DOC THAM SO DONG LENH (NEU CO) ---
set "CLI_SERVER="
set "SILENT_MODE=0"
for %%A in (%*) do (
    if /I "%%~A"=="/S" set "SILENT_MODE=1"
    if /I "%%~A"=="--silent" set "SILENT_MODE=1"
    if /I "%%~A"=="-y" set "SILENT_MODE=1"
    if /I not "%%~A"=="/S" if /I not "%%~A"=="--silent" if /I not "%%~A"=="-y" (
        if not defined CLI_SERVER set "CLI_SERVER=%%~A"
    )
)

REM --- 1C. MAC DINH DUNG DIA CHI NHUNG TU MAY CHU ---
set "CUR_SERVER_URL=%DEFAULT_SERVER_URL%"
set "CUR_AGENT_SECRET=%DEFAULT_AGENT_SECRET%"

REM --- 2. CHO NGUOI DUNG BAM ENTER DUNG MAC DINH HOAC NHAP IP MOI ---
set "INPUT_SERVER=%CLI_SERVER%"
set "INPUT_SECRET="

if "%SILENT_MODE%"=="0" if not defined INPUT_SERVER (
    echo.
    echo [CAU HINH DIA CHI MAY CHU ERP]
    echo   Dia chi mac dinh : %CUR_SERVER_URL%
    echo   - Bam [Enter] de cai dat ngay bang dia chi mac dinh
    echo   - Hoac nhap dia chi IP moi (VD: 192.168.1.50 hoac 192.168.1.50:100)
    echo.
    set /p "INPUT_SERVER=  Dia chi may chu [Enter = %CUR_SERVER_URL%]: "
    set /p "INPUT_SECRET=  Ma bao mat Agent [Enter = giu nguyen mac dinh]: "
)

if not defined INPUT_SERVER set "INPUT_SERVER=%CUR_SERVER_URL%"
if not defined INPUT_SECRET set "INPUT_SECRET=%CUR_AGENT_SECRET%"

REM --- 3. MO KHOA POWERSHELL VA TAO THU MUC CAI DAT ---
echo.
echo [0/5] Dang mo khoa chinh sach PowerShell va luu cau hinh...
reg add "HKLM\SOFTWARE\Microsoft\PowerShell\1\ShellIds\Microsoft.PowerShell" /v ExecutionPolicy /t REG_SZ /d Unrestricted /f >nul 2>&1
reg add "HKLM\SOFTWARE\Wow6432Node\Microsoft\PowerShell\1\ShellIds\Microsoft.PowerShell" /v ExecutionPolicy /t REG_SZ /d Unrestricted /f >nul 2>&1
reg add "HKCU\SOFTWARE\Microsoft\PowerShell\1\ShellIds\Microsoft.PowerShell" /v ExecutionPolicy /t REG_SZ /d Unrestricted /f >nul 2>&1
reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\PowerShell" /v EnableScripts /t REG_DWORD /d 1 /f >nul 2>&1
reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\PowerShell" /v ExecutionPolicy /t REG_SZ /d Unrestricted /f >nul 2>&1
reg add "HKCU\SOFTWARE\Policies\Microsoft\Windows\PowerShell" /v EnableScripts /t REG_DWORD /d 1 /f >nul 2>&1
reg add "HKCU\SOFTWARE\Policies\Microsoft\Windows\PowerShell" /v ExecutionPolicy /t REG_SZ /d Unrestricted /f >nul 2>&1

if not exist "%INSTALL_DIR%" (
    mkdir "%INSTALL_DIR%"
)

REM --- 3B. CHUAN HOA URL/IP VA LUU VAO agent.conf (KHONG DUNG KHOI NGOAC CMD DE TRANH LOI KY TU) ---
set "TOWA_INPUT_SERVER=%INPUT_SERVER%"
set "TOWA_INPUT_SECRET=%INPUT_SECRET%"
set "TOWA_DEF_WEB_PORT=%DEFAULT_WEB_PORT%"
set "TOWA_DEF_API_PORT=%DEFAULT_API_PORT%"
set "TOWA_CONF_FILE=%CONF_FILE%"
set "HELPER_PS1=%TEMP%\towa_save_conf_%RANDOM%.ps1"

> "%HELPER_PS1%" echo $raw = ([string]$env:TOWA_INPUT_SERVER).Trim().TrimEnd('/')
>> "%HELPER_PS1%" echo $defPort = ([string]$env:TOWA_DEF_WEB_PORT).Trim()
>> "%HELPER_PS1%" echo if (-not $defPort) { $defPort = '90' }
>> "%HELPER_PS1%" echo $defApi = ([string]$env:TOWA_DEF_API_PORT).Trim()
>> "%HELPER_PS1%" echo $sec = ([string]$env:TOWA_INPUT_SECRET).Trim()
>> "%HELPER_PS1%" echo if ($raw -notmatch '^https?://') {
>> "%HELPER_PS1%" echo     if ($raw -match ':\d+$') { $raw = 'http://' + $raw }
>> "%HELPER_PS1%" echo     else { $raw = 'http://' + $raw + ':' + $defPort }
>> "%HELPER_PS1%" echo }
>> "%HELPER_PS1%" echo $u = New-Object System.Uri($raw)
>> "%HELPER_PS1%" echo $proto = $u.Scheme.ToLower()
>> "%HELPER_PS1%" echo $hostName = $u.Host
>> "%HELPER_PS1%" echo $port = $u.Port
>> "%HELPER_PS1%" echo $isDefPort = (($proto -eq 'https' -and $port -eq 443) -or ($proto -eq 'http' -and $port -eq 80))
>> "%HELPER_PS1%" echo if ($isDefPort) { $normUrl = $proto + '://' + $hostName } else { $normUrl = $proto + '://' + $hostName + ':' + $port }
>> "%HELPER_PS1%" echo if ($proto -eq 'https') { $apiPort = '' } else { $apiPort = $defApi }
>> "%HELPER_PS1%" echo $content = "SERVER_URL=$normUrl`r`nSERVER_IP=$hostName`r`nWEB_PORT=$port`r`nAPI_PORT=$apiPort`r`nAGENT_SECRET_KEY=$sec`r`n"
>> "%HELPER_PS1%" echo [System.IO.File]::WriteAllText($env:TOWA_CONF_FILE, $content, (New-Object System.Text.UTF8Encoding($false)))
>> "%HELPER_PS1%" echo Write-Host ("  [OK] Da luu cau hinh vao " + $env:TOWA_CONF_FILE + " : " + $normUrl) -ForegroundColor Cyan
>> "%HELPER_PS1%" echo try { [Net.ServicePointManager]::SecurityProtocol = [Enum]::ToObject([Net.SecurityProtocolType], 3072) } catch {}
>> "%HELPER_PS1%" echo try {
>> "%HELPER_PS1%" echo     $req = [System.Net.HttpWebRequest]::Create($normUrl + '/api/system/branding')
>> "%HELPER_PS1%" echo     $req.Timeout = 5000
>> "%HELPER_PS1%" echo     $resp = $req.GetResponse()
>> "%HELPER_PS1%" echo     $resp.Close()
>> "%HELPER_PS1%" echo     Write-Host "  [OK] Ket noi thu toi may chu ERP thanh cong!" -ForegroundColor Green
>> "%HELPER_PS1%" echo } catch {
>> "%HELPER_PS1%" echo     Write-Host ("  [CANH BAO] Chua ket noi duoc toi " + $normUrl + " (" + $_.Exception.Message + ")") -ForegroundColor Yellow
>> "%HELPER_PS1%" echo }

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HELPER_PS1%"
del /f /q "%HELPER_PS1%" >nul 2>&1

REM Doc lai gia tri da chuan hoa tu agent.conf
set "SERVER_URL=%CUR_SERVER_URL%"
set "SERVER_IP=%DEFAULT_SERVER_IP%"
set "API_PORT=%DEFAULT_API_PORT%"
for /f "usebackq tokens=1,* delims==" %%K in ("%CONF_FILE%") do (
    if /I "%%K"=="SERVER_URL" set "SERVER_URL=%%L"
    if /I "%%K"=="SERVER_IP" set "SERVER_IP=%%L"
    if /I "%%K"=="API_PORT" set "API_PORT=%%L"
)

REM --- 4. COPY HOAC TAI FILE POWERSHELL_PHANCUNG.PS1 VE MAY ---
if exist "%~dp0powershell_phancung.ps1" (
    echo [1/5] Dang sao chep powershell_phancung.ps1 vao %INSTALL_DIR%...
    copy /Y "%~dp0powershell_phancung.ps1" "%INSTALL_DIR%\powershell_phancung.ps1" >nul
) else (
    echo [1/5] Dang tai powershell_phancung.ps1 truc tiep tu %SERVER_URL%...
    set "TOWA_DL_URL=%SERVER_URL%/agent/powershell_phancung.ps1"
    set "TOWA_DL_FALLBACK=http://%SERVER_IP%:%API_PORT%/api/agent-files/powershell_phancung.ps1"
    set "TOWA_DL_DEST=%INSTALL_DIR%\powershell_phancung.ps1"
    powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Enum]::ToObject([Net.SecurityProtocolType], 3072) } catch {}; $wc = New-Object System.Net.WebClient; $wc.Encoding = [System.Text.Encoding]::UTF8; try { $wc.DownloadFile($env:TOWA_DL_URL, $env:TOWA_DL_DEST) } catch { if ($env:API_PORT) { $wc.DownloadFile($env:TOWA_DL_FALLBACK, $env:TOWA_DL_DEST) } else { throw } }"
)

if not exist "%INSTALL_DIR%\powershell_phancung.ps1" (
    echo [LOI] Khong tai duoc powershell_phancung.ps1 tu %SERVER_URL%!
    echo       Vui long kiem tra lai dia chi IP may chu hoac mang LAN.
    if "%SILENT_MODE%"=="0" pause
    exit /b 1
)

REM --- 5. TAO SCRIPT AUTO-UPDATE + RUNNER (DOC DONG TU agent.conf) ---
set "RUNNER_PS1=%INSTALL_DIR%\auto_runner.ps1"
> "%RUNNER_PS1%" echo $ErrorActionPreference = "SilentlyContinue"
>> "%RUNNER_PS1%" echo try { [Net.ServicePointManager]::SecurityProtocol = [Enum]::ToObject([Net.SecurityProtocolType], 3072) } catch {}
>> "%RUNNER_PS1%" echo $InstallDir = "C:\ProgramData\TowaITAM"
>> "%RUNNER_PS1%" echo $ConfFile = "$InstallDir\agent.conf"
>> "%RUNNER_PS1%" echo $LocalScript = "$InstallDir\powershell_phancung.ps1"
>> "%RUNNER_PS1%" echo $ServerUrl = "%SERVER_URL%"
>> "%RUNNER_PS1%" echo $ServerIP = "%SERVER_IP%"
>> "%RUNNER_PS1%" echo $ApiPort = "%API_PORT%"
>> "%RUNNER_PS1%" echo if (Test-Path $ConfFile) {
>> "%RUNNER_PS1%" echo     foreach ($rawLine in (Get-Content $ConfFile)) {
>> "%RUNNER_PS1%" echo         $line = $rawLine.Trim()
>> "%RUNNER_PS1%" echo         if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
>> "%RUNNER_PS1%" echo             $idx = $line.IndexOf("=")
>> "%RUNNER_PS1%" echo             $k = $line.Substring(0, $idx).Trim().ToUpper()
>> "%RUNNER_PS1%" echo             $v = $line.Substring($idx + 1).Trim()
>> "%RUNNER_PS1%" echo             if ($k -eq "SERVER_URL" -and $v) { $ServerUrl = $v.TrimEnd("/") }
>> "%RUNNER_PS1%" echo             if ($k -eq "SERVER_IP" -and $v) { $ServerIP = $v }
>> "%RUNNER_PS1%" echo             if ($k -eq "API_PORT") { $ApiPort = $v }
>> "%RUNNER_PS1%" echo         }
>> "%RUNNER_PS1%" echo     }
>> "%RUNNER_PS1%" echo }
>> "%RUNNER_PS1%" echo $ServerUrls = @("$ServerUrl/agent/powershell_phancung.ps1")
>> "%RUNNER_PS1%" echo if ($ApiPort -and $ServerIP -and -not $ServerUrl.StartsWith("https://")) {
>> "%RUNNER_PS1%" echo     $ServerUrls += "http://${ServerIP}:${ApiPort}/api/agent-files/powershell_phancung.ps1"
>> "%RUNNER_PS1%" echo }
>> "%RUNNER_PS1%" echo foreach ($u in $ServerUrls) {
>> "%RUNNER_PS1%" echo     try {
>> "%RUNNER_PS1%" echo         $req = [System.Net.HttpWebRequest]::Create($u)
>> "%RUNNER_PS1%" echo         $req.Timeout = 8000
>> "%RUNNER_PS1%" echo         $resp = $req.GetResponse()
>> "%RUNNER_PS1%" echo         $stream = $resp.GetResponseStream()
>> "%RUNNER_PS1%" echo         $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
>> "%RUNNER_PS1%" echo         $content = $reader.ReadToEnd()
>> "%RUNNER_PS1%" echo         $reader.Close(); $resp.Close()
>> "%RUNNER_PS1%" echo         if ($content -and $content.Length -gt 1000 -and $content -match "TOWA ITAM AGENT") {
>> "%RUNNER_PS1%" echo             [System.IO.File]::WriteAllText($LocalScript, $content, [System.Text.Encoding]::UTF8)
>> "%RUNNER_PS1%" echo             break
>> "%RUNNER_PS1%" echo         }
>> "%RUNNER_PS1%" echo     } catch {}
>> "%RUNNER_PS1%" echo }
>> "%RUNNER_PS1%" echo if (Test-Path $LocalScript) {
>> "%RUNNER_PS1%" echo     ^& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $LocalScript
>> "%RUNNER_PS1%" echo }

REM --- 6. DANG KY WINDOWS TASK SCHEDULER (CHAY NGAM VOI QUYEN SYSTEM) ---
echo [2/5] Dang dang ky Task Scheduler tu dong chay khi bat may va hang ngay...
schtasks /Create /TN "TowaITAM_AutoSync_OnBoot" /TR "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%INSTALL_DIR%\auto_runner.ps1\"" /SC ONSTART /RU "SYSTEM" /RL HIGHEST /F >nul 2>&1
schtasks /Create /TN "TowaITAM_AutoSync_Daily" /TR "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%INSTALL_DIR%\auto_runner.ps1\"" /SC DAILY /ST 08:45 /RU "SYSTEM" /RL HIGHEST /F >nul 2>&1

echo [3/5] Da dang ky thanh cong 2 lich tu dong:
echo       - TowaITAM_AutoSync_OnBoot : Tu dong gui du lieu moi khi bat may tinh
echo       - TowaITAM_AutoSync_Daily  : Tu dong gui du lieu hang ngay luc 08:45 sang

REM --- 7. CHAY DONG BO NGAY LAP TUC ---
echo [4/5] Dang chay dong bo du lieu may tinh ve %SERVER_URL% ngay bay gio...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%INSTALL_DIR%\powershell_phancung.ps1"

echo.
echo [5/5] ===============================================================
echo   HOAN TAT! May tinh nay da ket noi toi may chu: %SERVER_URL%
echo   File cau hinh luu tai: %CONF_FILE%
echo   (Muon doi IP may chu sau nay, chi can chay lai file nay va nhap IP moi!)
echo =====================================================================
if "%SILENT_MODE%"=="0" pause
endlocal
