/**
 * Structured logging with Pino
 */

import pino from 'pino';
import { ServerConfig } from './types.js';

/**
 * Create a configured logger instance
 */
export function createLogger(config: ServerConfig) {
  const isDevelopment = config.nodeEnv === 'development';

  return pino(
    {
      level: config.logLevel,
      transport: isDevelopment
        ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
      formatters: {
        level: (label) => {
          return { level: label };
        },
      },
      base: {
        env: config.nodeEnv,
        service: 'postgres-mcp-server',
      },
    },
    process.stderr
  );
}

export type Logger = ReturnType<typeof createLogger>;
