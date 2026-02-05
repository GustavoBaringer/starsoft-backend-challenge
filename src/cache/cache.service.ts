import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { LoggerService } from '../logger/logger.service';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly client: Redis;
  private readonly lockTtlMs: number;
  private readonly idempotencyTtlSeconds: number;

  constructor(
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {
    this.client = new Redis({
      host: this.config.get<string>('REDIS_HOST', 'localhost'),
      port: this.config.get<number>('REDIS_PORT', 6379),
      retryStrategy: (times) => Math.min(times * 100, 3000),
    });
    this.lockTtlMs = this.config.get<number>('LOCK_TTL_MS', 10000);
    this.idempotencyTtlSeconds = this.config.get<number>('IDEMPOTENCY_TTL_SECONDS', 86400);
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  async acquireLock(key: string, ttlMs?: number): Promise<boolean> {
    const ttl = ttlMs ?? this.lockTtlMs;
    const result = await this.client.set(key, '1', 'PX', ttl, 'NX');
    if (result === 'OK') {
      this.logger.debug(`Lock acquired: ${key}`, 'CacheService');
      return true;
    }
    return false;
  }

  async releaseLock(key: string): Promise<void> {
    await this.client.del(key);
    this.logger.debug(`Lock released: ${key}`, 'CacheService');
  }

  async acquireLocksInOrder(keys: string[], ttlMs?: number): Promise<string[] | null> {
    const acquired: string[] = [];
    const sortedKeys = [...keys].sort();
    try {
      for (const key of sortedKeys) {
        const ok = await this.acquireLock(key, ttlMs);
        if (!ok) {
          for (const k of acquired) await this.releaseLock(k);
          return null;
        }
        acquired.push(key);
      }
      return acquired;
    } catch (e) {
      for (const k of acquired) await this.releaseLock(k);
      throw e;
    }
  }

  async releaseLocks(keys: string[]): Promise<void> {
    await Promise.all(keys.map((k) => this.releaseLock(k)));
  }

  async getIdempotencyResponse(key: string): Promise<string | null> {
    return this.client.get(`idempotency:${key}`);
  }

  async setIdempotencyResponse(key: string, response: string, ttlSeconds?: number): Promise<void> {
    const ttl = ttlSeconds ?? this.idempotencyTtlSeconds;
    await this.client.setex(`idempotency:${key}`, ttl, response);
  }
}
