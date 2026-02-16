/**
 * Shared TypeScript types and interfaces
 */

import { z } from 'zod';

// Configuration schemas
export const DatabaseConfigSchema = z.object({
  // Temporarily allow empty string for hello_world-only mode
  connectionString: z.string(),
});

export const ServerConfigSchema = z.object({
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
  logLevel: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  defaultQueryLimit: z.number().min(1).max(10000).default(100),
  maxQueryLimit: z.number().min(1).max(100000).default(10000),
  queryTimeoutMs: z.number().min(1000).max(300000).default(30000),
  transport: z.enum(['stdio', 'sse']).default('stdio'),
  port: z.number().min(1024).max(65535).default(3000),
  host: z.string().default('0.0.0.0'),
});

export const AppConfigSchema = z.object({
  database: DatabaseConfigSchema,
  server: ServerConfigSchema,
});

// Inferred types
export type DatabaseConfig = z.infer<typeof DatabaseConfigSchema>;
export type ServerConfig = z.infer<typeof ServerConfigSchema>;
export type AppConfig = z.infer<typeof AppConfigSchema>;

// Query validation result
export interface QueryValidationResult {
  isValid: boolean;
  sanitizedQuery: string;
  error?: string;
}

// Query execution result
export interface QueryResult {
  rows: any[];
  rowCount: number;
  fields: Array<{
    name: string;
    dataType: string;
  }>;
  executionTimeMs: number;
}

// Error types
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class SecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecurityError';
  }
}

export class DatabaseError extends Error {
  constructor(message: string, public readonly originalError?: Error) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}
