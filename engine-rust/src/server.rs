//! Zero-dependency multi-threaded HTTP/1.1 REST bridge over the Stockfish Rust UCI pool.

use crate::bitboard;
use crate::json;
use crate::pool::EnginePool;
use crate::uci::{AnalysisRequest, AnalysisResult};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

const MAX_BODY_BYTES: usize = 64 * 1024;

pub fn serve(bind_addr: &str, pool: Arc<EnginePool>) -> Result<(), String> {
    let listener =
        TcpListener::bind(bind_addr).map_err(|e| format!("failed binding {}: {}", bind_addr, e))?;
    println!(
        "{{\"event\":\"ready\",\"bind\":{},\"workers\":{}}}",
        json::quote(bind_addr),
        pool.snapshot().workers
    );

    for incoming in listener.incoming() {
        let Ok(stream) = incoming else { continue };
        let pool_ref = Arc::clone(&pool);
        let _ = thread::Builder::new().spawn(move || {
            let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
            let _ = stream.set_write_timeout(Some(Duration::from_secs(30)));
            let _ = stream.set_nodelay(true);
            handle_client(stream, pool_ref);
        });
    }
    Ok(())
}

fn handle_client(mut stream: TcpStream, pool: Arc<EnginePool>) {
    let clone = match stream.try_clone() {
        Ok(c) => c,
        Err(_) => return,
    };
    let mut reader = BufReader::with_capacity(16 * 1024, clone);

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return;
    }
    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        write_json(&mut stream, 400, r#"{"error":"malformed request line"}"#);
        return;
    }
    let method = parts[0];
    let target = parts[1];
    let (path, query) = match target.split_once('?') {
        Some((p, q)) => (p, q),
        None => (target, ""),
    };

    let mut content_length = 0usize;
    let mut line = String::new();
    loop {
        line.clear();
        if reader.read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            if k.trim().eq_ignore_ascii_case("content-length") {
                content_length = v.trim().parse().unwrap_or(0);
            }
        }
    }

    if content_length > MAX_BODY_BYTES {
        write_json(&mut stream, 413, r#"{"error":"payload too large"}"#);
        return;
    }

    let mut body = vec![0u8; content_length];
    if content_length > 0 && reader.read_exact(&mut body).is_err() {
        write_json(&mut stream, 400, r#"{"error":"incomplete request body"}"#);
        return;
    }

    if method == "OPTIONS" {
        write_empty(&mut stream, 204);
        return;
    }

    match (method, path) {
        ("GET", "/health") => {
            let snap = pool.snapshot();
            let payload = format!(
                "{{\"status\":\"ok\",\"engine\":{},\"workers\":{},\"active\":{},\"queue\":{}}}",
                json::quote(&snap.engine_name),
                snap.workers,
                snap.active_workers,
                snap.queue_depth
            );
            write_json(&mut stream, 200, &payload);
        }
        ("GET", "/api/pool/status") => {
            let s = pool.snapshot();
            let payload = format!(
                "{{\"engine\":{},\"workers\":{},\"activeWorkers\":{},\"queueDepth\":{},\"completed\":{},\"errors\":{},\"restarts\":{},\"totalNodes\":{},\"avgNps\":{},\"latencyUs\":{{\"p50\":{},\"p95\":{},\"p99\":{}}},\"threadsPerWorker\":{},\"hashMbPerWorker\":{}}}",
                json::quote(&s.engine_name),
                s.workers,
                s.active_workers,
                s.queue_depth,
                s.completed,
                s.errors,
                s.restarts,
                s.total_nodes,
                s.avg_nps,
                s.p50_us,
                s.p95_us,
                s.p99_us,
                s.threads_per_worker,
                s.hash_mb_per_worker
            );
            write_json(&mut stream, 200, &payload);
        }
        ("GET", "/api/perft") => {
            let depth = query_param(query, "depth")
                .and_then(|v| v.parse::<u32>().ok())
                .unwrap_or(4)
                .clamp(1, 6);
            let fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
            match bitboard::run_perft(fen, depth) {
                Ok(r) => {
                    let payload = format!(
                        "{{\"fen\":{},\"depth\":{},\"nodes\":{},\"elapsedMs\":{:.3},\"mnps\":{:.2},\"usingPext\":{}}}",
                        json::quote(&r.fen),
                        r.depth,
                        r.nodes,
                        r.elapsed_ms,
                        r.mnps,
                        r.using_pext
                    );
                    write_json(&mut stream, 200, &payload);
                }
                Err(e) => {
                    write_json(&mut stream, 400, &format!("{{\"error\":{}}}", json::quote(&e)));
                }
            }
        }
        ("GET", "/api/cpu") => {
            write_json(&mut stream, 200, &crate::cpu_features_json());
        }
        ("POST", "/api/analyze") | ("POST", "/api/bestmove") => {
            let body_str = match std::str::from_utf8(&body) {
                Ok(s) => s,
                Err(_) => {
                    write_json(&mut stream, 400, r#"{"error":"invalid UTF-8 body"}"#);
                    return;
                }
            };
            let parsed = match json::parse(body_str) {
                Ok(v) => v,
                Err(e) => {
                    write_json(
                        &mut stream,
                        400,
                        &format!("{{\"error\":{}}}", json::quote(&e.to_string())),
                    );
                    return;
                }
            };
            let fen = parsed
                .get("fen")
                .and_then(|v| v.as_str())
                .unwrap_or("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
                .to_string();
            let depth = parsed.get("depth").and_then(|v| v.as_u64()).map(|n| n as u32);
            let movetime_ms = parsed.get("movetimeMs").and_then(|v| v.as_u64());
            let multipv = parsed
                .get("multipv")
                .and_then(|v| v.as_u64())
                .map(|n| n as u32)
                .unwrap_or(1);
            let skill_level = parsed
                .get("skillLevel")
                .and_then(|v| v.as_u64())
                .map(|n| n as u32);
            let uci_elo = parsed
                .get("uciElo")
                .and_then(|v| v.as_u64())
                .map(|n| n as u32);

            let req = AnalysisRequest {
                fen,
                depth,
                movetime_ms,
                multipv,
                skill_level,
                uci_elo,
            };

            let timeout = Duration::from_millis(movetime_ms.unwrap_or(5000).clamp(500, 30_000) + 5000);
            match pool.submit(req, timeout) {
                Ok(res) => write_json(&mut stream, 200, &format_analysis(&res)),
                Err(e) => write_json(
                    &mut stream,
                    503,
                    &format!("{{\"error\":{}}}", json::quote(&e)),
                ),
            }
        }
        _ => write_json(&mut stream, 404, r#"{"error":"not found"}"#),
    }
}

fn query_param<'a>(query: &'a str, key: &str) -> Option<&'a str> {
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return Some(v);
            }
        }
    }
    None
}

