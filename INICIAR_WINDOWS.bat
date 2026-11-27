@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo ========================================
echo      ALERTA EVASAO V7 - INICIAR
echo ========================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale o Node.js LTS (20 ou superior).
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias Node pela primeira vez...
  call npm install
  if errorlevel 1 (
    echo Falha no npm install.
    pause
    exit /b 1
  )
)

echo.
echo Verificando modulo Python da IA...
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -m pip install -q -r requirements.txt
) else (
  where python >nul 2>nul
  if not errorlevel 1 python -m pip install -q -r requirements.txt
)

echo.
echo Validando a base demonstrativa...
call npm run check:data

echo.
echo Iniciando o servidor... o navegador abre em alguns segundos.
echo Para encerrar, feche esta janela ou pressione Ctrl+C.
start "" /b cmd /c "timeout /t 4 /nobreak >nul & start "" http://localhost:3000"
call npm start
pause
