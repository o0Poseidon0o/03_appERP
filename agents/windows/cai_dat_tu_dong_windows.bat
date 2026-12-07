@echo off
setlocal EnableExtensions
REM =============================================================================
REM BO CAI DAT TU DONG TOWA ITAM AGENT (HO TRO CA LAN NOI BO & VPS / HTTPS)
REM Ho tro: Windows 7, Windows 8, Windows 10, Windows 11, Windows Server
REM Chuc nang:
REM   1. Tu dong xin quyen Administrator (UAC) khi nhap dup chuot
REM   2. Cho phep nhap / doi dia chi IP hoac Ten mien VPS ngay trong luc cai (hoac bam Enter dung mac dinh)
REM   3. Luu cau hinh ben vung vao C:\ProgramData\TowaITAM\agent.conf (khong mat khi auto-update)
REM   4. Kiem tra ket noi toi may chu ERP & dang ky Task Scheduler chay ngam (ONSTART + 08:45 hang ngay)
REM   5. Dong bo ngay lap tuc lan dau tien ve may chu
REM
REM Chay tu dong khong hoi (cho GPO / trien khai hang loat):
REM   cai_dat_tu_dong_windows.bat https://erp.congty.com /S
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
echo   CAI DAT TU DONG TOWA ITAM AGENT (WINDOWS 7 / 10 / 11 - LAN & VPS)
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

REM --- 1C. KE THUA CAU HINH CU NEU MAY DA TUNG CAI ---
set "CUR_SERVER_URL=%DEFAULT_SERVER_URL%"
set "CUR_AGENT_SECRET=%DEFAULT_AGENT_SECRET%"
if exist "%CONF_FILE%" (
    for /f "usebackq tokens=1,* delims==" %%K in ("%CONF_FILE%") do (
        if /I "%%K"=="SERVER_URL" if not "%%L"=="" set "CUR_SERVER_URL=%%L"
        if /I "%%K"=="AGENT_SECRET_KEY" if not "%%L"=="" set "CUR_AGENT_SECRET=%%L"
    )
)

REM --- 2. CHO NGUOI DUNG CAU HINH IP / TEN MIEN VPS NGAY TRONG LUC CAI ---
set "INPUT_SERVER=%CLI_SERVER%"
set "INPUT_SECRET="

if "%SILENT_MODE%"=="0" if not defined INPUT_SERVER (
    echo.
    echo [CAU HINH DIA CHI MAY CHU ERP / VPS]
    echo   Mac dinh hien tai : %CUR_SERVER_URL%
    echo   - Bam [Enter] de giu nguyen dia chi mac dinh
    echo   - Hoac nhap IP / IP:Cong / Ten mien VPS moi:
    echo     VD LAN : 192.168.1.50  hoac  192.168.1.50:100
    echo     VD VPS : https://erp.congty.com  hoac  http://103.x.x.x:90
    echo.
    set /p "INPUT_SERVER=  -> Dia chi may chu [Enter = %CUR_SERVER_URL%]: "
    set /p "INPUT_SECRET=  -> Ma bao mat Agent [Enter = giu nguyen mac dinh]: "
)

if not defined INPUT_SERVER set "INPUT_SERVER=%CUR_SERVER_URL%"
if not defined INPUT_SECRET set "INPUT_SECRET=%CUR_AGENT_SECRET%"

REM --- 3. MO KHOA TRIET DE POWERSHELL & TAO THU MUC CAI DAT ---
echo.
echo [0/5] Dang mo khoa chinh sach PowerShell & chuan hoa cau hinh...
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

REM --- 3B. CHUAN HOA URL/IP & LUU VAO agent.conf BANG POWERSHELL ---
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ^
  "$raw = '%INPUT_SERVER%'.Trim().TrimEnd('/');" ^
  "$defPort = '%DEFAULT_WEB_PORT%';" ^
  "$defApi = '%DEFAULT_API_PORT%';" ^
  "$sec = '%INPUT_SECRET%'.Trim();" ^
  "if ($raw -notmatch '^https?://') { if ($raw -match ':\d+$') { $raw = 'http://' + $raw } else { $raw = 'http://' + $raw + ':' + $defPort } }" ^
  "$u = [System.Uri]$raw;" ^
  "$proto = $u.Scheme.ToLower();" ^
  "$hostName = $u.Host;" ^
  "$port = $u.Port;" ^
  "$isDefPort = (($proto -eq 'https' -and $port -eq 443) -or ($proto -eq 'http' -and $port -eq 80));" ^
  "$normUrl = if ($isDefPort) { $proto + '://' + $hostName } else { $proto + '://' + $hostName + ':' + $port };" ^
  "$apiPort = if ($proto -eq 'https') { '' } else { $defApi };" ^
  "$lines = @('SERVER_URL=' + $normUrl, 'SERVER_IP=' + $hostName, 'WEB_PORT=' + $port, 'API_PORT=' + $apiPort, 'AGENT_SECRET_KEY=' + $sec);" ^
  "[System.IO.File]::WriteAllLines('%CONF_FILE%', $lines, (New-Object System.Text.UTF8Encoding($false)));" ^
  "Write-Host ('  -> Da luu cau hinh vao %CONF_FILE% : ' + $normUrl) -ForegroundColor Cyan;" ^
  "try { [Net.ServicePointManager]::SecurityProtocol = [Enum]::ToObject([Net.SecurityProtocolType], 3072) } catch {};" ^
  "try { $req = [System.Net.HttpWebRequest]::Create($normUrl + '/api/system/branding'); $req.Timeout = 5000; $resp = $req.GetResponse(); $resp.Close(); Write-Host '  -> [OK] Ket noi thu toi may chu ERP thanh cong!' -ForegroundColor Green } catch { Write-Host ('  -> [CANH BAO] Chua ket noi duoc toi ' + $normUrl + ' (' + $_.Exception.Message + '). Van tiep tuc cai dat.') -ForegroundColor Yellow }"

