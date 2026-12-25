//! Persistent Stockfish UCI subprocess driver with strict stdout parsing and clean teardown.

use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::time::{Duration, Instant};

#[derive(Debug, Clone)]
pub struct AnalysisRequest {
    pub fen: String,
    pub depth: Option<u32>,
    pub movetime_ms: Option<u64>,
    pub multipv: u32,
    pub skill_level: Option<u32>,
    pub uci_elo: Option<u32>,
}

#[derive(Debug, Clone)]
pub struct PvLine {
    pub multipv: u32,
    pub depth: u32,
    pub seldepth: u32,
    pub score_type: String,
    pub score_cp_white: i32,
    pub wdl: Option<[u32; 3]>,
    pub nodes: u64,
    pub nps: u64,
    pub hashfull: u32,
    pub time_ms: u64,
    pub pv: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct AnalysisResult {
    pub bestmove: String,
    pub ponder: Option<String>,
    pub lines: Vec<PvLine>,
    pub nodes: u64,
    pub nps: u64,
    pub elapsed_us: u64,
    pub worker_id: usize,
}

#[derive(Debug, Clone)]
pub struct UciConfig {
    pub binary_path: PathBuf,
    pub threads: u32,
    pub hash_mb: u32,
}

pub struct UciEngine {
    pub worker_id: usize,
    pub config: UciConfig,
    pub engine_name: String,
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
    last_multipv: u32,
    last_skill: u32,
    last_limit_strength: bool,
    last_uci_elo: u32,
}

impl UciEngine {
    pub fn spawn(worker_id: usize, config: UciConfig) -> Result<Self, String> {
        let bin = &config.binary_path;
        if !bin.exists() {
            return Err(format!("Stockfish binary not found: {}", bin.display()));
        }
        let workdir = bin
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));

        // If nn-c4ea7c94357a.nnue is not beside the binary (e.g. engine-bench/ builds),
        // resolve the shared network file from ../src without duplicating the 138 MiB file.
        let nnue_name = "nn-c4ea7c94357a.nnue";
        let resolved_eval_file: Option<PathBuf> = if workdir.join(nnue_name).exists() {
            None
        } else {
            let candidates = [
                workdir.join("..").join("src").join(nnue_name),
                PathBuf::from(r"d:\Stockfish\src").join(nnue_name),
            ];
            candidates.into_iter().find(|p| p.exists())
        };

