mod bitboard;
mod json;
mod pool;
mod server;
mod uci;

use pool::EnginePool;
use std::env;
use std::path::PathBuf;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};
use uci::{AnalysisRequest, UciConfig};

const BENCH_FENS: &[&str] = &[
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
    "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
    "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",
    "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8",
    "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10",
    "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
    "r2q1rk1/1b2bppp/ppn1pn2/2pp4/3P4/2NBPN2/PPQ2PPP/R1B2RK1 w - - 0 10",
];

pub fn cpu_features_json() -> String {
    #[cfg(target_arch = "x86_64")]
    {
        let sse42 = std::is_x86_feature_detected!("sse4.2");
        let popcnt = std::is_x86_feature_detected!("popcnt");
        let bmi2 = std::is_x86_feature_detected!("bmi2");
        let avx2 = std::is_x86_feature_detected!("avx2");
        let avxvnni = std::is_x86_feature_detected!("avxvnni");
        let avx512f = std::is_x86_feature_detected!("avx512f");
        let recommended = if avx512f {
            "x86-64-avx512icl"
        } else if avxvnni {
            "x86-64-avxvnni"
        } else if bmi2 && avx2 {
            "x86-64-bmi2"
        } else if avx2 {
            "x86-64-avx2"
        } else {
            "x86-64-sse41-popcnt"
        };
        format!(
            "{{\"arch\":\"x86_64\",\"sse42\":{},\"popcnt\":{},\"bmi2\":{},\"avx2\":{},\"avxvnni\":{},\"avx512f\":{},\"recommendedStockfishArch\":\"{}\"}}",
            sse42, popcnt, bmi2, avx2, avxvnni, avx512f, recommended
        )
    }
    #[cfg(not(target_arch = "x86_64"))]
    {
        r#"{"arch":"other","recommendedStockfishArch":"native"}"#.to_string()
    }
}

fn flag_val(args: &[String], key: &str) -> Option<String> {
    let mut i = 0;
    while i + 1 < args.len() {
        if args[i] == key {
            return Some(args[i + 1].clone());
        }
        i += 1;
    }
    None
}

fn default_engine_path() -> PathBuf {
    let p = PathBuf::from(r"d:\Stockfish\src\stockfish.exe");
    if p.exists() {
        return p;
    }
    PathBuf::from("../src/stockfish.exe")
}

