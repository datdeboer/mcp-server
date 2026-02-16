# PostgreSQL MCP Server - MVP Implementation Plan

## Project Overview
Build a production-ready PostgreSQL MCP server in TypeScript that allows Claude to execute read-only SQL queries safely. Starting with MVP to get working quickly, with architecture that supports future expansion.

## MVP Scope
**Core Features:**
- Single PostgreSQL database connection with connection pooling
- One primary tool: `execute_query` for SELECT statements
- Robust security layer (SQL injection prevention, read-only enforcement)
- Basic error handling and logging
- Development and testing setup

**Deferred to v2:**
- Multi-database support (architecture will support it, implementation later)
- Additional tools (schema inspection, list tables, describe table)
- Advanced monitoring and metrics
- HTTP transport (start with stdio only)

## Project Structure

```
mcp-server/
├── src/
│   ├── index.ts                    # Entry point
│   ├── server.ts                   # MCP server setup
│   ├── database/
│   │   └── connection.ts           # PostgreSQL connection with pooling
│   ├── tools/
│   │   └── query-tool.ts           # execute_query tool
│   ├── security/
│   │   ├── query-validator.ts      # SQL validation & sanitization
│   │   └── read-only-validator.ts  # Ensure SELECT-only queries
│   ├── config/
│   │   └── index.ts                # Configuration loading
│   └── utils/
│       ├── logger.ts               # Structured logging with Pino
│       └── types.ts                # Shared TypeScript types
├── tests/
│   ├── unit/
│   │   └── security/
│   │       └── query-validator.test.ts
│   └── integration/
│       └── query-tool.test.ts
├── .env.example                    # Example environment variables
├── tsconfig.json                   # TypeScript configuration
├── package.json                    # Dependencies and scripts
├── jest.config.js                  # Testing configuration
└── README.md                       # Documentation
```

## Dependencies

**Production:**
- `@modelcontextprotocol/sdk` - MCP TypeScript SDK
- `zod` - Runtime type validation
- `pg` - PostgreSQL client with connection pooling
- `node-sql-parser` - SQL parsing and validation
- `pino` - High-performance structured logging

**Development:**
- `typescript` - TypeScript compiler
- `tsx` - TypeScript execution for development
- `jest` - Testing framework
- `@types/node`, `@types/pg`, `@types/jest` - Type definitions
- `eslint`, `prettier` - Code quality

## Implementation Steps

### 1. Project Initialization
**File:** `package.json`

Initialize npm project with dependencies:
```json
{
  "name": "postgres-mcp-server",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "build": "tsc",
    "dev": "tsx watch src/index.ts",
    "start": "node dist/index.js",
    "test": "jest",
    "lint": "eslint src/**/*.ts"
  }
}
```

Install dependencies, configure TypeScript with Node16 module resolution, ESM output.

### 2. Configuration System
**File:** `src/config/index.ts`

Create type-safe configuration loader using Zod:
- Load from environment variables
- Database connection string validation
- Query limits (default: 100 rows, max: 10000)
- Log level configuration

**File:** `.env.example`
```bash
DATABASE_URL=postgresql://user:password@localhost:5432/dbname
LOG_LEVEL=info
DEFAULT_QUERY_LIMIT=100
MAX_QUERY_LIMIT=10000
```

### 3. Security Layer (CRITICAL)
**File:** `src/security/query-validator.ts`

Implement comprehensive SQL validation:
1. Parse SQL using node-sql-parser
2. Verify only SELECT statements (block INSERT, UPDATE, DELETE, DROP, etc.)
3. Detect dangerous functions (pg_read_file, COPY, etc.)
4. Sanitize input (remove comments, trim whitespace)
5. Enforce row limits (add LIMIT if missing)

**File:** `src/security/read-only-validator.ts`

Additional validation layer:
- Ensure no data modification
- Block admin operations
- Validate query structure

**Tests:** Comprehensive unit tests for all validation rules, SQL injection attempts.

### 4. Database Connection
**File:** `src/database/connection.ts`

Implement PostgreSQL connection with pooling:
- Create pg Pool with configuration (max: 10 clients, idle timeout: 30s)
- Connection health check (SELECT 1)
- Graceful shutdown (close pool, wait for in-flight queries)
- Error handling for connection failures

**Key Pool Configuration:**
```typescript
{
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  allowExitOnIdle: true
}
```

### 5. Logging Infrastructure
**File:** `src/utils/logger.ts`

Set up Pino logger:
- JSON structured logging in production
- Pretty printing in development
- Log levels: trace, debug, info, warn, error
- Include context (query execution time, errors, etc.)

### 6. MCP Server Setup
**File:** `src/server.ts`

Initialize MCP server:
- Create Server instance with metadata (name, version)
- Register `execute_query` tool
- Set up stdio transport (standard input/output)
- Handle graceful shutdown
- Error handling middleware

### 7. Query Execution Tool
**File:** `src/tools/query-tool.ts`

Implement `execute_query` tool:

**Input Schema (Zod):**
- `query` (string, required): SQL SELECT statement
- `limit` (number, optional): Row limit (default from config)

**Execution Flow:**
1. Validate input schema
2. Run query through security validators
3. Execute query using connection pool
4. Format results as JSON
5. Log query execution (time, rows returned)
6. Handle errors gracefully

**Output Format:**
```json
{
  "rows": [...],
  "rowCount": 42,
  "fields": [{"name": "id", "dataType": "int4"}, ...],
  "executionTimeMs": 15
}
```

