import {
  Injectable,
  Logger,
  Optional,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { randomUUID } from 'node:crypto';

import { ASSET_CLEANUP_INTERVAL_MS } from '../modules/assets/assets.constants';
import { AssetsService } from '../modules/assets/assets.service';

const CLEANUP_LOCK_NAME = 'assets_orphan_cleanup';
const CLEANUP_LOCK_LEASE_MS = 10 * 60 * 1000;

interface JobLockDocument {
  _id: string;
  holder: string;
  expiresAt: Date;
}

/**
 * Scheduled orphan-asset cleanup runner with a MongoDB lease lock so multiple
 * backend replicas cannot run concurrent cleanup sweeps (no Redis required).
 * Never runs automatic timers in test env.
 */
@Injectable()
export class AssetsCleanupJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AssetsCleanupJob.name);
  private readonly instanceId = `${process.pid}-${randomUUID()}`;
  private timer: ReturnType<typeof setInterval> | null = null;
  private localRunning = false;

  constructor(
    private readonly assetsService: AssetsService,
    private readonly configService: ConfigService,
    @Optional() @InjectConnection() private readonly connection?: Connection,
  ) {}

  onModuleInit(): void {
    if (this.configService.get<string>('app.nodeEnv') === 'test') {
      return;
    }

    // Run idempotent legacy asset backfill once on boot (non-blocking).
    void this.assetsService.migrateExistingAssets().catch((err: unknown) => {
      this.logger.warn(
        `Initial legacy asset backfill skipped/failed (${err instanceof Error ? err.name : 'UnknownError'})`,
      );
    });

    this.timer = setInterval(() => {
      void this.runScheduledSweep();
    }, ASSET_CLEANUP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tryAcquireDistributedLock(): Promise<boolean> {
    if (!this.connection?.db) {
      return true;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + CLEANUP_LOCK_LEASE_MS);
    const collection = this.connection.db.collection<JobLockDocument>('job_locks');

    try {
      const updated = await collection.findOneAndUpdate(
        {
          _id: CLEANUP_LOCK_NAME,
          $or: [{ expiresAt: { $lte: now } }, { holder: this.instanceId }],
        },
        {
          $set: {
            holder: this.instanceId,
            expiresAt,
          },
        },
        { upsert: true, returnDocument: 'after' },
      );
      return updated?.holder === this.instanceId;
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) {
        return false;
      }
      this.logger.warn(
        `Could not acquire cleanup lock; skipping sweep (${err instanceof Error ? err.name : 'UnknownError'})`,
      );
      return false;
    }
  }

  private async releaseDistributedLock(): Promise<void> {
    if (!this.connection?.db) {
      return;
    }

    try {
      const collection = this.connection.db.collection<JobLockDocument>('job_locks');
      await collection.deleteOne({ _id: CLEANUP_LOCK_NAME, holder: this.instanceId });
    } catch (err: unknown) {
      this.logger.warn(
        `Failed to release cleanup lock (${err instanceof Error ? err.name : 'UnknownError'})`,
      );
    }
  }

  async runScheduledSweep(): Promise<void> {
    if (this.localRunning) {
      return;
    }

    this.localRunning = true;
    let acquired = false;
    try {
      acquired = await this.tryAcquireDistributedLock();
      if (!acquired) {
        return;
      }
      await this.assetsService.runOrphanCleanup();
    } catch (err: unknown) {
      this.logger.warn(
        `Scheduled orphan cleanup sweep failed (${err instanceof Error ? err.name : 'UnknownError'})`,
      );
    } finally {
      if (acquired) {
        await this.releaseDistributedLock();
      }
      this.localRunning = false;
    }
  }
}
