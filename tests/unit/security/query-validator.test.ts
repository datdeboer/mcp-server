/**
 * Unit tests for QueryValidator
 */

import { QueryValidator } from '../../../src/security/query-validator.js';
import { SecurityError } from '../../../src/utils/types.js';

describe('QueryValidator', () => {
  let validator: QueryValidator;

  beforeEach(() => {
    validator = new QueryValidator();
  });

  describe('Valid SELECT queries', () => {
    it('should allow simple SELECT query', () => {
      const result = validator.validate('SELECT * FROM users', 100);
      expect(result.isValid).toBe(true);
      expect(result.sanitizedQuery).toContain('LIMIT');
    });

    it('should allow SELECT with WHERE clause', () => {
      const result = validator.validate('SELECT id, name FROM users WHERE age > 18', 100);
      expect(result.isValid).toBe(true);
    });

    it('should allow SELECT with JOIN', () => {
      const result = validator.validate(
        'SELECT u.name, o.total FROM users u JOIN orders o ON u.id = o.user_id',
        100
      );
      expect(result.isValid).toBe(true);
    });

    it('should allow SELECT with aggregations', () => {
      const result = validator.validate(
        'SELECT COUNT(*) as total, AVG(price) as avg_price FROM products',
        100
      );
      expect(result.isValid).toBe(true);
    });

    it('should preserve existing LIMIT if within max', () => {
      const result = validator.validate('SELECT * FROM users LIMIT 50', 100);
      expect(result.sanitizedQuery).toContain('LIMIT 50');
    });

    it('should replace LIMIT if exceeds max', () => {
      const result = validator.validate('SELECT * FROM users LIMIT 500', 100);
      expect(result.sanitizedQuery).toContain('LIMIT 100');
      expect(result.sanitizedQuery).not.toContain('LIMIT 500');
    });

    it('should add LIMIT if missing', () => {
      const result = validator.validate('SELECT * FROM users', 100);
      expect(result.sanitizedQuery).toContain('LIMIT 100');
    });
  });

  describe('Blocked queries', () => {
    it('should reject INSERT queries', () => {
      expect(() => {
        validator.validate('INSERT INTO users (name) VALUES (\'John\')', 100);
      }).toThrow(SecurityError);
    });

    it('should reject UPDATE queries', () => {
      expect(() => {
        validator.validate('UPDATE users SET name = \'John\' WHERE id = 1', 100);
      }).toThrow(SecurityError);
    });

    it('should reject DELETE queries', () => {
      expect(() => {
        validator.validate('DELETE FROM users WHERE id = 1', 100);
      }).toThrow(SecurityError);
    });

    it('should reject DROP queries', () => {
      expect(() => {
        validator.validate('DROP TABLE users', 100);
      }).toThrow(SecurityError);
    });

    it('should reject CREATE queries', () => {
      expect(() => {
        validator.validate('CREATE TABLE test (id INT)', 100);
      }).toThrow(SecurityError);
    });

    it('should reject ALTER queries', () => {
      expect(() => {
        validator.validate('ALTER TABLE users ADD COLUMN email VARCHAR(255)', 100);
      }).toThrow(SecurityError);
    });

    it('should reject TRUNCATE queries', () => {
      expect(() => {
        validator.validate('TRUNCATE TABLE users', 100);
      }).toThrow(SecurityError);
    });
  });

  describe('SQL injection attempts', () => {
    it('should reject queries with multiple statements', () => {
      expect(() => {
        validator.validate('SELECT * FROM users; DROP TABLE users;', 100);
      }).toThrow(SecurityError);
    });

    it('should handle comments in queries', () => {
      const result = validator.validate(
        'SELECT * FROM users -- this is a comment\nWHERE id = 1',
        100
      );
      expect(result.isValid).toBe(true);
      expect(result.sanitizedQuery).not.toContain('--');
    });

    it('should remove multi-line comments', () => {
      const result = validator.validate(
        'SELECT * FROM users /* comment */ WHERE id = 1',
        100
      );
      expect(result.isValid).toBe(true);
      expect(result.sanitizedQuery).not.toContain('/*');
    });
  });

  describe('Dangerous functions', () => {
    it('should reject pg_read_file function', () => {
      expect(() => {
        validator.validate('SELECT pg_read_file(\'/etc/passwd\')', 100);
      }).toThrow(SecurityError);
    });

    it('should reject pg_ls_dir function', () => {
      expect(() => {
        validator.validate('SELECT pg_ls_dir(\'/var\')', 100);
      }).toThrow(SecurityError);
    });

    it('should reject COPY command', () => {
      expect(() => {
        validator.validate('COPY users TO \'/tmp/users.csv\'', 100);
      }).toThrow(SecurityError);
    });
  });

  describe('SELECT INTO and locking', () => {
    it('should reject SELECT INTO', () => {
      expect(() => {
        validator.validate('SELECT * INTO temp_table FROM users', 100);
      }).toThrow(SecurityError);
    });

    it('should reject FOR UPDATE', () => {
      expect(() => {
        validator.validate('SELECT * FROM users FOR UPDATE', 100);
      }).toThrow(SecurityError);
    });

    it('should reject FOR SHARE', () => {
      expect(() => {
        validator.validate('SELECT * FROM users FOR SHARE', 100);
      }).toThrow(SecurityError);
    });
  });

  describe('Edge cases', () => {
    it('should handle empty query', () => {
      expect(() => {
        validator.validate('', 100);
      }).toThrow(SecurityError);
    });

    it('should handle whitespace-only query', () => {
      expect(() => {
        validator.validate('   \n  \t  ', 100);
      }).toThrow(SecurityError);
    });

    it('should handle query with only comments', () => {
      expect(() => {
        validator.validate('-- just a comment', 100);
      }).toThrow(SecurityError);
    });
  });
});