### 8. Entry Point
**File:** `src/index.ts`

Main entry point:
- Load configuration
- Initialize logger
- Create database connection
- Start MCP server
- Handle process signals (SIGINT, SIGTERM) for graceful shutdown

### 9. Testing
**File:** `tests/unit/security/query-validator.test.ts`

Unit tests for security layer:
- Valid SELECT queries pass
- UPDATE/DELETE/INSERT/DROP queries blocked
- SQL injection attempts detected
- Row limits enforced
- Dangerous functions blocked

**File:** `tests/integration/query-tool.test.ts`

Integration tests with real PostgreSQL:
- Execute simple SELECT query
- Handle query errors (syntax, missing table)
- Row limit enforcement
- Performance (query execution time)

Use Docker container for test database.

### 10. Documentation
**File:** `README.md`

Include:
- Project description
- Installation instructions
- Configuration guide (environment variables)
- Usage examples (Claude Desktop integration)
- Tool documentation (execute_query parameters)
- Development setup (running tests, linting)
- Security considerations

## Critical Files (Implementation Order)

1. **src/config/index.ts** - Configuration loading and validation (needed first for all other components)
2. **src/utils/logger.ts** - Logging infrastructure (needed for debugging throughout development)
3. **src/security/query-validator.ts** - Core security layer (MUST be implemented and tested before query execution)
4. **src/database/connection.ts** - PostgreSQL connection management (foundational for data access)
5. **src/tools/query-tool.ts** - Primary tool implementation (integrates security, database, and MCP protocol)
6. **src/server.ts** - MCP server setup (orchestrates all components)
7. **src/index.ts** - Entry point (initializes and starts the server)

## Configuration for Claude Desktop

After building the MVP, add to Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "postgres": {
      "command": "node",
      "args": ["/Users/dennisdeboer/ai-projects/mcp-server/dist/index.js"],
      "env": {
        "DATABASE_URL": "postgresql://user:password@localhost:5432/dbname"
      }
    }
  }
}
```

## Verification & Testing

**Step 1: Unit Tests**
```bash
npm test
```
- All security validation tests pass
- Query validator blocks malicious queries
- Configuration loading works correctly

**Step 2: Integration Test with Real Database**
```bash
# Start PostgreSQL in Docker
docker run --name test-postgres -e POSTGRES_PASSWORD=testpass -d -p 5432:5432 postgres:16

# Set DATABASE_URL
export DATABASE_URL=postgresql://postgres:testpass@localhost:5432/postgres

# Run integration tests
npm test -- --testPathPattern=integration
```

**Step 3: Manual Testing with Claude Desktop**
1. Build the project: `npm run build`
2. Add server config to Claude Desktop
3. Restart Claude Desktop
4. Test queries:
   - "List all tables in the database"
   - "Show me the first 5 rows from the users table"
   - "Count total rows in orders table"
   - Try malicious query: "DROP TABLE users" (should be blocked)

**Step 4: Verify Security**
- Attempt SQL injection: `SELECT * FROM users WHERE id = 1; DROP TABLE users; --`
- Try UPDATE query: `UPDATE users SET admin = true` (should fail)
- Try dangerous function: `SELECT pg_read_file('/etc/passwd')` (should fail)
- Verify row limits applied automatically

**Step 5: Production Readiness Checks**
- [ ] Connection pool properly configured
- [ ] Graceful shutdown works (Ctrl+C closes connections)
- [ ] Errors logged with context
- [ ] No sensitive data in logs (sanitized error messages)
- [ ] Query timeout enforced (30 seconds max)
- [ ] Health check passes

## Future Enhancements (v2)

**Multi-Database Support:**
- Extend connection.ts to ConnectionManager
- Support multiple named connections
- Add database parameter to execute_query

**Additional Tools:**
- `list_tables` - List all tables and views
- `describe_table` - Get table schema (columns, types, constraints)
- `get_schema` - Full database schema inspection

**Advanced Features:**
- HTTP transport for remote access
- Schema caching to reduce queries
- Query history logging
- Rate limiting per connection
- Prometheus metrics export
- Docker deployment configuration

## Technical Decisions

**Why TypeScript + Node.js?**
- Best MCP SDK support with official TypeScript SDK
- Excellent PostgreSQL client (pg) with mature ecosystem
- Type safety prevents runtime errors
- Strong async/await support for database operations

**Why Read-Only?**
- Safest starting point for learning
- Prevents accidental data modification
- Easier to reason about security
- Can extend to read-write later with proper safeguards

**Why Single Database for MVP?**
- Simpler to implement and test
- Covers 90% of use cases initially
- Architecture supports multi-database extension
- Faster to get working prototype

**Why Connection Pooling?**
- Essential for production (reuses connections)
- Better performance under load
- Handles connection failures gracefully
- Industry standard practice

## Success Criteria

MVP is complete when:
1. Can execute SELECT queries via Claude Desktop
2. Security validation blocks all non-SELECT queries
3. SQL injection attempts are caught and prevented
4. Connection pooling works efficiently
5. Comprehensive tests pass (>80% coverage)
6. Clear error messages for users
7. Documentation complete for setup and usage

---

**Estimated Implementation Time:** 1-2 days for MVP
**Lines of Code:** ~800-1000 lines (excluding tests)
**Test Coverage Target:** >80%
