@echo off
setlocal enabledelayedexpansion

call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1

set SRC=d:\Stockfish\src
set OUT=d:\Stockfish\engine-bench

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

set BASE_CFLAGS=/nologo /std:c++20 /Zc:lambda /permissive- /O2 /Oi /Ot /Ob2 /GL /Gy /Gw /GS- /arch:AVX2 /favor:INTEL64 /DNDEBUG /DUSE_AVX2 /DUSE_SSE41 /DUSE_SSSE3 /DUSE_SSE2 /DUSE_POPCNT /DUNICODE /D_UNICODE /DNOMINMAX /EHsc /MT /MP /I%SRC%

set BASE_LFLAGS=/LTCG /OPT:REF /OPT:ICF /INCREMENTAL:NO shell32.lib

call :build_one avx2-rel "/DARCH=x86-64-avx2" ""
if errorlevel 1 exit /b 1

call :build_one bmi2-rel "/DARCH=x86-64-bmi2 /DUSE_PEXT" ""
if errorlevel 1 exit /b 1

call :build_one avxvnni-rel "/DARCH=x86-64-avxvnni /DUSE_PEXT /DUSE_VNNI /DUSE_AVXVNNI" ""
if errorlevel 1 exit /b 1

echo === PGO STEP 1: INSTRUMENT avxvnni-pgo ===
set PGO_OBJ=%OUT%\obj_avxvnni-pgo
if not exist "%PGO_OBJ%" mkdir "%PGO_OBJ%"
del /q "%PGO_OBJ%\*" 2>nul
cl %BASE_CFLAGS% /DARCH=x86-64-avxvnni /DUSE_PEXT /DUSE_VNNI /DUSE_AVXVNNI /Fo"%PGO_OBJ%\\" /Fd"%PGO_OBJ%\vc.pdb" /c %SOURCES%
if errorlevel 1 exit /b 1

link /nologo /LTCG:PGINSTRUMENT /PGD:"%PGO_OBJ%\sf.pgd" /OPT:REF /OPT:ICF /OUT:"%OUT%\stockfish-avxvnni-pgi.exe" "%PGO_OBJ%\*.obj" shell32.lib
if errorlevel 1 exit /b 1

echo === PGO STEP 2: PROFILE RUN ===
pushd %SRC%
"%OUT%\stockfish-avxvnni-pgi.exe" bench > "%OUT%\pgi_bench.out" 2>&1
set PGI_ERR=%ERRORLEVEL%
popd
if not "%PGI_ERR%"=="0" (
    echo PGI bench failed with %PGI_ERR%
    type "%OUT%\pgi_bench.out"
    exit /b 1
)
findstr /C:"Nodes searched" /C:"Nodes/second" /C:"Total time" "%OUT%\pgi_bench.out"

echo === PGO STEP 3: OPTIMIZE avxvnni-pgo ===
link /nologo /LTCG:PGOPTIMIZE /PGD:"%PGO_OBJ%\sf.pgd" /OPT:REF /OPT:ICF /OUT:"%OUT%\stockfish-avxvnni-pgo.exe" "%PGO_OBJ%\*.obj" shell32.lib
if errorlevel 1 exit /b 1

echo === ALL BUILDS SUCCEEDED ===
exit /b 0

:build_one
set NAME=%~1
set EXTRA=%~2
set OBJ=%OUT%\obj_%NAME%
if not exist "%OBJ%" mkdir "%OBJ%"
del /q "%OBJ%\*" 2>nul
echo === BUILDING %NAME% ===
cl %BASE_CFLAGS% %EXTRA% /Fo"%OBJ%\\" /Fd"%OBJ%\vc.pdb" /c %SOURCES%
if errorlevel 1 exit /b 1
link /nologo %BASE_LFLAGS% /OUT:"%OUT%\stockfish-%NAME%.exe" "%OBJ%\*.obj"
if errorlevel 1 exit /b 1
exit /b 0
