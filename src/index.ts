#!/usr/bin/env node

/**
 * PostgreSQL MCP Server Entry Point
 */

import { loadConfig, getPoolConfig } from './config/index.js';
import { createLogger } from './utils/logger.js';
import { DatabaseConnection } from './database/connection.js';
import { PostgresMcpServer } from './server.js';
import { ConfigurationError } from './utils/types.js';

async function main() {
  let logger;

  try {
    // Check if DATABASE_URL is set (temporarily optional)
    const skipDatabase = !process.env.DATABASE_URL;

    if (skipDatabase) {
      console.error('⚠️  DATABASE_URL not set - running in hello_world-only mode');
    }

    // Load configuration (skip database validation if not set)
    let config;
    try {
      config = loadConfig();
    } catch (error) {
      if (skipDatabase) {
        // Create minimal config for hello_world-only mode
        config = {
          database: { connectionString: '' },
          server: {
            nodeEnv: (process.env.NODE_ENV || 'development') as 'development' | 'production' | 'test',
            logLevel: (process.env.LOG_LEVEL || 'info') as any,
            defaultQueryLimit: 100,
            maxQueryLimit: 10000,
            queryTimeoutMs: 30000,
            transport: (process.env.MCP_TRANSPORT || 'stdio') as 'stdio' | 'sse',
            port: parseInt(process.env.PORT || '3000', 10),
            host: process.env.HOST || '0.0.0.0',
          },
        };
      } else {
        throw error;
      }
    }

    // Initialize logger
    logger = createLogger(config.server);

    logger.info(
      {
        nodeEnv: config.server.nodeEnv,
        logLevel: config.server.logLevel,
        mode: skipDatabase ? 'hello_world-only' : 'full',
      },
      'Starting PostgreSQL MCP Server'
    );

    // Create database connection (only if DATABASE_URL is set)
    let dbConnection;
    if (!skipDatabase) {
      dbConnection = new DatabaseConnection(
        config.database,
        getPoolConfig(),
        logger,
        config.server.maxQueryLimit,
        config.server.queryTimeoutMs
      );

      // Connect to database
      await dbConnection.connect();
    } else {
      // Create a dummy connection object for hello_world-only mode
      dbConnection = null as any;
    }

    // Create and start MCP server
    const mcpServer = new PostgresMcpServer(dbConnection, logger);
    await mcpServer.start(config.server);
  } catch (error) {
    if (logger) {
      logger.error(
        {
          error: error instanceof Error ? error.message : 'Unknown error',
          errorType: error instanceof Error ? error.name : 'Unknown',
        },
        'Failed to start server'
      );
    } else {
      // If logger is not available, use console
      console.error('Failed to start server:', error);
    }

    if (error instanceof ConfigurationError) {
      console.error('\nPlease check your configuration:');
      console.error('- Ensure DATABASE_URL environment variable is set');
      console.error('- See .env.example for configuration options');
    }

    process.exit(1);
  }
}

// Start the server
main().catch((error) => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
