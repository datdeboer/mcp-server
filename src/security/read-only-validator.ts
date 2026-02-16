/**
 * Additional read-only validation layer
 */

import { SecurityError } from '../utils/types.js';

/**
 * Validate that a query is truly read-only
 * This is an additional layer on top of QueryValidator
 */
export class ReadOnlyValidator {
  /**
   * Perform final validation to ensure query is read-only
   */
  validate(query: string): void {
    const lowerQuery = query.toLowerCase().trim();

    // Ensure query starts with SELECT (after whitespace removal)
    if (!lowerQuery.startsWith('select')) {
      throw new SecurityError('Query must start with SELECT');
    }

    // Additional checks for write operations that might have been missed
    const writePatterns = [
      /\binsert\s+into\b/i,
      /\bupdate\s+\w+\s+set\b/i,
      /\bdelete\s+from\b/i,
      /\bdrop\s+(table|database|schema|index|view)\b/i,
      /\bcreate\s+(table|database|schema|index|view)\b/i,
      /\balter\s+(table|database|schema)\b/i,
      /\btruncate\s+table\b/i,
      /\bgrant\s+/i,
      /\brevoke\s+/i,
    ];

    for (const pattern of writePatterns) {
      if (pattern.test(lowerQuery)) {
        throw new SecurityError('Query contains write operations');
      }
    }

    // Check for stacked queries (multiple statements)
    // After sanitization, there should be no semicolons except possibly at the end
    const semicolonCount = (lowerQuery.match(/;/g) || []).length;
    const endsWithSemicolon = lowerQuery.endsWith(';');

    if (semicolonCount > 1 || (semicolonCount === 1 && !endsWithSemicolon)) {
      throw new SecurityError('Multiple SQL statements are not allowed');
    }
  }
}
