@echo off
setlocal enabledelayedexpansion
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1

set SRC=d:\Stockfish\src
set OUT=d:\Stockfish\engine-bench
set PGO_OBJ=%OUT%\obj_avxvnni-pgo
if not exist "%PGO_OBJ%" mkdir "%PGO_OBJ%"
del /q "%PGO_OBJ%\*" 2>nul

set SOURCES=^
 %SRC%\attacks.cpp ^
 %SRC%\benchmark.cpp ^
 %SRC%\bitboard.cpp ^
 %SRC%\engine.cpp ^
 %SRC%\evaluate.cpp ^
 %SRC%\main.cpp ^
 %SRC%\memory.cpp ^
 %SRC%\misc.cpp ^
 %SRC%\movegen.cpp ^
 %SRC%\movepick.cpp ^
 %SRC%\position.cpp ^
 %SRC%\score.cpp ^
 %SRC%\search.cpp ^
 %SRC%\thread.cpp ^
 %SRC%\timeman.cpp ^
 %SRC%\tt.cpp ^
 %SRC%\tune.cpp ^
 %SRC%\uci.cpp ^
 %SRC%\ucioption.cpp ^
 %SRC%\syzygy\tbprobe.cpp ^
 %SRC%\nnue\network.cpp ^
 %SRC%\nnue\nnue_accumulator.cpp ^
 %SRC%\nnue\nnue_misc.cpp ^
 %SRC%\nnue\features\k32h3.cpp ^
 %SRC%\nnue\features\full_threats.cpp ^
 %SRC%\nnue\features\pp_3wide.cpp

set CFLAGS=/nologo /std:c++20 /Zc:lambda /permissive- /O2 /Oi /Ot /Ob2 /GL /Gy /Gw /GS- /arch:AVX2 /favor:INTEL64 /DNDEBUG /DARCH=x86-64-avxvnni /DUSE_VNNI /DUSE_AVXVNNI /DUSE_PEXT /DUSE_AVX2 /DUSE_SSE41 /DUSE_SSSE3 /DUSE_SSE2 /DUSE_POPCNT /DUNICODE /D_UNICODE /DNOMINMAX /EHsc /MT /MP /I%SRC%

echo === AVXVNNI PGO STEP 1: INSTRUMENT ===
cl %CFLAGS% /Fo"%PGO_OBJ%\\" /Fd"%PGO_OBJ%\vc.pdb" /c %SOURCES%
if errorlevel 1 exit /b 1

link /nologo /LTCG:PGINSTRUMENT /PGD:"%PGO_OBJ%\sf.pgd" /OPT:REF /OPT:ICF /OUT:"%OUT%\stockfish-avxvnni-pgi.exe" "%PGO_OBJ%\*.obj" shell32.lib
if errorlevel 1 exit /b 1

echo === AVXVNNI PGO STEP 2: PROFILE RUN (bench) ===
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

echo === AVXVNNI PGO STEP 3: PGOPTIMIZE ===
link /nologo /LTCG:PGOPTIMIZE /PGD:"%PGO_OBJ%\sf.pgd" /OPT:REF /OPT:ICF /OUT:"%OUT%\stockfish-avxvnni-pgo.exe" "%PGO_OBJ%\*.obj" shell32.lib
if errorlevel 1 exit /b 1

echo === AVXVNNI PGO VERIFY BENCH ===
pushd %SRC%
"%OUT%\stockfish-avxvnni-pgo.exe" bench > "%OUT%\avxvnni_pgo.out" 2>&1
set PGO_ERR=%ERRORLEVEL%
popd
if not "%PGO_ERR%"=="0" (
    echo AVXVNNI PGO VERIFY FAILED %PGO_ERR%
    exit /b 1
)
findstr /C:"Total time" /C:"Nodes searched" /C:"Nodes/second" "%OUT%\avxvnni_pgo.out"

echo === AVXVNNI PGO DONE ===
exit /b 0
