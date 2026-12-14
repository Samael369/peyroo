type LogLevel = 'info' | 'warn' | 'error';

function emitLog(level: LogLevel, event: string, meta: Record<string, unknown> = {}): void {
  const payload = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...meta,
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  emitLog('info', event, meta);
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  emitLog('warn', event, meta);
}

export function logError(event: string, error: unknown, meta?: Record<string, unknown>): void {
  const errorMeta =
    error instanceof Error
      ? { errorName: error.name, errorMessage: error.message }
      : { errorMessage: String(error) };
  emitLog('error', event, { ...meta, ...errorMeta });
}
