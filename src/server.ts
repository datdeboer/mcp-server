/**
 * MCP Server setup and configuration
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { DatabaseConnection } from './database/connection.js';
import { Logger } from './utils/logger.js';
import { ServerConfig } from './utils/types.js';
import express from 'express';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
// Temporarily disabled - database tool
// import {
//   executeQueryTool,
//   getExecuteQueryToolDefinition,
// } from './tools/query-tool.js';
import {
  helloWorldTool,
  getHelloWorldToolDefinition,
} from './tools/hello-tool.js';

export class PostgresMcpServer {
  private server: Server;
  private dbConnection: DatabaseConnection;
  private logger: Logger;

  constructor(dbConnection: DatabaseConnection, logger: Logger) {
    this.dbConnection = dbConnection;
    this.logger = logger;

    // Create MCP server
    this.server = new Server(
      {
        name: 'postgres-mcp-server',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
    this.setupErrorHandlers();
  }

  /**
   * Set up MCP request handlers
   */
  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      this.logger.debug('Listing available tools');

      return {
        tools: [
          getHelloWorldToolDefinition(),
          // Temporarily disabled - database tool
          // getExecuteQueryToolDefinition(),
        ],
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name } = request.params;

      this.logger.info({ toolName: name }, 'Tool called');

      switch (name) {
        case 'hello_world': {
          const result = await helloWorldTool(this.logger);

          return {
            content: [
              {
                type: 'text',
                text: result,
              },
            ],
          };
        }

        // Temporarily disabled - database tool
        // case 'execute_query': {
        //   const result = await executeQueryTool(
        //     args as any,
        //     this.dbConnection,
        //     this.logger
        //   );

        //   return {
        //     content: [
        //       {
        //         type: 'text',
        //         text: result,
        //       },
        //     ],
        //   };
        // }

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    });
  }

  /**
   * Set up error handlers
   */
  private setupErrorHandlers(): void {
    this.server.onerror = (error) => {
      this.logger.error(
        {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        },
        'MCP server error'
      );
    };

    process.on('SIGINT', async () => {
      await this.shutdown();
    });

    process.on('SIGTERM', async () => {
      await this.shutdown();
    });
  }

  /**
   * Start the MCP server
   */
  async start(config: ServerConfig): Promise<void> {
    if (config.transport === 'sse') {
      const app = express();

      let sseTransport: SSEServerTransport | null = null;

      app.get('/sse', async (req, res) => {
        this.logger.info('New SSE connection');
        sseTransport = new SSEServerTransport('/messages', res);
        await this.server.connect(sseTransport);
      });

      app.post('/messages', async (req, res) => {
        if (sseTransport) {
          await sseTransport.handlePostMessage(req, res);
        } else {
          res.status(400).send('No active SSE connection');
        }
      });

      app.listen(config.port, config.host, () => {
        this.logger.info(
          { port: config.port, host: config.host },
          'MCP Server (SSE) started'
        );
      });
    } else {
      this.logger.info('Starting MCP server (Stdio)');
      const transport = new StdioServerTransport();
      await this.server.connect(transport);
      this.logger.info('MCP server started and ready to accept requests');
    }
  }

  /**
   * Graceful shutdown
   */
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down MCP server');

    try {
      await this.dbConnection.close();
      await this.server.close();
      this.logger.info('MCP server shut down successfully');
      process.exit(0);
    } catch (error) {
      this.logger.error(
        {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        'Error during shutdown'
      );
      process.exit(1);
    }
  }
}
