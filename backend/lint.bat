@echo off
echo Running flake8 on Python code...

:: Use virtual environment flake8 if it exists, otherwise fallback to system flake8
IF EXIST .venv\Scripts\flake8.exe (
    set FLAKE8=.venv\Scripts\flake8.exe
) ELSE (
    set FLAKE8=flake8
)

%FLAKE8% .\app .\alembic\versions --exclude=venv,__pycache__,.git

IF %ERRORLEVEL% EQU 0 (
    echo ✅ All Python linting checks passed!
    exit /B 0
) ELSE (
    echo ❌ Python linting failed. Please fix the issues above.
    exit /B 1
)
