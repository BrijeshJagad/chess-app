# `stockfish-rust-pool` — Zero-Dependency Rust UCI Engine Pool & PEXT Perft Sidecar

A pure-`std` Rust service (`rustc 1.100+`, zero external crates, offline-buildable, zero GC pauses) designed to sit in front of an optimized C++ Stockfish binary as a persistent multi-worker engine pool and benchmarking harness.

## Build (Windows MSVC)

```bat
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
cd /d d:\Stockfish\engine-rust
cargo test --release
cargo build --release
```

Binary output: `target\release\stockfish-rust-pool.exe`

## Commands

```bat
:: Detect CPU SIMD features & recommended Stockfish architecture
stockfish-rust-pool.exe cpu

:: Pure-Rust PEXT bitboard legal move generator & perft benchmark
stockfish-rust-pool.exe perft --depth 6

:: Concurrent multi-worker pool throughput benchmark (e.g. 4 warm Stockfish processes)
stockfish-rust-pool.exe bench-pool --engine d:\Stockfish\engine-bench\stockfish-avxvnni-pgo.exe --workers 4 --threads 1 --hash 32 --jobs 16 --depth 11

:: Start persistent HTTP/1.1 REST bridge
stockfish-rust-pool.exe serve --bind 127.0.0.1:4100 --engine d:\Stockfish\engine-bench\stockfish-avxvnni-pgo.exe --workers 2 --threads 2 --hash 64
```

## REST Endpoints (`serve`)

- `GET /health` — liveness, active workers, queue depth
- `GET /api/pool/status` — completed count, error/restart counts, aggregate NPS, p50/p95/p99 latency (µs)
- `GET /api/cpu` — runtime SIMD probe (`BMI2`, `AVX2`, `AVX-VNNI`, `AVX-512F`)
- `GET /api/perft?depth=5` — runs native Rust PEXT bitboard perft
- `POST /api/analyze` or `POST /api/bestmove` — JSON body:
  ```json
  { "fen": "...", "depth": 14, "movetimeMs": 200, "multipv": 3, "skillLevel": 20 }
  ```
  Returns `bestmove`, `ponder`, `nodes`, `nps`, `elapsedUs`, `workerId`, and normalized-to-White `lines` with `wdl`.
