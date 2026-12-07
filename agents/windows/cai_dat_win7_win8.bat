@echo off
setlocal EnableExtensions
REM =============================================================================
REM BO CAI DAT TU DONG TOWA ITAM AGENT - DANH RIENG CHO WINDOWS 7 / WINDOWS 8
REM Su dung VBSCRIPT (Khong can PowerShell) - Ho tro doi IP ngay luc cai dat!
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
        > "%temp%\elevate.vbs" echo Set UAC = CreateObject("Shell.Application")
        >> "%temp%\elevate.vbs" echo UAC.ShellExecute "%~f0", "", "", "runas", 1
        cscript //nologo "%temp%\elevate.vbs"
        del "%temp%\elevate.vbs" >nul 2>&1
    )
    exit /b
)

echo =====================================================================
echo   CAI DAT TU DONG TOWA ITAM AGENT (WINDOWS 7 / 8 - VBSCRIPT)
echo   Ho tro cau hinh IP may chu ngay trong luc cai dat!
echo =====================================================================

set "CUR_SERVER_URL=%DEFAULT_SERVER_URL%"
set "CUR_AGENT_SECRET=%DEFAULT_AGENT_SECRET%"

set "INPUT_SERVER="
set "INPUT_SECRET="
echo.
echo [CAU HINH DIA CHI MAY CHU ERP]
echo   Mac dinh hien tai : %CUR_SERVER_URL%
echo   - Bam [Enter] de cai dat ngay bang dia chi mac dinh
echo   - Hoac nhap dia chi IP moi (VD: 192.168.1.50 hoac 192.168.1.50:100)
echo.
set /p "INPUT_SERVER=  Dia chi may chu [Enter = %CUR_SERVER_URL%]: "
set /p "INPUT_SECRET=  Ma bao mat Agent [Enter = giu nguyen mac dinh]: "

if not defined INPUT_SERVER set "INPUT_SERVER=%CUR_SERVER_URL%"
if not defined INPUT_SECRET set "INPUT_SECRET=%CUR_AGENT_SECRET%"

REM --- 2. TAO THU MUC CAI DAT VA LUU agent.conf BANG VBSCRIPT (KHONG CAN POWERSHELL) ---
if not exist "%INSTALL_DIR%" (
    mkdir "%INSTALL_DIR%"
)

set "TOWA_INPUT_SERVER=%INPUT_SERVER%"
set "TOWA_INPUT_SECRET=%INPUT_SECRET%"
set "TOWA_DEF_WEB_PORT=%DEFAULT_WEB_PORT%"
set "TOWA_DEF_API_PORT=%DEFAULT_API_PORT%"
set "TOWA_CONF_FILE=%CONF_FILE%"
set "HELPER_VBS=%TEMP%\towa_save_conf_%RANDOM%.vbs"