REM Doc lai gia tri da chuan hoa de hien thi
set "SERVER_URL=%CUR_SERVER_URL%"
for /f "usebackq tokens=1,* delims==" %%K in ("%CONF_FILE%") do (
    if /I "%%K"=="SERVER_URL" set "SERVER_URL=%%L"
    if /I "%%K"=="SERVER_IP" set "SERVER_IP=%%L"
)

REM --- 4. COPY HOAC TAI FILE POWERSHELL_PHANCUNG.PS1 VE MAY ---
if exist "%~dp0powershell_phancung.ps1" (
    echo [1/5] Dang sao chep powershell_phancung.ps1 vao %INSTALL_DIR%...
    copy /Y "%~dp0powershell_phancung.ps1" "%INSTALL_DIR%\powershell_phancung.ps1" >nul
) else (
    echo [1/5] Dang tai powershell_phancung.ps1 truc tiep tu %SERVER_URL%...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Enum]::ToObject([Net.SecurityProtocolType], 3072) } catch {}; $wc = New-Object System.Net.WebClient; $wc.Encoding = [System.Text.Encoding]::UTF8; $wc.DownloadFile('%SERVER_URL%/agent/powershell_phancung.ps1', '%INSTALL_DIR%\powershell_phancung.ps1')"
)

REM --- 5. TAO SCRIPT AUTO-UPDATE + RUNNER (DOC DONG TU agent.conf - HO TRO HTTPS/VPS) ---
(
echo $ErrorActionPreference = "SilentlyContinue"
echo try { [Net.ServicePointManager]::SecurityProtocol = [Enum]::ToObject^([Net.SecurityProtocolType], 3072^) } catch {}
echo $InstallDir = "C:\ProgramData\TowaITAM"
echo $ConfFile = "$InstallDir\agent.conf"
echo $LocalScript = "$InstallDir\powershell_phancung.ps1"
echo $ServerUrl = "%SERVER_URL%"
echo $ServerIP = "%SERVER_IP%"
echo $ApiPort = ""
echo if ^(Test-Path $ConfFile^) {
echo     Get-Content $ConfFile ^| ForEach-Object {
echo         $line = $_.Trim^(^)
echo         if ^($line -and -not $line.StartsWith^("#"^) -and $line.Contains^("="^)^) {
echo             $idx = $line.IndexOf^("="^)
echo             $k = $line.Substring^(0, $idx^).Trim^(^)
echo             $v = $line.Substring^($idx + 1^).Trim^(^)
echo             if ^($k -eq "SERVER_URL" -and $v^) { $ServerUrl = $v.TrimEnd^("/"^) }
echo             if ^($k -eq "SERVER_IP" -and $v^) { $ServerIP = $v }
echo             if ^($k -eq "API_PORT"^) { $ApiPort = $v }
echo         }
echo     }
echo }
echo $ServerUrls = @^("$ServerUrl/agent/powershell_phancung.ps1"^)
echo if ^($ApiPort -and $ServerIP -and -not $ServerUrl.StartsWith^("https://"^)^) {
echo     $ServerUrls += "http://${ServerIP}:${ApiPort}/api/agent-files/powershell_phancung.ps1"
echo }
echo foreach ^($u in $ServerUrls^) {
echo     try {
echo         $req = [System.Net.HttpWebRequest]::Create^($u^)
echo         $req.Timeout = 8000
echo         $resp = $req.GetResponse^(^)
echo         $stream = $resp.GetResponseStream^(^)
echo         $reader = New-Object System.IO.StreamReader^($stream, [System.Text.Encoding]::UTF8^)
echo         $content = $reader.ReadToEnd^(^)
echo         $reader.Close^(^); $resp.Close^(^)
echo         if ^($content -and $content.Length -gt 1000 -and $content -match "TOWA ITAM AGENT"^) {
echo             [System.IO.File]::WriteAllText^($LocalScript, $content, [System.Text.Encoding]::UTF8^)
echo             break
echo         }
echo     } catch {}
echo }
echo if ^(Test-Path $LocalScript^) {
echo     ^& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $LocalScript
echo }
) > "%INSTALL_DIR%\auto_runner.ps1"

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
echo   (Muon doi IP/VPS sau nay, chi can chay lai file nay va nhap IP moi!)
echo =====================================================================
if "%SILENT_MODE%"=="0" pause
endlocal
