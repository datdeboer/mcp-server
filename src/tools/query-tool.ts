/**
 * MCP tool for executing PostgreSQL queries
 */

import { z } from 'zod';
import { DatabaseConnection } from '../database/connection.js';
import { Logger } from '../utils/logger.js';

// Input schema for the execute_query tool
export const ExecuteQueryArgsSchema = z.object({
  query: z.string().min(1, 'Query is required'),
  limit: z.number().int().min(1).max(10000).optional(),
});

export type ExecuteQueryArgs = z.infer<typeof ExecuteQueryArgsSchema>;

/**
 * Execute a read-only SQL query
 */
export async function executeQueryTool(
  args: ExecuteQueryArgs,
  dbConnection: DatabaseConnection,
  logger: Logger
): Promise<string> {
  try {
    // Validate arguments
    const validatedArgs = ExecuteQueryArgsSchema.parse(args);

    logger.info({ hasLimit: !!validatedArgs.limit }, 'Executing query via MCP tool');

    // Execute the query
    const result = await dbConnection.executeQuery(
      validatedArgs.query,
      validatedArgs.limit
    );

    // Format the response
    const response = {
      success: true,
      data: {
        rows: result.rows,
        rowCount: result.rowCount,
        fields: result.fields,
        executionTimeMs: result.executionTimeMs,
      },
    };

    return JSON.stringify(response, null, 2);
  } catch (error) {
    logger.error(
      {
        error: error instanceof Error ? error.message : 'Unknown error',
        errorType: error instanceof Error ? error.name : 'Unknown',
      },
      'Query tool execution failed'
    );

    // Return error response
    const errorResponse = {
      success: false,
      error: {
        message: error instanceof Error ? error.message : 'Unknown error occurred',
        type: error instanceof Error ? error.name : 'Error',
      },
    };

    return JSON.stringify(errorResponse, null, 2);
  }
}

/**
 * Get the tool definition for MCP
 */
export function getExecuteQueryToolDefinition() {
  return {
    name: 'execute_query',
    description: 'Execute a read-only SQL SELECT query against the PostgreSQL database. Only SELECT statements are allowed. Queries are automatically validated for security and have row limits applied.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The SQL SELECT query to execute. Only SELECT statements are allowed. The query will be validated for security before execution.',
        },
        limit: {
          type: 'number',
          description: 'Optional row limit for the query results. If not specified, a default limit will be applied. Maximum is 10000 rows.',
        },
      },
      required: ['query'],
    },
  };
}