> "%HELPER_VBS%" echo Set sh = CreateObject("WScript.Shell")
>> "%HELPER_VBS%" echo Set env = sh.Environment("PROCESS")
>> "%HELPER_VBS%" echo raw = Trim(env("TOWA_INPUT_SERVER"))
>> "%HELPER_VBS%" echo Do While Right(raw, 1) = "/"
>> "%HELPER_VBS%" echo     raw = Left(raw, Len(raw) - 1)
>> "%HELPER_VBS%" echo Loop
>> "%HELPER_VBS%" echo defPort = env("TOWA_DEF_WEB_PORT")
>> "%HELPER_VBS%" echo defApi = env("TOWA_DEF_API_PORT")
>> "%HELPER_VBS%" echo sec = Trim(env("TOWA_INPUT_SECRET"))
>> "%HELPER_VBS%" echo If LCase(Left(raw, 8)) = "https://" Then
>> "%HELPER_VBS%" echo     proto = "https" : rest = Mid(raw, 9)
>> "%HELPER_VBS%" echo ElseIf LCase(Left(raw, 7)) = "http://" Then
>> "%HELPER_VBS%" echo     proto = "http" : rest = Mid(raw, 8)
>> "%HELPER_VBS%" echo Else
>> "%HELPER_VBS%" echo     proto = "http" : rest = raw
>> "%HELPER_VBS%" echo End If
>> "%HELPER_VBS%" echo If InStr(rest, "/") ^> 0 Then rest = Left(rest, InStr(rest, "/") - 1)
>> "%HELPER_VBS%" echo If InStr(rest, ":") ^> 0 Then
>> "%HELPER_VBS%" echo     hostName = Left(rest, InStr(rest, ":") - 1)
>> "%HELPER_VBS%" echo     portNum = Mid(rest, InStr(rest, ":") + 1)
>> "%HELPER_VBS%" echo Else
>> "%HELPER_VBS%" echo     hostName = rest
>> "%HELPER_VBS%" echo     If proto = "https" Then
>> "%HELPER_VBS%" echo         portNum = "443"
>> "%HELPER_VBS%" echo     ElseIf LCase(Left(raw, 7)) = "http://" Then
>> "%HELPER_VBS%" echo         portNum = "80"
>> "%HELPER_VBS%" echo     Else
>> "%HELPER_VBS%" echo         portNum = defPort
>> "%HELPER_VBS%" echo     End If
>> "%HELPER_VBS%" echo End If
>> "%HELPER_VBS%" echo If (proto = "https" And portNum = "443") Or (proto = "http" And portNum = "80") Then
>> "%HELPER_VBS%" echo     normUrl = proto ^& "://" ^& hostName
>> "%HELPER_VBS%" echo Else
>> "%HELPER_VBS%" echo     normUrl = proto ^& "://" ^& hostName ^& ":" ^& portNum
>> "%HELPER_VBS%" echo End If
>> "%HELPER_VBS%" echo If proto = "https" Then apiPort = "" Else apiPort = defApi
>> "%HELPER_VBS%" echo Set fso = CreateObject("Scripting.FileSystemObject")
>> "%HELPER_VBS%" echo Set f = fso.CreateTextFile(env("TOWA_CONF_FILE"), True)
>> "%HELPER_VBS%" echo f.WriteLine "SERVER_URL=" ^& normUrl
>> "%HELPER_VBS%" echo f.WriteLine "SERVER_IP=" ^& hostName
>> "%HELPER_VBS%" echo f.WriteLine "WEB_PORT=" ^& portNum
>> "%HELPER_VBS%" echo f.WriteLine "API_PORT=" ^& apiPort
>> "%HELPER_VBS%" echo f.WriteLine "AGENT_SECRET_KEY=" ^& sec
>> "%HELPER_VBS%" echo f.Close
>> "%HELPER_VBS%" echo WScript.Echo "  [OK] Da luu cau hinh vao " ^& env("TOWA_CONF_FILE") ^& " : " ^& normUrl

cscript //nologo "%HELPER_VBS%"
del /f /q "%HELPER_VBS%" >nul 2>&1

set "SERVER_URL=%CUR_SERVER_URL%"
set "SERVER_IP=%DEFAULT_SERVER_IP%"
set "API_PORT=%DEFAULT_API_PORT%"
for /f "usebackq tokens=1,* delims==" %%K in ("%CONF_FILE%") do (
    if /I "%%K"=="SERVER_URL" set "SERVER_URL=%%L"
    if /I "%%K"=="SERVER_IP" set "SERVER_IP=%%L"
    if /I "%%K"=="API_PORT" set "API_PORT=%%L"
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
        echo Vui long kiem tra lai dia chi IP may chu hoac chep file thu cong vao %INSTALL_DIR%
        pause
        exit /b 1
    )
)