fn format_analysis(res: &AnalysisResult) -> String {
    let mut out = String::with_capacity(512);
    out.push_str("{\"bestmove\":");
    json::escape_str(&res.bestmove, &mut out);
    out.push_str(",\"ponder\":");
    match &res.ponder {
        Some(p) => json::escape_str(p, &mut out),
        None => out.push_str("null"),
    }
    out.push_str(&format!(
        ",\"nodes\":{},\"nps\":{},\"elapsedUs\":{},\"workerId\":{},\"lines\":[",
        res.nodes, res.nps, res.elapsed_us, res.worker_id
    ));
    for (i, line) in res.lines.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"multipv\":{},\"depth\":{},\"seldepth\":{},\"scoreType\":{},\"scoreCpWhite\":{},\"nodes\":{},\"nps\":{},\"hashfull\":{},\"timeMs\":{},\"wdl\":",
            line.multipv,
            line.depth,
            line.seldepth,
            json::quote(&line.score_type),
            line.score_cp_white,
            line.nodes,
            line.nps,
            line.hashfull,
            line.time_ms
        ));
        match line.wdl {
            Some([w, d, l]) => out.push_str(&format!("[{},{},{}]", w, d, l)),
            None => out.push_str("null"),
        }
        out.push_str(",\"pv\":[");
        for (j, mv) in line.pv.iter().enumerate() {
            if j > 0 {
                out.push(',');
            }
            json::escape_str(mv, &mut out);
        }
        out.push_str("]}");
    }
    out.push_str("]}");
    out
}

fn write_json(stream: &mut TcpStream, status: u16, body: &str) {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        404 => "Not Found",
        413 => "Payload Too Large",
        503 => "Service Unavailable",
        _ => "Error",
    };
    let header = format!(
        "HTTP/1.1 {} {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nConnection: close\r\n\r\n",
        status,
        reason,
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body.as_bytes());
    let _ = stream.flush();
}

fn write_empty(stream: &mut TcpStream, status: u16) {
    let header = format!(
        "HTTP/1.1 {} No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        status
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.flush();
}
