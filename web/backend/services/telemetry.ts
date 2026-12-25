import { ILogPayload } from '../../types/common';

const MAX_LOG_BUFFER = 250;
const logBuffer: ILogPayload[] = [];

export function emitLog(entry: ILogPayload): void {
  logBuffer.push(entry);
  if (logBuffer.length > MAX_LOG_BUFFER) {
    logBuffer.shift();
  }
}

export function getRecentLogs(limit = 100): ILogPayload[] {
  const safeLimit = Math.max(1, Math.min(limit, MAX_LOG_BUFFER));
  return logBuffer.slice(-safeLimit).reverse();
}
