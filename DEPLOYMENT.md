# Production Deployment Guide (VPS)

This guide explains how to deploy the PostgreSQL MCP Server to a VPS without Docker and connect to it from your local MCP client (Claude Desktop, VS Code, etc.).

## 1. Preparation on the VPS

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn
- PostgreSQL (already running on your server)

### Step 1: Clone and Setup
Clone this repository to your VPS and run the setup script:

```bash
git clone <your-repo-url>
cd postgres-mcp-server
./scripts/setup-production.sh
```

### Step 2: Configure Environment
Edit your `.env` file to include your production database credentials:

```bash
nano .env
```

Ensure your `.env` file is set for SSE transport:
```env
DATABASE_URL=postgresql://user:password@localhost:5432/your_database
NODE_ENV=production
LOG_LEVEL=info
MCP_TRANSPORT=sse
PORT=3000
HOST=0.0.0.0
```

## 2. Connecting from Local Clients

### Option A: HTTP/SSE (Recommended for VPS)
Since the server is now running as an HTTP service on your VPS, you can connect directly via URL.

#### For Claude Desktop
Add this to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "postgres-vps": {
      "url": "http://your-vps-ip:3000/sse"
    }
  }
}
```

### Option B: SSH Stdio (Alternative)
If you prefer not to expose a port, set `MCP_TRANSPORT=stdio` and use:

#### For Claude Desktop
```json
{
  "mcpServers": {
    "postgres-vps": {
      "command": "ssh",
      "args": [
        "-t",
        "user@ip",
        "cd /path/to/postgres-mcp-server && node dist/index.js"
      ]
    }
  }
}
```

## 3. Security Considerations & Future Improvements

Running an MCP server over HTTP on a public VPS requires careful security management.

### Immediate Recommendations

1.  **Firewall Configuration (UFW)**:
    Only allow traffic on your MCP port from your specific IP address if possible.
    ```bash
    sudo ufw allow from your.local.ip.here to any port 3000
    ```

2.  **Use a Read-Only Database User**:
    Never use the `postgres` superuser. Create a dedicated user with minimal permissions:
    ```sql
    CREATE USER mcp_user WITH PASSWORD 'secure_password';
    GRANT CONNECT ON DATABASE your_db TO mcp_user;
    GRANT USAGE ON SCHEMA public TO mcp_user;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO mcp_user;
    ```

### Production Hardening (Future Improvements)

1.  **HTTPS with Reverse Proxy (Nginx/Caddy)**:
    Don't expose the Node.js process directly. Use Nginx or Caddy to provide SSL/TLS encryption.
    
    *Example Caddyfile:*
    ```caddy
    mcp.yourdomain.com {
        reverse_proxy localhost:3000
    }
    ```

2.  **Authentication (Basic Auth)**:
    Since the MCP SDK's SSE transport doesn't handle custom headers easily in all clients, you can protect the endpoint at the reverse proxy level.
    
    *Example Nginx Basic Auth:*
    ```nginx
    location /sse {
        auth_basic "Restricted MCP Access";
        auth_basic_user_file /etc/nginx/.htpasswd;
        proxy_pass http://localhost:3000;
    }
    ```

3.  **Process Management (PM2)**:
    Use PM2 to keep the server running and auto-restart on crashes or reboots.
    ```bash
    npm install -g pm2
    pm2 start dist/index.js --name "mcp-postgres"
    pm2 save
    pm2 startup
    ```

4.  **IP Whitelisting**:
    If you have a static IP at home/office, enforce IP whitelisting at the Nginx level for maximum security.



## 4. Maintenance

### Updating the server
When you push new code, run these commands on the VPS:

```bash
git pull
npm install
npm run build
```

The next time your MCP client starts, it will use the updated version.
