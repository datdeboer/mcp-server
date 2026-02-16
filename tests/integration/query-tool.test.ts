/**
 * Integration tests for query execution
 *
 * These tests require a running PostgreSQL instance.
 * Set DATABASE_URL environment variable before running.
 */

import { DatabaseConnection } from '../../src/database/connection.js';
import { createLogger } from '../../src/utils/logger.js';
import { getPoolConfig } from '../../src/config/index.js';

describe('Query Tool Integration Tests', () => {
  let dbConnection: DatabaseConnection;
  const logger = createLogger({
    nodeEnv: 'test',
    logLevel: 'error',
    defaultQueryLimit: 100,
    maxQueryLimit: 10000,
    queryTimeoutMs: 30000,
  });

  beforeAll(async () => {
    // Skip tests if DATABASE_URL is not set
    if (!process.env.DATABASE_URL) {
      console.log('Skipping integration tests: DATABASE_URL not set');
      return;
    }

    dbConnection = new DatabaseConnection(
      { connectionString: process.env.DATABASE_URL },
      getPoolConfig(),
      logger,
      10000,
      30000
    );

    await dbConnection.connect();
  });

  afterAll(async () => {
    if (dbConnection) {
      await dbConnection.close();
    }
  });

  it('should execute simple SELECT query', async () => {
    if (!process.env.DATABASE_URL) {
      return;
    }

    const result = await dbConnection.executeQuery('SELECT 1 as num, \'test\' as text');

    expect(result.rowCount).toBe(1);
    expect(result.rows[0].num).toBe(1);
    expect(result.rows[0].text).toBe('test');
    expect(result.executionTimeMs).toBeGreaterThan(0);
  });

  it('should enforce row limits', async () => {
    if (!process.env.DATABASE_URL) {
      return;
    }

    // Query that would return more rows without limit
    const result = await dbConnection.executeQuery(
      'SELECT generate_series(1, 1000) as num',
      50
    );

    expect(result.rowCount).toBeLessThanOrEqual(50);
  });

  it('should reject non-SELECT queries', async () => {
    if (!process.env.DATABASE_URL) {
      return;
    }

    await expect(
      dbConnection.executeQuery('CREATE TABLE test (id INT)')
    ).rejects.toThrow();
  });

  it('should handle query errors gracefully', async () => {
    if (!process.env.DATABASE_URL) {
      return;
    }

    await expect(
      dbConnection.executeQuery('SELECT * FROM nonexistent_table')
    ).rejects.toThrow();
  });
});
