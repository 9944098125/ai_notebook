import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { ASSET_CLEANUP_INTERVAL_MS } from '../modules/assets/assets.constants';
import { AssetsService } from '../modules/assets/assets.service';

/**
 * Lightweight scheduled orphan-asset cleanup runner using native Node timers
 * (no Redis or external job broker required). Never runs automatic timers in test env.
 */
@Injectable()
export class AssetsCleanupJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AssetsCleanupJob.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly assetsService: AssetsService,
    private readonly configService: ConfigService,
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

  async runScheduledSweep(): Promise<void> {
    try {
      await this.assetsService.runOrphanCleanup();
    } catch (err: unknown) {
      this.logger.warn(
        `Scheduled orphan cleanup sweep failed (${err instanceof Error ? err.name : 'UnknownError'})`,
      );
    }
  }
}
