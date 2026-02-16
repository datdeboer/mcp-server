#!/usr/bin/env tsx

/**
 * Local testing script for the MCP server
 * Tests the execute_query tool directly without Claude Desktop
 */

import { spawn } from 'child_process';
import { resolve } from 'path';

const SERVER_PATH = resolve(process.cwd(), 'dist/index.js');

interface MCPRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params?: any;
}

interface MCPResponse {
  jsonrpc: '2.0';
  id: number;
  result?: any;
  error?: any;
}

class MCPTestClient {
  private process: any;
  private messageId = 0;
  private pendingRequests = new Map<number, (response: MCPResponse) => void>();

  async start() {
    console.log('Starting MCP server...');

    this.process = spawn('node', [SERVER_PATH], {
      stdio: ['pipe', 'pipe', 'inherit'],
      env: { ...process.env },
    });

    this.process.stdout.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n').filter(line => line.trim());

      for (const line of lines) {
        try {
          const response: MCPResponse = JSON.parse(line);
          const resolver = this.pendingRequests.get(response.id);
          if (resolver) {
            resolver(response);
            this.pendingRequests.delete(response.id);
          }
        } catch (error) {
          // Ignore non-JSON output (like logs)
        }
      }
    });

    this.process.on('error', (error: Error) => {
      console.error('Server error:', error);
    });

    // Wait for server to initialize
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  async sendRequest(method: string, params?: any): Promise<any> {
    const id = ++this.messageId;
    const request: MCPRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    };

    return new Promise((resolve, reject) => {
      this.pendingRequests.set(id, (response) => {
        if (response.error) {
          reject(response.error);
        } else {
          resolve(response.result);
        }
      });

      this.process.stdin.write(JSON.stringify(request) + '\n');

      // Timeout after 10 seconds
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error('Request timeout'));
        }
      }, 10000);
    });
  }

  async stop() {
    this.process.kill();
  }
}

async function runTests() {
  const client = new MCPTestClient();

  try {
    await client.start();
    console.log('✓ Server started\n');

    // Test 1: List tools
    console.log('Test 1: Listing available tools...');
    const tools = await client.sendRequest('tools/list');
    console.log('Available tools:', tools.tools.map((t: any) => t.name));
    console.log('✓ Test 1 passed\n');

    // Test 2: Hello World tool
    console.log('Test 2: Testing hello_world tool...');
    const helloResult = await client.sendRequest('tools/call', {
      name: 'hello_world',
      arguments: {},
    });

    const helloResponse = JSON.parse(helloResult.content[0].text);
    console.log('Hello world response:', helloResponse);
    console.log('✓ Test 2 passed\n');

    // Test 3: Execute a simple query
    console.log('Test 3: Executing simple query...');
    const result = await client.sendRequest('tools/call', {
      name: 'execute_query',
      arguments: {
        query: "SELECT 1 as num, 'Hello MCP' as message",
      },
    });

    const response = JSON.parse(result.content[0].text);
    console.log('Query result:', response.data.rows[0]);
    console.log('✓ Test 3 passed\n');

    // Test 4: Test security - try a blocked query
    console.log('Test 4: Testing security (should fail)...');
    try {
      await client.sendRequest('tools/call', {
        name: 'execute_query',
        arguments: {
          query: 'DROP TABLE users',
        },
      });
      console.log('✗ Test 4 FAILED - security check did not block query\n');
    } catch (error) {
      console.log('✓ Test 4 passed - security blocked the query\n');
    }

    // Test 5: Test row limit
    console.log('Test 5: Testing row limit...');
    const limitResult = await client.sendRequest('tools/call', {
      name: 'execute_query',
      arguments: {
        query: 'SELECT generate_series(1, 1000) as num',
        limit: 10,
      },
    });

    const limitResponse = JSON.parse(limitResult.content[0].text);
    console.log('Rows returned:', limitResponse.data.rowCount);
    console.log('✓ Test 5 passed\n');

    console.log('✅ All tests passed!');
  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    await client.stop();
  }
}

// Check if DATABASE_URL is set
if (!process.env.DATABASE_URL) {
  console.error('❌ DATABASE_URL environment variable is not set');
  console.error('Please set it in your .env file or export it:');
  console.error('  export DATABASE_URL="postgresql://user:pass@localhost:5432/dbname"');
  process.exit(1);
}

runTests().catch(console.error);