        let mut child = Command::new(bin)
            .current_dir(workdir)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("failed spawning {}: {}", bin.display(), e))?;

        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| "failed opening engine stdin".to_string())?;
        let stdout = BufReader::with_capacity(
            64 * 1024,
            child
                .stdout
                .take()
                .ok_or_else(|| "failed opening engine stdout".to_string())?,
        );

        let mut engine = Self {
            worker_id,
            config,
            engine_name: "Stockfish".into(),
            child,
            stdin,
            stdout,
            last_multipv: 1,
            last_skill: 20,
            last_limit_strength: false,
            last_uci_elo: 3190,
        };

        engine.send("uci")?;
        let mut line = String::with_capacity(256);
        loop {
            line.clear();
            let n = engine
                .stdout
                .read_line(&mut line)
                .map_err(|e| format!("uci read failed: {}", e))?;
            if n == 0 {
                return Err("engine exited during uci handshake".into());
            }
            let t = line.trim();
            if let Some(name) = t.strip_prefix("id name ") {
                engine.engine_name = name.to_string();
            } else if t == "uciok" {
                break;
            }
        }

        engine.send(&format!("setoption name Threads value {}", engine.config.threads.max(1)))?;
        engine.send(&format!("setoption name Hash value {}", engine.config.hash_mb.max(16)))?;
        engine.send("setoption name UCI_ShowWDL value true")?;
        if let Some(ref eval_path) = resolved_eval_file {
            engine.send(&format!("setoption name EvalFile value {}", eval_path.display()))?;
        }
        engine.wait_ready()?;
        Ok(engine)
    }

    fn send(&mut self, cmd: &str) -> Result<(), String> {
        self.stdin
            .write_all(cmd.as_bytes())
            .and_then(|_| self.stdin.write_all(b"\n"))
            .and_then(|_| self.stdin.flush())
            .map_err(|e| format!("stdin write failed: {}", e))
    }

    fn wait_ready(&mut self) -> Result<(), String> {
        self.send("isready")?;
        let mut line = String::with_capacity(128);
        loop {
            line.clear();
            let n = self
                .stdout
                .read_line(&mut line)
                .map_err(|e| format!("isready read failed: {}", e))?;
            if n == 0 {
                return Err("engine exited during isready".into());
            }
            if line.trim() == "readyok" {
                return Ok(());
            }
        }
    }

    pub fn is_alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    pub fn analyze(&mut self, req: &AnalysisRequest) -> Result<AnalysisResult, String> {
        let start = Instant::now();
        let side_is_white = req
            .fen
            .split_whitespace()
            .nth(1)
            .map(|s| s == "w")
            .unwrap_or(true);
        let sign = if side_is_white { 1 } else { -1 };

        let multipv = req.multipv.clamp(1, 16);
        if multipv != self.last_multipv {
            self.send(&format!("setoption name MultiPV value {}", multipv))?;
            self.last_multipv = multipv;
        }

        if let Some(elo) = req.uci_elo {
            let clamped = elo.clamp(1320, 3190);
            if !self.last_limit_strength {
                self.send("setoption name UCI_LimitStrength value true")?;
                self.last_limit_strength = true;
            }
            if clamped != self.last_uci_elo {
                self.send(&format!("setoption name UCI_Elo value {}", clamped))?;
                self.last_uci_elo = clamped;
            }
        } else {
            if self.last_limit_strength {
                self.send("setoption name UCI_LimitStrength value false")?;
                self.last_limit_strength = false;
            }
            let skill = req.skill_level.unwrap_or(20).min(20);
            if skill != self.last_skill {
                self.send(&format!("setoption name Skill Level value {}", skill))?;
                self.last_skill = skill;
            }
        }

        self.send(&format!("position fen {}", req.fen.trim()))?;

        let go_cmd = match (req.depth, req.movetime_ms) {
            (Some(d), Some(ms)) => format!("go depth {} movetime {}", d.clamp(1, 40), ms.clamp(10, 30_000)),
            (Some(d), None) => format!("go depth {}", d.clamp(1, 40)),
            (None, Some(ms)) => format!("go movetime {}", ms.clamp(10, 30_000)),
            (None, None) => "go depth 12".to_string(),
        };
        self.send(&go_cmd)?;

        let mut latest_lines: Vec<Option<PvLine>> = vec![None; multipv as usize];
        let bestmove;
        let mut ponder = None;
        let mut last_nodes = 0u64;
        let mut last_nps = 0u64;
        let mut line = String::with_capacity(512);

        loop {
            line.clear();
            let n = self
                .stdout
                .read_line(&mut line)
                .map_err(|e| format!("search read failed: {}", e))?;
            if n == 0 {
                return Err("engine exited during search".into());
            }
            let t = line.trim();
            if t.starts_with("info ") {
                if let Some(pv) = parse_info_line(t, sign) {
                    if pv.nodes > last_nodes {
                        last_nodes = pv.nodes;
                    }
                    if pv.nps > 0 {
                        last_nps = pv.nps;
                    }
                    let idx = pv.multipv.saturating_sub(1) as usize;
                    if idx < latest_lines.len() {
                        latest_lines[idx] = Some(pv);
                    }
                }
            } else if let Some(rest) = t.strip_prefix("bestmove ") {
                let mut parts = rest.split_whitespace();
                bestmove = parts.next().unwrap_or("(none)").to_string();
                if parts.next() == Some("ponder") {
                    ponder = parts.next().map(|s| s.to_string());
                }
                break;
            }
        }

        let elapsed = start.elapsed();
        let elapsed_us = elapsed.as_micros() as u64;
        if last_nps == 0 && last_nodes > 0 && elapsed_us > 0 {
            last_nps = (last_nodes as u128 * 1_000_000u128 / elapsed_us as u128) as u64;
        }

        Ok(AnalysisResult {
            bestmove,
            ponder,
            lines: latest_lines.into_iter().flatten().collect(),
            nodes: last_nodes,
            nps: last_nps,
            elapsed_us,
            worker_id: self.worker_id,
        })
    }

    pub fn shutdown(&mut self) {
        let _ = self.send("quit");
        let deadline = Instant::now() + Duration::from_millis(250);
        while Instant::now() < deadline {
            if matches!(self.child.try_wait(), Ok(Some(_)) | Err(_)) {
                return;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Drop for UciEngine {
    fn drop(&mut self) {
        self.shutdown();
    }
}

fn parse_info_line(line: &str, white_sign: i32) -> Option<PvLine> {
    if !line.contains(" pv ") {
        return None;
    }
    let tokens: Vec<&str> = line.split_whitespace().collect();
    let mut depth = 0u32;
    let mut seldepth = 0u32;
    let mut multipv = 1u32;
    let mut score_type = "cp";
    let mut score_raw = 0i32;
    let mut wdl = None;
    let mut nodes = 0u64;
    let mut nps = 0u64;
    let mut hashfull = 0u32;
    let mut time_ms = 0u64;
    let mut pv = Vec::new();

    let mut i = 1usize;
    while i < tokens.len() {
        match tokens[i] {
            "depth" if i + 1 < tokens.len() => {
                depth = tokens[i + 1].parse().unwrap_or(0);
                i += 2;
            }
            "seldepth" if i + 1 < tokens.len() => {
                seldepth = tokens[i + 1].parse().unwrap_or(0);
                i += 2;
            }
            "multipv" if i + 1 < tokens.len() => {
                multipv = tokens[i + 1].parse().unwrap_or(1);
                i += 2;
            }
            "nodes" if i + 1 < tokens.len() => {
                nodes = tokens[i + 1].parse().unwrap_or(0);
                i += 2;
            }
            "nps" if i + 1 < tokens.len() => {
                nps = tokens[i + 1].parse().unwrap_or(0);
                i += 2;
            }
            "hashfull" if i + 1 < tokens.len() => {
                hashfull = tokens[i + 1].parse().unwrap_or(0);
                i += 2;
            }
            "time" if i + 1 < tokens.len() => {
                time_ms = tokens[i + 1].parse().unwrap_or(0);
                i += 2;
            }
            "score" if i + 2 < tokens.len() => {
                score_type = tokens[i + 1];
                score_raw = tokens[i + 2].parse().unwrap_or(0);
                i += 3;
            }
            "wdl" if i + 3 < tokens.len() => {
                let a = tokens[i + 1].parse().unwrap_or(0);
                let d = tokens[i + 2].parse().unwrap_or(0);
                let b = tokens[i + 3].parse().unwrap_or(0);
                wdl = Some(if white_sign == 1 { [a, d, b] } else { [b, d, a] });
                i += 4;
            }
            "pv" => {
                pv.extend(tokens[i + 1..].iter().map(|s| (*s).to_string()));
                break;
            }
            _ => i += 1,
        }
    }

    if pv.is_empty() {
        return None;
    }

    Some(PvLine {
        multipv,
        depth,
        seldepth,
        score_type: if score_type == "mate" { "mate" } else { "cp" }.to_string(),
        score_cp_white: score_raw * white_sign,
        wdl,
        nodes,
        nps,
        hashfull,
        time_ms,
        pv,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_info_line_with_wdl_and_flips_black_perspective() {
        let line = "info depth 14 seldepth 22 multipv 1 score cp -35 wdl 120 710 170 nodes 54000 nps 1200000 hashfull 42 time 45 pv e7e5 g1f3 b8c6";
        let pv = parse_info_line(line, -1).unwrap();
        assert_eq!(pv.depth, 14);
        assert_eq!(pv.seldepth, 22);
        assert_eq!(pv.score_cp_white, 35);
        assert_eq!(pv.wdl, Some([170, 710, 120]));
        assert_eq!(pv.nodes, 54_000);
        assert_eq!(pv.nps, 1_200_000);
        assert_eq!(pv.pv, vec!["e7e5", "g1f3", "b8c6"]);
    }
}
