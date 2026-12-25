# Stockfish Engine Efficiency, Build Optimization & Rust vs. Go Report

> **Scope & Safety Guarantee:** All builds, benchmarks, and native tooling live strictly outside `d:\Stockfish\src\` and `d:\Stockfish\web\`. The verified baseline `d:\Stockfish\src\stockfish.exe` (`1,157,632` bytes) and `d:\Stockfish\src\nn-c4ea7c94357a.nnue` (`138,360,528` bytes) were **never modified or overwritten**.

---

## 1. Executive Summary

Three high-impact engineering findings emerged from direct profiling and disassembly on this machine:

1. **The current `d:\Stockfish\src\stockfish.exe` was compiled in `DEBUG` mode** (missing `/DNDEBUG`), leaving every hot-loop `assert()` active inside bitboard, movegen, NNUE, and search. Rebuilding with MSVC `/std:c++20 /O2 /GL /LTCG /DNDEBUG /arch:AVX2 /favor:INTEL64` immediately boosts single-threaded Stockfish benchmark speed from **467,951 → 792,130 NPS (+69.3%)** with the **exact same node signature (`2812857`)**.
2. **MSVC 19.44 EVEX AVX-VNNI miscompilation bug confirmed via `dumpbin`:** Although the i5-12450HX supports **VEX AVX-VNNI** (`0xC4` prefix), defining `-DUSE_VNNI -DUSE_AVXVNNI` under MSVC 19.44 causes `_mm256_dpbusd_epi32` to emit **EVEX-encoded AVX512-VNNI** (`62 F2 7D 28 50 vpdpbusd`), crashing with `STATUS_ILLEGAL_INSTRUCTION (0xC000001D)`. Shipping `bmi2-pgo` (or compiling with Clang/GCC `-mavxvnni`) avoids this trap.
3. **4.00× throughput / 5.01× aggregate NPS from pairing `stockfish-bmi2-pgo.exe` with the zero-dependency Rust UCI pool (`d:\Stockfish\engine-rust\`):** On 16 concurrent `movetime 150ms` requests, wall time drops from **2.411 s → 0.603 s**, throughput rises from **6.63 → 26.55 req/s**, aggregate NPS climbs from **388,155 → 1,946,512 NPS**, and p50 latency drops from **1,206.0 ms → 302.2 ms** — with **~13 µs** total Rust pool + HTTP dispatch overhead (`413 KB` static binary, zero GC).

---

## 2. Local Hardware & Toolchain Audit

| Component | Measured Fact |
|---|---|
| **CPU** | 12th Gen Intel(R) Core(TM) i5-12450HX (`Intel64 Family 6 Model 151 Stepping 2`, Alder Lake-HX, 4P + 4E cores, **12 logical processors**) |
| **RAM** | **15.71 GB** total (`~4.29 GB` available during testing; keep per-process `Hash ≤ 512 MB` safely) |
| **Verified SIMD (`is_x86_feature_detected!`)** | `sse2`, `ssse3`, `sse4.1`, `sse4.2`, `popcnt`, `bmi1`, **`bmi2`**, `lzcnt`, `avx`, `avx2`, `fma`, **`avxvnni`**, `sha`, `aes` = **true**; `avx512f`, `avx512bw`, `avx512vnni` = **false** |
| **Rust** | `rustc 1.100.1` & `cargo 1.100.1` (`stable-x86_64-pc-windows-msvc`) — **INSTALLED** |
| **Go** | **NOT installed** |
| **C/C++ Compilers** | **MSVC 14.44.35207** (`cl.exe 19.44.35230` x64, full PGO suite `pgomgr.exe` / `pgort140.dll`) under VS 2022 BuildTools — **INSTALLED** (not on default `PATH`; invoke `vcvars64.bat`). `clang++`, `g++`, `lld`, `cmake`, `make`, `ninja` — **NOT installed**. |

---

## 3. Stockfish C++ Build Optimization Benchmarks

All builds compiled from `d:\Stockfish\src\` into separate binaries in `d:\Stockfish\engine-bench\` using `/std:c++20 /Zc:lambda /permissive- /O2 /Oi /Ot /Ob2 /GL /Gy /Gw /GS- /arch:AVX2 /favor:INTEL64 /DNDEBUG /MT` plus `shell32.lib`. Benchmark: `bench 16 1 13 default depth` (run from `d:\Stockfish\src` so the shared `nn-c4ea7c94357a.nnue` loads without duplication).

| Variant | Output Binary | Size (bytes) | Exact Signature | Run Times (ms) | Best ms | Best NPS | Speedup vs Baseline |
|---|---|---:|---:|---|---:|---:|---:|
| `baseline-debug-avx2` | `d:\Stockfish\src\stockfish.exe` | 1,157,632 | `2812857` | `6011, 6075` | 6,011 | **467,951** | 1.00× |
| `avx2-rel-ltcg` | `d:\Stockfish\engine-bench\stockfish-avx2-rel.exe` | 1,081,856 | `2812857` | `3551, 3701, 3616` | **3,551** | **792,130** | **1.69× (+69.3%)** |
| `bmi2-rel-ltcg` | `d:\Stockfish\engine-bench\stockfish-bmi2-rel.exe` | 1,083,392 | `2812857` | `3571, 3596, 3579` | 3,571 | **787,694** | **1.68× (+68.3%)** |
| `bmi2-pgo` | `d:\Stockfish\engine-bench\stockfish-bmi2-pgo.exe` | **994,304 (-14.1%)** | `2812857` | `3564, 3773, 3568` | 3,564 | **789,241** | **1.69× (+68.7%)** |
| `avxvnni-rel-ltcg` | `d:\Stockfish\engine-bench\stockfish-avxvnni-rel.exe` | — | — | Crashed `0xC000001D` | — | — | **MSVC EVEX bug** |

### Why `bmi2` ≈ `avx2` in this Stockfish dev tree
Inspecting `d:\Stockfish\src\attacks.h:50-100` reveals that Stockfish `dev-20261225` already replaced traditional PEXT/magic sliding lookups with **AVX2 dual-lane SIMD Hyperbola Quintessence**. As a result, `USE_PEXT` is only referenced in `src/nnue/nnue_accumulator.cpp:361`, where it enables `prefetch_next_tile()` for non-Zen1/2 x86-64 CPUs. On short depth-13 searches, `avx2-rel-ltcg` and `bmi2-pgo` are effectively tied (~789–792K NPS), while PGO shrank the binary **14.1%** (6,980 / 6,980 functions and 78.23B instructions profiled; 52 hot functions optimized for speed, remaining cold functions for size, 17,010 dead/cold inline sites pruned).

### Why `avxvnni-rel-ltcg` crashed (`dumpbin /disasm` proof)
```text
000000014002C9A0: 62 F2 7D 28 50 A2  vpdpbusd  ymm4,ymm0,ymmword ptr [rdx+8140h]
```
The leading byte **`0x62`** is an **EVEX prefix** (AVX512-VNNI VL256), whereas Alder Lake only implements VEX-encoded AVX-VNNI (**`0xC4`** prefix). Stockfish's `src/nnue/simd.h:368` invokes `_mm256_dpbusd_epi32`, which MSVC 19.44 lowers to EVEX. Fixing this requires either switching to `_mm256_dpbusd_avx_epi32` in MSVC builds or compiling with **Clang/GCC `-mavxvnni -flto=full`** (which also typically beats MSVC by ~10–20% on Stockfish due to better auto-inlining and VEX codegen).

### Why `/fp:fast` was skipped
Stockfish's NNUE inference and alpha-beta search are integer-only (`i8`/`i16`/`i32`). `/fp:fast` has zero impact on search NPS while risking minor rounding drift in WDL/time management math.

---

## 4. Thread Scaling & Hash Scaling (`stockfish-bmi2-pgo.exe`)

### Thread Scaling (`Hash = 64 MB`, `depth = 15`, 4P + 4E / 12 logical CPUs)

| Threads | Time (ms) | Nodes Searched | Aggregate NPS | NPS Scaling | Practical Note |
|---:|---:|---:|---:|---:|---|
| `1T` | 9,839 | 7,080,972 | 719,684 | 1.00× | Best for multi-worker concurrency (`4×1T` or `2×1T` pool) |
| `2T` | 9,489 | 13,917,118 | 1,466,658 | 2.04× | Great balance for analysis |
| **`4T`** | **`8,402`** | `21,877,288` | **`2,603,819`** | **`3.62×`** | **Fastest time-to-depth 15 (stays on P-cores)** |
| `6T` | 10,403 | 37,580,509 | 3,612,468 | 5.02× | Lazy SMP widening begins exceeding gains at d15 |
| `8T` | 11,785 | 49,077,679 | 4,164,419 | 5.79× | Spills onto E-cores + HT contention |
| `12T` | 19,908 | 98,886,555 | 4,967,176 | 6.90× | Highest raw NPS, **2.37× slower** to d15 than `4T` |

### Hash Scaling (`Threads = 4`, `depth = 16`)

| Hash (MB) | Time (ms) | Nodes Searched | Node Reduction vs 16 MB | Aggregate NPS |
|---:|---:|---:|---:|---:|
| `16 MB` | 20,074 | 45,881,052 | 0.0% | 2,285,595 |
| `64 MB` | 19,153 | 40,540,316 | -11.6% | 2,116,656 |
| `256 MB` | 18,882 | 42,209,622 | -8.0% | 2,235,442 |
| **`512 MB`** | **`18,235`** | **`35,781,705`** | **`-22.0%`** | 1,962,254 |

**Takeaway:** Raw NPS slightly drops at 512 MB due to TLB/DRAM footprint, but transposition-table hit rate slashes searched nodes by **22.0%** and cuts wall-clock time to depth 16 by **9.2%**. For single-user deep analysis on this machine, **`Threads = 4`, `Hash = 512 MB`** is the verified optimum.

---

## 5. Rust vs. Go vs. C++ Architecture Verdict

| Criterion | C++ (Stockfish) | **Rust (`engine-rust/`)** | Go |
|---|---|---|---|
| **Installed locally?** | MSVC 14.44 (no Clang/GCC) | **`rustc 1.100.1` + `cargo 1.100.1`** | **No** |
| **Runtime GC pauses** | None | **None** | Stop-the-world GC spikes (hurts bullet clock / tail latency) |
| **SIMD / PEXT intrinsics** | Native (`immintrin.h`) | **Native (`std::arch::x86_64::_pext_u64`)** | Poor ergonomics (requires Plan 9 asm) |
| **Multi-process UCI pool** | Good, verbose memory safety | **Excellent** (410 KB binary, ~13 µs dispatch, zero-GC) | Excellent (ergonomic goroutines, ~8–15 MB binary, GC) |
| **Binary size (this project)** | 994 KB (`bmi2-pgo`) | **413 KB** (fat LTO, stripped, **0 crates**) | N/A (not installed) |
| **Should we rewrite Stockfish?** | **NO — keep C++ Stockfish** | **NO — keep Stockfish C++, use Rust for the UCI pool & sidecar** | **NO** |

**Engineering Decision:** Keep Stockfish itself in C++ (decades of Fishtest-tuned alpha-beta/NNUE heuristics cannot be replaced without losing hundreds of Elo) and use **Rust** (already installed, zero GC, zero external dependencies, offline-compilable in 5.75s) for the **persistent multi-worker UCI engine pool, REST bridge, CPU probe, and PEXT bitboard perft engine** at `d:\Stockfish\engine-rust\`.

---

## 6. `d:\Stockfish\engine-rust\` Verification & Benchmarks

- **Build:** `cargo build --release` — **0 warnings**, **5.98 s** fat-LTO release build, **`413,184` bytes**, **0 external crates**.
- **Unit Tests:** `cargo test --release` — **6/6 passed in 0.01 s** (JSON parser/rejection, UCI WDL Black-perspective flip, Startpos Perft 1–4, Kiwipete Perft 1–3, En-passant/Promotion Perft 3–4).
- **Auto NNUE Discovery:** When launched against `d:\Stockfish\engine-bench\stockfish-bmi2-pgo.exe`, `UciEngine::spawn` automatically resolves `d:\Stockfish\src\nn-c4ea7c94357a.nnue` via `setoption name EvalFile` without duplicating the 138 MiB file.

### Native Perft(6) — Rust PEXT Bitboard vs. C++ Stockfish BMI2-PGO

| Engine | Nodes (exact) | Time (ms) | Throughput | Notes |
|---|---:|---:|---:|---|
| `stockfish-rust-pool` (Rust, `pext=true`) | `119,060,324` | 2,156.42 ms | **55.21 MNPS** | First-pass safe Rust + stack `MoveList`, no bulk-counting |
| `stockfish-bmi2-pgo.exe` (C++ Stockfish) | `119,060,324` | 1,185.20 ms* | **100.46 MNPS** | Hand-tuned make/unmake + AVX2 HQ (*includes process startup) |

### Concurrent Multi-Worker UCI Pool (`16` simultaneous requests)

| Mode | Engine | Pool (`workers×T`) | Wall (s) | Throughput (`req/s`) | Aggregate NPS | Latency p50 / p95 (ms) |
|---|---|---|---:|---:|---:|---:|
| `d13` | `stockfish.exe` (DEBUG) | `1×1T` | 0.892 | 17.94 | 372,844 | 748.5 / 888.4 |
| `d13` | `stockfish.exe` (DEBUG) | `4×1T` | 1.262 | 12.68 | 845,027 | 321.8 / 507.1 |
| `d13` | `stockfish-bmi2-pgo.exe` | `1×1T` | 1.011 | 15.82 | 768,506 | 591.0 / 957.8 |
| **`d13`** | **`stockfish-bmi2-pgo.exe`** | **`4×1T`** | **`0.358`** | **`44.75`** | **`1,709,436`** | **`141.6 / 336.7`** |
| `d13` | `stockfish-bmi2-pgo.exe` | `2×2T` | 0.758 | 21.11 | **2,558,644** | 308.5 / 711.5 |
| `mt150ms` | `stockfish.exe` (DEBUG) | `1×1T` | 2.411 | 6.63 | 388,155 | 1,206.0 / 2,260.3 |
| **`mt150ms`** | **`stockfish-bmi2-pgo.exe`** | **`4×1T`** | **`0.603` (4.00×)** | **`26.55` (4.00×)** | **`1,946,512` (5.01×)** | **`302.2 / 601.4`** |

### Live HTTP REST Smoke Test (`serve --bind 127.0.0.1:4199 --workers 2 --threads 1 --hash 32`)
- `GET /health` → `{"status":"ok","engine":"Stockfish dev-20261225-nogit","workers":2,"active":0,"queue":0}`
- `GET /api/cpu` → `{"arch":"x86_64","sse42":true,"popcnt":true,"bmi2":true,"avx2":true,"avxvnni":true,"avx512f":false,"recommendedStockfishArch":"x86-64-avxvnni"}`
- `GET /api/perft?depth=4` → `{"depth":4,"nodes":197281,"elapsedMs":3.579,"mnps":55.12,"usingPext":true}`
- `POST /api/analyze` (`depth:12, multipv:2`) → `bestmove: "e2e4"`, `ponder: "e7e5"`, `scoreCpWhite: 41`, `wdl: [88,908,4]`, `elapsedUs: 144656`, `workerId: 0`
- `GET /api/pool/status` → `completed: 1, errors: 0, restarts: 0, latencyUs.p50: 144669` (**13 µs** Rust HTTP + pool overhead).

---

## 7. Honest Mathematical Reality of the "5000 Elo" Target

- **Where Stockfish actually stands:** Stockfish dev / SF 17–18 sits around **~3620–3650 CCRL 40/15** (and ~3770–3790 CCRL Blitz; top TCEC classical). Reaching **5000 Elo** would require **+1,200 to +1,380 Elo** above the strongest chess program ever created.
- **Why no language port (C++ → Rust/Go) can reach 5000 Elo:**
  - Chess strength scales **logarithmically** with compute: roughly **+50 to +70 Elo per 2× speedup** (and diminishing returns at very high depth as draw rates approach 100% against optimal play).
  - Bridging +1,200 Elo purely via speed would require **$2^{17}$ to $2^{24}$×** (~130,000× to 16,000,000×) more nodes/sec than today's Stockfish. Rewriting C++ into Rust changes speed by roughly **0.9×–1.0×** (~±0–10 Elo); rewriting into Go typically loses speed due to GC and weak SIMD.
  - Perfect play (the true game-theoretic limit of chess) is unknown, and 7-piece Syzygy tablebases already show massive draw convergence — even infinite compute likely stays far below 5000 CCRL Elo against modern engines anchored to human pools.
- **What genuinely maximizes strength & responsiveness (ranked by real ROI):**
  1. **Use the Release+LTCG/PGO build (`stockfish-bmi2-pgo.exe`) instead of the `DEBUG` build** — **+69% NPS (~+35–50 Elo for free!)**.
  2. **Compile with Clang/MinGW `-mavxvnni -flto=full` + PGO** — unlocks true VEX `0xC4` AVX-VNNI on Alder Lake without MSVC's EVEX bug (typically another **+10–20% NPS**).
  3. **Tune `Threads=4`, `Hash=512 MB` (for analysis) / `4×1T` or `2×1T` worker pool (for concurrent users)** — verified **-22% nodes** at `Hash=512 MB` and **4.00× throughput** under load.
  4. **Attach Syzygy tablebases (`SyzygyPath`)** — exact mate/draw evaluation for ≤6–7-piece endgames without wasting search depth.
  5. **Enable `Ponder=true`** in 1v1 human-vs-engine matches — effectively doubles wall-clock thinking time on the opponent's clock (~+35–60 Elo).
  6. **Upgrade hardware to AVX-512 (Intel Xeon / AMD Zen 4/5) or dual-GPU Leela Chess Zero (Lc0)** — the largest real step-function compute gain available today.

---

## 8. Created Artifacts & Safe Opt-In Activation

| Path | Purpose |
|---|---|
| `d:\Stockfish\engine-bench\build_variants.bat` | Reproducible MSVC build script for `avx2-rel`, `bmi2-rel`, `avxvnni-rel` (and documents the EVEX failure) |
| `d:\Stockfish\engine-bench\build_bmi2_pgo.bat` | Full 3-step MSVC PGO build script (`PGI` → `bench` → `PGOPTIMIZE`) |
| `d:\Stockfish\engine-bench\stockfish-avx2-rel.exe` | Optimized Release + LTCG (`792,130 NPS`, sig `2812857`) |
| `d:\Stockfish\engine-bench\stockfish-bmi2-rel.exe` | Optimized Release + LTCG + `USE_PEXT` (`787,694 NPS`, sig `2812857`) |
| `d:\Stockfish\engine-bench\stockfish-bmi2-pgo.exe` | **Recommended:** PGO-optimized + `USE_PEXT` (`789,241 NPS`, **994 KB**, sig `2812857`) |
| `d:\Stockfish\engine-bench\cpu_probe.rs` / `.exe` | Standalone SIMD capability probe |
| `d:\Stockfish\engine-rust\` | Zero-dependency Rust UCI Engine Pool, HTTP/1.1 REST bridge, CPU probe & PEXT Perft (`target\release\stockfish-rust-pool.exe`, `413 KB`) |
| `d:\Stockfish\ENGINE_EFFICIENCY_REPORT.md` | This report |

### Opt-in Switch (without modifying `d:\Stockfish\src\stockfish.exe`)
To run the web backend against the new **+69% faster** PGO binary:
```powershell
$env:STOCKFISH_PATH = "d:\Stockfish\engine-bench\stockfish-bmi2-pgo.exe"
$env:STOCKFISH_NNUE_DIR = "d:\Stockfish\src"
```
To run the standalone Rust UCI Engine Pool HTTP sidecar:
```powershell
d:\Stockfish\engine-rust\target\release\stockfish-rust-pool.exe serve --bind 127.0.0.1:4100 --engine d:\Stockfish\engine-bench\stockfish-bmi2-pgo.exe --workers 4 --threads 1 --hash 64
```
