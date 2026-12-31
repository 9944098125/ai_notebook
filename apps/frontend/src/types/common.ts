export type ThemeMode = 'light' | 'dark' | 'system';

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error: string;
  requestId?: string;
  timestamp: string;
  path: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    database: {
      status: 'connected' | 'connecting' | 'disconnecting' | 'disconnected';
    };
  };
}
