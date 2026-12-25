//! Lock-minimal persistent Stockfish UCI worker pool with automatic respawn & latency metrics.

use crate::uci::{AnalysisRequest, AnalysisResult, UciConfig, UciEngine};
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{mpsc, Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

struct Job {
    req: AnalysisRequest,
    enqueued_at: Instant,
    reply: mpsc::SyncSender<Result<AnalysisResult, String>>,
}

struct SharedQueue {
    jobs: Mutex<VecDeque<Job>>,
    cv: Condvar,
    shutdown: AtomicBool,
}

#[derive(Debug, Clone)]
pub struct PoolSnapshot {
    pub workers: usize,
    pub active_workers: usize,
    pub queue_depth: usize,
    pub completed: u64,
    pub errors: u64,
    pub restarts: u64,
    pub total_nodes: u64,
    pub avg_nps: u64,
    pub p50_us: u64,
    pub p95_us: u64,
    pub p99_us: u64,
    pub engine_name: String,
    pub threads_per_worker: u32,
    pub hash_mb_per_worker: u32,
}

struct PoolMetrics {
    active_workers: AtomicUsize,
    completed: AtomicU64,
    errors: AtomicU64,
    restarts: AtomicU64,
    total_nodes: AtomicU64,
    total_search_us: AtomicU64,
    recent_latencies_us: Mutex<VecDeque<u64>>,
}

const MAX_LATENCY_SAMPLES: usize = 512;

pub struct EnginePool {
    workers: usize,
    engine_name: String,
    config: UciConfig,
    queue: Arc<SharedQueue>,
    metrics: Arc<PoolMetrics>,
    handles: Vec<JoinHandle<()>>,
}

impl EnginePool {
    pub fn start(workers: usize, config: UciConfig) -> Result<Self, String> {
        let count = workers.max(1);
        let queue = Arc::new(SharedQueue {
            jobs: Mutex::new(VecDeque::with_capacity(64)),
            cv: Condvar::new(),
            shutdown: AtomicBool::new(false),
        });
        let metrics = Arc::new(PoolMetrics {
            active_workers: AtomicUsize::new(0),
            completed: AtomicU64::new(0),
            errors: AtomicU64::new(0),
            restarts: AtomicU64::new(0),
            total_nodes: AtomicU64::new(0),
            total_search_us: AtomicU64::new(0),
            recent_latencies_us: Mutex::new(VecDeque::with_capacity(MAX_LATENCY_SAMPLES)),
        });

        let mut handles = Vec::with_capacity(count);
        let mut engine_name = "Stockfish".to_string();

        for id in 0..count {
            let engine = UciEngine::spawn(id, config.clone())?;
            if id == 0 {
                engine_name = engine.engine_name.clone();
            }
            let q = Arc::clone(&queue);
            let m = Arc::clone(&metrics);
            let cfg = config.clone();

            let h = thread::Builder::new()
                .name(format!("sf-worker-{}", id))
                .spawn(move || worker_loop(id, engine, cfg, q, m))
                .map_err(|e| format!("failed spawning worker thread {}: {}", id, e))?;
            handles.push(h);
        }

        Ok(Self {
            workers: count,
            engine_name,
            config,
            queue,
            metrics,
            handles,
        })
    }

    pub fn submit(&self, req: AnalysisRequest, timeout: Duration) -> Result<AnalysisResult, String> {
        let (tx, rx) = mpsc::sync_channel(1);
        {
            let mut q = self
                .queue
                .jobs
                .lock()
                .map_err(|_| "queue mutex poisoned".to_string())?;
            if self.queue.shutdown.load(Ordering::Acquire) {
                return Err("engine pool shutting down".into());
            }
            if q.len() >= 256 {
                return Err("engine pool queue full (256)".into());
            }
            q.push_back(Job {
                req,
                enqueued_at: Instant::now(),
                reply: tx,
            });
        }
        self.queue.cv.notify_one();

        rx.recv_timeout(timeout)
            .map_err(|_| format!("analysis timed out after {}ms", timeout.as_millis()))?
    }

    pub fn snapshot(&self) -> PoolSnapshot {
        let queue_depth = self.queue.jobs.lock().map(|q| q.len()).unwrap_or(0);
        let completed = self.metrics.completed.load(Ordering::Relaxed);
        let errors = self.metrics.errors.load(Ordering::Relaxed);
        let restarts = self.metrics.restarts.load(Ordering::Relaxed);
        let total_nodes = self.metrics.total_nodes.load(Ordering::Relaxed);
        let total_us = self.metrics.total_search_us.load(Ordering::Relaxed);
        let avg_nps = if total_us > 0 {
            (total_nodes as u128 * 1_000_000u128 / total_us as u128) as u64
        } else {
            0
        };

        let mut samples: Vec<u64> = self
            .metrics
            .recent_latencies_us
            .lock()
            .map(|d| d.iter().copied().collect())
            .unwrap_or_default();
        samples.sort_unstable();

        let pct = |p: usize| -> u64 {
            if samples.is_empty() {
                return 0;
            }
            let idx = ((samples.len() - 1) * p) / 100;
            samples[idx]
        };

        PoolSnapshot {
            workers: self.workers,
            active_workers: self.metrics.active_workers.load(Ordering::Relaxed),
            queue_depth,
            completed,
            errors,
            restarts,
            total_nodes,
            avg_nps,
            p50_us: pct(50),
            p95_us: pct(95),
            p99_us: pct(99),
            engine_name: self.engine_name.clone(),
            threads_per_worker: self.config.threads,
            hash_mb_per_worker: self.config.hash_mb,
        }
    }

    #[allow(dead_code)]
    pub fn shutdown(mut self) {
        self.stop_inner();
    }

    fn stop_inner(&mut self) {
        self.queue.shutdown.store(true, Ordering::Release);
        self.queue.cv.notify_all();
        for h in self.handles.drain(..) {
            let _ = h.join();
        }
    }
}

impl Drop for EnginePool {
    fn drop(&mut self) {
        self.stop_inner();
    }
}

fn worker_loop(
    worker_id: usize,
    mut engine: UciEngine,
    config: UciConfig,
    queue: Arc<SharedQueue>,
    metrics: Arc<PoolMetrics>,
) {
    loop {
        let job = {
            let mut guard = match queue.jobs.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while guard.is_empty() && !queue.shutdown.load(Ordering::Acquire) {
                guard = match queue.cv.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            if queue.shutdown.load(Ordering::Acquire) && guard.is_empty() {
                break;
            }
            guard.pop_front()
        };

        let Some(job) = job else { continue };
        metrics.active_workers.fetch_add(1, Ordering::Relaxed);

        if !engine.is_alive() {
            metrics.restarts.fetch_add(1, Ordering::Relaxed);
            match UciEngine::spawn(worker_id, config.clone()) {
                Ok(new_eng) => engine = new_eng,
                Err(e) => {
                    metrics.errors.fetch_add(1, Ordering::Relaxed);
                    metrics.active_workers.fetch_sub(1, Ordering::Relaxed);
                    let _ = job.reply.send(Err(e));
                    continue;
                }
            }
        }

        let res = engine.analyze(&job.req);
        let total_latency_us = job.enqueued_at.elapsed().as_micros() as u64;

        match &res {
            Ok(ok) => {
                metrics.completed.fetch_add(1, Ordering::Relaxed);
                metrics.total_nodes.fetch_add(ok.nodes, Ordering::Relaxed);
                metrics
                    .total_search_us
                    .fetch_add(ok.elapsed_us.max(1), Ordering::Relaxed);
                if let Ok(mut hist) = metrics.recent_latencies_us.lock() {
                    if hist.len() == MAX_LATENCY_SAMPLES {
                        hist.pop_front();
                    }
                    hist.push_back(total_latency_us);
                }
            }
            Err(_) => {
                metrics.errors.fetch_add(1, Ordering::Relaxed);
                // Force respawn on next job
                engine.shutdown();
            }
        }

        metrics.active_workers.fetch_sub(1, Ordering::Relaxed);
        let _ = job.reply.send(res);
    }

    engine.shutdown();
}
