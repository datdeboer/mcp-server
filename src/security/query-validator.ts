/**
 * SQL query validation and sanitization
 */

import sqlParser from 'node-sql-parser';
import { SecurityError, QueryValidationResult } from '../utils/types.js';

const { Parser } = sqlParser;
const parser = new Parser();

// Dangerous PostgreSQL functions that should be blocked
const DANGEROUS_FUNCTIONS = [
  'pg_read_file',
  'pg_read_binary_file',
  'pg_ls_dir',
  'pg_stat_file',
  'pg_execute_server_program',
  'lo_import',
  'lo_export',
  'copy',
  'pg_sleep',
];

// DDL and DML operations that should be blocked (only SELECT allowed)
const BLOCKED_OPERATIONS = [
  'insert',
  'update',
  'delete',
  'create',
  'drop',
  'alter',
  'truncate',
  'grant',
  'revoke',
  'set',
  'show',
];

export class QueryValidator {
  /**
   * Validate a SQL query for security and read-only access
   */
  validate(query: string, maxLimit: number): QueryValidationResult {
    try {
      // Step 1: Sanitize input
      const sanitizedQuery = this.sanitizeQuery(query);

      // Step 2: Parse SQL to ensure it's valid
      let ast;
      try {
        ast = parser.astify(sanitizedQuery, { database: 'PostgreSQL' });
      } catch (error) {
        throw new SecurityError(`Invalid SQL syntax: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }

      // Handle array of statements (multiple statements separated by semicolon)
      const statements = Array.isArray(ast) ? ast : [ast];

      // Step 3: Validate each statement
      for (const statement of statements) {
        // Check statement type
        if (!statement || typeof statement !== 'object') {
          throw new SecurityError('Invalid SQL statement');
        }

        const stmtType = statement.type?.toLowerCase();

        // Only allow SELECT statements
        if (stmtType !== 'select') {
          throw new SecurityError(`Only SELECT queries are allowed. Found: ${stmtType?.toUpperCase() || 'UNKNOWN'}`);
        }

        // Check for dangerous operations in the query string
        this.checkDangerousOperations(sanitizedQuery);

        // Scan AST for dangerous functions
        this.scanForDangerousFunctions(statement);
      }

      // Step 4: Apply row limit if not present or exceeds max
      const finalQuery = this.applyRowLimit(sanitizedQuery, maxLimit);

      return {
        isValid: true,
        sanitizedQuery: finalQuery,
      };
    } catch (error) {
      if (error instanceof SecurityError) {
        throw error;
      }
      throw new SecurityError(`Query validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Sanitize query input
   */
  private sanitizeQuery(query: string): string {
    // Trim whitespace
    let sanitized = query.trim();

    // Remove SQL comments
    // Remove single-line comments (-- comment)
    sanitized = sanitized.replace(/--[^\n]*/g, '');

    // Remove multi-line comments (/* comment */)
    sanitized = sanitized.replace(/\/\*[\s\S]*?\*\//g, '');

    // Trim again after removing comments
    sanitized = sanitized.trim();

    if (!sanitized) {
      throw new SecurityError('Query is empty after sanitization');
    }

    return sanitized;
  }

  /**
   * Check for dangerous operations in the query string
   */
  private checkDangerousOperations(query: string): void {
    const lowerQuery = query.toLowerCase();

    // Check for blocked operations
    for (const op of BLOCKED_OPERATIONS) {
      // Use word boundaries to avoid false positives
      const regex = new RegExp(`\\b${op}\\b`, 'i');
      if (regex.test(lowerQuery)) {
        throw new SecurityError(`Operation not allowed: ${op.toUpperCase()}`);
      }
    }

    // Check for dangerous functions
    for (const func of DANGEROUS_FUNCTIONS) {
      const regex = new RegExp(`\\b${func}\\b`, 'i');
      if (regex.test(lowerQuery)) {
        throw new SecurityError(`Dangerous function not allowed: ${func}`);
      }
    }

    // Check for INTO clause (SELECT INTO is data modification)
    if (/\binto\b/i.test(lowerQuery) && /\bselect\b.*\binto\b/i.test(lowerQuery)) {
      throw new SecurityError('SELECT INTO is not allowed');
    }

    // Check for FOR UPDATE/FOR SHARE (locking clauses)
    if (/\bfor\s+(update|share)\b/i.test(lowerQuery)) {
      throw new SecurityError('Row locking clauses (FOR UPDATE/FOR SHARE) are not allowed');
    }
  }

  /**
   * Recursively scan AST for dangerous functions
   */
  private scanForDangerousFunctions(node: any): void {
    if (!node || typeof node !== 'object') {
      return;
    }

    // Check if this node is a function call
    if (node.type === 'function' && node.name) {
      const funcName = node.name.toLowerCase();
      if (DANGEROUS_FUNCTIONS.includes(funcName)) {
        throw new SecurityError(`Dangerous function not allowed: ${funcName}`);
      }
    }

    // Recursively check all properties
    for (const key in node) {
      if (node.hasOwnProperty(key)) {
        const value = node[key];
        if (Array.isArray(value)) {
          value.forEach(item => this.scanForDangerousFunctions(item));
        } else if (typeof value === 'object' && value !== null) {
          this.scanForDangerousFunctions(value);
        }
      }
    }
  }

  /**
   * Apply or enforce row limit
   */
  private applyRowLimit(query: string, maxLimit: number): string {
    const lowerQuery = query.toLowerCase();

    // Check if LIMIT clause exists
    const limitMatch = lowerQuery.match(/\blimit\s+(\d+)/i);

    if (limitMatch) {
      const existingLimit = parseInt(limitMatch[1], 10);

      // If existing limit exceeds max, replace it
      if (existingLimit > maxLimit) {
        return query.replace(/\blimit\s+\d+/i, `LIMIT ${maxLimit}`);
      }

      return query;
    }

    // No LIMIT clause - add one
    // Remove trailing semicolon if present
    const queryWithoutSemicolon = query.replace(/;\s*$/, '').trim();
    return `${queryWithoutSemicolon} LIMIT ${maxLimit}`;
  }
}
