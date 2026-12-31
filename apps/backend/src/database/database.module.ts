import { Logger, Module, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export type DatabaseHealthStatus = 'connected' | 'connecting' | 'disconnecting' | 'disconnected';

const READY_STATE_MAP: Record<number, DatabaseHealthStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function mapReadyStateToStatus(readyState: number): DatabaseHealthStatus {
  return READY_STATE_MAP[readyState] ?? 'disconnected';
}

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const logger = new Logger('DatabaseModule');
        const uri = configService.getOrThrow<string>('database.uri');
        const serverSelectionTimeoutMS =
          configService.get<number>('database.serverSelectionTimeoutMs') ?? 5000;
        const connectTimeoutMS = configService.get<number>('database.connectTimeoutMs') ?? 5000;

        return {
          uri,
          serverSelectionTimeoutMS,
          connectTimeoutMS,
          lazyConnection: true,
          connectionFactory: (connection: Connection) => {
            connection.on('connected', () => {
              logger.log('MongoDB connection established');
            });
            connection.on('reconnected', () => {
              logger.log('MongoDB connection re-established');
            });
            connection.on('disconnected', () => {
              logger.warn('MongoDB connection closed');
            });
            connection.on('error', (error: Error) => {
              logger.error(`MongoDB connection error: ${error.name}`);
            });
            return connection;
          },
        };
      },
    }),
  ],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit(): void {
    const nodeEnv = this.configService.get<string>('app.nodeEnv');
    if (nodeEnv === 'test') {
      return;
    }

    // Attempt initial connection without blocking bootstrap if Atlas is temporarily unreachable.
    if (this.connection.readyState === 0) {
      const uri = this.configService.getOrThrow<string>('database.uri');
      const serverSelectionTimeoutMS =
        this.configService.get<number>('database.serverSelectionTimeoutMs') ?? 5000;
      const connectTimeoutMS = this.configService.get<number>('database.connectTimeoutMs') ?? 5000;

      void this.connection
        .openUri(uri, {
          serverSelectionTimeoutMS,
          connectTimeoutMS,
        })
        .catch((error: unknown) => {
          const errorName = error instanceof Error ? error.name : 'UnknownError';
          this.logger.warn(
            `Initial MongoDB connection attempt failed (${errorName}). Health endpoint will report degraded status.`,
          );
        });
    }
  }

  async onApplicationShutdown(signal?: string): Promise<void> {
    if (this.connection.readyState === 0) {
      return;
    }

    try {
      await this.connection.close();
      this.logger.log(
        signal
          ? `MongoDB connection closed gracefully on signal ${signal}`
          : 'MongoDB connection closed gracefully',
      );
    } catch (error: unknown) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      this.logger.error(`Error closing MongoDB connection during shutdown: ${errorName}`);
    }
  }
}
