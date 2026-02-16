#!/usr/bin/env tsx

/**
 * Quick test for the hello_world tool (no database needed)
 */

import { spawn } from 'child_process';
import { resolve } from 'path';

const SERVER_PATH = resolve(process.cwd(), 'dist/index.js');

async function testHelloWorld() {
  console.log('Testing hello_world tool (no database required)...\n');

  const server = spawn('node', [SERVER_PATH], {
    stdio: ['pipe', 'pipe', 'inherit'],
    env: {
      ...process.env,
      DATABASE_URL: 'postgresql://dummy:dummy@localhost:5432/dummy'  // Dummy URL, won't be used
    },
  });

  let responseReceived = false;

  server.stdout.on('data', (data: Buffer) => {
    const lines = data.toString().split('\n').filter(line => line.trim());

    for (const line of lines) {
      try {
        const response = JSON.parse(line);
        if (response.id === 2 && response.result) {
          const result = JSON.parse(response.result.content[0].text);
          console.log('✅ Hello World Tool Response:');
          console.log(JSON.stringify(result, null, 2));
          console.log('\n✓ Test passed!\n');
          responseReceived = true;
          server.kill();
        }
      } catch (error) {
        // Ignore non-JSON output
      }
    }
  });

  // Wait for server to start
  await new Promise(resolve => setTimeout(resolve, 1000));

  // List tools
  server.stdin.write(JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/list'
  }) + '\n');

  await new Promise(resolve => setTimeout(resolve, 500));

  // Call hello_world
  server.stdin.write(JSON.stringify({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'hello_world',
      arguments: {}
    }
  }) + '\n');

  // Wait for response
  await new Promise(resolve => setTimeout(resolve, 2000));

  if (!responseReceived) {
    console.log('❌ No response received');
    server.kill();
    process.exit(1);
  }
}

testHelloWorld().catch(console.error);
