/**
 * PostgreSQL connection management with pooling
 */

import pg from 'pg';
import { DatabaseConfig, DatabaseError, QueryResult } from '../utils/types.js';
import { Logger } from '../utils/logger.js';
import { QueryValidator } from '../security/query-validator.js';
import { ReadOnlyValidator } from '../security/read-only-validator.js';

const { Pool } = pg;

export interface PoolConfig {
  max: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  allowExitOnIdle: boolean;
}

export class DatabaseConnection {
  private pool: pg.Pool | null = null;
  private queryValidator: QueryValidator;
  private readOnlyValidator: ReadOnlyValidator;
  private logger: Logger;
  private maxQueryLimit: number;
  private queryTimeoutMs: number;

  constructor(
    private config: DatabaseConfig,
    private poolConfig: PoolConfig,
    logger: Logger,
    maxQueryLimit: number,
    queryTimeoutMs: number
  ) {
    this.logger = logger;
    this.maxQueryLimit = maxQueryLimit;
    this.queryTimeoutMs = queryTimeoutMs;
    this.queryValidator = new QueryValidator();
    this.readOnlyValidator = new ReadOnlyValidator();
  }

  /**
   * Initialize the database connection pool
   */
  async connect(): Promise<void> {
    try {
      this.pool = new Pool({
        connectionString: this.config.connectionString,
        max: this.poolConfig.max,
        idleTimeoutMillis: this.poolConfig.idleTimeoutMillis,
        connectionTimeoutMillis: this.poolConfig.connectionTimeoutMillis,
        allowExitOnIdle: this.poolConfig.allowExitOnIdle,
        statement_timeout: this.queryTimeoutMs,
      });

      // Test the connection
      await this.healthCheck();

      this.logger.info({ poolConfig: this.poolConfig }, 'Database connection pool initialized');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error({ error: message }, 'Failed to initialize database connection');
      throw new DatabaseError(`Failed to connect to database: ${message}`, error instanceof Error ? error : undefined);
    }
  }

  /**
   * Execute a query with validation
   */
  async executeQuery(query: string, limit?: number): Promise<QueryResult> {
    if (!this.pool) {
      throw new DatabaseError('Database connection not initialized');
    }

    const startTime = Date.now();

    try {
      // Apply limit (use provided or default max)
      const effectiveLimit = limit && limit <= this.maxQueryLimit ? limit : this.maxQueryLimit;

      // Step 1: Validate with QueryValidator
      const validationResult = this.queryValidator.validate(query, effectiveLimit);

      // Step 2: Additional read-only validation
      this.readOnlyValidator.validate(validationResult.sanitizedQuery);

      // Step 3: Execute the query
      this.logger.debug({ query: validationResult.sanitizedQuery }, 'Executing query');

      const result = await this.pool.query(validationResult.sanitizedQuery);

      const executionTimeMs = Date.now() - startTime;

      this.logger.info(
        {
          rowCount: result.rowCount,
          executionTimeMs,
        },
        'Query executed successfully'
      );

      // Format the result
      return {
        rows: result.rows,
        rowCount: result.rowCount || 0,
        fields: result.fields.map(field => ({
          name: field.name,
          dataType: this.getDataTypeName(field.dataTypeID),
        })),
        executionTimeMs,
      };
    } catch (error) {
      const executionTimeMs = Date.now() - startTime;

      this.logger.error(
        {
          error: error instanceof Error ? error.message : 'Unknown error',
          executionTimeMs,
        },
        'Query execution failed'
      );

      if (error instanceof Error && error.name === 'SecurityError') {
        throw error;
      }

      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new DatabaseError(`Query execution failed: ${message}`, error instanceof Error ? error : undefined);
    }
  }

  /**
   * Health check - verify connection is alive
   */
  async healthCheck(): Promise<boolean> {
    if (!this.pool) {
      throw new DatabaseError('Database connection not initialized');
    }

    try {
      const result = await this.pool.query('SELECT 1 as health');
      return result.rows[0].health === 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error({ error: message }, 'Health check failed');
      throw new DatabaseError(`Health check failed: ${message}`, error instanceof Error ? error : undefined);
    }
  }

  /**
   * Get connection pool statistics
   */
  getPoolStats() {
    if (!this.pool) {
      return null;
    }

    return {
      totalCount: this.pool.totalCount,
      idleCount: this.pool.idleCount,
      waitingCount: this.pool.waitingCount,
    };
  }

  /**
   * Close the connection pool gracefully
   */
  async close(): Promise<void> {
    if (!this.pool) {
      return;
    }

    try {
      this.logger.info('Closing database connection pool');
      await this.pool.end();
      this.pool = null;
      this.logger.info('Database connection pool closed');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error({ error: message }, 'Error closing database connection pool');
      throw new DatabaseError(`Failed to close database connection: ${message}`, error instanceof Error ? error : undefined);
    }
  }

  /**
   * Get human-readable data type name from PostgreSQL type ID
   */
  private getDataTypeName(typeId: number): string {
    // Common PostgreSQL data type OIDs
    const typeMap: { [key: number]: string } = {
      16: 'boolean',
      20: 'bigint',
      21: 'smallint',
      23: 'integer',
      25: 'text',
      700: 'real',
      701: 'double precision',
      1043: 'varchar',
      1082: 'date',
      1114: 'timestamp',
      1184: 'timestamptz',
      2950: 'uuid',
      3802: 'jsonb',
      114: 'json',
    };

    return typeMap[typeId] || `unknown(${typeId})`;
  }
}