fn main() {
    let args: Vec<String> = env::args().collect();
    let cmd = args.get(1).map(|s| s.as_str()).unwrap_or("help");

    match cmd {
        "cpu" => {
            println!("{}", cpu_features_json());
        }
        "perft" => {
            let depth = flag_val(&args, "--depth")
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(5);
            let fen = flag_val(&args, "--fen")
                .unwrap_or_else(|| "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1".into());
            match bitboard::run_perft(&fen, depth) {
                Ok(r) => {
                    println!(
                        "Rust Bitboard Perft({}) | nodes={} | time={:.2} ms | {:.2} MNPS | pext={}",
                        r.depth, r.nodes, r.elapsed_ms, r.mnps, r.using_pext
                    );
                }
                Err(e) => {
                    eprintln!("Error: {}", e);
                    std::process::exit(1);
                }
            }
        }
        "bench-pool" => {
            let engine_path = flag_val(&args, "--engine")
                .map(PathBuf::from)
                .unwrap_or_else(default_engine_path);
            let workers = flag_val(&args, "--workers")
                .and_then(|s| s.parse::<usize>().ok())
                .unwrap_or(4);
            let threads = flag_val(&args, "--threads")
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(1);
            let hash_mb = flag_val(&args, "--hash")
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(32);
            let jobs = flag_val(&args, "--jobs")
                .and_then(|s| s.parse::<usize>().ok())
                .unwrap_or(16);
            let depth = flag_val(&args, "--depth")
                .and_then(|s| s.parse::<u32>().ok());
            let movetime_ms = flag_val(&args, "--movetime")
                .and_then(|s| s.parse::<u64>().ok());

            let cfg = UciConfig {
                binary_path: engine_path.clone(),
                threads,
                hash_mb,
            };
            let pool = Arc::new(match EnginePool::start(workers, cfg) {
                Ok(p) => p,
                Err(e) => {
                    eprintln!("Pool start failed: {}", e);
                    std::process::exit(1);
                }
            });

            let wall_start = Instant::now();
            let mut handles = Vec::with_capacity(jobs);
            for i in 0..jobs {
                let p = Arc::clone(&pool);
                let fen = BENCH_FENS[i % BENCH_FENS.len()].to_string();
                handles.push(thread::spawn(move || {
                    p.submit(
                        AnalysisRequest {
                            fen,
                            depth: if movetime_ms.is_some() { None } else { Some(depth.unwrap_or(13)) },
                            movetime_ms,
                            multipv: 1,
                            skill_level: Some(20),
                            uci_elo: None,
                        },
                        Duration::from_secs(30),
                    )
                }));
            }

            let mut ok_count = 0usize;
            let mut total_nodes = 0u64;
            for h in handles {
                match h.join() {
                    Ok(Ok(res)) => {
                        ok_count += 1;
                        total_nodes += res.nodes;
                    }
                    Ok(Err(e)) => eprintln!("Job error: {}", e),
                    Err(_) => eprintln!("Thread panicked"),
                }
            }
            let wall_secs = wall_start.elapsed().as_secs_f64();
            let snap = pool.snapshot();
            let agg_nps = if wall_secs > 0.0 {
                (total_nodes as f64 / wall_secs) as u64
            } else {
                0
            };
            println!(
                "PoolBench | engine={} | workers={}x{}T | jobs={}/{} | mode={} | wall={:.3}s | req/s={:.2} | agg_nps={} | total_nodes={} | lat_ms(p50/p95/p99)={:.1}/{:.1}/{:.1}",
                engine_path.file_name().and_then(|s| s.to_str()).unwrap_or("stockfish"),
                workers,
                threads,
                ok_count,
                jobs,
                match movetime_ms {
                    Some(ms) => format!("mt{}ms", ms),
                    None => format!("d{}", depth.unwrap_or(13)),
                },
                wall_secs,
                (ok_count as f64) / wall_secs.max(1e-6),
                agg_nps,
                total_nodes,
                snap.p50_us as f64 / 1000.0,
                snap.p95_us as f64 / 1000.0,
                snap.p99_us as f64 / 1000.0
            );
        }
        "serve" => {
            let bind = flag_val(&args, "--bind").unwrap_or_else(|| "127.0.0.1:4100".into());
            let engine_path = flag_val(&args, "--engine")
                .map(PathBuf::from)
                .unwrap_or_else(default_engine_path);
            let workers = flag_val(&args, "--workers")
                .and_then(|s| s.parse::<usize>().ok())
                .unwrap_or(2);
            let threads = flag_val(&args, "--threads")
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(1);
            let hash_mb = flag_val(&args, "--hash")
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(64);
            let cfg = UciConfig {
                binary_path: engine_path,
                threads,
                hash_mb,
            };
            let pool = Arc::new(match EnginePool::start(workers, cfg) {
                Ok(p) => p,
                Err(e) => {
                    eprintln!("Pool start failed: {}", e);
                    std::process::exit(1);
                }
            });
            if let Err(e) = server::serve(&bind, pool) {
                eprintln!("Server error: {}", e);
                std::process::exit(1);
            }
        }
        _ => {
            eprintln!("stockfish-rust-pool — Zero-dependency Rust UCI Engine Pool & PEXT Perft");
            eprintln!("Commands:");
            eprintln!("  cpu");
            eprintln!("  perft [--depth 5] [--fen \"...\"]");
            eprintln!("  bench-pool [--engine path] [--workers 4] [--threads 1] [--hash 32] [--jobs 16] [--depth 11]");
            eprintln!("  serve [--bind 127.0.0.1:4100] [--engine path] [--workers 2] [--threads 1] [--hash 64]");
        }
    }
}
