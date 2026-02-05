import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

@Injectable()
export class LoggerService implements NestLoggerService {
  private readonly minLevel: LogLevel;

  constructor() {
    const level = (process.env.LOG_LEVEL ?? 'info').toLowerCase() as LogLevel;
    this.minLevel = ['debug', 'info', 'warn', 'error'].includes(level) ? level : 'info';
  }

  private levelOrder(level: LogLevel): number {
    const order: Record<LogLevel, number> = {
      debug: 0,
      info: 1,
      warn: 2,
      error: 3,
    };
    return order[level];
  }

  private shouldLog(level: LogLevel): boolean {
    return this.levelOrder(level) >= this.levelOrder(this.minLevel);
  }

  private formatMessage(
    level: LogLevel,
    message: string,
    context?: string,
    meta?: Record<string, unknown>,
  ): string {
    const payload = {
      timestamp: new Date().toISOString(),
      level: level.toUpperCase(),
      context: context ?? 'Application',
      message,
      ...meta,
    };
    return JSON.stringify(payload);
  }

  log(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.info(message, context, meta);
  }

  debug(message: string, context?: string, meta?: Record<string, unknown>): void {
    if (this.shouldLog('debug')) {
      console.log(this.formatMessage('debug', message, context, meta));
    }
  }

  info(message: string, context?: string, meta?: Record<string, unknown>): void {
    if (this.shouldLog('info')) {
      console.log(this.formatMessage('info', message, context, meta));
    }
  }

  warn(message: string, context?: string, meta?: Record<string, unknown>): void {
    if (this.shouldLog('warn')) {
      console.warn(this.formatMessage('warn', message, context, meta));
    }
  }

  error(message: string, trace?: string, context?: string, meta?: Record<string, unknown>): void {
    if (this.shouldLog('error')) {
      const fullMeta = trace ? { ...meta, trace } : meta;
      console.error(this.formatMessage('error', message, context, fullMeta));
    }
  }

  verbose(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.debug(message, context, meta);
  }
}
