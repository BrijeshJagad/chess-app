@echo off
setlocal enabledelayedexpansion
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1

set SRC=d:\Stockfish\src
set OUT=d:\Stockfish\engine-bench
set PGO_OBJ=%OUT%\obj_avxvnni-pgo
if not exist "%PGO_OBJ%" mkdir "%PGO_OBJ%"
del /q "%PGO_OBJ%\*.pgc" "%PGO_OBJ%\*.pgd" 2>nul

echo === AVXVNNI PGO STEP 1: INSTRUMENT LINK ===
link /nologo /LTCG:PGINSTRUMENT /PGD:"%PGO_OBJ%\sf.pgd" /OPT:REF /OPT:ICF /OUT:"%OUT%\stockfish-avxvnni-pgi.exe" "%PGO_OBJ%\*.obj" shell32.lib
if errorlevel 1 exit /b 1

echo === AVXVNNI PGO STEP 2: PROFILE RUN (bench) ===
set VCPROFILE_PATH=%PGO_OBJ%
set VCPROFILE_FILENAME=sf
pushd %SRC%
"%OUT%\stockfish-avxvnni-pgi.exe" bench > "%OUT%\avxvnni_pgi.out" 2>&1
set PGI_ERR=%ERRORLEVEL%
popd
if not "%PGI_ERR%"=="0" (
    echo AVXVNNI PGI FAILED %PGI_ERR%
    type "%OUT%\avxvnni_pgi.out"
    exit /b 1
)
findstr /C:"Total time" /C:"Nodes searched" /C:"Nodes/second" "%OUT%\avxvnni_pgi.out"
dir /b "%PGO_OBJ%\*.pgc" 2>nul

echo === AVXVNNI PGO STEP 3: PGOPTIMIZE ===
link /nologo /LTCG:PGOPTIMIZE /PGD:"%PGO_OBJ%\sf.pgd" /OPT:REF /OPT:ICF /OUT:"%OUT%\stockfish-avxvnni-pgo.exe" "%PGO_OBJ%\*.obj" shell32.lib
if errorlevel 1 exit /b 1

echo === AVXVNNI PGO VERIFY BENCH 1 ===
pushd %SRC%
"%OUT%\stockfish-avxvnni-pgo.exe" bench > "%OUT%\avxvnni_pgo1.out" 2>&1
set PGO_ERR=%ERRORLEVEL%
popd
if not "%PGI_ERR%"=="0" exit /b 1
if not "%PGO_ERR%"=="0" exit /b 1
findstr /C:"Total time" /C:"Nodes searched" /C:"Nodes/second" "%OUT%\avxvnni_pgo1.out"

echo === AVXVNNI PGO VERIFY BENCH 2 ===
pushd %SRC%
"%OUT%\stockfish-avxvnni-pgo.exe" bench > "%OUT%\avxvnni_pgo2.out" 2>&1
popd
findstr /C:"Total time" /C:"Nodes searched" /C:"Nodes/second" "%OUT%\avxvnni_pgo2.out"

echo === AVXVNNI PGO VERIFY BENCH 3 ===
pushd %SRC%
"%OUT%\stockfish-avxvnni-pgo.exe" bench > "%OUT%\avxvnni_pgo3.out" 2>&1
popd
findstr /C:"Total time" /C:"Nodes searched" /C:"Nodes/second" "%OUT%\avxvnni_pgo3.out"

echo === AVXVNNI PGO DONE ===
exit /b 0
