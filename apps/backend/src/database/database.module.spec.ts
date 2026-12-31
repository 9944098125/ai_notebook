import { ConfigService } from '@nestjs/config';
import type { Connection } from 'mongoose';

import { DatabaseModule, mapReadyStateToStatus } from './database.module';

function createConfigMock(nodeEnv: string) {
  return {
    get: jest.fn((key: string) => {
      if (key === 'app.nodeEnv') return nodeEnv;
      if (key === 'database.serverSelectionTimeoutMs') return 5000;
      if (key === 'database.connectTimeoutMs') return 5000;
      return undefined;
    }),
    getOrThrow: jest.fn((key: string) => {
      if (key === 'database.uri') return 'mongodb+srv://user:pass@example.mongodb.net/souvenir';
      throw new Error(`Unexpected config key: ${key}`);
    }),
  } as unknown as ConfigService;
}

describe('DatabaseModule', () => {
  it('maps Mongoose ready states accurately', () => {
    expect(mapReadyStateToStatus(0)).toBe('disconnected');
    expect(mapReadyStateToStatus(1)).toBe('connected');
    expect(mapReadyStateToStatus(2)).toBe('connecting');
    expect(mapReadyStateToStatus(3)).toBe('disconnecting');
    expect(mapReadyStateToStatus(99)).toBe('disconnected');
  });

  it('attempts connection on init in non-test environments without blocking', () => {
    const openUri = jest.fn().mockResolvedValue(undefined);
    const connection = { readyState: 0, openUri, close: jest.fn() } as unknown as Connection;
    const moduleInstance = new DatabaseModule(connection, createConfigMock('development'));

    moduleInstance.onModuleInit();

    expect(openUri).toHaveBeenCalledTimes(1);
  });

  it('does not throw when initial connection fails', async () => {
    const openUri = jest.fn().mockRejectedValue(new Error('Network unreachable'));
    const connection = { readyState: 0, openUri, close: jest.fn() } as unknown as Connection;
    const moduleInstance = new DatabaseModule(connection, createConfigMock('development'));

    expect(() => moduleInstance.onModuleInit()).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
    expect(openUri).toHaveBeenCalledTimes(1);
  });

  it('skips automatic connection attempt in test environment', () => {
    const openUri = jest.fn();
    const connection = { readyState: 0, openUri, close: jest.fn() } as unknown as Connection;
    const moduleInstance = new DatabaseModule(connection, createConfigMock('test'));

    moduleInstance.onModuleInit();

    expect(openUri).not.toHaveBeenCalled();
  });

  it('closes active connection gracefully on shutdown', async () => {
    const close = jest.fn().mockResolvedValue(undefined);
    const connection = { readyState: 1, close } as unknown as Connection;
    const moduleInstance = new DatabaseModule(connection, createConfigMock('production'));

    await moduleInstance.onApplicationShutdown('SIGTERM');

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('skips closing when connection is already disconnected', async () => {
    const close = jest.fn();
    const connection = { readyState: 0, close } as unknown as Connection;
    const moduleInstance = new DatabaseModule(connection, createConfigMock('production'));

    await moduleInstance.onApplicationShutdown('SIGTERM');

    expect(close).not.toHaveBeenCalled();
  });
});