REM --- 4. TAO SCRIPT AUTO-UPDATE + RUNNER (DOC DONG TU agent.conf) ---
set "RUNNER_VBS=%INSTALL_DIR%\auto_runner.vbs"
> "%RUNNER_VBS%" echo On Error Resume Next
>> "%RUNNER_VBS%" echo Dim objShell, objFSO, objHTTP
>> "%RUNNER_VBS%" echo Set objShell = CreateObject("WScript.Shell")
>> "%RUNNER_VBS%" echo Set objFSO = CreateObject("Scripting.FileSystemObject")
>> "%RUNNER_VBS%" echo Dim InstallDir, ConfFile, LocalScript, ServerUrl, ServerIP, ApiPort
>> "%RUNNER_VBS%" echo InstallDir = "C:\ProgramData\TowaITAM"
>> "%RUNNER_VBS%" echo ConfFile = InstallDir ^& "\agent.conf"
>> "%RUNNER_VBS%" echo LocalScript = InstallDir ^& "\vbscript_phancung.vbs"
>> "%RUNNER_VBS%" echo ServerUrl = "%SERVER_URL%"
>> "%RUNNER_VBS%" echo ServerIP = "%SERVER_IP%"
>> "%RUNNER_VBS%" echo ApiPort = "%API_PORT%"
>> "%RUNNER_VBS%" echo If objFSO.FileExists(ConfFile) Then
>> "%RUNNER_VBS%" echo     Dim cf, ln, eqPos, ck, cv
>> "%RUNNER_VBS%" echo     Set cf = objFSO.OpenTextFile(ConfFile, 1)
>> "%RUNNER_VBS%" echo     Do While Not cf.AtEndOfStream
>> "%RUNNER_VBS%" echo         ln = Trim(cf.ReadLine)
>> "%RUNNER_VBS%" echo         eqPos = InStr(ln, "=")
>> "%RUNNER_VBS%" echo         If eqPos ^> 1 And Left(ln, 1) ^<^> "#" Then
>> "%RUNNER_VBS%" echo             ck = UCase(Trim(Left(ln, eqPos - 1)))
>> "%RUNNER_VBS%" echo             cv = Trim(Mid(ln, eqPos + 1))
>> "%RUNNER_VBS%" echo             If ck = "SERVER_URL" And cv ^<^> "" Then ServerUrl = cv
>> "%RUNNER_VBS%" echo             If ck = "SERVER_IP" And cv ^<^> "" Then ServerIP = cv
>> "%RUNNER_VBS%" echo             If ck = "API_PORT" Then ApiPort = cv
>> "%RUNNER_VBS%" echo         End If
>> "%RUNNER_VBS%" echo     Loop
>> "%RUNNER_VBS%" echo     cf.Close
>> "%RUNNER_VBS%" echo End If
>> "%RUNNER_VBS%" echo Dim ServerUrls(1), u, downloaded
>> "%RUNNER_VBS%" echo ServerUrls(0) = ServerUrl ^& "/agent/vbscript_phancung.vbs"
>> "%RUNNER_VBS%" echo If ApiPort ^<^> "" And LCase(Left(ServerUrl, 8)) ^<^> "https://" Then
>> "%RUNNER_VBS%" echo     ServerUrls(1) = "http://" ^& ServerIP ^& ":" ^& ApiPort ^& "/api/agent-files/vbscript_phancung.vbs"
>> "%RUNNER_VBS%" echo Else
>> "%RUNNER_VBS%" echo     ServerUrls(1) = ""
>> "%RUNNER_VBS%" echo End If
>> "%RUNNER_VBS%" echo downloaded = False
>> "%RUNNER_VBS%" echo For Each u In ServerUrls
>> "%RUNNER_VBS%" echo     If downloaded Or u = "" Then Exit For
>> "%RUNNER_VBS%" echo     Set objHTTP = CreateObject("MSXML2.ServerXMLHTTP.6.0")
>> "%RUNNER_VBS%" echo     If Err.Number ^<^> 0 Then
>> "%RUNNER_VBS%" echo         Err.Clear
>> "%RUNNER_VBS%" echo         Set objHTTP = CreateObject("Microsoft.XMLHTTP")
>> "%RUNNER_VBS%" echo     End If
>> "%RUNNER_VBS%" echo     If Err.Number = 0 Then
>> "%RUNNER_VBS%" echo         objHTTP.Open "GET", u, False
>> "%RUNNER_VBS%" echo         objHTTP.Send
>> "%RUNNER_VBS%" echo         If Err.Number = 0 And objHTTP.Status = 200 Then
>> "%RUNNER_VBS%" echo             Dim content
>> "%RUNNER_VBS%" echo             content = objHTTP.responseText
>> "%RUNNER_VBS%" echo             If Len(content) ^> 500 And InStr(content, "TOWA ITAM AGENT") ^> 0 Then
>> "%RUNNER_VBS%" echo                 Dim f
>> "%RUNNER_VBS%" echo                 Set f = objFSO.CreateTextFile(LocalScript, True)
>> "%RUNNER_VBS%" echo                 f.Write content
>> "%RUNNER_VBS%" echo                 f.Close
>> "%RUNNER_VBS%" echo                 downloaded = True
>> "%RUNNER_VBS%" echo             End If
>> "%RUNNER_VBS%" echo         End If
>> "%RUNNER_VBS%" echo     End If
>> "%RUNNER_VBS%" echo     Err.Clear
>> "%RUNNER_VBS%" echo Next
>> "%RUNNER_VBS%" echo If objFSO.FileExists(LocalScript) Then
>> "%RUNNER_VBS%" echo     objShell.Run "cscript //nologo """ ^& LocalScript ^& """", 0, True
>> "%RUNNER_VBS%" echo End If

REM --- 5. DANG KY WINDOWS TASK SCHEDULER ---
echo [2/4] Dang dang ky Task Scheduler tu dong chay khi bat may va hang ngay...
schtasks /Create /TN "TowaITAM_VBS_OnBoot" /TR "cscript //nologo \"%INSTALL_DIR%\auto_runner.vbs\"" /SC ONSTART /RU "SYSTEM" /RL HIGHEST /F >nul 2>&1
schtasks /Create /TN "TowaITAM_VBS_Daily" /TR "cscript //nologo \"%INSTALL_DIR%\auto_runner.vbs\"" /SC DAILY /ST 08:45 /RU "SYSTEM" /RL HIGHEST /F >nul 2>&1

echo [3/4] Da dang ky thanh cong 2 lich tu dong (ONSTART va 08:45 hang ngay)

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
