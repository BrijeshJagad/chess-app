export type LogSeverity = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

export interface ILogPayload {
  timestamp: string;
  severity: LogSeverity;
  action: string;
  message: string;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
  [key: string]: unknown;
}

export interface EngineOptionInfo {
  name: string;
  type: string;
  default?: string;
  min?: string;
  max?: string;
  vars?: string[];
}

export interface EngineStatus {
  ready: boolean;
  engineId: string;
  authors: string;
  binaryPath: string;
  nnueFile: string;
  nnueLoaded: boolean;
  threads: number;
  hashMb: number;
  queueDepth: number;
  totalAnalyses: number;
  lastNps: number;
  referenceBench: number;
  uptimeSeconds: number;
  options: EngineOptionInfo[];
}

export interface EngineScore {
  type: 'cp' | 'mate';
  value: number;
  normalizedCp: number;
  display: string;
  wdl?: {
    win: number;
    draw: number;
    loss: number;
  };
}

export interface PvLine {
  multipv: number;
  depth: number;
  seldepth: number;
  score: EngineScore;
  nodes: number;
  nps: number;
  hashfull: number;
  timeMs: number;
  pv: string[];
}

export interface AnalysisRequest {
  fen: string;
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  threads?: number;
  hashMb?: number;
  skillLevel?: number;
}

export interface AnalysisResult {
  fen: string;
  bestMove: string;
  ponder?: string;
  depth: number;
  seldepth: number;
  nodes: number;
  nps: number;
  hashfull: number;
  timeMs: number;
  lines: PvLine[];
  engineId: string;
}

export interface BenchResult {
  nodesSearched: number;
  timeMs: number;
  nodesPerSecond: number;
  referenceSignature: number;
  signatureMatch: boolean;
  depth: number;
  hashMb: number;
  threads: number;
  rawSummary: string;
}

export interface PerftResult {
  fen: string;
  depth: number;
  totalNodes: number;
  timeMs: number;
  nodesPerSecond: number;
  divide: Array<{ move: string; nodes: number }>;
}

export interface EvalResult {
  fen: string;
  nnueEval?: number;
  classicalEval?: number;
  finalEval?: number;
  rawOutput: string;
}

export interface TelemetrySnapshot {
  timestamp: string;
  uptimeSeconds: number;
  nodeVersion: string;
  platform: string;
  memory: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    externalMb: number;
  };
  engine: EngineStatus;
  logs: ILogPayload[];
}
