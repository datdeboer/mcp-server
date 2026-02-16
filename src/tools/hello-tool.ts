/**
 * Simple hello world tool for testing
 */

import { Logger } from '../utils/logger.js';

/**
 * Return a hello world message
 */
export async function helloWorldTool(logger: Logger): Promise<string> {
  logger.info('Hello world tool called');

  const response = {
    success: true,
    message: 'Hello World',
    timestamp: new Date().toISOString(),
  };

  return JSON.stringify(response, null, 2);
}

/**
 * Get the tool definition for MCP
 */
export function getHelloWorldToolDefinition() {
  return {
    name: 'hello_world',
    description: 'Returns a simple "Hello World" message. Useful for testing the MCP server connection.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  };
}
