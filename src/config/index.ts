/**
 * Configuration loader with type-safe validation using Zod
 */

import {
  AppConfig,
  AppConfigSchema,
  ConfigurationError,
} from '../utils/types.js';

/**
 * Load and validate application configuration from environment variables
 */
export function loadConfig(): AppConfig {
  try {
    const config = {
      database: {
        connectionString: process.env.DATABASE_URL || '',
      },
      server: {
        nodeEnv: (process.env.NODE_ENV || 'development') as 'development' | 'production' | 'test',
        logLevel: (process.env.LOG_LEVEL || 'info') as 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal',
        defaultQueryLimit: parseInt(process.env.DEFAULT_QUERY_LIMIT || '100', 10),
        maxQueryLimit: parseInt(process.env.MAX_QUERY_LIMIT || '10000', 10),
        queryTimeoutMs: parseInt(process.env.QUERY_TIMEOUT_MS || '30000', 10),
        transport: (process.env.MCP_TRANSPORT || 'stdio') as 'stdio' | 'sse',
        port: parseInt(process.env.PORT || '3000', 10),
        host: process.env.HOST || '0.0.0.0',
      },
    };

    // Validate configuration
    const validatedConfig = AppConfigSchema.parse(config);

    return validatedConfig;
  } catch (error) {
    if (error instanceof Error) {
      throw new ConfigurationError(`Configuration validation failed: ${error.message}`);
    }
    throw new ConfigurationError('Configuration validation failed with unknown error');
  }
}

/**
 * Get database connection pool configuration
 */
export function getPoolConfig() {
  return {
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    allowExitOnIdle: true,
  };
}
