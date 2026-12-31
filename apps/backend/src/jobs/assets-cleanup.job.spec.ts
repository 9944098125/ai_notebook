import type { ConfigService } from '@nestjs/config';
import type { Connection } from 'mongoose';

import type { AssetsService } from '../modules/assets/assets.service';
import { AssetsCleanupJob } from './assets-cleanup.job';

describe('AssetsCleanupJob (AUD-004 distributed lock)', () => {
  const configService = {
    get: jest.fn().mockReturnValue('production'),
  } as unknown as ConfigService;

  it('acquires lease lock, executes cleanup, and releases lock', async () => {
    const runOrphanCleanup = jest.fn().mockResolvedValue(undefined);
    const findOneAndUpdate = jest
      .fn()
      .mockImplementation((_filter: unknown, update: { $set: { holder: string } }) =>
        Promise.resolve({ holder: update.$set.holder }),
      );
    const deleteOne = jest.fn().mockResolvedValue({ deletedCount: 1 });
    const connection = {
      db: { collection: jest.fn().mockReturnValue({ findOneAndUpdate, deleteOne }) },
    } as unknown as Connection;

    const job = new AssetsCleanupJob(
      { runOrphanCleanup } as unknown as AssetsService,
      configService,
      connection,
    );

    await job.runScheduledSweep();

    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(runOrphanCleanup).toHaveBeenCalledTimes(1);
    expect(deleteOne).toHaveBeenCalledTimes(1);
  });

  it('skips cleanup when another replica already holds the lease lock', async () => {
    const runOrphanCleanup = jest.fn().mockResolvedValue(undefined);
    const findOneAndUpdate = jest.fn().mockRejectedValue({ code: 11000 });
    const deleteOne = jest.fn().mockResolvedValue({ deletedCount: 0 });
    const connection = {
      db: { collection: jest.fn().mockReturnValue({ findOneAndUpdate, deleteOne }) },
    } as unknown as Connection;

    const job = new AssetsCleanupJob(
      { runOrphanCleanup } as unknown as AssetsService,
      configService,
      connection,
    );

    await job.runScheduledSweep();

    expect(runOrphanCleanup).not.toHaveBeenCalled();
    expect(deleteOne).not.toHaveBeenCalled();
  });

  it('releases the lease lock even when cleanup throws', async () => {
    const runOrphanCleanup = jest.fn().mockRejectedValue(new Error('transient failure'));
    const findOneAndUpdate = jest
      .fn()
      .mockImplementation((_filter: unknown, update: { $set: { holder: string } }) =>
        Promise.resolve({ holder: update.$set.holder }),
      );
    const deleteOne = jest.fn().mockResolvedValue({ deletedCount: 1 });
    const connection = {
      db: { collection: jest.fn().mockReturnValue({ findOneAndUpdate, deleteOne }) },
    } as unknown as Connection;

    const job = new AssetsCleanupJob(
      { runOrphanCleanup } as unknown as AssetsService,
      configService,
      connection,
    );

    await job.runScheduledSweep();

    expect(runOrphanCleanup).toHaveBeenCalledTimes(1);
    expect(deleteOne).toHaveBeenCalledTimes(1);
  });
});
