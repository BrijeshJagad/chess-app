import { emitLog } from './telemetry';
import { ILogPayload, LogSeverity } from '../../types/common';

function logEvent(
  severity: LogSeverity,
  action: string,
  message: string,
  metadata: Record<string, unknown> | Error = {}
): void {
  const timestamp = new Date().toISOString();
  let errorObj: Error | null = null;
  let meta: Record<string, unknown> = {};

  if (metadata instanceof Error) {
    errorObj = metadata;
    meta = {};
  } else if (metadata && metadata['error'] instanceof Error) {
    errorObj = metadata['error'] as Error;
    meta = { ...metadata };
    delete meta['error'];
  } else if (metadata) {
    meta = { ...metadata };
  }

  const logPayload: ILogPayload = {
    timestamp,
    severity,
    action,
    message,
    ...meta,
  };

  if (errorObj) {
    logPayload.error = {
      name: errorObj.name,
      message: errorObj.message,
      stack: errorObj.stack,
    };
  }

  if (process.env['NODE_ENV'] !== 'production') {
    const icon = severity === 'ERROR' ? 'ERR' : severity === 'WARN' ? 'WRN' : severity === 'DEBUG' ? 'DBG' : 'INF';
    const metaStr = Object.keys(meta).length > 0 ? ' ' + JSON.stringify(meta) : '';
    console.log(`[${icon}] [${action}] ${message}${metaStr}`);
    if (errorObj?.stack) {
      console.error(errorObj.stack);
    }
  } else {
    console.log(JSON.stringify(logPayload));
  }

  try {
    emitLog(logPayload);
  } catch {
    // Non-blocking ring buffer write
  }
}

const logger = {
  info: (action: string, message: string, metadata?: Record<string, unknown> | Error): void =>
    logEvent('INFO', action, message, metadata),
  warn: (action: string, message: string, metadata?: Record<string, unknown> | Error): void =>
    logEvent('WARN', action, message, metadata),
  error: (action: string, message: string, metadata?: Record<string, unknown> | Error): void =>
    logEvent('ERROR', action, message, metadata),
  debug: (action: string, message: string, metadata?: Record<string, unknown> | Error): void =>
    logEvent('DEBUG', action, message, metadata),
};

export default logger;
