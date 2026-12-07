@echo off
setlocal EnableExtensions
REM =============================================================================
REM BO CAI DAT TU DONG TOWA ITAM AGENT - DANH RIENG CHO WINDOWS 7 / WINDOWS 8
REM Su dung VBSCRIPT (Khong can PowerShell - Ho tro ca LAN IP & VPS/HTTPS)
REM Cho phep cau hinh IP / Ten mien may chu ngay trong luc cai dat!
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
    echo [!] Dang yeu cau quyen Administrator...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs" 2>nul
    if %errorLevel% neq 0 (
        echo Set UAC = CreateObject("Shell.Application") > "%temp%\elevate.vbs"
        echo UAC.ShellExecute "%~f0", "", "", "runas", 1 >> "%temp%\elevate.vbs"
        cscript //nologo "%temp%\elevate.vbs"
        del "%temp%\elevate.vbs" >nul 2>&1
    )
    exit /b
)

echo =====================================================================
echo   CAI DAT TU DONG TOWA ITAM AGENT (WINDOWS 7 / 8 - VBSCRIPT)
echo   Ho tro cau hinh IP LAN / Ten mien VPS ngay trong luc cai dat!
echo =====================================================================

set "CUR_SERVER_URL=%DEFAULT_SERVER_URL%"
set "CUR_AGENT_SECRET=%DEFAULT_AGENT_SECRET%"
if exist "%CONF_FILE%" (
    for /f "usebackq tokens=1,* delims==" %%K in ("%CONF_FILE%") do (
        if /I "%%K"=="SERVER_URL" if not "%%L"=="" set "CUR_SERVER_URL=%%L"
        if /I "%%K"=="AGENT_SECRET_KEY" if not "%%L"=="" set "CUR_AGENT_SECRET=%%L"
    )
)

set "INPUT_SERVER="
set "INPUT_SECRET="
echo.
echo [CAU HINH DIA CHI MAY CHU ERP / VPS]
echo   Mac dinh hien tai : %CUR_SERVER_URL%
echo   - Bam [Enter] de giu nguyen mac dinh
echo   - Hoac nhap IP / Ten mien moi (VD: 192.168.1.50 hoac https://erp.congty.com)
echo.
set /p "INPUT_SERVER=  -> Dia chi may chu [Enter = %CUR_SERVER_URL%]: "
set /p "INPUT_SECRET=  -> Ma bao mat Agent [Enter = giu nguyen mac dinh]: "

if not defined INPUT_SERVER set "INPUT_SERVER=%CUR_SERVER_URL%"
if not defined INPUT_SECRET set "INPUT_SECRET=%CUR_AGENT_SECRET%"

REM --- 2. TAO THU MUC CAI DAT & LUU agent.conf BANG VBSCRIPT (KHONG CAN POWERSHELL) ---
if not exist "%INSTALL_DIR%" (
    mkdir "%INSTALL_DIR%"
)

(
echo Dim raw, defPort, defApi, sec, proto, rest, hostPart, hostName, portNum, normUrl, apiPort
echo raw = Trim("%INPUT_SERVER%")
echo Do While Right(raw, 1) = "/"
echo     raw = Left(raw, Len(raw) - 1)
echo Loop
echo defPort = "%DEFAULT_WEB_PORT%"
echo defApi = "%DEFAULT_API_PORT%"
echo sec = Trim("%INPUT_SECRET%")
echo If LCase(Left(raw, 8)) = "https://" Then
echo     proto = "https" : rest = Mid(raw, 9)
echo ElseIf LCase(Left(raw, 7)) = "http://" Then
echo     proto = "http" : rest = Mid(raw, 8)
echo Else
echo     proto = "http" : rest = raw
echo End If
echo If InStr(rest, "/") ^> 0 Then rest = Left(rest, InStr(rest, "/") - 1)
echo If InStr(rest, ":") ^> 0 Then
echo     hostName = Left(rest, InStr(rest, ":") - 1)
echo     portNum = Mid(rest, InStr(rest, ":") + 1)
echo Else
echo     hostName = rest
echo     If proto = "https" Then
echo         portNum = "443"
echo     ElseIf LCase(Left(raw, 7)) = "http://" Then
echo         portNum = "80"
echo     Else
echo         portNum = defPort
echo     End If
echo End If
echo If (proto = "https" And portNum = "443") Or (proto = "http" And portNum = "80") Then
echo     normUrl = proto ^& "://" ^& hostName
echo Else
echo     normUrl = proto ^& "://" ^& hostName ^& ":" ^& portNum
echo End If
echo If proto = "https" Then apiPort = "" Else apiPort = defApi
echo Dim fso, f
echo Set fso = CreateObject("Scripting.FileSystemObject")
echo Set f = fso.CreateTextFile("%CONF_FILE%", True)
echo f.WriteLine "SERVER_URL=" ^& normUrl
echo f.WriteLine "SERVER_IP=" ^& hostName
echo f.WriteLine "WEB_PORT=" ^& portNum
echo f.WriteLine "API_PORT=" ^& apiPort
echo f.WriteLine "AGENT_SECRET_KEY=" ^& sec
echo f.Close
echo WScript.Echo "  -> Da luu cau hinh vao %CONF_FILE% : " ^& normUrl
) > "%temp%\towa_save_conf.vbs"
cscript //nologo "%temp%\towa_save_conf.vbs"
del "%temp%\towa_save_conf.vbs" >nul 2>&1

set "SERVER_URL=%CUR_SERVER_URL%"
for /f "usebackq tokens=1,* delims==" %%K in ("%CONF_FILE%") do (
    if /I "%%K"=="SERVER_URL" set "SERVER_URL=%%L"
    if /I "%%K"=="SERVER_IP" set "SERVER_IP=%%L"
)

REM --- 3. COPY HOAC TAI FILE VBSCRIPT AGENT ---
if exist "%~dp0vbscript_phancung.vbs" (
    echo [1/4] Dang sao chep vbscript_phancung.vbs vao %INSTALL_DIR%...
    copy /Y "%~dp0vbscript_phancung.vbs" "%INSTALL_DIR%\vbscript_phancung.vbs" >nul
) else (
    echo [1/4] Dang tai vbscript_phancung.vbs tu %SERVER_URL%...
    bitsadmin /transfer "DownloadVBS" "%SERVER_URL%/agent/vbscript_phancung.vbs" "%INSTALL_DIR%\vbscript_phancung.vbs" >nul 2>&1
    if not exist "%INSTALL_DIR%\vbscript_phancung.vbs" (
        certutil -urlcache -split -f "%SERVER_URL%/agent/vbscript_phancung.vbs" "%INSTALL_DIR%\vbscript_phancung.vbs" >nul 2>&1
    )
    if not exist "%INSTALL_DIR%\vbscript_phancung.vbs" (
        echo [LOI] Khong tai duoc file vbscript_phancung.vbs tu %SERVER_URL%!
        echo Vui long kiem tra lai dia chi IP/VPS hoac chep file thu cong vao %INSTALL_DIR%
        pause
        exit /b 1
    )
)

REM --- 4. TAO SCRIPT AUTO-UPDATE + RUNNER (DOC DONG TU agent.conf) ---
(
echo On Error Resume Next
echo Dim objShell, objFSO, objHTTP
echo Set objShell = CreateObject^("WScript.Shell"^)
echo Set objFSO = CreateObject^("Scripting.FileSystemObject"^)
echo Dim InstallDir, ConfFile, LocalScript, ServerUrl, ServerIP, ApiPort
echo InstallDir = "C:\ProgramData\TowaITAM"
echo ConfFile = InstallDir ^& "\agent.conf"
echo LocalScript = InstallDir ^& "\vbscript_phancung.vbs"
echo ServerUrl = "%SERVER_URL%"
echo ServerIP = "%SERVER_IP%"
echo ApiPort = ""
echo If objFSO.FileExists^(ConfFile^) Then
echo     Dim cf, ln, eqPos, ck, cv
echo     Set cf = objFSO.OpenTextFile^(ConfFile, 1^)
echo     Do While Not cf.AtEndOfStream
echo         ln = Trim^(cf.ReadLine^)
echo         eqPos = InStr^(ln, "="^)
echo         If eqPos ^> 1 And Left^(ln, 1^) ^<^> "#" Then
echo             ck = UCase^(Trim^(Left^(ln, eqPos - 1^)^)^)
echo             cv = Trim^(Mid^(ln, eqPos + 1^)^)
echo             If ck = "SERVER_URL" And cv ^<^> "" Then ServerUrl = cv
echo             If ck = "SERVER_IP" And cv ^<^> "" Then ServerIP = cv
echo             If ck = "API_PORT" Then ApiPort = cv
echo         End If
echo     Loop
echo     cf.Close
echo End If
echo Dim ServerUrls^(1^), u, downloaded
echo ServerUrls^(0^) = ServerUrl ^& "/agent/vbscript_phancung.vbs"
echo If ApiPort ^<^> "" And LCase^(Left^(ServerUrl, 8^)^) ^<^> "https://" Then
echo     ServerUrls^(1^) = "http://" ^& ServerIP ^& ":" ^& ApiPort ^& "/api/agent-files/vbscript_phancung.vbs"
echo Else
echo     ServerUrls^(1^) = ""
echo End If
echo downloaded = False
echo For Each u In ServerUrls
echo     If downloaded Or u = "" Then Exit For
echo     Set objHTTP = CreateObject^("MSXML2.ServerXMLHTTP.6.0"^)
echo     If Err.Number ^<^> 0 Then
echo         Err.Clear
echo         Set objHTTP = CreateObject^("Microsoft.XMLHTTP"^)
echo     End If
echo     If Err.Number = 0 Then
echo         objHTTP.Open "GET", u, False
echo         objHTTP.Send
echo         If Err.Number = 0 And objHTTP.Status = 200 Then
echo             Dim content
echo             content = objHTTP.responseText
echo             If Len^(content^) ^> 500 And InStr^(content, "TOWA ITAM AGENT"^) ^> 0 Then
echo                 Dim f
echo                 Set f = objFSO.CreateTextFile^(LocalScript, True^)
echo                 f.Write content
echo                 f.Close
echo                 downloaded = True
echo             End If
echo         End If
echo     End If
echo     Err.Clear
echo Next
echo If objFSO.FileExists^(LocalScript^) Then
echo     objShell.Run "cscript //nologo """ ^& LocalScript ^& """", 0, True
echo End If
) > "%INSTALL_DIR%\auto_runner.vbs"

REM --- 5. DANG KY WINDOWS TASK SCHEDULER ---
echo [2/4] Dang dang ky Task Scheduler tu dong chay khi bat may va hang ngay...
schtasks /Create /TN "TowaITAM_VBS_OnBoot" /TR "cscript //nologo \"%INSTALL_DIR%\auto_runner.vbs\"" /SC ONSTART /RU "SYSTEM" /RL HIGHEST /F >nul 2>&1
schtasks /Create /TN "TowaITAM_VBS_Daily" /TR "cscript //nologo \"%INSTALL_DIR%\auto_runner.vbs\"" /SC DAILY /ST 08:45 /RU "SYSTEM" /RL HIGHEST /F >nul 2>&1

echo [3/4] Da dang ky thanh cong 2 lich tu dong (ONSTART + 08:45 hang ngay)

REM --- 6. CHAY DONG BO NGAY LAP TUC ---
echo [4/4] Dang chay dong bo du lieu may tinh ve %SERVER_URL% ngay bay gio...
cscript //nologo "%INSTALL_DIR%\vbscript_phancung.vbs"

echo.
echo =====================================================================
echo   HOAN TAT! May Windows 7/8 da ket noi toi: %SERVER_URL%
echo   Cau hinh luu tai: %CONF_FILE%
echo =====================================================================
pause
endlocal
